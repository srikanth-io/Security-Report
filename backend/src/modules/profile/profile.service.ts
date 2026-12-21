import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AVATAR_ALLOWED_MIME,
  AVATAR_MAX_BYTES,
  type UpdateProfile,
} from '@vapt/shared';
import { PrismaService } from '../../prisma/prisma.service';

const AVATAR_DIR = path.resolve(
  __dirname,
  '..', '..', '..', '..', '..', 'data', 'avatars',
);

const EXT_BY_MIME: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/gif': '.gif',
};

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
  avatarPath: true,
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
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: PROFILE_FIELDS,
    });
    if (!u) throw new NotFoundException('PROFILE_NOT_FOUND');
    return {
      ...u,
      // Don't leak the disk path; the client fetches the bytes from
      // /profile/avatar if avatarPath is non-null.
      avatarPath: u.avatarPath ? true : null,
      hasAvatar: !!u.avatarPath,
      totpEnabled: !!u.totpEnabledAt,
    };
  }

  async update(userId: string, input: UpdateProfile) {
    try {
      const u = await this.prisma.user.update({
        where: { id: userId },
        data: input as Record<string, string | null>,
        select: PROFILE_FIELDS,
      });
      return {
        ...u,
        avatarPath: u.avatarPath ? true : null,
        hasAvatar: !!u.avatarPath,
        totpEnabled: !!u.totpEnabledAt,
      };
    } catch (err: any) {
      if (err?.code === 'P2025') throw new NotFoundException('PROFILE_NOT_FOUND');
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
      select: { id: true, avatarPath: true },
    });
    if (!u) throw new NotFoundException('PROFILE_NOT_FOUND');

    await fs.mkdir(AVATAR_DIR, { recursive: true, mode: 0o700 });
    const base = randomBytes(16).toString('hex');
    const filename = base + (EXT_BY_MIME[file.mimetype] ?? '.bin');
    const absPath = path.join(AVATAR_DIR, filename);
    await fs.writeFile(absPath, file.buffer, { mode: 0o600 });
    const written = await fs.stat(absPath);
    if (written.size !== file.size) {
      await fs.unlink(absPath).catch(() => undefined);
      throw new BadRequestException('AVATAR_WRITE_TRUNCATED');
    }

    // Swap the DB pointer first, then unlink the previous file. If the unlink
    // fails the old file is orphaned but not the active avatar.
    await this.prisma.user.update({
      where: { id: userId },
      data: { avatarPath: absPath },
    });
    if (u.avatarPath && u.avatarPath !== absPath) {
      await fs.unlink(u.avatarPath).catch(() => undefined);
    }
    return { hasAvatar: true, bytes: file.size, mime: file.mimetype };
  }

  async readAvatar(userId: string): Promise<{ buffer: Buffer; mime: string } | null> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarPath: true },
    });
    if (!u?.avatarPath) return null;

    // Guard: make sure the resolved path is inside AVATAR_DIR. The path was
    // written by uploadAvatar which only ever puts files under AVATAR_DIR,
    // but a DB that was tampered with (or a restored backup with a stale
    // path) shouldn't give a reader /etc/passwd.
    const abs = path.resolve(u.avatarPath);
    if (!abs.startsWith(AVATAR_DIR + path.sep) && abs !== AVATAR_DIR) {
      return null;
    }
    try {
      const buffer = await fs.readFile(abs);
      const ext = path.extname(abs).toLowerCase();
      const mime =
        ext === '.png' ? 'image/png' :
        ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' :
        ext === '.gif' ? 'image/gif' :
        ext === '.webp' ? 'image/webp' :
        'application/octet-stream';
      return { buffer, mime };
    } catch {
      return null;
    }
  }

  async deleteAvatar(userId: string) {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarPath: true },
    });
    if (!u) throw new NotFoundException('PROFILE_NOT_FOUND');
    if (u.avatarPath) {
      await fs.unlink(u.avatarPath).catch(() => undefined);
      await this.prisma.user.update({
        where: { id: userId },
        data: { avatarPath: null },
      });
    }
    return { hasAvatar: false };
  }
}
