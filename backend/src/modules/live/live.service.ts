import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Response } from 'express';
import { AuthService } from '../auth/auth.service';
import { Realtime, type Change } from './realtime';

/** How often an open stream is checked: long enough to be cheap, short enough that proxies keep it. */
const CHECK_MS = 25_000;
/** Browsers open one stream per visible tab. */
const STREAMS_PER_SESSION = 20;

type Listener = { res: Response; organizationId: string; tab: string | null; sessionId: string };

/**
 * Tells the browsers of a company that something changed, so open screens load
 * it again. A notice says nothing about what changed: the data itself only ever
 * comes from the normal, checked and audited routes.
 */
@Injectable()
export class LiveService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Live');
  private readonly listeners = new Set<Listener>();
  private down = false;
  private timer: NodeJS.Timeout | null = null;
  private readonly realtime = Realtime.fromEnv({
    change: (c) => this.deliver(c),
    up: () => {
      if (!this.down) return;
      this.down = false;
      this.log.log('Supabase Realtime is back.');
      this.deliverToAll(); // notices from other API processes may have been missed
    },
    down: (why) => {
      if (this.down) return;
      this.down = true;
      this.log.warn(`Supabase Realtime does not answer (${why}). Changes still reach the browsers of this API.`);
      this.deliverToAll(); // the last notices may not have arrived
    },
  });

  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  onModuleInit() {
    this.realtime?.connect();
    this.timer = setInterval(() => void this.check(), CHECK_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    this.realtime?.close();
    for (const l of this.listeners) l.res.end();
  }

  notify(organizationId: string, tab: string | null = null) {
    const change = { organizationId, tab };
    if (!this.realtime?.send(change)) this.deliver(change);
  }

  /** False when this session already has too many streams open. */
  listen(listener: Listener): boolean {
    if ([...this.listeners].filter((l) => l.sessionId === listener.sessionId).length >= STREAMS_PER_SESSION) return false;
    const { res } = listener;
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\n\n');
    this.listeners.add(listener);
    res.on('close', () => this.listeners.delete(listener));
    return true;
  }

  /** Ends the streams of sessions that have ended, and keeps the others open through proxies. */
  async check() {
    for (const l of [...this.listeners]) {
      const alive = await this.auth.sessionAlive(l.sessionId, l.organizationId).catch(() => true);
      if (alive) l.res.write(': still here\n\n');
      else l.res.end();
    }
  }

  private deliver(c: Change) {
    for (const l of this.listeners) if (l.organizationId === c.organizationId && (!c.tab || l.tab !== c.tab)) l.res.write('data: changed\n\n');
  }

  private deliverToAll() {
    for (const l of this.listeners) l.res.write('data: changed\n\n');
  }
}
