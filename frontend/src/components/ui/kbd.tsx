import { cn } from '../../lib/utils';

// Keyboard key hint, e.g. <Kbd>Ctrl</Kbd> + <Kbd>K</Kbd>.
export function Kbd({ className, ...props }: React.HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-muted px-1 font-mono text-[11px] text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}
