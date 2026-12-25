// In-memory sliding window, per route. The app runs as a single instance; daily AI spend is capped in Postgres.
const WINDOW_MS = 60_000;
const buckets = new Map<string, number[]>();

export function clientIp(req: Request): string {
  // Railway's edge sets x-real-ip. The first x-forwarded-for entry can be forged by the caller, the last cannot.
  return (
    req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "local"
  );
}

/** Returns null when allowed, or seconds to wait. */
export function rateLimit(route: string, who: string, perMin = 40, now = Date.now()): number | null {
  const key = `${route}|${who}`;
  const hits = (buckets.get(key) ?? []).filter((t) => now - t < WINDOW_MS);
  if (hits.length >= perMin) {
    buckets.set(key, hits);
    return Math.max(1, Math.ceil((WINDOW_MS - (now - hits[0])) / 1000));
  }
  hits.push(now);
  buckets.set(key, hits);
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) if (now - v[v.length - 1] >= WINDOW_MS) buckets.delete(k);
  }
  return null;
}

export function _resetRateLimit() {
  buckets.clear();
}
