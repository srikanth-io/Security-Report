import { MiddlewareConsumer, Module, NestModule, RequestMethod } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { TotpService } from './totp.service';
import { PasskeyService } from './passkey.service';
import { SessionGuard } from './session.guard';
import { createRateLimiter } from '../../common/rate-limit.middleware';

@Module({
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
    const passkeysLogin = createRateLimiter(20);
    const forgot = createRateLimiter(10); // lookup and reset, 10/min per IP
    // MiddlewareConsumer paths are relative to the global prefix (`/api`),
    // not absolute — passing `api/auth/login` would double-prefix to
    // `/api/api/auth/login` and never fire.
    consumer
      .apply(authLogin).forRoutes({ path: 'auth/login', method: RequestMethod.POST })
      .apply(forgot).forRoutes(
        { path: 'auth/forgot/lookup', method: RequestMethod.POST },
        { path: 'auth/forgot/reset', method: RequestMethod.POST },
      )
      .apply(authFirstRun).forRoutes({ path: 'auth/first-run', method: RequestMethod.POST })
      .apply(passkeysLogin).forRoutes(
        { path: 'auth/passkeys/login-start', method: RequestMethod.POST },
        { path: 'auth/passkeys/login-finish', method: RequestMethod.POST },
      );
  }
}
