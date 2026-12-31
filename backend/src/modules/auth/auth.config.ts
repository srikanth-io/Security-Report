/**
 * Centralised auth constants. Tweaking a limit means editing this file, not
 * hunting for literals in guards and services.
 */
export const AUTH_COOKIE_NAME = 'security_report_sid';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const SESSION_IDLE_REFRESH_MS = 1000 * 60 * 5; // refresh lastSeen at most every 5 min

export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_MS = 1000 * 60 * 15; // 15 minutes
export const RECOVERY_CODE_COUNT = 10;

// WebAuthn. The origin is the browser-visible URL: SITE_HOST over HTTPS when
// deployed, the Vite dev server (3000) in development.
const SITE_HOST = process.env.SITE_HOST?.trim();
export const WEBAUTHN_RP_NAME = 'Security Report Manager';
export const WEBAUTHN_RP_ID = SITE_HOST || 'localhost';
export const WEBAUTHN_ORIGIN = SITE_HOST ? `https://${SITE_HOST}` : 'http://localhost:3000';
export const WEBAUTHN_CHALLENGE_TTL_MS = 60_000;
