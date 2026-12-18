import { ApiError } from '../../lib/api';
import { codeToText } from '../../lib/utils';

/** Display text for a failed request: the API code mapped through content. */
export function errorText(e: unknown, fallbackCode = 'HTTP_0'): string {
  return codeToText(e instanceof ApiError ? e.code : fallbackCode);
}

const DATE: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short', year: 'numeric' };
const TIME: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hour12: false };

/** "02 Dec 2026" */
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', DATE);
}

/** "02 Dec 2026, 17:31" */
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { ...DATE, ...TIME });
}
