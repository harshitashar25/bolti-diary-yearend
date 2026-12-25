export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";

export const POST = route(
  "anm_respond",
  { roles: ["anm"], body: z.object({ action: z.enum(["seen", "visiting", "refer"]) }) },
  async ({ db, user, params, body }) => {
    const r = await db.query(
      `insert into responses(org_id, visit_id, anm_id, action)
       select v.org_id, v.id, $3, $4 from visits v where v.org_id = $1 and v.id = $2
       on conflict (org_id, visit_id) do update set action = excluded.action, anm_id = excluded.anm_id, created_at = now()
       returning visit_id`,
      [user.orgId, params.visitId, user.id, body.action],
    );
    if (!r.rows.length) throw new HttpError("not_found");
  },
);
