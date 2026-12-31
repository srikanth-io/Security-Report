/**
 * Makes an API token, which lets an AI agent use this app through the MCP
 * server (/api/mcp) as one of its accounts. Run on the machine that runs the
 * API; being able to run this already means having the database password.
 *
 *   pnpm --filter @security-report/api account:create-token
 */
import { PrismaClient } from '@prisma/client';
import { NewApiTokenSchema, newApiToken } from '../modules/auth/api-token';
import { prompter } from './prompt';

async function main() {
  const { ask, close } = prompter();
  const prisma = new PrismaClient();
  try {
    const identifier = (await ask('Username or email: ')).trim();
    const user = await prisma.user.findFirst({
      where: { OR: [{ username: identifier }, { email: identifier.toLowerCase() }] },
      select: { id: true, username: true },
    });
    if (!user) throw new Error('No account matches that username or email.');

    const input = NewApiTokenSchema.safeParse({
      name: await ask('Name for the token (e.g. Claude Code): '),
      scope: (await ask('Access, read or write [write]: ')).trim().toLowerCase() || 'write',
      expiresInDays: Number((await ask('Days until it expires, 1-365 [90]: ')).trim() || 90),
    });
    if (!input.success) throw new Error(input.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('\n'));

    const { token, data } = newApiToken(input.data);
    await prisma.apiToken.create({ data: { ...data, userId: user.id } });
    console.log(`\nToken for ${user.username}, valid until ${data.expiresAt.toISOString().slice(0, 10)}. It is shown only now:\n\n${token}\n`);
  } finally {
    close();
    await prisma.$disconnect();
  }
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exitCode = 1;
});
