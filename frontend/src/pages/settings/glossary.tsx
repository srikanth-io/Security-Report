import { ui } from '@security-report/content';
import { Input } from '../../components/ui/input';
import { Textarea } from '../../components/ui/textarea';
import { InlineList, type FieldSpec } from '../../components/inline-list';

// Glossary (L06c): terms printed in Appendix A of the report.
const t = ui.settings.glossary;

type GlossaryTerm = { id: string; term: string; definition: string };

const fields: FieldSpec<GlossaryTerm>[] = [
  {
    key: 'term',
    required: true,
    label: t.term,
    width: 'w-56',
    renderEditor: (v, onChange) => (
      <Input
        aria-label={t.term}
        value={(v as string) ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t.termPlaceholder}
      />
    ),
  },
  {
    key: 'definition',
    required: true,
    label: t.definition,
    renderEditor: (v, onChange) => (
      <Textarea
        aria-label={t.definition}
        rows={2}
        value={(v as string) ?? ''}
        onChange={(e) => onChange(e.target.value)}
      />
    ),
  },
];

export function GlossarySection() {
  return (
    <InlineList<GlossaryTerm>
      title={t.title}
      description={t.description}
      routes={{ list: "glossary/listGlossary", create: "glossary/createGlossaryTerm", update: "glossary/updateGlossaryTerm", remove: "glossary/deleteGlossaryTerm" }}
      listQueryKey={['glossary']}
      fields={fields}
      empty={t.empty}
      rowSummary={(r) => r.term}
      editMode="sheet"
    />
  );
}
