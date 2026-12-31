import * as React from 'react';
import type { FindingVM, ReportViewModel, Severity, Status } from '@security-report/shared';
import { parseVector } from '@security-report/shared';
import { labels, reportText, swiftantReport as T } from '@security-report/content';
import {
  Bullets, ClientMark, CoverFoot, FactGrid, IssuerMark, LIVE, Paras, Rich, SEVERITIES, Sheet, blocks, buckets, coverFacts, fill, findingId, fitSize, footerOf, issuerOf, lines, liveCounts, longDate, numberFigures, outline, rootCauses, say, sevClass, span, verdict,
  type Figure,
} from '../common';
import { Dial, Ribbon, Ruler, Sweep } from './art';

/**
 * The Fine Lines report. Every section has its own layout, all built from one
 * idea: thin lines. Chapters open on a pale band, findings read as rows with
 * the label in the left margin, and scores are drawn as ruler ticks.
 */

const L = T.finding;
const X = T.fineLines;
const ACCENT = '#1b9ad0';

interface Ctx { vm: ReportViewModel; plan: ReturnType<typeof outline>; figures: Figure[] }

export function FineLinesReport({ vm, tocPages }: { vm: ReportViewModel; tocPages?: Record<string, number> }) {
  const ctx: Ctx = { vm, plan: outline(vm), figures: numberFigures(vm.findings) };
  return (
    <>
      <Cover vm={vm} />
      <DocumentControl {...ctx} />
      <Contents {...ctx} tocPages={tocPages} />
      <Sheet vm={vm} name="exec"><Executive {...ctx} /></Sheet>
      <Sheet vm={vm} name="scope"><Scope {...ctx} /></Sheet>
      <Sheet vm={vm} name="risk"><RiskFramework {...ctx} /></Sheet>
      <Sheet vm={vm} name="summary"><Summary {...ctx} /></Sheet>
      {vm.findings.map((f, i) => (
        <Sheet key={f.code} vm={vm} name="finding">
          {i === 0 ? <Opener id="detail" {...ctx} /> : null}
          <Finding f={f} {...ctx} />
        </Sheet>
      ))}
      <Closing {...ctx} />
      <AppendixA {...ctx} />
      <AppendixBCD {...ctx} />
      <BackCover vm={vm} />
    </>
  );
}

// ------------------------------------------------------------ building blocks

/** A chapter opens on a pale band: its number, its title and a ribbon of lines. `slim` is for one that follows on the same page. */
function Opener({ id, plan, slim }: Ctx & { id: string; slim?: boolean }) {
  const text = plan.title[id];
  if (!text) return null;
  const m = /^(\d+)\. (.+)$/.exec(text) ?? /^Appendix (\w) - (.+)$/.exec(text);
  const appendix = text.startsWith('Appendix ');
  return (
    <div className={slim ? 'op slim' : 'op'}>
      {slim ? null : <Ribbon className="op-art" id={`art-${id}`} accent={ACCENT} />}
      <h2 id={id}>
        {m ? <span className="op-no">{m[1]}</span> : null}
        <span className="op-tt">{appendix ? <i>{X.appendix}</i> : null}{m?.[2] ?? text}</span>
      </h2>
    </div>
  );
}

/** "2.1 Title" with its number set apart and a line that runs to the margin. */
function Sub({ id, plan }: Ctx & { id: string }) {
  const text = plan.title[id];
  if (!text) return null;
  const m = /^([A-Z\d]+(?:\.\d+)+) (.+)$/.exec(text);
  return <h3 id={id} className="sub">{m ? <span>{m[1]}</span> : null}{m?.[2] ?? text}</h3>;
}

