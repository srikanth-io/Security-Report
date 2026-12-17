/**
 * Phase 0 spike runner.
 *
 *   pnpm --filter @vapt/api report:spike
 *
 * Renders the DMVIC Motor R2 sample view model end-to-end — HTML then two-pass PDF —
 * and writes both into apps/api/out/. Compare the PDF with VAPT-report-template.html
 * to confirm the design port.
 *
 * The spike runs the renderer standalone so Phase 0 proves the pipeline without
 * requiring the HTTP stack to be up.
 */
import 'reflect-metadata';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { renderReportHtml } from '@vapt/report';
import { ReportRenderer } from '../modules/report/report.renderer';
import { sampleDmvicMotorR2 } from '../modules/report/sample-data';

async function main() {
  const outDir = resolve(__dirname, '..', '..', 'out');
  await mkdir(outDir, { recursive: true });

  const htmlPath = resolve(outDir, 'sample.html');
  const pdfPath = resolve(outDir, 'sample.pdf');

  console.log('[spike] rendering HTML (first pass preview)…');
  const html1 = renderReportHtml(sampleDmvicMotorR2);
  await writeFile(htmlPath, html1, 'utf8');
  console.log(`[spike] wrote ${htmlPath}`);

  console.log('[spike] launching Chromium (Playwright) for the PDF…');
  const renderer = new ReportRenderer();
  try {
    const pdf = await renderer.renderTwoPass(sampleDmvicMotorR2);
    await writeFile(pdfPath, pdf);
    console.log(`[spike] wrote ${pdfPath} (${pdf.length} bytes)`);
  } finally {
    await renderer.onModuleDestroy();
  }
  console.log('[spike] done.');
}

main().catch((err) => {
  console.error('[spike] failed:', err);
  process.exit(1);
});
