export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";

/** Deletes the team and, through foreign keys, every account, family, visit and alert in it. */
export const DELETE = route(
  "admin_delete_org",
  { roles: ["admin"], perMin: 5, body: z.object({ confirmName: z.string() }) },
  async ({ db, user, body }) => {
    if (body.confirmName.trim() !== user.orgName) throw new HttpError("bad_request");
    await db.query("delete from orgs where id = $1", [user.orgId]);
  },
);
