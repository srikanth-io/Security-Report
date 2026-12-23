import type { NextFunction, Request, Response } from 'express';
import { reqIdOf } from './api-envelope';

/**
 * In-process sliding-window rate limit, keyed by IP. Only the
 * sensitive auth routes use it; the rest of the API is behind a session
 * cookie so a brute-force attack would first have to beat login, which is
 * exactly what this limiter guards.
 *
 * Window: 60 seconds. Burst caps live per endpoint. The lockout counter in
 * AuthService stays unchanged — this fires FIRST, before we even compute
 * argon2, so a scripted attacker can't amortise CPU against us.
 *
 * Why not nestjs/throttler: that package uses a global storage model keyed
 * by request route and drags Reflect metadata we don't need. A 40-line
 * middleware is clearer and easier to audit for a security-review pass.
 */
const WINDOW_MS = 60_000;

type Bucket = { timestamps: number[] };

export function createRateLimiter(max: number, windowMs = WINDOW_MS) {
  const buckets = new Map<string, Bucket>();

  // Periodic cleanup so the Map can't grow unbounded under IP spoofing or
  // sustained attack. Runs once a minute, scans small; safe for the
  // localhost-only process.
  const timer = setInterval(() => {
    const cutoff = Date.now() - windowMs;
    for (const [k, b] of buckets) {
      b.timestamps = b.timestamps.filter((t) => t > cutoff);
      if (b.timestamps.length === 0) buckets.delete(k);
    }
  }, windowMs);
  timer.unref?.();

  return function rateLimit(req: Request, res: Response, next: NextFunction) {
    // Keyed by address only: each limiter already belongs to one set of routes.
    // The path must not be in the key, because routes match in any letter case
    // and every spelling would get its own allowance.
    const key = req.ip ?? '0.0.0.0';
    const now = Date.now();
    const cutoff = now - windowMs;
    let b = buckets.get(key);
    if (!b) {
      b = { timestamps: [] };
      buckets.set(key, b);
    }
    b.timestamps = b.timestamps.filter((t) => t > cutoff);
    if (b.timestamps.length >= max) {
      res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
      res.status(429).json({ rCode: 429, rObj: {}, rMsg: ['RATE_LIMITED'], req_id: reqIdOf(req) });
      return;
    }
    b.timestamps.push(now);
    next();
  };
}
