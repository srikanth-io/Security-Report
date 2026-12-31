import { Inject, Injectable, UnauthorizedException, BadRequestException, ConflictException } from '@nestjs/common';
import { authenticator } from 'otplib';
import { SystemPrisma } from '../../prisma/prisma.service';
import type { ErrCode } from './auth.types';

function err(code: ErrCode, HttpCtor: typeof UnauthorizedException | typeof ConflictException | typeof BadRequestException = BadRequestException): never {
  throw new HttpCtor(code);
}

@Injectable()
export class TotpService {
  constructor(@Inject(SystemPrisma) private readonly prisma: SystemPrisma) {}

  /**
   * Generates a TOTP secret and the otpauth:// URI the frontend renders as a QR
   * code. The secret is not stored until verify() succeeds — this keeps a
   * half-finished setup from locking the account out.
   */
  async setupStart(userId: string): Promise<{ secret: string; otpauthUri: string }> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { username: true, totpEnabledAt: true },
    });
    if (user.totpEnabledAt) err('AUTH_TOTP_ALREADY_SET', ConflictException);
    const secret = authenticator.generateSecret();
    const otpauthUri = authenticator.keyuri(user.username, 'Security Report Manager', secret);
    return { secret, otpauthUri };
  }

  /** Finishes setup: verifies the first code and stores the secret. */
  async setupVerify(userId: string, secret: string, code: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { totpEnabledAt: true },
    });
    if (user.totpEnabledAt) err('AUTH_TOTP_ALREADY_SET', ConflictException);
    if (!authenticator.verify({ token: code, secret })) {
      err('AUTH_TOTP_INVALID');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpSecret: secret, totpEnabledAt: new Date() },
    });
  }

  /** Verifies a code against a user's stored secret. */
  async verifyCode(userId: string, code: string): Promise<boolean> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { totpSecret: true, totpEnabledAt: true },
    });
    if (!user.totpSecret || !user.totpEnabledAt) return false;
    return authenticator.verify({ token: code, secret: user.totpSecret });
  }

  /** Verifies the current code, then wipes the secret. */
  async disable(userId: string, code: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { totpSecret: true, totpEnabledAt: true },
    });
    if (!user.totpSecret || !user.totpEnabledAt) err('AUTH_TOTP_NOT_SET');
    if (!authenticator.verify({ token: code, secret: user.totpSecret })) {
      err('AUTH_TOTP_INVALID');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { totpSecret: null, totpEnabledAt: null },
    });
  }
}
