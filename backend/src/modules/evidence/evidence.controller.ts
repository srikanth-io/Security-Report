import type { Response } from 'express';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UpdateEvidence, UploadEvidence, EVIDENCE_MAX_BYTES } from '@vapt/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { EvidenceService } from './evidence.service';

/**
 * Multipart text fields don't fit the @Body(zBody(Schema)) flow because
 * multer parses them after the pipe runs. Parse them explicitly here and
 * rethrow Zod failures in the same shape the pipe uses, so the frontend
 * sees one error contract for every validation failure.
 */
function parseMeta(raw: Record<string, unknown>) {
  const result = UploadEvidence.safeParse({
    caption: raw.caption,
    phase: raw.phase,
    capturedAt: raw.capturedAt,
  });
  if (!result.success) {
    throw new BadRequestException({
      message: 'VALIDATION_FAILED',
      issues: result.error.issues.map((i) => ({
        path: i.path.join('.'),
        code: i.code,
        message: i.message,
      })),
    });
  }
  return result.data;
}

@Controller()
export class EvidenceController {
  constructor(@Inject(EvidenceService) private readonly svc: EvidenceService) {}

  /**
   * Multipart upload. Multer limits the buffer before it reaches the
   * handler; the service runs its own MIME + size checks so a direct
   * service call stays safe. The non-file fields are validated via
   * UploadEvidence Zod.
   */
  @Post('snapshots/:snapshotId/uploadEvidence')
  @HttpCode(201)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: EVIDENCE_MAX_BYTES },
    }),
  )
  async upload(
    @Param('snapshotId') snapshotId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() rawBody: Record<string, unknown>,
  ) {
    if (!file) throw new BadRequestException('EVIDENCE_NO_FILE');
    const meta = parseMeta(rawBody);
    return this.svc.upload(snapshotId, file, meta);
  }

  @Patch('evidence/updateEvidence/:id')
  update(
    @Param('id') id: string,
    @Body(zBody(UpdateEvidence)) input: UpdateEvidence,
  ) {
    return this.svc.patch(id, input);
  }

  /** Replace an image with its redacted copy; the original file is wiped. */
  @Post('evidence/redactEvidence/:id')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: EVIDENCE_MAX_BYTES } }))
  redact(@Param('id') id: string, @UploadedFile() file: Express.Multer.File | undefined) {
    return this.svc.redact(id, file);
  }

  @Delete('evidence/deleteEvidence/:id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.svc.remove(id);
  }

  /**
   * Stream the stored evidence file. Session-guarded by the global
   * SessionGuard — no token, no bytes.
   */
  @Get('evidence/getEvidenceFile/:id')
  async file(@Param('id') id: string, @Res() res: Response) {
    const { stream, size, mime, sha256, filename } = await this.svc.openFile(id);
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Length', size);
    res.setHeader('X-SHA256', sha256);
    // Belt-and-braces: a locked-down CSP, sniff-off, and an inline
    // Content-Disposition so a direct hit renders in the pane without
    // executing anything a lying MIME could imply.
    res.setHeader('Content-Security-Policy', "default-src 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    stream.on('error', () => res.end());
    stream.pipe(res);
  }
}
