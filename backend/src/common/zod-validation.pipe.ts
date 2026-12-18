import { BadRequestException, PipeTransform } from '@nestjs/common';
import type { ZodTypeAny, ZodError } from 'zod';

/**
 * Pipe adapter that validates a request body / query / param with a Zod
 * schema. On failure throws BadRequestException with
 *   { message: "VALIDATION_FAILED", issues: [ { path, code, message } ] }
 * so the controller contract stays "codes, never display text" and the
 * frontend maps the code to localised copy from packages/content.
 *
 * Usage:
 *   @Post() create(@Body(zBody(CreateClient)) input: CreateClient) {...}
 */
export function zBody<T extends ZodTypeAny>(schema: T) {
  return new ZodValidationPipe(schema);
}
export function zQuery<T extends ZodTypeAny>(schema: T) {
  return new ZodValidationPipe(schema);
}
export function zParam<T extends ZodTypeAny>(schema: T) {
  return new ZodValidationPipe(schema);
}

class ZodValidationPipe implements PipeTransform {
  constructor(private readonly schema: ZodTypeAny) {}
  transform(value: unknown) {
    const parsed = this.schema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'VALIDATION_FAILED',
        issues: issuesFrom(parsed.error),
      });
    }
    return parsed.data;
  }
}

function issuesFrom(err: ZodError) {
  return err.issues.map((i) => ({
    path: i.path.join('.'),
    code: i.code,
    message: i.message,
  }));
}
