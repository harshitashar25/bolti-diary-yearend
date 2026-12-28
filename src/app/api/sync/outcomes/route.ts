export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";
import { OUTCOMES } from "@/lib/core/outcome";

const Body = z.object({ visitId: z.string().min(3).max(80), value: z.enum(OUTCOMES), at: z.number().int().positive() });

/** How they are after a red alert. Repeating the same upload changes nothing. */
export const POST = route("sync_outcome", { roles: ["asha"], perMin: 60, body: Body }, async ({ db, user, body }) => {
  const own = await db.query(
    "select 1 from visits where org_id = $1 and id = $2 and asha_id = $3 and alert_level = 'red'",
    [user.orgId, body.visitId, user.id],
  );
  if (!own.rows.length) throw new HttpError("not_found");
  await db.query(
    `insert into outcomes(org_id, visit_id, outcome, noted_at) values ($1,$2,$3,$4)
     on conflict (org_id, visit_id) do update set outcome = excluded.outcome, noted_at = excluded.noted_at, received_at = now()
     where outcomes.noted_at < excluded.noted_at`,
    [user.orgId, body.visitId, body.value, new Date(Math.min(body.at, Date.now())).toISOString()],
  );
});
