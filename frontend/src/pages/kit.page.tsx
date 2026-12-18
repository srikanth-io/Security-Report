// /kit — component gallery. Mirrors the component sections of the reference
// file so each shared component can be compared in light and dark.
import { useState } from 'react';
import { Ellipsis, Plus, Trash2 } from 'lucide-react';
import { ui } from '@vapt/content';
import { Page, PageHeader, Stack, StatCard, EmptyState, KeyValueList, LockedBanner, Field, FieldGrid, Mono } from '../components/page';
import { Button } from '../components/ui/button';
import { SectionCard } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Select } from '../components/ui/select';
import { Textarea } from '../components/ui/textarea';
import { Checkbox } from '../components/ui/checkbox';
import { Switch } from '../components/ui/switch';
import { Tabs, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Alert } from '../components/ui/alert';
import { Skeleton, Progress } from '../components/ui/misc';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../components/ui/dialog';
import { ConfirmDialog } from '../components/ui/alert-dialog';
import { SeverityBadge } from '../components/severity-badge';
import { StatusBadge, RoundBadge, PhaseBadge, ResultBadge } from '../components/status-badge';
import { MathLoader, JobLoader } from '../components/math-loader';
import { OtpInput } from '../components/otp-input';
import { useToast } from '../providers/toast.provider';
import { SEVERITY_ORDER } from '../lib/status';
import { RadioGroup, RadioGroupItem } from '../components/ui/radio-group';
import { Label } from '../components/ui/label';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from '../components/ui/table';

const t = ui.kit;
const STATUSES = ['Potential', 'Confirmed', 'Retest Required', 'Retest Failed', 'Closed', 'Reopened', 'Not Confirmed', 'False Positive'];

