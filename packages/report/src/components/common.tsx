import * as React from 'react';
import type { FindingVM, ReportViewModel, RoadmapBucketVM, Severity, Status } from '@security-report/shared';
import { swiftantReport as T } from '@security-report/content';
import { SWIFTANT_LOGO } from './swiftant/logo';

/**
 * What every report template shares: the order and numbering of the sections,
 * figure numbers, the issuer, the running header and footer, and the small
 * text helpers. The templates themselves only decide how it looks.
 */

// ------------------------------------------------------------------ helpers

export const SEVERITIES: Severity[] = ['Critical', 'High', 'Medium', 'Low', 'Informational'];
export const LIVE: Status[] = ['Potential', 'Confirmed', 'Retest Required', 'Retest Failed'];

export function fill(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? String(values[k]) : m));
}

export function longDate(iso: string): string {
  const d = new Date(iso);
  if (!iso || isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** An assessment window; one date when it starts and ends on the same day. */
export const span = (from: string, to: string) => (!from ? '' : !to || to === from ? longDate(from) : `${longDate(from)} - ${longDate(to)}`);

export function sevClass(s: Severity): string {
  return s === 'Informational' ? 'k-info' : `k-${s.toLowerCase()}`;
}

/** Closed is green; statuses that are not a failure are neutral. */
export function verdict(s: Status): { cls: string; mark: string } {
  if (s === 'Closed') return { cls: 'k-pass', mark: '✔' };
  if (LIVE.includes(s)) return { cls: 'k-critical', mark: '✘' };
  return { cls: 'k-na', mark: '–' };
}

/** Inline markup used in report text: **bold** and `code`. React escapes the rest. */
export function Rich({ text }: { text: string }) {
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

export const blocks = (text?: string) => (text ?? '').split(/\r?\n\s*\r?\n/).map((s) => s.trim()).filter(Boolean);
/**
 * One list item per line; a typed bullet or number is dropped, the list draws
 * its own. "1. … 2. … 3. …" typed as one paragraph is split into its items.
 */
export const lines = (text?: string) =>
  (/^\s*1\. /.test(text ?? '') ? text!.replace(/([.;:)])\s+(?=\d{1,2}\. [A-Z])/g, '$1\n') : text ?? '').split(/\r?\n/).map((s) => s.trim().replace(/^(?:[-*•]|\d+[.)])\s+/, '')).filter(Boolean);

/**
 * Root causes, one card each: a block's first line is its title. "Root Cause 1 -
 * Title. Text… Root Cause 2 - …" typed as one paragraph is split the same way.
 */
export function rootCauses(text?: string): { title?: string; text: string }[] {
  return blocks((text ?? '').replace(/\s+(?=Root Cause \d+ ?[-–—:] )/g, '\n\n')).map((b) => {
    const [first, ...rest] = b.split(/\r?\n/);
    if (rest.length) return { title: first, text: rest.join(' ') };
    const m = /^(Root Cause \d+ ?[-–—:] .+?)\.\s+(.+)$/.exec(b);
    return m ? { title: m[1], text: m[2] } : { text: b };
  });
}

export function Paras({ text }: { text?: string }) {
  return <>{blocks(text).map((p, i) => <p key={i}><Rich text={p} /></p>)}</>;
}

export function Bullets({ items }: { items: string[] }) {
  return <ul>{items.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ul>;
}

export function Grid({ head, widths, long, children }: { head: string[]; widths?: (string | undefined)[]; long?: boolean; children: React.ReactNode }) {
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

export function KeyValues({ rows, meta }: { rows: [string, React.ReactNode][]; meta?: boolean }) {
  return (
    <div className="tw">
      <table className={meta ? 'kv meta' : 'kv'}>
        <tbody>{rows.filter(([, v]) => v).map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody>
      </table>
    </div>
  );
}

export function SevCell({ severity }: { severity: Severity }) {
  return <td className={`sev ${sevClass(severity)}`}>{severity.toUpperCase()}</td>;
}

// ------------------------------------------------- derived report structure

export const findingId = (code: string) => `finding-${code}`;

export function liveCounts(vm: ReportViewModel) {
  const count = SEVERITIES.reduce((n, s) => n + vm.severityTotals[s], 0);
  const breakdown = SEVERITIES.filter((s) => vm.severityTotals[s] > 0)
    .map((s) => `${vm.severityTotals[s]} ${s}`)
    .join(', ');
  return { count, breakdown };
}

export function buckets(vm: ReportViewModel): { key: string; title: string; bucket: RoadmapBucketVM }[] {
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

export interface Entry { id: string; level: 1 | 2; title: string }

/** Every heading in order. Empty blocks are left out and later ones renumber. */
export function outline(vm: ReportViewModel): { entries: Entry[]; title: Record<string, string>; number: Record<string, string> } {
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

export interface Figure { code: string; number: string; caption: string; phase: 'before' | 'after'; roundLabel: string; src?: string; text?: string }

/** Figures numbered in report order: B-1, B-2 for before and A-1, A-2 for after. */
export function numberFigures(findings: FindingVM[]): Figure[] {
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

export const targetLine = (vm: ReportViewModel) => {
  const { targetName, environment } = vm.engagement;
  return targetName.toLowerCase().includes(environment.toLowerCase()) ? targetName : `${targetName} (${environment})`;
};

/** Who issues the report: its name, header brand and logo; null for no company. */
type IssuerView = { name: string; brand: string; logo?: string } | null;
export function issuerOf(vm: ReportViewModel): IssuerView {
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
export function say(vm: ReportViewModel, text: string): string {
  const i = issuerOf(vm);
  if (i && i.name === T.issuerName) return text;
  const full = i ? i.name : T.noIssuerParty;
  const short = i ? i.name : T.noIssuerShort;
  return text.replace(new RegExp(escapeRe(T.issuerName), 'g'), full).replace(new RegExp(escapeRe(T.issuerShort), 'g'), short);
}
/** The foot-of-page line: the client's own footer, else the built-in notice. */
export const footerOf = (vm: ReportViewModel) => say(vm, vm.reportText?.footer ?? T.footerNotice);

// Inline styles: the PDF header and footer are drawn outside the document CSS.
const FONT = 'Aptos,"Segoe UI",Calibri,sans-serif';
export const NAVY = '#0a2540';
const SLATE = '#64748b';
const bar = (extra: React.CSSProperties): React.CSSProperties => ({
  display: 'flex', justifyContent: 'space-between', whiteSpace: 'pre', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact', fontFamily: FONT, color: SLATE, lineHeight: '12pt', ...extra,
});
const Gap = () => <span>{'   ·   '}</span>;

export function HeaderBar({ vm }: { vm: ReportViewModel }) {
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

export function FooterBar({ vm, pages }: { vm: ReportViewModel; pages?: React.ReactNode }) {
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
export function Sheet({ vm, name, className, children }: { vm: ReportViewModel; name: string; className?: string; children: React.ReactNode }) {
  return (
    <section className={`page ${className ?? ''}`} data-page={name}>
      <div className="run top"><HeaderBar vm={vm} /></div>
      {children}
      <div className="run bottom"><FooterBar vm={vm} /></div>
    </section>
  );
}

// ---------------------------------------------------- cover building blocks

/** Long target names step down in size so the cover never spills onto a second page. */
export const fitSize = (text: string, sizes: [number, number][], base: number) => sizes.find(([len]) => text.length > len)?.[1] ?? base;

/** The window, short: what both dates share is said once ("12 – 23 January 2026"). A line only breaks after the dash. */
export function shortSpan(from: string, to: string): string {
  const [a, b] = [longDate(from), longDate(to)];
  const [x, y] = [a.split(' '), b.split(' ')];
  if (!a || !b || a === b) return span(from, to);
  const start = x[2] !== y[2] ? x : x[1] !== y[1] ? x.slice(0, 2) : x.slice(0, 1);
  return `${start.join('\u00a0')}\u00a0– ${y.join('\u00a0')}`;
}

/** What every cover states: the line under the target, and the labelled facts that have a value. */
export function coverFacts(vm: ReportViewModel): { sub: string; facts: [string, string][] } {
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

export const FactGrid = ({ facts }: { facts: [string, string][] }) => (
  <div className="cv-grid">{facts.map(([k, v]) => <div key={k}><i>{k}</i><b>{v}</b></div>)}</div>
);

export const CoverFoot = ({ vm }: { vm: ReportViewModel }) => (
  <div className="cv-foot">
    <b>{vm.classification.toUpperCase()}</b>
    <span>{footerOf(vm)}</span>
  </div>
);

export function ClientMark({ vm }: { vm: ReportViewModel }) {
  if (!vm.branding?.clientLogo) return null;
  return (
    <div className="cv-client">
      <i>{T.coverPreparedFor}</i>
      <span><img src={vm.branding.clientLogo} alt={vm.engagement.clientName} /></span>
    </div>
  );
}

/**
 * The issuer on a cover: its logo, its name when its logo was deleted, or an
 * empty block of the same height when the report carries no company.
 */
export function IssuerMark({ vm, variant }: { vm: ReportViewModel; variant: 'cv' | 'bk' }) {
  const issuer = issuerOf(vm);
  if (!issuer) return <div className={`${variant}-logo-none`} />;
  if (!issuer.logo) return <div className={`${variant}-wordmark`}>{issuer.name}</div>;
  return variant === 'cv'
    ? <img className="cv-logo" src={issuer.logo} alt={issuer.name} />
    : <div className="bk-logo"><img src={issuer.logo} alt={issuer.name} /></div>;
}
