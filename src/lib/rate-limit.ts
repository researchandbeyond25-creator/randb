// Simple in-memory rate limiter (per server process). Good enough for a single VPS / Node process.
import { isIP } from 'node:net';

type Bucket = { count: number; resetAt: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt < now) {
    if (buckets.size >= 5000) {
      for (const [k, b] of buckets) if (b.resetAt < now) buckets.delete(k);
      if (buckets.size >= 5000) return false;
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

export function clientIp(headers: Headers): string {
  const header = process.env.TRUSTED_CLIENT_IP_HEADER;
  const ip = header && headers.get(header)?.trim();
  return ip && isIP(ip) ? ip : 'unknown';
}
