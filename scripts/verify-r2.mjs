// Real Cloudflare R2 integration check against the configured private bucket.
// Nothing here is mocked: it performs actual S3 API calls.
//
// Usage:  node --env-file=.env.cloud-test scripts/verify-r2.mjs
//
// It works only inside a unique synthetic prefix and deletes only the objects it created.
// It never lists or deletes anything else in the bucket.
//
// Configuration rules must match r2ConfigIssues() in src/lib/storage.ts.
import crypto from 'node:crypto';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const steps = [];
const record = (label, ok, detail = '') => {
  steps.push({ label, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` — ${detail}` : ''}`);
};

const get = (name) => (process.env[name] ?? '').trim();
const issues = [];
for (const name of ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_ENDPOINT']) {
  if (!get(name)) issues.push(`${name} is not set`);
}
const endpoint = get('R2_ENDPOINT');
if (endpoint) {
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:') issues.push('R2_ENDPOINT must use https');
    const extra = url.pathname.replace(/^\/+|\/+$/g, '');
    if (extra) issues.push(`R2_ENDPOINT must be the account-level endpoint with no path; remove "/${extra}"`);
  } catch {
    issues.push('R2_ENDPOINT is not a valid URL');
  }
}
if (issues.length) {
  console.error('✖ R2 configuration is incomplete:');
  for (const i of issues) console.error(`  - ${i}`);
  process.exit(1);
}

const bucket = get('R2_BUCKET_NAME');
const client = new S3Client({
  region: get('R2_REGION') || 'auto',
  endpoint,
  forcePathStyle: true,
  credentials: { accessKeyId: get('R2_ACCESS_KEY_ID'), secretAccessKey: get('R2_SECRET_ACCESS_KEY') },
});

// A unique prefix per run, so concurrent runs cannot collide and nothing real is in scope.
const runId = `${new Date().toISOString().replace(/[-:.]/g, '').slice(0, 15)}-${crypto.randomBytes(6).toString('hex')}`;
const prefix = `_synthetic-verification/${runId}`;
const key = `${prefix}/probe.txt`;
const payload = Buffer.from(`Research & Beyond R2 verification\nrun=${runId}\nThis object is synthetic and safe to delete.\n`, 'utf8');
const expectedSha = crypto.createHash('sha256').update(payload).digest('hex');
const contentType = 'text/plain; charset=utf-8';

console.log(`bucket=${bucket}`);
console.log(`synthetic prefix=${prefix}\n`);

const notFound = (err) =>
  err?.name === 'NotFound' || err?.name === 'NoSuchKey' || err?.$metadata?.httpStatusCode === 404;

let uploaded = false;
try {
  // 1 + 2. Connect and upload.
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: payload,
      ContentLength: payload.byteLength,
      ContentType: contentType,
      Metadata: { purpose: 'synthetic-verification', run: runId },
    }),
  );
  uploaded = true;
  record('1-2. connect and upload synthetic object', true, `${payload.byteLength} bytes`);

  // 3 + 6. Existence, content type and metadata.
  const head = await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  record('3. object exists', Number(head.ContentLength) === payload.byteLength, `size ${head.ContentLength}`);
  record('6. content type and metadata preserved',
    (head.ContentType ?? '').startsWith('text/plain') && head.Metadata?.run === runId,
    `type=${head.ContentType} run=${head.Metadata?.run}`);

  // 4 + 5. Retrieve and compare checksum.
  const got = await client.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const body = Buffer.from(await got.Body.transformToByteArray());
  const actualSha = crypto.createHash('sha256').update(body).digest('hex');
  record('4. object retrieved', body.byteLength === payload.byteLength);
  record('5. SHA-256 matches', actualSha === expectedSha, `${actualSha.slice(0, 16)}…`);

  // 7. Unauthorized access must be refused: an anonymous request to the same object, and
  //    a client with a wrong secret. A private bucket must reject both.
  let anonStatus = 'no response';
  try {
    const res = await fetch(`${endpoint.replace(/\/+$/, '')}/${bucket}/${encodeURI(key)}`, { method: 'GET' });
    anonStatus = String(res.status);
    record('7a. anonymous HTTP download refused', !res.ok, `HTTP ${res.status}`);
  } catch (err) {
    record('7a. anonymous HTTP download refused', true, `request failed: ${err.name}`);
  }

  const badClient = new S3Client({
    region: get('R2_REGION') || 'auto',
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId: get('R2_ACCESS_KEY_ID'), secretAccessKey: 'wrong-secret-for-verification' },
  });
  try {
    await badClient.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    record('7b. invalid credentials refused', false, 'the request unexpectedly succeeded');
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    record('7b. invalid credentials refused', status === 401 || status === 403, `${err.name} (HTTP ${status})`);
  }

  // 8. Delete only this synthetic object.
  await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
  uploaded = false;
  record('8. synthetic object deleted', true, key);

  // 9. Confirm it is gone.
  let gone = false;
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  } catch (err) {
    gone = notFound(err);
    if (!gone) throw err;
  }
  record('9. object no longer exists', gone);
} catch (err) {
  console.error(`\n✖ R2 verification failed: ${err.name}: ${err.message}`);
  if (err?.$metadata?.httpStatusCode) console.error(`   HTTP ${err.$metadata.httpStatusCode}`);
  if (uploaded) {
    try {
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
      console.error('   The synthetic object was cleaned up.');
    } catch {
      console.error(`   Could not clean up the synthetic object: ${key}`);
    }
  }
  process.exit(1);
}

const failed = steps.filter((s) => !s.ok);
console.log(`\n${steps.length - failed.length}/${steps.length} checks passed`);
if (!failed.length) console.log('R2 INTEGRATION: VERIFIED against the real bucket.');
process.exitCode = failed.length ? 1 : 0;
