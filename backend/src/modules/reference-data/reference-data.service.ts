import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  CreateGlossaryTerm,
  CreateReference,
  UpdateGlossaryTerm,
  UpdateReference,
} from '@security-report/shared';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Global reference data that feeds the renderer's Appendix A tables.
 * Not scoped to an engagement — one tester, one tool, one shared vocabulary.
 */
@Injectable()
export class ReferenceDataService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  // --------------------------------------------------------- glossary

  listGlossary() {
    return this.prisma.glossaryTerm.findMany({ orderBy: { term: 'asc' } });
  }

  async createGlossary(input: CreateGlossaryTerm) {
    try {
      return await this.prisma.glossaryTerm.create({ data: input });
    } catch (err: any) {
      if (err?.code === 'P2002') {
        throw new ConflictException('GLOSSARY_TERM_TAKEN');
      }
      throw err;
    }
  }

  async updateGlossary(id: string, input: UpdateGlossaryTerm) {
    try {
      return await this.prisma.glossaryTerm.update({ where: { id }, data: input });
    } catch (err: any) {
      if (err?.code === 'P2025') throw new NotFoundException('GLOSSARY_TERM_NOT_FOUND');
      if (err?.code === 'P2002') throw new ConflictException('GLOSSARY_TERM_TAKEN');
      throw err;
    }
  }

  async removeGlossary(id: string) {
    try {
      await this.prisma.glossaryTerm.delete({ where: { id } });
      return { ok: true };
    } catch (err: any) {
      if (err?.code === 'P2025') throw new NotFoundException('GLOSSARY_TERM_NOT_FOUND');
      throw err;
    }
  }

  // --------------------------------------------------------- references

  listReferences() {
    return this.prisma.reference.findMany({ orderBy: { label: 'asc' } });
  }

  createReference(input: CreateReference) {
    return this.prisma.reference.create({ data: input });
  }

  async updateReference(id: string, input: UpdateReference) {
    try {
      return await this.prisma.reference.update({ where: { id }, data: input });
    } catch (err: any) {
      if (err?.code === 'P2025') throw new NotFoundException('REFERENCE_NOT_FOUND');
      throw err;
    }
  }

  async removeReference(id: string) {
    try {
      await this.prisma.reference.delete({ where: { id } });
      return { ok: true };
    } catch (err: any) {
      if (err?.code === 'P2025') throw new NotFoundException('REFERENCE_NOT_FOUND');
      throw err;
    }
  }
}
