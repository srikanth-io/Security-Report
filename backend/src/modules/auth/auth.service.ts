import { Inject, Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { randomBytes, createHash } from 'node:crypto';
import { networkInterfaces } from 'node:os';

/**
 * This machine's network (LAN) IPv4 addresses, for the profile menu: the app is
 * bound to 127.0.0.1, so the request address is always loopback. Virtual
 * adapters (Hyper-V / WSL / Docker / VirtualBox / VMware) are skipped. Read from
 * the OS only; nothing is sent anywhere.
 */
/** Public handle for a session: a hash of its id, so the id itself is never sent. */
function sessionKey(id: string): string {
  return createHash('sha256').update(`session:${id}`).digest('hex').slice(0, 24);
}

function lanAddresses(): string[] {
  const virtual = /vEthernet|WSL|docker|VirtualBox|VMware|Hyper-V|br-|veth|Loopback/i;
  const out: string[] = [];
  for (const [name, addrs] of Object.entries(networkInterfaces())) {
    if (virtual.test(name)) continue;
    for (const a of addrs ?? []) if (a.family === 'IPv4' && !a.internal) out.push(a.address);
  }
  return out;
}
import { PasskeyService } from './passkey.service';
import { SystemPrisma } from '../../prisma/prisma.service';
import { IdentityService } from '../identity/identity.service';
import { OrganizationsService } from '../organizations/organizations.service';
import {
  LOCKOUT_MS,
  LOCKOUT_THRESHOLD,
  RECOVERY_CODE_COUNT,
  SESSION_IDLE_REFRESH_MS,
  SESSION_TTL_MS,
} from './auth.config';
import type { ErrCode } from './auth.types';
import { hashApiToken, newApiToken, TOKEN_LIMIT, type NewApiToken, type TokenScope } from './api-token';

function err(code: ErrCode, HttpCtor: typeof UnauthorizedException = UnauthorizedException): never {
  throw new HttpCtor(code);
}

/**
 * A real argon2id hash of a throwaway value, computed once at startup and
 * reused on unknown-username login attempts. A hand-written placeholder
 * string would be rejected on parse by argon2, so verify() would short-circuit
 * and defeat the constant-time intent — the time-to-401 would be measurably
 * different between "user exists" and "user does not".
 *
 * The password it hashes is not a secret: even if an attacker knows it,
 * verifying it against an unknown username still fails with "user not found".
 */
let DECOY_HASH: string | null = null;
async function getDecoyHash(): Promise<string> {
  if (DECOY_HASH) return DECOY_HASH;
  DECOY_HASH = await argon2.hash('decoy-for-constant-time-login', { type: argon2.argon2id });
  return DECOY_HASH;
}

@Injectable()
export class AuthService {
  constructor(
    @Inject(SystemPrisma) private readonly prisma: SystemPrisma,
    @Inject(OrganizationsService) private readonly organizations: OrganizationsService,
    @Inject(IdentityService) private readonly identity: IdentityService,
    @Inject(PasskeyService) private readonly passkeys: PasskeyService,
  ) {}

  // ------------------------------------------------------------- first run

  async isFirstRun(): Promise<boolean> {
    return (await this.prisma.user.count()) === 0;
  }

  /** Creates the host company and its owner. Works only while no account exists. */
  async firstRunSetup(input: {
    username: string;
    password: string;
    fullName?: string;
    email?: string;
    companyName?: string;
  }) {
    if (!(await this.isFirstRun())) {
      err('AUTH_SETUP_ALREADY_DONE', ConflictException);
    }
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    try {
      const user = await this.prisma.user.create({
        data: {
          username: input.username,
          passwordHash,
          fullName: input.fullName,
          email: input.email?.trim().toLowerCase(),
          role: 'owner',
          organization: { create: { name: input.companyName ?? 'My company', isHost: true } },
        },
      });
      return { userId: user.id };
    } catch (e: any) {
      // Only one host company can exist, so the second of two sign-ups fails here.
      if (e?.code === 'P2002') err('AUTH_SETUP_ALREADY_DONE', ConflictException);
      throw e;
    }
  }

  /** Creates an account from an invitation link, and its company when the link is for a new one. */
  async acceptInvite(input: { token: string; username: string; password: string; fullName?: string; email?: string }) {
    // Refuse a bad link before spending time on the password hash.
    await this.organizations.readInvite(input.token);
    const email = input.email?.trim().toLowerCase();
    if (await this.organizations.accountTaken(input.username, email)) err('AUTH_ACCOUNT_TAKEN', ConflictException);
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    try {
      return await this.prisma.$transaction(async (tx) => {
        const place = await this.organizations.consumeInvite(tx, input.token);
        const user = await tx.user.create({
          data: { ...place, username: input.username, passwordHash, fullName: input.fullName, email },
          select: { id: true },
        });
        return { userId: user.id, organizationId: place.organizationId };
      });
    } catch (e: any) {
      if (e?.code === 'P2002') err('AUTH_ACCOUNT_TAKEN', ConflictException);
      throw e;
    }
  }

  /** Asks for an account. Nothing opens until an owner approves it (OrganizationsService.approveRequest). Returns the company asked. */
  async requestAccount(input: { username: string; password: string; fullName?: string; email: string }) {
    const { password, ...who } = input;
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    return this.organizations.requestAccount({ ...who, email: who.email.trim().toLowerCase(), passwordHash });
  }

  // -------------------------------------------------------------- password

  /** Verify password and apply lockout rules. Returns userId on success. */
  async verifyPassword(identifier: string, password: string): Promise<string> {
    const user = await this.findAccount(identifier);
    if (!user) {
      // Constant-time-ish: still run a full argon2id verify against a real
      // pre-computed decoy hash so an attacker cannot tell "unknown username"
      // from "wrong password" by timing. The verify always fails.
      // Someone still waiting for approval is told so, but only with the right password.
      const waiting = await this.organizations.findRequest(identifier.trim());
      const ok = await argon2.verify(waiting?.passwordHash ?? (await getDecoyHash()), password).catch(() => false);
      if (waiting && ok) err('AUTH_APPROVAL_PENDING');
      err('AUTH_INVALID_CREDENTIALS');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      err('AUTH_LOCKED_OUT');
    }
    const ok = await this.identity.checkPassword(user, password);
    if (!ok) {
      await this.onFailedLogin(user.id);
      err('AUTH_INVALID_CREDENTIALS');
    }
    // The failure counter is cleared in createSession, once the second factor
    // has passed too. Clearing it here would let someone who knows the
    // password keep guessing codes without ever being locked out.
    return user.id;
  }

  /**
   * Finds the one account by username or by email. Emails are stored
   * lowercased (see firstRunSetup), so the email comparison lowercases the input.
   */
  async findAccount(identifier: string) {
    const value = identifier.trim();
    return this.prisma.user.findFirst({
      where: { OR: [{ username: value }, { email: value.toLowerCase() }] },
    });
  }

  /** Who to notify about an account event (e.g. a password change). */
  async contactFor(userId: string) {
    return this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, username: true } });
  }

  /** Replaces the password hash and clears lockout. Ends every existing session. */
  /**
   * Signed-in password change. Checks the current password first (a wrong
   * one counts toward lockout), then stores the new hash and signs out every
   * other session. The current session stays signed in.
   */
  async changePassword(userId: string, keepSessionId: string, current: string, next: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('AUTH_SESSION_EXPIRED');
    if (user.lockedUntil && user.lockedUntil > new Date()) throw new UnauthorizedException('AUTH_LOCKED_OUT');
    const ok = await this.identity.checkPassword(user, current);
    if (!ok) {
      await this.onFailedLogin(user.id);
      throw new UnauthorizedException('AUTH_INVALID_CREDENTIALS');
    }
    const passwordHash = await argon2.hash(next, { type: argon2.argon2id });
    await this.identity.change(userId, { password: next });
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.session.deleteMany({ where: { userId, NOT: { id: keepSessionId } } }),
    ]);
  }

  /** Re-checks the password before a destructive action; a wrong one counts toward lockout. */
  async confirmPassword(userId: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('AUTH_SESSION_EXPIRED');
    if (user.lockedUntil && user.lockedUntil > new Date()) throw new UnauthorizedException('AUTH_LOCKED_OUT');
    const ok = await this.identity.checkPassword(user, password);
    if (!ok) {
      await this.onFailedLogin(user.id);
      throw new UnauthorizedException('AUTH_INVALID_CREDENTIALS');
    }
    return { totpEnabled: !!user.totpEnabledAt };
  }

  async setPassword(userId: string, password: string) {
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    await this.identity.change(userId, { password });
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
      // A reset is how an account is taken back, so agents lose access too.
      this.prisma.apiToken.deleteMany({ where: { userId } }),
    ]);
  }

  /** Counts a failed factor during password reset toward the same lockout. */
  async recordFailure(userId: string) {
    await this.onFailedLogin(userId);
  }

  private async onFailedLogin(userId: string) {
    const u = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: { increment: 1 } },
    });
    if (u.failedLoginAttempts >= LOCKOUT_THRESHOLD) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { lockedUntil: new Date(Date.now() + LOCKOUT_MS) },
      });
    }
  }

  // -------------------------------------------------------------- sessions

  async createSession(userId: string, meta: { userAgent?: string; ipAddress?: string }) {
    await this.identity.tryLink(userId);
    // Shift the last sign-in into "previous" before recording this one.
    const prev = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { lastLoginAt: true, sessions: { orderBy: { createdAt: "desc" }, take: 1, select: { ipAddress: true, userAgent: true } } },
    });
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        lastLoginAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
        ...(prev?.lastLoginAt
          ? {
              previousLoginAt: prev.lastLoginAt,
              previousLoginIp: prev.sessions[0]?.ipAddress ?? null,
              previousLoginAgent: prev.sessions[0]?.userAgent ?? null,
            }
          : {}),
      },
    });
    const session = await this.prisma.session.create({
      data: {
        // The id is the cookie value, so it must be unguessable (a cuid is not).
        id: randomBytes(32).toString('base64url'),
        userId,
        expiresAt: new Date(Date.now() + SESSION_TTL_MS),
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      },
    });
    return session.id;
  }

  async readSession(sessionId: string) {
    const s = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: {
        user: { select: { username: true, role: true, organizationId: true, organization: { select: { isHost: true } } } },
      },
    });
    if (!s) return null;
    if (s.expiresAt <= new Date()) {
      await this.prisma.session.delete({ where: { id: sessionId } }).catch(() => undefined);
      return null;
    }
    // Idle refresh so an active session's lastSeen stays current without a
    // DB write per request.
    if (Date.now() - s.lastSeenAt.getTime() > SESSION_IDLE_REFRESH_MS) {
      await this.prisma.session.update({
        where: { id: sessionId },
        data: { lastSeenAt: new Date() },
      });
    }
    const { username, role, organizationId, organization } = s.user;
    return { userId: s.userId, username, role, organizationId, isHost: organization.isHost };
  }

  /** Whether a stream opened by this session may stay open. Unlike readSession, this is not activity of the person. */
  async sessionAlive(sessionId: string, organizationId: string): Promise<boolean> {
    return (await this.prisma.session.count({ where: { id: sessionId, expiresAt: { gt: new Date() }, user: { organizationId } } })) > 0;
  }

  /**
   * Signed-in sessions of this user for Settings → Security. The session id is
   * the cookie value, so it never leaves the server: each row carries `key`, a
   * one-way hash of it, which is what revokeSession takes back.
   */
  async listSessions(userId: string, currentSessionId: string) {
    const rows = await this.prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { lastSeenAt: 'desc' },
      select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, userAgent: true, ipAddress: true },
    });
    return rows.map(({ id, ...r }) => ({ ...r, key: sessionKey(id), current: id === currentSessionId }));
  }

  /** Ends one other session by its key; unknown keys and the current session are ignored. */
  async revokeSession(userId: string, currentSessionId: string, key: string) {
    const rows = await this.prisma.session.findMany({ where: { userId }, select: { id: true } });
    const hit = rows.find((r) => r.id !== currentSessionId && sessionKey(r.id) === key);
    if (hit) await this.prisma.session.delete({ where: { id: hit.id } }).catch(() => undefined);
  }

  /** Ends every session of this user except the current one. Returns how many ended. */
  async revokeOtherSessions(userId: string, currentSessionId: string) {
    const { count } = await this.prisma.session.deleteMany({ where: { userId, NOT: { id: currentSessionId } } });
    return count;
  }

  async destroySession(sessionId: string) {
    await this.prisma.session.delete({ where: { id: sessionId } }).catch(() => undefined);
  }

  // ------------------------------------------------------------ API tokens

  async readApiToken(token: string) {
    const t = await this.prisma.apiToken.findUnique({
      where: { tokenHash: hashApiToken(token) },
      include: {
        user: { select: { username: true, role: true, organizationId: true, organization: { select: { isHost: true } } } },
      },
    });
    if (!t || t.expiresAt <= new Date()) return null;
    if (!t.lastUsedAt || Date.now() - t.lastUsedAt.getTime() > SESSION_IDLE_REFRESH_MS) {
      // updateMany: a token revoked in the meantime is no error.
      await this.prisma.apiToken.updateMany({ where: { id: t.id }, data: { lastUsedAt: new Date() } });
    }
    const { username, role, organizationId, organization } = t.user;
    return {
      userId: t.userId,
      username,
      role,
      organizationId,
      isHost: organization.isHost,
      apiToken: { name: t.name, scope: t.scope as TokenScope },
    };
  }

  async listApiTokens(userId: string) {
    return this.prisma.apiToken.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, name: true, scope: true, createdAt: true, expiresAt: true, lastUsedAt: true },
    });
  }

  /** The token is returned once; only its hash is kept. */
  async createApiToken(userId: string, input: NewApiToken) {
    if ((await this.prisma.apiToken.count({ where: { userId } })) >= TOKEN_LIMIT) throw new ConflictException('AUTH_TOKEN_LIMIT' satisfies ErrCode);
    const { token, data } = newApiToken(input);
    const row = await this.prisma.apiToken.create({ data: { ...data, userId }, select: { id: true, expiresAt: true } });
    return { ...row, token };
  }

  async revokeApiToken(userId: string, id: string) {
    await this.prisma.apiToken.deleteMany({ where: { id, userId } });
  }

  // ----------------------------------------------------- user profile 'me'

  async getMe(userId: string, sessionId?: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        fullName: true,
        displayName: true,
        email: true,
        jobTitle: true,
        organisation: true,
        timeZone: true,
        theme: true,
        totpEnabledAt: true,
        previousLoginAt: true,
        previousLoginIp: true,
        previousLoginAgent: true,
        role: true,
        organization: { select: { id: true, name: true, isHost: true } },
      },
    });
    const now = new Date();
    const [current, activeSessions] = await Promise.all([
      sessionId
        ? this.prisma.session.findUnique({
            where: { id: sessionId },
            select: { createdAt: true, lastSeenAt: true, expiresAt: true, ipAddress: true },
          })
        : null,
      this.prisma.session.count({ where: { userId, expiresAt: { gt: now } } }),
    ]);
    const passkeyCount = await this.passkeys.count(userId);
    const recoveryCount = await this.prisma.recoveryCode.count({
      where: { userId, usedAt: null },
    });
    return {
      ...user,
      totpEnabled: !!user.totpEnabledAt,
      passkeyCount,
      recoveryCodesRemaining: recoveryCount,
      session: current,
      activeSessions,
      lanAddresses: lanAddresses(),
    };
  }

  // ----------------------------------------------- recovery code helpers

  /** Returns the plain codes once so the frontend can show them; only hashes stay stored. */
  async regenerateRecoveryCodes(userId: string): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
      randomBytes(5).toString('hex').toUpperCase().match(/.{1,5}/g)!.join('-'),
    );
    await this.prisma.$transaction([
      this.prisma.recoveryCode.deleteMany({ where: { userId } }),
      this.prisma.recoveryCode.createMany({
        data: codes.map((c) => ({
          userId,
          codeHash: sha256(c),
        })),
      }),
    ]);
    return codes;
  }

  /** Burns a code on success. */
  async consumeRecoveryCode(userId: string, code: string): Promise<boolean> {
    const hash = sha256(code.trim().toUpperCase());
    // One conditional write, so two requests cannot both use the same code.
    const { count } = await this.prisma.recoveryCode.updateMany({
      where: { userId, codeHash: hash, usedAt: null },
      data: { usedAt: new Date() },
    });
    return count > 0;
  }
}

function sha256(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

// Re-export so the controller can throw with the helper too.
export { err as _throwAuth };
