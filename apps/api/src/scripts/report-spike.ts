/**
 * Phase 0/1 spike runner.
 *
 *   pnpm --filter @vapt/api report:spike
 *
 * Phase 1: now loads the ReportViewModel from SQLite through ViewModelLoader
 * instead of the hardcoded TypeScript fixture, so this proves the end-to-end
 * pipeline DB → view model → HTML → two-pass PDF.
 *
 * Run `pnpm db:migrate` and `pnpm db:seed` first if the DB does not exist yet.
 */
import 'reflect-metadata';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { renderReportHtml } from '@vapt/report';
import { PrismaClient } from '@prisma/client';
import { ReportRenderer } from '../modules/report/report.renderer';
import { ViewModelLoader } from '../modules/report/view-model.loader';

async function main() {
  const outDir = resolve(__dirname, '..', '..', 'out');
  await mkdir(outDir, { recursive: true });

  const prisma = new PrismaClient();
  const renderer = new ReportRenderer();
  try {
    const dmvic = await prisma.client.findUnique({
      where: { shortCode: 'DMVIC' },
      include: { engagements: { include: { rounds: true } } },
    });
    const round = dmvic?.engagements[0]?.rounds.find((r) => r.status === 'draft');
    if (!round) {
      throw new Error('DMVIC draft round not found. Run `pnpm db:seed` first.');
    }

    console.log(`[spike] loading view model for round ${round.label} (${round.id})…`);
    const loader = new ViewModelLoader(prisma as any);
    const vm = await loader.load(round.id);
    if (!vm) throw new Error('view model empty');

    const htmlPath = resolve(outDir, 'sample.html');
    const pdfPath = resolve(outDir, 'sample.pdf');

    console.log('[spike] rendering HTML (first-pass preview)…');
    await writeFile(htmlPath, renderReportHtml(vm), 'utf8');
    console.log(`[spike] wrote ${htmlPath}`);

    console.log('[spike] launching Chromium for the PDF…');
    const pdf = await renderer.renderTwoPass(vm);
    await writeFile(pdfPath, pdf);
    console.log(`[spike] wrote ${pdfPath} (${pdf.length} bytes)`);

    console.log('[spike] done.');
  } finally {
    await renderer.onModuleDestroy();
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[spike] failed:', err);
  process.exit(1);
});
