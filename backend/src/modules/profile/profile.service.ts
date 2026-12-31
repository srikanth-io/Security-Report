import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AVATAR_ALLOWED_MIME,
  AVATAR_MAX_BYTES,
  type UpdateProfile,
} from '@security-report/shared';
import { SystemPrisma } from '../../prisma/prisma.service';
import { IdentityService } from '../identity/identity.service';
import { FileBlobService } from '../files/file-blob.service';

/** Real type from the file's first bytes; the client's mimetype is not trusted. */
function sniffImage(buf: Buffer): 'image/png' | 'image/jpeg' | 'image/gif' | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // GIF87a / GIF89a
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.subarray(0, 6).toString('latin1'))) return 'image/gif';
  return null;
}

const PROFILE_FIELDS = {
  id: true,
  username: true,
  fullName: true,
  displayName: true,
  email: true,
  jobTitle: true,
  organisation: true,
  phone: true,
  timeZone: true,
  reportSignature: true,
  theme: true,
  avatarBlobId: true,
  totpEnabledAt: true,
} as const;

/**
 * Single-account profile. There is only one user, so every route reads/writes
 * the one identified by the session cookie (userId from SessionGuard). The
 * avatar lives OUTSIDE any static folder in data/avatars/<random>.<ext>, served
 * only through the session-guarded /profile/avatar endpoint, same pattern as
 * evidence (CLAUDE.md §14).
 */
@Injectable()
export class ProfileService {
  constructor(
    @Inject(SystemPrisma) private readonly prisma: SystemPrisma,
    @Inject(FileBlobService) private readonly blobs: FileBlobService,
    @Inject(IdentityService) private readonly identity: IdentityService,
  ) {}

  async get(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PROFILE_FIELDS,
    });
    if (!u) throw new NotFoundException('PROFILE_NOT_FOUND');
    return {
      ...u,
      // Don't leak the disk path; the client fetches the bytes from
      // /profile/avatar if a photo is stored.
      avatarPath: u.avatarBlobId ? true : null,
      hasAvatar: !!u.avatarBlobId,
      totpEnabled: !!u.totpEnabledAt,
    };
  }

  async update(userId: string, input: UpdateProfile) {
    const email = input.email?.trim().toLowerCase();
    if (email) {
      // Sign-in accepts an email or a username, so neither may be someone else's.
      const taken = await this.prisma.user.findFirst({
        where: { id: { not: userId }, OR: [{ email }, { username: { equals: email, mode: 'insensitive' } }] },
        select: { id: true },
      });
      if (taken) throw new ConflictException('PROFILE_EMAIL_TAKEN');
      input = { ...input, email };
      const now = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
      if (now && now.email !== email) await this.identity.change(userId, { email });
    }
    try {
      const u = await this.prisma.user.update({
        where: { id: userId },
        data: input as Record<string, string | null>,
        select: PROFILE_FIELDS,
      });
      return {
        ...u,
        avatarPath: u.avatarBlobId ? true : null,
        hasAvatar: !!u.avatarBlobId,
        totpEnabled: !!u.totpEnabledAt,
      };
    } catch (err: any) {
      if (err?.code === 'P2025') throw new NotFoundException('PROFILE_NOT_FOUND');
      if (err?.code === 'P2002') throw new ConflictException('PROFILE_EMAIL_TAKEN');
      throw err;
    }
  }

  async uploadAvatar(
    userId: string,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
  ) {
    if (!file) throw new BadRequestException('AVATAR_NO_FILE');
    if (!AVATAR_ALLOWED_MIME.has(file.mimetype)) {
      throw new BadRequestException('AVATAR_TYPE_NOT_ALLOWED');
    }
    if (file.size > AVATAR_MAX_BYTES) {
      throw new BadRequestException('AVATAR_TOO_LARGE');
    }
    const sniffed = sniffImage(file.buffer);
    if (!sniffed || sniffed !== file.mimetype) {
      throw new BadRequestException('AVATAR_TYPE_NOT_ALLOWED');
    }

    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, avatarBlobId: true },
    });
    if (!u) throw new NotFoundException('PROFILE_NOT_FOUND');

    // The photo is stored as a blob (base64), never as a file on disk.
    // Point the user at the new blob first, then drop the previous one.
    const blob = await this.blobs.put('avatar', sniffed, file.buffer);
    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarBlobId: blob.id, avatarPath: null },
    });
    if (u.avatarBlobId) await this.blobs.remove([u.avatarBlobId]);
    return { hasAvatar: true, bytes: file.size, mime: file.mimetype };
  }

  async readAvatar(userId: string): Promise<{ buffer: Buffer; mime: string } | null> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarBlobId: true },
    });
    if (!u?.avatarBlobId) return null;
    const blob = await this.blobs.get(u.avatarBlobId);
    return blob ? { buffer: blob.buffer, mime: blob.mime } : null;
  }

  async deleteAvatar(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarBlobId: true },
    });
    if (!u) throw new NotFoundException('PROFILE_NOT_FOUND');
    if (u.avatarBlobId) {
      await this.prisma.user.update({
        where: { id: userId },
        data: { avatarBlobId: null, avatarPath: null },
      });
      await this.blobs.remove([u.avatarBlobId]);
    }
    return { hasAvatar: false };
  }
}
