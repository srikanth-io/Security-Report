import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CLIENT_LOGO_MAX_BYTES, type ClientContact, type CreateClient, type UpdateClient } from '@security-report/shared';
import { imageKind } from '../../common/file-type';
import { PrismaService } from '../../prisma/prisma.service';
import { FileBlobService } from '../files/file-blob.service';

/** Image types a logo may be: they all print in the PDF renderer. */
export const LOGO_MIME = new Set(['image/png', 'image/jpeg', 'image/webp']);

/** Checks an uploaded logo: size, and real type from its bytes. Returns the type. */
export function checkLogo(file: { mimetype: string; size: number; buffer: Buffer } | undefined): string {
  if (!file) throw new BadRequestException('LOGO_NO_FILE');
  if (file.size > CLIENT_LOGO_MAX_BYTES) throw new BadRequestException('LOGO_TOO_LARGE');
  const kind = imageKind(file.buffer);
  if (!kind || !LOGO_MIME.has(kind)) throw new BadRequestException('LOGO_TYPE_NOT_ALLOWED');
  return kind;
}

/** Contacts are stored as JSON text; every answer carries them as a list. */
function shape<T extends { contacts: string | null; notes: string | null; logoBlobId: string | null }>({ logoBlobId, ...client }: T) {
  let contacts: ClientContact[] = [];
  try {
    contacts = client.contacts ? JSON.parse(client.contacts) : [];
  } catch {
    // Unreadable text shows as no contacts.
  }
  // The blob id stays on the server; the app fetches the image from getClientLogo.
  return { ...client, contacts, notes: client.notes ?? '', hasLogo: !!logoBlobId };
}

/** The contact list goes into its JSON text column; the other fields are stored as they are. */
const contactsColumn = (contacts: ClientContact[] | undefined) => (contacts ? { contacts: JSON.stringify(contacts) } : {});

const PROFILE = {
  logoBlobId: true,
  legalName: true,
  address: true,
  registrationNo: true,
  website: true,
  email: true,
  phone: true,
  brandColor: true,
  reportDisclaimer: true,
  reportFooter: true,
} as const;

@Injectable()
export class ClientsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
  ) {}

  async list() {
    const clients = await this.prisma.client.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        shortCode: true,
        contacts: true,
        notes: true,
        ...PROFILE,
        createdAt: true,
        updatedAt: true,
        _count: { select: { engagements: true } },
      },
    });
    return clients.map(shape);
  }

  async get(id: string) {
    const client = await this.prisma.client.findUnique({
      where: { id },
      include: {
        engagements: {
          orderBy: { createdAt: 'desc' },
          select: {
            id: true,
            title: true,
            targetName: true,
            environment: true,
            windowStart: true,
            windowEnd: true,
          },
        },
      },
    });
    if (!client) throw new NotFoundException('CLIENT_NOT_FOUND');
    return shape(client);
  }

  async create({ contacts, ...input }: CreateClient) {
    try {
      return shape(await this.prisma.client.create({ data: { ...input, ...contactsColumn(contacts) } }));
    } catch (err: any) {
      if (err.code === 'P2002') throw new ConflictException('CLIENT_SHORTCODE_TAKEN');
      throw err;
    }
  }

  async update(id: string, { contacts, ...input }: UpdateClient) {
    try {
      return shape(await this.prisma.client.update({ where: { id }, data: { ...input, ...contactsColumn(contacts) } }));
    } catch (err: any) {
      if (err.code === 'P2025') throw new NotFoundException('CLIENT_NOT_FOUND');
      if (err.code === 'P2002') throw new ConflictException('CLIENT_SHORTCODE_TAKEN');
      throw err;
    }
  }

  async remove(id: string) {
    const engagementCount = await this.prisma.engagement.count({
      where: { clientId: id },
    });
    if (engagementCount > 0) {
      // Preserve the historical trail. A client with engagements cannot be
      // deleted; the UI offers rename / archive instead.
      throw new ConflictException('CLIENT_HAS_ENGAGEMENTS');
    }
    try {
      const { logoBlobId } = await this.prisma.client.delete({ where: { id }, select: { logoBlobId: true } });
      await this.blobs.remove([logoBlobId]);
    } catch (err: any) {
      if (err.code === 'P2025') throw new NotFoundException('CLIENT_NOT_FOUND');
      throw err;
    }
  }

  // ------------------------------------------------------------------ logo

  async uploadLogo(id: string, file: { mimetype: string; size: number; buffer: Buffer } | undefined) {
    const mime = checkLogo(file);
    const client = await this.prisma.client.findUnique({ where: { id }, select: { logoBlobId: true } });
    if (!client) throw new NotFoundException('CLIENT_NOT_FOUND');
    // Point the client at the new blob first, then drop the previous one.
    const blob = await this.blobs.put('logo', mime, file!.buffer);
    await this.prisma.client.update({ where: { id }, data: { logoBlobId: blob.id } });
    await this.blobs.remove([client.logoBlobId]);
    return { hasLogo: true };
  }

  async readLogo(id: string) {
    const client = await this.prisma.client.findUnique({ where: { id }, select: { logoBlobId: true } });
    if (!client?.logoBlobId) return null;
    return this.blobs.get(client.logoBlobId);
  }

  async deleteLogo(id: string) {
    const client = await this.prisma.client.findUnique({ where: { id }, select: { logoBlobId: true } });
    if (!client) throw new NotFoundException('CLIENT_NOT_FOUND');
    if (client.logoBlobId) {
      await this.prisma.client.update({ where: { id }, data: { logoBlobId: null } });
      await this.blobs.remove([client.logoBlobId]);
    }
    return { hasLogo: false };
  }
}
