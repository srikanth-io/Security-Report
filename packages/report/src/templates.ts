/**
 * PDF report templates (user decision 2026-12-22). Every template prints the
 * same sections, data and conditional-rendering rules; a template changes the
 * layout and look: cover composition, section headers, finding header, side
 * rail position, tables, counts, corners and fonts. Each is a CSS layer
 * appended after REPORT_CSS, so `classic` (no layer) is exactly the
 * VAPT-report-template.html design. Pages keep the fixed A4 box, so a layer
 * never makes a block taller than classic (pagination is decided before CSS).
 * Severity and status colours stay the print palette in every template.
 *
 * Some components set inline styles (finding header severity tint, label
 * colours, gaps), so layers use !important where they must override them.
 *
 * The chosen template is a setting (Settings → Report templates); the API
 * returns template ids only, the app holds their names.
 */
export const REPORT_TEMPLATE_IDS = ['classic', 'executive', 'sidebar', 'swiss'] as const;
export type ReportTemplateId = (typeof REPORT_TEMPLATE_IDS)[number];
export const DEFAULT_REPORT_TEMPLATE: ReportTemplateId = 'classic';

export function isReportTemplate(v: unknown): v is ReportTemplateId {
  return typeof v === 'string' && (REPORT_TEMPLATE_IDS as readonly string[]).includes(v);
}

