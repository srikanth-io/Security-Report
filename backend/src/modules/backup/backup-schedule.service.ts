import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { BadRequestException, Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BackupService } from './backup.service';
import { dpapiSupported, protect, unprotect } from './dpapi';

const ID = 'default';
const TICK_MS = 5 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

export type Frequency = 'off' | 'daily' | 'weekly';

/**
 * Backup schedule. Reminder mode (default): when a backup is due the app
 * shows "Backup due" and the tester runs it with their passphrase. Auto mode
 * (opt-in): the passphrase is kept DPAPI-protected and the API backs up on
 * its own while it is running. Retention prunes the oldest archives.
 */
@Injectable()
export class BackupScheduleService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('BackupSchedule');
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(BackupService) private readonly backup: BackupService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    // First check shortly after start, so a missed slot runs once.
    setTimeout(() => void this.tick(), 30_000).unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  private async row() {
    return this.prisma.backupSchedule.upsert({ where: { id: ID }, create: { id: ID }, update: {} });
  }

  /** The most recent scheduled slot at or before `now`. */
  private lastSlot(freq: Frequency, hour: number, now: Date): Date | null {
    if (freq === 'off') return null;
    const slot = new Date(now);
    slot.setHours(hour, 0, 0, 0);
    if (slot > now) slot.setTime(slot.getTime() - DAY);
    if (freq === 'weekly') {
      // Weekly slots fall on Mondays.
      while (slot.getDay() !== 1) slot.setTime(slot.getTime() - DAY);
    }
    return slot;
  }

  private nextSlot(freq: Frequency, hour: number, now: Date): Date | null {
    const last = this.lastSlot(freq, hour, now);
    if (!last) return null;
    return new Date(last.getTime() + (freq === 'weekly' ? 7 : 1) * DAY);
  }

  async get() {
    const r = await this.row();
    const freq = r.frequency as Frequency;
    const now = new Date();
    const slot = this.lastSlot(freq, r.hour, now);
    const due = !!slot && (!r.lastRunAt || r.lastRunAt < slot);
    return {
      frequency: freq,
      hour: r.hour,
      retain: r.retain,
      autoEnabled: r.autoEnabled && !!r.secret,
      autoSupported: dpapiSupported,
      lastRunAt: r.lastRunAt,
      lastStatus: r.lastStatus,
      lastError: r.lastError,
      lastFile: r.lastFile,
      lastAuto: r.lastAuto,
      due,
      dueSince: due ? slot : null,
      nextAt: due ? slot : this.nextSlot(freq, r.hour, now),
    };
  }

  async update(input: { frequency: Frequency; hour: number; retain: number }) {
    await this.row();
    await this.prisma.backupSchedule.update({ where: { id: ID }, data: input });
    return this.get();
  }

  async enableAuto(passphrase: string) {
    if (!dpapiSupported) throw new BadRequestException('BACKUP_AUTO_UNSUPPORTED');
    if (passphrase.length < 12) throw new BadRequestException('BACKUP_WEAK_PASSPHRASE');
    let secret: string;
    try {
      secret = await protect(passphrase);
      // Round-trip once so a broken DPAPI setup fails now, not at 2 a.m.
      if ((await unprotect(secret)) !== passphrase) throw new Error('mismatch');
    } catch {
      throw new BadRequestException('BACKUP_SECRET_FAILED');
    }
    await this.row();
    await this.prisma.backupSchedule.update({ where: { id: ID }, data: { autoEnabled: true, secret } });
    return this.get();
  }

  async disableAuto() {
    await this.row();
    await this.prisma.backupSchedule.update({ where: { id: ID }, data: { autoEnabled: false, secret: null } });
    return this.get();
  }

  /** Manual "back up now": records the run and applies retention. */
  async runNow(passphrase: string) {
    return this.execute(passphrase, false);
  }

  private async execute(passphrase: string, auto: boolean) {
    if (this.running) throw new BadRequestException('BACKUP_IN_PROGRESS');
    this.running = true;
    try {
      const res = await this.backup.create(passphrase);
      await this.prisma.backupSchedule.upsert({
        where: { id: ID },
        create: { id: ID, lastRunAt: new Date(), lastStatus: 'ok', lastFile: res.filename, lastAuto: auto },
        update: { lastRunAt: new Date(), lastStatus: 'ok', lastError: null, lastFile: res.filename, lastAuto: auto },
      });
      await this.prune();
      return res;
    } catch (err: any) {
      const code = String(err?.message ?? 'BACKUP_FAILED').split(':')[0];
      await this.prisma.backupSchedule.upsert({
        where: { id: ID },
        create: { id: ID, lastStatus: 'failed', lastError: code, lastAuto: auto },
        update: { lastStatus: 'failed', lastError: code, lastAuto: auto },
      });
      throw err;
    } finally {
      this.running = false;
    }
  }

  async list() {
    const dir = this.backupsDir();
    const names = (await fs.readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.tar.gz.enc'));
    const rows = await Promise.all(
      names.map(async (n) => {
        const st = await fs.stat(path.join(dir, n));
        return { filename: n, bytes: st.size, createdAt: st.mtime };
      }),
    );
    return rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  private async prune() {
    const r = await this.row();
    if (r.retain <= 0) return;
    const all = await this.list();
    for (const old of all.slice(r.retain)) {
      await fs.unlink(path.join(this.backupsDir(), old.filename)).catch(() => undefined);
    }
  }

  private async tick() {
    try {
      const s = await this.get();
      if (!s.due || !s.autoEnabled || this.running) return;
      // After a failed auto run, wait for the next slot instead of retrying every tick.
      const r = await this.row();
      if (r.lastStatus === 'failed' && r.lastAuto && r.updatedAt > (s.dueSince ?? new Date(0))) return;
      const passphrase = await unprotect(r.secret!);
      await this.execute(passphrase, true);
      this.log.log('Scheduled backup written');
    } catch (err: any) {
      this.log.warn(`Scheduled backup failed: ${String(err?.message ?? err).split(':')[0]}`);
    }
  }

  private backupsDir() {
    return path.resolve(__dirname, '..', '..', '..', '..', 'data', 'backups');
  }
}
