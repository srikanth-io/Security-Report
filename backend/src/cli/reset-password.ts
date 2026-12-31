/**
 * Set a new password from the machine that runs the API, for an account that
 * cannot use the web reset (it needs an authenticator or recovery code).
 * Being able to run this already means having the database password.
 *
 *   pnpm --filter @security-report/api account:reset-password
 *
 * Two-factor stays as it is. The next sign-in links the account to Supabase Auth again,
 * with this password; passkeys kept there have to be added again. Every session of the account ends and its API tokens are deleted.
 */
import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import { PasswordSchema } from '../modules/auth/auth.password';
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

    const password = await ask('New password: ', true);
    const checked = PasswordSchema.safeParse(password);
    if (!checked.success) throw new Error(checked.error.issues[0]!.message);
    if ((await ask('Repeat the new password: ', true)) !== password) throw new Error('The two passwords do not match.');

    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    await prisma.$transaction([
      prisma.user.update({ where: { id: user.id }, data: { passwordHash, authId: null, failedLoginAttempts: 0, lockedUntil: null } }),
      prisma.session.deleteMany({ where: { userId: user.id } }),
      prisma.apiToken.deleteMany({ where: { userId: user.id } }),
    ]);
    console.log(`Password changed for ${user.username}. Sign in with the new password.`);
  } finally {
    close();
    await prisma.$disconnect();
  }
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exitCode = 1;
});
