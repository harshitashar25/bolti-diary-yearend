export const dynamic = "force-dynamic";
import { z } from "zod";
import { route } from "@/lib/server/route";
import { HttpError } from "@/lib/server/errors";
import { Uuid } from "@/lib/server/inputs";
import { signalsFor } from "@/lib/server/repo/illness";
import { SYMPTOM_IDS } from "@/lib/core/signals";

const Body = z
  .object({
    id: z.string().min(3).max(80),
    areaId: Uuid,
    symptom: z.enum(SYMPTOM_IDS),
    people: z.number().int().min(1).max(500),
    houses: z.number().int().min(1).max(500),
    sameWater: z.boolean(),
    danger: z.boolean(),
    at: z.number().int().positive(),
  })
  .refine((b) => b.houses <= b.people);

export const GET = route("illness", { roles: ["asha", "anm", "admin"], perMin: 60 }, async ({ db, user }) => ({
  signals: await signalsFor(db, user),
}));

/** Counts only: no names and no free text. Safe to repeat, because the phone picks the id. */
export const POST = route("illness_report", { roles: ["asha"], body: Body }, async ({ db, user, body: b }) => {
  const area = await db.query(
    `select 1 from areas a join area_assignments x on x.area_id = a.id where a.id = $1 and a.org_id = $2 and x.asha_id = $3`,
    [b.areaId, user.orgId, user.id],
  );
  if (!area.rows.length) throw new HttpError("forbidden");
  const now = Date.now();
  // Whole milliseconds, so the time the nurse sends back matches the stored one exactly.
  await db.query(
    `insert into illness_reports(org_id, id, asha_id, area_id, symptom, people, houses, same_water, danger, reported_at, received_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) on conflict do nothing`,
    [user.orgId, b.id, user.id, b.areaId, b.symptom, b.people, b.houses, b.sameWater, b.danger, new Date(Math.min(b.at, now)).toISOString(), new Date(now).toISOString()],
  );
});
