import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CreateClient, UpdateClient } from '@vapt/shared';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ClientsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async list() {
    return this.prisma.client.findMany({
      orderBy: { name: 'asc' },
      select: {
        id: true,
        name: true,
        shortCode: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { engagements: true } },
      },
    });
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
    return client;
  }

  async create(input: CreateClient) {
    try {
      return await this.prisma.client.create({ data: input });
    } catch (err: any) {
      if (err.code === 'P2002') throw new ConflictException('CLIENT_SHORTCODE_TAKEN');
      throw err;
    }
  }

  async update(id: string, input: UpdateClient) {
    try {
      return await this.prisma.client.update({ where: { id }, data: input });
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
