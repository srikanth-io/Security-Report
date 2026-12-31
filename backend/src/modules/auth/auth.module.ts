import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TotpService } from './totp.service';
import { PasskeyService } from './passkey.service';
import { SessionGuard } from './session.guard';
import { OrganizationsModule } from '../organizations/organizations.module';
import { createRateLimiter } from '../../common/rate-limit.middleware';

@Module({
  imports: [OrganizationsModule],
  controllers: [AuthController],
  providers: [
    AuthService,
    TotpService,
    PasskeyService,
    // Global session guard — every route needs @Public() to opt out.
    { provide: APP_GUARD, useClass: SessionGuard },
  ],
  exports: [AuthService],
})
export class AuthModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    // Rate limits on unauthenticated attack surfaces. The lockout counter
    // still runs after; this fires BEFORE argon2 so we don't amortise CPU.
    const authLogin = createRateLimiter(10); // 10/min per IP
    const authFirstRun = createRateLimiter(5);
    // Slower, because its answer says whether a username or email is taken.
    const accountRequest = createRateLimiter(5, 10 * 60_000); // 5 per 10 min per IP
    const inviteRead = createRateLimiter(20);
    const passkeysLogin = createRateLimiter(20);
    const forgot = createRateLimiter(10); // 10/min per IP
    // MiddlewareConsumer paths are relative to the global prefix (`/api`),
    // not absolute — passing `api/auth/login` would double-prefix to
    // `/api/api/auth/login` and never fire.
    consumer
      .apply(authLogin).forRoutes({ path: 'auth/login', method: RequestMethod.POST })
      .apply(forgot).forRoutes(
        { path: 'auth/resetPassword', method: RequestMethod.POST },
      )
      .apply(authFirstRun).forRoutes(
        { path: 'auth/signup', method: RequestMethod.POST },
        { path: 'auth/acceptInvite', method: RequestMethod.POST },
      )
      .apply(accountRequest).forRoutes({ path: 'auth/requestAccount', method: RequestMethod.POST })
      .apply(inviteRead).forRoutes({ path: 'auth/readInvite', method: RequestMethod.POST })
      .apply(passkeysLogin).forRoutes(
        { path: 'auth/startPasskeyLogin', method: RequestMethod.POST },
        { path: 'auth/finishPasskeyLogin', method: RequestMethod.POST },
      );
  }
}
