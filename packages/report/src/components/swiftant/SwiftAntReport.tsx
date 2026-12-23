import * as React from 'react';
import type { FindingVM, ReportViewModel, RoadmapBucketVM, Severity, Status } from '@vapt/shared';
import { labels, reportText, swiftantReport as T } from '@vapt/content';
import { SWIFTANT_LOGO } from './logo';

/**
 * The SwiftAnt VAPT report: same sections, order and look as the report
 * SwiftAnt issues by hand, filled from the round. Counts, figure numbers,
 * coverage tables and the evidence register are derived here.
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
    <div className={long ? 'tw long' : 'tw'}>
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

interface Figure { code: string; number: string; caption: string; phase: 'before' | 'after'; roundLabel: string; src?: string }

/** Figures numbered in report order: B-1, B-2 for before and A-1, A-2 for after. */
function numberFigures(findings: FindingVM[]): Figure[] {
  const n = { before: 0, after: 0 };
  return findings.flatMap((f) =>
    (['before', 'after'] as const).flatMap((phase) =>
      f.evidence.filter((e) => e.phase === phase).map((e) => {
        n[phase] += 1;
        return { code: f.code, number: `${phase === 'before' ? 'B' : 'A'}-${n[phase]}`, caption: e.caption, phase, roundLabel: e.roundLabel, src: e.src };
      }),
    ),
  );
}

// ------------------------------------------------- running header and footer

const targetLine = (vm: ReportViewModel) => {
  const { targetName, environment } = vm.engagement;
  return targetName.toLowerCase().includes(environment.toLowerCase()) ? targetName : `${targetName} (${environment})`;
};

// Inline styles: the PDF header and footer are drawn outside the document CSS.
const FONT = 'Aptos,"Segoe UI",Calibri,sans-serif';
const NAVY = '#0a2540';
const SLATE = '#64748b';
const bar = (extra: React.CSSProperties): React.CSSProperties => ({
  display: 'flex', justifyContent: 'space-between', whiteSpace: 'pre', WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact', fontFamily: FONT, color: SLATE, lineHeight: '12pt', ...extra,
});
const Gap = () => <span>{'   ·   '}</span>;

function HeaderBar({ vm }: { vm: ReportViewModel }) {
  return (
    <div style={bar({ fontSize: '8.5pt', borderBottom: '.7pt solid #8eb8e1', paddingBottom: '5pt' })}>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
        <b style={{ color: NAVY }}>{T.brand}</b>
        <Gap />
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
        <i>{T.footerNotice}</i>
      </span>
      {pages}
    </div>
  );
}

const RESET = '#header,#footer{padding:0 !important}';
const slot = (edge: React.CSSProperties): React.CSSProperties => ({ position: 'absolute', left: '56pt', right: '56pt', ...edge });

export function swiftantHeader(vm: ReportViewModel) {
  return (
    <>
      <style>{RESET}</style>
      <div style={slot({ top: '22pt' })}><HeaderBar vm={vm} /></div>
    </>
  );
}

export function swiftantFooter(vm: ReportViewModel) {
  const num = (cls: string) => <b className={cls} style={{ color: NAVY }} />;
  return (
    <div style={slot({ bottom: '22pt' })}>
      <FooterBar vm={vm} pages={<span>{`${T.page} `}{num('pageNumber')}{` ${T.of} `}{num('totalPages')}</span>} />
    </div>
  );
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

export function SwiftAntReport({ vm, tocPages }: { vm: ReportViewModel; tocPages?: Record<string, number> }) {
  const plan = outline(vm);
  const figures = numberFigures(vm.findings);
  const H2 = ({ id, next }: { id: string; next?: boolean }) =>
    plan.title[id] ? <h2 id={id} className={next ? 'next' : undefined}>{plan.title[id]}</h2> : null;
  const H3 = ({ id }: { id: string }) => <h3 id={id} className="sec">{plan.title[id]}</h3>;
  const has = (id: string) => id in plan.title;
  const ctx: Ctx = { vm, H2, H3, has, plan, figures };

  return (
    <>
      <Cover vm={vm} />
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
      <Sheet vm={vm} name="body">
        <Executive {...ctx} />
        <Scope {...ctx} />
        <RiskFramework {...ctx} />
        <Summary {...ctx} />
        <H2 id="detail" next />
      </Sheet>
      {vm.findings.map((f) => <Finding key={f.code} f={f} {...ctx} />)}
      <Closing {...ctx} />
      <AppendixA {...ctx} />
      <AppendixBCD {...ctx} />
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
}

function Cover({ vm }: { vm: ReportViewModel }) {
  const e = vm.engagement;
  const line = [
    e.platformOperator ? fill(T.coverOperator, { operator: e.platformOperator }) : '',
    vm.round.label,
    e.clientReference ? fill(T.coverReference, { reference: e.clientReference }) : '',
  ].filter(Boolean).join(' - ');
  return (
    <Sheet vm={vm} name="cover">
      <div className="cover">
        <img className="logo" src={SWIFTANT_LOGO} alt={T.logoAlt} />
        <h1>
          {T.coverTitle.map((l) => <span key={l}>{l}</span>)}
          <span className="accent">{T.coverTitleAccent}</span>
        </h1>
        <div className="rule" />
        <div className="c1">{e.targetName}</div>
        <div className="c2">{T.coverSubtitle}</div>
        <div className="c3">{line}</div>
      </div>
    </Sheet>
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
          [D.window, `${longDate(e.windowStart)} - ${longDate(e.windowEnd)}`],
          [D.target, isProd ? '' : fill(D.targetNonProd, { environment: e.environment })],
          [D.testCases, e.testCasesExecuted > 0 ? fill(D.testCasesValue, { count: e.testCasesExecuted, phases: e.phaseCount }) : ''],
          [D.findings, live.count > 0 ? fill(D.findingsValue, live) : ''],
          [D.approach, e.approach],
          [D.environment, e.environment],
          [D.frameworks, e.frameworks.join(' - ')],
          [D.classification, vm.classification.toUpperCase()],
        ]}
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
      <p className="small"><b>{T.distributionLabel}</b>{' '}{vm.reportText?.distribution ?? T.distribution}</p>
      <p className="small"><b>{T.retentionLabel}</b>{' '}{vm.reportText?.retention ?? T.retention}</p>
      {vm.reportText?.disclaimer ? <p className="small"><b>{T.disclaimerLabel}</b>{' '}{vm.reportText.disclaimer}</p> : null}
    </Sheet>
  );
}

