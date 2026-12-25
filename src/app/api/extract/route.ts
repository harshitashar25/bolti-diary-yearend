export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { meter } from "@/lib/server/usage";
import { extractFields, secondCheck } from "@/lib/server/extract";

const Body = z.object({ transcript: z.string().trim().min(1).max(4000), visitType: z.enum(["HBNC", "ANC"]) });

/** 105B fills the register; Prism answers the danger questions on its own, without seeing 105B's answers. */
export const POST = route("extract", { roles: ["asha"], perMin: 20, body: Body }, async ({ db, user, body }) => {
  await meter(db, user.orgId, 2);
  const [fields, check] = await Promise.allSettled([
    extractFields(body.transcript, body.visitType),
    secondCheck(body.transcript, body.visitType),
  ]);
  if (fields.status === "rejected" && check.status === "rejected") throw fields.reason;
  return {
    fields: fields.status === "fulfilled" ? fields.value : null,
    secondCheck: check.status === "fulfilled" ? check.value : null,
  };
});
