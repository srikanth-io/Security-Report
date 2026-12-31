import { ui } from '@security-report/content';
import { PALETTES, useTheme, type Palette } from '../../providers/theme.provider';
import { SectionCard } from '../ui/card';
import { Label } from '../ui/label';
import { RadioGroup, RadioGroupItem } from '../ui/radio-group';

const t = ui.settings.account.palette;

/** The colours of each palette, as the user gave them: content, like a logo. */
const SWATCHES: Record<Palette, readonly string[]> = {
  rose: ['#D8DBE2', '#A9BCD0', '#58A4B0', '#373F51', '#DAA49A'],
  sage: ['#CAD2C5', '#84A98C', '#52796F', '#354F52', '#2F3E46'],
  cream: ['#160F29', '#246A73', '#368F8B', '#F3DFC1', '#DDBEA8'],
  sky: ['#DCE9F5', '#B7CCE0', '#EEF5FB', '#F2B887', '#8A9BB0'],
  ocean: ['#778DA9', '#415A77', '#1B263B', '#0D1B2A'],
  stone: ['#F3F2EF', '#A9A6A0', '#6F6C67', '#2B2A28'],
  lagoon: ['#E8F1F2', '#B3D7E0', '#6FA3B8', '#2E5E73'],
  mist: ['#E0FBFC', '#C2DFE3', '#9DB4C0', '#5C6B73'],
  slate: ['#F8F9FA', '#DEE2E6', '#ADB5BD', '#495057'],
  mono: ['#F5F5F5', '#C0C0C0', '#8B8B8B', '#1C1C1C'],
};

/** Picks the app's palette. It changes at once and is kept in this browser. */
export function PaletteCard() {
  const { palette, setPalette } = useTheme();
  return (
    <SectionCard title={t.title} description={t.description}>
      <RadioGroup value={palette} onValueChange={(v) => setPalette(v as Palette)} aria-label={t.title} className="grid gap-3 grid-cols-2 lg:grid-cols-5">
        {PALETTES.map((p) => (
          <Label
            key={p}
            htmlFor={`palette-${p}`}
            className="tile flex cursor-pointer flex-col gap-3 rounded-2xl p-2.5 text-sm font-normal has-[[data-state=checked]]:border-primary"
          >
            <span className="flex h-12 overflow-hidden rounded-lg" aria-hidden="true">
              {SWATCHES[p].map((c) => (
                <span key={c} className="flex-1" style={{ backgroundColor: c }} />
              ))}
            </span>
            <span className="flex items-center gap-2 font-medium">
              <RadioGroupItem id={`palette-${p}`} value={p} />
              {t.names[p]}
            </span>
          </Label>
        ))}
      </RadioGroup>
    </SectionCard>
  );
}
