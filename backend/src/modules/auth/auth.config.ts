/**
 * Centralised auth constants. Tweaking a limit means editing this file, not
 * hunting for literals in guards and services.
 */
export const AUTH_COOKIE_NAME = 'vapt_sid';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const SESSION_IDLE_REFRESH_MS = 1000 * 60 * 5; // refresh lastSeen at most every 5 min

export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_MS = 1000 * 60 * 15; // 15 minutes
export const RECOVERY_CODE_COUNT = 10;

// WebAuthn — hardcoded for localhost. The origin is the browser-visible URL,
// which is the Vite dev server (3000) in dev; `rpId` is just `localhost` so
// it covers both the API (3001) and the dev server. Production builds
// override via config.
export const WEBAUTHN_RP_NAME = 'VAPT Report Manager';
export const WEBAUTHN_RP_ID = 'localhost';
export const WEBAUTHN_ORIGIN = 'http://localhost:3000';
export const WEBAUTHN_CHALLENGE_TTL_MS = 60_000;
