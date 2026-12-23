import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ClientContact, CreateClient, UpdateClient } from '@vapt/shared';
import { PrismaService } from '../../prisma/prisma.service';

/** Contacts are stored as JSON text; every answer carries them as a list. */
function withContacts<T extends { contacts: string | null; notes: string | null }>(client: T) {
  let contacts: ClientContact[] = [];
  try {
    contacts = client.contacts ? JSON.parse(client.contacts) : [];
  } catch {
    // Unreadable text shows as no contacts.
  }
  return { ...client, contacts, notes: client.notes ?? '' };
}

/** The contact list goes into its JSON text column; the other fields are stored as they are. */
const contactsColumn = (contacts: ClientContact[] | undefined) => (contacts ? { contacts: JSON.stringify(contacts) } : {});

@Injectable()
export class ClientsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list() {
    const clients = await this.prisma.client.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        shortCode: true,
        contacts: true,
        notes: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { engagements: true } },
      },
    });
    return clients.map(withContacts);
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
    return withContacts(client);
  }

  async create({ contacts, ...input }: CreateClient) {
    try {
      return withContacts(await this.prisma.client.create({ data: { ...input, ...contactsColumn(contacts) } }));
    } catch (err: any) {
      if (err.code === 'P2002') throw new ConflictException('CLIENT_SHORTCODE_TAKEN');
      throw err;
    }
  }

  async update(id: string, { contacts, ...input }: UpdateClient) {
    try {
      return withContacts(await this.prisma.client.update({ where: { id }, data: { ...input, ...contactsColumn(contacts) } }));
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
      await this.prisma.client.delete({ where: { id } });
    } catch (err: any) {
      if (err.code === 'P2025') throw new NotFoundException('CLIENT_NOT_FOUND');
      throw err;
    }
  }
}
