// Every user-facing string in the product lives here, typed by key.
// A literal string that reaches a component must come from these files.

import reportText from './report-text.json';
import messages from './messages.json';
import labels from './labels.json';

export const content = {
  reportText,
  messages,
  labels,
} as const;

export type Content = typeof content;
export type ErrorCode = keyof typeof messages.errorCodes;
