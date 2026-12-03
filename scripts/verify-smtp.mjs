/**
 * Real SMTP verification for Research & Beyond.
 *
 *   npm run mail:verify            (reads .env.cloud-test)
 *
 * It authenticates against the live SMTP server, then sends two clearly labelled
 * synthetic messages — an admin notification and a client confirmation — to the
 * approved business mailbox only. It never prints the password, and it refuses to
 * send anywhere other than NOTIFY_EMAIL / MAIL_FROM.
 *
 * SMTP server acceptance is NOT inbox delivery: the owner must confirm receipt.
 */
import nodemailer from 'nodemailer';

const fail = (message) => {
  console.error(`FAIL  ${message}`);
  process.exitCode = 1;
};

const env = (name) => (process.env[name] ?? '').trim();
const host = env('SMTP_HOST');
const port = Number(env('SMTP_PORT') || 587);
const secure = env('SMTP_SECURE') === 'true';
const user = env('SMTP_USER');
const pass = process.env.SMTP_PASS ?? '';
const from = env('MAIL_FROM') || user;
const notify = env('NOTIFY_EMAIL');

const missing = Object.entries({ SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass, NOTIFY_EMAIL: notify })
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missing.length) {
  fail(`SMTP is not configured. Missing: ${missing.join(', ')}.`);
  console.error('      Supply the Google App Password in .env.cloud-test as SMTP_PASS, then re-run.');
  process.exit(1);
}

// Guard rails: the credentials must never be used to mail an unrelated recipient,
// and TLS must never be downgraded to make a check pass.
const allowed = new Set([notify.toLowerCase(), user.toLowerCase()]);
if (!allowed.has(notify.toLowerCase())) fail('NOTIFY_EMAIL is not an approved recipient.');
if (!secure && port !== 587) fail(`Port ${port} with SMTP_SECURE=false is not a STARTTLS configuration.`);

const transporter = nodemailer.createTransport({
  host,
  port,
  secure,
  requireTLS: !secure,                 // mandatory STARTTLS on 587, as the app enforces in production
  tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true }, // certificate verification stays on
  auth: { user, pass },
  connectionTimeout: 15_000,
  greetingTimeout: 15_000,
  socketTimeout: 20_000,
  disableFileAccess: true,
  disableUrlAccess: true,
});

const stamp = new Date().toISOString();
const banner = 'SYNTHETIC TEST MESSAGE — Research & Beyond SMTP verification. Not a real client inquiry.';

const messages = [
  {
    label: 'admin notification',
    subject: `[SMTP TEST] Synthetic admin notification — ${stamp}`,
    text: `${banner}\n\nThis stands in for the notification sent to the official inbox when a new project request arrives.\n\nReference: RB-TEST-0000\nSent: ${stamp}\n\nNo action is required. No client data is contained in this message.`,
  },
  {
    label: 'client confirmation',
    subject: `[SMTP TEST] Synthetic client confirmation — ${stamp}`,
    text: `${banner}\n\nThis stands in for the confirmation a client receives after submitting the inquiry form.\n\nReference: RB-TEST-0000\nSent: ${stamp}\n\nNo action is required.`,
  },
];

try {
  await transporter.verify();
  console.log(`PASS  SMTP authentication succeeded for ${user} at ${host}:${port} (STARTTLS, certificate verified).`);
} catch (error) {
  fail(`SMTP authentication failed: ${error.message}`);
  console.error('      Gmail requires a 16-character App Password; a normal account password is rejected.');
  process.exit(1);
}

for (const message of messages) {
  try {
    const info = await transporter.sendMail({
      from,
      to: { name: '', address: notify },
      subject: message.subject,
      text: message.text,
    });
    console.log(`PASS  ${message.label} accepted by the server (id ${info.messageId}).`);
  } catch (error) {
    fail(`${message.label} was rejected: ${error.message}`);
  }
}

transporter.close();
console.log('');
console.log(process.exitCode
  ? 'RESULT  SMTP verification INCOMPLETE — see the failures above.'
  : `RESULT  SMTP server accepted both messages. NOT YET CONFIRMED DELIVERY:\n        the owner must open ${notify} and confirm both [SMTP TEST] messages arrived.`);
