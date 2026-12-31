import { ui } from '@security-report/content';
import { Input } from '../../components/ui/input';
import { InlineList, type FieldSpec } from '../../components/inline-list';

// References (L06d): standards and guides cited in Appendix A.
const t = ui.settings.references;

type Reference = { id: string; label: string; url: string };

const fields: FieldSpec<Reference>[] = [
  {
    key: 'label',
    required: true,
    label: t.label,
    width: 'w-64',
    renderEditor: (v, onChange) => (
      <Input
        aria-label={t.label}
        value={(v as string) ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t.labelPlaceholder}
      />
    ),
  },
  {
    key: 'url',
    label: t.url,
    renderCell: (r) => (
      <a
        className="break-all font-mono text-[13px] text-foreground underline underline-offset-4"
        href={r.url}
        target="_blank"
        rel="noreferrer"
      >
        {r.url}
      </a>
    ),
    renderEditor: (v, onChange) => (
      <Input
        mono
        aria-label={t.url}
        value={(v as string) ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t.urlPlaceholder}
      />
    ),
  },
];

export function ReferencesSection() {
  return (
    <InlineList<Reference>
      title={t.title}
      description={t.description}
      routes={{ list: "references/listReferences", create: "references/createReference", update: "references/updateReference", remove: "references/deleteReference" }}
      listQueryKey={['references']}
      fields={fields}
      empty={t.empty}
      rowSummary={(r) => r.label}
      editMode="sheet"
    />
  );
}
