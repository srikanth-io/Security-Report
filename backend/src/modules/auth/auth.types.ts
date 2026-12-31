import type { Request } from 'express';
import type { TokenScope } from './api-token';

export interface AuthenticatedRequest extends Request {
  session?: {
    sessionId: string;
    userId: string;
    username: string;
    role: string;
    organizationId: string;
    isHost: boolean;
    /** Set when an API token signed this request, not a browser session. */
    apiToken?: { name: string; scope: TokenScope };
  };
  /** Set by a public route that changed a company's people, so its open screens are told (modules/live). */
  changedCompany?: string;
}

export type ErrCode =
  | 'AUTH_INVALID_CREDENTIALS'
  | 'AUTH_LOCKED_OUT'
  | 'AUTH_SESSION_EXPIRED'
  | 'AUTH_SETUP_ALREADY_DONE'
  | 'AUTH_SETUP_REQUIRED'
  | 'AUTH_TOTP_INVALID'
  | 'AUTH_TOTP_NOT_SET'
  | 'AUTH_TOTP_ALREADY_SET'
  | 'AUTH_PASSKEY_UNKNOWN'
  | 'AUTH_PASSKEY_VERIFY_FAILED'
  | 'AUTH_PASSKEY_NAME_TAKEN'
  | 'AUTH_CHALLENGE_EXPIRED'
  | 'AUTH_RECOVERY_INVALID'
  | 'AUTH_RESET_REFUSED'
  | 'AUTH_ACCOUNT_TAKEN'
  | 'AUTH_APPROVAL_PENDING'
  | 'AUTH_TOKEN_INVALID'
  | 'AUTH_TOKEN_LIMIT'
  | 'AUTH_UNAVAILABLE'
  | 'AUTH_FORBIDDEN';
