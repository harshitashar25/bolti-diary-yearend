export const dynamic = "force-dynamic";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";

export const GET = route("anm_visit", { roles: ["anm", "admin"], perMin: 60 }, async ({ db, user, params }) => {
  const { rows } = await db.query<{ payload: unknown }>("select payload from visits where org_id = $1 and id = $2", [
    user.orgId,
    params.id,
  ]);
  if (!rows[0]) throw new HttpError("not_found");
  return { visit: rows[0].payload };
});
