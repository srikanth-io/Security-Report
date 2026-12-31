import { Controller, Get, HttpException, Inject, Query, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AuthenticatedRequest } from '../auth/auth.types';
import { tabOf } from './live.interceptor';
import { LiveService } from './live.service';

@Controller('live')
export class LiveController {
  constructor(@Inject(LiveService) private readonly live: LiveService) {}

  /** A stream (server-sent events) of notices that something in the caller's company changed. */
  @Get('listenForChanges')
  listenForChanges(@Query('tab') tab: unknown, @Req() req: Request & AuthenticatedRequest, @Res() res: Response) {
    const { sessionId, organizationId } = req.session!;
    if (!this.live.listen({ res, sessionId, organizationId, tab: tabOf(tab) })) throw new HttpException('RATE_LIMITED', 429);
  }
}
