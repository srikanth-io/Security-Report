import { ui } from '@security-report/content';
import { AI_APPS } from '../../lib/ai-apps';
import { formatDate, formatDateTime } from '../../pages/settings/util';
import { KeyRound, Trash2 } from '../icons';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { AiAppLogo } from './ai-app-logo';
import type { TokenScope } from './api-token-dialogs';

export type ApiToken = { id: string; name: string; scope: TokenScope; createdAt: string; expiresAt: string; lastUsedAt: string | null };

const t = ui.settings.apiTokens;

/** The app a token was most likely made for: tokens are named after it unless the person renames them. */
const appOf = (name: string) =>
  AI_APPS.filter((id) => id !== 'other' && name.startsWith(ui.settings.connect.apps[id].name)).sort(
    (a, b) => ui.settings.connect.apps[b].name.length - ui.settings.connect.apps[a].name.length,
  )[0];

/** One card per token: whose it is, what it may do, and how much of its life is left. */
export function ApiTokenCards({ tokens, onRevoke }: { tokens: readonly ApiToken[]; onRevoke: (token: ApiToken) => void }) {
  return (
    <ul className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,20rem),1fr))]">
      {tokens.map((k) => {
        const app = appOf(k.name);
        const start = Date.parse(k.createdAt);
        const end = Date.parse(k.expiresAt);
        const left = Math.min(1, Math.max(0, (end - Date.now()) / (end - start)));
        return (
          <li key={k.id} className="group flex flex-col gap-4 rounded-lg border border-border p-4">
            <div className="flex items-center gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-md border border-border">
                {app ? <AiAppLogo app={app} className="size-5" /> : <KeyRound aria-hidden="true" className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-sm font-semibold">{k.name}</h3>
                <p className="text-[13px] text-muted-foreground">{t.scopes[k.scope]}</p>
              </div>
              {left === 0 && <Badge tone="high">{t.expired}</Badge>}
              <Button variant="destructive" size="icon-sm" aria-label={t.revokeLabel(k.name)} label={t.revoke} onClick={() => onRevoke(k)}>
                <Trash2 aria-hidden="true" />
              </Button>
            </div>
            <div aria-hidden="true" className="h-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary" style={{ width: `${left * 100}%` }} />
            </div>
            <dl className="grid grid-cols-3 gap-3 text-[13px]">
              {[
                [t.columns.created, formatDate(k.createdAt)],
                [t.columns.expires, formatDate(k.expiresAt)],
                [t.columns.lastUsed, k.lastUsedAt ? formatDateTime(k.lastUsedAt) : t.never],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}
