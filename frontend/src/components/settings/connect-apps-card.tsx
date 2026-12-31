import { useState } from 'react';
import { ui } from '@security-report/content';
import { AI_APPS, type AiApp } from '../../lib/ai-apps';
import { Link2 } from '../icons';
import { Button } from '../ui/button';
import { SectionCard } from '../ui/card';
import { ToggleGroup, ToggleGroupItem } from '../ui/toggle-group';
import { AiAppLogo } from './ai-app-logo';

const t = ui.settings.connect;

/** The AI apps as a gallery; the picked one shows how it connects beside it. */
export function ConnectAppsCard({ onConnect }: { onConnect: (app: AiApp) => void }) {
  const [picked, setPicked] = useState<AiApp>('claude');
  const app = t.apps[picked];
  return (
    <SectionCard title={t.title} description={t.description}>
      <div className="grid items-start gap-6 lg:grid-cols-[3fr_2fr]">
        <ToggleGroup
          type="single"
          value={picked}
          aria-label={t.title}
          className="grid grid-cols-2 gap-2 bg-transparent p-0 sm:grid-cols-4"
          // Radix sends '' when the picked one is clicked again: one app always stays picked.
          onValueChange={(id) => id && setPicked(id as AiApp)}
        >
          {AI_APPS.map((id) => (
            <ToggleGroupItem
              key={id}
              value={id}
              className="group h-28 flex-col gap-3 whitespace-normal border border-border px-2 text-center leading-tight hover:bg-hover data-[state=on]:border-primary data-[state=on]:hover:bg-transparent"
            >
              <AiAppLogo app={id} className="size-7" />
              {t.apps[id].name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>

        <section
          key={picked}
          aria-label={app.name}
          className="group flex flex-col items-start gap-4 duration-300 animate-in fade-in slide-in-from-right-2 motion-reduce:animate-none max-lg:border-t max-lg:border-border max-lg:pt-5 lg:border-l lg:border-border lg:pl-6"
        >
          <div className="flex items-center gap-3">
            <AiAppLogo app={picked} className="size-9" />
            <div>
              <h3 className="font-display text-lg font-semibold leading-tight">{app.name}</h3>
              <p className="text-[13px] text-muted-foreground">{app.kind}</p>
            </div>
          </div>
          <ol className="flex flex-col">
            {app.steps.map((step, i) => (
              <li key={step} className="relative flex gap-3 pb-4 text-sm last:pb-0 [&:not(:last-child)]:before:absolute [&:not(:last-child)]:before:bottom-0 [&:not(:last-child)]:before:left-3 [&:not(:last-child)]:before:top-6 [&:not(:last-child)]:before:w-px [&:not(:last-child)]:before:bg-border">
                <span className="grid size-6 shrink-0 place-items-center rounded-full border border-border text-xs font-semibold tabular-nums">{i + 1}</span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
          <Button onClick={() => onConnect(picked)}>
            <Link2 aria-hidden="true" />
            {t.form.title(app.name)}
          </Button>
        </section>
      </div>
    </SectionCard>
  );
}
