import * as path from 'node:path';

/**
 * Folder for backups and for files left by early versions. The container sets
 * SECURITY_REPORT_DATA_DIR to its mounted volume; on a developer's PC it is <project>/data.
 */
export const DATA_DIR = process.env.SECURITY_REPORT_DATA_DIR
  ? path.resolve(process.env.SECURITY_REPORT_DATA_DIR)
  : path.resolve(__dirname, '..', '..', '..', '..', 'data');

/** True when `target` is `dir` or lies inside it. */
export function isInside(dir: string, target: string): boolean {
  const rel = path.relative(dir, target);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}
