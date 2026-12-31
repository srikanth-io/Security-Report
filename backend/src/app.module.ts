import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { MailModule } from './modules/mail/mail.module';
import { FileBlobModule } from './modules/files/file-blob.module';
import { IdentityModule } from './modules/identity/identity.module';
import { ReportModule } from './modules/report/report.module';
import { AuthModule } from './modules/auth/auth.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { AuditModule } from './modules/audit/audit.module';
import { ClientsModule } from './modules/clients/clients.module';
import { EngagementsModule } from './modules/engagements/engagements.module';
import { RoundsModule } from './modules/rounds/rounds.module';
import { FindingsModule } from './modules/findings/findings.module';
import { EvidenceModule } from './modules/evidence/evidence.module';
import { CompareModule } from './modules/compare/compare.module';
import { LibraryModule } from './modules/library/library.module';
import { ReferenceDataModule } from './modules/reference-data/reference-data.module';
import { BackupModule } from './modules/backup/backup.module';
import { ProfileModule } from './modules/profile/profile.module';
import { CvssModule } from './modules/cvss/cvss.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ReconModule } from './modules/recon/recon.module';
import { ScanImportModule } from './modules/scan-import/scan-import.module';
import { TransferModule } from './modules/transfer/transfer.module';
import { McpModule } from './modules/mcp/mcp.module';
import { LiveModule } from './modules/live/live.module';

@Module({
  // AuthModule installs the global SessionGuard so every route needs @Public()
  // to be reached without a session cookie.
  // AuditModule installs a global interceptor that writes every non-GET
  // request to the audit log, success or failure, with secrets redacted.
  imports: [
    PrismaModule,
    MailModule,
    FileBlobModule,
    IdentityModule,
    AuthModule,
    OrganizationsModule,
    AuditModule,
    ClientsModule,
    EngagementsModule,
    RoundsModule,
    FindingsModule,
    EvidenceModule,
    CompareModule,
    LibraryModule,
    ReferenceDataModule,
    BackupModule,
    ProfileModule,
    CvssModule,
    DashboardModule,
    ReconModule,
    ScanImportModule,
    TransferModule,
    ReportModule,
    McpModule,
    LiveModule,
  ],
})
export class AppModule {}
