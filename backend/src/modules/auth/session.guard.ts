import {
  CanActivate,
  ExecutionContext,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthService } from './auth.service';
import { AUTH_COOKIE_NAME } from './auth.config';
import type { AuthenticatedRequest, ErrCode } from './auth.types';

export const PUBLIC_ROUTE = 'PUBLIC_ROUTE';
/** Decorator that marks a route handler as open to unauthenticated callers. */
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

function err(code: ErrCode): never {
  throw new UnauthorizedException(code);
}

@Injectable()
export class SessionGuard implements CanActivate {
  // Explicit @Inject keeps DI working under esbuild/tsx, which emits weaker
  // parameter metadata than tsc for class dependencies that aren't exported
  // from the same package graph.
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(Reflector) private readonly reflector: Reflector,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest<Request & AuthenticatedRequest>();
    const sid = req.cookies?.[AUTH_COOKIE_NAME];
    if (!sid) err('AUTH_SESSION_EXPIRED');

    const session = await this.auth.readSession(sid);
    if (!session) err('AUTH_SESSION_EXPIRED');

    // If no account exists yet, every call must reach the first-run endpoint
    // instead of pretending to be authenticated.
    if (await this.auth.isFirstRun()) err('AUTH_SETUP_REQUIRED');

    req.session = { sessionId: sid, userId: session.userId };
    return true;
  }
}
