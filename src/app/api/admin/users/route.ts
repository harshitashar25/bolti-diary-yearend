export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { hashPin } from "@/lib/server/auth";
import { createUser } from "@/lib/server/repo/orgs";
import { Name, Phone, Pin } from "@/lib/server/inputs";

const Body = z.object({ name: Name, phone: Phone, pin: Pin, role: z.enum(["asha", "anm"]) });

export const POST = route("admin_users", { roles: ["admin"], body: Body }, async ({ db, user, body }) => ({
  id: await createUser(db, {
    orgId: user.orgId,
    name: body.name,
    role: body.role,
    phone: body.phone,
    pinHash: await hashPin(body.pin),
  }),
}));
