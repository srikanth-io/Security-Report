import {
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateIncident,
  CreatePhase,
  CreateScopeAsset,
  CreateScopeNote,
  CreateTestAccount,
  CreateTestCase,
  CreateTool,
  UpdateIncident,
  UpdatePhase,
  UpdateScopeAsset,
  UpdateScopeNote,
  UpdateTestAccount,
  UpdateTestCase,
  UpdateTool,
} from '@security-report/shared';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * CRUD for the seven engagement-level sub-resources (CLAUDE.md §9).
 *
 * Each sub-resource is scoped under /engagements/:engagementId/… so the
 * engagement id is always known. We check that the sub-resource row belongs
 * to the named engagement on every update and delete: that stops a stray
 * id-swap from reaching another engagement's data.
 */
@Injectable()
export class EngagementDetailService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private async assertEngagement(id: string) {
    const exists = await this.prisma.engagement.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
  }

  // --------------------------------------------------------- scope assets

  async listAssets(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.scopeAsset.findMany({
      where: { engagementId },
      orderBy: { order: 'asc' },
    });
  }

  async createAsset(engagementId: string, input: CreateScopeAsset) {
    await this.assertEngagement(engagementId);
    const max = await this.prisma.scopeAsset.aggregate({
      where: { engagementId },
      _max: { order: true },
    });
    return this.prisma.scopeAsset.create({
      data: { ...input, engagementId, order: (max._max.order ?? -1) + 1 },
    });
  }

  async updateAsset(engagementId: string, id: string, input: UpdateScopeAsset) {
    await this.ensureOwned('scopeAsset', engagementId, id);
    return this.prisma.scopeAsset.update({ where: { id }, data: input });
  }

  async removeAsset(engagementId: string, id: string) {
    await this.ensureOwned('scopeAsset', engagementId, id);
    await this.prisma.scopeAsset.delete({ where: { id } });
  }

  // --------------------------------------------------------- scope notes

  async listScopeNotes(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.scopeNote.findMany({ where: { engagementId } });
  }

  async createScopeNote(engagementId: string, input: CreateScopeNote) {
    await this.assertEngagement(engagementId);
    return this.prisma.scopeNote.create({ data: { ...input, engagementId } });
  }

  async updateScopeNote(engagementId: string, id: string, input: UpdateScopeNote) {
    await this.ensureOwned('scopeNote', engagementId, id);
    return this.prisma.scopeNote.update({ where: { id }, data: input });
  }

  async removeScopeNote(engagementId: string, id: string) {
    await this.ensureOwned('scopeNote', engagementId, id);
    await this.prisma.scopeNote.delete({ where: { id } });
  }

  // --------------------------------------------------------------- tools

  async listTools(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.toolUsed.findMany({
      where: { engagementId },
      orderBy: { order: 'asc' },
    });
  }

  async createTool(engagementId: string, input: CreateTool) {
    await this.assertEngagement(engagementId);
    const max = await this.prisma.toolUsed.aggregate({
      where: { engagementId },
      _max: { order: true },
    });
    return this.prisma.toolUsed.create({
      data: { ...input, engagementId, order: (max._max.order ?? -1) + 1 },
    });
  }

  async updateTool(engagementId: string, id: string, input: UpdateTool) {
    await this.ensureOwned('toolUsed', engagementId, id);
    return this.prisma.toolUsed.update({ where: { id }, data: input });
  }

  async removeTool(engagementId: string, id: string) {
    await this.ensureOwned('toolUsed', engagementId, id);
    await this.prisma.toolUsed.delete({ where: { id } });
  }

  // -------------------------------------------------------------- phases

  async listPhases(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.methodPhase.findMany({
      where: { engagementId },
      orderBy: { order: 'asc' },
    });
  }

  async createPhase(engagementId: string, input: CreatePhase) {
    await this.assertEngagement(engagementId);
    const max = await this.prisma.methodPhase.aggregate({
      where: { engagementId },
      _max: { order: true },
    });
    return this.prisma.methodPhase.create({
      data: { ...input, engagementId, order: (max._max.order ?? -1) + 1 },
    });
  }

  async updatePhase(engagementId: string, id: string, input: UpdatePhase) {
    await this.ensureOwned('methodPhase', engagementId, id);
    return this.prisma.methodPhase.update({ where: { id }, data: input });
  }

  async removePhase(engagementId: string, id: string) {
    await this.ensureOwned('methodPhase', engagementId, id);
    await this.prisma.methodPhase.delete({ where: { id } });
  }

  // ---------------------------------------------------------- test cases

  async listTestCases(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.testCase.findMany({
      where: { engagementId },
      orderBy: { code: 'asc' },
    });
  }

  async createTestCase(engagementId: string, input: CreateTestCase) {
    await this.assertEngagement(engagementId);
    return this.prisma.testCase.create({ data: { ...input, engagementId } });
  }

  async updateTestCase(engagementId: string, id: string, input: UpdateTestCase) {
    await this.ensureOwned('testCase', engagementId, id);
    return this.prisma.testCase.update({ where: { id }, data: input });
  }

  async removeTestCase(engagementId: string, id: string) {
    await this.ensureOwned('testCase', engagementId, id);
    await this.prisma.testCase.delete({ where: { id } });
  }

  // ------------------------------------------------------- test accounts

  async listTestAccounts(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.testAccount.findMany({ where: { engagementId } });
  }

  async createTestAccount(engagementId: string, input: CreateTestAccount) {
    await this.assertEngagement(engagementId);
    return this.prisma.testAccount.create({ data: { ...input, engagementId } });
  }

  async updateTestAccount(engagementId: string, id: string, input: UpdateTestAccount) {
    await this.ensureOwned('testAccount', engagementId, id);
    return this.prisma.testAccount.update({ where: { id }, data: input });
  }

  async removeTestAccount(engagementId: string, id: string) {
    await this.ensureOwned('testAccount', engagementId, id);
    await this.prisma.testAccount.delete({ where: { id } });
  }

  // ----------------------------------------------------------- incidents

  async listIncidents(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.incidentLog.findMany({
      where: { engagementId },
      orderBy: { date: 'asc' },
    });
  }

  async createIncident(engagementId: string, input: CreateIncident) {
    await this.assertEngagement(engagementId);
    return this.prisma.incidentLog.create({
      data: {
        description: input.description,
        cleanupStatus: input.cleanupStatus,
        date: new Date(`${input.date}T00:00:00.000Z`),
        engagementId,
      },
    });
  }

  async updateIncident(engagementId: string, id: string, input: UpdateIncident) {
    await this.ensureOwned('incidentLog', engagementId, id);
    const data: Record<string, unknown> = { ...input };
    if (input.date) data.date = new Date(`${input.date}T00:00:00.000Z`);
    return this.prisma.incidentLog.update({ where: { id }, data });
  }

  async removeIncident(engagementId: string, id: string) {
    await this.ensureOwned('incidentLog', engagementId, id);
    await this.prisma.incidentLog.delete({ where: { id } });
  }

  // ----------------------------------------------------------- internals

  /**
   * Verify a sub-resource row belongs to the engagement in the URL. Any
   * update or delete call on a row that does not is treated as "not found"
   * so an engagement cannot reach into another's data by guessing an id.
   */
  private async ensureOwned(
    model:
      | 'scopeAsset'
      | 'scopeNote'
      | 'toolUsed'
      | 'methodPhase'
      | 'testCase'
      | 'testAccount'
      | 'incidentLog',
    engagementId: string,
    id: string,
  ) {
    const delegate = (this.prisma as any)[model];
    const row = await delegate.findUnique({
      where: { id },
      select: { engagementId: true },
    });
    if (!row || row.engagementId !== engagementId) {
      throw new NotFoundException('NOT_FOUND');
    }
  }
}
