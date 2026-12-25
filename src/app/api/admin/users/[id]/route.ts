export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { hashPin } from "@/lib/server/auth";
import { HttpError } from "@/lib/server/errors";
import { Pin, Uuid } from "@/lib/server/inputs";

const Body = z.union([z.object({ active: z.boolean() }).strict(), z.object({ pin: Pin }).strict()]);

/** Switch a worker off or on, or set a new PIN. Either way her open sessions end. */
export const PATCH = route("admin_user", { roles: ["admin"], body: Body }, async ({ db, user, params, body }) => {
  if (!Uuid.safeParse(params.id).success) throw new HttpError("not_found");
  const pinHash = "pin" in body ? await hashPin(body.pin) : null;
  await db.tx(async (q) => {
    const r =
      "active" in body
        ? await q.query("update users set is_active = $3 where id = $1 and org_id = $2 and role <> 'admin' returning id", [params.id, user.orgId, body.active])
        : await q.query(
            "update users set pin_hash = $3, failed_logins = 0, locked_until = null where id = $1 and org_id = $2 and role <> 'admin' returning id",
            [params.id, user.orgId, pinHash],
          );
    if (!r.rows.length) throw new HttpError("not_found");
    await q.query("delete from sessions where user_id = $1", [params.id]);
  });
});
