import type { Request } from 'express';

const TIMEOUT_MS = 60_000;

type Issue = { path: string; message: string };

/** Calls this API over loopback, as the caller of an MCP request. */
export class RestClient {
  private readonly base: string;
  private readonly headers: Record<string, string>;

  constructor(req: Request) {
    this.base = `http://127.0.0.1:${req.socket.localPort}/api`;
    this.headers = {
      authorization: req.headers.authorization!,
      'user-agent': `MCP ${req.headers['user-agent'] ?? ''}`.trim(),
      // The audit log keeps the agent's address (read only behind the proxy, TRUST_PROXY=1).
      ...(req.ip ? { 'x-forwarded-for': req.ip } : {}),
    };
  }

  get = (path: string) => this.json('GET', path);
  post = (path: string, body: unknown = {}) => this.json('POST', path, body);
  put = (path: string, body: unknown) => this.json('PUT', path, body);
  patch = (path: string, body: unknown) => this.json('PATCH', path, body);

  async file(path: string) {
    const res = await this.send('GET', path);
    return { mime: res.headers.get('content-type')?.split(';')[0] ?? '', bytes: Buffer.from(await res.arrayBuffer()) };
  }

  // Answers are the app's own JSON; the tools pick what they need from it.
  private async json(method: string, path: string, body?: unknown): Promise<any> {
    return ((await (await this.send(method, path, body)).json()) as { rObj: unknown }).rObj;
  }

  private async send(method: string, path: string, body?: unknown): Promise<Response> {
    const form = body instanceof FormData;
    const res = await fetch(this.base + path, {
      method,
      headers: { ...this.headers, ...(body === undefined || form ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return res;
    const error = (await res.json().catch(() => null)) as { rMsg?: string[]; rObj?: { issues?: Issue[] } } | null;
    const issues = error?.rObj?.issues?.map((i) => `${i.path}: ${i.message}`) ?? [];
    throw new Error([error?.rMsg?.[0] ?? `HTTP_${res.status}`, ...issues].join('\n'));
  }
}
