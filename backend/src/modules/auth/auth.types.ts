import type { Request } from 'express';

export interface AuthenticatedRequest extends Request {
  session?: {
    sessionId: string;
    userId: string;
    username: string;
    role: string;
    organizationId: string;
    isHost: boolean;
  };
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
  | 'AUTH_FORBIDDEN';
