/**
 * The full print CSS from VAPT-report-template.html.
 * Tokens (`--accent`, severity vars, `sev-*` + `st-*` classes) are preserved by name
 * so the template HTML and the renderer stay visually identical.
 */
export const REPORT_CSS = String.raw`
:root{
  --accent:#2F5BFF;
  --ink:#0E1116; --ink-2:#3D4551; --muted:#5B6472;
  --line:#E1E5EE; --panel:#EEF1FA; --soft:#F6F7FB; --grey:#F1F2F4; --paper:#FFFFFF;
  --crit:#C81E4A; --high:#F08A3C; --med:#F4CC4A; --low:#7FB2EC; --info:#B8BFCA;
  --ok:#1E7F4F; --reopen:#7A3FD1;
  --font-body:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;
  --font-display:"Space Grotesk",Inter,system-ui,sans-serif;
  --font-mono:"JetBrains Mono",ui-monospace,Menlo,Consolas,monospace;
}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;background:#D9DCE3;color:var(--ink);font-family:var(--font-body);font-size:14px;line-height:1.55}
h1,h2,h3,p,ul{margin:0}
.page{width:794px;height:1123px;margin:24px auto;padding:28px 28px 24px;background:var(--paper);display:flex;flex-direction:column;gap:18px;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,.18)}
@page{size:A4;margin:0}
@media print{
  body{background:none}
  .page{margin:0;box-shadow:none;break-after:page;page-break-after:always}
  .page:last-child{break-after:auto;page-break-after:auto}
}

/* type */
.mono{font-family:var(--font-mono)}
.display{font-family:var(--font-display)}
.label{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.label.spaced{letter-spacing:.08em}
.small{font-size:12px;color:var(--muted)}
.note{font-size:13px}
.inset{padding:0 6px}
h2.title{font-family:var(--font-display);font-size:32px;font-weight:700;letter-spacing:-.02em;line-height:1.15;margin-top:2px}
h3{font-family:var(--font-display);font-size:18px;font-weight:600}
.accent{color:var(--accent)}

/* blocks */
.panel{background:var(--panel);border-radius:16px;padding:18px 24px}
.card{border:1px solid var(--line);border-radius:16px;padding:16px 20px}
.soft{background:var(--soft);border-radius:16px;padding:16px 18px}
.row{display:flex;gap:10px;align-items:center}
.between{justify-content:space-between}
.stack{display:flex;flex-direction:column;gap:8px}
.grid-2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.grid-3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
.grid-5{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}

/* pills */
.pill{display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:500;line-height:1.5;white-space:nowrap}
.pill.dark{background:var(--ink);color:#fff;letter-spacing:.06em}
.pill.code{background:var(--accent);color:#fff;font-family:var(--font-mono);font-size:13px}
.sev-critical{background:var(--crit);color:#fff}
.sev-high{background:#FCE3CF;color:#8A3A00}
.sev-medium{background:#FCF0C2;color:#6B5200}
.sev-low{background:#DCEBFB;color:#0F4C8A}
.sev-info{background:#EEF0F4;color:#3D4551}
.st-confirmed{background:#FDE3E9;color:#9B1238}
.st-failed{background:#FCE3CF;color:#8A3A00}
.st-closed{background:#DAF1E4;color:#11603A}
.st-reopened{background:#ECE0FB;color:#5A27A6}
.st-none{background:#EEF0F4;color:#3D4551}

/* page header panel and footer */
.head{display:flex;justify-content:space-between;align-items:center;gap:20px}
.head .big{font-family:var(--font-display);font-size:32px;font-weight:700;line-height:1.1;text-align:right}
.head .big + div{font-size:12px;color:var(--ink-2);text-align:right}
.foot{margin-top:auto;display:flex;justify-content:space-between;align-items:center;padding:0 6px;font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.foot .pg{background:var(--panel);color:var(--ink);padding:4px 12px;border-radius:999px}

/* tables */
table.t{width:100%;border-collapse:separate;border-spacing:0;font-size:13px;line-height:1.45}
.t th,.t td{text-align:left;padding:10px 10px 10px 0;border-bottom:1px solid var(--line);vertical-align:middle;font-weight:400}
.t thead th{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.t tbody th{font-family:var(--font-mono);font-weight:500}
.t tbody tr:last-child th,.t tbody tr:last-child td{border-bottom:none}
.t.kv tbody th{font-family:var(--font-body);font-weight:400;color:var(--muted);width:32%}

/* cover */
.cover-panel{flex:1;position:relative;overflow:hidden;background:var(--panel);border-radius:24px;padding:32px 36px;display:flex;flex-direction:column;justify-content:space-between}
.cover-panel > *{position:relative}
.ring{position:absolute;border-radius:50%;border:2px solid var(--accent)}
.ring.r1{right:-150px;top:110px;width:460px;height:460px;opacity:.35}
.ring.r2{right:-70px;top:190px;width:300px;height:300px;opacity:.6}
.ring.r3{right:20px;top:280px;width:120px;height:120px;border:none;background:var(--accent)}
.logo-slot{width:150px;height:44px;background:#fff;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--muted)}
.cover-title{font-family:var(--font-display);font-size:74px;line-height:.98;font-weight:700;letter-spacing:-.03em;max-width:500px}
.round-badge{font-family:var(--font-display);background:var(--accent);color:#fff;font-size:30px;font-weight:700;padding:8px 18px;border-radius:14px}
.count{border-radius:16px;padding:14px 16px}
.count b{display:block;font-family:var(--font-display);font-size:34px;font-weight:700;line-height:1.1}
.count span{font-size:12px}
.meta{border:1px solid var(--line);border-radius:14px;padding:12px 16px}
.meta div:last-child{font-weight:500}

/* bars */
.bar{display:flex;gap:3px;height:16px}
.bar > div:first-child{border-radius:8px 0 0 8px}
.bar > div:last-child{border-radius:0 8px 8px 0}
.legend{display:flex;gap:18px;font-size:12px;color:var(--ink-2)}
.legend b{color:var(--ink)}
.cvss{display:flex;align-items:center;gap:8px}
.cvss .n{font-family:var(--font-mono);width:26px}
.cvss .track{display:block;width:52px;height:6px;border-radius:3px;background:var(--line)}
.cvss .fill{display:block;height:6px;border-radius:3px}

/* finding */
.finding-head{background:#FDE3E9;border-radius:16px;padding:22px 24px;display:flex;justify-content:space-between;align-items:center;gap:24px}
.finding-head h2{font-family:var(--font-display);font-size:28px;font-weight:700;letter-spacing:-.02em;line-height:1.14;text-wrap:balance}
.vector{font-family:var(--font-mono);font-size:12px;background:#fff;border-radius:8px;padding:4px 10px}
.score{flex:none;width:150px;background:#fff;border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.score .num{font-family:var(--font-display);font-size:40px;font-weight:700;line-height:1}
.score .track{height:6px;border-radius:3px;background:var(--grey)}
.score .fill{height:6px;border-radius:3px;background:var(--crit)}
.timeline{display:flex}
.timeline .node{flex:1;display:flex;flex-direction:column;gap:6px}
.timeline .rail{display:flex;align-items:center}
.timeline .dot{flex:none;width:14px;height:14px;border-radius:50%}
.timeline .line{flex:1;height:2px;background:var(--line)}
.timeline .node:last-child .line{background:transparent}
.timeline .why{font-size:12px;color:var(--ink-2);padding-right:12px}
.two-col{display:flex;gap:18px;align-items:flex-start}
.two-col .main{flex:1;min-width:0;display:flex;flex-direction:column;gap:16px;padding-left:6px}
.two-col .rail-card{flex:none;width:200px;display:flex;flex-direction:column;gap:12px}
.rail-card .v{font-size:13px}
ul.points{padding-left:18px;display:flex;flex-direction:column;gap:6px}
.round-note{background:var(--panel);border-radius:16px;padding:12px 18px;font-size:13px}

/* steps, evidence, remediation */
.step{background:var(--grey);border-radius:14px;padding:12px 14px;display:flex;gap:12px}
.step .n{flex:none;width:28px;height:28px;border-radius:50%;background:var(--accent);color:#fff;display:flex;align-items:center;justify-content:center;font-family:var(--font-display);font-size:15px;font-weight:700}
.step .body{flex:1;min-width:0;display:flex;flex-direction:column;gap:8px}
.step .text{padding-top:3px}
.step .cmd{font-family:var(--font-mono);font-size:12px;line-height:1.6;color:var(--ink-2)}
.result{border:1px solid var(--line);border-radius:14px;padding:10px 14px;font-size:13px}
.result.actual{border:none;background:#DAF1E4}
.result.actual .label{color:#11603A}
.figure{display:flex;flex-direction:column;gap:6px}
.figure .shot{width:100%;height:120px;background:var(--soft);border:1px solid var(--line);border-radius:14px;display:flex;align-items:center;justify-content:center;font-size:12px;color:var(--muted);overflow:hidden}
.figure .shot img{width:100%;height:100%;object-fit:contain}
.figure .cap{font-size:12px;color:var(--ink-2);padding:0 6px}
.figure .cap .pill{margin-right:6px}
.rem{display:flex;gap:12px;align-items:flex-start}
.rem .when{flex:none;width:108px}

/* retest */
.round .name{font-family:var(--font-display);font-size:20px;font-weight:700}
.round-note.reopen{background:#ECE0FB}
.round-note.reopen .label{color:#5A27A6}

/* TOC — added for the spike (two-pass render fills in the page numbers) */
.toc{display:flex;flex-direction:column;gap:4px;font-size:13px}
.toc .row{justify-content:space-between;gap:12px}
.toc .lvl-1{font-weight:600}
.toc .lvl-2{padding-left:18px;color:var(--ink-2)}
.toc .lvl-3{padding-left:36px;color:var(--muted);font-size:12px}
.toc .dots{flex:1;border-bottom:1px dotted var(--line);margin:0 8px;transform:translateY(-4px)}
.toc .pg-num{font-family:var(--font-mono);font-size:12px;color:var(--ink-2);min-width:28px;text-align:right}
`;
