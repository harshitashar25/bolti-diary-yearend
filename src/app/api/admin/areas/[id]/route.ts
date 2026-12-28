export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/inputs";

const Body = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) });

/** Where a ward sits on the map. One point for the whole ward, never a house. */
export const PATCH = route("admin_area_place", { roles: ["admin"], body: Body }, async ({ db, user, params, body }) => {
  if (!Uuid.safeParse(params.id).success) throw new HttpError("not_found");
  // About 100 m: enough for a ward, too coarse to point at a house.
  const round = (n: number) => Math.round(n * 1000) / 1000;
  const r = await db.query("update areas set lat = $3, lng = $4 where org_id = $1 and id = $2 returning id", [
    user.orgId,
    params.id,
    round(body.lat),
    round(body.lng),
  ]);
  if (!r.rows.length) throw new HttpError("not_found");
});
