import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { messages } from '@security-report/content';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type ErrorCodes = typeof messages.errorCodes;
type ErrorCodeKey = keyof ErrorCodes;

// Maps an API error code to display text from @security-report/content's messages map.
// Falls back to the given text when the code is unknown, keeping the
// "no server-provided display strings" contract on the client side too.
export function codeToText(
  code: string | undefined | null,
  fallback = 'Something went wrong.',
): string {
  if (!code) return fallback;
  const map = messages.errorCodes as Record<string, string>;
  if (map[code]) return map[code];
  // An HTTP status without its own message: the message for its class.
  const http = /^HTTP_([45])\d\d$/.exec(code);
  return (http && map[`HTTP_${http[1]}XX`]) || fallback;
}

export type { ErrorCodeKey };
