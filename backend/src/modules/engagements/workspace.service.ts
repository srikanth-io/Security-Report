import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_TYPES,
  STANDARD_INTAKE,
  type CreateAuthorization,
  type CreateEngagementContact,
  type CreateIntakeItem,
  type DocumentKind,
  type EngagementStage,
  type UpdateAuthorization,
  type UpdateEngagementContact,
  type UpdateIntakeItem,
} from '@security-report/shared';
import { imageKind } from '../../common/file-type';
import { PrismaService } from '../../prisma/prisma.service';
import { FileBlobService } from '../files/file-blob.service';

const DOCUMENT_FIELDS = { id: true, name: true, kind: true, mime: true, size: true, createdAt: true } as const;

const date = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
/** undefined leaves the column alone, null clears it. */
const dateOrNull = (iso: string | null | undefined) => (iso ? date(iso) : iso);

/** Do the bytes fit the type the file name claims? */
function contentMatches(ext: string, mime: string, buf: Buffer): boolean {
  if (mime.startsWith('image/')) return imageKind(buf) === mime;
  if (ext === 'pdf') return buf.subarray(0, 1024).includes('%PDF-');
  if (ext === 'docx' || ext === 'xlsx') return buf.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (ext === 'msg') return buf.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
  return !buf.includes(0);
}

/**
 * What an engagement needs before testing starts: its stage, the intake list,
 * authorizations, contacts and received documents. None of it is printed.
 */
