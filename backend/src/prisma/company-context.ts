import { AsyncLocalStorage } from 'node:async_hooks';

/** Which company the current request (or background job) works for. */
export interface CompanyContext {
  organizationId?: string;
  isHost?: boolean;
}

const storage = new AsyncLocalStorage<CompanyContext>();

/** Opens an empty context for a request; SessionGuard fills it after sign-in is checked. */
export const openCompanyContext = (next: () => void) => storage.run({}, next);

/**
 * Runs `fn` as one company, outside a request. Awaited inside, because a Prisma
 * query only starts when it is awaited.
 */
export const runAsCompany = <T>(ctx: Required<CompanyContext>, fn: () => Promise<T>) => storage.run(ctx, async () => await fn());

export function enterCompany(ctx: Required<CompanyContext>) {
  const store = storage.getStore();
  if (!store) throw new Error('COMPANY_CONTEXT_MISSING');
  Object.assign(store, ctx);
}

/** The current company. Throws when there is none, so a forgotten context fails instead of leaking. */
export function currentCompany(): Required<CompanyContext> {
  const store = storage.getStore();
  if (!store?.organizationId) throw new Error('COMPANY_CONTEXT_MISSING');
  return { organizationId: store.organizationId, isHost: !!store.isHost };
}
