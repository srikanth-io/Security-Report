const TIMEOUT_MS = 10_000;

/** Supabase Auth could not be reached, or answered something this app does not expect. */
export class SupabaseAuthError extends Error {
  constructor(message: string, readonly status = 0, readonly code = '') {
    super(message);
  }
}

export type AuthPasskey = { id: string; name: string; createdAt: string; lastUsedAt: string | null };
type Session = { access_token: string; user: { id: string } };
type Ceremony = { challenge_id: string; options: { publicKey?: unknown } };

/**
 * The Supabase Auth calls the API makes, over its HTTP interface. Browsers never
 * talk to Supabase Auth: they keep this app's own session cookie, and a Supabase
 * session made on the way is ended at once.
 */
export class SupabaseAuth {
  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
  ) {}

  /** Null unless SUPABASE_AUTH is on: this app then checks passwords and passkeys itself. */
  static fromEnv(): SupabaseAuth | null {
    if (process.env.SUPABASE_AUTH?.trim() !== 'on') return null;
    const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!url || !serviceKey) throw new Error('SUPABASE_AUTH is on but SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is not set.');
    return new SupabaseAuth(`${url}/auth/v1`, serviceKey);
  }

  /** The id of the person this password belongs to, or null when it is wrong. */
  async checkPassword(email: string, password: string): Promise<string | null> {
    try {
      const session = await this.call<Session>('POST', '/token?grant_type=password', { email, password });
      await this.end(session);
      return session.user.id;
    } catch (err) {
      if (err instanceof SupabaseAuthError && ['invalid_credentials', 'user_banned'].includes(err.code)) return null;
      throw err;
    }
  }

  async exists(id: string): Promise<boolean> {
    try {
      await this.call('GET', `/admin/users/${id}`);
      return true;
    } catch (err) {
      if (isNotFound(err)) return false;
      throw err;
    }
  }

  /** Adds a person with their existing argon2id hash, so nobody has to choose a new password. */
  async create(email: string, passwordHash: string): Promise<string> {
    const user = await this.call<{ id: string }>('POST', '/admin/users', { email, email_confirm: true, password_hash: passwordHash });
    return user.id;
  }

  async findByEmail(email: string): Promise<string | null> {
    const { users } = await this.call<{ users: { id: string; email?: string }[] }>('GET', `/admin/users?per_page=200&filter=${encodeURIComponent(email)}`);
    return users.find((u) => u.email?.toLowerCase() === email)?.id ?? null;
  }

  async update(id: string, change: { password?: string; email?: string }) {
    await this.call('PUT', `/admin/users/${id}`, change.email ? { ...change, email_confirm: true } : change);
  }

  async remove(id: string) {
    await this.call('DELETE', `/admin/users/${id}`).catch((err) => {
      if (!isNotFound(err)) throw err;
    });
  }

  // -------------------------------------------------------------- passkeys

  async listPasskeys(id: string): Promise<AuthPasskey[]> {
    const rows = await this.call<{ id: string; friendly_name?: string; created_at: string; last_used_at?: string }[]>('GET', `/admin/users/${id}/passkeys`);
    return rows.map((r) => ({ id: r.id, name: r.friendly_name ?? '', createdAt: r.created_at, lastUsedAt: r.last_used_at ?? null }));
  }

  async deletePasskey(id: string, passkeyId: string) {
    await this.call('DELETE', `/admin/users/${id}/passkeys/${encodeURIComponent(passkeyId)}`);
  }

  startPasskeyRegistration(email: string) {
    return this.asPerson(email, async (token) => ceremony(await this.call<Ceremony>('POST', '/passkeys/registration/options', {}, token)));
  }

  finishPasskeyRegistration(email: string, challengeId: string, credential: unknown, name: string) {
    return this.asPerson(email, async (token) => {
      const made = await this.call<{ id: string }>('POST', '/passkeys/registration/verify', { challenge_id: challengeId, credential }, token);
      await this.call('PATCH', `/passkeys/${made.id}`, { friendly_name: name }, token);
    });
  }

  async startPasskeyLogin() {
    return ceremony(await this.call<Ceremony>('POST', '/passkeys/authentication/options', {}, null));
  }

  /** The id of the person whose passkey signed the challenge. */
  async finishPasskeyLogin(challengeId: string, credential: unknown): Promise<string> {
    const session = await this.call<Session>('POST', '/passkeys/authentication/verify', { challenge_id: challengeId, credential }, null);
    await this.end(session);
    return session.user.id;
  }

  /** Runs `fn` with a short session of a person who is already signed in to this app. No email is sent. */
  private async asPerson<T>(email: string, fn: (token: string) => Promise<T>): Promise<T> {
    const { hashed_token } = await this.call<{ hashed_token: string }>('POST', '/admin/generate_link', { type: 'magiclink', email });
    const session = await this.call<Session>('POST', '/verify', { type: 'magiclink', token_hash: hashed_token }, null);
    try {
      return await fn(session.access_token);
    } finally {
      await this.end(session);
    }
  }

  /** Best effort: a session that stays behind expires by itself and its token went nowhere. */
  private async end(session: Session) {
    await this.call('POST', '/logout?scope=local', {}, session.access_token).catch(() => undefined);
  }

  /** `token`: the service key by default, a person's token, or null for a public call. */
  private async call<T = unknown>(method: string, path: string, body?: unknown, token: string | null = this.serviceKey): Promise<T> {
    let res: Response;
    let text: string;
    try {
      res = await fetch(this.url + path, {
        method,
        headers: { apikey: this.serviceKey, 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      text = await res.text();
    } catch (err) {
      throw new SupabaseAuthError(`Supabase Auth does not answer: ${(err as Error).message}`);
    }
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      /* a gateway error page */
    }
    if (!res.ok) throw new SupabaseAuthError(`Supabase Auth answered ${res.status} to ${method} ${path.split('?')[0]}: ${data?.msg ?? ''}`, res.status, data?.error_code ?? '');
    return data as T;
  }
}

const isNotFound = (err: unknown) => err instanceof SupabaseAuthError && err.code === 'user_not_found';

const ceremony = (c: Ceremony) => ({ challengeId: c.challenge_id, options: c.options.publicKey ?? c.options });
