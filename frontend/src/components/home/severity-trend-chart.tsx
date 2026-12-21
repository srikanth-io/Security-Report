import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { Skeleton } from '../ui/misc';
import { Muted } from '../page';
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent } from '../ui/chart';
import { SEVERITY_CHART_CONFIG, severityColors, readToken, useChartTheme, type ChartSeverity } from './chart-colors';

type TrendMonth = { month: string } & Record<ChartSeverity, number>;
const ORDER: ChartSeverity[] = ['Critical', 'High', 'Medium', 'Low'];

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}

/** Findings per month, stacked by severity, read from the database. */
export function SeverityTrendChart({ onSelect }: { onSelect?: (severity: ChartSeverity) => void } = {}) {
  const t = ui.home.dashboard.trend;
  useChartTheme(); // re-read colours when light/dark changes
  const trend = useQuery({
    queryKey: ['dashboard', 'severityTrend'],
    queryFn: () => api.get<{ months: TrendMonth[] }>('/dashboard/getSeverityTrend?months=6'),
  });

  if (trend.isLoading) return <Skeleton className="h-[240px] rounded-xl" />;
  if (trend.isError) return <Muted>{t.failed}</Muted>;

  const months = trend.data?.months ?? [];
  const total = months.reduce((n, m) => n + ORDER.reduce((acc, s) => acc + (m[s] ?? 0), 0), 0);
  if (total === 0) return <Muted>{t.empty}</Muted>;

  const colors = severityColors();
  const grid = readToken('--bd', '#eaeae8');
  const muted = readToken('--mfg', '#5f5f5c');

  return (
    <ChartContainer config={SEVERITY_CHART_CONFIG} className="h-[240px] w-full">
      <AreaChart data={months} margin={{ left: 0, right: 12, top: 12, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke={grid} />
        <XAxis
          dataKey="month"
          tickFormatter={monthLabel}
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          tick={{ fill: muted, fontSize: 12 }}
        />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={{ fill: muted, fontSize: 12 }} />
        <ChartTooltip
          cursor={{ stroke: grid }}
          content={<ChartTooltipContent labelFormatter={(l) => monthLabel(String(l))} />}
        />
        <ChartLegend content={<ChartLegendContent />} />
        {ORDER.map((s) => (
          <Area
            key={s}
            type="monotone"
            dataKey={s}
            name={s}
            stackId="sev"
            stroke={colors[s]}
            fill={colors[s]}
            fillOpacity={0.35}
            strokeWidth={1.5}
            isAnimationActive
            animationDuration={600}
            onClick={onSelect ? () => onSelect(s) : undefined}
            style={onSelect ? { cursor: 'pointer' } : undefined}
            activeDot={onSelect ? { r: 5, style: { cursor: 'pointer' }, onClick: () => onSelect(s) } : undefined}
          />
        ))}
      </AreaChart>
    </ChartContainer>
  );
}