function Executive({ vm, H2, H3, has, plan }: Ctx) {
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
      <div className="dist">
        {SEVERITIES.map((s) => <div key={s} className={sevClass(s)}><b>{vm.severityTotals[s]}</b>{s.toUpperCase()}</div>)}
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

function Scope({ vm, H2, H3, has }: Ctx) {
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
      <H2 id="scope" next />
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

function RiskFramework({ H2, H3 }: Ctx) {
  return (
    <>
      <H2 id="risk" next />
      <p>{T.riskIntro}</p>
      <H3 id="bands" />
      <Grid head={T.bandHead} widths={['20%', '16%', undefined]}>
        {T.bands.map((b) => <tr key={b.severity}><SevCell severity={b.severity as Severity} /><td>{b.range}</td><td>{b.text}</td></tr>)}
      </Grid>
      <H3 id="lifecycle" />
      <Grid head={T.statusHead} widths={['26%', undefined]}>
        {T.statuses.map(([s, meaning]) => <tr key={s}><td>{s}</td><td>{meaning}</td></tr>)}
      </Grid>
    </>
  );
}

function Summary({ vm, H2 }: Ctx) {
  const live = liveCounts(vm);
  return (
    <>
      <H2 id="summary" next />
      <p>{fill(live.count ? T.summaryText : T.summaryNoFindings, { ...live, round: vm.round.label })}</p>
      {vm.findings.length ? (
        <>
          <p className="small">{T.summaryOrder}</p>
          <Grid head={T.summaryHead} widths={['10%', '18%', '8%', undefined, '10%', '18%']} long>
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

function Finding({ f, vm, figures }: Ctx & { f: FindingVM }) {
  const L = T.finding;
  const v = verdict(f.status);
  const headClass = f.status === 'Closed' ? 'k-pass' : sevClass(f.severity);
  const score = `${L.cvss} ${f.cvssScore.toFixed(1)}`;
  const own = figures.filter((x) => x.code === f.code);
  const history = f.statusHistory ?? [];
  const results = ([[L.expected, f.expectedResult], [L.actual, f.actualResult]] as [string, string | undefined][]).filter(([, x]) => x);
  return (
    <Sheet vm={vm} name="finding">
      <div id={findingId(f.code)} className={`fhead ${headClass}`}>
        <div className="fbanner"><b>{f.code}</b>{`  -  ${f.title}`}</div>
        <div className="fsub">
          <span className="pill">{f.severity.toUpperCase()}</span>{' '}
          <b>{score}</b>
          <span className="vec">{`  ·  ${f.cvssVector}`}</span>
          {f.owaspTop10 ? `  ·  ${f.owaspTop10}` : ''}
        </div>
      </div>
      <KeyValues
        meta
        rows={[
          [L.id, f.code],
          [L.score, score],
          [L.vector, f.cvssVector],
          [L.status, <><span className={`mark ${v.cls}`}>{v.mark}</span>{f.status.toUpperCase()}</>],
          [L.owasp, f.owaspTop10],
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
      {results.map(([k, x]) => <div key={k} className="card"><b className="head">{k}</b><Rich text={x!} /></div>)}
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
      <p>{vm.reportText?.closure ?? T.closureIntro}</p>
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
