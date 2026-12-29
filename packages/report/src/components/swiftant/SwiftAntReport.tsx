import * as React from 'react';
import type { FindingVM, ReportViewModel, RoadmapBucketVM, Severity, Status } from '@vapt/shared';
import { labels, reportText, swiftantReport as T } from '@vapt/content';
import type { ReportTemplateId } from '../../templates';
import { Halftone, Ribbon } from '../looks/art';
import { SWIFTANT_LOGO } from './logo';

/**
 * The SwiftAnt VAPT report: same sections, order and look as the report
 * SwiftAnt issues by hand, filled from the round. Counts, figure numbers,
 * coverage tables and the evidence register are derived here. The other
 * templates (`look`) print the same content in another design.
 */

// ------------------------------------------------------------------ helpers

const SEVERITIES: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Informational'];
const LIVE: Status[] = ['Potential', 'Confirmed', 'Retest Required', 'Retest Failed'];

function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

function longDate(iso: string): string {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** An assessment window; one date when it starts and ends on the same day. */
const span = (from: string, to: string) => (!from ? '' : !to || to === from ? longDate(from) : `${longDate(from)} - ${longDate(to)}`);

function sevClass(s: Severity): string {
  return s === 'Informational' ? 'k-info' : `k-${s.toLowerCase()}`;
}

/** Closed is green; statuses that are not a failure are neutral. */
function verdict(s: Status): { cls: string; mark: string } {
  if (s === 'Closed') return { cls: 'k-pass', mark: '✔' };
  if (LIVE.includes(s)) return { cls: 'k-critical', mark: '✘' };
  return { cls: 'k-na', mark: '–' };
}

/** Inline markup used in report text: **bold** and `code`. React escapes the rest. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  return (
    <>
      {parts.map((p, i) => {
        if (i % 2 === 0) return p;
        return p.startsWith('`') ? <code key={i}>{p.slice(1, -1)}</code> : <b key={i}>{p.slice(2, -2)}</b>;
      })}
    </>
  );
}

const blocks = (text?: string) => (text ?? '').split(/\r?\n\s*\r?\n/).map((s) => s.trim()).filter(Boolean);
/**
 * One list item per line; a typed bullet or number is dropped, the list draws
 * its own. "1. … 2. … 3. …" typed as one paragraph is split into its items.
 */
const lines = (text?: string) =>
  (/^\s*1\. /.test(text ?? '') ? text!.replace(/([.;:)])\s+(?=\d{1,2}\. [A-Z])/g, '$1\n') : text ?? '').split(/\r?\n/).map((s) => s.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '')).filter(Boolean);

/**
 * Root causes, one card each: a block's first line is its title. "Root Cause 1 -
 * Title. Text… Root Cause 2 - …" typed as one paragraph is split the same way.
 */
function rootCauses(text?: string): { title?: string; text: string }[] {
  return blocks((text ?? '').replace(/\s+(?=Root Cause \d+ ?[-–—:] )/g, '\n\n')).map((b) => {
    const [first, ...rest] = b.split(/\r?\n/);
    if (rest.length) return { title: first, text: rest.join(' ') };
    const m = /^(Root Cause \d+ ?[-–—:] .+?)\.\s+(.+)$/.exec(b);
    return m ? { title: m[1], text: m[2] } : { text: b };
  });
}

function Paras({ text }: { text?: string }) {
  return <>{blocks(text).map((p, i) => <p key={i}><Rich text={p} /></p>)}</>;
}

