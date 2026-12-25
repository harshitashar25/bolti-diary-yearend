export const dynamic = "force-dynamic";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";
import { insertFamily } from "@/lib/server/repo/families";
import { Name, Uuid } from "@/lib/server/inputs";
import { daysBetween, istToday } from "@/lib/core/dates";
import type { Beneficiary } from "@/lib/core/types";

const Base = { areaId: Uuid, headName: Name, womanName: Name, womanNameHi: z.string().trim().max(80).optional() };
const Body = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("newborn"),
    ...Base,
    dob: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    birthWeightKg: z.number().min(0.4).max(7).nullable(),
  }),
  z.object({ kind: z.literal("pregnant"), ...Base, months: z.number().int().min(1).max(10) }),
]);

export const POST = route("families", { roles: ["asha"], body: Body }, async ({ db, user, body }) => {
  const area = await db.query<{ ward: number }>(
    `select a.ward from areas a join area_assignments x on x.area_id = a.id
      where a.id = $1 and a.org_id = $2 and x.asha_id = $3`,
    [body.areaId, user.orgId, user.id],
  );
  if (!area.rows[0]) throw new HttpError("forbidden");
  const today = istToday();
  const newborn = body.kind === "newborn";
  if (newborn) {
    const age = daysBetween(body.dob, today);
    if (!Number.isFinite(age) || age < 0 || age > 60) throw new HttpError("bad_request");
  }
  const nameHi = body.womanNameHi || body.womanName;
  const householdId = `hh_${randomUUID()}`;
  const b: Beneficiary = {
    id: `${newborn ? "nb" : "pw"}_${randomUUID()}`,
    householdId,
    role: body.kind,
    displayName: newborn ? `Baby of ${body.womanName}` : body.womanName,
    displayNameHi: newborn ? `${nameHi} का शिशु` : nameHi,
    labelHi: `${nameHi} (${newborn ? "नवजात" : "गर्भवती"}) – वार्ड ${area.rows[0].ward}`,
    aliases: [...new Set([body.womanName, body.womanName.split(/\s+/)[0], nameHi, nameHi.split(/\s+/)[0]])],
    ward: area.rows[0].ward,
    village: user.village,
    nextDueType: newborn ? "HBNC" : "ANC",
    ...(newborn
      ? { motherName: body.womanName, motherNameHi: nameHi, dob: body.dob, birthWeightKg: body.birthWeightKg ?? undefined }
      : { gestationMonthsAtSeed: body.months }),
  };
  await db.tx((q) => insertFamily(q, { orgId: user.orgId, areaId: body.areaId, householdId, headName: body.headName, beneficiary: b, today }));
  return { beneficiary: b };
});
