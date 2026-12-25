export const dynamic = "force-dynamic";
import { z } from "zod";
import { createSession } from "@/lib/server/auth";
import { HttpError } from "@/lib/server/errors";
import { createDemoOrg } from "@/lib/server/repo/orgs";
import { route, withSession } from "@/lib/server/route";
import { istToday } from "@/lib/core/dates";

/** Opens a private practice team, or switches role inside the one you already have. No PIN: it holds no real data. */
export const POST = route(
  "auth_demo",
  { roles: "public", perMin: 12, body: z.object({ role: z.enum(["admin", "anm", "asha"]) }) },
  async ({ db, body, user }) => {
    let userId: string;
    if (user?.isDemo) {
      const { rows } = await db.query<{ id: string }>(
        "select id from users where org_id = $1 and role = $2 and is_active order by created_at limit 1",
        [user.orgId, body.role],
      );
      if (!rows[0]) throw new HttpError("not_found");
      userId = rows[0].id;
    } else userId = (await db.tx((q) => createDemoOrg(q, istToday())))[body.role];
    return withSession({ role: body.role }, await createSession(db, userId, true));
  },
);
