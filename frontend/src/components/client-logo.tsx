import { useState } from 'react';
import { cn } from '../lib/utils';

type LogoClient = { id: string; name: string; shortCode: string; hasLogo?: boolean; updatedAt?: string };

const SIZE = {
  sm: 'h-7 w-7 rounded-md text-[10px]',
  md: 'h-10 w-10 rounded-lg text-xs',
  lg: 'h-14 w-14 rounded-xl text-sm',
} as const;

/**
 * A client's company logo on a white tile (logos are drawn for light
 * backgrounds), or its short code when it has none or the image fails.
 * `src` overrides the stored logo, e.g. a preview of a file not yet saved.
 */
export function ClientLogo({
  client,
  size = 'md',
  src,
  className,
}: {
  client: LogoClient;
  size?: keyof typeof SIZE;
  src?: string | null;
  className?: string;
}) {
  const [broken, setBroken] = useState<string | null>(null);
  // updatedAt busts the cache after a new logo is saved.
  const url = src ?? (client.hasLogo ? `/api/clients/getClientLogo/${client.id}?v=${encodeURIComponent(client.updatedAt ?? '')}` : null);
  if (url && broken !== url) {
    return (
      <span className={cn('inline-flex shrink-0 items-center justify-center overflow-hidden border border-border bg-white p-1', SIZE[size], className)}>
        <img src={url} alt="" className="max-h-full max-w-full object-contain" onError={() => setBroken(url)} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn('inline-flex shrink-0 items-center justify-center bg-muted font-mono font-semibold text-muted-foreground', SIZE[size], className)}
    >
      {client.shortCode.slice(0, 3)}
    </span>
  );
}
