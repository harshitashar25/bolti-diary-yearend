export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/inputs";

const Body = z.object({ ashaId: Uuid, areaIds: z.array(Uuid).max(50) });

/** Replaces the full set of areas for one ASHA. */
export const POST = route("admin_assign", { roles: ["admin"], body: Body }, async ({ db, user, body }) => {
  await db.tx(async (q) => {
    const u = await q.query("select 1 from users where id = $1 and org_id = $2 and role = 'asha'", [body.ashaId, user.orgId]);
    const a = await q.query<{ n: number }>("select count(*)::int as n from areas where org_id = $1 and id = any($2::uuid[])", [
      user.orgId,
      body.areaIds,
    ]);
    if (!u.rows.length || a.rows[0].n !== new Set(body.areaIds).size) throw new HttpError("not_found");
    await q.query("delete from area_assignments where asha_id = $1", [body.ashaId]);
    for (const id of new Set(body.areaIds))
      await q.query("insert into area_assignments(asha_id, area_id) values ($1,$2)", [body.ashaId, id]);
  });
});
