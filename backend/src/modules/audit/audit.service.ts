import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import * as XLSX from 'xlsx';
import { currentCompany } from '../../prisma/company-context';
import { SystemPrisma } from '../../prisma/prisma.service';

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
  'avatarBlobId',
  'pdfBlobId',
  'blobId',
]);

/** Filters shared by the list view and the Excel export. All optional. */
export type AuditFilters = {
  /** Free text: matches the path, action or username. */
  q?: string;
  /** Look-back window: "1m" | "3m" | "1y". Omitted = all records. */
  period?: string;
};

const EXPORT_LIMIT = 100_000;
const PERIOD_MONTHS: Record<string, number> = { '1m': 1, '3m': 3, '1y': 12 };

@Injectable()
export class AuditService {
  constructor(@Inject(SystemPrisma) private readonly prisma: SystemPrisma) {}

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
    organizationId: string | null;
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
        organizationId: entry.organizationId,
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

  /** Builds the Prisma filter used by both the list and the export. */
  private static where(f: AuditFilters): Prisma.AuditLogWhereInput {
    const { organizationId, isHost } = currentCompany();
    // The host company also sees requests nobody was signed in for.
    const and: Prisma.AuditLogWhereInput[] = [
      { OR: [{ organizationId }, ...(isHost ? [{ organizationId: null }] : [])] },
    ];
    if (f.q) {
      and.push({
        OR: [
          { path: { contains: f.q } },
          { action: { contains: f.q } },
          { actorUsername: { contains: f.q } },
        ],
      });
    }
    const months = PERIOD_MONTHS[f.period ?? ""];
    if (months) {
      const since = new Date();
      since.setMonth(since.getMonth() - months);
      and.push({ at: { gte: since } });
    }
    return { AND: and };
  }

  /** One page of rows, newest first, with the total for page controls. */
  async list(options: AuditFilters & { page?: number; pageSize?: number }) {
    const pageSize = Math.min(Math.max(options.pageSize ?? 10, 1), 100);
    const page = Math.max(options.page ?? 1, 1);
    const where = AuditService.where(options);
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: { at: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const items = rows.map((r) => ({ ...r, diff: safeParse(r.diff) }));
    return { items, total, page, pageSize, pageCount: Math.max(1, Math.ceil(total / pageSize)) };
  }

  /** Excel workbook of every row matching the filters (no filters = all rows). */
  async exportWorkbook(filters: AuditFilters): Promise<Buffer> {
    const rows = await this.prisma.auditLog.findMany({
      where: AuditService.where(filters),
      orderBy: { at: 'desc' },
      take: EXPORT_LIMIT,
    });

    const header = [
      'Time (UTC)', 'User', 'Action', 'Method', 'Path', 'Status',
      'Entity', 'Entity ID', 'IP address', 'User agent', 'Details',
    ];
    const body = rows.map((r) => [
      r.at.toISOString().replace("T", " ").slice(0, 19),
      r.actorUsername ?? "",
      r.action,
      r.method,
      r.path,
      r.statusCode,
      r.entity,
      r.entityId,
      r.ipAddress ?? "",
      r.userAgent ?? "",
      r.diff,
    ]);

    const ws = XLSX.utils.aoa_to_sheet([header, ...body]);
    ws["!cols"] = [22, 16, 34, 9, 56, 9, 14, 28, 14, 40, 60].map((wch) => ({ wch }));
    ws["!autofilter"] = { ref: 'A1:K1' };
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Audit log");
    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  }
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return s;
  }
}
