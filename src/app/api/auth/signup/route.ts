export const dynamic = "force-dynamic";
import { z } from "zod";
import { createSession, hashPin } from "@/lib/server/auth";
import { createOrg, createUser } from "@/lib/server/repo/orgs";
import { route, withSession } from "@/lib/server/route";
import { Name, Phone, Pin } from "@/lib/server/inputs";

const Body = z.object({ team: Name, village: Name, name: Name, phone: Phone, pin: Pin });

export const POST = route("auth_signup", { roles: "public", perMin: 5, body: Body }, async ({ db, body }) => {
  const pinHash = await hashPin(body.pin);
  const userId = await db.tx(async (q) => {
    const orgId = await createOrg(q, body.team, body.village);
    return createUser(q, { orgId, name: body.name, role: "admin", phone: body.phone, pinHash });
  });
  return withSession({ role: "admin" }, await createSession(db, userId));
});
