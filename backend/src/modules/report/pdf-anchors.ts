
/**
 * Page number of every link target in a PDF printed by Chromium.
 *
 * Chromium turns each element that an <a href="#id"> points at into a named
 * destination, written as plain text: `/Dests` maps the id to a page object
 * and the page tree gives the order. Used to fill the contents page of
 * templates whose pages flow, where the HTML cannot say where a heading lands.
 */
export function pdfAnchorPages(pdf: Buffer): Record<string, number> {
  const s = pdf.toString('latin1');
  const catalog = /<<\/Type \/Catalog\b[\s\S]*?endobj/.exec(s)?.[0] ?? '';
  const dests = /\/Dests (\d+) 0 R/.exec(catalog)?.[1];
  const root = /\/Pages (\d+) 0 R/.exec(catalog)?.[1];
  if (!dests || !root) return {};

  const object = (id: string): string => {
    const at = new RegExp(`(?:^|[\\r\\n])${id} 0 obj\\s`).exec(s);
    return at ? s.slice(at.index, s.indexOf('endobj', at.index)) : '';
  };

  const order = new Map<string, number>();
  const walk = (id: string) => {
    const kids = /\/Kids \[([^\]]*)\]/.exec(object(id))?.[1];
    if (kids === undefined) order.set(id, order.size + 1);
    else for (const m of kids.matchAll(/(\d+) 0 R/g)) walk(m[1]);
  };
  walk(root);

  const out: Record<string, number> = {};
  for (const m of object(dests).matchAll(/\/([^\s[\]<>/]+) \[(\d+) 0 R/g)) {
    const page = order.get(m[2]);
    const name = m[1].replace(/#([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)));
    if (page) out[name] = page;
  }
  return out;
}
