import type { NextRequest } from "next/server";

/** Above this many entries, expired ones are cleared out, then the oldest. */
const MAX_ENTRIES = 10_000;

const hits = new Map<string, { count: number; resetAt: number }>();

function makeRoom(now: number) {
  if (hits.size < MAX_ENTRIES) return;
  for (const [key, entry] of hits) {
    if (entry.resetAt <= now) hits.delete(key);
  }
  for (const key of hits.keys()) {
    if (hits.size < MAX_ENTRIES) break;
    hits.delete(key);
  }
}

/**
 * Fixed-window rate limit keyed by client IP + `bucket`, counted in this
 * server instance's memory. Each instance counts on its own and forgets on
 * restart, so this slows abuse down rather than capping it exactly. Limits
 * that must hold everywhere belong in Postgres: see lib/auth/attempts.ts.
 */
export async function checkRateLimit(
  req: NextRequest,
  bucket: string,
  { limit, windowSeconds }: { limit: number; windowSeconds: number }
): Promise<{ success: boolean; retryAfterSeconds?: number }> {
  const ip =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("x-real-ip") ??
    "unknown";

  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const entry = hits.get(key);

  if (!entry || entry.resetAt <= now) {
    hits.delete(key);
    makeRoom(now);
    hits.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return { success: true };
  }

  entry.count += 1;
  if (entry.count <= limit) return { success: true };
  return { success: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
}
