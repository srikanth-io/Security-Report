import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { randomUUID } from 'crypto';
import { AppModule } from './app.module';
import { ApiEnvelopeInterceptor, ApiExceptionFilter } from './common/api-envelope';

async function bootstrap() {
  // cors: false blocks cross-origin requests at the Nest layer. Combined
  // with the 127.0.0.1 bind, nothing on the public internet can reach the
  // API; combined with the browser's Same-Origin Policy, no page loaded
  // from another origin in the user's browser can either.
  const app = await NestFactory.create(AppModule, { cors: false });

  // Security headers (CLAUDE.md §14). The report preview is served from
  // this host and MUST stay same-origin, so we lock everything that
  // could be a lateral-movement vector:
  //   - Content-Security-Policy: no inline anything, no external hosts,
  //     frame-ancestors 'none' (blocks every iframe embed).
  //   - Referrer-Policy: no referer out of the app.
  //   - X-Content-Type-Options: nosniff (belt-and-braces alongside the
  //     explicit Content-Type set on evidence/avatar/report routes).
  //   - Cross-Origin-Resource-Policy + Opener-Policy: isolate the window.
  // HSTS is not enabled because the tool binds to 127.0.0.1 only.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          'default-src': ["'none'"],
          'base-uri': ["'none'"],
          'form-action': ["'none'"],
          'frame-ancestors': ["'none'"],
          'img-src': ["'self'", 'data:'],
          'style-src': ["'self'", "'unsafe-inline'"],
          'script-src': ["'none'"],
          'connect-src': ["'self'"],
          'font-src': ["'self'", 'data:'],
        },
      },
      crossOriginEmbedderPolicy: false, // not needed; no SharedArrayBuffer
      crossOriginOpenerPolicy: { policy: 'same-origin' },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      referrerPolicy: { policy: 'no-referrer' },
      strictTransportSecurity: false, // localhost-only
      hidePoweredBy: true,
      noSniff: true,
      frameguard: { action: 'deny' },
      xssFilter: true,
    }),
  );
  app.use(cookieParser());

  // Request id for every request: sent as X-Request-Id and echoed as req_id
  // in the response envelope.
  app.use((req: any, res: any, next: () => void) => {
    req.reqId = randomUUID();
    res.setHeader('X-Request-Id', req.reqId);
    next();
  });

  // Every JSON response uses { rCode, rObj, rMsg, req_id }.
  app.useGlobalInterceptors(new ApiEnvelopeInterceptor());
  app.useGlobalFilters(new ApiExceptionFilter());

  // Body-size caps. Nest's express adapter exposes useBodyParser so we can
  // shrink the JSON limit from the 100 KB default to 512 KB (enough for a
  // deeply-nested snapshot PUT) and lock down urlencoded.
  const BODY_LIMIT = '512kb';
  (app as any).useBodyParser('json', { limit: BODY_LIMIT });
  (app as any).useBodyParser('urlencoded', { limit: BODY_LIMIT, extended: false });

  app.setGlobalPrefix('api');
  const port = Number(process.env.PORT ?? 3001);
  // Default stays 127.0.0.1 (local dev). The production container sets
  // HOST=0.0.0.0 so Caddy can reach it on the Docker network; the container
  // publishes no port to the host, so it is still not reachable directly.
  const host = process.env.HOST ?? '127.0.0.1';
  // Behind Caddy, trust exactly one proxy hop so req.ip is the real client.
  if (process.env.TRUST_PROXY === '1') (app as any).set('trust proxy', 1);
  await app.listen(port, host);
  console.log(`API listening on http://${host}:${port}`);
}
bootstrap();
