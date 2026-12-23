/**
 * Print CSS of the SwiftAnt template: a clone of the SwiftAnt VAPT report
 * (US Letter, Aptos, navy headings, light-blue accents, pale severity tints).
 * In print the pages flow and the header and footer come from the PDF
 * renderer; on screen each chapter is one sheet that draws its own.
 */
export const SWIFTANT_CSS = String.raw`
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Aptos,"Segoe UI",Calibri,sans-serif;font-size:11pt;line-height:1.45;color:#000;margin:0}
h1{font-size:36pt;line-height:1.16;color:#0a2540;margin:0 0 34pt;font-weight:700;letter-spacing:-.3pt}
h1 span{display:block}h1 .accent{color:#8eb8e2}
h2{font-family:Calibri,Carlito,"Segoe UI",sans-serif;font-size:17pt;line-height:1.3;color:#8eb8e2;margin:0 0 7pt;font-weight:700;break-after:avoid}
h2.next{margin-top:16pt}
h3{font-size:12pt;color:#0a2540;margin:16pt 0 6pt;font-weight:700;break-after:avoid}
h3::before{content:"\25B8\00A0\00A0";color:#94a3b8;font-size:9pt}
h3.sec{font-family:Calibri,Carlito,"Segoe UI",sans-serif;font-size:14.5pt;margin:18pt 0 6pt}h3.sec::before{content:none}
h4{font-size:12pt;color:#0a2540;margin:12pt 0 4pt;break-after:avoid}
p{margin:0 0 8pt;text-align:justify;overflow-wrap:anywhere}li{overflow-wrap:anywhere;margin:3.5pt 0}
ul,ol{margin:2pt 0 8pt;padding-left:17pt}
.small{font-size:10pt;color:#475569}
code{font-family:Consolas,"Liberation Mono",monospace;font-size:10pt;background:#edf2f9;padding:0 3pt;border-radius:3pt;overflow-wrap:anywhere}
/* cover */
.cover{padding-top:158pt}.logo{width:340pt;display:block;margin:0 0 56pt 2pt}
.rule{height:4pt;border-radius:2pt;background:#8eb8e1;margin:0 0 32pt 2pt;width:488pt}
.c1{font-size:16pt;font-weight:700;color:#0a2540;margin-bottom:8pt;line-height:1.2}
.c2{font-size:11pt;color:#475569;margin-bottom:8pt}.c3{font-size:9.5pt;color:#64748b}
/* tables */
.tw{border:.8pt solid #d7e3f1;border-radius:8pt;overflow:hidden;margin:4pt -4pt 12pt;background:#fff;break-inside:avoid}
.tw.long{break-inside:auto;overflow:clip}
table{border-collapse:collapse;width:100%;font-size:10pt}tr{break-inside:avoid}
th{background:#dbe8f6;color:#0a2540;text-align:left;padding:5pt 8pt;font-weight:700;border-bottom:.8pt solid #c9dbf0}
td{border-bottom:.6pt solid #e6edf6;padding:5pt 8pt;vertical-align:top;overflow-wrap:anywhere}
tbody tr:last-child td{border-bottom:0}
td a{color:#3b6fb6;font-weight:700}
.nw{white-space:nowrap}
.kv td{padding:6pt 8pt}.kv.meta td{padding:5pt 8pt}
.kv td:first-child{width:128pt;background:#f3f6fb;color:#6a7a90}
td.sev{font-weight:700;text-align:center;overflow-wrap:normal}
/* severity and verdict colours */
.k-critical{--c:#bf5656;--t:#fbe6e6}.k-high{--c:#d0803f;--t:#fdeedd}.k-medium{--c:#b8923a;--t:#fbf3d6}
.k-low{--c:#4f7fc4;--t:#e1ecfa}.k-info,.k-pass{--c:#3f8f6b;--t:#dff3e9}.k-na{--c:#7c8798;--t:#eef1f5}
td.sev{background:var(--t);color:var(--c)}
.pill{display:inline-block;color:#fff;background:var(--c);font-weight:700;font-size:10pt;padding:1.5pt 6pt;line-height:1.2;border-radius:3.5pt}
.mark{display:inline-block;background:var(--c);color:#fff;font-size:8pt;width:11pt;height:11pt;line-height:11pt;text-align:center;border-radius:2pt;margin-right:5pt}
/* cards */
.risk{background:#fbe9e9;border:.8pt solid #f1cfcf;border-radius:9pt;padding:10pt 14pt;margin:8pt -4pt 12pt;color:#0a2540;break-inside:avoid}
.risk b:first-child{display:block;color:#b25a5a;font-size:10pt;margin-bottom:2pt}
.card{background:#f3f7fc;border:.8pt solid #d9e5f2;border-radius:9pt;padding:9pt 14pt;margin:8pt -4pt;color:#51627a;break-inside:avoid}
.card b{color:#0a2540}.card b.head{display:block}
.dist{display:flex;gap:10pt;margin:4pt 0 8pt;break-inside:avoid}
.dist div{flex:1;text-align:center;font-weight:700;font-size:9pt;color:var(--c);border:.8pt solid #d7e3f1;border-radius:9pt;background:#f8fbfe;padding:5pt 0;line-height:1.15}
.dist b{display:block;font-size:18pt}
/* finding */
.fhead{border:.9pt solid var(--c);border-radius:9pt;overflow:hidden;margin-bottom:12pt;break-inside:avoid}
.fbanner{background:var(--c);color:#fff;padding:7pt 10pt;font-size:11pt;font-weight:700}.fbanner b{font-size:12.5pt}
.fsub{background:var(--t);padding:5pt 10pt;font-size:10pt;color:#475569}.fsub .vec{color:#64748b}
ol.steps{padding-left:18pt}ol.steps>li{margin:6pt 0 10pt}ol.steps p{margin:0 0 4pt}
.code{background:#2a3a55;border:.8pt solid #3a4c6b;border-radius:10pt;margin:6pt 0 8pt;color:#e6edf7;overflow:hidden}
.dots{padding:7pt 12pt 3pt;font:7.5pt Consolas,"Liberation Mono",monospace;color:#94a3b8;border-bottom:.6pt solid #43587a;break-after:avoid}
.dots i{display:inline-block;width:6.5pt;height:6.5pt;border-radius:50%;margin-right:4pt;vertical-align:middle}.dots span{margin-left:6pt}
.dots i:nth-child(1){background:#ff5f56}.dots i:nth-child(2){background:#ffbd2e}.dots i:nth-child(3){background:#27c93f}
pre{margin:0;padding:7pt 12pt 9pt;font:10pt/1.5 Consolas,"Liberation Mono",monospace;white-space:pre-wrap;overflow-wrap:anywhere}
figure{margin:8pt auto 14pt;text-align:center;break-inside:avoid}
figure img{max-width:100%;max-height:560pt;display:block;margin:0 auto;border:.9pt solid #cddcee;border-radius:9pt}
figcaption{font-style:italic;color:#475569;font-size:10pt;margin-top:4pt}
.rem{list-style:none;padding:0;margin:0}.rem li{margin:7pt 0;break-inside:avoid}
.tag{display:inline-block;font-size:10pt;font-weight:700;padding:1.5pt 7pt;margin-right:7pt;border-radius:3pt}
.tag.immediate{background:#fbe6e6;color:#b25a5a}.tag.short-term{background:#fdeedd;color:#c1743a}
.tag.long-term{background:#e1ecfa;color:#4a76b5}.tag.closure{background:#dff3e9;color:#3f8f6b}
/* roadmap */
.bucket{margin:10pt -4pt 14pt;border:.9pt solid var(--c);border-radius:9pt;overflow:hidden}
.bucket .bh{background:var(--c);color:#fff;padding:6pt 10pt;font-size:10pt;break-after:avoid}.bucket .bh b{font-size:12pt}
.bucket td{padding:6pt 8pt;vertical-align:middle}
.bucket td:first-child{width:90pt;font-weight:700;background:var(--t);color:var(--c)}
.b0{--c:#c96f6f;--t:#fbe6e6}.b1{--c:#d58a4f;--t:#fdeedd}.b2{--c:#bf9a45;--t:#fbf3d6}.b3{--c:#4f7fc4;--t:#e1ecfa}
/* contents */
a.tr{display:flex;align-items:baseline;font-size:10.5pt;line-height:1.2;margin:1.7pt 0;color:inherit;text-decoration:none;break-inside:avoid}
a.tr.l1{font-weight:700;color:#0a2540;margin-top:4pt}a.tr.l2{padding-left:16pt}
.tr .td{flex:1 0 12pt;border-bottom:.7pt dotted #94a3b8;margin:0 3pt;height:7pt}.tr .tp{min-width:18pt;text-align:right}
@media print{
  section.page{break-before:page}section.page:first-child{break-before:auto}
  .run{display:none}
}
@media screen{
  /* The preview frame is A4 wide; the zoom fits a Letter sheet into it. */
  body{background:#D9DCE3}
  section.page{zoom:.973;position:relative;width:816px;min-height:1056px;margin:24px auto;padding:54pt 52.5pt 60pt 56pt;background:#fff;box-shadow:0 2px 16px rgba(0,0,0,.18)}
  .run{position:absolute;left:56pt;right:56pt;height:26pt}
  .run.top{top:20pt}.run.bottom{bottom:16pt}
}
`;
