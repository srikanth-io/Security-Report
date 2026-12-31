import { Injectable, Logger } from '@nestjs/common';
import { decryptFile, encryptFile } from '../files/file-storage';
import { SystemPrisma } from '../../prisma/prisma.service';

export type Mail = { to: string; subject: string; html: string; text: string };

const QUEUE = 'mail_retry';
/** A message that was read stays hidden this long, so a crash while sending only delays it. */
const HIDDEN_S = 120;
const MAX_WAIT_S = 3600;
const GIVE_UP_MS = 24 * 3600_000;

/**
 * Emails that could not be sent, kept in Supabase (pgmq) so a restart does not
 * lose them. Encrypted with the file key: an invitation email holds a link that
 * lets a person in. Set up by deploy/supabase-jobs.sql; without that or without
 * the key nothing is kept.
 */
@Injectable()
export class MailQueue {
  private readonly log = new Logger(MailQueue.name);
  private readonly key = fileKey();
  private busy = false;

  constructor(private readonly db: SystemPrisma) {}

  async add(mail: Mail): Promise<boolean> {
    if (!this.key) return false;
    const sealed = encryptFile(this.key, QUEUE, Buffer.from(JSON.stringify(mail))).toString('base64');
    try {
      await this.db.$queryRaw`SELECT pgmq.send(${QUEUE}, ${JSON.stringify({ sealed })}::jsonb, 30)`;
      return true;
    } catch (e) {
      this.log.warn(`could not keep the email for another try: ${reason(e)}`);
      return false;
    }
  }

  /** Tries every email that is due. `send` throws when it fails. */
  async retry(send: (mail: Mail) => Promise<unknown>): Promise<void> {
    if (!this.key || this.busy) return;
    this.busy = true;
    try {
      const due = await this.db.$queryRaw<{ id: bigint; tries: number; since: Date; sealed: string }[]>`
        SELECT msg_id AS id, read_ct AS tries, enqueued_at AS since, message->>'sealed' AS sealed
        FROM pgmq.read(${QUEUE}, ${HIDDEN_S}::int, 5)`;
      for (const m of due) await this.retryOne(m, send);
    } catch (e) {
      // Not set up, or the database is away for a moment.
      this.log.debug(`retry skipped: ${reason(e)}`);
    } finally {
      this.busy = false;
    }
  }

  private async retryOne(m: { id: bigint; tries: number; since: Date; sealed: string }, send: (mail: Mail) => Promise<unknown>) {
    let mail: Mail;
    try {
      mail = JSON.parse(decryptFile(this.key!, QUEUE, Buffer.from(m.sealed, 'base64')).toString()) as Mail;
    } catch {
      this.log.error(`queued email ${m.id} cannot be read with this FILE_ENCRYPTION_KEY; dropped`);
      return this.drop(m.id);
    }
    try {
      await send(mail);
    } catch (e) {
      if (isRefused(e) || Date.now() - m.since.getTime() > GIVE_UP_MS) {
        this.log.error(`gave up on "${mail.subject}" to ${mail.to}: ${reason(e)}`);
        return this.drop(m.id);
      }
      const wait = Math.min(30 * 2 ** m.tries, MAX_WAIT_S);
      await this.db.$queryRaw`SELECT msg_id FROM pgmq.set_vt(${QUEUE}, ${m.id}::bigint, ${wait}::int)`;
      return;
    }
    this.log.log(`sent "${mail.subject}" to ${mail.to} on try ${m.tries + 1}`);
    await this.drop(m.id);
  }

  private drop(id: bigint) {
    return this.db.$queryRaw`SELECT pgmq.delete(${QUEUE}, ${id}::bigint)`;
  }
}

/** The mail server said no for good (an unknown address). A refused sign-in is a setting to fix, so that is tried again. */
export function isRefused(e: unknown) {
  const { code, responseCode } = e as { code?: string; responseCode?: number };
  return code !== 'EAUTH' && !!responseCode && responseCode >= 500;
}

function fileKey() {
  const hex = process.env.FILE_ENCRYPTION_KEY?.trim() ?? '';
  return /^[0-9a-f]{64}$/i.test(hex) ? Buffer.from(hex, 'hex') : null;
}

const reason = (e: unknown) => (e as Error).message.trim().split('\n').pop();
