import { FINE_LINES_CSS } from './fine-lines.css';

/** The CSS each template lays over SWIFTANT_CSS. Halftone only restyles the SwiftAnt report; Fine Lines has its own layout. */
const SHARED = String.raw`
/* cover and back cover */
.nc{background:#fff;padding:56pt 57pt 44pt}
.nc-top{position:relative;flex:none;display:flex;justify-content:space-between;align-items:flex-start;gap:24pt}
.nc .cv-logo{margin:0;max-width:190pt;max-height:64pt}
.nc .cv-wordmark{margin:0}
.nc .cv-logo-none{margin:0;height:46pt}
.nc .cv-client{position:relative;top:auto;right:auto}
.nc h1{font-size:37pt;line-height:1.09;letter-spacing:-.9pt;margin:0}
.nc .cv-target{color:#1c5a96}
.nc .cv-grid{position:relative;flex:none;gap:17pt 24pt}
.nc .cv-grid i{color:var(--mute)}.nc .cv-grid b{color:var(--navy);font-size:11pt}
.nc .cv-foot{position:relative;flex:none;color:var(--mute);margin-top:22pt}
/* chapter heading: number or appendix label, title, and a drawing on the right */
h2.ch{position:relative;border:0;padding:0 150pt 0 0;margin:0 0 18pt;min-height:46pt;font-size:25pt;line-height:1.15;letter-spacing:-.5pt;text-wrap:balance}
h2.ch.next{padding-right:0;min-height:0;font-size:19pt;margin:26pt 0 12pt}
section.page>.run+h2.ch.next{margin-top:0}
h2.ch .no{color:var(--hue);margin-right:9pt}
h2.ch .ap{display:block;font-size:8.5pt;line-height:1.3;letter-spacing:1.6pt;text-transform:uppercase;color:var(--hue);margin-bottom:3pt}
h2.ch svg{position:absolute;right:0;top:0}
/* finding header */
.fx{display:flex;align-items:flex-start;gap:18pt;break-inside:avoid;break-after:avoid;margin-bottom:12pt}
.fx-main{flex:1;min-width:0}
.fx .fsub{margin-top:8pt}.fx .pill{margin-right:4pt}
h3{margin-top:12pt}
.fx-score{flex:none;text-align:center;line-height:1.1}
.fx-score b{display:block}
.results{display:grid;grid-template-columns:1fr 1fr;gap:0 12pt;margin:10pt 0 12pt;break-inside:avoid}
.rem li:nth-last-child(2){break-after:avoid}
.results .card,.results .card+.card{margin:0}
.fx-score i{display:block;font-style:normal;font-size:7pt;font-weight:700;letter-spacing:1pt}
`;

const HALFTONE = String.raw`
body{--hue:#1b8fc6;--sky:#1b9ad0;--wash:#f1f6fb}
.nc-art{position:absolute;inset:0;width:612pt;height:792pt}
.nc .cv-client span{box-shadow:0 2pt 10pt rgba(10,37,64,.18)}.nc .cv-client i{background:#fff;border-radius:8pt;padding:2pt 7pt;color:#1c5a96}
.nc-main{position:relative;flex:none;width:318pt;margin:auto 0}
.nc h1{font-size:31pt;letter-spacing:-.7pt}
.nc .cv-target{margin-top:22pt}
.nc .cv-grid{width:300pt;grid-template-columns:1fr 1fr}
.nc .cv-foot{width:330pt}
h2.ch{padding-top:6pt;margin-bottom:12pt}h2.ch.next{padding-top:0}
h2.ch svg{width:140pt;height:49pt}
/* headings with a dot, tables with a navy head */
h3::before{width:6pt;height:6pt;border-radius:50%;vertical-align:1pt}
h3.sec::before{content:"";width:8pt;height:8pt;border-radius:50%}
.tw{border-radius:10pt}
th{background:var(--navy);color:#fff;padding:7.5pt 10pt;letter-spacing:.6pt}
td{padding:6.5pt 10pt}
tbody tr:nth-child(even) td{background:#f5f9fc}
.kv td:first-child{color:var(--navy)}
.risk,.card{border-left:0;border-radius:12pt;padding:12pt 16pt}
.risk{background:var(--navy);color:#dbe6f3}.risk b:first-child{color:#ff9d9d}.risk b{color:#fff}
/* severity: five round counters */
.dist{gap:0;justify-content:space-between;margin:12pt 0 14pt}
.dist div{background:none;padding:0;flex:0 0 19%;font-size:7pt}
.dist b{width:52pt;height:52pt;line-height:52pt;margin:0 auto 6pt;border-radius:50%;background:var(--c);color:#fff;font-size:22pt}
.dist .zero b{background:var(--t);color:var(--c)}
/* findings */
.fx{position:relative;overflow:hidden;background:var(--navy);color:#c5d3e4;border-radius:14pt;padding:13pt 18pt;align-items:center}
.results .card{padding:9pt 14pt}.kv td{padding:5.5pt 10pt}
.fx-art{position:absolute;right:0;top:0;width:190pt;height:66.5pt}
.fx-main,.fx-score{position:relative}
.fx .fid{color:#6cc4ea}.fx .ft{color:#fff;font-size:15.5pt}
.fx .fsub,.fx .fsub .vec{color:#a9bcd3}
.fx-score{width:58pt;height:58pt;border-radius:50%;background:var(--c);color:#fff;padding-top:12pt}
.fx-score b{font-size:20pt}
ol.steps{list-style:none;padding:0;counter-reset:s}ol.steps>li{counter-increment:s;position:relative;padding-left:26pt}
ol.steps>li::before{content:counter(s);position:absolute;left:0;top:-1pt;width:17pt;height:17pt;line-height:17pt;border-radius:50%;background:var(--sky);color:#fff;font-size:8.5pt;font-weight:700;text-align:center}
.code{background:var(--navy);border-radius:12pt}.dots{border-bottom-color:#23415f}
figure img,figure pre{border-radius:10pt}
.bucket{border-radius:12pt}.bucket .bh{background:var(--c);border-left:0;color:#fff;padding:9pt 14pt}.bucket .bh b{color:#fff}
.bucket td{padding:7.5pt 14pt}
/* contents */
a.tr.l1{margin-top:5pt}.tr .td{border-bottom:1.6pt dotted #b7d3e6}
/* back cover */
.nb .bk-main{max-width:330pt}.nb .bk-meta{width:330pt;grid-template-columns:1fr 1fr}
.nb .bk-foot{display:block;width:330pt}.nb .bk-foot span{display:block;margin-bottom:3pt}
`;

export const LOOK_CSS = { swiftant: '', lines: FINE_LINES_CSS, halftone: SHARED + HALFTONE } as const;
