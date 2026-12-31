import { CallHandler, ExecutionContext, Inject, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request } from 'express';
import { Observable, tap } from 'rxjs';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { LiveService } from './live.service';

/**
 * Sends a change notice after every write that worked, so a new route is live
 * the moment it is added. Skipped: what only concerns the person (sign-in,
 * profile), POST routes that change nothing, and the MCP message itself, whose
 * tools call the normal routes. A public route that changes a company's people
 * names that company in `req.changedCompany`.
 */
const QUIET = /^\/api\/(auth|profile|mcp)(\/|$)|\/(validate|preview|calculate|pick)[A-Z][A-Za-z]*$/;

@Injectable()
export class LiveInterceptor implements NestInterceptor {
  constructor(@Inject(LiveService) private readonly live: LiveService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request & AuthenticatedRequest>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next.handle();
    return next.handle().pipe(
      tap(() => {
        const company = QUIET.test(req.route?.path ?? '') ? req.changedCompany : req.session?.organizationId;
        if (company) this.live.notify(company, tabOf(req.headers['x-tab-id']));
      }),
    );
  }
}

export const tabOf = (v: unknown) => (typeof v === 'string' && /^[\w-]{1,64}$/.test(v) ? v : null);
