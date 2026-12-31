import { Link } from 'react-router-dom';
import { ui } from '@security-report/content';
import { Home, RefreshCcw, RefreshCw } from './icons';
import { Button } from './ui/button';
import { RevealReserve } from './ui/reveal-text';

const t = ui.common.state.crash;

/**
 * Full-screen view for a screen that threw while rendering (ErrorBoundary):
 * an outline skyline with a broken antenna, then what happened and the ways
 * out. The navigation stays usable above it.
 */
export function CrashScreen({ error, onRetry }: { error?: Error | null; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="flex min-h-[calc(100dvh-8rem)] flex-col items-center justify-center gap-7 py-10 text-center"
    >
      <Skyline className="w-full max-w-[720px] text-muted-foreground" />
      <div className="flex w-full max-w-[460px] flex-col items-center gap-2">
        <h1 className="m-0 font-display text-[length:var(--fs-title)] font-semibold leading-tight tracking-[-0.01em]">
          {t.title}
        </h1>
        <p className="m-0 text-sm text-muted-foreground">{t.body}</p>
        {error?.message && (
          <p data-selectable className="m-0 mt-1 max-w-full truncate rounded-md bg-muted px-2.5 py-1 font-mono text-xs text-muted-foreground">
            {t.detail}: {error.message}
          </p>
        )}
      </div>
      <RevealReserve className="justify-center gap-2">
        <Button size="icon" aria-label={t.retry} onClick={onRetry}>
          <RefreshCw aria-hidden="true" />
        </Button>
        <Button size="icon" variant="outline" aria-label={t.reload} onClick={() => window.location.reload()}>
          <RefreshCcw aria-hidden="true" />
        </Button>
        <Button size="icon" variant="outline" aria-label={t.home} asChild>
          <Link to="/" className="no-underline">
            <Home aria-hidden="true" />
          </Link>
        </Button>
      </RevealReserve>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Skyline: one-stroke outline drawing. Buildings are [x, width, height] on a
// ground line at y = 236; windows are laid out on a grid inside each one and a
// fixed few are lit, flickering at their own pace (motion.css `crash-*`).

const GROUND = 236;
const BUILDINGS: Array<[number, number, number]> = [
  [24, 58, 92],
  [92, 44, 132],
  [146, 70, 72],
  [226, 50, 150],
  [288, 82, 112],
  [460, 58, 122],
  [528, 74, 82],
  [612, 46, 142],
  [668, 62, 96],
  [740, 40, 60],
];
const TOWER = { x: 384, w: 62, h: 196 };

/** Deterministic "random" so the same windows are lit on every render. */
const lit = (b: number, i: number) => (b * 7 + i * 13) % 11 === 0;

/** Windows between `top` and `bottom` (y) of a building at `x`, `w` wide. */
function Windows({ x, w, top, bottom, b }: { x: number; w: number; top: number; bottom: number; b: number }) {
  const cols = Math.max(1, Math.floor((w - 12) / 14));
  const rows = Math.max(1, Math.floor((bottom - top - 2) / 18));
  const left = x + (w - (cols * 14 - 8)) / 2;
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const on = lit(b, i);
      out.push(
        <rect
          key={i}
          x={left + c * 14}
          y={top + r * 18}
          width={6}
          height={8}
          rx={1}
          className={on ? 'crash-window' : undefined}
          style={on ? { animationDelay: `${((b * 0.7 + i * 0.37) % 4).toFixed(2)}s` } : undefined}
          fill={on ? 'currentColor' : 'none'}
          fillOpacity={on ? 0.35 : undefined}
          strokeOpacity={0.55}
        />,
      );
    }
  }
  return <>{out}</>;
}

function Skyline({ className }: { className?: string }) {
  const tx = TOWER.x + TOWER.w / 2;
  const top = GROUND - TOWER.h;
  return (
    <svg
      viewBox="0 0 800 268"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Moon and stars */}
      <path d="M716 34a20 20 0 1 0 22 26a16 16 0 0 1 -22 -26z" strokeOpacity={0.8} />
      {[
        [80, 40],
        [196, 26],
        [318, 56],
        [560, 30],
        [636, 70],
        [770, 96],
      ].map(([x, y], i) => (
        <path key={i} d={`M${x - 4} ${y}h8M${x} ${y - 4}v8`} strokeOpacity={0.5} className="crash-star" style={{ animationDelay: `${i * 0.6}s` }} />
      ))}

      {/* Buildings */}
      {BUILDINGS.map(([x, w, h], b) => (
        <g key={b}>
          {b === 3 ? (
            // Stepped top
            <path d={`M${x} ${GROUND}V${GROUND - h + 18}h10v-10h${w - 20}v10h10V${GROUND}`} />
          ) : b === 6 ? (
            // Domed roof
            <path d={`M${x} ${GROUND}V${GROUND - h}h${w}V${GROUND}M${x + 14} ${GROUND - h}a${w / 2 - 14} ${w / 2 - 14} 0 0 1 ${w - 28} 0`} />
          ) : (
            <rect x={x} y={GROUND - h} width={w} height={h} rx={2} />
          )}
          <Windows x={x} w={w} top={GROUND - h + (b === 3 ? 30 : 12)} bottom={GROUND - 8} b={b} />
        </g>
      ))}
      {/* Antenna on the second building */}
      <path d={`M114 ${GROUND - 132}v-22M108 ${GROUND - 146}h12`} />

      {/* Crane behind the domed building */}
      <path d="M590 154V62M556 62h118M590 62l-18 -14h18M590 74l14 -12M652 62v34" strokeOpacity={0.7} />
      <path d="M648 96h8v6a4 4 0 0 1 -8 0z" strokeOpacity={0.7} />

      {/* Central tower: its antenna has snapped and sparks; a warning sign hangs on it */}
      <path d={`M${TOWER.x} ${GROUND}V${top + 14}l${TOWER.w / 2} -14l${TOWER.w / 2} 14V${GROUND}`} />
      <Windows x={TOWER.x} w={TOWER.w} top={top + 26} bottom={GROUND - 60} b={11} />
      {/* Door under the sign */}
      <path d={`M${tx - 7} ${GROUND}v-14h14v14`} />
      <path d={`M${tx} ${top}v-14`} />
      <path d={`M${tx} ${top - 14}l13 -15`} className="crash-antenna" />
      <g className="crash-spark text-destructive" stroke="currentColor" strokeWidth={1.75}>
        <path d={`M${tx + 18} ${top - 34}l7 -6M${tx + 20} ${top - 24}h9M${tx + 11} ${top - 38}l-1 -9M${tx + 22} ${top - 15}l6 4`} />
      </g>
      <g className="text-destructive" stroke="currentColor">
        <path d={`M${tx} ${GROUND - 50}l-14 24h28z`} fill="currentColor" fillOpacity={0.12} />
        <path d={`M${tx} ${GROUND - 41}v7M${tx} ${GROUND - 30}v0.5`} strokeWidth={2} />
      </g>

      {/* Ground and road */}
      <path d={`M8 ${GROUND}H792`} />
      <path d={`M40 ${GROUND + 16}H760`} strokeDasharray="14 12" strokeOpacity={0.4} />
    </svg>
  );
}
