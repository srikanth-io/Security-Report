import { createHash, randomBytes } from 'node:crypto';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { SystemPrisma } from '../../prisma/prisma.service';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Companies, their people, and the one-time links that let someone join.
 * There is no open sign-up: an owner invites people to their company, and an
 * owner of the host company invites new companies. Accounts are not covered by
 * row-level security, so every query here filters by company itself.
 */
@Injectable()
export class OrganizationsService {
  constructor(@Inject(SystemPrisma) private readonly system: SystemPrisma) {}

  async people(organizationId: string) {
    const [members, invites] = await Promise.all([
      this.system.user.findMany({
        where: { organizationId },
        orderBy: { username: 'asc' },
        select: { id: true, username: true, fullName: true, email: true, role: true, lastLoginAt: true, totpEnabledAt: true },
      }),
      this.system.invite.findMany({
        where: { organizationId, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, role: true, createdAt: true, expiresAt: true },
      }),
    ]);
    return {
      members: members.map(({ totpEnabledAt, ...m }) => ({ ...m, totpEnabled: !!totpEnabledAt })),
      invites,
    };
  }

  async companies() {
    const [companies, invites] = await Promise.all([
      this.system.organization.findMany({
        orderBy: [{ isHost: 'desc' }, { name: 'asc' }],
        select: { id: true, name: true, isHost: true, createdAt: true, _count: { select: { users: true } } },
      }),
      this.system.invite.findMany({
        where: { organizationId: null, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: { id: true, companyName: true, createdAt: true, expiresAt: true },
      }),
    ]);
    return { companies: companies.map(({ _count, ...c }) => ({ ...c, people: _count.users })), invites };
  }

  async rename(organizationId: string, name: string) {
    return this.system.organization.update({ where: { id: organizationId }, data: { name }, select: { id: true, name: true } });
  }

  /** The token is returned once; only its hash is kept. */
  async invite(to: { organizationId: string; role: string } | { companyName: string }) {
    const token = randomBytes(32).toString('base64url');
    const invite = await this.system.invite.create({
      data: { role: 'owner', ...to, tokenHash: hashOf(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
      select: { expiresAt: true },
    });
    return { token, expiresAt: invite.expiresAt };
  }

  /** `organizationId: null` cancels an invitation for a new company. */
  async cancelInvite(organizationId: string | null, id: string) {
    const { count } = await this.system.invite.deleteMany({ where: { id, organizationId } });
    if (!count) throw new NotFoundException('INVITE_NOT_FOUND');
    return { ok: true };
  }

  async readInvite(token: string) {
    const invite = await this.system.invite.findUnique({
      where: { tokenHash: hashOf(token) },
      select: { expiresAt: true, companyName: true, role: true, organization: { select: { name: true } } },
    });
    if (!invite || invite.expiresAt <= new Date()) throw new NotFoundException('INVITE_INVALID');
    return { company: invite.organization?.name ?? invite.companyName!, newCompany: !invite.organization, role: invite.role };
  }

  /** Spends the invitation inside `tx` and returns the company and role it gives. */
  async consumeInvite(tx: Prisma.TransactionClient, token: string) {
    const tokenHash = hashOf(token);
    const invite = await tx.invite.findUnique({ where: { tokenHash } });
    // The delete decides: of two requests with one link, only one removes the row.
    const { count } = await tx.invite.deleteMany({ where: { tokenHash, expiresAt: { gt: new Date() } } });
    if (!invite || !count) throw new NotFoundException('INVITE_INVALID');
    const organizationId =
      invite.organizationId ?? (await tx.organization.create({ data: { name: invite.companyName! }, select: { id: true } })).id;
    return { organizationId, role: invite.role };
  }

  async setRole(organizationId: string, userId: string, role: string) {
    await this.changingOwners(organizationId, userId, async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { role } });
    }, role !== 'owner');
    return { ok: true };
  }

  /** Removes one account. What the person wrote stays with the company. */
  async removeMember(organizationId: string, userId: string) {
    await this.changingOwners(organizationId, userId, async (tx) => {
      const { avatarBlobId } = await tx.user.delete({ where: { id: userId }, select: { avatarBlobId: true } });
      if (avatarBlobId) await tx.fileBlob.deleteMany({ where: { id: avatarBlobId, organizationId } });
    }, true);
    return { ok: true };
  }

  /** Runs `change` on a member of this company, refusing to leave it without an owner. */
  private async changingOwners(
    organizationId: string,
    userId: string,
    change: (tx: Prisma.TransactionClient) => Promise<void>,
    losesOwner: boolean,
  ) {
    await this.system.$transaction(async (tx) => {
      // Lock the company, so two owners cannot remove each other at once.
      await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${organizationId} FOR UPDATE`;
      const user = await tx.user.findFirst({ where: { id: userId, organizationId }, select: { role: true } });
      if (!user) throw new NotFoundException('MEMBER_NOT_FOUND');
      if (losesOwner && user.role === 'owner' && (await tx.user.count({ where: { organizationId, role: 'owner' } })) === 1) {
        throw new ConflictException('MEMBER_LAST_OWNER');
      }
      await change(tx);
    });
  }

  /**
   * Deletes an account. The only owner takes the company and all its data with
   * them; anyone else leaves the data to their colleagues. The host company
   * cannot go while other companies still use this instance.
   */
  async deleteAccount(userId: string) {
    const user = await this.system.user.findUniqueOrThrow({
      where: { id: userId },
      select: { role: true, organizationId: true, organization: { select: { isHost: true } } },
    });
    const { organizationId } = user;
    const owners = await this.system.user.count({ where: { organizationId, role: 'owner' } });
    if (user.role !== 'owner' || owners > 1) return this.removeMember(organizationId, userId);

    if (user.organization.isHost) {
      if ((await this.system.organization.count()) > 1) throw new ConflictException('COMPANY_HOST_IN_USE');
      return this.wipeInstance();
    }
    await this.system.$transaction(
      async (tx) => {
        // These four refuse to go while something points at them, so they go in order.
        await tx.finding.deleteMany({ where: { organizationId } });
        await tx.round.deleteMany({ where: { organizationId } });
        await tx.engagement.deleteMany({ where: { organizationId } });
        await tx.client.deleteMany({ where: { organizationId } });
        await tx.organization.delete({ where: { id: organizationId } });
      },
      { timeout: 120_000 },
    );
    return { ok: true };
  }

  /**
   * Empties every application table in one statement; only Prisma's migration
   * history stays, so the app comes back at first-run setup. Backup archives on
   * disk are not touched.
   */
  private async wipeInstance() {
    const rows = await this.system.$queryRaw<{ tablename: string }[]>`
      SELECT tablename FROM pg_tables
      WHERE schemaname = current_schema() AND tablename <> '_prisma_migrations'`;
    const list = rows.map((r) => '"' + r.tablename.replace(/"/g, '""') + '"').join(', ');
    await this.system.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
    return { ok: true };
  }
}
