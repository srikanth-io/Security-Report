import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { SystemPrisma } from '../../prisma/prisma.service';
import { SupabaseAuth, SupabaseAuthError } from './supabase-auth';

type Account = { id: string; email: string | null; authId: string | null; passwordHash: string };

/**
 * Links accounts to Supabase Auth, which checks passwords and keeps passkeys.
 *
 * The sign-in this app had before stays as the fallback (user decision
 * 2026-12-31): `User.passwordHash` always holds the current password, so an
 * account that is not linked yet, a restored backup and a Supabase outage can
 * all still sign in with the right password. Lockout, two-factor codes, recovery codes and
 * sessions stay in this app.
 */
@Injectable()
export class IdentityService {
  private readonly log = new Logger('Identity');
  readonly auth = SupabaseAuth.fromEnv();

  constructor(@Inject(SystemPrisma) private readonly prisma: SystemPrisma) {}

  async checkPassword(user: Account, password: string): Promise<boolean> {
    const here = () => argon2.verify(user.passwordHash, password).catch(() => false);
    if (!this.auth || !user.authId || !user.email) return here();
    try {
      if ((await this.auth.checkPassword(user.email, password)) === user.authId) return true;
      // Wrong password, unless Supabase no longer knows this person (a restored backup).
      if (await this.auth.exists(user.authId)) return false;
      await this.prisma.user.update({ where: { id: user.id }, data: { authId: null } });
    } catch (err) {
      this.log.warn(`${(err as Error).message}. Checked the password here instead.`);
    }
    return here();
  }

  /** Makes sure the account exists in Supabase Auth. Returns its id there, or null when it has no email. */
  async link(userId: string): Promise<string | null> {
    if (!this.auth) return null;
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true, authId: true, passwordHash: true } });
    if (user.authId || !user.email) return user.authId;
    let authId: string;
    try {
      authId = await this.auth.create(user.email, user.passwordHash);
    } catch (err) {
      if (!(err instanceof SupabaseAuthError) || err.code !== 'email_exists') throw err;
      // Left over from an earlier link. Its password may be another one, so it is replaced, not reused.
      const old = await this.auth.findByEmail(user.email);
      if (!old || (await this.prisma.user.count({ where: { authId: old } }))) throw err;
      await this.auth.remove(old);
      authId = await this.auth.create(user.email, user.passwordHash);
    }
    await this.prisma.user.update({ where: { id: userId }, data: { authId } });
    return authId;
  }

  /** After a sign-in, which must not fail because of this: the next sign-in tries again. */
  async tryLink(userId: string) {
    await this.link(userId).catch((err: Error) => this.log.warn(`Account not linked to Supabase Auth: ${err.message}`));
  }

  /** Call before saving a new password or email here. When Supabase cannot follow, nothing changes in either place. */
  async change(userId: string, change: { password?: string; email?: string }) {
    if (!this.auth) {
      // Supabase keeps the old values, so the account is linked afresh when it is next on.
      await this.prisma.user.update({ where: { id: userId }, data: { authId: null } });
      return;
    }
    const { authId } = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { authId: true } });
    if (!authId) return;
    try {
      await this.auth.update(authId, change);
    } catch (err) {
      if (err instanceof SupabaseAuthError && err.code === 'user_not_found') {
        await this.prisma.user.update({ where: { id: userId }, data: { authId: null } });
        return;
      }
      throw this.unavailable(err);
    }
  }

  /** Call after the account is gone here. Someone left behind in Supabase Auth has no account in this app. */
  async remove(authIds: (string | null)[]) {
    if (!this.auth) return;
    for (const id of authIds) {
      if (id) await this.auth.remove(id).catch((err: Error) => this.log.warn(`Not removed from Supabase Auth: ${err.message}`));
    }
  }

  unavailable(err: unknown) {
    this.log.error((err as Error).message);
    return new ServiceUnavailableException('AUTH_UNAVAILABLE');
  }
}