export function KitPage() {
  const toast = useToast();
  const [dialog, setDialog] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [on, setOn] = useState(true);
  const [otp, setOtp] = useState('482');

  return (
    <Page back={{ to: '/', label: ui.common.back.dashboard }} crumbs={[ui.common.crumbs.home, t.crumb]}>
      <Stack>
        <PageHeader title={t.title} subtitle={t.subtitle} />

        <SectionCard title={t.sections.button}>
          <Stack>
            <div className="flex flex-wrap items-center gap-3">
              <Button>{t.button.primary}</Button>
              <Button variant="secondary">{t.button.secondary}</Button>
              <Button variant="outline">{t.button.outline}</Button>
              <Button variant="ghost">{t.button.ghost}</Button>
              <Button variant="destructive">{t.button.destructive}</Button>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="sm">{t.button.small}</Button>
              <Button variant="outline"><Plus aria-hidden="true" />{t.button.withIcon}</Button>
              <Button variant="outline" size="icon" aria-label={t.button.more}><Ellipsis aria-hidden="true" /></Button>
              <Button disabled>{t.button.disabled}</Button>
              <Button loading>{t.button.saving}</Button>
              <Button variant="outline" loading>{t.button.saving}</Button>
            </div>
          </Stack>
        </SectionCard>

        <SectionCard title={t.sections.severity} description={t.badgeNote}>
          <div className="flex flex-wrap items-center gap-3">
            {SEVERITY_ORDER.map((s) => <SeverityBadge key={s} severity={s} />)}
            {SEVERITY_ORDER.slice(0, 4).map((s, i) => <SeverityBadge key={s} severity={s} count={i * 3} />)}
          </div>
        </SectionCard>

        <SectionCard title={t.sections.status}>
          <Stack>
            <div className="flex flex-wrap items-center gap-3">
              {STATUSES.map((s) => <StatusBadge key={s} status={s} />)}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <RoundBadge status="draft" />
              <RoundBadge status="issued" />
              <RoundBadge status="issued" locked />
              <PhaseBadge phase="before" />
              <PhaseBadge phase="after" />
              <ResultBadge result="pass" />
              <ResultBadge result="fail" />
              <ResultBadge result="n/a" />
            </div>
          </Stack>
        </SectionCard>

        <SectionCard title={t.sections.inputs}>
          <Stack>
            <FieldGrid>
              <Field label={t.input.default} htmlFor="kit-a"><Input id="kit-a" defaultValue={t.input.default} /></Field>
              <Field label={t.input.placeholderLabel} htmlFor="kit-b"><Input id="kit-b" placeholder={t.input.placeholder} /></Field>
              <Field label={t.input.hintLabel} htmlFor="kit-c" hint={t.input.hint}><Input id="kit-c" mono /></Field>
              <Field label={t.input.errorLabel} htmlFor="kit-d" error={t.input.error}><Input id="kit-d" aria-invalid /></Field>
              <Field label={t.input.disabledLabel} htmlFor="kit-e"><Input id="kit-e" disabled defaultValue={t.input.disabledValue} /></Field>
              <Field label={t.input.select} htmlFor="kit-f">
                <Select id="kit-f"><option>{t.input.optionA}</option><option>{t.input.optionB}</option></Select>
              </Field>
            </FieldGrid>
            <Field label={t.input.textarea} htmlFor="kit-g"><Textarea id="kit-g" /></Field>
          </Stack>
        </SectionCard>

        <SectionCard title={t.sections.choice}>
          <div className="flex flex-wrap items-center gap-6">
            <Checkbox label={t.choice.checkbox} defaultChecked />
            <RadioGroup defaultValue="a" aria-label={t.choice.radioA} className="flex flex-row gap-6">
              <div className="flex items-center gap-2 text-sm">
                <RadioGroupItem id="kit-ra" value="a" />
                <Label htmlFor="kit-ra">{t.choice.radioA}</Label>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <RadioGroupItem id="kit-rb" value="b" />
                <Label htmlFor="kit-rb">{t.choice.radioB}</Label>
              </div>
            </RadioGroup>
            <div className="flex items-center gap-2.5">
              <Switch checked={on} onCheckedChange={setOn} aria-label={t.choice.switch} />
              <span>{t.choice.switch}</span>
            </div>
          </div>
        </SectionCard>

        <SectionCard title={t.sections.tabs}>
          <Tabs defaultValue="a">
            <TabsList>
              {(['a', 'b', 'c', 'd'] as const).map((k) => <TabsTrigger key={k} value={k}>{t.tabs[k]}</TabsTrigger>)}
            </TabsList>
          </Tabs>
        </SectionCard>

        <SectionCard title={t.sections.alert}>
          <Stack>
            <Alert title={t.alert.infoTitle}>{t.alert.infoBody}</Alert>
            <Alert variant="success" title={t.alert.okTitle}>{t.alert.okBody}</Alert>
            <Alert variant="warning" title={t.alert.warnTitle}>{t.alert.warnBody}</Alert>
            <Alert variant="error" title={t.alert.errTitle}>{t.alert.errBody}</Alert>
          </Stack>
        </SectionCard>

        <SectionCard title={t.sections.feedback}>
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={() => toast.success(t.feedback.savedTitle)}>{t.feedback.success}</Button>
            <Button variant="outline" onClick={() => toast.error(t.feedback.failedTitle, t.feedback.failedBody)}>{t.feedback.error}</Button>
            <Button variant="outline" onClick={() => toast.info(t.feedback.infoTitle, t.feedback.infoBody)}>{t.feedback.info}</Button>
            <Button
              variant="outline"
              onClick={() => {
                const job = toast.loading(t.feedback.loadingTitle);
                setTimeout(() => job.done(t.feedback.loadingDone), 2000);
              }}
            >
              {t.feedback.loading}
            </Button>
            <Button
              variant="outline"
              onClick={() => toast.snackbar(t.feedback.snack)}
            >
              {t.feedback.snackbar}
            </Button>
          </div>
        </SectionCard>

        <SectionCard title={t.sections.loaders}>
          <Stack>
            <div className="grid grid-cols-3 gap-4">
              <div className="flex flex-col items-start gap-2.5"><MathLoader size={120} /><div className="text-[13px] font-semibold">{t.loaders.spiral}</div></div>
            </div>
            <JobLoader label={t.loaders.job} detail={t.loaders.jobDetail} />
          </Stack>
        </SectionCard>

        <SectionCard title={t.sections.skeleton}>
          <Stack>
            <Skeleton className="h-5 w-2/5" />
            <Skeleton className="h-3.5 w-[90%]" />
            <Progress value={60} label={t.progress} />
          </Stack>
        </SectionCard>

        <div className="grid grid-cols-3 gap-4">
          <StatCard label={t.stat.label} value={25} note={t.stat.note} />
          <div className="col-span-2">
            <SectionCard title={t.card.title} description={t.card.description} action={<Button variant="outline" size="sm">{t.card.action}</Button>}>
              {t.card.body}
            </SectionCard>
          </div>
        </div>

        <SectionCard title={t.sections.table} pad="xs">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead scope="col">{t.table.id}</TableHead>
                <TableHead scope="col">{t.table.severity}</TableHead>
                <TableHead scope="col">{t.table.title}</TableHead>
                <TableHead scope="col">{t.table.status}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {SEVERITY_ORDER.slice(0, 3).map((s, i) => (
                <TableRow key={s}>
                  <TableHead scope="row"><Mono>{`F-00${i + 1}`}</Mono></TableHead>
                  <TableCell><SeverityBadge severity={s} /></TableCell>
                  <TableCell>{t.table.sampleTitle}</TableCell>
                  <TableCell><StatusBadge status={STATUSES[i + 1]!} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </SectionCard>

        <SectionCard title={t.sections.empty}>
          <EmptyState title={t.empty.title} body={t.empty.body} actions={<Button><Plus aria-hidden="true" />{t.empty.action}</Button>} />
        </SectionCard>

        <SectionCard title={t.sections.dialogs}>
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => setDialog(true)}>{t.dialog.open}</Button>
            <Button variant="outline" onClick={() => setConfirm(true)}>{t.dialog.openConfirm}</Button>
          </div>
          <Dialog open={dialog} onOpenChange={setDialog}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{t.dialog.title}</DialogTitle>
                <DialogDescription>{t.dialog.body}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialog(false)}>{ui.common.actions.cancel}</Button>
                <Button onClick={() => setDialog(false)}>{ui.common.actions.save}</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
          <ConfirmDialog
            open={confirm}
            onOpenChange={setConfirm}
            title={t.dialog.confirmTitle}
            description={t.dialog.confirmBody}
            confirmLabel={ui.common.actions.delete}
            cancelLabel={ui.common.actions.cancel}
            icon={<Trash2 aria-hidden="true" />}
            onConfirm={() => setConfirm(false)}
          />
        </SectionCard>

        <SectionCard title={t.sections.misc}>
          <Stack>
            <LockedBanner>{t.misc.locked}</LockedBanner>
            <KeyValueList
              className="max-w-[420px]"
              rows={[
                { label: t.misc.file, value: 'report-R2.pdf', mono: true },
                { label: t.misc.pages, value: 118 },
                { label: t.misc.hash, value: '7c1e…f20d', mono: true },
              ]}
            />
            <OtpInput value={otp} onChange={setOtp} />
          </Stack>
        </SectionCard>
      </Stack>
    </Page>
  );
}
