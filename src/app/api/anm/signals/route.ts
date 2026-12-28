export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/inputs";
import { SYMPTOM_IDS } from "@/lib/core/signals";

const Body = z.object({
  areaId: Uuid,
  symptom: z.enum(SYMPTOM_IDS),
  decision: z.enum(["verified", "closed"]),
  /** newest report on her screen: closing must not hide one that arrived since */
  seenAt: z.number().int().positive(),
});

export const POST = route("anm_signal", { roles: ["anm"], body: Body }, async ({ db, user, body }) => {
  const now = Date.now();
  const closed = body.decision === "closed" ? new Date(Math.min(body.seenAt, now)).toISOString() : null;
  const verified = body.decision === "verified" ? new Date(now).toISOString() : null;
  const r = await db.query(
    `insert into signal_reviews(org_id, area_id, symptom, anm_id, closed_at, verified_at)
     select a.org_id, a.id, $3, $4, $5::timestamptz, $6::timestamptz from areas a where a.org_id = $1 and a.id = $2
     on conflict (org_id, area_id, symptom) do update set anm_id = excluded.anm_id,
       closed_at = coalesce(excluded.closed_at, signal_reviews.closed_at), verified_at = excluded.verified_at
     returning area_id`,
    [user.orgId, body.areaId, body.symptom, user.id, closed, verified],
  );
  if (!r.rows.length) throw new HttpError("not_found");
});
