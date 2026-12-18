import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ui } from '@vapt/content';
import { api } from '../../lib/api';
import { Skeleton } from '../ui/misc';
import { Muted } from '../page';

type TrendMonth = { month: string; Critical: number; High: number; Medium: number; Low: number };
type SeriesKey = 'Critical' | 'High' | 'Medium' | 'Low';

const SERIES: { key: SeriesKey; token: string }[] = [
  { key: 'Critical', token: '--c-crit' },
  { key: 'High', token: '--c-high' },
  { key: 'Medium', token: '--c-med' },
  { key: 'Low', token: '--c-low' },
];

/**
 * SVG presentation attributes cannot resolve CSS variables, so the theme
 * colours are read from the document and passed as plain rgb() values.
 */
function readToken(name: string, fallback: string): string {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return raw ? `rgb(${raw})` : fallback;
}

function monthLabel(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-GB', { month: 'short', timeZone: 'UTC' });
}

/** Findings per month, stacked by severity, read from the database. */
export function SeverityTrendChart() {
  const t = ui.home.dashboard.trend;
  const trend = useQuery({
    queryKey: ['dashboard', 'severityTrend'],
    queryFn: () => api.get<{ months: TrendMonth[] }>('/dashboard/getSeverityTrend?months=6'),
  });

  if (trend.isLoading) return <Skeleton className="h-[220px] rounded-xl" />;
  if (trend.isError) return <Muted>{t.failed}</Muted>;

  const months = trend.data?.months ?? [];
  const total = months.reduce((n, m) => n + SERIES.reduce((acc, s) => acc + m[s.key], 0), 0);
  if (total === 0) return <Muted>{t.empty}</Muted>;

  const colors = SERIES.map((s) => ({ ...s, color: readToken(s.token, '#7A5E00') }));
  const muted = readToken('--mfg', '#6b7280');
  const border = readToken('--bd', '#e5e7eb');
  const card = readToken('--card', '#ffffff');

  return (
    <div className="h-[220px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={months} margin={{ left: 0, right: 8, top: 8 }}>
          <defs>
            {colors.map((s) => (
              <linearGradient key={s.key} id={`sev-fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={s.color} stopOpacity={0.6} />
                <stop offset="95%" stopColor={s.color} stopOpacity={0.08} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke={border} />
          <XAxis
            dataKey="month"
            tickFormatter={monthLabel}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tick={{ fill: muted, fontSize: 12 }}
          />
          <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={28} tick={{ fill: muted, fontSize: 12 }} />
          <Tooltip
            labelFormatter={(label) => monthLabel(String(label))}
            contentStyle={{ background: card, border: `1px solid ${border}`, borderRadius: 8, fontSize: 12 }}
          />
          {colors.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.key}
              stackId="1"
              stroke={s.color}
              strokeWidth={1.5}
              fill={`url(#sev-fill-${s.key})`}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