function Bullets({ items }: { items: string[] }) {
  return <ul>{items.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ul>;
}

function Grid({ head, widths, long, children }: { head: string[]; widths?: (string | undefined)[]; long?: boolean; children: React.ReactNode }) {
  return (
    // A table taller than about half a page may break across pages; a short one stays whole.
    <div className={long || React.Children.count(children) > 10 ? 'tw long' : 'tw'}>
      <table>
        <thead>
          <tr>{head.map((h, i) => <th key={h} scope="col" style={{ width: widths?.[i] }}>{h}</th>)}</tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

function KeyValues({ rows, meta }: { rows: [string, React.ReactNode][]; meta?: boolean }) {
  return (
    <div className="tw">
      <table className={meta ? 'kv meta' : 'kv'}>
        <tbody>{rows.filter(([, v]) => v).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

function SevCell({ severity }: { severity: Severity }) {
  return <td className={`sev ${sevClass(severity)}`}>{severity.toUpperCase()}</td>;
}

// ------------------------------------------------- derived report structure

const findingId = (code: string) => `finding-${code}`;

function liveCounts(vm: ReportViewModel) {
  const count = SEVERITIES.reduce((n, s) => n + vm.severityTotals[s], 0);
  const breakdown = SEVERITIES.filter((s) => vm.severityTotals[s] > 0)
    .map((s) => `${vm.severityTotals[s]} ${s}`)
    .join(', ');
  return { count, breakdown };
}

function buckets(vm: ReportViewModel): { key: string; title: string; bucket: RoadmapBucketVM }[] {
  const std = (['P0', 'P1', 'P2'] as const).map((key) => ({
    key,
    title: `${key} - ${vm.roadmap[key].label ?? T.bucketTitles[key]}`,
    bucket: vm.roadmap[key],
  }));
  const extra = (vm.roadmap.extra ?? []).map((b) => ({
    key: b.priority,
    title: b.label === b.priority ? b.priority : `${b.priority} - ${b.label}`,
    bucket: b,
  }));
  return [...std, ...extra].filter((b) => b.bucket.items.length > 0);
}

interface Entry { id: string; level: 1 | 2; title: string }

/** Every heading in order. Empty blocks are left out and later ones renumber. */
function outline(vm: ReportViewModel): { entries: Entry[]; title: Record<string, string>; number: Record<string, string> } {
  const S = T.sections;
  const n = vm.narrative;
  const entries: Entry[] = [
    { id: 'docControl', level: 1, title: S.docControl },
    { id: 'toc', level: 1, title: S.toc },
  ];
  const number: Record<string, string> = {};
  let chapter = 1; // Document Control is section 1
  const add = (id: keyof typeof S, subs: [keyof typeof S, boolean][] = []) => {
    chapter += 1;
    number[id] = String(chapter);
    entries.push({ id, level: 1, title: `${chapter}. ${S[id]}` });
    let k = 0;
    for (const [sub, show] of subs) {
      if (!show) continue;
      k += 1;
      entries.push({ id: sub, level: 2, title: `${chapter}.${k} ${S[sub]}` });
    }
  };
  add('exec', [
    ['rootCauses', blocks(n.rootCauses).length > 0],
    ['consequences', lines(n.businessConsequences).length > 0],
    ['distribution', true],
    ['recommendations', lines(n.strategicRecommendations).length > 0],
  ]);
  add('scope', [
    ['targets', vm.scope.assets.length > 0],
    ['approach', true],
    ['phases', vm.methodology.phases.length > 0],
    ['exclusions', vm.scope.exclusions.length + vm.scope.constraints.length > 0],
    ['tools', vm.methodology.tools.length > 0],
  ]);
  add('risk', [['bands', true], ['lifecycle', true]]);
  add('summary');
  if (vm.findings.length) {
    add('detail');
    for (const f of vm.findings) entries.push({ id: findingId(f.code), level: 2, title: `${f.code} ${f.shortTitle || f.title}` });
  }
  if (buckets(vm).length) add('roadmap');
  add('conclusion', [['overall', blocks(n.conclusion).length > 0]]);
  const plain = (id: keyof typeof S, level: 1 | 2) => entries.push({ id, level, title: S[id] });
  plain('appendixA', 1);
  (['accounts', 'handling', 'glossary', 'owasp', 'references'] as const).forEach((id) => plain(id, 2));
  plain('appendixB', 1);
  plain('appendixC', 1);
  plain('appendixD', 1);
  plain('retests', 2);
  plain('closure', 2);
  return { entries, title: Object.fromEntries(entries.map((e) => [e.id, e.title])), number };
}

interface Figure { code: string; number: string; caption: string; phase: 'before' | 'after'; roundLabel: string; src?: string; text?: string }

/** Figures numbered in report order: B-1, B-2 for before and A-1, A-2 for after. */
function numberFigures(findings: FindingVM[]): Figure[] {
  const n = { before: 0, after: 0 };
  return findings.flatMap((f) =>
    (['before', 'after'] as const).flatMap((phase) =>
      f.evidence.filter((e) => e.phase === phase).map((e) => {
        n[phase] += 1;
        return { code: f.code, number: `${phase === 'before' ? 'B' : 'A'}-${n[phase]}`, caption: e.caption, phase, roundLabel: e.roundLabel, src: e.src, text: e.text };
      }),
    ),
  );
}

// ------------------------------------------------- running header and footer

const targetLine = (vm: ReportViewModel) => {
  const { targetName, environment } = vm.engagement;
  return targetName.toLowerCase().includes(environment.toLowerCase()) ? targetName : `${targetName} (${environment})`;
};

/** Who issues the report: its name, header brand and logo; null for no company. */
type IssuerView = { name: string; brand: string; logo?: string } | null;
function issuerOf(vm: ReportViewModel): IssuerView {
  const i = vm.branding?.issuer;
  if (i === null) return null;
  if (!i) return { name: T.issuerName, brand: T.brand, logo: SWIFTANT_LOGO };
  return {
    name: i.name,
    brand: i.name === T.issuerName ? T.brand : i.name.toUpperCase(),
    logo: i.logo === 'builtin' ? SWIFTANT_LOGO : i.logo,
  };
}
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Boilerplate names the issuer: with no company, it names "the assessor" instead. */
function say(vm: ReportViewModel, text: string): string {
  const i = issuerOf(vm);
  if (i && i.name === T.issuerName) return text;
  const full = i ? i.name : T.noIssuerParty;
  const short = i ? i.name : T.noIssuerShort;
  return text.replace(new RegExp(escapeRe(T.issuerName), 'g'), full).replace(new RegExp(escapeRe(T.issuerShort), 'g'), short);
}
/** The foot-of-page line: the client's own footer, else the built-in notice. */
const footerOf = (vm: ReportViewModel) => say(vm, vm.reportText?.footer ?? T.footerNotice);

// Inline styles: the PDF header and footer are drawn outside the document CSS.
const FONT = 'Aptos,"Segoe UI",Calibri,sans-serif';
const NAVY = '#0a2540';
const SLATE = '#64748b';
const bar = (extra: React.CSSProperties): React.CSSProperties => ({
  display: 'flex', justifyContent: 'space-between', whiteSpace: 'pre', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact', fontFamily: FONT, color: SLATE, lineHeight: '12pt', ...extra,
});
const Gap = () => <span>{'   ·   '}</span>;

function HeaderBar({ vm }: { vm: ReportViewModel }) {
  const issuer = issuerOf(vm);
  return (
    <div style={bar({ fontSize: '8.5pt', borderBottom: '.7pt solid #8eb8e1', paddingBottom: '5pt' })}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {issuer ? (
          <>
            <b style={{ color: NAVY }}>{issuer.brand}</b>
            <Gap />
          </>
        ) : null}
        {targetLine(vm)}
      </span>
      <b style={{ color: NAVY, paddingLeft: '12pt' }}>{`${vm.round.label}  ·  ${longDate(vm.round.reportDate)}`}</b>
    </div>
  );
}

function FooterBar({ vm, pages }: { vm: ReportViewModel; pages?: React.ReactNode }) {
  return (
    <div style={bar({ fontSize: '8pt', borderTop: '.7pt solid #8eb8e1', paddingTop: '4pt' })}>
      <span>
        <b style={{ color: '#c96161' }}>{vm.classification.toUpperCase()}</b>
        <Gap />
        <i>{footerOf(vm)}</i>
      </span>
      {pages}
    </div>
  );
}

/** A CSS string literal: quotes, backslashes and "<" escaped, so text cannot leave the string or the style element. */
const cssText = (text: string, max = 0) => {
  const t = text.replace(/[ \t\r\n]+/g, ' ');
  const cut = max && t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
  return `"${cut.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/</g, '\\3C ')}"`;
};

/**
 * The printed page: Letter, with the running header and footer drawn in the
 * page margins. The cover and back cover are full-bleed pages without them.
 */
export function swiftantPageCss(vm: ReportViewModel): string {
  const box = `font-family:${FONT};font-size:7pt;line-height:1.2;color:${SLATE};`;
  const top = `${box}vertical-align:bottom;padding-bottom:7pt;margin-bottom:13pt;border-bottom:.6pt solid #cfdceb;white-space:nowrap;`;
  const bottom = `${box}vertical-align:top;padding-top:7pt;margin-top:12pt;border-top:.6pt solid #cfdceb;white-space:nowrap;`;
  const none = '@top-left{content:none}@top-center{content:none}@top-right{content:none}@bottom-left{content:none}@bottom-center{content:none}@bottom-right{content:none}';
  const issuer = issuerOf(vm);
  return `@page{size:8.5in 11in;margin:.8in .75in .78in .75in;
@top-left{content:${issuer ? cssText(issuer.brand) : '""'};${top}font-weight:700;letter-spacing:.9pt;color:${NAVY};width:22%}
@top-center{content:${cssText(targetLine(vm), 64)};${top}}
@top-right{content:${cssText(`${vm.round.label}\u00a0\u00a0·\u00a0\u00a0${longDate(vm.round.reportDate)}`)};${top}font-weight:700;color:${NAVY};width:22%}
@bottom-left{content:${cssText(vm.classification.toUpperCase())};${bottom}font-weight:700;letter-spacing:.9pt;color:#b84a4a;width:22%}
@bottom-center{content:${cssText(footerOf(vm), 90)};${bottom}font-style:italic}
@bottom-right{content:${cssText(`${T.page}\u00a0`)} counter(page) ${cssText(`\u00a0${T.of}\u00a0`)} counter(pages);${bottom}color:${NAVY};width:22%}}
@page :first{margin:0;${none}}
@page bleed{margin:0;${none}}`;
}

/** One chapter: starts on a new page in print, one sheet on screen. */
function Sheet({ vm, name, className, children }: { vm: ReportViewModel; name: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`page ${className ?? ''}`} data-page={name}>
      <div className="run top"><HeaderBar vm={vm} /></div>
      {children}
      <div className="run bottom"><FooterBar vm={vm} /></div>
    </section>
  );
}

// ------------------------------------------------------------------- report

export function SwiftAntReport({ vm, tocPages, look = 'swiftant' }: { vm: ReportViewModel; tocPages?: Record<string, number>; look?: ReportTemplateId }) {
  const plan = outline(vm);
  const figures = numberFigures(vm.findings);
  const H2 = ({ id, next }: { id: string; next?: boolean }) => {
    if (!plan.title[id]) return null;
    if (look === 'swiftant') return <h2 id={id} className={next ? 'next' : undefined}>{plan.title[id]}</h2>;
    return <h2 id={id} className={next ? 'ch next' : 'ch'}><ChapterTitle text={plan.title[id]} look={look} art={next ? undefined : `art-${id}`} /></h2>;
  };
  const H3 = ({ id }: { id: string }) => <h3 id={id} className="sec">{plan.title[id]}</h3>;
  const has = (id: string) => id in plan.title;
  const ctx: Ctx = { vm, H2, H3, has, plan, figures, look };
  const chapters = { exec: <Executive {...ctx} />, scope: <Scope {...ctx} />, risk: <RiskFramework {...ctx} />, summary: <Summary {...ctx} /> };

  return (
    <>
      {look === 'swiftant' ? <Cover vm={vm} /> : <ArtCover vm={vm} look={look} />}
      <DocumentControl {...ctx} />
      <Sheet vm={vm} name="toc">
        <H2 id="toc" />
        {plan.entries.map((e) => (
          <a key={e.id} className={`tr l${e.level}`} href={`#${e.id}`}>
            <span>{e.title}</span>
            <span className="td" />
            <span className="tp">{tocPages?.[e.id] ?? ''}</span>
          </a>
        ))}
      </Sheet>
      {/* The SwiftAnt template runs these chapters on; the others open each on its own page. */}
      {look === 'swiftant'
        ? <Sheet vm={vm} name="body">{chapters.exec}{chapters.scope}{chapters.risk}{chapters.summary}</Sheet>
        : Object.entries(chapters).map(([id, chapter]) => <Sheet key={id} vm={vm} name={id}>{chapter}</Sheet>)}
      {/* The Detailed Findings heading opens the first finding's page, so it is never left alone at the foot of the summary. */}
      {vm.findings.map((f, i) => <Finding key={f.code} f={f} {...ctx} first={i === 0} />)}
      <Closing {...ctx} />
      <AppendixA {...ctx} />
      <AppendixBCD {...ctx} />
      <BackCover vm={vm} look={look} />
    </>
  );
}

interface Ctx {
  vm: ReportViewModel;
  H2: React.FC<{ id: string; next?: boolean }>;
  H3: React.FC<{ id: string }>;
  has: (id: string) => boolean;
  plan: ReturnType<typeof outline>;
  figures: Figure[];
  look: ReportTemplateId;
}

type ArtLook = Exclude<ReportTemplateId, 'swiftant'>;
const ART_BLUE = '#1b9ad0';

/** "2. Scope" and "Appendix A - Reference" set as a number or label and a title, with the template's drawing. */
function ChapterTitle({ text, look, art }: { text: string; look: ArtLook; art?: string }) {
  const numbered = /^(\d+)\. (.+)$/.exec(text);
  const appendix = /^(Appendix \w) - (.+)$/.exec(text);
  return (
    <>
      {numbered ? <span className="no">{numbered[1]}</span> : null}
      {appendix ? <span className="ap">{appendix[1]}</span> : null}
      {numbered?.[2] ?? appendix?.[2] ?? text}
      {!art ? null : look === 'lines'
        ? <Ribbon className="ch-art" id={art} accent={ART_BLUE} small />
        : <Halftone className="ch-art" from={ART_BLUE} to="#0a2540" patch />}
    </>
  );
}

/** Concentric arcs that echo the logo's swoosh: decoration on the cover and back cover. */
function Arcs({ className, stroke, accent }: { className: string; stroke: string; accent: string }) {
  const radii = [70, 120, 170, 220, 270, 320];
  return (
    <svg className={className} viewBox="0 0 340 340" aria-hidden="true">
      {radii.map((r, i) => (
        <circle key={r} cx="340" cy="0" r={r} fill="none" stroke={i === 2 ? accent : stroke} strokeWidth={i === 2 ? 2.2 : 1} />
      ))}
      <circle cx="340" cy="0" r="40" fill={stroke} />
    </svg>
  );
}

/** Long target names step down in size so the cover never spills onto a second page. */
const fitSize = (text: string, sizes: [number, number][], base: number) => sizes.find(([len]) => text.length > len)?.[1] ?? base;

/** The window, short: what both dates share is said once ("12 – 23 January 2026"). A line only breaks after the dash. */
function shortSpan(from: string, to: string): string {
  const [a, b] = [longDate(from), longDate(to)];
  const [x, y] = [a.split(' '), b.split(' ')];
  if (!a || !b || a === b) return span(from, to);
  const start = x[2] !== y[2] ? x : x[1] !== y[1] ? x.slice(0, 2) : x.slice(0, 1);
  return `${start.join('\u00a0')}\u00a0– ${y.join('\u00a0')}`;
}

/** Three waves that lead from the white page into the navy part of the cover; the last one joins it. */
function Waves() {
  return (
    <svg className="cv-waves" viewBox="0 0 612 150" preserveAspectRatio="none" aria-hidden="true">
      <path className="w1" d="M0 78C110 20 210 12 330 56S530 84 612 8V150H0Z" />
      <path className="w2" d="M0 98C120 44 220 40 340 82S540 108 612 42V150H0Z" />
      <path className="w3" d="M0 122C130 72 230 72 350 108S550 128 612 78V150H0Z" />
    </svg>
  );
}

/** What every cover states: the line under the target, and the labelled facts that have a value. */
function coverFacts(vm: ReportViewModel): { sub: string; facts: [string, string][] } {
  const e = vm.engagement;
  const D = T.docControl;
  const sub = [e.platformOperator ? fill(T.coverOperator, { operator: e.platformOperator }) : '', e.environment].filter(Boolean).join('  ·  ');
  const facts: [string, string][] = [
    [D.client, e.clientName],
    [D.version, vm.round.label],
    [D.date, longDate(vm.round.reportDate)],
    [D.window, shortSpan(e.windowStart, e.windowEnd)],
    [T.coverReferenceLabel, e.clientReference ?? ''],
    [D.preparedBy, e.preparedBy ?? ''],
  ];
  return { sub, facts: facts.filter(([, v]) => v) };
}

const FactGrid = ({ facts }: { facts: [string, string][] }) => (
  <div className="cv-grid">{facts.map(([k, v]) => <div key={k}><i>{k}</i><b>{v}</b></div>)}</div>
);

const CoverFoot = ({ vm }: { vm: ReportViewModel }) => (
  <div className="cv-foot">
    <b>{vm.classification.toUpperCase()}</b>
    <span>{footerOf(vm)}</span>
  </div>
);

function ClientMark({ vm }: { vm: ReportViewModel }) {
  if (!vm.branding?.clientLogo) return null;
  return (
    <div className="cv-client">
      <i>{T.coverPreparedFor}</i>
      <span><img src={vm.branding.clientLogo} alt={vm.engagement.clientName} /></span>
    </div>
  );
}

/** Cover of the Fine Lines and Halftone templates. A client's accent colour tints the drawing. */
function ArtCover({ vm, look }: { vm: ReportViewModel; look: ArtLook }) {
  const e = vm.engagement;
  const { sub, facts } = coverFacts(vm);
  const accent = vm.branding?.accent ?? ART_BLUE;
  const lines = look === 'lines';
  const size = fitSize(e.targetName, lines ? [[90, 13], [60, 15]] : [[90, 12], [60, 14]], 18);
  return (
    <section className="page bleed cover-page" data-page="cover">
      <div className="cv nc">
        {lines ? null : <Halftone className="nc-art" from={accent} to="#0a2540" />}
        <div className="nc-top"><IssuerMark vm={vm} variant="cv" /><ClientMark vm={vm} /></div>
        <div className="nc-main">
          <h1>{T.coverTitlePlain.map((l) => <span key={l}>{l}</span>)}</h1>
          <div className="cv-target" style={{ fontSize: `${size}pt` }}>{e.targetName}</div>
          {sub ? <div className="cv-sub">{sub}</div> : null}
        </div>
        {lines ? <Ribbon className="nc-art" id="art-cover" accent={accent} /> : null}
        <FactGrid facts={facts} />
        <CoverFoot vm={vm} />
      </div>
    </section>
  );
}

/** White page with the title and target; the report's facts on navy below the waves. */
function Cover({ vm }: { vm: ReportViewModel }) {
  const e = vm.engagement;
  const { sub, facts } = coverFacts(vm);
  const b = vm.branding;
  return (
    // A client's accent colour replaces the sky accent on its cover.
    <section className="page bleed cover-page" data-page="cover" style={b?.accent ? ({ '--sky': b.accent } as React.CSSProperties) : undefined}>
      <div className="cv">
        <Arcs className="cv-art" stroke="#e6eef8" accent={b?.accent ?? '#8eb8e1'} />
        <IssuerMark vm={vm} variant="cv" />
        <ClientMark vm={vm} />
        <div className="cv-main">
          <div className="cv-eyebrow">{T.coverEyebrow}</div>
          <h1>
            {T.coverTitle.map((l) => <span key={l}>{l}</span>)}
            <span className="accent">{T.coverTitleAccent}</span>
          </h1>
          <div className="cv-target" style={{ fontSize: `${fitSize(e.targetName, [[90, 13], [60, 15]], 19)}pt` }}>{e.targetName}</div>
          {sub ? <div className="cv-sub">{sub}</div> : null}
        </div>
        <Waves />
        <div className="cv-panel">
          <FactGrid facts={facts} />
          <CoverFoot vm={vm} />
        </div>
      </div>
    </section>
  );
}

/**
 * The issuer on a cover: its logo, its name when its logo was deleted, or an
 * empty block of the same height when the report carries no company.
 */
function IssuerMark({ vm, variant }: { vm: ReportViewModel; variant: 'cv' | 'bk' }) {
  const issuer = issuerOf(vm);
  if (!issuer) return <div className={`${variant}-logo-none`} />;
  if (!issuer.logo) return <div className={`${variant}-wordmark`}>{issuer.name}</div>;
  return variant === 'cv'
    ? <img className="cv-logo" src={issuer.logo} alt={issuer.name} />
    : <div className="bk-logo"><img src={issuer.logo} alt={issuer.name} /></div>;
}

function BackCover({ vm, look }: { vm: ReportViewModel; look: ReportTemplateId }) {
  const e = vm.engagement;
  const D = T.docControl;
  const title = /vapt|report/i.test(e.title) ? e.title : fill(D.titleValue, { title: e.title });
  const meta: [string, string][] = [
    [D.version, vm.round.label],
    [D.date, longDate(vm.round.reportDate)],
    [T.coverReferenceLabel, e.clientReference ?? ''],
    [D.classification, vm.classification.toUpperCase()],
  ];
  return (
    <section className="page bleed back-page" data-page="back">
      <div className={look === 'swiftant' ? 'bk' : 'bk nb'}>
        {look === 'swiftant' ? <Arcs className="bk-art" stroke="#16365e" accent="#3d6fa6" /> : null}
        {look === 'halftone' ? <Halftone className="nc-art" from="#1a6fa3" to="#15395f" /> : null}
        <IssuerMark vm={vm} variant="bk" />
        {look === 'lines' ? <Ribbon className="nc-art" id="art-back" accent={ART_BLUE} /> : null}
        <div className="bk-main">
          <div className="bk-eyebrow">{T.backEyebrow}</div>
          <div className="bk-title" style={{ fontSize: `${fitSize(title, [[90, 16], [55, 19]], 23)}pt` }}>{title}</div>
          <p>{say(vm, vm.reportText?.distribution ?? T.distribution)}</p>
        </div>
        <div className="bk-meta">
          {meta.filter(([, v]) => v).map(([k, v]) => <div key={k}><i>{k}</i><b>{v}</b></div>)}
        </div>
        <div className="bk-foot">
          <span>{e.preparedBy ? fill(T.backPrepared, { by: e.preparedBy }) : issuerOf(vm)?.brand ?? ''}</span>
          <span>{footerOf(vm)}</span>
        </div>
      </div>
    </section>
  );
}

function DocumentControl({ vm, H2 }: Ctx) {
  const e = vm.engagement;
  const D = T.docControl;
  const live = liveCounts(vm);
  const isProd = /prod/i.test(e.environment);
  const title = /vapt|report/i.test(e.title) ? e.title : fill(D.titleValue, { title: e.title });
  const history = vm.versionHistory;
  const c = vm.correctionChanges;
  const F = labels.report.correctionFields as Record<string, string>;
  const names = (keys: string[]) => keys.map((k) => F[k] ?? k).join(', ');
  const reportLevel = c ? [...c.narrative, ...(c.roadmapChanged ? ['roadmap'] : [])] : [];
  return (
    <Sheet vm={vm} name="document-control">
      <H2 id="docControl" />
      <KeyValues
        rows={[
          [D.title, title],
          [D.version, vm.round.label],
          [D.date, longDate(vm.round.reportDate)],
          [D.client, e.clientName],
          [D.operator, e.platformOperator],
          [D.preparedBy, e.preparedBy],
          [D.build, vm.round.testedAppVersion],
          [D.window, span(e.windowStart, e.windowEnd)],
          [D.target, isProd ? '' : fill(D.targetNonProd, { environment: e.environment })],
          [D.testCases, e.testCasesExecuted > 0 ? fill(D.testCasesValue, { count: e.testCasesExecuted, phases: e.phaseCount }) : ''],
          [D.findings, live.count > 0 ? fill(D.findingsValue, live) : ''],
          [D.approach, e.approach],
          [D.environment, e.environment],
          [D.frameworks, e.frameworks.join(' - ')],
          [D.classification, vm.classification.toUpperCase()],
        ]}
        meta
      />
      {history.length > 1 ? (
        <>
          <h3 className="sec">{T.versionHistory}</h3>
          <Grid head={T.versionHead} widths={['14%', '24%', '20%', undefined]}>
            {history.map((r) => (
              <tr key={r.label}><td>{r.label}</td><td>{longDate(r.date)}</td><td>{r.build}</td><td>{r.summary}</td></tr>
            ))}
          </Grid>
        </>
      ) : null}
      {c ? (
        <>
          <h3 className="sec">{T.corrections}</h3>
          <p>{fill(T.correctionsIntro, { source: c.sourceLabel })}</p>
          <Grid head={T.correctionsHead} widths={['40%', '30%', undefined]} long>
            {reportLevel.length ? <tr><td>{T.correctionsReport}</td><td>{names(reportLevel)}</td><td /></tr> : null}
            {c.findings.map((f) => <tr key={f.code}><td>{`${f.code} ${f.title}`}</td><td>{names(f.fields)}</td><td>{f.note ?? ''}</td></tr>)}
          </Grid>
        </>
      ) : null}
      <p className="small"><b>{T.distributionLabel}</b>{' '}{say(vm, vm.reportText?.distribution ?? T.distribution)}</p>
      <p className="small"><b>{T.retentionLabel}</b>{' '}{say(vm, vm.reportText?.retention ?? T.retention)}</p>
      {vm.reportText?.disclaimer ? <p className="small"><b>{T.disclaimerLabel}</b>{' '}{say(vm, vm.reportText.disclaimer)}</p> : null}
    </Sheet>
  );
}

function Executive({ vm, H2, H3, has, plan, look }: Ctx) {
  const n = vm.narrative;
  const rating = (n.riskRating ?? '').toUpperCase();
  return (
    <>
      <H2 id="exec" />
      <Paras text={n.executiveSummary} />
      {n.riskPostureText.trim() ? (
        <div className="risk">
          <b>{rating ? `${T.posture} - ${rating}` : T.posture}</b>
          {blocks(n.riskPostureText).map((p, i) => <div key={i}><Rich text={p} /></div>)}
        </div>
      ) : null}
      {has('rootCauses') ? (
        <>
          <H3 id="rootCauses" />
          {rootCauses(n.rootCauses).map((c, i) => (
            <div key={i} className="card">
              {c.title ? <b className="head"><Rich text={c.title} /></b> : null}
              <Rich text={c.text} />
            </div>
          ))}
        </>
      ) : null}
      {has('consequences') ? (
        <>
          <H3 id="consequences" />
          <p>{T.consequencesIntro}</p>
          <Bullets items={lines(n.businessConsequences)} />
        </>
      ) : null}
      <H3 id="distribution" />
      {look === 'lines' && liveCounts(vm).count > 0 ? (
        <div className="sbar">
          {SEVERITIES.filter((s) => vm.severityTotals[s] > 0).map((s) => <span key={s} className={sevClass(s)} style={{ flexGrow: vm.severityTotals[s] }} />)}
        </div>
      ) : null}
      <div className="dist">
        {SEVERITIES.map((s) => <div key={s} className={vm.severityTotals[s] ? sevClass(s) : `${sevClass(s)} zero`}><b>{vm.severityTotals[s]}</b>{s.toUpperCase()}</div>)}
      </div>
      <p>{fill(T.distributionNote, { round: vm.round.label, risk: plan.number.risk })}</p>
      {has('recommendations') ? (
        <>
          <H3 id="recommendations" />
          <ol>{lines(n.strategicRecommendations).map((x, i) => <li key={i}><Rich text={x} /></li>)}</ol>
        </>
      ) : null}
    </>
  );
}

function Scope({ vm, H2, H3, has, look }: Ctx) {
  const e = vm.engagement;
  const describe = (p: { name: string; description?: string }) =>
    p.description ?? T.phaseDescriptions.find((d) => p.name.toLowerCase().includes(d.match))?.text ?? '';
  const approach = [
    /[.!?]$/.test(e.approach.trim()) ? e.approach.trim() : `${e.approach.trim()}.`,
    e.testCasesExecuted > 0 ? fill(T.approachCases, { count: e.testCasesExecuted, phases: e.phaseCount }) : '',
    e.frameworks.length ? fill(T.approachFrameworks, { frameworks: e.frameworks.join(', ') }) : '',
  ].filter(Boolean).join(' ');
  return (
    <>
      <H2 id="scope" next={look === 'swiftant'} />
      {has('targets') ? (
        <>
          <H3 id="targets" />
          <p>{T.scopeIntro}</p>
          <Grid head={T.scopeHead} widths={['24%', '34%', undefined]}>
            {vm.scope.assets.map((a, i) => (
              <tr key={i}><td>{a.name}</td><td>{a.url ?? ''}</td><td><Rich text={a.stackNotes ?? ''} /></td></tr>
            ))}
          </Grid>
        </>
      ) : null}
      <H3 id="approach" />
      <p>{approach}</p>
      {has('phases') ? (
        <>
          <H3 id="phases" />
          <Grid head={T.phaseHead} widths={['34%', undefined, '18%']}>
            {vm.methodology.phases.map((p, i) => <tr key={i}><td>{p.name}</td><td>{describe(p)}</td><td>{p.status.toUpperCase()}</td></tr>)}
          </Grid>
        </>
      ) : null}
      {has('exclusions') ? (
        <>
          <H3 id="exclusions" />
          <Bullets items={[...vm.scope.exclusions, ...vm.scope.constraints]} />
        </>
      ) : null}
      {has('tools') ? (
        <>
          <H3 id="tools" />
          <Grid head={T.toolHead} widths={['27%', undefined]}>
            {vm.methodology.tools.map((t, i) => <tr key={i}><td>{t.name}</td><td>{t.use}</td></tr>)}
          </Grid>
        </>
      ) : null}
    </>
  );
}

function RiskFramework({ vm, H2, H3, look }: Ctx) {
  return (
    <>
      <H2 id="risk" next={look === 'swiftant'} />
      <p>{T.riskIntro}</p>
      <H3 id="bands" />
      <Grid head={T.bandHead} widths={['20%', '16%', undefined]}>
        {T.bands.map((b) => <tr key={b.severity}><SevCell severity={b.severity as Severity} /><td>{b.range}</td><td>{b.text}</td></tr>)}
      </Grid>
      <H3 id="lifecycle" />
      <Grid head={T.statusHead} widths={['26%', undefined]}>
        {T.statuses.map(([s, meaning]) => <tr key={s}><td>{s}</td><td>{say(vm, meaning)}</td></tr>)}
      </Grid>
    </>
  );
}

function Summary({ vm, H2, look }: Ctx) {
  const live = liveCounts(vm);
  return (
    <>
      <H2 id="summary" next={look === 'swiftant'} />
      <p>{fill(live.count ? T.summaryText : T.summaryNoFindings, { ...live, round: vm.round.label })}</p>
      {vm.findings.length ? (
        <>
          <p className="small">{T.summaryOrder}</p>
          <Grid head={T.summaryHead} widths={['13%', '13%', '8%', undefined, '9%', '17%']} long>
            {vm.findings.map((f) => (
              <tr key={f.code}>
                <td className="nw"><a href={`#${findingId(f.code)}`}>{f.code}</a></td>
                <SevCell severity={f.severity} />
                <td>{f.cvssScore.toFixed(1)}</td>
                <td>{f.title}</td>
                <td>{(f.owaspTop10 ?? '').split(/[:\s]/)[0]}</td>
                <td className={`sev ${verdict(f.status).cls}`}>{f.status.toUpperCase()}</td>
              </tr>
            ))}
          </Grid>
        </>
      ) : null}
    </>
  );
}

function Command({ text }: { text: string }) {
  return (
    <div className="code">
      <div className="dots"><i /><i /><i /><span>{T.finding.command}</span></div>
      <pre>{text}</pre>
    </div>
  );
}

function Finding({ f, vm, figures, H2, first, look }: Ctx & { f: FindingVM; first?: boolean }) {
  const L = T.finding;
  const v = verdict(f.status);
  const headClass = f.status === 'Closed' ? 'k-pass' : sevClass(f.severity);
  const score = `${L.cvss} ${f.cvssScore.toFixed(1)}`;
  const own = figures.filter((x) => x.code === f.code);
  const history = f.statusHistory ?? [];
  const results = ([[L.expected, f.expectedResult], [L.actual, f.actualResult]] as [string, string | undefined][]).filter(([, x]) => x);
  return (
    <Sheet vm={vm} name="finding">
      {first ? <H2 id="detail" /> : null}
      {look === 'swiftant' ? (
        <div id={findingId(f.code)} className={`fhead ${headClass}`}>
          <div className="fbanner"><span className="fid">{f.code}</span><span className="ft">{f.title}</span></div>
          <div className="fsub">
            <span className="pill">{f.severity.toUpperCase()}</span>{' '}
            <b>{score}</b>
            <span className="vec">{`  ·  ${f.cvssVector}`}</span>
            {f.owaspTop10 ? `  ·  ${f.owaspTop10}` : ''}
          </div>
        </div>
      ) : (
        <div id={findingId(f.code)} className={`fx ${headClass}`}>
          {look === 'halftone' ? <Halftone className="fx-art" from="#175079" to="#10355a" patch /> : null}
          <div className="fx-main">
            <span className="fid">{f.code}</span>
            <span className="ft">{f.title}</span>
            <div className="fsub">
              <span className="pill">{f.severity.toUpperCase()}</span>{' '}
              <span className="vec">{f.cvssVector}</span>
              {f.owaspTop10 ? `  ·  ${f.owaspTop10}` : ''}
            </div>
          </div>
          <div className="fx-score"><b>{f.cvssScore.toFixed(1)}</b><i>{L.cvss}</i></div>
        </div>
      )}
      <KeyValues
        meta
        rows={[
          [L.status, <><span className={`mark ${v.cls}`}>{v.mark}</span>{f.status.toUpperCase()}</>],
          [L.owaspApi, f.owaspApi],
          [L.cwe, f.cweIds?.join(', ')],
          [L.asset, f.affectedAsset],
          [L.related, f.relatedCodes?.join(', ')],
          [L.reference, vm.engagement.clientReference],
        ]}
      />
      {f.description.length ? <><h3>{L.description}</h3>{f.description.map((p, i) => <p key={i}><Rich text={p} /></p>)}</> : null}
      {f.businessImpact?.length ? <><h3>{L.impact}</h3><Bullets items={f.businessImpact} /></> : null}
      {f.steps.length ? (
        <>
          <h3>{L.steps}</h3>
          <ol className="steps">
            {f.steps.map((s, i) => <li key={i}><p><Rich text={s.text} /></p>{s.command ? <Command text={s.command} /> : null}</li>)}
          </ol>
        </>
      ) : null}
      {/* Short results stand side by side in the newer looks; long ones stay full width so they can be read. */}
      <div className={look !== 'swiftant' && results.length === 2 && results.every(([, x]) => x!.length < 400) ? 'results' : undefined}>
        {results.map(([k, x]) => <div key={k} className="card"><b className="head">{k}</b><Rich text={x!} /></div>)}
      </div>
      {history.length > 1 ? (
        <>
          <h3>{L.retest}</h3>
          <Grid head={L.retestHead} widths={['14%', '24%', '24%', undefined]}>
            {history.map((h) => (
              <tr key={h.roundLabel}>
                <td>{h.roundLabel}</td><td>{longDate(h.date)}</td>
                <td className={`sev ${verdict(h.status).cls}`}>{h.status.toUpperCase()}</td><td>{h.reason ?? ''}</td>
              </tr>
            ))}
          </Grid>
        </>
      ) : null}
      {f.roundNote ? <div className="card"><b className="head">{fill(L.note, { round: vm.round.label })}</b><Rich text={f.roundNote} /></div> : null}
      {own.length ? (
        <>
          <h3>{L.evidence}</h3>
          <Paras text={f.evidenceIntro} />
          {own.map((x) => (
            <figure key={x.number}>
              {x.src ? <img src={x.src} alt={x.caption} /> : null}
              {x.text ? <pre>{x.text}</pre> : null}
              <figcaption>{`${L.figure} ${x.number}: `}<Rich text={x.caption} /></figcaption>
            </figure>
          ))}
        </>
      ) : null}
      {f.remediation.length ? (
        <>
          <h3>{L.remediation}</h3>
          <ul className="rem">
            {f.remediation.map((r, i) => <li key={i}><span className={`tag ${r.priority}`}>{T.priorities[r.priority]}</span><Rich text={r.text} /></li>)}
          </ul>
        </>
      ) : null}
    </Sheet>
  );
}

function Closing({ vm, H2, H3, has }: Ctx) {
  return (
    <Sheet vm={vm} name="roadmap">
      {has('roadmap') ? (
        <>
          <H2 id="roadmap" />
          <p>{T.roadmapIntro}</p>
          {buckets(vm).map((b, i) => (
            <div key={b.key} className={`bucket b${Math.min(i, 3)}`}>
              <div className="bh">
                <b>{b.title}</b>
                {b.bucket.timeline ? `  ·  ${fill(T.timeline, { timeline: b.bucket.timeline })}` : ''}
              </div>
              <table>
                <tbody>
                  {b.bucket.items.map((it, k) => (
                    <tr key={k}><td>{(it.findingCodes ?? [it.findingCode]).join(', ')}</td><td><Rich text={it.actionText} /></td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </>
      ) : null}
      <H2 id="conclusion" next={has('roadmap')} />
      {has('overall') ? <><H3 id="overall" /><Paras text={vm.narrative.conclusion} /></> : null}
      <p className="small" style={{ marginTop: '20pt' }}>
        {fill(T.signOff, { version: vm.round.label, date: longDate(vm.round.reportDate), reference: vm.engagement.clientReference || T.none })}
      </p>
    </Sheet>
  );
}

function Coverage({ categories, untested, findings, pick }: { categories: string[]; untested: string[]; findings: FindingVM[]; pick: (f: FindingVM) => string | undefined }) {
  const codeOf = (s?: string) => (s ?? '').split(/[:\s]/)[0];
  return (
    <Grid head={T.coverageHead} widths={['46%', '20%', undefined]} long>
      {categories.map((c) => {
        // Findings are in severity order, so the first hit carries the highest severity.
        const hits = findings.filter((f) => codeOf(pick(f)) === codeOf(c));
        return (
          <tr key={c}>
            <td>{c}</td>
            {hits.length ? <SevCell severity={hits[0].severity} /> : <td>{T.none}</td>}
            <td>{hits.length ? hits.map((f) => f.code).join(', ') : untested.some((u) => codeOf(u) === codeOf(c)) ? T.coverageNotTested : T.coverageNone}</td>
          </tr>
        );
      })}
    </Grid>
  );
}

function AppendixA({ vm, H2, H3 }: Ctx) {
  const glossary = vm.glossary.length ? vm.glossary : T.glossary;
  const references = vm.references.length ? vm.references : T.references;
  return (
    <Sheet vm={vm} name="appendix-a">
      <H2 id="appendixA" />
      <H3 id="accounts" />
      {vm.testAccounts.length ? (
        <Grid head={T.accountHead} widths={['24%', '20%', '28%', undefined]} long>
          {vm.testAccounts.map((a, i) => <tr key={i}><td>{a.role}</td><td>{a.tenant ?? ''}</td><td>{a.maskedIdentifier}</td><td>{a.notes ?? ''}</td></tr>)}
        </Grid>
      ) : <p>{reportText.appendixA.testAccountsEmpty}</p>}
      <H3 id="handling" />
      <p>{T.handling}</p>
      <H3 id="glossary" />
      <Grid head={T.glossaryHead} widths={['26%', undefined]} long>
        {glossary.map((g) => <tr key={g.term}><td>{g.term}</td><td>{g.definition}</td></tr>)}
      </Grid>
      <H3 id="owasp" />
      <h4>{T.owaspTop10}</h4>
      <Coverage categories={vm.owaspCoverage.map((r) => r.code)} untested={vm.owaspCoverage.filter((r) => r.state === 'not-tested').map((r) => r.code)} findings={vm.findings} pick={(f) => f.owaspTop10} />
      <h4>{T.owaspApi}</h4>
      <Coverage categories={T.apiCategories} untested={vm.owaspApiNotTested ?? []} findings={vm.findings} pick={(f) => f.owaspApi} />
      <H3 id="references" />
      <Bullets items={references.map((r) => `${r.label} - ${r.url}`)} />
    </Sheet>
  );
}

function AppendixBCD({ vm, H2, H3, figures }: Ctx) {
  const dates = new Map(vm.versionHistory.map((r) => [r.label, r.date]));
  const retests = vm.appendixD.statusByRound.flatMap((row) =>
    row.statuses
      .filter((s) => s.status === 'Closed' || s.status === 'Retest Failed')
      .map((s) => ({ ...s, status: s.status as Status, code: row.code, title: row.title })),
  );
  const open = vm.findings.filter((f) => LIVE.includes(f.status));
  return (
    <Sheet vm={vm} name="appendix-b">
      <H2 id="appendixB" />
      {vm.incidents.length ? (
        <Grid head={T.incidentHead} widths={['22%', undefined, '26%']} long>
          {vm.incidents.map((x, i) => <tr key={i}><td>{longDate(x.date)}</td><td>{x.description}</td><td>{x.cleanupStatus}</td></tr>)}
        </Grid>
      ) : <p>{reportText.appendixB.empty}</p>}
      <H2 id="appendixC" next />
      <p>{figures.length ? T.registerIntro : T.registerEmpty}</p>
      {figures.length ? (
        <Grid head={T.registerHead} widths={['14%', '22%', undefined, '14%']} long>
          {figures.map((x) => (
            <tr key={x.number}>
              <td>{x.code}</td>
              <td>{fill(T.figureShort, { number: x.number, phase: T.phases[x.phase] })}</td>
              <td><Rich text={x.caption} /></td>
              <td>{x.roundLabel}</td>
            </tr>
          ))}
        </Grid>
      ) : null}
      <H2 id="appendixD" next />
      <p>{say(vm, vm.reportText?.closure ?? T.closureIntro)}</p>
      <H3 id="retests" />
      {retests.length ? (
        <Grid head={T.retestHead} widths={[undefined, '22%', '22%', '14%']} long>
          {retests.map((r) => (
            <tr key={`${r.code}-${r.roundLabel}`}>
              <td>{`${r.code} ${r.title}`}</td><td>{longDate(dates.get(r.roundLabel) ?? '')}</td>
              <td className={`sev ${verdict(r.status).cls}`}>{r.status.toUpperCase()}</td><td>{r.roundLabel}</td>
            </tr>
          ))}
        </Grid>
      ) : <p>{T.retestNone}</p>}
      <H3 id="closure" />
      {open.length ? <Bullets items={open.map((f) => `${f.code} - ${f.severity}: ${f.closureCriterion || T.closureDefault}`)} /> : <p>{T.closureNone}</p>}
    </Sheet>
  );
}
