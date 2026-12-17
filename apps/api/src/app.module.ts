import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { ReportModule } from './modules/report/report.module';
import { AuthModule } from './modules/auth/auth.module';
import { AuditModule } from './modules/audit/audit.module';

@Module({
  // AuthModule installs the global SessionGuard so every route needs @Public()
  // to be reached without a session cookie.
  // AuditModule installs a global interceptor that writes every non-GET
  // request to the audit log, success or failure, with secrets redacted.
  imports: [PrismaModule, AuthModule, AuditModule, ReportModule],
})
export class AppModule {}
