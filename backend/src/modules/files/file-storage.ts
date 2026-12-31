import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const BUCKET = 'files';
const TIMEOUT_MS = 60_000;
const VERSION = 1;
const HEADER = 13; // version(1) | iv(12)
const TAG = 16;

/** Storage could not be reached or refused the request. Not the same as a missing file. */
export class FileStorageError extends Error {}

/** AES-256-GCM. The path is authenticated, so one object cannot stand in for another. */
export function encryptFile(key: Buffer, path: string, bytes: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv).setAAD(Buffer.from(path));
  return Buffer.concat([Buffer.from([VERSION]), iv, cipher.update(bytes), cipher.final(), cipher.getAuthTag()]);
}

/** Throws when the key is wrong or a single byte or the path was changed. */
export function decryptFile(key: Buffer, path: string, sealed: Buffer): Buffer {
  if (sealed.length < HEADER + TAG || sealed[0] !== VERSION) throw new Error('Not an encrypted file.');
  const decipher = createDecipheriv('aes-256-gcm', key, sealed.subarray(1, HEADER), { authTagLength: TAG }).setAAD(Buffer.from(path));
  decipher.setAuthTag(sealed.subarray(sealed.length - TAG));
  return Buffer.concat([decipher.update(sealed.subarray(HEADER, sealed.length - TAG)), decipher.final()]);
}

/**
 * The private Supabase Storage bucket every file is kept in. Files are encrypted
 * here before they are sent, so neither Storage nor its disk ever holds a
 * readable one. Only the API has the service key and the file key.
 */
export class FileStorage {
  private bucketReady: Promise<void> | null = null;

  constructor(
    private readonly url: string,
    private readonly serviceKey: string,
    readonly fileKey: Buffer,
  ) {}

  /** Null when SUPABASE_URL is not set: files then stay in the database. */
  static fromEnv(): FileStorage | null {
    const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
    if (!url) return null;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const fileKey = process.env.FILE_ENCRYPTION_KEY?.trim() ?? '';
    if (!serviceKey) throw new Error('SUPABASE_URL is set but SUPABASE_SERVICE_ROLE_KEY is not.');
    if (!/^[0-9a-f]{64}$/i.test(fileKey)) throw new Error('FILE_ENCRYPTION_KEY must be 64 hex characters.');
    return new FileStorage(url, serviceKey, Buffer.from(fileKey, 'hex'));
  }

  async put(path: string, bytes: Buffer) {
    await this.ready();
    const res = await this.request('POST', `object/${BUCKET}/${path}`, encryptFile(this.fileKey, path, bytes), 'application/octet-stream');
    if (!res.ok) throw await failure(res);
  }

  /** The stored, still encrypted bytes; null when there is no such object. */
  async getSealed(path: string): Promise<Buffer | null> {
    const res = await this.request('GET', `object/authenticated/${BUCKET}/${path}`);
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    const err = await failure(res);
    if (err.notFound) return null;
    throw err;
  }

  /** The file; null when it is gone or can no longer be decrypted. */
  async get(path: string): Promise<Buffer | null> {
    const sealed = await this.getSealed(path);
    if (!sealed) return null;
    try {
      return decryptFile(this.fileKey, path, sealed);
    } catch {
      return null;
    }
  }

  async remove(paths: string[]) {
    if (!paths.length) return;
    const res = await this.request('DELETE', `object/${BUCKET}`, JSON.stringify({ prefixes: paths }), 'application/json');
    if (!res.ok) throw await failure(res);
  }

  /** Creates the private bucket on first use. A failure is tried again next time. */
  private ready() {
    this.bucketReady ??= (async () => {
      const found = await this.request('GET', `bucket/${BUCKET}`);
      if (found.ok) {
        if ((await found.json()).public) throw new FileStorageError('The files bucket is public. Make it private in Supabase.');
        return;
      }
      const res = await this.request('POST', 'bucket', JSON.stringify({ id: BUCKET, name: BUCKET, public: false }), 'application/json');
      if (!res.ok) {
        const err = await failure(res);
        if (!/exist|duplicate/i.test(err.message)) throw err;
      }
    })().catch((err) => {
      this.bucketReady = null;
      throw err;
    });
    return this.bucketReady;
  }

  private async request(method: string, path: string, body?: Buffer | string, type?: string) {
    try {
      return await fetch(`${this.url}/storage/v1/${path}`, {
        method,
        headers: { apikey: this.serviceKey, authorization: `Bearer ${this.serviceKey}`, 'x-upsert': 'true', ...(type ? { 'content-type': type } : {}) },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      throw new FileStorageError(`Storage does not answer: ${(err as Error).message}`);
    }
  }
}

/** Storage answers 400 with statusCode "404" for a missing object. */
async function failure(res: Response) {
  const text = await res.text().catch(() => '');
  let body: { statusCode?: string; error?: string } = {};
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON: a gateway error page */
  }
  const missing = body.error === 'not_found' || body.error === 'Not found' || body.error === 'NoSuchKey';
  const err = new FileStorageError(`Storage answered ${res.status}: ${text.slice(0, 200)}`);
  return Object.assign(err, { notFound: missing && (res.status === 404 || body.statusCode === '404') });
}
