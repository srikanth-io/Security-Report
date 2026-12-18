import {
  ArgumentsHost,
  CallHandler,
  Catch,
  ExceptionFilter,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Request, Response } from 'express';
import { map, Observable } from 'rxjs';
import { ZodError } from 'zod';

/**
 * Every JSON API response has this shape:
 *   { rCode: 200, rObj: {...}, rMsg: [], req_id: "uuid" }
 *   rCode  HTTP status code, repeated in the body
 *   rObj   the payload (or error details on failure)
 *   rMsg   messages; on failure, the typed error code (e.g. AUTH_LOCKED_OUT)
 *   req_id unique id per request, also sent as the X-Request-Id header
 *
 * Binary responses (PDF, HTML report, evidence files, avatars) are not
 * wrapped: they keep their own Content-Type and bytes.
 */
export type ApiEnvelope<T = unknown> = {
  rCode: number;
  rObj: T;
  rMsg: string[];
  req_id: string;
};

/** Request id, created once per request by the middleware in main.ts. */
export function reqIdOf(req: Request): string {
  const r = req as Request & { reqId?: string };
  if (!r.reqId) r.reqId = randomUUID();
  return r.reqId;
}

export function envelope<T>(req: Request, rCode: number, rObj: T, rMsg: string[] = []): ApiEnvelope<T> {
  return { rCode, rObj, rMsg, req_id: reqIdOf(req) };
}

/**
 * For controllers that write the response themselves (@Res). Keeps the same
 * envelope so the frontend never sees a bare body.
 */
export function sendEnvelope<T>(res: Response, rCode: number, rObj: T, rMsg: string[] = []): void {
  // 204 cannot carry a body, so the envelope always goes out as 200.
  const status = rCode === 204 ? 200 : rCode;
  res.status(status).json(envelope(res.req as Request, status, rObj, rMsg));
}

function isJsonOrUntyped(res: Response): boolean {
  const ct = res.getHeader('Content-Type');
  return ct === undefined || String(ct).includes('json');
}

@Injectable()
export class ApiEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    return next.handle().pipe(
      map((data) => {
        // Already written by the handler (@Res), a stream, or a binary body:
        // leave it alone.
        if (res.headersSent) return data;
        if (data instanceof StreamableFile || Buffer.isBuffer(data)) return data;
        if (!isJsonOrUntyped(res)) return data;
        const status = res.statusCode === 204 ? 200 : res.statusCode;
        res.status(status);
        return envelope(req, status, data ?? {});
      }),
    );
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly log = new Logger('ApiError');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request>();
    const res = ctx.getResponse<Response>();
    if (res.headersSent) {
      res.end();
      return;
    }

    let status: number = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let rObj: Record<string, unknown> = {};

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        code = body;
      } else if (body && typeof body === 'object') {
        const { message, statusCode, error, ...rest } = body as Record<string, unknown>;
        void statusCode;
        void error;
        code = Array.isArray(message)
          ? message.join(',')
          : typeof message === 'string'
            ? message
            : HttpStatus[status] ?? 'HTTP_ERROR';
        rObj = rest;
      }
    } else if (exception instanceof ZodError) {
      // Schema parse errors inside handlers: same 400 contract as zBody().
      status = HttpStatus.BAD_REQUEST;
      code = "VALIDATION_FAILED";
      rObj = {
        issues: exception.issues.map((i) => ({ path: i.path.join("."), code: i.code, message: i.message })),
      };
    } else {
      this.log.error(exception instanceof Error ? exception.stack ?? exception.message : String(exception));
    }

    res.status(status).json(envelope(req, status, rObj, [code]));
  }
}
