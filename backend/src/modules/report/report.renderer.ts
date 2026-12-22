import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { chromium, type Browser } from 'playwright';
import type { ReportViewModel } from '@vapt/shared';
import { renderReportHtml, type ReportTemplateId } from '@vapt/report';

/**
 * Two-pass Chromium renderer, per CLAUDE.md §11:
 *
 * Pass 1 — print once with the TOC rows blank, measure where every
 * [data-heading-id] landed on the printed pages.
 * Pass 2 — rebuild the HTML with those page numbers filled in and the known
 * total page count, then print the final PDF.
 *
 * Keeps JavaScript off and the network blocked, per the spec.
 */
@Injectable()
export class ReportRenderer implements OnModuleDestroy {
  private browserP: Promise<Browser> | null = null;

  private browser(): Promise<Browser> {
    if (!this.browserP) {
      // Use the user's installed Chrome via Playwright's "chrome" channel so the
      // spike runs without downloading Playwright's bundled Chromium.
      // The pipeline switches to `chromium` once the bundled browser is in place.
      this.browserP = chromium.launch({ headless: true, channel: 'chrome' });
    }
    return this.browserP;
  }

  async onModuleDestroy() {
    if (this.browserP) {
      const b = await this.browserP;
      await b.close().catch(() => undefined);
      this.browserP = null;
    }
  }

  async renderTwoPass(vm: ReportViewModel, template?: ReportTemplateId): Promise<Buffer> {
    const browser = await this.browser();
    const context = await browser.newContext({
      javaScriptEnabled: false,
      // network off — any outside URL is blocked
    });
    await context.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith('file://') || url.startsWith('data:')) {
        return route.continue();
      }
      return route.abort();
    });
    const page = await context.newPage();
    try {
      // ---- Pass 1
      const html1 = renderReportHtml(vm, { template });
      await page.setContent(html1, { waitUntil: 'load' });

      // Measure PDF page height from the first .page element's bounding box.
      const pageHeightPx = await page.evaluate(() => {
        const el = document.querySelector<HTMLElement>('section.page');
        return el?.getBoundingClientRect().height ?? 1123;
      });

      // Walk every [data-heading-id] and figure out which printed page it lands on.
      const headings = await page.$$eval('[data-heading-id]', (nodes) =>
        nodes.map((n) => ({
          id: (n as HTMLElement).getAttribute('data-heading-id')!,
          top: (n as HTMLElement).getBoundingClientRect().top + window.scrollY,
        })),
      );
      const tocPages: Record<string, number> = {};
      for (const h of headings) {
        tocPages[h.id] = Math.floor(h.top / pageHeightPx) + 1;
      }

      // Total pages = number of .page sections (each is break-after:page).
      const pageCount = await page.$$eval('section.page', (ns) => ns.length);

      // ---- Pass 2
      const html2 = renderReportHtml(vm, { tocPages, pageCount, template });
      await page.setContent(html2, { waitUntil: 'load' });

      const pdf = await page.pdf({
        format: 'A4',
        printBackground: true,
        preferCSSPageSize: true,
        margin: { top: 0, bottom: 0, left: 0, right: 0 },
      });
      return pdf;
    } finally {
      await page.close();
      await context.close();
    }
  }
}
