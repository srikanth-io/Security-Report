import type { AiApp } from '../../lib/ai-apps';
import claude from '../../assets/ai-apps/claude.svg';
import claudeCode from '../../assets/ai-apps/claude-code.svg';
import cursor from '../../assets/ai-apps/cursor.svg';
import gemini from '../../assets/ai-apps/gemini.svg';
import openAi from '../../assets/ai-apps/openai.svg';
import openCode from '../../assets/ai-apps/opencode.svg';
import vsCode from '../../assets/ai-apps/vs-code.svg';
import { cn } from '../../lib/utils';
import { Link2 } from '../icons';

// Logos: @lobehub/icons and devicon (both MIT); the marks belong to their owners.
// `color` is false where the brand's own logo is black or white.
const LOGOS: Record<Exclude<AiApp, 'other'>, { src: string; color: boolean }> = {
  claude: { src: claude, color: true },
  claudeCode: { src: claudeCode, color: true },
  chatGpt: { src: openAi, color: false },
  openCode: { src: openCode, color: false },
  cursor: { src: cursor, color: false },
  vsCode: { src: vsCode, color: true },
  gemini: { src: gemini, color: true },
};

/** An AI app's logo in the text colour; in its own colours while the `group` around it is hovered or focused. */
export function AiAppLogo({ app, className }: { app: AiApp; className?: string }) {
  if (app === 'other') return <Link2 aria-hidden="true" className={cn('size-4', className)} />;
  const { src, color } = LOGOS[app];
  const mask = `url("${src}") center / contain no-repeat`;
  const fade = 'absolute inset-0 size-full transition-opacity';
  return (
    <span aria-hidden="true" className={cn('relative size-4 shrink-0', className)}>
      <span
        className={cn(fade, 'bg-current', color && 'group-hover:opacity-0 group-focus-visible:opacity-0')}
        style={{ mask, WebkitMask: mask }}
      />
      {color && <img src={src} alt="" className={cn(fade, 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')} />}
    </span>
  );
}