@Injectable()
export class WorkspaceService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
  ) {}

  private async assertEngagement(id: string) {
    if (!(await this.prisma.engagement.findUnique({ where: { id }, select: { id: true } }))) {
      throw new NotFoundException('ENGAGEMENT_NOT_FOUND');
    }
  }

  /** A row of another engagement counts as not found. */
  private async assertOwned(model: 'intakeItem' | 'authorization' | 'engagementContact', engagementId: string, id: string) {
    const row = await (this.prisma as any)[model].findUnique({ where: { id }, select: { engagementId: true } });
    if (row?.engagementId !== engagementId) throw new NotFoundException('NOT_FOUND');
  }

  private async document(engagementId: string, id: string) {
    const doc = await this.prisma.engagementDocument.findUnique({ where: { id } });
    if (doc?.engagementId !== engagementId) throw new NotFoundException('DOCUMENT_NOT_FOUND');
    return doc;
  }

  async setStage(engagementId: string, stage: EngagementStage) {
    await this.assertEngagement(engagementId);
    return this.prisma.engagement.update({ where: { id: engagementId }, data: { stage }, select: { id: true, stage: true } });
  }

  // -------------------------------------------------------------- intake

  async listIntake(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.intakeItem.findMany({ where: { engagementId }, orderBy: { order: 'asc' } });
  }

  private async nextOrder(engagementId: string) {
    const max = await this.prisma.intakeItem.aggregate({ where: { engagementId }, _max: { order: true } });
    return (max._max.order ?? -1) + 1;
  }

  async createIntake(engagementId: string, input: CreateIntakeItem) {
    await this.assertEngagement(engagementId);
    return this.prisma.intakeItem.create({ data: { ...input, engagementId, order: await this.nextOrder(engagementId) } });
  }

  /** Adds the standard items the list does not have yet. */
  async addStandardIntake(engagementId: string) {
    const have = new Set((await this.listIntake(engagementId)).map((i) => i.label.toLowerCase()));
    const labels = STANDARD_INTAKE.filter((l) => !have.has(l.toLowerCase()));
    const from = await this.nextOrder(engagementId);
    await this.prisma.intakeItem.createMany({ data: labels.map((label, i) => ({ engagementId, label, order: from + i })) });
    return { added: labels.length };
  }

  async updateIntake(engagementId: string, id: string, input: UpdateIntakeItem) {
    await this.assertOwned('intakeItem', engagementId, id);
    return this.prisma.intakeItem.update({ where: { id }, data: input });
  }

  async removeIntake(engagementId: string, id: string) {
    await this.assertOwned('intakeItem', engagementId, id);
    await this.prisma.intakeItem.delete({ where: { id } });
  }

  // ------------------------------------------------------ authorizations

  async listAuthorizations(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.authorization.findMany({
      where: { engagementId },
      orderBy: [{ approvedOn: 'desc' }, { id: 'desc' }],
      include: { document: { select: DOCUMENT_FIELDS } },
    });
  }

  async createAuthorization(engagementId: string, input: CreateAuthorization) {
    await this.assertEngagement(engagementId);
    if (input.documentId) await this.document(engagementId, input.documentId);
    return this.prisma.authorization.create({
      data: {
        ...input,
        engagementId,
        approvedOn: date(input.approvedOn),
        validFrom: dateOrNull(input.validFrom),
        validUntil: dateOrNull(input.validUntil),
      },
    });
  }

  async updateAuthorization(engagementId: string, id: string, input: UpdateAuthorization) {
    await this.assertOwned('authorization', engagementId, id);
    if (input.documentId) await this.document(engagementId, input.documentId);
    const now = await this.prisma.authorization.findUniqueOrThrow({ where: { id } });
    const validFrom = dateOrNull(input.validFrom);
    const validUntil = dateOrNull(input.validUntil);
    const from = validFrom === undefined ? now.validFrom : validFrom;
    const until = validUntil === undefined ? now.validUntil : validUntil;
    if (from && until && from > until) throw new BadRequestException('AUTHORIZATION_DATES_INVALID');
    return this.prisma.authorization.update({
      where: { id },
      data: { ...input, approvedOn: input.approvedOn ? date(input.approvedOn) : undefined, validFrom, validUntil },
    });
  }

  async removeAuthorization(engagementId: string, id: string) {
    await this.assertOwned('authorization', engagementId, id);
    await this.prisma.authorization.delete({ where: { id } });
  }

  // ------------------------------------------------------------ contacts

  async listContacts(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.engagementContact.findMany({ where: { engagementId }, orderBy: [{ emergency: 'desc' }, { name: 'asc' }] });
  }

  async createContact(engagementId: string, input: CreateEngagementContact) {
    await this.assertEngagement(engagementId);
    return this.prisma.engagementContact.create({ data: { ...input, engagementId } });
  }

  async updateContact(engagementId: string, id: string, input: UpdateEngagementContact) {
    await this.assertOwned('engagementContact', engagementId, id);
    return this.prisma.engagementContact.update({ where: { id }, data: input });
  }

  async removeContact(engagementId: string, id: string) {
    await this.assertOwned('engagementContact', engagementId, id);
    await this.prisma.engagementContact.delete({ where: { id } });
  }

  // ----------------------------------------------------------- documents

  async listDocuments(engagementId: string) {
    await this.assertEngagement(engagementId);
    return this.prisma.engagementDocument.findMany({ where: { engagementId }, orderBy: { createdAt: 'desc' }, select: DOCUMENT_FIELDS });
  }

  async uploadDocument(engagementId: string, file: Express.Multer.File | undefined, kind: DocumentKind) {
    await this.assertEngagement(engagementId);
    if (!file?.buffer?.length) throw new BadRequestException('DOCUMENT_NO_FILE');
    if (file.size > DOCUMENT_MAX_BYTES) throw new BadRequestException('DOCUMENT_TOO_LARGE');
    // Browsers send the name as UTF-8; multer reads it as latin1.
    const name = Buffer.from(file.originalname, 'latin1').toString('utf8').replace(/[\\/\x00-\x1f\x7f]/g, '_').slice(-200);
    const ext = name.includes('.') ? name.split('.').pop()!.toLowerCase() : '';
    const mime = Object.hasOwn(DOCUMENT_TYPES, ext) ? DOCUMENT_TYPES[ext]! : null;
    if (!mime || !contentMatches(ext, mime, file.buffer)) throw new BadRequestException('DOCUMENT_TYPE_NOT_ALLOWED');
    const blob = await this.blobs.put('document', mime, file.buffer);
    try {
      return await this.prisma.engagementDocument.create({
        data: { engagementId, name, kind, mime, size: blob.size, blobId: blob.id },
        select: DOCUMENT_FIELDS,
      });
    } catch (err) {
      await this.blobs.remove([blob.id]);
      throw err;
    }
  }

  async openDocument(engagementId: string, id: string) {
    const doc = await this.document(engagementId, id);
    const blob = await this.blobs.get(doc.blobId);
    if (!blob) throw new NotFoundException('DOCUMENT_NOT_FOUND');
    return { name: doc.name, mime: doc.mime, buffer: blob.buffer };
  }

  async removeDocument(engagementId: string, id: string) {
    const doc = await this.document(engagementId, id);
    await this.prisma.engagementDocument.delete({ where: { id } });
    await this.blobs.remove([doc.blobId]);
  }
}
