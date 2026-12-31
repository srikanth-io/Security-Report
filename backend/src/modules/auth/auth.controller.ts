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
import { OrganizationsService } from '../organizations/organizations.service';
import { MailService } from '../mail/mail.service';
import { Public } from './session.guard';
import { sendEnvelope } from '../../common/api-envelope';
import { AUTH_COOKIE_NAME, SESSION_TTL_MS } from './auth.config';
import { NewApiTokenSchema } from './api-token';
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
  // Lowercase letters, dots and hyphens only (user decision 2026-12-23).
  username: z.string().min(3).max(64).regex(/^[a-z.-]+$/),
  password: PasswordSchema,
  fullName: z.string().max(200).optional(),
  // Supabase Auth signs people in by email, so every account needs one.
  email: z.string().email().max(254),
  companyName: z.string().trim().min(1).max(120).optional(),
});
const InviteTokenSchema = z.object({ token: z.string().min(1).max(100) });
const AcceptInviteSchema = FirstRunSchema.omit({ companyName: true }).extend(InviteTokenSchema.shape);
const RequestAccountSchema = FirstRunSchema.omit({ companyName: true });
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
const DeleteAccountSchema = z.object({
  password: z.string().min(1).max(256),
  totp: z.string().optional(),
  recoveryCode: z.string().optional(),
  confirm: z.literal('DELETE'),
});

const ConfirmPasswordSchema = z.object({ password: z.string().min(1).max(256) });
const CreateApiTokenSchema = NewApiTokenSchema.extend(ConfirmPasswordSchema.shape);
const TotpVerifySchema = z.object({ secret: z.string(), code: z.string().length(6) });
const TotpCodeSchema = z.object({ code: z.string().length(6) });
const PasskeyNameSchema = z.object({ name: z.string().min(1).max(64) });

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(TotpService) private readonly totp: TotpService,
    @Inject(PasskeyService) private readonly passkeys: PasskeyService,
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(MailService) private readonly mail: MailService,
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

  /** What an invitation link is for. The token travels in the body, so it stays out of logs. */
  @Public()
  @Post('readInvite')
  @HttpCode(200)
  readInvite(@Body() body: unknown) {
    return this.organizations.readInvite(InviteTokenSchema.parse(body).token);
  }

  @Public()
  @Post('acceptInvite')
  async acceptInvite(@Body() body: unknown, @Req() req: Request & AuthenticatedRequest, @Res() res: Response) {
    const { userId, organizationId } = await this.auth.acceptInvite(AcceptInviteSchema.parse(body));
    await this.openSession(userId, req, res);
    req.changedCompany = organizationId;
    sendEnvelope(res, 201, { userId });
  }

  /** Create account on the sign-in page. Opens no session: an owner has to approve it first. */
  @Public()
  @Post('requestAccount')
  @HttpCode(202)
  async requestAccount(@Body() body: unknown, @Req() req: Request & AuthenticatedRequest) {
    req.changedCompany = await this.auth.requestAccount(RequestAccountSchema.parse(body));
    return { ok: true };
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
        if (!ok) {
          await this.auth.recordFailure(userId);
          err('AUTH_TOTP_INVALID');
        }
      } else if (input.recoveryCode) {
        const ok = await this.auth.consumeRecoveryCode(userId, input.recoveryCode);
        if (!ok) {
          await this.auth.recordFailure(userId);
          err('AUTH_RECOVERY_INVALID');
        }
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
   * Sets a new password without being signed in. An authenticator or recovery
   * code is always required: without one there is no proof of who is asking.
   * An unknown account, an account without two-factor and a wrong code all get
   * the same answer, so this cannot be used to find accounts. An account
   * without two-factor is reset on the host with `account:reset-password`.
   */
  @Public()
  @Post('resetPassword')
  @HttpCode(200)
  async forgotReset(@Body() body: unknown) {
    const input = ForgotResetSchema.parse(body);
    const user = await this.auth.findAccount(input.identifier);
    if (!user?.totpEnabledAt || (user.lockedUntil && user.lockedUntil > new Date())) err('AUTH_RESET_REFUSED');

    const ok = input.totp
      ? await this.totp.verifyCode(user.id, input.totp)
      : await this.auth.consumeRecoveryCode(user.id, input.recoveryCode ?? '');
    if (!ok) {
      await this.auth.recordFailure(user.id);
      err('AUTH_RESET_REFUSED');
    }

    await this.auth.setPassword(user.id, input.password);
    if (user.email) await this.mail.sendPasswordChanged(user.email, { username: user.username, at: new Date() });
    return { ok: true };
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
    const contact = await this.auth.contactFor(req.session!.userId);
    if (contact?.email) await this.mail.sendPasswordChanged(contact.email, { username: contact.username, at: new Date() });
    sendEnvelope(res, 200, { ok: true });
  }

  /**
   * Deletes the account, permanently; the only owner of a company takes the
   * company's data with them (see OrganizationsService.deleteAccount). Needs the
   * password, the second factor when two-factor is on (authenticator code or a
   * recovery code) and the word DELETE. Ends with the sign-in cookie cleared.
   */
  @Post('deleteAccount')
  @HttpCode(200)
  async deleteAccount(@Body() body: unknown, @Req() req: AuthenticatedRequest, @Res() res: Response) {
    const input = DeleteAccountSchema.parse(body);
    const userId = req.session!.userId;
    const { totpEnabled } = await this.auth.confirmPassword(userId, input.password);
    if (totpEnabled) {
      const ok = input.totp
        ? await this.totp.verifyCode(userId, input.totp)
        : input.recoveryCode
          ? await this.auth.consumeRecoveryCode(userId, input.recoveryCode)
          : false;
      if (!ok) {
        await this.auth.recordFailure(userId);
        err(input.totp || !input.recoveryCode ? 'AUTH_TOTP_INVALID' : 'AUTH_RECOVERY_INVALID');
      }
    }
    await this.organizations.deleteAccount(userId);
    res.clearCookie(AUTH_COOKIE_NAME, { httpOnly: true, sameSite: 'strict' });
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

  // ---------------------------------------------------------- API tokens
  // For AI agents (MCP). A token cannot reach these routes itself.

  @Get('listApiTokens')
  listApiTokens(@Req() req: AuthenticatedRequest) {
    return this.auth.listApiTokens(req.session!.userId);
  }

  @Post('createApiToken')
  async createApiToken(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const { password, ...input } = CreateApiTokenSchema.parse(body);
    await this.auth.confirmPassword(req.session!.userId, password);
    return this.auth.createApiToken(req.session!.userId, input);
  }

  @Delete('revokeApiToken/:id')
  @HttpCode(200)
  async revokeApiToken(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.auth.revokeApiToken(req.session!.userId, id);
    return { ok: true };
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
  async regenerateRecoveryCodes(@Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const { password } = ConfirmPasswordSchema.parse(body);
    await this.auth.confirmPassword(req.session!.userId, password);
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
      // HTTPS only behind the production proxy; local development is plain http.
      secure: process.env.TRUST_PROXY === '1',
      maxAge: SESSION_TTL_MS,
      path: '/',
    });
  }
}
