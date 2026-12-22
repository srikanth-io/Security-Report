import { Inject, Injectable, BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';

// @simplewebauthn/server is pinned at 10.0.1: its response types live in
// @simplewebauthn/types (not a direct dependency), so take them from the
// verify functions, and use the v10 field names (credentialID /
// credentialPublicKey, `authenticator`), not the v11 `credential` object.
type RegistrationResponseJSON = Parameters<typeof verifyRegistrationResponse>[0]['response'];
type AuthenticationResponseJSON = Parameters<typeof verifyAuthenticationResponse>[0]['response'];
import { PrismaService } from '../../prisma/prisma.service';
import {
  WEBAUTHN_CHALLENGE_TTL_MS,
  WEBAUTHN_ORIGIN,
  WEBAUTHN_RP_ID,
  WEBAUTHN_RP_NAME,
} from './auth.config';
import type { ErrCode } from './auth.types';

type ChallengeKind = 'register' | 'login';
interface PendingChallenge {
  kind: ChallengeKind;
  challenge: string;
  userId?: string; // present for register
  expiresAt: number;
}

function err(code: ErrCode): never {
  throw new BadRequestException(code);
}

/**
 * Passkey (WebAuthn) service.
 *
 * Challenges live in-memory with a 60-second TTL. For a single-user local app
 * this is the cheapest safe choice — no DB round trip, no cleanup job, and a
 * restart simply invalidates in-flight ceremonies, which is fine.
 */
@Injectable()
export class PasskeyService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  private challenges = new Map<string, PendingChallenge>();

  private storeChallenge(id: string, data: Omit<PendingChallenge, 'expiresAt'>) {
    this.challenges.set(id, {
      ...data,
      expiresAt: Date.now() + WEBAUTHN_CHALLENGE_TTL_MS,
    });
  }

  private readChallenge(id: string): PendingChallenge | null {
    const c = this.challenges.get(id);
    if (!c) return null;
    if (c.expiresAt < Date.now()) {
      this.challenges.delete(id);
      return null;
    }
    this.challenges.delete(id);
    return c;
  }

  // ------------------------------------------------- registration ceremony

  async registerStart(userId: string, name: string) {
    const existing = await this.prisma.passkey.findFirst({
      where: { userId, name },
    });
    if (existing) err('AUTH_PASSKEY_NAME_TAKEN');

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { passkeys: true },
    });

    const options = await generateRegistrationOptions({
      rpName: WEBAUTHN_RP_NAME,
      rpID: WEBAUTHN_RP_ID,
      userName: user.username,
      userDisplayName: user.displayName ?? user.fullName ?? user.username,
      attestationType: 'none',
      excludeCredentials: user.passkeys.map((p) => ({
        id: p.credentialId,
        transports: p.transports ? JSON.parse(p.transports) : undefined,
      })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'preferred',
      },
    });

    const challengeId = cryptoRandomId();
    this.storeChallenge(challengeId, {
      kind: 'register',
      challenge: options.challenge,
      userId,
    });
    return { challengeId, options, passkeyName: name };
  }

  async registerFinish(
    userId: string,
    challengeId: string,
    name: string,
    response: RegistrationResponseJSON,
  ) {
    const pending = this.readChallenge(challengeId);
    if (!pending || pending.kind !== 'register' || pending.userId !== userId) {
      err('AUTH_CHALLENGE_EXPIRED');
    }

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: WEBAUTHN_ORIGIN,
      expectedRPID: WEBAUTHN_RP_ID,
    });
    if (!verification.verified || !verification.registrationInfo) {
      err('AUTH_PASSKEY_VERIFY_FAILED');
    }

    const { credentialID, credentialPublicKey, counter } = verification.registrationInfo;
    const transports = response.response?.transports;
    await this.prisma.passkey.create({
      data: {
        userId,
        name,
        credentialId: credentialID,
        publicKey: Buffer.from(credentialPublicKey).toString('base64url'),
        counter,
        transports: transports?.length ? JSON.stringify(transports) : null,
      },
    });
  }

  // ----------------------------------------------- authentication ceremony

  async loginStart() {
    // Resident-key / discoverable credential flow: the browser picks the
    // credential, so we do not pass allowCredentials. The user never types a
    // username.
    const options = await generateAuthenticationOptions({
      rpID: WEBAUTHN_RP_ID,
      userVerification: 'preferred',
    });
    const challengeId = cryptoRandomId();
    this.storeChallenge(challengeId, {
      kind: 'login',
      challenge: options.challenge,
    });
    return { challengeId, options };
  }

  async loginFinish(
    challengeId: string,
    response: AuthenticationResponseJSON,
  ): Promise<{ userId: string }> {
    const pending = this.readChallenge(challengeId);
    if (!pending || pending.kind !== 'login') {
      err('AUTH_CHALLENGE_EXPIRED');
    }

    const credentialId = response.id;
    const passkey = await this.prisma.passkey.findUnique({
      where: { credentialId },
    });
    if (!passkey) err('AUTH_PASSKEY_UNKNOWN');

    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: WEBAUTHN_ORIGIN,
      expectedRPID: WEBAUTHN_RP_ID,
      authenticator: {
        credentialID: passkey.credentialId,
        credentialPublicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
        counter: passkey.counter,
        transports: passkey.transports ? JSON.parse(passkey.transports) : undefined,
      },
    });
    if (!verification.verified) err('AUTH_PASSKEY_VERIFY_FAILED');

    await this.prisma.passkey.update({
      where: { id: passkey.id },
      data: {
        counter: verification.authenticationInfo.newCounter,
        lastUsedAt: new Date(),
      },
    });

    return { userId: passkey.userId };
  }

  // -------------------------------------------------------------- management

  async list(userId: string) {
    const rows = await this.prisma.passkey.findMany({
      where: { userId },
      select: {
        id: true,
        name: true,
        createdAt: true,
        lastUsedAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    return rows;
  }

  async delete(userId: string, id: string) {
    const match = await this.prisma.passkey.findFirst({ where: { id, userId } });
    if (!match) throw new UnauthorizedException('AUTH_PASSKEY_UNKNOWN');
    await this.prisma.passkey.delete({ where: { id } });
  }
}

// Unguessable id that maps a request back to its pending WebAuthn challenge.
// Math.random is not suitable here — a predictable id lets one client fetch
// another ceremony's pending challenge within its 60 s TTL.
function cryptoRandomId(): string {
  return randomBytes(16).toString('hex');
}
