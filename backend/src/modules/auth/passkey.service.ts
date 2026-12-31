import { Inject, Injectable, BadRequestException, ConflictException, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';

import { SystemPrisma } from '../../prisma/prisma.service';
import { IdentityService } from '../identity/identity.service';
import { SupabaseAuthError } from '../identity/supabase-auth';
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
 * Passkey (WebAuthn) service. With SUPABASE_AUTH on, Supabase Auth runs both
 * ceremonies and keeps the passkeys; otherwise this app does, in "Passkey".
 *
 * Challenges live in-memory with a 60-second TTL. For a single-user local app
 * this is the cheapest safe choice — no DB round trip, no cleanup job, and a
 * restart simply invalidates in-flight ceremonies, which is fine.
 */
@Injectable()
export class PasskeyService {
  constructor(
    @Inject(SystemPrisma) private readonly prisma: SystemPrisma,
    @Inject(IdentityService) private readonly identity: IdentityService,
  ) {}

  /** Runs a Supabase Auth passkey call and turns its errors into this app's codes. */
  private async supabase<T>(run: () => Promise<T>): Promise<T> {
    try {
      return await run();
    } catch (e) {
      if (!(e instanceof SupabaseAuthError)) throw e;
      if (/challenge/.test(e.code)) err('AUTH_CHALLENGE_EXPIRED');
      if (/not_found/.test(e.code)) err('AUTH_PASSKEY_UNKNOWN');
      if (/webauthn|passkey|validation/.test(e.code)) err('AUTH_PASSKEY_VERIFY_FAILED');
      throw this.identity.unavailable(e);
    }
  }

  /** The person's email and id in Supabase Auth, linking them first if needed. */
  private person(userId: string) {
    return this.supabase(async () => {
      const authId = await this.identity.link(userId);
      const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
      if (!authId || !user.email) throw new BadRequestException('AUTH_EMAIL_REQUIRED');
      return { authId, email: user.email };
    });
  }

  /** For the profile menu, which must load during an outage too. */
  async count(userId: string): Promise<number> {
    const { auth } = this.identity;
    if (!auth) return this.prisma.passkey.count({ where: { userId } });
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { authId: true } });
    if (!user?.authId) return 0;
    return auth.listPasskeys(user.authId).then((l) => l.length, () => 0);
  }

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
    const { auth } = this.identity;
    if (auth) {
      const { authId, email } = await this.person(userId);
      return this.supabase(async () => {
        if ((await auth.listPasskeys(authId)).some((p) => p.name === name)) err('AUTH_PASSKEY_NAME_TAKEN');
        return { ...(await auth.startPasskeyRegistration(email)), passkeyName: name };
      });
    }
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
    const { auth } = this.identity;
    if (auth) {
      const { email } = await this.person(userId);
      return this.supabase(() => auth.finishPasskeyRegistration(email, challengeId, response, name));
    }
    const pending = this.readChallenge(challengeId);
    if (!pending || pending.kind !== 'register' || pending.userId !== userId) {
      err('AUTH_CHALLENGE_EXPIRED');
    }

    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: WEBAUTHN_ORIGIN,
      expectedRPID: WEBAUTHN_RP_ID,
    }).catch(() => err('AUTH_PASSKEY_VERIFY_FAILED')); // it throws on a wrong site or challenge
    if (!verification.verified || !verification.registrationInfo) {
      err('AUTH_PASSKEY_VERIFY_FAILED');
    }

    const { credential } = verification.registrationInfo;
    const transports = response.response?.transports;
    await this.prisma.passkey.create({
      data: {
        userId,
        name,
        credentialId: credential.id,
        publicKey: Buffer.from(credential.publicKey).toString('base64url'),
        counter: credential.counter,
        transports: transports?.length ? JSON.stringify(transports) : null,
      },
    });
  }

  // ----------------------------------------------- authentication ceremony

  async loginStart() {
    const { auth } = this.identity;
    if (auth) return this.supabase(() => auth.startPasskeyLogin());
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
    const { auth } = this.identity;
    if (auth) {
      const authId = await this.supabase(() => auth.finishPasskeyLogin(challengeId, response));
      const user = await this.prisma.user.findUnique({ where: { authId }, select: { id: true } });
      if (!user) err('AUTH_PASSKEY_UNKNOWN');
      return { userId: user.id };
    }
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
      credential: {
        id: passkey.credentialId,
        publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
        counter: passkey.counter,
        transports: passkey.transports ? JSON.parse(passkey.transports) : undefined,
      },
    }).catch(() => err('AUTH_PASSKEY_VERIFY_FAILED'));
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
    const { auth } = this.identity;
    if (auth) {
      const { authId } = await this.person(userId);
      return this.supabase(() => auth.listPasskeys(authId));
    }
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
    const { auth } = this.identity;
    if (auth) {
      const { authId } = await this.person(userId);
      return this.supabase(() => auth.deletePasskey(authId, id));
    }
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
