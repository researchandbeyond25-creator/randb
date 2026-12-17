// Creates an admin account, or resets the password if the email already exists.
//
// Preferred, and the only form that keeps the password out of files, shell history and
// process arguments — it is typed into a hidden prompt:
//   node --env-file=.env scripts/create-admin.mjs --prompt
//
// Other forms (development convenience only):
//   npm run admin:create                          (reads ADMIN_* from .env)
//   node --env-file=.env scripts/create-admin.mjs "Name" email@example.com "password"
import crypto from 'node:crypto';
import readline from 'node:readline';
import pg from 'pg';
import { clientConfig } from './pg-config.mjs';

const args = process.argv.slice(2);
const prompted = args.includes('--prompt');
const [argName, argEmail, argPassword] = args.filter((a) => a !== '--prompt');

/** Read one line from the terminal. Keystrokes stay hidden when `hidden` is set. */
function ask(question, hidden = false) {
  return new Promise((resolve, reject) => {
    if (hidden && !process.stdin.isTTY) {
      reject(new Error('A hidden prompt needs an interactive terminal. Run this command directly in a terminal.'));
      return;
    }
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      // Echo nothing at all, so the password never appears on screen.
      rl._writeToOutput = (chunk) => {
        if (chunk.includes(question)) process.stdout.write(question);
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer);
    });
  });
}

let name = argName || process.env.ADMIN_NAME || '';
let email = (argEmail || process.env.ADMIN_EMAIL || '').trim().toLowerCase();
let password = argPassword || process.env.ADMIN_PASSWORD || '';

if (prompted) {
  name = (await ask(`Admin name${name ? ` [${name}]` : ''}: `)).trim() || name;
  const typedEmail = (await ask(`Admin email${email ? ` [${email}]` : ''}: `)).trim().toLowerCase();
  email = typedEmail || email;
  password = await ask('Admin password (hidden): ', true);
  const again = await ask('Repeat password (hidden): ', true);
  if (password !== again) {
    console.error('Passwords did not match. Nothing was changed.');
    process.exit(1);
  }
}

name = name || 'Admin';

if (!email || !password) {
  console.error('Provide an admin email and password. Run with --prompt to type them securely.');
  process.exit(1);
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error('That does not look like an email address. Nothing was changed.');
  process.exit(1);
}
if (password.length < 12) {
  console.error('Password must be at least 12 characters.');
  process.exit(1);
}
if (password === 'change-this-password') {
  console.error('Please choose a real password instead of the example value.');
  process.exit(1);
}

// Must match hashPassword() in src/lib/password.ts
function hashPassword(pw) {
  const N = 16384;
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(pw, salt, 64, { N, r: 8, p: 1 });
  return `scrypt$${N}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

const client = new pg.Client(clientConfig());

try {
  await client.connect();
  const { rows } = await client.query(
    `INSERT INTO admins (name, email, password_hash, password_set_at) VALUES ($1, $2, $3, now())
     ON CONFLICT (email) DO UPDATE
        SET name = EXCLUDED.name,
            password_hash = EXCLUDED.password_hash,
            password_set_at = now(),
            updated_at = now()
     RETURNING id, (xmax = 0) AS created`,
    [name, email, hashPassword(password)],
  );

  /**
   * GP-07.4. An administrator with no role has no authority at all — that is the
   * deny-by-default rule working. It would also mean that the very first account on a
   * fresh database could not do anything, so: if no active owner exists, this account
   * becomes the owner; otherwise it gets the Administrator role.
   *
   * The owner decision is made from the database's own state, never from the name or
   * email typed on the command line.
   */
  const { rows: ownerRows } = await client.query(
    `SELECT COUNT(*)::int AS n
       FROM admins a JOIN admin_roles r ON r.id = a.role_id
      WHERE r.is_owner AND a.is_active AND a.id <> $1`,
    [rows[0].id],
  );
  const roleKey = ownerRows[0].n === 0 ? 'owner' : 'administrator';
  const { rowCount: assigned } = await client.query(
    `UPDATE admins
        SET role_id = (SELECT id FROM admin_roles WHERE key = $2),
            updated_at = now()
      WHERE id = $1 AND role_id IS NULL`,
    [rows[0].id, roleKey],
  );
  if (assigned) console.log(`  Role assigned: ${roleKey}`);
  console.log(rows[0].created ? `✔ Admin created: ${email}` : `✔ Password updated for: ${email}`);
  if (!rows[0].created) {
    // Signed sessions are bound to the password hash, so existing login cookies for
    // this account stop working and the admin must sign in again.
    console.log('  Existing sessions for this account are now invalid.');
  }
} catch (err) {
  console.error('✖ Could not create admin:', err.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
