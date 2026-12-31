import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuthModule } from '../auth/auth.module';
import { LiveController } from './live.controller';
import { LiveInterceptor } from './live.interceptor';
import { LiveService } from './live.service';

@Module({
  imports: [AuthModule],
  controllers: [LiveController],
  providers: [LiveService, { provide: APP_INTERCEPTOR, useClass: LiveInterceptor }],
})
export class LiveModule {}
