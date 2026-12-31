/**
 * Put the stored files of a backup back into Supabase Storage. Run it after
 * backup:extract and after loading the database dump.
 *
 *   pnpm --filter @security-report/api backup:restore-files <extracted folder>
 *
 * The files are encrypted again with this machine's FILE_ENCRYPTION_KEY, so it
 * may differ from the one the backup was made with.
 */
import '@prisma/client'; // loads .env
import * as path from 'node:path';
import { existsSync } from 'node:fs';
import { restoreFiles } from '../modules/backup/restore-files';
import { FileStorage } from '../modules/files/file-storage';

async function main() {
  const [folder] = process.argv.slice(2);
  if (!folder || !existsSync(folder)) throw new Error('Usage: backup:restore-files <extracted folder>');
  const storage = FileStorage.fromEnv();
  if (!storage) throw new Error('SUPABASE_URL is not set.');
  console.log(`${await restoreFiles(path.resolve(folder), storage)} file(s) restored to Storage.`);
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exitCode = 1;
});
