import { Cell, Pie, PieChart } from 'recharts';
import { ChartContainer, ChartTooltip } from '../ui/chart';
import { SEVERITY_CHART_CONFIG, severityColors, type ChartSeverity } from './chart-colors';

export type DonutSlice = { severity: ChartSeverity; n: number };

function SliceTooltip({ active, payload, total }: { active?: boolean; payload?: ReadonlyArray<any>; total: number }) {
  if (!active || !payload?.length) return null;
  const item = payload[0];
  const severity = (item.payload?.severity ?? item.name) as ChartSeverity;
  const n = Number(item.value ?? 0);
  const pct = total ? Math.round((n / total) * 100) : 0;
  return (
    <div className="grid gap-1 rounded-lg border border-border bg-card px-2.5 py-2 text-xs shadow-md">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: severityColors()[severity] }} />
        <span className="text-muted-foreground">{severity}</span>
      </div>
      <div className="font-semibold tabular-nums">
        {n} <span className="font-normal text-muted-foreground">({pct}%)</span>
      </div>
    </div>
  );
}

/** Live findings by severity as a ring, with the total in the centre. */
export function SeverityDonut({ slices, total, unit }: { slices: DonutSlice[]; total: number; unit: string }) {
  const colors = severityColors();
  const data = slices.filter((s) => s.n > 0);
  const empty = data.length === 0;
  return (
    <div className="flex flex-wrap items-center gap-8">
      <div className="relative h-[180px] w-[180px] shrink-0">
        <ChartContainer config={SEVERITY_CHART_CONFIG} className="h-full w-full">
          <PieChart>
            <ChartTooltip wrapperStyle={{ zIndex: 20 }} content={<SliceTooltip total={total} />} />
            <Pie
              data={empty ? [{ severity: 'Low' as ChartSeverity, n: 1 }] : data}
              dataKey="n"
              nameKey="severity"
              innerRadius="68%"
              outerRadius="92%"
              paddingAngle={data.length > 1 ? 3 : 0}
              cornerRadius={6}
              stroke="none"
              isAnimationActive
              animationDuration={600}
            >
              {(empty ? [{ severity: 'Low' }] : data).map((s) => (
                <Cell key={s.severity} fill={empty ? 'rgb(var(--bd))' : colors[s.severity as ChartSeverity]} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-3xl font-semibold tabular-nums">{total}</span>
          <span className="text-xs text-muted-foreground">{unit}</span>
        </div>
      </div>
      <ul className="flex min-w-[200px] flex-1 flex-col gap-3">
        {slices.map((s) => {
          const pct = total ? Math.round((s.n / total) * 100) : 0;
          return (
            <li key={s.severity} className="flex items-center gap-3 text-sm">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors[s.severity] }} aria-hidden="true" />
              <span className="flex-1">{s.severity}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{pct}%</span>
              <span className="w-8 text-right font-semibold tabular-nums">{s.n}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
