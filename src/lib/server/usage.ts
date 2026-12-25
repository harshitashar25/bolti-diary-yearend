// Daily ceiling on paid AI calls: per team, and for the whole deployment.
import type { Q } from "./db";
import { getEnv } from "./env";
import { HttpError } from "./errors";

export async function meter(q: Q, orgId: string, calls = 1) {
  const env = getEnv();
  if (!env.sarvamKey) throw new HttpError("key_not_set");
  const day = new Date().toISOString().slice(0, 10);
  const total = await q.query<{ n: number }>("select coalesce(sum(calls),0)::int as n from ai_usage where day = $1", [day]);
  if (total.rows[0].n + calls > env.totalDailyCalls) throw new HttpError("quota");
  const r = await q.query<{ calls: number }>(
    `insert into ai_usage(day, org_id, calls) values ($1,$2,$3)
     on conflict (day, org_id) do update set calls = ai_usage.calls + excluded.calls returning calls`,
    [day, orgId, calls],
  );
  if (r.rows[0].calls > env.orgDailyCalls) throw new HttpError("quota");
}
