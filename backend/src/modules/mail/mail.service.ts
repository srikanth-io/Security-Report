import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { isRefused, MailQueue, type Mail } from './mail-queue';

const RETRY_EVERY_MS = 30_000;

/**
 * Outgoing transactional email, over SMTP.
 *
 *   - Development sends to Mailservice in the Supabase group (its inbox is
 *     http://localhost:9000), so no email leaves the PC. Production names a real
 *     provider in SMTP_URL.
 *   - Optional: without SMTP_URL and MAIL_FROM every send is a logged no-op that
 *     returns false. Mail is never on the critical path.
 *   - A send never throws. A mail outage must not fail the request that caused
 *     it (an invite, a password change): the caller carries on, and the email is
 *     kept and tried again for a day (mail-queue.ts).
 */
@Injectable()
export class MailService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger(MailService.name);

  private readonly from = process.env.MAIL_FROM?.trim() ?? '';
  private readonly transport: Transporter | null = createMailTransport();
  private timer?: NodeJS.Timeout;

  constructor(private readonly queue: MailQueue) {}

  onModuleInit() {
    if (!this.enabled) return;
    this.timer = setInterval(() => void this.retryFailed(), RETRY_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  retryFailed() {
    return this.queue.retry((mail) => this.deliver(mail));
  }

  /** Whether mail can actually be sent. False in local dev and when unconfigured. */
  get enabled() {
    return this.transport !== null && this.from.length > 0;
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

  /** Tells an owner that someone asked for an account. The name and email are whatever that person typed. */
  async sendAccountRequested(to: string, params: { username: string; email: string; fullName?: string }) {
    const who = `${params.fullName ? `${params.fullName}, ` : ''}${params.username} (${params.email})`;
    const url = `${this.appUrl()}/settings/people`;
    const subject = 'Someone asked for an account on Security Report Manager';
    const html = [
      `<p>${esc(who)} asked for an account.</p>`,
      `<p>They see nothing until you approve it. <a href="${esc(url)}">Open Settings, People</a> to approve or decline.</p>`,
      `<p>If you don't know this person, decline the request.</p>`,
    ].join('\n');
    const text = `${who} asked for an account.\n\nThey see nothing until you approve it. Approve or decline in Settings, People: ${url}\n\nIf you don't know this person, decline the request.`;
    return this.send(to, subject, html, text);
  }

  async sendAccountApproved(to: string, params: { username: string; signInUrl: string }) {
    const subject = 'Your Security Report Manager account is ready';
    const html = [
      `<p>Your account <strong>${esc(params.username)}</strong> was approved.</p>`,
      `<p><a href="${esc(params.signInUrl)}">Sign in</a> with the password you chose.</p>`,
    ].join('\n');
    const text = `Your account ${params.username} was approved.\n\nSign in with the password you chose: ${params.signInUrl}`;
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

  /** Returns true only when the mail server accepted the message; false also when it will be tried again. */
  private async send(to: string, subject: string, html: string, text: string): Promise<boolean> {
    if (!this.transport || !this.enabled) {
      this.log.debug(`mail disabled; not sending "${subject}" to ${to}`);
      return false;
    }
    try {
      await this.deliver({ to, subject, html, text });
      this.log.log(`sent "${subject}" to ${to}`);
      return true;
    } catch (e) {
      const kept = !isRefused(e) && (await this.queue.add({ to, subject, html, text }));
      this.log.error(`mail send failed for "${subject}" to ${to}${kept ? ', will try again' : ''}: ${(e as Error).message}`);
      return false;
    }
  }

  private deliver(mail: Mail) {
    return this.transport!.sendMail({ from: this.from, ...mail });
  }
}

/** Short timeouts, because the request that sends the mail waits for it. */
function createMailTransport(): Transporter | null {
  const url = process.env.SMTP_URL?.trim();
  if (!url) return null;
  const { protocol, hostname, port, username, password } = new URL(url);
  const secure = protocol === 'smtps:';
  return createTransport({
    host: hostname,
    port: Number(port) || (secure ? 465 : 587),
    secure,
    // A sign-in is never sent over an unencrypted connection.
    requireTLS: !secure && username !== '',
    auth: username ? { user: decodeURIComponent(username), pass: decodeURIComponent(password) } : undefined,
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 10_000,
  });
}

/** Minimal HTML-escape for the few interpolated values (names, URLs, dates). */
function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
