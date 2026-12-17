import { Module } from '@nestjs/common';
import { RoundsController } from './rounds.controller';
import { RoundsService } from './rounds.service';
import { ValidationService } from './validation.service';

@Module({
  controllers: [RoundsController],
  providers: [RoundsService, ValidationService],
  exports: [RoundsService, ValidationService],
})
export class RoundsModule {}
