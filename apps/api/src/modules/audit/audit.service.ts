import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

const REDACTED = '[REDACTED]';

/**
 * Field names that MUST NOT reach the audit log, even redacted-value style.
 * Add here, not in a call site — the interceptor has no field-level context.
 */
const SECRET_KEYS = new Set([
  'password',
  'newPassword',
  'currentPassword',
  'passwordHash',
  'secret',
  'totpSecret',
  'totp',
  'totpCode',
  'code',
  'recoveryCode',
  'recoveryCodes',
  'token',
  'sessionId',
  'cookie',
  'authorization',
  'response', // WebAuthn attestation / assertion payloads
  'passphrase', // POST /api/backup — the only thing between an attacker
                // with the backup file and plaintext data. Must never land
                // in the audit log.
  'avatarPath', // Full disk path of the current avatar — leaks the layout.
]);

@Injectable()
export class AuditService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /**
   * Deep-copy a value, replacing every secret-keyed string / object with
   * [REDACTED]. Arrays and nested objects are walked.
   */
  static redact(value: unknown): unknown {
    if (value === null || value === undefined) return value;
    if (Array.isArray(value)) return value.map((v) => AuditService.redact(v));
    if (typeof value === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (SECRET_KEYS.has(k)) {
          out[k] = v == null ? v : REDACTED;
        } else {
          out[k] = AuditService.redact(v);
        }
      }
      return out;
    }
    return value;
  }

  async record(entry: {
    actorUserId: string | null;
    actorUsername: string | null;
    action: string;
    entity: string;
    entityId: string;
    method: string;
    path: string;
    statusCode: number;
    ipAddress: string | null;
    userAgent: string | null;
    diff: unknown;
  }) {
    await this.prisma.auditLog.create({
      data: {
        actorUserId: entry.actorUserId,
        actorUsername: entry.actorUsername,
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId,
        method: entry.method,
        path: entry.path,
        statusCode: entry.statusCode,
        ipAddress: entry.ipAddress,
        userAgent: entry.userAgent,
        diff: JSON.stringify(AuditService.redact(entry.diff)),
      },
    });
  }

  async list(options: { limit?: number; cursor?: string; entity?: string; entityId?: string }) {
    const limit = Math.min(options.limit ?? 50, 200);
    const rows = await this.prisma.auditLog.findMany({
      where: {
        entity: options.entity,
        entityId: options.entityId,
      },
      orderBy: { at: 'desc' },
      take: limit + 1,
      ...(options.cursor
        ? { skip: 1, cursor: { id: options.cursor } }
        : {}),
    });
    const items = rows.slice(0, limit).map((r) => ({
      ...r,
      diff: safeParse(r.diff),
    }));
    const nextCursor = rows.length > limit ? rows[limit - 1].id : null;
    return { items, nextCursor };
  }
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}
