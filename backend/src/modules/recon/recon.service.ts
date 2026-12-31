import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import type { CreateEnumItem, EnumTool, ImportEnum, StartEnumRun, UpdateEnumItem } from '@security-report/shared';
import { currentCompany } from '../../prisma/company-context';
import { PrismaService, SystemPrisma } from '../../prisma/prisma.service';
import { parseImport, type ParsedItem } from './recon.parsers';
import { splitTarget, startRun, toolAvailability, type RunHandle } from './recon.runner';

const MAX_PARALLEL_RUNS = 2;
const IMPORT_MAX_BYTES = 20 * 1024 * 1024;

/**
 * Enumeration for one engagement: items recorded by hand, imported from tool
 * output, or produced by runs. A run is allowed only against a target that
 * is a scope asset (or a host/subdomain under one, or a host already
 * enumerated from one) and is not named in an exclusion note.
 */
@Injectable()
export class ReconService implements OnModuleInit {
  private readonly active = new Map<string, RunHandle>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SystemPrisma) private readonly system: SystemPrisma,
  ) {}

  /** Runs cannot survive a restart: close any left in "running". */
  async onModuleInit() {
    await this.system.enumRun.updateMany({
      where: { status: 'running' },
      data: { status: 'failed', error: 'RECON_RUN_INTERRUPTED', finishedAt: new Date() },
    });
  }

  /**
   * Tools run on this server, from its network. Only the company that runs the
   * server may use them; for the others every tool is unavailable and they
   * import tool output instead.
   */
  private async availability(refresh = false) {
    const found = await toolAvailability(refresh);
    if (currentCompany().isHost) return found;
    return Object.fromEntries(Object.keys(found).map((tool) => [tool, false])) as typeof found;
  }

  private async ensureEngagement(engagementId: string) {
    const e = await this.prisma.engagement.findUnique({ where: { id: engagementId }, select: { id: true } });
    if (!e) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
  }

  // ------------------------------------------------------------- items

  async listItems(engagementId: string) {
    await this.ensureEngagement(engagementId);
    return this.prisma.enumItem.findMany({
      where: { engagementId },
      orderBy: [{ kind: 'asc' }, { value: 'asc' }],
    });
  }

  async createItem(engagementId: string, input: CreateEnumItem) {
    await this.ensureEngagement(engagementId);
    try {
      return await this.prisma.enumItem.create({ data: { ...input, engagementId, source: 'manual' } });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new ConflictException('RECON_ITEM_EXISTS');
      throw err;
    }
  }

  async updateItem(engagementId: string, id: string, input: UpdateEnumItem) {
    await this.ensureItem(engagementId, id);
    try {
      return await this.prisma.enumItem.update({ where: { id }, data: input });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new ConflictException('RECON_ITEM_EXISTS');
      throw err;
    }
  }

  async removeItem(engagementId: string, id: string) {
    await this.ensureItem(engagementId, id);
    await this.prisma.enumItem.delete({ where: { id } });
  }

  async clearItems(engagementId: string, kind?: string) {
    await this.ensureEngagement(engagementId);
    const res = await this.prisma.enumItem.deleteMany({ where: { engagementId, ...(kind ? { kind } : {}) } });
    return { deleted: res.count };
  }

  private async ensureItem(engagementId: string, id: string) {
    const row = await this.prisma.enumItem.findUnique({ where: { id }, select: { engagementId: true } });
    if (!row || row.engagementId !== engagementId) throw new NotFoundException('NOT_FOUND');
  }

  private async saveItems(engagementId: string, items: ParsedItem[], source: 'import' | 'run', tool?: string, runId?: string) {
    if (items.length === 0) return 0;
    const res = await this.prisma.enumItem.createMany({
      data: items.map((it) => ({ engagementId, kind: it.kind, value: it.value, detail: it.detail ?? null, source, tool, runId })),
      skipDuplicates: true,
    });
    return res.count;
  }

  // ------------------------------------------------------------- import

  async importFile(engagementId: string, file: Express.Multer.File, meta: ImportEnum) {
    await this.ensureEngagement(engagementId);
    if (file.size > IMPORT_MAX_BYTES) throw new BadRequestException('RECON_IMPORT_TOO_LARGE');
    const text = file.buffer.toString('utf8');
    if (text.includes('\u0000')) throw new BadRequestException('RECON_IMPORT_NOT_TEXT');
    const items = parseImport(meta.format, text, meta.kind ?? 'other');
    const added = await this.saveItems(engagementId, items, 'import', meta.format);
    return { parsed: items.length, added };
  }

  // --------------------------------------------------------------- runs

  tools() {
    return this.availability(true);
  }

  async listRuns(engagementId: string) {
    await this.ensureEngagement(engagementId);
    return this.prisma.enumRun.findMany({
      where: { engagementId },
      orderBy: { startedAt: 'desc' },
      take: 50,
      select: { id: true, tool: true, target: true, status: true, startedAt: true, finishedAt: true, exitCode: true, error: true, itemCount: true },
    });
  }

  async getRun(engagementId: string, id: string) {
    const run = await this.prisma.enumRun.findUnique({ where: { id } });
    if (!run || run.engagementId !== engagementId) throw new NotFoundException('RECON_RUN_NOT_FOUND');
    return run;
  }

  /** Scope targets the UI can offer: asset hosts, then enumerated hosts/subdomains under them. */
  async targets(engagementId: string) {
    const scope = await this.scopeOf(engagementId);
    return {
      assets: scope.assets,
      discovered: scope.discovered.filter((h) => !scope.assets.includes(h)),
    };
  }

  private async scopeOf(engagementId: string) {
    await this.ensureEngagement(engagementId);
    const [assets, notes, enumerated] = await Promise.all([
      this.prisma.scopeAsset.findMany({ where: { engagementId }, select: { name: true, url: true } }),
      this.prisma.scopeNote.findMany({ where: { engagementId, kind: 'exclusion' }, select: { text: true } }),
      this.prisma.enumItem.findMany({
        where: { engagementId, kind: { in: ['subdomain', 'host'] } },
        select: { value: true },
      }),
    ]);
    const hosts = new Set<string>();
    for (const a of assets) {
      for (const raw of [a.url, a.name]) {
        const t = raw ? splitTarget(raw) : null;
        if (t && /[.:]/.test(t.host)) hosts.add(t.host);
      }
    }
    const list = [...hosts];
    const under = (h: string) => list.some((s) => h === s || h.endsWith(`.${s}`));
    const discovered = [
      ...new Set(
        enumerated
          .map((e) => splitTarget(e.value)?.host)
          .filter((h): h is string => !!h && under(h)),
      ),
    ];
    // IPs resolved from in-scope names are recorded as host items with the name in detail.
    const resolved = await this.prisma.enumItem.findMany({
      where: { engagementId, kind: 'host', detail: { not: null } },
      select: { value: true, detail: true },
    });
    for (const r of resolved) {
      const parent = r.detail?.split(/\s*·\s*/)[0];
      if (parent && under(parent.toLowerCase())) discovered.push(r.value.toLowerCase());
    }
    // Hosts and IPs named in exclusion notes. A target is excluded when it is
    // one of them or sits under one ("admin.example.com" does not exclude
    // "example.com", but it does exclude "x.admin.example.com").
    const exclusions = [
      ...new Set(
        notes.flatMap((n) =>
          (n.text.toLowerCase().match(/[a-z0-9*][a-z0-9.*-]*\.[a-z0-9-]{2,}|\d{1,3}(?:\.\d{1,3}){3}/g) ?? []).map((h) =>
            h.replace(/^\*\./, '').replace(/\.$/, ''),
          ),
        ),
      ),
    ];
    return { assets: list, discovered: [...new Set(discovered)], under, exclusions };
  }

  async startRun(engagementId: string, input: StartEnumRun) {
    const target = splitTarget(input.target);
    if (!target) throw new BadRequestException('RECON_TARGET_INVALID');
    const scope = await this.scopeOf(engagementId);
    const inScope = scope.under(target.host) || scope.discovered.includes(target.host);
    if (!inScope) throw new ForbiddenException('RECON_TARGET_OUT_OF_SCOPE');
    if (scope.exclusions.some((x) => target.host === x || target.host.endsWith(`.${x}`))) {
      throw new ForbiddenException('RECON_TARGET_EXCLUDED');
    }

    const avail = await this.availability();
    if (!avail[input.tool]) throw new BadRequestException('RECON_TOOL_UNAVAILABLE');
    if (this.active.size >= MAX_PARALLEL_RUNS) throw new ConflictException('RECON_TOO_MANY_RUNS');

    const run = await this.prisma.enumRun.create({
      data: { engagementId, tool: input.tool, target: input.target.trim(), status: 'running' },
    });
    let handle: RunHandle;
    try {
      handle = startRun(input.tool as EnumTool, target);
    } catch {
      await this.prisma.enumRun.update({ where: { id: run.id }, data: { status: 'failed', error: 'RECON_RUN_FAILED', finishedAt: new Date() } });
      throw new BadRequestException('RECON_RUN_FAILED');
    }
    this.active.set(run.id, handle);
    void this.finish(engagementId, run.id, input.tool, handle);
    return run;
  }

  private async finish(engagementId: string, runId: string, tool: string, handle: RunHandle) {
    try {
      const res = await handle.done;
      const cancelled = (await this.prisma.enumRun.findUnique({ where: { id: runId }, select: { status: true } }))?.status === 'cancelled';
      const added = await this.saveItems(engagementId, res.items, 'run', tool, runId);
      await this.prisma.enumRun.update({
        where: { id: runId },
        data: {
          status: cancelled ? 'cancelled' : res.exitCode === 0 || res.items.length > 0 ? 'done' : 'failed',
          exitCode: res.exitCode,
          output: res.output,
          itemCount: added,
          finishedAt: new Date(),
        },
      });
    } catch (e: any) {
      await this.prisma.enumRun
        .update({
          where: { id: runId },
          data: { status: 'failed', error: e?.code === 'ENOENT' ? 'RECON_TOOL_UNAVAILABLE' : 'RECON_RUN_FAILED', finishedAt: new Date() },
        })
        .catch(() => undefined);
    } finally {
      this.active.delete(runId);
    }
  }

  async cancelRun(engagementId: string, id: string) {
    const run = await this.getRun(engagementId, id);
    if (run.status !== 'running') return run;
    await this.prisma.enumRun.update({ where: { id }, data: { status: 'cancelled' } });
    this.active.get(id)?.cancel();
    return { ...run, status: 'cancelled' };
  }

  async removeRun(engagementId: string, id: string) {
    const run = await this.getRun(engagementId, id);
    if (run.status === 'running') throw new ConflictException('RECON_RUN_ACTIVE');
    await this.prisma.enumRun.delete({ where: { id } });
  }
}
