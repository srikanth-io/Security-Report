import { Global, Module } from '@nestjs/common';
import { companyClient, PrismaService, SystemPrisma } from './prisma.service';

@Global()
@Module({
  providers: [SystemPrisma, { provide: PrismaService, useFactory: companyClient, inject: [SystemPrisma] }],
  exports: [SystemPrisma, PrismaService],
})
export class PrismaModule {}
