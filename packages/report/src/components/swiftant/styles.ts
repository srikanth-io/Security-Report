/**
 * Print CSS of the SwiftAnt template: a clone of the SwiftAnt VAPT report
 * (US Letter, Aptos, navy headings, light-blue accents, pale tinted cards).
 * In print the pages flow and the header and footer are @page margin boxes
 * (swiftantPageCss); on screen each chapter is one sheet that draws its own.
 */
export const SWIFTANT_CSS = String.raw`
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{font-family:Aptos,"Segoe UI",Calibri,sans-serif;font-size:10.5pt;line-height:1.5;color:#1e293b;margin:0;--navy:#0a2540;--sky:#8eb8e1;--wash:#f4f7fb;--line:#e3e9f1;--mute:#5b6b82}
/* headings */
h1{font-size:25pt;line-height:1.16;color:var(--navy);margin:0 0 22pt;font-weight:700;letter-spacing:-.3pt}
h1 span{display:block}h1 .accent{color:var(--sky)}
h2{font-size:18pt;line-height:1.25;color:var(--navy);margin:0 0 12pt;padding-bottom:6pt;border-bottom:1.25pt solid var(--sky);font-weight:700;letter-spacing:-.1pt;break-after:avoid}
h2.next{margin-top:22pt}
h3{font-size:11.5pt;color:var(--navy);margin:16pt 0 6pt;font-weight:700;break-after:avoid}
h3::before{content:"";display:inline-block;width:3pt;height:10pt;border-radius:1.5pt;background:var(--sky);margin-right:7pt;vertical-align:-1pt}
h3.sec{font-size:13pt;margin:18pt 0 7pt}h3.sec::before{content:none}
h4{font-size:11pt;color:var(--navy);margin:12pt 0 4pt;break-after:avoid}
p{margin:0 0 8pt;overflow-wrap:break-word}p:has(+ .tw),p:has(+ .card){break-after:avoid}li{overflow-wrap:anywhere;margin:3pt 0}
ul,ol{margin:2pt 0 9pt;padding-left:16pt}li::marker{color:#7a8ba3}
.small{font-size:9.5pt;color:var(--mute)}
code{font-family:Consolas,"Liberation Mono",monospace;font-size:9.5pt;background:#edf2f8;color:#1e3a5f;padding:0 3pt;border-radius:3pt;overflow-wrap:anywhere}
/* cover and back cover: full-bleed Letter pages (612 x 792pt) without the running header and footer */
section.bleed{page:bleed}
.cv,.bk{position:relative;height:792pt;overflow:hidden;display:flex;flex-direction:column}
.cv{background:#fff}
.cv-hero{position:relative;flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden;background:var(--navy);color:#fff;border-bottom:5pt solid var(--accent,var(--sky))}
.cv-art{position:absolute;top:0;right:0;width:430pt;height:430pt}
.cv-top{position:relative;display:flex;justify-content:space-between;align-items:flex-start;gap:24pt;padding:54pt 54pt 0}
.cv-logo,.cv-client span{display:block;background:#fff;border-radius:10pt;padding:12pt 16pt}
.cv-logo img,.cv-client img{display:block;width:auto;object-fit:contain}
.cv-logo img{max-width:190pt;max-height:62pt}
.cv-client img{max-width:140pt;max-height:46pt}
.cv-wordmark{max-width:300pt;font-size:24pt;font-weight:800;line-height:1.1;letter-spacing:.3pt}
.cv-logo-none{height:62pt}
.cv-client{display:flex;flex-direction:column;align-items:flex-end;gap:6pt}
.cv-client i{font-style:normal;font-size:7pt;font-weight:700;letter-spacing:1.1pt;text-transform:uppercase;color:#8eb8e1}
.cv-main{position:relative;margin:auto 0 0;padding:24pt 54pt 46pt}
.cv-eyebrow,.bk-eyebrow{font-size:8.5pt;font-weight:700;letter-spacing:2.2pt;text-transform:uppercase;color:#8eb8e1;margin-bottom:14pt}
.cv h1{font-size:33pt;line-height:1.1;margin:0 0 34pt;color:#fff}.cv h1 .accent{color:#8eb8e1}
.cv-target{border-left:3pt solid #8eb8e1;padding:2pt 0 2pt 14pt}
.cv-target b{display:block;line-height:1.25;overflow-wrap:anywhere}
.cv-target span{display:block;margin-top:4pt;font-size:10.5pt;color:#b7c7da}
.cv-panel{padding:34pt 54pt 30pt}
.cv-grid,.bk-meta{display:grid;grid-template-columns:repeat(3,1fr);gap:16pt 24pt}
.cv-grid{gap:20pt 24pt}
.cv-grid i,.bk-meta i{display:block;font-style:normal;font-size:7pt;font-weight:700;letter-spacing:1.1pt;text-transform:uppercase;color:#8eb8e1;margin-bottom:3pt}
.cv-grid div{border-top:.75pt solid #cfdbe9;padding-top:8pt}
.cv-grid i{color:var(--mute)}
.cv-grid b,.bk-meta b{display:block;font-size:10.5pt;line-height:1.3;color:#fff;overflow-wrap:anywhere}
.cv-grid b{font-size:11pt;color:var(--navy)}
.cv-foot{display:flex;gap:12pt;align-items:center;margin-top:28pt;font-size:8pt;color:var(--mute)}
.cv-foot b{flex:none;border-radius:20pt;padding:3pt 10pt;background:#fbe9e9;color:#a33f3f;font-size:7.5pt;letter-spacing:1pt}
.bk{background:var(--navy);color:#dbe6f3;padding:0 60pt}
.bk-art{position:absolute;top:0;right:0;width:430pt;height:430pt}
.bk-logo{position:relative;align-self:flex-start;margin-top:60pt;background:#fff;border-radius:10pt;padding:14pt 18pt}
.bk-logo img{display:block;width:auto;max-width:170pt;max-height:70pt;object-fit:contain}
.bk-wordmark{position:relative;align-self:flex-start;margin-top:60pt;max-width:320pt;font-size:22pt;font-weight:800;line-height:1.1;color:#fff;letter-spacing:.3pt}
.bk-logo-none{height:98pt;margin-top:60pt}
.bk-main{position:relative;margin-top:auto;max-width:450pt}
.bk-title{font-weight:700;color:#fff;line-height:1.2;margin-bottom:14pt;overflow-wrap:anywhere}
.bk-main p{font-size:10pt;line-height:1.65;color:#b7c7da;margin:0}
.bk-meta{position:relative;grid-template-columns:repeat(4,1fr);margin-top:40pt;padding:18pt 0;border-top:.6pt solid rgba(255,255,255,.16);border-bottom:.6pt solid rgba(255,255,255,.16)}
.bk-foot{position:relative;display:flex;justify-content:space-between;gap:20pt;padding:16pt 0 46pt;font-size:7.5pt;color:#8ea3bd}
/* tables */
.tw{border-radius:7pt;overflow:hidden;margin:4pt 0 14pt;break-inside:avoid;background:#fff;box-shadow:0 0 0 .6pt var(--line)}
.tw.long{break-inside:auto;overflow:clip}
table{border-collapse:collapse;width:100%;font-size:9.5pt}tr{break-inside:avoid}
th{background:#eaf1f8;color:var(--navy);text-align:left;padding:6.5pt 9pt;font-size:8pt;font-weight:700;text-transform:uppercase;letter-spacing:.5pt}
td{border-top:.5pt solid var(--line);padding:5.5pt 9pt;vertical-align:top;overflow-wrap:anywhere}
tbody tr:first-child td{border-top:0}
tbody tr:nth-child(even) td{background:#fafcfe}
td a{color:#2f62a8;font-weight:700;text-decoration:none}
.nw{white-space:nowrap}
.kv td{padding:5.5pt 10pt}.kv.meta td{padding:4.5pt 10pt}
.kv tbody tr td{background:#fff}
.kv td:first-child{width:132pt;background:var(--wash);color:var(--mute);font-weight:600}
/* severity and verdict colours */
.k-critical{--c:#b84a4a;--t:#fbe9e9}.k-high{--c:#c4702f;--t:#fdf0e3}.k-medium{--c:#a9852c;--t:#fbf4dc}
.k-low{--c:#3f71b8;--t:#e5eefa}.k-info,.k-pass{--c:#348460;--t:#e2f4ea}.k-na{--c:#6f7b8d;--t:#eef1f5}
td.sev{font-weight:700;font-size:8.5pt;letter-spacing:.3pt;color:var(--c);overflow-wrap:normal}
.pill{display:inline-block;color:#fff;background:var(--c);font-weight:700;font-size:8pt;letter-spacing:.5pt;padding:2pt 7pt;line-height:1.2;border-radius:10pt;vertical-align:1pt}
.mark{display:inline-block;background:var(--c);color:#fff;font-size:7.5pt;width:11pt;height:11pt;line-height:11pt;text-align:center;border-radius:50%;margin-right:6pt}
/* cards */
.risk{background:#fbf3f3;border-left:3.5pt solid #c96f6f;border-radius:4pt 8pt 8pt 4pt;padding:10pt 14pt;margin:10pt 0 14pt;color:var(--navy);break-inside:avoid}
.risk b:first-child{display:block;color:#a94c4c;font-size:8.5pt;letter-spacing:.8pt;margin-bottom:3pt}
.card{background:var(--wash);border-left:3.5pt solid var(--sky);border-radius:4pt 8pt 8pt 4pt;padding:9pt 14pt;margin:8pt 0;color:#3b4a60;break-inside:avoid}
.card b{color:var(--navy)}.card b.head{display:block;margin-bottom:1pt}
.dist{display:flex;gap:8pt;margin:6pt 0 10pt;break-inside:avoid}
.dist div{flex:1;text-align:center;font-weight:700;font-size:7.5pt;letter-spacing:.6pt;color:var(--c);background:var(--t);border-radius:8pt;padding:8pt 0 7pt;line-height:1.2}
.dist b{display:block;font-size:20pt;letter-spacing:0;margin-bottom:1pt}
/* finding */
.fhead{background:var(--t);border-left:4pt solid var(--c);border-radius:4pt 9pt 9pt 4pt;padding:11pt 14pt 10pt;margin-bottom:12pt;break-inside:avoid}
.fid{display:block;font-size:8.5pt;font-weight:700;letter-spacing:1pt;color:var(--c);margin-bottom:2pt}
.ft{display:block;font-size:14pt;font-weight:700;line-height:1.25;color:var(--navy)}
.fsub{margin-top:7pt;font-size:9pt;color:var(--mute);line-height:1.5}.fsub b{color:var(--navy)}.fsub .vec{color:#7a8ba3;overflow-wrap:anywhere}
ol.steps{padding-left:16pt}ol.steps>li{margin:6pt 0 10pt}ol.steps p{margin:0 0 4pt}
.code{background:#243552;border-radius:8pt;margin:6pt 0 8pt;color:#e6edf7;overflow:hidden}
.dots{padding:7pt 12pt 4pt;font:7pt Consolas,"Liberation Mono",monospace;letter-spacing:.6pt;color:#8fa3c0;border-bottom:.6pt solid #34486b;break-after:avoid}
.dots i{display:inline-block;width:6pt;height:6pt;border-radius:50%;margin-right:4pt;vertical-align:middle}.dots span{margin-left:6pt}
.dots i:nth-child(1){background:#f2726a}.dots i:nth-child(2){background:#f4c25b}.dots i:nth-child(3){background:#5cc98a}
pre{margin:0;padding:8pt 12pt 9pt;font:9.5pt/1.55 Consolas,"Liberation Mono",monospace;white-space:pre-wrap;overflow-wrap:anywhere}
figure{margin:10pt auto 14pt;text-align:center;break-inside:avoid}
figure img{max-width:100%;max-height:560pt;display:block;margin:0 auto;border-radius:6pt;box-shadow:0 0 0 .6pt #d5dfeb}
figure pre{text-align:left;border-radius:6pt;box-shadow:0 0 0 .6pt #d5dfeb}
figcaption{color:var(--mute);font-size:9pt;margin-top:5pt}
.rem{list-style:none;padding:0;margin:0}.rem li{display:flex;align-items:baseline;gap:10pt;margin:7pt 0;break-inside:avoid}.rem li .tag{flex:none;margin-right:0;min-width:76pt;text-align:center}
.tag{display:inline-block;font-size:8pt;font-weight:700;letter-spacing:.6pt;padding:2.5pt 7pt;margin-right:7pt;border-radius:10pt}
.tag.immediate{background:#fbe9e9;color:#a94c4c}.tag.short-term{background:#fdf0e3;color:#b0662c}
.tag.long-term{background:#e5eefa;color:#3f6ba8}.tag.closure{background:#e2f4ea;color:#348460}
/* roadmap */
.bucket{margin:10pt 0 14pt;border-radius:8pt;overflow:hidden;box-shadow:0 0 0 .6pt var(--line);break-inside:avoid}
.bucket .bh{background:var(--t);border-left:4pt solid var(--c);color:var(--mute);padding:7pt 12pt;font-size:9pt;break-after:avoid}.bucket .bh b{font-size:11.5pt;color:var(--navy);margin-right:2pt}
.bucket td{padding:6pt 10pt;vertical-align:middle}
.bucket td:first-child{width:86pt;font-weight:700;font-size:9pt;color:var(--c)}
.b0{--c:#b84a4a;--t:#fbe9e9}.b1{--c:#c4702f;--t:#fdf0e3}.b2{--c:#a9852c;--t:#fbf4dc}.b3{--c:#3f71b8;--t:#e5eefa}
/* contents */
a.tr{display:flex;align-items:baseline;font-size:9.8pt;line-height:1.2;margin:.9pt 0;color:#334155;text-decoration:none;break-inside:avoid}
a.tr>span:first-child{max-width:88%}a.tr.l1{font-weight:700;color:var(--navy);margin-top:4pt}a.tr.l2{padding-left:14pt}
.tr .td{flex:1 0 12pt;border-bottom:.6pt dotted #b4c0d0;margin:0 4pt;height:7pt}.tr .tp{min-width:18pt;text-align:right;font-variant-numeric:tabular-nums}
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
  section.page.bleed{padding:0;min-height:0;height:1056px;overflow:hidden}
}
`;
