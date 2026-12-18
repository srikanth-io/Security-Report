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
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { AuthService } from './auth.service';
import { TotpService } from './totp.service';
import { PasskeyService } from './passkey.service';
import { Public } from './session.guard';
import { AUTH_COOKIE_NAME, SESSION_TTL_MS } from './auth.config';
import type { AuthenticatedRequest, ErrCode } from './auth.types';

function err(code: ErrCode): never {
  throw new UnauthorizedException(code);
}

const PasswordLoginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
  totp: z.string().optional(),
  recoveryCode: z.string().optional(),
});
// Password policy mirrors the frontend first-run UI (§14, defence in depth):
// ≥12 characters with three of upper/lower/digit/symbol.
const PASSWORD_CLASSES = [/[A-Z]/, /[a-z]/, /\d/, /[^A-Za-z0-9]/] as const;
const FirstRunSchema = z.object({
  username: z.string().min(3).max(64),
  password: z
    .string()
    .min(12, 'Password must be at least 12 characters')
    .refine(
      (pw) => PASSWORD_CLASSES.filter((re) => re.test(pw)).length >= 3,
      'Password must include three of: upper case, lower case, digit, symbol',
    ),
  fullName: z.string().optional(),
  email: z.string().email().optional(),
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
  @Get('first-run')
  async firstRunStatus() {
    return { required: await this.auth.isFirstRun() };
  }

  @Public()
  @Post('first-run')
  async firstRun(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    const input = FirstRunSchema.parse(body);
    const { userId } = await this.auth.firstRunSetup(input);
    await this.openSession(userId, req, res);
    res.status(201).json({ userId });
  }

  // ------------------------------------------------------------- password

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: unknown, @Req() req: Request, @Res() res: Response) {
    const input = PasswordLoginSchema.parse(body);
    const userId = await this.auth.verifyPassword(input.username, input.password);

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
        res.status(200).json({ requiresSecondFactor: true });
        return;
      }
    }

    await this.openSession(userId, req, res);
    res.status(200).json({ ok: true });
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: AuthenticatedRequest, @Res() res: Response) {
    if (req.session) await this.auth.destroySession(req.session.sessionId);
    res.clearCookie(AUTH_COOKIE_NAME, { httpOnly: true, sameSite: 'strict' });
    res.status(204).end();
  }

  @Get('me')
  async me(@Req() req: AuthenticatedRequest) {
    return this.auth.getMe(req.session!.userId);
  }

  // ------------------------------------------------------------------ TOTP

  @Post('2fa/setup')
  async totpSetupStart(@Req() req: AuthenticatedRequest) {
    return this.totp.setupStart(req.session!.userId);
  }

  @Post('2fa/verify')
  @HttpCode(200)
  async totpVerify(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const input = TotpVerifySchema.parse(body);
    await this.totp.setupVerify(req.session!.userId, input.secret, input.code);
    // Issue a fresh set of recovery codes when TOTP is first enabled.
    const codes = await this.auth.regenerateRecoveryCodes(req.session!.userId);
    return { ok: true, recoveryCodes: codes };
  }

  @Post('2fa/disable')
  @HttpCode(200)
  async totpDisable(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const input = TotpCodeSchema.parse(body);
    await this.totp.disable(req.session!.userId, input.code);
    return { ok: true };
  }

  // -------------------------------------------------------- recovery codes

  @Post('recovery-codes')
  async regenerateRecoveryCodes(@Req() req: AuthenticatedRequest) {
    const codes = await this.auth.regenerateRecoveryCodes(req.session!.userId);
    return { codes };
  }

  // -------------------------------------------------------------- passkeys

  @Get('passkeys')
  async listPasskeys(@Req() req: AuthenticatedRequest) {
    return this.passkeys.list(req.session!.userId);
  }

  @Post('passkeys/register-start')
  async passkeyRegisterStart(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const { name } = PasskeyNameSchema.parse(body);
    return this.passkeys.registerStart(req.session!.userId, name);
  }

  @Post('passkeys/register-finish')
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

  @Delete('passkeys/:id')
  @HttpCode(204)
  async deletePasskey(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.passkeys.delete(req.session!.userId, id);
  }

  @Public()
  @Post('passkeys/login-start')
  async passkeyLoginStart() {
    return this.passkeys.loginStart();
  }

  @Public()
  @Post('passkeys/login-finish')
  @HttpCode(200)
  async passkeyLoginFinish(
    @Req() req: Request,
    @Res() res: Response,
    @Body() body: { challengeId: string; response: any },
  ) {
    const { userId } = await this.passkeys.loginFinish(body.challengeId, body.response);
    await this.openSession(userId, req, res);
    res.status(200).json({ ok: true });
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
