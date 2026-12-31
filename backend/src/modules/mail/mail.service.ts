import { Injectable, Logger } from '@nestjs/common';

/**
 * Outgoing transactional email, through Resend's HTTP API.
 *
 * Design choices, per the hosting decisions of 2026-12-29:
 *   - No SDK dependency: we POST to https://api.resend.com/emails with the
 *     global fetch, so nothing is added to the lockfile.
 *   - Env-driven and OPTIONAL. With no RESEND_API_KEY / MAIL_FROM set (local
 *     dev, or a misconfigured deploy) the service is disabled: every send is a
 *     logged no-op that returns false. Mail is never on the critical path.
 *   - A send never throws. A Resend outage or a network blip must not fail the
 *     request that triggered it (invite creation, a password change). Failures
 *     are logged and swallowed; the caller carries on.
 *
 * Supabase deliberately NOT used for mail: it has no general transactional-mail
 * API (only its own auth emails), and this app keeps its own auth.
 */
@Injectable()
export class MailService {
  private readonly log = new Logger(MailService.name);

  private readonly apiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  private readonly from = process.env.MAIL_FROM?.trim() ?? '';

  /** Whether mail can actually be sent. False in local dev and when unconfigured. */
  get enabled() {
    return this.apiKey.length > 0 && this.from.length > 0;
  }

  /** The browser-visible frontend origin, where invite links resolve (/join#<token>). */
  appUrl() {
    return process.env.APP_URL?.trim().replace(/\/+$/, '') || 'http://localhost:3000';
  }

  /** Invitation to join a company. `acceptUrl` already carries the token in its hash. */
  async sendInvite(to: string, params: { company: string; role: string; acceptUrl: string }) {
    const roleWord = params.role === 'owner' ? 'an owner' : 'a member';
    const subject = `You're invited to ${params.company} on Security Report Manager`;
    const html = [
      `<p>You've been invited to join <strong>${esc(params.company)}</strong> as ${esc(roleWord)} on Security Report Manager.</p>`,
      `<p><a href="${esc(params.acceptUrl)}">Accept the invitation</a> to set up your account.</p>`,
      `<p>This link can be used once and expires in 7 days. If you weren't expecting this, you can ignore this email.</p>`,
    ].join('\n');
    const text = `You've been invited to join ${params.company} as ${roleWord} on Security Report Manager.\n\nAccept the invitation: ${params.acceptUrl}\n\nThis link can be used once and expires in 7 days. If you weren't expecting this, ignore this email.`;
    return this.send(to, subject, html, text);
  }

  /** Security alert after a password is reset or changed. Not a reset link. */
  async sendPasswordChanged(to: string, params: { username: string; at: Date }) {
    const when = params.at.toUTCString();
    const subject = 'Your Security Report Manager password was changed';
    const html = [
      `<p>The password for <strong>${esc(params.username)}</strong> was changed on ${esc(when)}.</p>`,
      `<p>All active sessions and API tokens for this account were signed out.</p>`,
      `<p>If this was you, no action is needed. If it wasn't, contact your administrator immediately.</p>`,
    ].join('\n');
    const text = `The password for ${params.username} was changed on ${when}.\n\nAll active sessions and API tokens for this account were signed out.\n\nIf this was you, no action is needed. If it wasn't, contact your administrator immediately.`;
    return this.send(to, subject, html, text);
  }

  /** The single exit point. Returns true only when Resend accepted the message. */
  private async send(to: string, subject: string, html: string, text: string): Promise<boolean> {
    if (!this.enabled) {
      this.log.debug(`mail disabled; not sending "${subject}" to ${to}`);
      return false;
    }
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: this.from, to, subject, html, text }),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        this.log.error(`Resend rejected "${subject}" to ${to}: HTTP ${res.status} ${detail.slice(0, 300)}`);
        return false;
      }
      this.log.log(`sent "${subject}" to ${to}`);
      return true;
    } catch (e) {
      this.log.error(`mail send failed for "${subject}" to ${to}: ${(e as Error).message}`);
      return false;
    }
  }
}

/** Minimal HTML-escape for the few interpolated values (names, URLs, dates). */
function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
