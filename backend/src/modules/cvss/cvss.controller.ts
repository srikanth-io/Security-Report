import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import {
  CvssScoreRequest,
  formatVector,
  scoreAndSeverity,
} from '@security-report/shared';
import { zBody } from '../../common/zod-validation.pipe';

/**
 * The tester edits a vector in the UI; the server returns the authoritative
 * score and severity. Accepting either a full vector string or the metric
 * set lets the frontend drive both the "paste a vector" and the "click
 * the dropdowns" flows from the same endpoint.
 */
@Controller('cvss')
export class CvssController {
  @Post('calculateScore')
  @HttpCode(200)
  score(@Body(zBody(CvssScoreRequest)) input: CvssScoreRequest) {
    if ('vector' in input) {
      const { score, severity } = scoreAndSeverity(input.vector);
      return { vector: input.vector, score, severity };
    }
    const vector = formatVector(input);
    const { score, severity } = scoreAndSeverity(input);
    return { vector, score, severity };
  }
}
