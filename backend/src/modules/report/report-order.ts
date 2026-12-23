/**
 * Report order: severity, then score descending, with every sub-finding
 * directly after its parent. A sub-finding whose parent is not in the round
 * takes its own place.
 */
const SEVERITY_ORDER = ['Critical', 'High', 'Medium', 'Low', 'Informational'];
const rank = (severity: string) => {
  const i = SEVERITY_ORDER.indexOf(severity);
  return i === -1 ? SEVERITY_ORDER.length : i;
};

export function inReportOrder<T extends { severity: string; cvssScore: number; finding: { id: string; code: string; parentId: string | null } }>(
  snapshots: T[],
): T[] {
  const sorted = [...snapshots].sort(
    (a, b) => rank(a.severity) - rank(b.severity) || b.cvssScore - a.cvssScore || a.finding.code.localeCompare(b.finding.code),
  );
  const present = new Set(sorted.map((s) => s.finding.id));
  const isChild = (s: T) => !!s.finding.parentId && present.has(s.finding.parentId);
  return sorted
    .filter((s) => !isChild(s))
    .flatMap((s) => [
      s,
      ...sorted
        .filter((c) => c.finding.parentId === s.finding.id)
        .sort((a, b) => a.finding.code.localeCompare(b.finding.code)),
    ]);
}
