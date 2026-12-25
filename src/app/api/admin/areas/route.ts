export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { createArea } from "@/lib/server/repo/orgs";
import { Name } from "@/lib/server/inputs";

export const POST = route(
  "admin_areas",
  { roles: ["admin"], body: z.object({ name: Name, ward: z.number().int().min(1).max(999) }) },
  async ({ db, user, body }) => ({ id: await createArea(db, user.orgId, body.name, body.ward) }),
);
