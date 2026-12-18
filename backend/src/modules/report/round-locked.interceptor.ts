import {
  CallHandler,
  ConflictException,
  ExecutionContext,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Observable } from 'rxjs';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Reject writes to an issued round with ROUND_LOCKED, per CLAUDE.md §13.
 *
 * Any route that changes round-owned data (snapshots, evidence, narrative,
 * roadmap) can bind this interceptor; it looks up the round id from the path
 * and refuses non-GET / non-HEAD methods when the round's status is 'issued'.
 *
 * The write routes don't exist yet — this is wired now so Phase 2 picks it up
 * as soon as it adds them. GET /report.* is unaffected.
 */
@Injectable()
export class RoundLockedInterceptor implements NestInterceptor {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async intercept(ctx: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    const req = ctx.switchToHttp().getRequest<Request>();
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD') return next.handle();

    const roundId = (req.params as { id?: string; roundId?: string }).id
      ?? (req.params as { id?: string; roundId?: string }).roundId;
    if (!roundId) return next.handle();

    const round = await this.prisma.round.findUnique({
      where: { id: roundId },
      select: { status: true },
    });
    if (round?.status === 'issued') throw new ConflictException('ROUND_LOCKED');
    return next.handle();
  }
}
