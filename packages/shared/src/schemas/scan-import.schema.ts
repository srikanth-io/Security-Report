import { z } from 'zod';

// Findings import from scanner output (Burp, nuclei, nmap NSE). The preview
// step parses the file into candidates; the import step writes the ones the
// tester kept as Potential findings in the draft round.
export const SCAN_FORMATS = ['burp-xml', 'nuclei-jsonl', 'nmap-xml'] as const;
export type ScanFormat = (typeof SCAN_FORMATS)[number];

export const SCANNER_SEVERITIES = ['critical', 'high', 'medium', 'low', 'info'] as const;

export const ScanCandidate = z.object({
  key: z.string().max(300),
  source: z.enum(['burp', 'nuclei', 'nmap']),
  title: z.string().trim().min(1).max(200),
  scannerSeverity: z.enum(SCANNER_SEVERITIES),
  confidence: z.string().max(40).optional(),
  affectedAsset: z.string().max(400).optional(),
  instances: z.array(z.string().max(500)).max(200).default([]),
  description: z.array(z.string().max(8000)).max(40).default([]),
  impact: z.array(z.string().max(2000)).max(20).default([]),
  remediation: z.array(z.string().max(2000)).max(20).default([]),
  references: z.array(z.string().max(500)).max(30).default([]),
  cweIds: z.array(z.string().max(16)).max(10).default([]),
  cvssVector: z.string().max(120).optional(),
  stepCommand: z.string().max(4000).optional(),
});
export type ScanCandidate = z.infer<typeof ScanCandidate>;

export const ImportScanFindings = z.object({
  candidates: z.array(ScanCandidate).min(1).max(500),
});
export type ImportScanFindings = z.infer<typeof ImportScanFindings>;
