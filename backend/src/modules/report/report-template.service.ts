import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import {
  DEFAULT_REPORT_TEMPLATE,
  REPORT_TEMPLATE_IDS,
  isReportTemplate,
  type ReportTemplateId,
} from '@security-report/report';
import { currentCompany } from '../../prisma/company-context';
import { PrismaService } from '../../prisma/prisma.service';

const KEY = 'report.template';

/**
 * The PDF report template chosen in Settings → Report templates. Stored as one
 * AppSetting row; every draft preview and PDF render reads it, so the preview
 * always shows the chosen template. Issued PDFs are stored files and keep the
 * template they were issued with.
 */
@Injectable()
export class ReportTemplateService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async current(): Promise<ReportTemplateId> {
    const row = await this.prisma.appSetting.findFirst({ where: { key: KEY } });
    const value = row?.value;
    return isReportTemplate(value) ? value : DEFAULT_REPORT_TEMPLATE;
  }

  async describe() {
    return { template: await this.current(), templates: [...REPORT_TEMPLATE_IDS], defaultTemplate: DEFAULT_REPORT_TEMPLATE };
  }

  async set(template: unknown): Promise<ReportTemplateId> {
    if (!isReportTemplate(template)) throw new BadRequestException('REPORT_TEMPLATE_UNKNOWN');
    const value: ReportTemplateId = template;
    await this.prisma.appSetting.upsert({
      where: { organizationId_key: { organizationId: currentCompany().organizationId, key: KEY } },
      create: { key: KEY, value },
      update: { value },
    });
    return value;
  }
}
