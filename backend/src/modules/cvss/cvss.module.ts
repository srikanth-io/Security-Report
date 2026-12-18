import { Module } from '@nestjs/common';
import { CvssController } from './cvss.controller';

@Module({
  controllers: [CvssController],
})
export class CvssModule {}
