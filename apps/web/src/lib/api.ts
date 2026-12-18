// Typed API client. Every method returns Promise<T> or throws ApiError, whose
// `code` the UI maps to display text via @vapt/content's messages map. Never
// surfaces raw server text; keeps the backend's "codes, never display text"
// contract on the client side too (CLAUDE.md §9).

export class ApiError extends Error {
  code: string;
  status: number;
  issues?: Array<{ path: string; code: string; message: string }>;
  /**
   * Whole error body from the API (minus Nest's `message` + `statusCode`),
   * so callers can lift inline payloads like ROUND_HAS_BLOCKING_ISSUES's
   * blocking/warnings lists without a second round-trip to /validate.
   */
  detail?: Record<string, unknown>;
  constructor(code: string, status: number, issues?: ApiError['issues'], detail?: Record<string, unknown>) {
    super(code);
    this.code = code;
    this.status = status;
    this.issues = issues;
    this.detail = detail;
  }
}

type FetchOpts = {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  // Multipart uploads: pass a ready FormData instead of JSON body.
  form?: FormData;
  // For endpoints that return raw bytes (PDF, image).
  responseType?: 'json' | 'blob' | 'text';
};

async function request<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  const headers: Record<string, string> = {};
  let body: BodyInit | undefined;
  if (opts.form) {
    body = opts.form;
  } else if (opts.body !== undefined) {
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
  if (!res.ok) {
    const code = extractCode(json) ?? `HTTP_${res.status}`;
    const j = (json as Record<string, unknown>) ?? {};
    throw new ApiError(code, res.status, j.issues as ApiError['issues'], detailOf(j));
  }
  return (json ?? ({} as T)) as T;
}

async function errorFrom(res: Response): Promise<ApiError> {
  const text = await res.text().catch(() => '');
  const json = text ? safeParse(text) : undefined;
  const code = extractCode(json) ?? `HTTP_${res.status}`;
  const j = (json as Record<string, unknown>) ?? {};
  return new ApiError(code, res.status, j.issues as ApiError['issues'], detailOf(j));
}

function detailOf(j: Record<string, unknown>): Record<string, unknown> | undefined {
  const { message, statusCode, error, issues, ...rest } = j;
  void message; void statusCode; void error; void issues;
  return Object.keys(rest).length ? rest : undefined;
}

function safeParse(s: string): unknown {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

function extractCode(json: unknown): string | undefined {
  if (!json || typeof json !== 'object') return undefined;
  const o = json as Record<string, unknown>;
  // The backend consistently puts the typed code in `message` (Nest's default
  // exception shape) or inlines under `code` for Zod issues.
  if (typeof o.message === 'string') return o.message;
  if (typeof o.code === 'string') return o.code;
  return undefined;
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
  upload: <T>(p: string, form: FormData) =>
    request<T>(p, { method: 'POST', form }),
};
