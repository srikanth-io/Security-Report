import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Aptos for the SwiftAnt report. Office downloads it into its own
 * font cache instead of installing it, so Chrome cannot find it by name: the
 * faces are read from there and handed to the report as data: URLs. The font
 * is never stored in the repo. Without it the report falls back to Segoe UI.
 */
let cached: string | undefined;

/** Font faces the report needs beyond the installed ones. */
export function reportFontCss(): string {
  return aptosFontCss();
}

function aptosFontCss(): string {
  if (cached !== undefined) return cached;
  const dir = join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'FontCache', '4', 'CloudFonts', 'Aptos');
  const faces = new Map<string, string>();
  try {
    if (process.env.LOCALAPPDATA && existsSync(dir)) {
      for (const name of readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.ttf'))) {
        const file = readFileSync(join(dir, name));
        const face = faceOf(file);
        if (!face || faces.has(face)) continue;
        const [weight, style] = face.split(' ');
        faces.set(
          face,
          `@font-face{font-family:Aptos;font-weight:${weight};font-style:${style};src:url(data:font/ttf;base64,${file.toString('base64')}) format("truetype")}`,
        );
      }
    }
  } catch {
    faces.clear(); // an unreadable cache only costs the font, never the report
  }
  // Regular, bold and italic are all the template uses.
  cached = ['400 normal', '700 normal', '400 italic'].map((f) => faces.get(f) ?? '').join('');
  return cached;
}

/** "400 normal", "700 italic"… read from the font's OS/2 table. */
function faceOf(ttf: Buffer): string | null {
  const tables = ttf.readUInt16BE(4);
  for (let i = 0; i < tables; i++) {
    const rec = 12 + i * 16;
    if (ttf.toString('latin1', rec, rec + 4) !== 'OS/2') continue;
    const os2 = ttf.readUInt32BE(rec + 8);
    const italic = (ttf.readUInt16BE(os2 + 62) & 1) === 1;
    return `${ttf.readUInt16BE(os2 + 4)} ${italic ? 'italic' : 'normal'}`;
  }
  return null;
}
