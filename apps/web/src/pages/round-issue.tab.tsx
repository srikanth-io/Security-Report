import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Lock,
  RefreshCcw,
  Rocket,
  Shield,
} from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { codeToText, cn } from '../lib/utils';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { useToast } from '../providers/toast.provider';

type ValidationItem = {
  code: string;
  entity?: string;
  entityId?: string;
  childId?: string;
  label?: string | null;
};

type ValidationResponse = {
  blocking: ValidationItem[];
  warnings: ValidationItem[];
};

type IssuedRound = {
  id: string;
  status: 'draft' | 'issued';
  label: string;
  issuedAt: string | null;
  pdfPath: string | null;
  pdfSha256: string | null;
};

/**
 * Preview + issue flow for a round. Left pane renders the HTML preview
 * in an iframe (same-origin to the SPA, so the session cookie flows and
 * the backend's CSP keeps the content sandboxed). Right pane runs the
 * validator and, when there are zero blockers, lets the tester issue
 * the round — one click, with a confirmation dialog because issuing
 * is irreversible.
 */
export function IssueTab({
  roundId,
  roundLabel,
  roundStatus,
  pdfSha256,
}: {
  roundId: string;
  roundLabel: string;
  roundStatus: 'draft' | 'issued';
  pdfSha256: string | null;
}) {
  const qc = useQueryClient();
  const { push } = useToast();
  const [result, setResult] = useState<ValidationResponse | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  // The preview endpoint is same-origin to the SPA via the Vite proxy,
  // so the HttpOnly session cookie goes with the iframe request. The
  // proxied response carries the backend's CSP so even malicious finding
  // text can't execute. A cache-busting token prevents the browser from
  // serving the stale HTML after Save writes update the DB.
  const [previewKey, setPreviewKey] = useState(0);
  const previewUrl = useMemo(
    () => `/api/rounds/${roundId}/report.html?v=${previewKey}`,
    [roundId, previewKey],
  );
  const pdfUrl = `/api/rounds/${roundId}/report.pdf`;

  const validate = useMutation({
    mutationFn: () => api.post<ValidationResponse>(`/rounds/${roundId}/validate`, {}),
    onSuccess: (data) => {
      setResult(data);
      if (data.blocking.length === 0) {
        push({
          title: 'Ready to issue',
          description:
            data.warnings.length > 0
              ? `${data.warnings.length} warning${data.warnings.length === 1 ? '' : 's'} to acknowledge.`
              : 'No warnings.',
        });
      } else {
        push({
          title: `${data.blocking.length} blocker${data.blocking.length === 1 ? '' : 's'}`,
          description: 'Fix each item, then re-run validate.',
          variant: 'destructive',
        });
      }
    },
    onError: (e) => {
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      push({ title: 'Validate failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  const issue = useMutation({
    mutationFn: () => api.post<IssuedRound>(`/rounds/${roundId}/issue`, {}),
    onSuccess: (data) => {
      setConfirmOpen(false);
      qc.invalidateQueries({ queryKey: ['round', roundId] });
      qc.invalidateQueries({ queryKey: ['rounds'] });
      push({
        title: 'Round issued',
        description: `${data.label} is locked. PDF frozen at ${data.pdfSha256?.slice(0, 12) ?? ''}…`,
      });
      // force the preview iframe to reload against the now-issued endpoint
      setPreviewKey((n) => n + 1);
    },
    onError: (e) => {
      setConfirmOpen(false);
      const code = e instanceof ApiError ? e.code : 'HTTP_0';
      if (code === 'ROUND_HAS_BLOCKING_ISSUES' && e instanceof ApiError && e.detail) {
        setResult(e.detail as ValidationResponse);
      }
      push({ title: 'Issue failed', description: codeToText(code), variant: 'destructive' });
    },
  });

  const locked = roundStatus === 'issued';
  const canIssue =
    !locked && result !== null && result.blocking.length === 0 && !issue.isPending;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1fr_380px] gap-6">
      <Card className="min-h-[600px]">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              {locked && <Lock className="h-4 w-4 text-muted-foreground" />}
              Report preview
            </CardTitle>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewKey((n) => n + 1)}
                title="Reload preview"
              >
                <RefreshCcw className="h-3.5 w-3.5 mr-1" /> Refresh
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={previewUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-3.5 w-3.5 mr-1" /> Open in new tab
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={pdfUrl} target="_blank" rel="noreferrer">
                  <Download className="h-3.5 w-3.5 mr-1" /> Download PDF
                </a>
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <iframe
            key={previewKey}
            src={previewUrl}
            title={`Round ${roundLabel} report preview`}
            // Same-origin needed for the session cookie; sandbox restricts the
            // preview from running scripts even though the backend already
            // disables them server-side.
            sandbox="allow-same-origin"
            className="w-full h-[800px] rounded-b-lg border-t bg-paper"
          />
        </CardContent>
      </Card>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Shield className="h-4 w-4" />
              Validate
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted-foreground">
              Runs every blocking check and warning against this round. Blockers must be
              zero before the round can be issued.
            </p>
            <Button
              onClick={() => validate.mutate()}
              disabled={validate.isPending || locked}
              className="w-full"
            >
              {validate.isPending ? 'Validating…' : 'Run validation'}
            </Button>

            {result && (
              <div className="pt-3 space-y-3">
                <Summary
                  label="Blockers"
                  count={result.blocking.length}
                  variant={result.blocking.length === 0 ? 'ok' : 'blocker'}
                />
                <ItemList items={result.blocking} variant="blocker" />

                <Summary
                  label="Warnings"
                  count={result.warnings.length}
                  variant={result.warnings.length === 0 ? 'ok' : 'warning'}
                />
                <ItemList items={result.warnings} variant="warning" />
              </div>
            )}
          </CardContent>
        </Card>

        <Card className={cn(locked ? 'border-sev-low/40 bg-sev-low/5' : canIssue ? 'border-primary/40 bg-primary/5' : undefined)}>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              {locked ? <Lock className="h-4 w-4" /> : <Rocket className="h-4 w-4" />}
              {locked ? 'Issued' : 'Issue round'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {locked ? (
              <>
                <p className="text-sm">
                  {roundLabel} is locked. Every write to this round returns{' '}
                  <code className="font-mono text-xs">ROUND_LOCKED</code>.
                </p>
                {pdfSha256 && (
                  <p className="text-xs text-muted-foreground font-mono break-all">
                    SHA-256: {pdfSha256}
                  </p>
                )}
                <Button variant="outline" asChild className="w-full">
                  <a href={pdfUrl} target="_blank" rel="noreferrer">
                    <Download className="h-4 w-4 mr-2" /> Download issued PDF
                  </a>
                </Button>
              </>
            ) : (
              <>
                <p className="text-xs text-muted-foreground">
                  Issuing renders the final PDF, writes it to disk, records its SHA-256,
                  and locks every write to this round. Create a correction round to
                  revise issued text.
                </p>
                <Button
                  onClick={() => setConfirmOpen(true)}
                  disabled={!canIssue}
                  className="w-full"
                >
                  <Rocket className="h-4 w-4 mr-2" />
                  {issue.isPending ? 'Issuing…' : 'Issue round'}
                </Button>
                {result === null && (
                  <p className="text-xs text-muted-foreground">
                    Run validation first.
                  </p>
                )}
                {result && result.blocking.length > 0 && (
                  <p className="text-xs text-destructive">
                    {result.blocking.length} blocker
                    {result.blocking.length === 1 ? '' : 's'} remain.
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue {roundLabel}?</DialogTitle>
            <DialogDescription>
              This renders the PDF, writes it to disk, records its SHA-256, and locks
              every write to this round. Issued rounds are read-only; fix mistakes with
              a correction round.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Cancel
            </Button>
            <Button onClick={() => issue.mutate()} disabled={issue.isPending}>
              <Rocket className="h-4 w-4 mr-2" />
              {issue.isPending ? 'Issuing…' : `Issue ${roundLabel}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Summary({
  label,
  count,
  variant,
}: {
  label: string;
  count: number;
  variant: 'ok' | 'blocker' | 'warning';
}) {
  const color =
    variant === 'ok'
      ? 'text-ok'
      : variant === 'blocker'
      ? 'text-destructive'
      : 'text-sev-medium';
  const Icon = variant === 'ok' ? CheckCircle2 : variant === 'blocker' ? AlertCircle : AlertTriangle;
  return (
    <div className={cn('flex items-center justify-between text-sm', color)}>
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4" />
        <span className="font-medium">{label}</span>
      </div>
      <span className="font-mono">{count}</span>
    </div>
  );
}

function ItemList({ items, variant }: { items: ValidationItem[]; variant: 'blocker' | 'warning' }) {
  if (items.length === 0) return null;
  const color = variant === 'blocker' ? 'border-destructive/30 bg-destructive/5' : 'border-sev-medium/30 bg-sev-medium/5';
  return (
    <ul className="space-y-1 max-h-64 overflow-y-auto pr-1">
      {items.map((it, i) => (
        <li
          key={`${it.code}-${it.entityId ?? ''}-${i}`}
          className={cn('rounded border p-2 text-xs', color)}
        >
          <div className="font-mono font-semibold">{it.code}</div>
          {it.label && <div className="text-muted-foreground mt-0.5">{it.label}</div>}
          {it.entity && (
            <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">
              {it.entity}
              {it.entityId ? ` · ${it.entityId.slice(0, 8)}` : ''}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