const TEMPLATE_CSS: Record<ReportTemplateId, string> = {
  // The reference design, unchanged.
  classic: '',

  // Executive: a full-bleed dark cover, ruled section headers instead of
  // panels, a dark finding band, ink table headers, square-ish corners.
  executive: String.raw`
:root{--accent:#C9A227;--ink:#111418;--ink-2:#3B414A;--muted:#5E6570;--line:#E2E4E8;--panel:#F4F5F7;--soft:#F6F7F8;--grey:#F1F2F4}
.page{gap:16px}
/* cover */
.page[data-page="cover"]{padding:0 0 24px;gap:16px}
.page[data-page="cover"] > :not(.cover-panel){margin:0 28px}
.cover-panel{background:#111418;color:#F5F3EE;border-radius:0;padding:40px 44px 36px}
.cover-panel .label{color:#C9A227 !important}
.cover-panel [style*="color:var(--ink-2)"]{color:#C8CBD0 !important}
.cover-panel .logo-slot{background:transparent;border:1px solid #3A3F47;color:#8A9099}
.cover-panel .pill.dark{background:#C9A227;color:#111418}
.ring{display:none}
.cover-panel::after{content:"";position:absolute;left:44px;right:44px;bottom:104px;height:1px;background:#3A3F47}
.cover-title{font-weight:600;letter-spacing:-.02em}
.round-badge{background:transparent;border:2px solid #C9A227;color:#C9A227;border-radius:4px}
.grid-5:has(.count){gap:0;border:1px solid var(--line);border-radius:6px;overflow:hidden}
.count{border-radius:0;border-right:1px solid rgba(255,255,255,.6)}
.meta{border:none;border-bottom:1px solid var(--line);border-radius:0;padding:8px 2px}
/* section headers: a rule, no panel */
.panel.head{background:none;border-radius:0;padding:4px 0 14px;border-bottom:3px solid var(--ink)}
.head .label .accent{color:#9A7A12 !important}
.panel{border-radius:6px}
.card,.soft,.round-note,.step,.result,.figure .shot{border-radius:6px}
/* finding: dark band, white score card */
.finding-head{background:#111418 !important;color:#F5F3EE;border-radius:6px}
.finding-head .vector{background:#2A2F36;color:#E6E7EA}
.finding-head .pill.code{background:#C9A227;color:#111418}
.score{border-radius:4px;color:var(--ink)}
/* tables */
.t thead th{background:var(--ink);color:#fff;padding-left:10px}
.t thead th:first-child{border-radius:4px 0 0 4px}
.t thead th:last-child{border-radius:0 4px 4px 0}
.t tbody th,.t tbody td{padding-left:10px}
.t tbody tr:nth-child(even) th,.t tbody tr:nth-child(even) td{background:#F7F8F9}
.pill.code{background:var(--ink)}
.step .n{background:var(--ink);border-radius:4px}
.foot{border-top:1px solid var(--line);padding-top:10px}
.foot .pg{background:var(--ink);color:#fff;border-radius:4px}
`,

  // Sidebar: a coloured spine down every page, the cover title set in a
  // left column, the finding header as a white card with a severity stripe,
  // and the metadata rail on the left of the finding text.
  sidebar: String.raw`
:root{--accent:#5B3FD6;--ink:#141221;--ink-2:#403C55;--muted:#635E78;--line:#E4E1EE;--panel:#F3F1FA;--soft:#F7F6FC;--grey:#F2F0F8}
.page{border-left:18px solid #5B3FD6;padding-left:26px}
.page[data-page="cover"]{border-left-width:120px}
/* cover: title block without the panel, rings become a vertical spine mark */
.cover-panel{background:none;border-radius:0;padding:12px 0 8px}
.ring{display:none}
.cover-panel::before{content:"";position:absolute;left:-98px;top:12px;width:76px;height:76px;border-radius:50%;border:3px solid #FFFFFF;opacity:.9}
.cover-title{font-size:64px;font-weight:700;letter-spacing:-.025em;border-left:6px solid #5B3FD6;padding-left:22px}
.round-badge{background:#5B3FD6;border-radius:999px;padding:6px 20px}
.logo-slot{border:1px solid var(--line)}
.count{border-radius:10px}
.meta{border-radius:10px}
/* section headers: number chip, light panel */
.panel.head{background:#F3F1FA;border-radius:12px}
.head .label .accent{background:#5B3FD6;color:#fff !important;padding:1px 7px;border-radius:999px}
/* finding: white card with a severity stripe on the left */
.finding-head{border:1px solid var(--line);border-left:14px solid transparent;box-shadow:inset 0 0 0 2000px #FFFFFF;background-clip:border-box;border-radius:14px}
.finding-head .vector{background:var(--soft)}
.score{background:var(--soft) !important}
.two-col{flex-direction:row-reverse}
.two-col .main{padding-left:0}
.two-col .rail-card{background:#F3F1FA;border-left:3px solid #5B3FD6;border-radius:0 12px 12px 0}
.pill.code{background:#5B3FD6}
.step{border-left:3px solid #5B3FD6;border-radius:0 12px 12px 0}
.step .n{background:#5B3FD6}
.t thead th{color:#5B3FD6}
.foot{padding-left:0}
`,

  // Swiss: grotesk type, hard black rules and square corners; counts are
  // numbers over a colour rule instead of filled tiles; red accent.
  swiss: String.raw`
:root{--accent:#E4002B;--ink:#000000;--ink-2:#262626;--muted:#555555;--line:#D4D4D4;--panel:#FFFFFF;--soft:#FFFFFF;--grey:#F2F2F2;--font-display:"Helvetica Neue",Helvetica,Arial,sans-serif;--font-body:"Helvetica Neue",Helvetica,Arial,sans-serif}
*{border-radius:0 !important}
/* cover: white with a black frame line, title at the bottom, red square */
.cover-panel{background:#FFFFFF;border-top:10px solid #000;border-bottom:1px solid #000;padding:24px 0 22px}
.ring{display:none}
.cover-panel::after{content:"";position:absolute;right:0;top:24px;width:150px;height:150px;background:#E4002B}
.cover-panel .row.between{padding-right:170px}
.logo-slot{border:1px solid #000}
.pill.dark{background:#000}
.cover-title{font-size:80px;font-weight:700;letter-spacing:-.045em;line-height:.92}
.round-badge{background:#000;color:#fff;font-size:26px}
/* counts: number over a colour rule, no fill */
.count{background:none !important;color:#000 !important;border-top:6px solid;padding:10px 0 0}
.count.sev-critical{border-color:var(--crit)}
.count.sev-high{border-color:var(--high)}
.count.sev-medium{border-color:var(--med)}
.count.sev-low{border-color:var(--low)}
.count.sev-info{border-color:var(--info)}
.count b{font-size:38px;letter-spacing:-.03em}
.meta{border:none;border-top:1px solid #000;padding:8px 0}
/* section headers: a heavy top rule, number in red */
.panel.head{background:none;border-top:4px solid #000;padding:12px 0 0}
.head .label .accent{color:#E4002B !important;font-weight:700 !important}
h2.title{letter-spacing:-.035em}
.card{border:none;border-top:1px solid #000;padding:12px 0}
.soft,.panel{border-top:1px solid #000;padding:12px 0}
.round-note{background:none;border-left:4px solid #E4002B;padding:8px 14px}
/* finding: plain header between rules, severity as a block at the left */
.finding-head{background:none !important;border-top:4px solid #000;border-bottom:1px solid #000;padding:18px 0}
.score{border:1px solid #000}
.vector{border:1px solid #000;background:none}
.pill.code{background:#000}
.step{background:none;border-top:1px solid var(--line);padding:12px 0}
.step .n{background:#E4002B}
.t thead th{color:#000;border-bottom:2px solid #000}
.foot .pg{background:#000;color:#fff}
.result{border-color:#000}
`,
};

export function templateCss(id: ReportTemplateId | undefined): string {
  return TEMPLATE_CSS[id && isReportTemplate(id) ? id : DEFAULT_REPORT_TEMPLATE];
}
