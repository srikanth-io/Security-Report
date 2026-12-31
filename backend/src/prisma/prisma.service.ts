import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { COMPANY_TABLES } from './company-tables';
import { currentCompany } from './company-context';

/** The database role company queries run as. Row-level security binds it. */
const APP_ROLE = 'security_report_app';

/**
 * The database as its owner: sees every company. Only for sign-in and accounts,
 * startup jobs, backups and the audit log. Everything else uses PrismaService.
 */
@Injectable()
export class SystemPrisma extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor() {
    // Prisma gives up after 2 seconds, too soon when many screens load again at once (modules/live).
    super({ transactionOptions: { maxWait: 10_000 } });
  }

  async onModuleInit() {
    await this.$connect();
    await this.prepareAppRole();
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }

  /** Runs at every start, because a restored backup has no roles or grants. Creating a role does not by itself allow switching to it (Postgres 16+). */
  private async prepareAppRole() {
    const tables = COMPANY_TABLES.map((t) => `"${t}"`).join(', ');
    await this.$transaction([
      this.$executeRaw`SELECT pg_advisory_xact_lock(727401)`,
      this.$executeRawUnsafe(`DO $$ BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN CREATE ROLE ${APP_ROLE} NOLOGIN; END IF;
        IF NOT pg_has_role(current_user, '${APP_ROLE}', 'SET') THEN EXECUTE format('GRANT ${APP_ROLE} TO %I', current_user); END IF;
        EXECUTE format('GRANT USAGE ON SCHEMA %I TO ${APP_ROLE}', current_schema());
      END $$`),
      this.$executeRawUnsafe(`GRANT SELECT, INSERT, UPDATE, DELETE ON ${tables} TO ${APP_ROLE}`),
    ]);
  }
}

type CompanyClient = Omit<PrismaClient, '$transaction' | '$connect' | '$disconnect' | '$on' | '$use' | '$extends'> & {
  // Only the callback form: the array form would lose the company setting.
  $transaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: { maxWait?: number; timeout?: number; isolationLevel?: Prisma.TransactionIsolationLevel },
  ): Promise<T>;
};

/**
 * The database as the signed-in company. Every query runs under row-level
 * security for that company, so a query that forgets to filter still cannot
 * read or change another company's rows. Without a company it throws.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
export abstract class PrismaService {}
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
export interface PrismaService extends CompanyClient {}

export function companyClient(system: SystemPrisma): PrismaService {
  const enter = (db: Prisma.TransactionClient) =>
    db.$executeRaw`SELECT set_config('role', ${APP_ROLE}, true), set_config('app.org', ${currentCompany().organizationId}, true)`;

  const scoped = system.$extends({
    query: {
      async $allOperations({ args, query }) {
        const [, result] = await system.$transaction([enter(system), query(args) as Prisma.PrismaPromise<unknown>]);
        return result;
      },
    },
  });

  const transaction: CompanyClient['$transaction'] = (fn, options) =>
    system.$transaction(async (tx) => {
      await enter(tx);
      return fn(tx);
    }, options);

  return new Proxy(scoped, {
    get: (target, key) => {
      if (key === '$transaction') return transaction;
      // Connecting and disconnecting are SystemPrisma's; Nest must not run them twice.
      if (key === 'onModuleInit' || key === 'onModuleDestroy') return undefined;
      return Reflect.get(target, key);
    },
  }) as unknown as PrismaService;
}
