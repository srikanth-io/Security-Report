import { createHash, randomBytes } from 'node:crypto';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { SystemPrisma } from '../../prisma/prisma.service';
import { FileBlobService } from '../files/file-blob.service';
import { MailService } from '../mail/mail.service';
import { checkLogo } from '../clients/clients.service';

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const hashOf = (token: string) => createHash('sha256').update(token).digest('hex');

/**
 * Your company, its people, and the one-time links that let someone join.
 * There is no open sign-up: an owner invites people to their company.
 * Inviting outside companies was removed (user decision 2026-12-28).
 * Accounts are not covered by row-level security, so every query here filters
 * by company itself.
 */
@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(SystemPrisma) private readonly system: SystemPrisma,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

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

  /**
   * The company and its report issuer. logo: 'builtin' (the issuer's own
   * logo), 'custom' (an uploaded replacement) or 'none' (deleted: reports
   * print the issuer's name).
   */
  async organization(organizationId: string) {
    const org = await this.system.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { id: true, name: true, logoBlobId: true, reportIssuer: true, issuerLogoRemoved: true },
    });
    const logo = org.logoBlobId ? 'custom' : org.issuerLogoRemoved ? 'none' : 'builtin';
    return { id: org.id, name: org.name, reportIssuer: org.reportIssuer, logo, hasLogo: !!org.logoBlobId };
  }

  /** What the report loader needs to print this company's issuer. */
  issuerSettings(organizationId: string) {
    return this.system.organization.findUnique({
      where: { id: organizationId },
      select: { reportIssuer: true, logoBlobId: true, issuerLogoRemoved: true },
    });
  }

  async setIssuer(organizationId: string, issuer: string) {
    await this.system.organization.update({ where: { id: organizationId }, data: { reportIssuer: issuer } });
    return this.organization(organizationId);
  }

  /** Replaces the issuer's logo on report covers. */
  async uploadLogo(organizationId: string, file: { mimetype: string; size: number; buffer: Buffer } | undefined) {
    const mime = checkLogo(file);
    const org = await this.system.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { logoBlobId: true } });
    const blob = await this.blobs.put('logo', mime, file!.buffer);
    await this.system.organization.update({ where: { id: organizationId }, data: { logoBlobId: blob.id, issuerLogoRemoved: false } });
    await this.blobs.remove([org.logoBlobId]);
    return this.organization(organizationId);
  }

  async readLogo(organizationId: string) {
    const org = await this.system.organization.findUnique({ where: { id: organizationId }, select: { logoBlobId: true } });
    return org?.logoBlobId ? this.blobs.get(org.logoBlobId) : null;
  }

  /** No logo at all: reports print the issuer's name instead. */
  async deleteLogo(organizationId: string) {
    return this.clearLogo(organizationId, true);
  }

  /** Back to the issuer's built-in logo. */
  async restoreLogo(organizationId: string) {
    return this.clearLogo(organizationId, false);
  }

  private async clearLogo(organizationId: string, removed: boolean) {
    const org = await this.system.organization.findUniqueOrThrow({ where: { id: organizationId }, select: { logoBlobId: true } });
    await this.system.organization.update({ where: { id: organizationId }, data: { logoBlobId: null, issuerLogoRemoved: removed } });
    await this.blobs.remove([org.logoBlobId]);
    return this.organization(organizationId);
  }

  async rename(organizationId: string, name: string) {
    return this.system.organization.update({ where: { id: organizationId }, data: { name }, select: { id: true, name: true } });
  }

  /**
   * The token is returned once; only its hash is kept. When an email is given,
   * the join link is also sent there (best-effort: a mail failure never fails
   * the invite — the owner can still copy the link from the dialog).
   */
  async invite(to: { organizationId: string; role: string; email?: string }) {
    const { email, ...data } = to;
    const token = randomBytes(32).toString('base64url');
    const invite = await this.system.invite.create({
      data: { ...data, tokenHash: hashOf(token), expiresAt: new Date(Date.now() + INVITE_TTL_MS) },
      select: { expiresAt: true },
    });
    if (email) {
      const org = await this.system.organization.findUnique({ where: { id: to.organizationId }, select: { name: true } });
      await this.mail.sendInvite(email, {
        company: org?.name ?? 'your company',
        role: to.role,
        acceptUrl: `${this.mail.appUrl()}/join#${token}`,
      });
    }
    return { token, expiresAt: invite.expiresAt };
  }

  async cancelInvite(organizationId: string, id: string) {
    const { count } = await this.system.invite.deleteMany({ where: { id, organizationId } });
    if (!count) throw new NotFoundException('INVITE_NOT_FOUND');
    return { ok: true };
  }

  async readInvite(token: string) {
    const invite = await this.system.invite.findUnique({
      where: { tokenHash: hashOf(token) },
      select: { expiresAt: true, role: true, organization: { select: { name: true } } },
    });
    // Invitations that started a new company are no longer valid.
    if (!invite?.organization || invite.expiresAt <= new Date()) throw new NotFoundException('INVITE_INVALID');
    return { company: invite.organization.name, role: invite.role };
  }

  /** Spends the invitation inside `tx` and returns the company and role it gives. */
  async consumeInvite(tx: Prisma.TransactionClient, token: string) {
    const tokenHash = hashOf(token);
    const invite = await tx.invite.findUnique({ where: { tokenHash } });
    // The delete decides: of two requests with one link, only one removes the row.
    const { count } = await tx.invite.deleteMany({ where: { tokenHash, expiresAt: { gt: new Date() } } });
    if (!invite?.organizationId || !count) throw new NotFoundException('INVITE_INVALID');
    return { organizationId: invite.organizationId, role: invite.role };
  }

  async setRole(organizationId: string, userId: string, role: string) {
    await this.changingOwners(organizationId, userId, async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { role } });
    }, role !== 'owner');
    return { ok: true };
  }

  /** Removes one account. What the person wrote stays with the company. */
  async removeMember(organizationId: string, userId: string) {
    let photo: string | null = null;
    await this.changingOwners(organizationId, userId, async (tx) => {
      const { avatarBlobId } = await tx.user.delete({ where: { id: userId }, select: { avatarBlobId: true } });
      if (!avatarBlobId) return;
      const where = { id: avatarBlobId, organizationId };
      photo = (await tx.fileBlob.findFirst({ where, select: { storagePath: true } }))?.storagePath ?? null;
      await tx.fileBlob.deleteMany({ where });
    }, true);
    if (photo) await this.blobs.removeObjects([photo]);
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
