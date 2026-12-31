import { BadRequestException, Body, Controller, Inject, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { ImportScanFindings, SCAN_FORMATS } from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';
import { ScanImportService } from './scan-import.service';

const Format = z.enum(SCAN_FORMATS);

@Controller('rounds/:roundId')
export class ScanImportController {
  constructor(@Inject(ScanImportService) private readonly svc: ScanImportService) {}

  /** Parse a scanner file into finding candidates. Writes nothing. */
  @Post('previewScanImport')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024 } }))
  preview(
    @Param('roundId') roundId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() raw: Record<string, unknown>,
  ) {
    const format = Format.safeParse(raw.format);
    if (!format.success) {
      throw new BadRequestException({
        message: 'VALIDATION_FAILED',
        issues: format.error.issues.map((i) => ({ path: 'format', code: i.code, message: i.message })),
      });
    }
    return this.svc.preview(roundId, file, format.data);
  }

  /** Create the kept candidates as Potential findings in this draft round. */
  @Post('importScanFindings')
  import(@Param('roundId') roundId: string, @Body(zBody(ImportScanFindings)) input: ImportScanFindings) {
    return this.svc.import(roundId, input);
  }
}
