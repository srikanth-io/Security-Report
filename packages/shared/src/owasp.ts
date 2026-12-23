/** OWASP Top 10:2025, as published. */
export const OWASP_TOP_10_2025: string[] = [
  'A01:2025 Broken Access Control',
  'A02:2025 Security Misconfiguration',
  'A03:2025 Software Supply Chain Failures',
  'A04:2025 Cryptographic Failures',
  'A05:2025 Injection',
  'A06:2025 Insecure Design',
  'A07:2025 Authentication Failures',
  'A08:2025 Software or Data Integrity Failures',
  'A09:2025 Security Logging and Alerting Failures',
  'A10:2025 Mishandling of Exceptional Conditions',
];

/**
 * Earlier versions of the app offered the 2021 category names under 2025
 * codes, and findings were saved that way. The name says what the tester
 * meant, so it decides the 2025 category.
 */
const MOVED: Record<string, string> = {
  'cryptographic failures': 'A04',
  injection: 'A05',
  'insecure design': 'A06',
  'security misconfiguration': 'A02',
  'vulnerable and outdated components': 'A03',
  'identification and authentication failures': 'A07',
  'software and data integrity failures': 'A08',
  'security logging and monitoring failures': 'A09',
  // SSRF is part of Broken Access Control in 2025.
  'server-side request forgery': 'A01',
  'server-side request forgery (ssrf)': 'A01',
};

/** The 2025 label for a saved one; anything unrecognised is returned as it is. */
export function owaspTop10Label(saved: string): string {
  const m = /^A\d\d:2025\s+(.+)$/.exec(saved.trim());
  const code = m && MOVED[m[1].toLowerCase()];
  return (code && OWASP_TOP_10_2025.find((c) => c.startsWith(code))) || saved;
}
