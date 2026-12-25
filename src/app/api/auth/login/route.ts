export const dynamic = "force-dynamic";
import { z } from "zod";
import { createSession, login } from "@/lib/server/auth";
import { HttpError } from "@/lib/server/errors";
import { route, withSession } from "@/lib/server/route";
import { Phone, Pin } from "@/lib/server/inputs";

export const POST = route(
  "auth_login",
  { roles: "public", perMin: 10, body: z.object({ phone: Phone, pin: Pin }) },
  async ({ db, body }) => {
    const r = await login(db, body.phone, body.pin);
    if (!r.ok) throw new HttpError(r.code);
    const { rows } = await db.query<{ role: string }>("select role from users where id = $1", [r.userId]);
    return withSession({ role: rows[0].role }, await createSession(db, r.userId));
  },
);
