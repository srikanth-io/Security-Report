const TOPIC = 'realtime:security-report:changes';
const HEARTBEAT_MS = 25_000;
const RETRY_MAX_MS = 30_000;

/** Which company changed something, and the browser tab that did it. Never what was changed. */
export type Change = { organizationId: string; tab: string | null };

/**
 * One private Supabase Realtime channel that carries change notices between API
 * processes. Only the service key may join it; browsers listen to this API instead.
 */
export class Realtime {
  private socket: WebSocket | null = null;
  private timer: NodeJS.Timeout | null = null;
  private joined = false;
  private closed = false;
  private failures = 0;
  private answered = true;
  private ref = 1;

  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    private readonly on: { change: (c: Change) => void; up: () => void; down: (why: string) => void },
  ) {}

  static fromEnv(on: Realtime['on']): Realtime | null {
    const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '').replace(/^http/, 'ws');
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    return url && serviceKey ? new Realtime(`${url}/realtime/v1/websocket?vsn=1.0.0`, serviceKey, on) : null;
  }

  connect() {
    if (this.closed) return;
    // The key goes in a header: an address would end up in the gateway's log.
    const options = { headers: { apikey: this.serviceKey } } as unknown as string[];
    const socket = new WebSocket(this.url, options);
    this.socket = socket;
    this.answered = true;
    socket.onopen = () => {
      this.push(TOPIC, 'phx_join', { config: { private: true, broadcast: { self: true } }, access_token: this.serviceKey });
      this.timer = setInterval(() => this.heartbeat(), HEARTBEAT_MS);
    };
    socket.onmessage = (m) => this.receive(String(m.data));
    socket.onerror = () => undefined; // onclose follows
    socket.onclose = () => this.lost(socket, 'the connection closed');
  }

  /** False when the channel is down, so the caller tells its own browsers directly. */
  send(change: Change): boolean {
    if (!this.joined) return false;
    this.push(TOPIC, 'broadcast', { type: 'broadcast', event: 'change', payload: change });
    return true;
  }

  close() {
    this.closed = true;
    this.joined = false;
    if (this.timer) clearTimeout(this.timer);
    this.socket?.close();
  }

  private push(topic: string, event: string, payload: unknown) {
    this.socket?.send(JSON.stringify({ topic, event, payload, ref: String(this.ref++), join_ref: '1' }));
  }

  private heartbeat() {
    if (!this.answered) return this.lost(this.socket, 'no answer');
    this.answered = false;
    this.push('phoenix', 'heartbeat', {});
  }

  private receive(text: string) {
    const { topic, event, payload } = JSON.parse(text);
    if (topic === 'phoenix') this.answered = true;
    if (topic !== TOPIC) return;
    if (event === 'broadcast') return this.on.change(payload.payload);
    if (event === 'phx_close' || event === 'phx_error') return this.lost(this.socket, 'the channel closed');
    if (event !== 'phx_reply' || this.joined) return;
    if (payload.status !== 'ok') return this.lost(this.socket, `the channel was refused: ${payload.response?.reason ?? ''}`);
    this.joined = true;
    this.failures = 0;
    this.on.up();
  }

  private lost(socket: WebSocket | null, why: string) {
    if (this.closed || socket !== this.socket) return; // already handled
    this.socket = null;
    this.joined = false;
    if (this.timer) clearInterval(this.timer);
    socket?.close();
    this.on.down(why);
    this.timer = setTimeout(() => this.connect(), Math.min(1000 * 2 ** this.failures++, RETRY_MAX_MS));
    this.timer.unref();
  }
}
