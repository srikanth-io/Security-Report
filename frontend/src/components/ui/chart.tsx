import * as React from 'react';
import * as RechartsPrimitive from 'recharts';
import { cn } from '../../lib/utils';

// shadcn-style chart primitives. Colours come from the theme tokens
// (`rgb(var(--c-crit))`), so light and dark mode follow the app theme.

export type ChartConfig = Record<string, { label?: string; color?: string }>;

type ChartContextValue = { config: ChartConfig };
const ChartContext = React.createContext<ChartContextValue | null>(null);

function useChart() {
  const ctx = React.useContext(ChartContext);
  if (!ctx) throw new Error('useChart must be used inside <ChartContainer />');
  return ctx;
}

export function ChartContainer({
  id,
  config,
  className,
  children,
  ...props
}: React.ComponentProps<'div'> & { config: ChartConfig; children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>['children'] }) {
  const uid = React.useId().replace(/:/g, '');
  const chartId = `chart-${id ?? uid}`;
  return (
    <ChartContext.Provider value={{ config }}>
      <div
        data-chart={chartId}
        className={cn(
          'flex aspect-auto w-full justify-center text-xs [&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line[stroke="#ccc"]]:stroke-border [&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-layer]:outline-none [&_.recharts-sector]:outline-none [&_.recharts-surface]:outline-none',
          className,
        )}
        {...props}
      >
        <ChartStyle id={chartId} config={config} />
        <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
      </div>
    </ChartContext.Provider>
  );
}

function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const entries = Object.entries(config).filter(([, c]) => c.color);
  if (!entries.length) return null;
  const css = entries.map(([key, c]) => `  --color-${key}: ${c.color};`).join('\n');
  return <style dangerouslySetInnerHTML={{ __html: `[data-chart="${id}"] {\n${css}\n}` }} />;
}

export const ChartTooltip = RechartsPrimitive.Tooltip;

export function ChartTooltipContent({
  active,
  payload,
  label,
  labelFormatter,
  formatter,
  hideLabel = false,
  indicator = 'dot',
}: {
  active?: boolean;
  payload?: ReadonlyArray<any>;
  label?: string | number;
  labelFormatter?: (label: any) => React.ReactNode;
  formatter?: (value: number, name: string) => React.ReactNode;
  hideLabel?: boolean;
  indicator?: 'dot' | 'line';
}) {
  const { config } = useChart();
  if (!active || !payload?.length) return null;
  return (
    <div className="grid min-w-[10rem] max-w-[min(260px,80vw)] gap-1.5 rounded-lg border border-input bg-card px-3 py-2.5 text-[13px] leading-snug text-foreground shadow-pop">
      {!hideLabel && label !== undefined && (
        <div className="font-medium">{labelFormatter ? labelFormatter(label) : String(label)}</div>
      )}
      {payload
        .filter((item) => item.type !== 'none')
        .map((item) => {
          const key = String(item.dataKey ?? item.name);
          const cfg = config[key];
          const color = cfg?.color ?? item.color;
          return (
            <div key={key} className="flex items-center gap-2">
              <span
                className={cn('shrink-0 rounded-[2px]', indicator === 'dot' ? 'h-2.5 w-2.5' : 'h-0.5 w-3')}
                style={{ background: color }}
              />
              <span className="flex-1 text-muted-foreground">{cfg?.label ?? item.name}</span>
              <span className="font-semibold tabular-nums">
                {formatter ? formatter(Number(item.value), key) : item.value}
              </span>
            </div>
          );
        })}
    </div>
  );
}

export const ChartLegend = RechartsPrimitive.Legend;

export function ChartLegendContent({ payload }: { payload?: ReadonlyArray<any> }) {
  const { config } = useChart();
  if (!payload?.length) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 pt-3">
      {payload.map((item) => {
        const key = String(item.dataKey ?? item.value);
        const cfg = config[key];
        return (
          <div key={key} className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2 w-2 rounded-full" style={{ background: cfg?.color ?? item.color }} />
            {cfg?.label ?? item.value}
          </div>
        );
      })}
    </div>
  );
}
