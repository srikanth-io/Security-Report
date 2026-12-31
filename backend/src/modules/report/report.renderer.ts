import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { chromium, type Browser } from 'playwright';
import type { ReportViewModel } from '@security-report/shared';
import { flowPrint, renderReportHtml, type ReportTemplateId } from '@security-report/report';
import { reportFontCss } from './report-fonts';
import { pdfAnchorPages } from './pdf-anchors';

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
      const launch = chromium.launch({ headless: true, channel: 'chrome' });
      this.browserP = launch;
      // A failed launch or a browser that has died must not be handed out
      // again: forget it, so the next report starts a new one.
      const forget = () => {
        if (this.browserP === launch) this.browserP = null;
      };
      launch.then((b) => b.on('disconnected', forget), forget);
    }
    return this.browserP;
  }

  async onModuleDestroy() {
    if (this.browserP) {
      await this.browserP.then((b) => b.close()).catch(() => undefined);
      this.browserP = null;
    }
  }

  async renderTwoPass(vm: ReportViewModel, template: ReportTemplateId): Promise<Buffer> {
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
      const fontCss = reportFontCss();
      const flow = flowPrint();
      // Pages flow, so page numbers only exist in the printed PDF: print,
      // read where each heading landed, fill the contents page, print again.
      const print = async (tocPages?: Record<string, number>) => {
        await page.setContent(renderReportHtml(vm, { template, tocPages, fontCss }), { waitUntil: 'load' });
        return page.pdf({ ...flow, printBackground: true });
      };
      return await print(pdfAnchorPages(await print()));
    } finally {
      await page.close();
      await context.close();
    }
  }
}
