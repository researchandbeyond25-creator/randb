import { query, queryOne } from '../db';
import { smtpConfigured } from '../mail';
import { liveSendEnabled, transportInUse } from './send';

/**
 * GP-07.3 — delivery diagnostics.
 *
 * ## The one rule
 *
 * No credential, no host name, no user name and no password appears here or in anything
 * this module returns. Every check answers "is this configured" with a yes or a no. An
 * administrator who needs to know *which* server is configured can read the deployment's
 * environment; an admin panel that prints it has turned a settings screen into a
 * credential-disclosure route.
 *
 * ## No live test
 *
 * There is no "send a test email" button and no SMTP handshake. Opening a connection to a
 * mail server from the admin panel is an outbound request to a third party, and GP-07
 * authorises none. The checks below read configuration and this system's own delivery
 * records, which is enough to answer every question an owner actually has: is mail
 * configured, is live sending on, and did anything fail recently.
 */

export type DiagnosticState = 'verified' | 'configured' | 'missing' | 'production' | 'deferred';

export type DiagnosticCheck = {
  key: string;
  label: string;
  state: DiagnosticState;
  detail: string;
};

export type DeliveryFailure = {
  failure_category: string;
  n: number;
  last_at: string;
};

export async function deliveryDiagnostics(): Promise<{
  checks: DiagnosticCheck[];
  failures: DeliveryFailure[];
  recent: { status: string; n: number }[];
  automatic: { status: string; n: number }[];
}> {
  const checks: DiagnosticCheck[] = [];
  const configured = smtpConfigured();

  checks.push({
    key: 'smtp_host',
    label: 'A mail server is configured',
    state: configured ? 'configured' : 'missing',
    detail: configured
      ? 'SMTP_HOST is set. Whether that server accepts mail from this deployment has not been tested from here, because no connection is opened.'
      : 'SMTP_HOST is not set. Automatic enquiry emails record "not configured" rather than failing, and an individual send would do the same.',
  });

  checks.push({
    key: 'mail_from',
    label: 'A sender address is configured',
    state: process.env.MAIL_FROM || process.env.SMTP_USER ? 'configured' : 'missing',
    detail: 'Read from MAIL_FROM, falling back to the SMTP user. The value itself is not shown.',
  });

  checks.push({
    key: 'auth',
    label: 'Mail server authentication is configured',
    state: process.env.SMTP_USER ? 'configured' : 'missing',
    detail: process.env.SMTP_USER
      ? 'A user name is set, so the transport will authenticate. Neither the user name nor the password is displayed anywhere in this panel.'
      : 'No user name is set. The transport would connect without authenticating, which most providers refuse.',
  });

  checks.push({
    key: 'tls',
    label: 'Transport security',
    state: process.env.SMTP_SECURE === 'true' ? 'configured' : 'production',
    detail:
      process.env.SMTP_SECURE === 'true'
        ? 'Implicit TLS is on (SMTP_SECURE=true), normally port 465.'
        : 'STARTTLS is used. In production the transport additionally requires TLS, so an unencrypted session fails rather than downgrading. That requirement is only exercised in a production build.',
  });

  checks.push({
    key: 'live_send',
    label: 'Live sending',
    state: liveSendEnabled() ? 'configured' : 'verified',
    detail: liveSendEnabled()
      ? 'COMMS_LIVE_SEND=true and SMTP is configured, so an individual send hands the message to the mail server.'
      : `Off. Individual sends use the ${transportInUse()} transport: the message is rendered, validated and recorded, and nothing leaves this installation. Turning it on needs COMMS_LIVE_SEND=true as well as SMTP.`,
  });

  checks.push({
    key: 'inbox',
    label: 'Inbox delivery',
    state: 'deferred',
    detail:
      'Not observable from here, and not claimed anywhere. SMTP acceptance is the last event this system can see; whether a message reached an inbox, a spam folder or neither is outside it. Confirming that needs the recipient, or delivery reporting from the mail provider.',
  });

  const [failures, recent, automatic] = await Promise.all([
    query<DeliveryFailure>(
      `SELECT failure_category, COUNT(*)::int AS n, MAX(occurred_at)::text AS last_at
         FROM lead_communications
        WHERE delivery_status = 'failed'
        GROUP BY failure_category
        ORDER BY n DESC`,
    ).catch(() => []),
    query<{ status: string; n: number }>(
      `SELECT delivery_status AS status, COUNT(*)::int AS n
         FROM lead_communications
        WHERE kind = 'email'
        GROUP BY delivery_status
        ORDER BY n DESC`,
    ).catch(() => []),
    query<{ status: string; n: number }>(
      `SELECT status, COUNT(*)::int AS n FROM lead_notifications GROUP BY status ORDER BY n DESC`,
    ).catch(() => []),
  ]);

  return { checks, failures, recent, automatic };
}

/** The most recent failure, for the overview card. */
export async function lastFailureAt(): Promise<string | null> {
  const row = await queryOne<{ at: string | null }>(
    `SELECT MAX(occurred_at)::text AS at FROM lead_communications WHERE delivery_status = 'failed'`,
  ).catch(() => null);
  return row?.at ?? null;
}