/** Content with its label in the left margin. Built with padding, not a grid, so long text breaks well across pages. */
function Row({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <div className={`rw ${className ?? ''}`}><h3 className="rw-l">{label}</h3>{children}</div>;
}

function Facts({ rows, wide }: { rows: [string, React.ReactNode][]; wide?: string[] }) {
  return (
    <div className="fc">
      {rows.filter(([, v]) => v).map(([k, v]) => <div key={k} className={wide?.includes(k) ? 'w' : undefined}><i>{k}</i><b>{v}</b></div>)}
    </div>
  );
}

function Tbl({ head, widths, long, children }: { head: string[]; widths: (string | undefined)[]; long?: boolean; children: React.ReactNode }) {
  return (
    <div className={long || React.Children.count(children) > 10 ? 'tb long' : 'tb'}>
      <table>
        <thead><tr>{head.map((h, i) => <th key={h} scope="col" style={{ width: widths[i] }}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const State = ({ status }: { status: Status }) => <span className={`st ${verdict(status).cls}`}>{status}</span>;
const Sev = ({ severity }: { severity: Severity }) => <span className={`sv ${sevClass(severity)}`}>{severity}</span>;

/** A command or captured output as a numbered listing. */
function Listing({ text, label }: { text: string; label: string }) {
  return (
    <div className="ls">
      <div className="ls-h">{label}</div>
      <pre>{text.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n').map((l, i) => <span key={i}>{l || ' '}</span>)}</pre>
    </div>
  );
}

// ------------------------------------------------------------- covers, front

function Cover({ vm }: { vm: ReportViewModel }) {
  const e = vm.engagement;
  const { sub, facts } = coverFacts(vm);
  const [light, ...bold] = T.coverTitlePlain;
  return (
    <section className="page bleed cover-page" data-page="cover">
      <div className="cv fl">
        <Sweep className="fl-art" id="art-cover" accent={vm.branding?.accent ?? ACCENT} />
        <div className="fl-top"><IssuerMark vm={vm} variant="cv" /><ClientMark vm={vm} /></div>
        <div className="fl-main">
          <h1><span className="lt">{light}</span>{bold.map((l) => <span key={l}>{l}</span>)}</h1>
          <div className="fl-target">
            <div className="cv-target" style={{ fontSize: `${fitSize(e.targetName, [[90, 12], [60, 13.5]], 16)}pt` }}>{e.targetName}</div>
            {sub ? <div className="cv-sub">{sub}</div> : null}
          </div>
        </div>
        <FactGrid facts={facts} />
        <CoverFoot vm={vm} />
      </div>
    </section>
  );
}

function BackCover({ vm }: { vm: ReportViewModel }) {
  const e = vm.engagement;
  const D = T.docControl;
  const title = reportTitle(vm);
  const facts: [string, string][] = [
    [D.version, vm.round.label],
    [D.date, longDate(vm.round.reportDate)],
    [T.coverReferenceLabel, e.clientReference ?? ''],
    [D.classification, vm.classification.toUpperCase()],
  ];
  return (
    <section className="page bleed back-page" data-page="back">
      <div className="bk fl fb">
        <Sweep className="fl-art" id="art-back" accent={ACCENT} />
        <div className="fb-main">
          <div className="fb-eye">{T.backEyebrow}</div>
          <div className="fb-title" style={{ fontSize: `${fitSize(title, [[90, 15], [55, 18]], 22)}pt` }}>{title}</div>
          <p>{say(vm, vm.reportText?.distribution ?? T.distribution)}</p>
          <FactGrid facts={facts.filter(([, v]) => v)} />
        </div>
        <div className="fb-foot">
          <IssuerMark vm={vm} variant="cv" />
          <div>
            <b>{e.preparedBy ? fill(T.backPrepared, { by: e.preparedBy }) : issuerOf(vm)?.brand ?? ''}</b>
            <span>{footerOf(vm)}</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function reportTitle(vm: ReportViewModel): string {
  const { title } = vm.engagement;
  return /report/i.test(title) ? title : fill(T.docControl.titleValue, { title });
}

function DocumentControl(ctx: Ctx) {
  const { vm } = ctx;
  const e = vm.engagement;
  const D = T.docControl;
  const live = liveCounts(vm);
  const c = vm.correctionChanges;
  const F = labels.report.correctionFields as Record<string, string>;
  const names = (keys: string[]) => keys.map((k) => F[k] ?? k).join(', ');
  const reportLevel = c ? [...c.narrative, ...(c.roadmapChanged ? ['roadmap'] : [])] : [];
  const notes: [string, string | undefined][] = [
    [T.distributionLabel, vm.reportText?.distribution ?? T.distribution],
    [T.retentionLabel, vm.reportText?.retention ?? T.retention],
    [T.disclaimerLabel, vm.reportText?.disclaimer],
  ];
  return (
    <Sheet vm={vm} name="document-control">
      <Opener id="docControl" {...ctx} />
      <Facts
        wide={[D.title, D.frameworks]}
        rows={[
          [D.title, reportTitle(vm)],
          [D.version, vm.round.label],
          [D.date, longDate(vm.round.reportDate)],
          [D.classification, vm.classification.toUpperCase()],
          [D.client, e.clientName],
          [D.operator, e.platformOperator],
          [D.preparedBy, e.preparedBy],
          [D.build, vm.round.testedAppVersion],
          [D.window, span(e.windowStart, e.windowEnd)],
          [D.environment, e.environment],
          [D.target, /prod/i.test(e.environment) ? '' : fill(D.targetNonProd, { environment: e.environment })],
          [D.approach, e.approach],
          [D.testCases, e.testCasesExecuted > 0 ? fill(D.testCasesValue, { count: e.testCasesExecuted, phases: e.phaseCount }) : ''],
          [D.findings, live.count > 0 ? fill(D.findingsValue, live) : ''],
          [D.frameworks, e.frameworks.join(', ')],
        ]}
      />
      {vm.versionHistory.length > 1 ? (
        <>
          <h3 className="sub">{T.versionHistory}</h3>
          <Tbl head={T.versionHead} widths={['14%', '24%', '20%', undefined]}>
            {vm.versionHistory.map((r) => <tr key={r.label}><td>{r.label}</td><td>{longDate(r.date)}</td><td>{r.build}</td><td>{r.summary}</td></tr>)}
          </Tbl>
        </>
      ) : null}
      {c ? (
        <>
          <h3 className="sub">{T.corrections}</h3>
          <p>{fill(T.correctionsIntro, { source: c.sourceLabel })}</p>
          <Tbl head={T.correctionsHead} widths={['40%', '30%', undefined]} long>
            {reportLevel.length ? <tr><td>{T.correctionsReport}</td><td>{names(reportLevel)}</td><td /></tr> : null}
            {c.findings.map((f) => <tr key={f.code}><td>{`${f.code} ${f.title}`}</td><td>{names(f.fields)}</td><td>{f.note ?? ''}</td></tr>)}
          </Tbl>
        </>
      ) : null}
      <div className="nt">
        {notes.map(([k, v]) => (v ? <Row key={k} label={k.replace(/:$/, '')}><p>{say(vm, v)}</p></Row> : null))}
      </div>
    </Sheet>
  );
}

function Contents(ctx: Ctx & { tocPages?: Record<string, number> }) {
  const { plan, tocPages, vm } = ctx;
  return (
    <Sheet vm={vm} name="toc">
      <Opener id="toc" {...ctx} />
      <div className="ct">
        {plan.entries.map((e) => {
          const m = /^(\d+)\. (.+)$/.exec(e.title) ?? /^Appendix (\w) - (.+)$/.exec(e.title) ?? /^(F-\S+|[A-Z\d]+(?:\.\d+)+) (.+)$/.exec(e.title);
          return (
            <a key={e.id} className={`tr l${e.level}`} href={`#${e.id}`}>
              <i>{m?.[1] ?? ''}</i>
              <span>{m?.[2] ?? e.title}</span>
              <span className="tp">{tocPages?.[e.id] ?? ''}</span>
            </a>
          );
        })}
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ chapters

function Executive(ctx: Ctx) {
  const { vm, plan } = ctx;
  const n = vm.narrative;
  const live = liveCounts(vm);
  const rating = (n.riskRating ?? '').trim();
  const level = SEVERITIES.slice(0, 4).findIndex((s) => s.toLowerCase() === rating.toLowerCase());
  const causes = rootCauses(n.rootCauses);
  const top = Math.max(0, ...vm.findings.filter((f) => LIVE.includes(f.status)).map((f) => f.cvssScore));
  const stats: [string, string | number][] = [
    [X.stats.live, live.count],
    [X.stats.top, top ? top.toFixed(1) : ''],
    [X.stats.assets, vm.scope.assets.length || ''],
    [X.stats.cases, vm.engagement.testCasesExecuted || ''],
  ];
  return (
    <>
      <Opener id="exec" {...ctx} />
      <div className="kp">{stats.filter(([, v]) => v !== '').map(([k, v]) => <div key={k}><b>{v}</b>{k}</div>)}</div>
      <div className="lead"><Paras text={n.executiveSummary} /></div>
      {n.riskPostureText.trim() ? (
        <div className={`rp ${level >= 0 ? sevClass(SEVERITIES[level]) : 'k-na'}`}>
          <div className="rp-l">
            <i>{T.posture}</i>
            {rating ? <b>{rating}</b> : null}
            {/* Four steps, filled up to the rating. */}
            {level >= 0 ? <span className="rp-s">{[0, 1, 2, 3].map((k) => <u key={k} className={k < 4 - level ? 'on' : undefined} />)}</span> : null}
          </div>
          <div className="rp-t"><Paras text={n.riskPostureText} /></div>
        </div>
      ) : null}
      {causes.length ? (
        <>
          <Sub id="rootCauses" {...ctx} />
          <div className={causes.length > 1 && causes.every((c) => c.text.length < 260) ? 'rc two' : 'rc'}>
            {causes.map((c, i) => (
              <div key={i}>{causes.length > 1 ? <i>{i + 1}</i> : null}<div>{c.title ? <b><Rich text={c.title.replace(/^Root Cause \d+ ?[-–—:] /, '')} /></b> : null}<Rich text={c.text} /></div></div>
            ))}
          </div>
        </>
      ) : null}
      {plan.title.consequences ? (
        <>
          <Sub id="consequences" {...ctx} />
          <p>{T.consequencesIntro}</p>
          <Bullets items={lines(n.businessConsequences)} />
        </>
      ) : null}
      <Sub id="distribution" {...ctx} />
      <div className="sd">
        {live.count ? (
          <div className="sd-b">
            {SEVERITIES.filter((s) => vm.severityTotals[s] > 0).map((s) => <span key={s} className={sevClass(s)} style={{ flexGrow: vm.severityTotals[s] }} />)}
          </div>
        ) : null}
        <div className="sd-n">
          {SEVERITIES.map((s) => <div key={s} className={`${sevClass(s)}${vm.severityTotals[s] ? '' : ' zero'}`}><b>{vm.severityTotals[s]}</b>{s}</div>)}
        </div>
      </div>
      <p className="small">{fill(T.distributionNote, { round: vm.round.label, risk: plan.number.risk })}</p>
      {plan.title.recommendations ? (
        <>
          <Sub id="recommendations" {...ctx} />
          <ol className="nl">{lines(n.strategicRecommendations).map((x, i) => <li key={i}><Rich text={x} /></li>)}</ol>
        </>
      ) : null}
    </>
  );
}

function Scope(ctx: Ctx) {
  const { vm, plan } = ctx;
  const e = vm.engagement;
  const describe = (p: { name: string; description?: string }) =>
    p.description ?? T.phaseDescriptions.find((d) => p.name.toLowerCase().includes(d.match))?.text ?? '';
  const { assets, exclusions, constraints } = vm.scope;
  return (
    <>
      <Opener id="scope" {...ctx} />
      {assets.length ? (
        <>
          <Sub id="targets" {...ctx} />
          <p>{T.scopeIntro}</p>
          <div className={assets.length > 1 ? 'as two' : 'as'}>
            {assets.map((a, i) => (
              <div key={i}><b>{a.name}</b>{a.url ? <code>{a.url}</code> : null}{a.stackNotes ? <span><Rich text={a.stackNotes} /></span> : null}</div>
            ))}
          </div>
        </>
      ) : null}
      <Sub id="approach" {...ctx} />
      <div className="ap">
        <b>{e.approach.trim()}</b>
        <div>
          {e.testCasesExecuted > 0 ? <p>{fill(T.approachCases, { count: e.testCasesExecuted, phases: e.phaseCount })}</p> : null}
          {e.frameworks.length ? <div className="ch">{e.frameworks.map((f) => <span key={f}>{f}</span>)}</div> : null}
        </div>
      </div>
      {plan.title.phases ? (
        <>
          <Sub id="phases" {...ctx} />
          <ol className="ph">
            {vm.methodology.phases.map((p, i) => (
              <li key={i} className={/done|complete/i.test(p.status) ? 'on' : undefined}><i>{p.status}</i><b>{p.name}</b>{describe(p)}</li>
            ))}
          </ol>
        </>
      ) : null}
      {plan.title.exclusions ? (
        <>
          <Sub id="exclusions" {...ctx} />
          <ul className="xl">{[...exclusions, ...constraints].map((x, i) => <li key={i}><Rich text={x} /></li>)}</ul>
        </>
      ) : null}
      {plan.title.tools ? (
        <>
          <Sub id="tools" {...ctx} />
          <dl className="df">{vm.methodology.tools.map((t, i) => <div key={i}><dt>{t.name}</dt><dd>{t.use}</dd></div>)}</dl>
        </>
      ) : null}
    </>
  );
}

function RiskFramework(ctx: Ctx) {
  const { vm } = ctx;
  const statusClass = (s: string) => (s === 'CLOSED' ? 'k-pass' : LIVE.some((l) => l.toUpperCase() === s) ? 'k-critical' : 'k-na');
  return (
    <>
      <Opener id="risk" {...ctx} />
      <p>{T.riskIntro}</p>
      <Sub id="bands" {...ctx} />
      <div className="bd">
        <Ruler className="bd-r" />
        {T.bands.map((b) => <div key={b.severity} className={`bd-i ${sevClass(b.severity as Severity)}`}><b>{b.range}</b><i>{b.severity}</i><span>{b.text}</span></div>)}
      </div>
      <Sub id="lifecycle" {...ctx} />
      <dl className="lc">
        {T.statuses.map(([s, meaning]) => <div key={s} className={statusClass(s)}><dt>{s}</dt><dd>{say(vm, meaning)}</dd></div>)}
      </dl>
    </>
  );
}

function Summary(ctx: Ctx) {
  const { vm } = ctx;
  const live = liveCounts(vm);
  const [id, severity, score, title, , status] = T.summaryHead;
  return (
    <>
      <Opener id="summary" {...ctx} />
      <p className="lead">{fill(live.count ? T.summaryText : T.summaryNoFindings, { ...live, round: vm.round.label })}</p>
      {vm.findings.length ? (
        <>
          <p className="small">{T.summaryOrder}</p>
          <div className="fs">
            <table>
              <thead><tr>{[[score, '13%'], [id, '13%'], [title, undefined], [severity, '15%'], [status, '18%']].map(([h, w]) => <th key={h} scope="col" style={{ width: w }}>{h}</th>)}</tr></thead>
              <tbody>
                {vm.findings.map((f) => (
                  <tr key={f.code} className={f.status === 'Closed' ? 'k-pass' : sevClass(f.severity)}>
                    <td className="fs-n"><b>{f.cvssScore.toFixed(1)}</b><span className="mt"><u style={{ width: `${f.cvssScore * 10}%` }} /></span></td>
                    <td className="nw"><a href={`#${findingId(f.code)}`}>{f.code}</a></td>
                    <td><b>{f.title}</b>{f.owaspTop10 ? <i>{f.owaspTop10}</i> : null}</td>
                    <td><Sev severity={f.severity} /></td>
                    <td><State status={f.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </>
  );
}

/** The CVSS vector spelled out, one cell per metric; the ones that raise the score stand out. */
function Metrics({ vector }: { vector: string }) {
  const v = parseVector(vector);
  if (!v) return null;
  const names: Record<string, { label: string; values: Record<string, string> }> = X.metrics;
  const worst: Record<string, string> = { AV: 'N', AC: 'L', PR: 'N', UI: 'N', S: 'C', C: 'H', I: 'H', A: 'H' };
  return (
    <div className="mx">
      {Object.entries(v).map(([k, x]) => <div key={k} className={worst[k] === x ? 'hi' : undefined}><i>{names[k].label}</i><b>{names[k].values[x]}</b></div>)}
    </div>
  );
}

function Finding({ f, vm, figures }: Ctx & { f: FindingVM }) {
  const own = figures.filter((x) => x.code === f.code);
  const history = f.statusHistory ?? [];
  const tone = f.status === 'Closed' ? 'k-pass' : sevClass(f.severity);
  const results = ([[L.expected, f.expectedResult, 'k-pass'], [L.actual, f.actualResult, verdict(f.status).cls]] as [string, string | undefined, string][]).filter(([, x]) => x);
  return (
    <>
      <div id={findingId(f.code)} className={`fh ${tone}`}>
        <div className="fh-m">
          <div className="fh-c"><b>{f.code}</b><Sev severity={f.severity} /><State status={f.status} /></div>
          <div className="fh-t" style={{ fontSize: `${fitSize(f.title, [[120, 14.5], [70, 16.5]], 20)}pt` }}>{f.title}</div>
          <div className="fh-v">{f.cvssVector}</div>
        </div>
        <div className="fh-d"><Dial score={f.cvssScore} /><b>{f.cvssScore.toFixed(1)}</b><i>{L.cvss}</i></div>
      </div>
      <Metrics vector={f.cvssVector} />
      <Facts
        rows={[
          [L.asset, f.affectedAsset],
          [L.cwe, f.cweIds?.join(', ')],
          [L.owasp, f.owaspTop10],
          [L.owaspApi, f.owaspApi],
          [L.related, f.relatedCodes?.join(', ')],
          [L.reference, vm.engagement.clientReference],
        ]}
      />
      {f.description.length ? <Row label={L.description} className="ds">{f.description.map((p, i) => <p key={i}><Rich text={p} /></p>)}</Row> : null}
      {f.businessImpact?.length ? <Row label={L.impact}><Bullets items={f.businessImpact} /></Row> : null}
      {f.steps.length ? (
        <Row label={L.steps}>
          <ol className="sp">
            {f.steps.map((s, i) => <li key={i}><p><Rich text={s.text} /></p>{s.command ? <Listing text={s.command} label={L.command} /> : null}</li>)}
          </ol>
        </Row>
      ) : null}
      {results.length ? (
        <div className={results.length === 2 && results.every(([, x]) => x!.length < 400) ? 'rs two' : 'rs'}>
          {results.map(([k, x, cls]) => <div key={k} className={cls}><b>{k}</b><Rich text={x!} /></div>)}
        </div>
      ) : null}
      {own.length ? (
        <>
          <h3 className="ev-t">{L.evidence}</h3>
          <Paras text={f.evidenceIntro} />
          {own.map((x) => (
            <figure key={x.number} className="pl">
              <div className="pl-h"><b>{`${L.figure} ${x.number}`}</b><span className={x.phase === 'after' ? 'k-pass' : 'k-high'}>{X.phaseTags[x.phase]}</span><i>{x.roundLabel}</i></div>
              {x.src ? <div className="pl-i"><img src={x.src} alt={x.caption} /></div> : null}
              {x.text ? <Listing text={x.text} label={X.output} /> : null}
              <figcaption><Rich text={x.caption} /></figcaption>
            </figure>
          ))}
        </>
      ) : null}
      {f.roundNote ? <Row label={fill(L.note, { round: vm.round.label })}><p><Rich text={f.roundNote} /></p></Row> : null}
      {history.length > 1 ? (
        <Row label={L.retest}>
          <ol className="hs">
            {history.map((h) => <li key={h.roundLabel} className={verdict(h.status).cls}><b>{h.roundLabel}</b><span>{longDate(h.date)}</span><State status={h.status} />{h.reason ? <p>{h.reason}</p> : null}</li>)}
          </ol>
        </Row>
      ) : null}
      {f.remediation.length ? (
        <Row label={L.remediation} className="keep">
          <ul className="rm">{f.remediation.map((r, i) => <li key={i} className={r.priority}><b>{T.priorities[r.priority]}</b><span><Rich text={r.text} /></span></li>)}</ul>
        </Row>
      ) : null}
    </>
  );
}

function Closing(ctx: Ctx) {
  const { vm, plan } = ctx;
  const all = buckets(vm);
  return (
    <Sheet vm={vm} name="roadmap">
      {all.length ? (
        <>
          <Opener id="roadmap" {...ctx} />
          <p>{T.roadmapIntro}</p>
          <div className="rd">
            {all.map((b, i) => (
              <div key={b.key} className={`b${Math.min(i, 3)}`}>
                <div className="rd-l"><b>{b.title}</b>{b.bucket.timeline ? <span>{b.bucket.timeline}</span> : null}</div>
                <ul>
                  {b.bucket.items.map((it, k) => <li key={k}><b>{(it.findingCodes ?? [it.findingCode]).join(', ')}</b><span><Rich text={it.actionText} /></span></li>)}
                </ul>
              </div>
            ))}
          </div>
        </>
      ) : null}
      <Opener id="conclusion" {...ctx} slim={all.length > 0} />
      {plan.title.overall ? <><Sub id="overall" {...ctx} /><div className="lead"><Paras text={vm.narrative.conclusion} /></div></> : null}
      <p className="so">
        {fill(T.signOff, { version: vm.round.label, date: longDate(vm.round.reportDate), reference: vm.engagement.clientReference || T.none })}
      </p>
    </Sheet>
  );
}

// ---------------------------------------------------------------- appendices

function Coverage({ title, categories, untested, findings, pick }: { title: string; categories: string[]; untested: string[]; findings: FindingVM[]; pick: (f: FindingVM) => string | undefined }) {
  const codeOf = (s?: string) => (s ?? '').split(/[:\s]/)[0];
  return (
    <div className="cg">
      <h4>{title}</h4>
      {categories.map((c) => {
        // Findings are in severity order, so the first hit carries the highest severity.
        const hits = findings.filter((f) => codeOf(pick(f)) === codeOf(c));
        const none = untested.some((u) => codeOf(u) === codeOf(c)) ? T.coverageNotTested : T.coverageNone;
        return (
          <div key={c} className={hits.length ? `hit ${sevClass(hits[0].severity)}` : undefined}>
            <i>{codeOf(c)}</i><span>{c.replace(/^\S+\s/, '')}</span>
            {hits.length ? <b>{hits.map((f) => f.code).join(', ')}</b> : <em>{none}</em>}
          </div>
        );
      })}
    </div>
  );
}

function AppendixA(ctx: Ctx) {
  const { vm } = ctx;
  const glossary = vm.glossary.length ? vm.glossary : T.glossary;
  const references = vm.references.length ? vm.references : T.references;
  return (
    <Sheet vm={vm} name="appendix-a">
      <Opener id="appendixA" {...ctx} />
      <Sub id="accounts" {...ctx} />
      {vm.testAccounts.length ? (
        <Tbl head={T.accountHead} widths={['24%', '20%', '28%', undefined]} long>
          {vm.testAccounts.map((a, i) => <tr key={i}><td>{a.role}</td><td>{a.tenant ?? ''}</td><td>{a.maskedIdentifier}</td><td>{a.notes ?? ''}</td></tr>)}
        </Tbl>
      ) : <p>{reportText.appendixA.testAccountsEmpty}</p>}
      <Sub id="handling" {...ctx} />
      <p>{T.handling}</p>
      <Sub id="glossary" {...ctx} />
      <dl className="df">{glossary.map((g) => <div key={g.term}><dt>{g.term}</dt><dd>{g.definition}</dd></div>)}</dl>
      <Sub id="owasp" {...ctx} />
      <Coverage title={T.owaspTop10} categories={vm.owaspCoverage.map((r) => r.code)} untested={vm.owaspCoverage.filter((r) => r.state === 'not-tested').map((r) => r.code)} findings={vm.findings} pick={(f) => f.owaspTop10} />
      <Coverage title={T.owaspApi} categories={T.apiCategories} untested={vm.owaspApiNotTested ?? []} findings={vm.findings} pick={(f) => f.owaspApi} />
      <Sub id="references" {...ctx} />
      <dl className="rf">{references.map((r) => <div key={r.url + r.label}><dt>{r.label}</dt><dd>{r.url}</dd></div>)}</dl>
    </Sheet>
  );
}

function AppendixBCD(ctx: Ctx) {
  const { vm, figures } = ctx;
  const dates = new Map(vm.versionHistory.map((r) => [r.label, r.date]));
  const retests = vm.appendixD.statusByRound.flatMap((row) =>
    row.statuses
      .filter((s) => s.status === 'Closed' || s.status === 'Retest Failed')
      .map((s) => ({ ...s, status: s.status as Status, code: row.code, title: row.title })),
  );
  const open = vm.findings.filter((f) => LIVE.includes(f.status));
  return (
    <Sheet vm={vm} name="appendix-b">
      <Opener id="appendixB" {...ctx} />
      {vm.incidents.length ? (
        <Tbl head={T.incidentHead} widths={['22%', undefined, '26%']} long>
          {vm.incidents.map((x, i) => <tr key={i}><td>{longDate(x.date)}</td><td>{x.description}</td><td>{x.cleanupStatus}</td></tr>)}
        </Tbl>
      ) : <p>{reportText.appendixB.empty}</p>}
      <Opener id="appendixC" {...ctx} slim />
      <p>{figures.length ? T.registerIntro : T.registerEmpty}</p>
      {figures.length ? (
        <Tbl head={T.registerHead} widths={['14%', '22%', undefined, '14%']} long>
          {figures.map((x) => (
            <tr key={x.number}><td>{x.code}</td><td>{fill(T.figureShort, { number: x.number, phase: T.phases[x.phase] })}</td><td><Rich text={x.caption} /></td><td>{x.roundLabel}</td></tr>
          ))}
        </Tbl>
      ) : null}
      <Opener id="appendixD" {...ctx} slim />
      <p>{say(vm, vm.reportText?.closure ?? T.closureIntro)}</p>
      <Sub id="retests" {...ctx} />
      {retests.length ? (
        <Tbl head={T.retestHead} widths={[undefined, '22%', '22%', '14%']} long>
          {retests.map((r) => (
            <tr key={`${r.code}-${r.roundLabel}`}><td>{`${r.code} ${r.title}`}</td><td>{longDate(dates.get(r.roundLabel) ?? '')}</td><td><State status={r.status} /></td><td>{r.roundLabel}</td></tr>
          ))}
        </Tbl>
      ) : <p>{T.retestNone}</p>}
      <Sub id="closure" {...ctx} />
      {open.length ? (
        <ul className="cl">
          {open.map((f) => <li key={f.code}><b>{f.code}</b><Sev severity={f.severity} /><span>{f.closureCriterion || T.closureDefault}</span></li>)}
        </ul>
      ) : <p>{T.closureNone}</p>}
    </Sheet>
  );
}
