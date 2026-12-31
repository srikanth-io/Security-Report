import { existsSync, promises as fs } from 'node:fs';
import * as path from 'node:path';
import { decryptFile, FileStorage } from '../files/file-storage';
import { STORED_DIR, STORED_KEY } from './backup-archive';

/** Uploads every stored file of an extracted backup; returns how many. Overwrites a file with the same path. */
export async function restoreFiles(folder: string, storage: FileStorage): Promise<number> {
  const keyFile = path.join(folder, STORED_KEY);
  if (!existsSync(keyFile)) return 0;
  const key = Buffer.from((await fs.readFile(keyFile, 'utf8')).trim(), 'hex');
  const root = path.join(folder, STORED_DIR);
  let done = 0;
  for (const company of await fs.readdir(root)) {
    for (const name of await fs.readdir(path.join(root, company))) {
      const storagePath = `${company}/${name}`;
      await storage.put(storagePath, decryptFile(key, storagePath, await fs.readFile(path.join(root, company, name))));
      done++;
    }
  }
  return done;
}
