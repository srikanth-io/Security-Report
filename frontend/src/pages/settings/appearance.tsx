import { ui } from '@vapt/content';
import { cn } from '../../lib/utils';
import { SectionCard } from '../../components/ui/card';
import { useTheme, type ThemeChoice } from '../../providers/theme.provider';

// Appearance (L06): theme picker. The choice is kept on this device by the
// theme provider.
const t = ui.settings.appearance;

const CHOICES: ThemeChoice[] = ['light', 'dark', 'system'];

export function AppearanceSection() {
  const { choice, set } = useTheme();

  return (
    <SectionCard title={t.title} description={t.description} className="max-w-[560px]">
      <div role="group" aria-label={t.group} className="grid grid-cols-3 gap-2.5">
        {CHOICES.map((c) => {
          const selected = c === choice;
          return (
            <button
              key={c}
              type="button"
              aria-pressed={selected}
              onClick={() => set(c)}
              className={cn(
                'rounded-xl border bg-background p-3 text-left text-sm font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
                selected ? 'border-primary ring-1 ring-primary' : 'border-border',
              )}
            >
              {t.options[c].label}
              <div className="text-xs font-normal text-muted-foreground">{t.options[c].hint}</div>
            </button>
          );
        })}
      </div>
    </SectionCard>
  );
}
