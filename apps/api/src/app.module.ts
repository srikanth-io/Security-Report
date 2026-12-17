import { Module } from '@nestjs/common';
import { PrismaModule } from './prisma/prisma.module';
import { ReportModule } from './modules/report/report.module';
import { AuthModule } from './modules/auth/auth.module';

@Module({
  // AuthModule installs the global SessionGuard so every route needs @Public()
  // to be reached without a session cookie.
  imports: [PrismaModule, AuthModule, ReportModule],
})
export class AppModule {}
