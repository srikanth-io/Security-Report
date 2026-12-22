import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AuthService } from './auth.service';
import { TotpService } from './totp.service';
import { PasskeyService } from './passkey.service';
import { Public } from './session.guard';
import { sendEnvelope } from '../../common/api-envelope';
import { AUTH_COOKIE_NAME, SESSION_TTL_MS } from './auth.config';
import { PasswordSchema } from './auth.password';
import type { AuthenticatedRequest, ErrCode } from './auth.types';

function err(code: ErrCode): never {
  throw new UnauthorizedException(code);
}

const PasswordLoginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1),
  totp: z.string().optional(),
  recoveryCode: z.string().optional(),
});
const FirstRunSchema = z.object({
  username: z.string().min(3).max(64),
  password: PasswordSchema,
  fullName: z.string().optional(),
  email: z.string().email().optional(),
});
const ForgotLookupSchema = z.object({ identifier: z.string().trim().min(1).max(254) });
const ChangePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  password: PasswordSchema,
});

const ForgotResetSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: PasswordSchema,
  totp: z.string().optional(),
  recoveryCode: z.string().optional(),
});
const TotpVerifySchema = z.object({ secret: z.string(), code: z.string().length(6) });
const TotpCodeSchema = z.object({ code: z.string().length(6) });
const PasskeyNameSchema = z.object({ name: z.string().min(1).max(64) });

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(TotpService) private readonly totp: TotpService,
    @Inject(PasskeyService) private readonly passkeys: PasskeyService,
  ) {}

  // ------------------------------------------------------------- first run

  @Public()
  @Get('getSignupStatus')
  async firstRunStatus() {
    return { required: await this.auth.isFirstRun() };
  }

  @Public()
  @Post('signup')
  async firstRun(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    const input = FirstRunSchema.parse(body);
    const { userId } = await this.auth.firstRunSetup(input);
    await this.openSession(userId, req, res);
    sendEnvelope(res, 201, { userId });
  }

  // ------------------------------------------------------------- password

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    const input = PasswordLoginSchema.parse(body);
    const userId = await this.auth.verifyPassword(input.identifier, input.password);

    // If TOTP is enabled on this account, require either a valid code or a
    // valid recovery code before opening a session.
    const me = await this.auth.getMe(userId);
    if (me.totpEnabled) {
      if (input.totp) {
        const ok = await this.totp.verifyCode(userId, input.totp);
        if (!ok) err('AUTH_TOTP_INVALID');
      } else if (input.recoveryCode) {
        const ok = await this.auth.consumeRecoveryCode(userId, input.recoveryCode);
        if (!ok) err('AUTH_RECOVERY_INVALID');
      } else {
        // signal to the frontend that a second factor is needed
        sendEnvelope(res, 200, { requiresSecondFactor: true });
        return;
      }
    }

    await this.openSession(userId, req, res);
    sendEnvelope(res, 200, { ok: true });
  }

  // ------------------------------------------------------- forgot password

  /**
   * Step 1: is there an account for this username or email? Also reports
   * whether the account has two-factor on, so the form can ask for a code.
   */
  @Public()
  @Post('forgotPassword')
  @HttpCode(200)
  async forgotLookup(@Body() body: unknown) {
    const input = ForgotLookupSchema.parse(body);
    const user = await this.auth.findAccount(input.identifier);
    return { found: !!user, requiresSecondFactor: !!user?.totpEnabledAt };
  }

  /**
   * Step 2: set a new password. When two-factor is on, a valid code or
   * recovery code is required first. Lockout applies, and every session
   * for the account ends.
   */
  @Public()
  @Post('resetPassword')
  @HttpCode(200)
  async forgotReset(@Body() body: unknown, @Res() res: Response) {
    const input = ForgotResetSchema.parse(body);
    const user = await this.auth.findAccount(input.identifier);
    if (!user) throw new NotFoundException('AUTH_ACCOUNT_NOT_FOUND');
    if (user.lockedUntil && user.lockedUntil > new Date()) err('AUTH_LOCKED_OUT');

    if (user.totpEnabledAt) {
      if (input.totp) {
        const ok = await this.totp.verifyCode(user.id, input.totp);
        if (!ok) { await this.auth.recordFailure(user.id); err('AUTH_TOTP_INVALID'); }
      } else if (input.recoveryCode) {
        const ok = await this.auth.consumeRecoveryCode(user.id, input.recoveryCode);
        if (!ok) { await this.auth.recordFailure(user.id); err('AUTH_RECOVERY_INVALID'); }
      } else {
        sendEnvelope(res, 200, { requiresSecondFactor: true });
        return;
      }
    }

    await this.auth.setPassword(user.id, input.password);
    sendEnvelope(res, 200, { ok: true });
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    if (req.session) await this.auth.destroySession(req.session.sessionId);
    res.clearCookie(AUTH_COOKIE_NAME, { httpOnly: true, sameSite: 'strict' });
    sendEnvelope(res, 200, {});
  }

  /** Signed-in password change; see AuthService.changePassword. */
  @Post('changePassword')
  @HttpCode(200)
  async changePassword(@Body() body: unknown, @Req() req: AuthenticatedRequest, @Res() res: Response) {
    const input = ChangePasswordSchema.parse(body);
    await this.auth.changePassword(req.session!.userId, req.session!.sessionId, input.currentPassword, input.password);
    sendEnvelope(res, 200, { ok: true });
  }

  // ---------------------------------------------------------- sessions

  @Get('listSessions')
  async listSessions(@Req() req: AuthenticatedRequest) {
    return this.auth.listSessions(req.session!.userId, req.session!.sessionId);
  }

  @Delete('revokeSession/:key')
  @HttpCode(200)
  async revokeSession(@Req() req: AuthenticatedRequest, @Param('key') key: string) {
    await this.auth.revokeSession(req.session!.userId, req.session!.sessionId, key);
    return { ok: true };
  }

  @Post('revokeOtherSessions')
  @HttpCode(200)
  async revokeOtherSessions(@Req() req: AuthenticatedRequest) {
    return { ended: await this.auth.revokeOtherSessions(req.session!.userId, req.session!.sessionId) };
  }

  @Get('getCurrentUser')
  async me(@Req() req: AuthenticatedRequest) {
    return this.auth.getMe(req.session!.userId, req.session!.sessionId);
  }

  // ------------------------------------------------------------------ TOTP

  @Post('setupTwoFactor')
  async totpSetupStart(@Req() req: AuthenticatedRequest) {
    return this.totp.setupStart(req.session!.userId);
  }

  @Post('verifyTwoFactor')
  @HttpCode(200)
  async totpVerify(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const input = TotpVerifySchema.parse(body);
    await this.totp.setupVerify(req.session!.userId, input.secret, input.code);
    // Issue a fresh set of recovery codes when TOTP is first enabled.
    const codes = await this.auth.regenerateRecoveryCodes(req.session!.userId);
    return { ok: true, recoveryCodes: codes };
  }

  @Post('disableTwoFactor')
  @HttpCode(200)
  async totpDisable(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const input = TotpCodeSchema.parse(body);
    await this.totp.disable(req.session!.userId, input.code);
    return { ok: true };
  }

  // -------------------------------------------------------- recovery codes

  @Post('regenerateRecoveryCodes')
  async regenerateRecoveryCodes(@Req() req: AuthenticatedRequest) {
    const codes = await this.auth.regenerateRecoveryCodes(req.session!.userId);
    return { codes };
  }

  // -------------------------------------------------------------- passkeys

  @Get('listPasskeys')
  async listPasskeys(@Req() req: AuthenticatedRequest) {
    return this.passkeys.list(req.session!.userId);
  }

  @Post('startPasskeyRegistration')
  async passkeyRegisterStart(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const { name } = PasskeyNameSchema.parse(body);
    return this.passkeys.registerStart(req.session!.userId, name);
  }

  @Post('finishPasskeyRegistration')
  @HttpCode(200)
  async passkeyRegisterFinish(
    @Req() req: AuthenticatedRequest,
    @Body() body: { challengeId: string; name: string; response: any },
  ) {
    await this.passkeys.registerFinish(
      req.session!.userId,
      body.challengeId,
      body.name,
      body.response,
    );
    return { ok: true };
  }

  @Delete('deletePasskey/:id')
  @HttpCode(204)
  async deletePasskey(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.passkeys.delete(req.session!.userId, id);
  }

  @Public()
  @Post('startPasskeyLogin')
  async passkeyLoginStart() {
    return this.passkeys.loginStart();
  }

  @Public()
  @Post('finishPasskeyLogin')
  @HttpCode(200)
  async passkeyLoginFinish(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: { challengeId: string; response: any },
  ) {
    const { userId } = await this.passkeys.loginFinish(body.challengeId, body.response);
    await this.openSession(userId, req, res);
    sendEnvelope(res, 200, { ok: true });
  }

  // ------------------------------------------------------------- internals

  private async openSession(userId: string, req: Request, res: Response) {
    const sid = await this.auth.createSession(userId, {
      userAgent: req.headers['user-agent'],
      ipAddress: req.ip,
    });
    res.cookie(AUTH_COOKIE_NAME, sid, {
      httpOnly: true,
      sameSite: 'strict',
      secure: false, // localhost
      maxAge: SESSION_TTL_MS,
      path: '/',
    });
  }
}
