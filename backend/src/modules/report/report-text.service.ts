import { Inject, Injectable } from '@nestjs/common';
import { swiftantReport } from '@security-report/content';
import { REPORT_TEXT_KEYS, REPORT_TEXT_LIMITS, SetReportText, type ReportTextKey } from '@security-report/shared';
import { currentCompany } from '../../prisma/company-context';
import { PrismaService } from '../../prisma/prisma.service';

const KEY = 'report.text';

/**
 * The company's own standard wording (Settings → Report text), kept as one
 * AppSetting row. Drafts and new PDFs use it; an issued PDF is a stored file
 * and keeps the wording it was issued with.
 */
@Injectable()
export class ReportTextService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Only the texts the company has written; the report prints its built-in wording for the rest. */
  async custom(): Promise<Partial<Record<ReportTextKey, string>>> {
    const row = await this.prisma.appSetting.findFirst({ where: { key: KEY } });
    if (!row) return {};
    let stored: unknown;
    try {
      stored = JSON.parse(row.value);
    } catch {
      return {};
    }
    const parsed = SetReportText.safeParse(stored);
    if (!parsed.success) return {};
    return Object.fromEntries(REPORT_TEXT_KEYS.flatMap((k) => (parsed.data[k] ? [[k, parsed.data[k]]] : [])));
  }

  async describe() {
    const defaults: Record<ReportTextKey, string> = {
      distribution: swiftantReport.distribution,
      retention: swiftantReport.retention,
      // The report has no disclaimer of its own; it prints one only when written here.
      disclaimer: '',
      closure: swiftantReport.closureIntro,
    };
    const custom = await this.custom();
    return {
      text: Object.fromEntries(REPORT_TEXT_KEYS.map((k) => [k, custom[k] ?? ''])) as Record<ReportTextKey, string>,
      defaults,
      limits: REPORT_TEXT_LIMITS,
    };
  }

  async update(input: SetReportText) {
    const value = JSON.stringify(input);
    await this.prisma.appSetting.upsert({
      where: { organizationId_key: { organizationId: currentCompany().organizationId, key: KEY } },
      create: { key: KEY, value },
      update: { value },
    });
    return this.describe();
  }
}
