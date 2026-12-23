import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { ApplyChecklist, SaveChecklistTemplate } from '@vapt/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { BUILTIN_TEMPLATES } from './checklist.seed';

const CODE_MAX = 40;

/**
 * Checklist builder: reusable templates of test cases. Applying a template
 * writes TestCase rows to an engagement (its coverage checklist). Items with
 * `appliesTo` become one case per enumerated item of that kind, so the
 * checklist follows what enumeration found.
 */
@Injectable()
export class ChecklistService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async seed() {
    // Every company gets its own copy of the built-in checklists.
    if ((await this.prisma.checklistTemplate.count({ where: { builtIn: true } })) >= BUILTIN_TEMPLATES.length) return;
    for (const t of BUILTIN_TEMPLATES) {
      const exists = await this.prisma.checklistTemplate.findFirst({ where: { name: t.name }, select: { id: true } });
      if (exists) continue;
      await this.prisma.checklistTemplate.create({
        data: {
          name: t.name,
          framework: t.framework,
          description: t.description,
          builtIn: true,
          items: { create: t.items.map((it, order) => ({ ...it, order })) },
        },
      });
    }
  }

  async list() {
    await this.seed();
    const rows = await this.prisma.checklistTemplate.findMany({
      orderBy: [{ builtIn: 'desc' }, { name: 'asc' }],
      include: { _count: { select: { items: true } } },
    });
    return rows.map(({ _count, ...t }) => ({ ...t, itemCount: _count.items }));
  }

  async get(id: string) {
    await this.seed();
    const t = await this.prisma.checklistTemplate.findUnique({
      where: { id },
      include: { items: { orderBy: { order: 'asc' } } },
    });
    if (!t) throw new NotFoundException('CHECKLIST_NOT_FOUND');
    return t;
  }

  async create(input: SaveChecklistTemplate) {
    this.assertUniqueCodes(input);
    try {
      return await this.prisma.checklistTemplate.create({
        data: {
          name: input.name,
          framework: input.framework,
          description: input.description,
          items: { create: input.items.map((it, order) => ({ ...it, order })) },
        },
        include: { items: { orderBy: { order: 'asc' } } },
      });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new ConflictException('CHECKLIST_NAME_TAKEN');
      throw err;
    }
  }

  async update(id: string, input: SaveChecklistTemplate) {
    const t = await this.get(id);
    if (t.builtIn) throw new ForbiddenException('CHECKLIST_BUILTIN_READONLY');
    this.assertUniqueCodes(input);
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.checklistItem.deleteMany({ where: { templateId: id } });
        return tx.checklistTemplate.update({
          where: { id },
          data: {
            name: input.name,
            framework: input.framework,
            description: input.description ?? null,
            items: { create: input.items.map((it, order) => ({ ...it, order })) },
          },
          include: { items: { orderBy: { order: 'asc' } } },
        });
      });
    } catch (err: any) {
      if (err?.code === 'P2002') throw new ConflictException('CHECKLIST_NAME_TAKEN');
      throw err;
    }
  }

  async duplicate(id: string, name: string) {
    const t = await this.get(id);
    return this.create({
      name,
      framework: t.framework,
      description: t.description ?? undefined,
      items: t.items.map((it) => ({
        code: it.code,
        title: it.title,
        category: it.category ?? undefined,
        owaspRef: it.owaspRef ?? undefined,
        phase: it.phase ?? undefined,
        howTo: it.howTo ?? undefined,
        appliesTo: (it.appliesTo ?? undefined) as any,
      })),
    });
  }

  async remove(id: string) {
    const t = await this.get(id);
    if (t.builtIn) throw new ForbiddenException('CHECKLIST_BUILTIN_READONLY');
    await this.prisma.checklistTemplate.delete({ where: { id } });
  }

  private assertUniqueCodes(input: SaveChecklistTemplate) {
    const codes = input.items.map((i) => i.code.toLowerCase());
    if (new Set(codes).size !== codes.length) throw new ConflictException('CHECKLIST_DUPLICATE_CODE');
  }

  /** Cases the template would write; also used for the preview. */
  private async plan(engagementId: string, input: ApplyChecklist) {
    const t = await this.get(input.templateId);
    const [enumItems, phases, existing] = await Promise.all([
      this.prisma.enumItem.findMany({ where: { engagementId }, select: { kind: true, value: true }, orderBy: { value: 'asc' } }),
      this.prisma.methodPhase.findMany({ where: { engagementId }, select: { id: true, name: true } }),
      this.prisma.testCase.findMany({ where: { engagementId }, select: { code: true } }),
    ]);
    const taken = new Set(existing.map((e) => e.code.toLowerCase()));
    const phaseId = (name?: string | null) =>
      name ? phases.find((p) => p.name.toLowerCase() === name.toLowerCase())?.id : undefined;

    const cases: Array<{ code: string; title: string; owaspRef?: string; phaseId?: string }> = [];
    for (const it of t.items) {
      const targets = input.perItem && it.appliesTo ? enumItems.filter((e) => e.kind === it.appliesTo) : [];
      if (targets.length === 0) {
        cases.push({ code: it.code.slice(0, CODE_MAX), title: it.title, owaspRef: it.owaspRef ?? undefined, phaseId: phaseId(it.phase) });
        continue;
      }
      targets.forEach((e, i) => {
        cases.push({
          code: `${it.code}-${String(i + 1).padStart(2, '0')}`.slice(0, CODE_MAX),
          title: `${it.title} — ${e.value}`.slice(0, 200),
          owaspRef: it.owaspRef ?? undefined,
          phaseId: phaseId(it.phase),
        });
      });
    }
    const fresh = cases.filter((c) => !taken.has(c.code.toLowerCase()));
    return { template: t, cases: fresh, skipped: cases.length - fresh.length };
  }

  async preview(engagementId: string, input: ApplyChecklist) {
    await this.ensureEngagement(engagementId);
    const p = await this.plan(engagementId, input);
    return { create: p.cases.length, skipped: p.skipped, sample: p.cases.slice(0, 8) };
  }

  async apply(engagementId: string, input: ApplyChecklist) {
    await this.ensureEngagement(engagementId);
    const p = await this.plan(engagementId, input);
    const res = await this.prisma.testCase.createMany({
      data: p.cases.map((c) => ({ ...c, engagementId, result: 'not-tested' })),
      skipDuplicates: true,
    });
    return { created: res.count, skipped: p.skipped + (p.cases.length - res.count) };
  }

  private async ensureEngagement(engagementId: string) {
    const e = await this.prisma.engagement.findUnique({ where: { id: engagementId }, select: { id: true } });
    if (!e) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
  }
}
