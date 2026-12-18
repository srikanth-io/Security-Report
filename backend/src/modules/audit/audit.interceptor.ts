import {
  CallHandler,
  ExecutionContext,
  HttpException,
  Inject,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from './audit.service';
import type { AuthenticatedRequest } from '../auth/auth.types';

/**
 * Writes an AuditLog row for every API request (reads and writes, success or
 * failure) with secrets stripped from the body.
 *
 * Why an interceptor and not a decorator per route: every write goes through
 * one place, so a new route is audited the moment it is added. Scope matches
 * CLAUDE.md section 13 ("every create, change, issue and delete is written").
 *
 * HEAD and OPTIONS are ignored. Reads are recorded too, with their query string.
 *
 * Failures write a row too: `error` catches thrown exceptions, assigns the
 * response's statusCode (set by the Nest exception filter before this tap
 * runs), and records the attempt. For a failed login this means a row with
 * actorUserId=null, action="auth.login", statusCode=401 and the redacted
 * body — the username is kept, the password is not.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    @Inject(AuditService) private readonly audit: AuditService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request & AuthenticatedRequest>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const method = req.method.toUpperCase();

    // Every API call is recorded (reads included). CORS preflight and HEAD are noise.
    const skip = method === 'HEAD' || method === 'OPTIONS';
    if (skip) return next.handle();

    const finish = (statusCode: number) => {
      // Fire and forget. A failed audit insert must not break the response.
      void this.write(req, { statusCode }).catch((err) => {
        // eslint-disable-next-line no-console
        console.error('[audit] write failed', err);
      });
    };

    return next.handle().pipe(
      tap({
        next: () => finish(res.statusCode || 200),
        error: (err) => {
          // Interceptors run before the Nest exception filter, so res.statusCode
          // is still the pre-exception default here. Pull the real status from
          // the HttpException itself.
          const status =
            err instanceof HttpException
              ? err.getStatus()
              : res.statusCode && res.statusCode >= 400
                ? res.statusCode
                : 500;
          finish(status);
        },
      }),
    );
  }

  private async write(
    req: Request & AuthenticatedRequest,
    extras: { statusCode: number },
  ) {
    const { entity, entityId } = classify(req.path);
    const action = deriveAction(req.method, req.path);

    let actorUsername: string | null = null;
    if (req.session?.userId) {
      const user = await this.prisma.user.findUnique({
        where: { id: req.session.userId },
        select: { username: true },
      });
      actorUsername = user?.username ?? null;
    }

    await this.audit.record({
      actorUserId: req.session?.userId ?? null,
      actorUsername,
      action,
      entity,
      entityId,
      method: req.method,
      path: req.path,
      statusCode: extras.statusCode,
      ipAddress: req.ip ?? null,
      userAgent: (req.headers['user-agent'] as string) ?? null,
      // Writes keep the body; reads keep their query string so filters are visible.
      diff: req.method === 'GET' ? { query: req.query ?? {} } : (req.body ?? {}),
    });
  }
}

const CUID_LIKE = /^[a-z0-9]{10,}$/i;

/**
 * /api/engagements/abc123           → entity=engagement entityId=abc123
 * /api/engagements/abc123/rounds/d4 → entity=round      entityId=d4
 * /api/rounds/sample/report.pdf     → entity=round      entityId=sample
 * /api/auth/login                   → entity=auth       entityId=""
 * /api/auth/passkeys/x              → entity=passkey    entityId=x
 */
// Action segments (camelCase, e.g. getRound, updateClient) name the operation,
// not the resource, so they are skipped when reading the entity.
const isAction = (seg: string) => /^[a-z]+[A-Z][A-Za-z]*$/.test(seg);

function classify(path: string): { entity: string; entityId: string } {
  const parts = path.replace(/^\/+|\/+$/g, '').split('/');
  if (parts[0] === 'api') parts.shift();
  if (parts.length === 0) return { entity: 'root', entityId: '' };
  const resource = (from: number) => {
    for (let j = from; j >= 0; j--) if (!isAction(parts[j])) return parts[j];
    return parts[0];
  };

  // Walk backwards to find the last id-like segment. Its predecessor (singular)
  // is the entity. If no id-like segment, fall back to the first segment.
  for (let i = parts.length - 1; i >= 0; i--) {
    const seg = parts[i];
    if (seg === 'report.html' || seg === 'report.pdf' || seg.includes('.')) continue;
    if (CUID_LIKE.test(seg) || seg === 'sample') {
      const entity = singular(resource(i - 1));
      return { entity, entityId: seg };
    }
  }
  return { entity: singular(resource(parts.length - 1)), entityId: '' };
}

function singular(s: string): string {
  if (s.endsWith('ies')) return s.slice(0, -3) + 'y';
  if (s.endsWith('ses')) return s.slice(0, -2);
  if (s.endsWith('s')) return s.slice(0, -1);
  return s;
}

/**
 * Human-readable action name. For /api/auth/* routes we keep the whole path
 * after /auth/ so a login, logout, totp-verify and passkey register each
 * land as a distinct action.
 */
function deriveAction(method: string, path: string): string {
  const p = path.replace(/^\/+/, '');
  if (p.startsWith('api/auth/')) {
    const tail = p.slice('api/auth/'.length).split('/').filter(Boolean).join('.');
    return `auth.${tail}`;
  }
  const trimmed = p.replace(/^api\//, '');
  return `${method.toUpperCase()} ${trimmed}`;
}
