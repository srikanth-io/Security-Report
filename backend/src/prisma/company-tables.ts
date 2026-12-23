/**
 * Tables that hold a company's data. Each has organizationId and a row-level
 * security policy; the vapt_app role may read and write only these.
 */
export const COMPANY_TABLES = [
  'Client',
  'Engagement',
  'ScopeAsset',
  'ScopeNote',
  'ToolUsed',
  'MethodPhase',
  'TestCase',
  'TestAccount',
  'IncidentLog',
  'Round',
  'RoundNarrative',
  'RoadmapBucket',
  'RoadmapItem',
  'Finding',
  'FindingSnapshot',
  'Step',
  'RemediationItem',
  'Evidence',
  'FindingLink',
  'LibraryFinding',
  'GlossaryTerm',
  'Reference',
  'EnumItem',
  'EnumRun',
  'ChecklistTemplate',
  'ChecklistItem',
  'AppSetting',
  'FileBlob',
] as const;
