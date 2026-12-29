/** Print CSS of the Fine Lines report, laid over SWIFTANT_CSS for the page setup and the severity colours. */
export const FINE_LINES_CSS = String.raw`
body{--hue:#1583b8;--sky:#1b9ad0;--blue:#1c5a96;--pale:#f3f8fc;--line:#d9e3ed;--mute:#5b6b82;font-size:10pt;line-height:1.52;color:#27364a}
.small{font-size:8.8pt}
code{background:#eaf3fa;color:var(--blue)}
ul{list-style:none;padding:0;margin:2pt 0 10pt}ul>li{position:relative;padding-left:15pt;margin:4pt 0}
ul>li::before{content:"";position:absolute;left:0;top:7pt;width:8pt;border-top:1pt solid var(--sky)}
.lead p,p.lead{font-size:11.2pt;line-height:1.55;color:var(--navy)}
.lead p+p{font-size:10pt;color:#27364a}
/* cover */
.fl{background:#fff;color:#27364a;padding:46pt 54pt 40pt}
.fl-art{position:absolute;left:0;top:0;width:612pt;height:450pt}
.fl-top{position:relative;flex:none;display:flex;align-items:center;gap:20pt;min-height:52pt}
.fl .cv-logo{margin:0;max-width:165pt;max-height:52pt}.fl .cv-wordmark{margin:0;font-size:20pt;max-width:220pt;align-self:center}.fl .cv-logo-none{margin:0;height:52pt}
.fl .cv-client{position:relative;top:auto;right:auto;align-items:flex-start;gap:3pt;padding-left:20pt;border-left:.8pt solid #b9cbdc}
.fl .cv-client span{padding:0;border-radius:0;box-shadow:none}.fl .cv-client img{max-width:110pt;max-height:36pt}.fl .cv-client i{font-size:6.2pt;color:var(--mute)}
.fl-main{position:relative;margin-top:auto}
.fl h1{font-size:38pt;line-height:1.06;letter-spacing:-1.1pt;margin:0 0 20pt}.fl h1 .lt{font-weight:400;color:var(--blue)}
.fl-target{border-left:2.4pt solid var(--sky);padding-left:13pt;margin-bottom:26pt}
.fl .cv-target{color:var(--navy)}.fl .cv-sub{margin-top:3pt;font-size:9.5pt}
.fl .cv-grid{position:relative;flex:none;gap:0;border-top:.7pt solid var(--line);border-left:.7pt solid var(--line)}
.fl .cv-grid>div{border-right:.7pt solid var(--line);border-bottom:.7pt solid var(--line);padding:9pt 12pt 10pt}
.fl .cv-grid i{color:var(--mute);font-size:6.6pt}.fl .cv-grid b{color:var(--navy);font-size:10.2pt}
.fl .cv-foot{flex:none;margin-top:16pt;color:var(--mute)}
.fl .cv-foot b{background:none;border:.8pt solid #b84a4a;border-radius:2pt;color:#a33f3f}
/* back cover */
.fb{padding-top:0}.fb .fl-art{transform:scaleX(-1)}
.fb-main{position:relative;margin-top:auto}
.fb-eye{font-size:8pt;font-weight:700;letter-spacing:2pt;text-transform:uppercase;color:var(--hue);margin-bottom:9pt}
.fb-title{font-weight:700;color:var(--navy);line-height:1.2;margin-bottom:10pt;overflow-wrap:anywhere}
.fb-main p{max-width:420pt;color:var(--mute);font-size:9.5pt;line-height:1.6;margin-bottom:22pt}
.fb .cv-grid{grid-template-columns:repeat(2,1fr)}
.fb-foot{position:relative;display:flex;align-items:center;justify-content:space-between;gap:24pt;margin-top:30pt}
.fb-foot>div:last-child{text-align:right;font-size:8pt;color:var(--mute)}.fb-foot b{display:block;color:var(--navy)}
/* chapter opener */
.op{position:relative;overflow:hidden;background:var(--pale);border-bottom:1.4pt solid var(--sky);margin-bottom:16pt;min-height:66pt;display:flex;align-items:center;break-inside:avoid;break-after:avoid}
.op-art{position:absolute;right:-4pt;top:3pt;width:150pt;height:60pt;opacity:.8}
.op h2{position:relative;display:flex;align-items:center;gap:16pt;border:0;margin:0;padding:12pt 134pt 12pt 16pt;font-size:20pt;line-height:1.14;text-wrap:balance;letter-spacing:-.4pt}
.op-no{font-size:40pt;line-height:1;font-weight:400;letter-spacing:-2pt;color:var(--sky)}
.op-tt i{display:block;font-style:normal;font-size:7.5pt;font-weight:700;letter-spacing:1.6pt;text-transform:uppercase;color:var(--hue);margin-bottom:3pt}
.op.slim{min-height:0;margin-top:24pt}.op.slim h2{padding:8pt 16pt;font-size:16pt;gap:12pt}.op.slim .op-no{font-size:26pt}
section.page>.run+.op.slim{margin-top:0}
/* section heading: number, title, line to the margin */
h3.sub{display:flex;align-items:center;gap:8pt;font-size:12.5pt;line-height:1.25;margin:20pt 0 8pt}
h3.sub::before{content:none}h3.sub::after{content:"";flex:1;min-width:20pt;border-top:.7pt solid var(--line)}
h3.sub span{font-size:9pt;font-weight:700;color:var(--hue);border:.8pt solid #a9d3e8;border-radius:2pt;padding:.8pt 5pt}
.op+h3.sub{margin-top:0}
/* label in the left margin, content on the right */
.rw{position:relative;padding:10pt 0 4pt 112pt;border-top:.7pt solid var(--line)}
.rw-l{position:absolute;left:0;top:10pt;width:98pt;margin:0;font-size:9.5pt;line-height:1.35;color:var(--blue)}.rw-l::before{content:none}
.rw.keep{break-inside:avoid}
.rw p{margin-bottom:6pt}.rw>ul:first-of-type{margin-top:-3pt}
.nt{margin-top:18pt;font-size:9pt;color:var(--mute)}
/* facts */
.fc{display:grid;grid-template-columns:repeat(3,1fr);gap:0 18pt;margin:0 0 14pt;break-inside:avoid}
.fc>div{border-top:.7pt solid var(--line);padding:6pt 0 8pt}.fc>.w{grid-column:1/-1}
.fc>div:first-child:not(.w){grid-column:span 2}
.fc i{display:block;font-style:normal;font-size:7.6pt;line-height:1.4;color:var(--mute)}.fc b{display:block;color:var(--navy);font-size:9.6pt;line-height:1.35;overflow-wrap:anywhere}
/* tables */
.tb{border:.7pt solid var(--line);border-radius:4pt;overflow:hidden;margin:4pt 0 14pt;break-inside:avoid}
.tb.long{break-inside:auto;overflow:clip}
.tb th{background:#e8f3fa;color:var(--blue);font-size:7.6pt;padding:6pt 10pt;border-bottom:1pt solid var(--sky)}
.tb td{padding:6pt 10pt;border-top:.6pt solid var(--line);font-size:9.2pt}.tb td+td,.tb th+th{border-left:.6pt solid var(--line)}
.tb tbody tr td,.fs tbody tr td{background:none}
.tb td:first-child{color:var(--navy);font-weight:700}
/* severity and status marks */
.sv{display:inline-block;font-size:8pt;font-weight:700;line-height:1.3;color:var(--c);background:var(--t);border-radius:2pt;padding:1.6pt 6pt;white-space:nowrap}
.st{display:inline-block;font-size:8.4pt;font-weight:700;line-height:1.3;color:#3b4a60}
.st::before{content:"";display:inline-block;width:5.5pt;height:5.5pt;border:1.3pt solid var(--c);border-radius:50%;margin-right:5pt;vertical-align:0}
/* contents */
.ct{columns:2;column-gap:30pt}
.ct a.tr{display:grid;grid-template-columns:22pt 1fr 20pt;font-size:9.2pt;line-height:1.3;margin:0;padding:3pt 0}
.ct a.tr>i{font-style:normal;color:var(--hue);font-size:8.2pt}.ct a.tr>span:first-of-type{max-width:none}
.ct a.tr.l1{border-top:.7pt solid var(--line);font-size:11pt;margin-top:5pt;padding:6pt 0 3pt;break-after:avoid-column}
.ct a.tr.l1:first-child{border-top:0;margin-top:0}
.ct a.tr.l1>i{font-size:15pt;line-height:.8;font-weight:400;color:var(--sky)}
.ct a.tr.l2{padding-left:22pt;grid-template-columns:30pt 1fr 20pt}.ct .tp{color:var(--navy)}.ct .l2 .tp{color:var(--mute)}
/* executive summary */
.kp{display:flex;margin:0 0 16pt;break-inside:avoid}
.kp>div{flex:1;font-size:8.2pt;color:var(--mute);padding-left:12pt;border-left:.7pt solid #a9d3e8}
.kp b{display:block;font-size:28pt;line-height:1.05;font-weight:400;letter-spacing:-1pt;color:var(--navy)}
.rp{display:flex;border:.8pt solid var(--c);border-radius:4pt;margin:14pt 0;break-inside:avoid}
.rp-l{flex:none;width:128pt;padding:12pt 14pt;background:var(--t)}.rp-t{flex:1;padding:12pt 16pt 5pt}
.rp-l i{display:block;font-style:normal;font-size:6.8pt;font-weight:700;letter-spacing:.8pt;color:var(--c)}
.rp-l b{display:block;font-size:22pt;line-height:1.25;color:var(--c);letter-spacing:-.4pt;text-transform:capitalize;overflow-wrap:anywhere}
.rp-s{display:flex;gap:3pt;margin-top:5pt}.rp-s u{flex:1;height:4pt;border:.7pt solid var(--c)}.rp-s .on{background:var(--c)}
.rc>div{display:flex;gap:12pt;padding:9pt 0;border-top:.7pt solid var(--line);break-inside:avoid}.rc>div:first-child{border-top:0}
.rc.two{display:grid;grid-template-columns:1fr 1fr;gap:0 22pt}.rc.two>div:nth-child(2){border-top:0}
.rc>div>i{flex:none;width:20pt;font-style:normal;font-size:26pt;line-height:1;color:var(--sky)}.rc b{display:block;color:var(--navy);font-size:10.5pt}.rc div div b+b{display:inline}
.sd{break-inside:avoid;margin:4pt 0 8pt}
.sd-b{display:flex;gap:1.5pt;height:16pt;margin-bottom:9pt}
.sd-b span{background:repeating-linear-gradient(90deg,var(--c) 0 1.3pt,transparent 1.3pt 3pt)}
.sd-n{display:grid;grid-template-columns:repeat(5,1fr)}
.sd-n div{border-top:2pt solid var(--c);padding:5pt 0;margin-right:10pt;font-size:8.6pt;color:var(--mute)}.sd-n b{display:block;font-size:22pt;line-height:1.1;font-weight:400;color:var(--c)}
.sd-n .zero{border-top-color:var(--line)}.sd-n .zero b{color:#a5b2c2}
ol.nl{list-style:none;padding:0;counter-reset:n}ol.nl>li{counter-increment:n;position:relative;margin:0;padding:7pt 0 7pt 32pt;border-top:.7pt solid var(--line);break-inside:avoid}ol.nl>li:first-child{border-top:0}
ol.nl>li::before{content:counter(n,decimal-leading-zero);position:absolute;left:0;top:4.5pt;font-size:14pt;color:var(--sky)}
/* scope */
.as{margin:4pt 0 12pt}.as.two{display:grid;grid-template-columns:1fr 1fr;gap:9pt 12pt}
.as>div{border:.7pt solid var(--line);border-top:1.8pt solid var(--sky);padding:9pt 12pt 10pt;break-inside:avoid}
.as b{display:block;color:var(--navy);font-size:10.5pt}.as code{display:block;background:none;padding:0;font-size:8.8pt;margin:1pt 0 3pt}.as span{font-size:8.8pt;color:var(--mute)}
.ap{display:flex;gap:18pt;align-items:center;background:var(--pale);padding:12pt 16pt;break-inside:avoid}
.ap>b{flex:none;max-width:210pt;font-size:17pt;line-height:1.2;font-weight:400;color:var(--blue);padding-right:18pt;border-right:.7pt solid #a9d3e8}.ap p{margin:0 0 5pt}
.ch{display:flex;flex-wrap:wrap;gap:4pt}.ch span{border:.7pt solid #a9d3e8;background:#fff;border-radius:2pt;padding:1.5pt 7pt;font-size:8.4pt;color:var(--blue)}
ol.ph{list-style:none;padding:0;margin:4pt 0 10pt}
.ph li{position:relative;margin:0;padding:0 70pt 11pt 24pt;font-size:9.2pt;color:var(--mute);break-inside:avoid}
.ph li::before{content:"";position:absolute;left:0;top:3pt;width:9pt;height:9pt;border:1.4pt solid #b4c0d0;border-radius:50%;background:#fff;z-index:1}
.ph li.on::before{border-color:var(--sky);box-shadow:inset 0 0 0 1.6pt #fff;background:var(--sky)}
.ph li::after{content:"";position:absolute;left:4.2pt;top:12pt;bottom:-3pt;border-left:.7pt solid #a9d3e8}.ph li:last-child::after{content:none}
.ph b{display:block;font-size:10pt;color:var(--navy);line-height:1.45}.ph i{position:absolute;right:0;top:0;font-style:normal;font-size:8.4pt;font-weight:700;color:var(--hue);text-transform:capitalize}
ul.xl{border:.7pt dashed #a5b8ca;padding:7pt 14pt}
dl{margin:4pt 0 12pt}dt{font-weight:700;color:var(--navy)}dd{margin:0}
.df{display:grid;grid-template-columns:1fr 1fr;gap:0 20pt}.df>div:nth-child(-n+2),.rf>div:first-child,ul.cl>li:first-child{border-top-color:transparent!important;padding-top:0!important}.df>div{border-top:.7pt solid var(--line);padding:6pt 0 7pt;font-size:9.2pt;line-height:1.42;break-inside:avoid}.df dd{color:var(--mute)}
/* risk framework */
.bd{margin:6pt 0 12pt;break-inside:avoid}.bd-r{display:block;width:504pt;height:42pt;margin-bottom:8pt}
.bd-i{display:grid;grid-template-columns:86pt 92pt 1fr;align-items:center;padding:7pt 0;border-top:.7pt solid var(--line)}
.bd-i b{font-size:15pt;line-height:1.2;font-weight:400;color:var(--c);letter-spacing:-.3pt}.bd-i i{font-style:normal;font-weight:700;color:var(--navy)}.bd-i span{font-size:9.2pt}
.lc{display:grid;grid-template-columns:1fr 1fr;gap:8pt 14pt}.lc>div{border-left:1.8pt solid var(--c);background:var(--pale);padding:7pt 11pt 8pt;break-inside:avoid}
.lc dt{font-size:8.2pt;letter-spacing:.6pt;color:var(--c)}.lc dd{font-size:9pt;line-height:1.42}
/* findings summary */
.fs{margin-top:8pt}.fs th{background:none;color:var(--mute);font-size:7.4pt;padding:0 10pt 5pt 0;border-bottom:1.2pt solid var(--navy)}
.fs td{padding:9pt 10pt 9pt 0;border-top:.7pt solid var(--line);vertical-align:top}
.fs td>b{color:var(--navy);line-height:1.35}.fs td>i{display:block;font-style:normal;font-size:8.2pt;color:var(--mute);margin-top:1pt}
.fs-n>b{display:block;font-size:17pt;line-height:1!important;font-weight:400;color:var(--c)!important}
.mt{display:block;height:4.5pt;margin-top:4pt;width:46pt;background:repeating-linear-gradient(90deg,#c8d5e2 0 .7pt,transparent .7pt 2.3pt)}
.mt u{display:block;height:100%;background:repeating-linear-gradient(90deg,var(--c) 0 1.1pt,#fff 1.1pt 2.3pt)}
/* finding */
.fh{display:flex;align-items:center;gap:18pt;margin-bottom:12pt;break-inside:avoid;break-after:avoid}
.fh-m{flex:1;min-width:0}.fh-c{display:flex;align-items:center;gap:9pt;margin-bottom:6pt}.fh-c>b{font-size:10.5pt;color:var(--hue);letter-spacing:.4pt}
.fh-t{font-weight:700;line-height:1.2;letter-spacing:-.3pt;color:var(--navy);overflow-wrap:anywhere}
.fh-v{margin-top:5pt;font:8.4pt/1.4 Consolas,"Liberation Mono",monospace;color:var(--mute);overflow-wrap:anywhere}
.fh-d{position:relative;flex:none;width:86pt;height:86pt;text-align:center;color:var(--c)}.fh-d svg{position:absolute;inset:0;width:86pt;height:86pt}
.fh-d b{position:relative;display:block;padding-top:25pt;font-size:25pt;line-height:1;letter-spacing:-.8pt}.fh-d i{position:relative;display:block;font-style:normal;font-size:7pt;font-weight:700;letter-spacing:1pt;color:var(--mute);margin-top:2pt}
.mx{display:grid;grid-template-columns:repeat(8,1fr);border:.7pt solid var(--line);margin-bottom:10pt;break-inside:avoid}
.mx>div{padding:5pt 4pt 6pt 6pt;border-left:.7pt solid var(--line);border-top:1.8pt solid transparent}.mx>div:first-child{border-left:0}
.mx i{display:block;font-style:normal;font-size:6.6pt;line-height:1.3;color:var(--mute);white-space:nowrap}.mx b{display:block;font-size:8.4pt;line-height:1.35;color:var(--navy)}
.mx .hi{background:#fdf4f4;border-top-color:#c96f6f}.mx .hi b{color:#a94c4c}
.ds p:first-of-type{font-size:10.8pt;color:var(--navy)}
ol.sp{list-style:none;padding:0;margin:0;counter-reset:s}
.sp>li{counter-increment:s;position:relative;margin:0;padding:0 0 9pt 26pt}
.sp>li::before{content:counter(s);position:absolute;left:0;top:-1pt;width:16pt;height:16pt;line-height:15pt;border:.8pt solid var(--sky);border-radius:50%;text-align:center;font-size:8.4pt;font-weight:700;color:var(--hue);background:#fff}
.sp>li::after{content:"";position:absolute;left:8pt;top:18pt;bottom:4pt;border-left:.7pt solid #a9d3e8}.sp>li:last-child::after{content:none}
.sp p{margin:0 0 5pt}
/* command and output listing */
.ls{border:.7pt solid #c9d8e6;border-radius:3pt;margin:3pt 0 6pt;overflow:clip;text-align:left}
.ls-h{background:#e8f3fa;color:var(--blue);font-size:6.8pt;font-weight:700;letter-spacing:1pt;text-transform:uppercase;padding:3.5pt 9pt;break-after:avoid}
.ls pre{margin:0;padding:6pt 0;counter-reset:l;font:8.8pt/1.55 Consolas,"Liberation Mono",monospace;color:#14304f;box-shadow:none;border-radius:0;background:linear-gradient(90deg,var(--pale) 24pt,#c9d8e6 24pt,#c9d8e6 24.6pt,#fff 24.6pt)}
.ls pre span{display:block;counter-increment:l;position:relative;padding:0 10pt 0 33pt}
.ls pre span::before{content:counter(l);position:absolute;left:0;width:18pt;text-align:right;color:#8aa0b8;font-size:7.6pt}
/* expected and actual */
.rs{margin:4pt 0 14pt}.rs.two{display:grid;grid-template-columns:1fr 1fr;gap:10pt;break-inside:avoid}
.rs>div{padding:9pt 14pt 10pt;background:linear-gradient(180deg,var(--t),#fff);border-top:1.8pt solid var(--c);break-inside:avoid}
.rs>div>b:first-child{display:block;font-size:9pt;color:var(--c);margin-bottom:1pt}
/* evidence plate */
h3.ev-t{font-size:12.5pt;margin:16pt 0 7pt}h3.ev-t::before{content:none}
.pl{margin:0 0 14pt;border:.7pt solid #c9d8e6;border-radius:4pt;overflow:clip;text-align:left;break-inside:avoid}
.pl-h{display:flex;align-items:center;gap:9pt;padding:6pt 11pt;border-bottom:.7pt solid #c9d8e6;font-size:8.4pt;break-after:avoid}
.pl-h b{color:var(--navy);font-size:9.4pt}.pl-h span{color:var(--c);background:var(--t);border-radius:2pt;font-weight:700;font-size:7.6pt;padding:1.2pt 6pt}.pl-h i{margin-left:auto;font-style:normal;color:var(--mute)}
.pl-i{background:var(--pale);padding:11pt}.pl img{max-height:500pt;border-radius:0;box-shadow:0 0 0 .6pt #c9d8e6}
.pl .ls{border:0;margin:0}.pl figcaption{margin:0;padding:7pt 11pt 8pt;border-top:.7pt solid #c9d8e6;font-size:9.2pt;color:#27364a}
/* retest trail, remediation */
ol.hs{list-style:none;padding:0;margin:0}.hs li{display:grid;grid-template-columns:44pt 110pt 1fr;margin:0;padding:3pt 0;break-inside:avoid}.hs b{color:var(--navy)}.hs p{grid-column:2/-1;margin:0;color:var(--mute);font-size:9.2pt}
ul.rm{margin:0}.rm li{display:flex;gap:12pt;margin:0 0 7pt;padding:0;break-inside:avoid}.rm li::before{content:none}
.rm b{flex:none;width:74pt;font-size:7.4pt;letter-spacing:.6pt;line-height:1.5;padding-top:2pt;border-top:1.6pt solid var(--c);color:var(--c)}.rm li>span{flex:1;padding-top:1.6pt}
.rm .immediate{--c:#b84a4a}.rm .short-term{--c:#c4702f}.rm .long-term{--c:#3f71b8}.rm .closure{--c:#348460}
/* roadmap */
.rd{margin-top:14pt}
.rd>div{position:relative;display:flex;gap:26pt;padding-bottom:16pt}
.rd>div::after{content:"";position:absolute;left:138.6pt;top:6pt;bottom:-6pt;border-left:.8pt solid #a9d3e8}.rd>div:last-child::after{content:none}
.rd-l{position:relative;flex:none;width:126pt;text-align:right}.rd-l::after{content:"";position:absolute;z-index:1;right:-18pt;top:3pt;width:9pt;height:9pt;border-radius:50%;background:var(--c);box-shadow:0 0 0 2.5pt #fff}
.rd-l b{display:block;font-size:11pt;line-height:1.35;color:var(--c)}.rd-l span{font-size:8.6pt;color:var(--mute)}
.rd ul{flex:1;margin:0}.rd li{display:flex;gap:12pt;margin:0;padding:0 0 6pt;border-bottom:.7pt solid var(--line);margin-bottom:6pt;break-inside:avoid}.rd li::before{content:none}
.rd li>b{flex:none;width:54pt;font-size:9.2pt;color:var(--navy)}.rd li>span{flex:1}
.so{margin-top:18pt;padding-top:9pt;border-top:.7pt solid var(--line);font-size:8.6pt;color:var(--mute)}
/* appendices */
.cg{margin-bottom:12pt}.cg h4{font-size:10pt;margin:8pt 0 5pt}
.cg>div{display:grid;grid-template-columns:44pt 1fr 130pt;padding:4.5pt 8pt;border-top:.7pt solid var(--line);font-size:9.2pt;color:#7a8899;break-inside:avoid}
.cg i,.cg em{font-style:normal}.cg em,.cg b{text-align:right}.cg .hit{background:var(--t);color:var(--navy)}.cg .hit i,.cg .hit b{color:var(--c);font-weight:700}
.rf>div{display:flex;gap:14pt;border-top:.7pt solid var(--line);padding:5pt 0;font-size:9.2pt;break-inside:avoid}.rf dt{flex:0 0 44%}.rf dd{flex:1;color:var(--blue);overflow-wrap:anywhere}
ul.cl>li{display:grid;grid-template-columns:44pt 74pt 1fr;align-items:baseline;margin:0;padding:6pt 0;border-top:.7pt solid var(--line);font-size:9.2pt;break-inside:avoid}ul.cl>li::before{content:none}.cl span:last-child::first-letter{text-transform:uppercase}.cl b{color:var(--navy)}.cl .sv{justify-self:start}
`;
