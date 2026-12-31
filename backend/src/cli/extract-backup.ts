/**
 * Decrypt a backup archive into a folder, on any machine that has the
 * passphrase. deploy/README.md explains how to load the result.
 *
 *   pnpm --filter @security-report/api backup:extract <archive.tar.gz.enc> <new folder>
 */
import * as path from 'node:path';
import { existsSync, promises as fs } from 'node:fs';
import { extractBackup } from '../modules/backup/backup-archive';
import { prompter } from './prompt';

async function main() {
  const [archive, folder] = process.argv.slice(2);
  if (!archive || !folder) throw new Error('Usage: backup:extract <archive.tar.gz.enc> <new folder>');
  const out = path.resolve(folder);
  if (existsSync(out)) throw new Error(`${out} already exists. Choose a new folder.`);

  const { ask, close } = prompter();
  try {
    const passphrase = await ask('Backup passphrase: ', true);
    await fs.mkdir(out, { recursive: true, mode: 0o700 });
    const files = await extractBackup(path.resolve(archive), out, passphrase).catch(async (err) => {
      await fs.rmdir(out).catch(() => undefined); // only when nothing was written
      throw err;
    });
    console.log(`${files.length} file(s) written to ${out}. They are not encrypted: delete them when you are done.`);
  } finally {
    close();
  }
}

main().catch((err: Error) => {
  console.error(err.message);
  process.exitCode = 1;
});
