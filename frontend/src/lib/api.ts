// Typed API client. Every method returns Promise<T> or throws ApiError, whose
// `code` the UI maps to display text via @security-report/content's messages map. Never
// surfaces raw server text; keeps the backend's "codes, never display text"
// contract on the client side too (CLAUDE.md §9).
//
// Every JSON response from the API is an envelope:
//   { rCode, rObj, rMsg, req_id }
// On success the client returns rObj. On failure it throws ApiError with the
// code from rMsg[0], the details from rObj, and req_id for support.

export class ApiError extends Error {
  code: string;
  status: number;
  reqId?: string;
  issues?: Array<{ path: string; code: string; message: string }>;
  /**
   * Error details from the envelope's rObj (minus issues), so callers can
   * lift inline payloads like ROUND_HAS_BLOCKING_ISSUES's blocking/warnings
   * lists without a second round-trip to /validate.
   */
  detail?: Record<string, unknown>;
  constructor(
    code: string,
    status: number,
    issues?: ApiError['issues'],
    detail?: Record<string, unknown>,
    reqId?: string,
  ) {
    super(code);
    this.code = code;
    this.status = status;
    this.issues = issues;
    this.detail = detail;
    this.reqId = reqId;
  }
}

import { trackRequest } from './api-activity';

// Called when a read is refused because the session has ended, so the app can
// go to sign-in. Writes are left out: the screen may hold unsaved text, so it
// stays open and shows the error instead.
let sessionEnded: (() => void) | null = null;
export function onSessionEnded(handler: (() => void) | null) {
  sessionEnded = handler;
}

/** Names this tab, so the notice about its own change is not sent back to it (lib/live-updates). */
export const TAB_ID = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');

type Envelope = { rCode: number; rObj: unknown; rMsg: unknown[]; req_id?: string };

type FetchOpts = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  // For endpoints that return raw bytes (PDF, image).
  responseType?: 'json' | 'blob' | 'text';
  // Background requests (polling, type-ahead search) skip the global loader.
  quiet?: boolean;
};

/** Share of an upload that has left the browser, 0 to 1. */
export type OnProgress = (fraction: number) => void;

function isEnvelope(v: unknown): v is Envelope {
  return !!v && typeof v === 'object' && 'rCode' in v && 'rObj' in v && 'rMsg' in v;
}

async function doRequest<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  try {
    return await send<T>(path, opts);
  } catch (err) {
    if (err instanceof ApiError && err.code === 'AUTH_SESSION_EXPIRED' && (opts.method ?? 'GET') === 'GET') sessionEnded?.();
    throw err;
  }
}

async function send<T>(path: string, opts: FetchOpts): Promise<T> {
  const headers: Record<string, string> = { 'X-Tab-Id': TAB_ID };
  let body: BodyInit | undefined;
  if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch('/api' + path, {
    method: opts.method ?? 'GET',
    credentials: 'same-origin', // session cookie is HttpOnly + SameSite=Strict
    headers,
    body,
  });

  if (opts.responseType === 'blob') {
    if (!res.ok) throw await errorFrom(res);
    return (await res.blob()) as unknown as T;
  }
  if (opts.responseType === 'text') {
    if (!res.ok) throw await errorFrom(res);
    return (await res.text()) as unknown as T;
  }

  if (res.status === 204) return undefined as unknown as T;
  const text = await res.text();
  const json = text ? safeParse(text) : undefined;
  if (!res.ok) throw fromBody(json, res.status);

  if (isEnvelope(json)) return (json.rObj ?? {}) as T;
  return (json ?? ({} as T)) as T;
}

/** A multipart POST that reports its progress, which fetch() cannot do. */
function sendForm<T>(path: string, form: FormData, onProgress?: OnProgress): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api' + path); // same origin: the session cookie goes along
    xhr.setRequestHeader('X-Tab-Id', TAB_ID);
    if (onProgress) xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onerror = () => reject(new TypeError('Failed to fetch')); // what fetch() throws
    xhr.onload = () => {
      const json = xhr.responseText ? safeParse(xhr.responseText) : undefined;
      if (xhr.status < 200 || xhr.status >= 300) return reject(fromBody(json, xhr.status));
      resolve((isEnvelope(json) ? (json.rObj ?? {}) : (json ?? {})) as T);
    };
    xhr.send(form);
  });
}

/** Every request is tracked so the global loader shows while it is in flight, unless `quiet`. */
function request<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  return opts.quiet ? doRequest<T>(path, opts) : trackRequest(doRequest<T>(path, opts));
}

async function errorFrom(res: Response): Promise<ApiError> {
  const text = await res.text().catch(() => '');
  return fromBody(text ? safeParse(text) : undefined, res.status);
}

/** Builds an ApiError from an error envelope (or a legacy body, if one arrives). */
function fromBody(json: unknown, status: number): ApiError {
  if (isEnvelope(json)) {
    const obj = (json.rObj ?? {}) as Record<string, unknown>;
    const code = knownCode(json.rMsg[0], status);
    return new ApiError(code, status, obj.issues as ApiError['issues'], detailOf(obj), json.req_id);
  }
  const j = (json as Record<string, unknown>) ?? {};
  const code = knownCode(j.message, status);
  return new ApiError(code, status, j.issues as ApiError['issues'], detailOf(j));
}

/**
 * The error code to show: the API's own code (UPPER_SNAKE_CASE), else the
 * HTTP status. A framework message such as "Cannot PATCH /api/..." is not
 * meant for people; codeToText turns HTTP_<status> into plain words.
 */
function knownCode(v: unknown, status: number): string {
  return typeof v === 'string' && /^[A-Z][A-Z0-9_]+$/.test(v) ? v : `HTTP_${status}`;
}

function detailOf(j: Record<string, unknown>): Record<string, unknown> | undefined {
  const { issues, ...rest } = j;
  void issues;
  return Object.keys(rest).length ? rest : undefined;
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

export const api = {
  get: <T>(p: string, o: Omit<FetchOpts, 'method' | 'body'> = {}) =>
    request<T>(p, { ...o, method: 'GET' }),
  post: <T>(p: string, body?: unknown, o: Omit<FetchOpts, 'method' | 'body'> = {}) =>
    request<T>(p, { ...o, method: 'POST', body }),
  patch: <T>(p: string, body?: unknown, o: Omit<FetchOpts, 'method' | 'body'> = {}) =>
    request<T>(p, { ...o, method: 'PATCH', body }),
  put: <T>(p: string, body?: unknown, o: Omit<FetchOpts, 'method' | 'body'> = {}) =>
    request<T>(p, { ...o, method: 'PUT', body }),
  del: <T>(p: string, o: Omit<FetchOpts, 'method' | 'body'> = {}) =>
    request<T>(p, { ...o, method: 'DELETE' }),
  upload: <T>(p: string, form: FormData, onProgress?: OnProgress) =>
    trackRequest(sendForm<T>(p, form, onProgress)),
};
