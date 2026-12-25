import { z } from "zod";
import type { Q } from "../db";
import type { SessionUser } from "../auth";
import { HttpError } from "../errors";
import { evaluateRules } from "@/lib/core/rules";
import type { RecordFields, VisitType } from "@/lib/core/types";

const Value = z.union([z.number(), z.string().max(1000), z.boolean(), z.null()]);
const Field = z
  .object({
    value: Value,
    confidence: z.number(),
    evidence: z.string().max(4000).nullable(),
    source: z.enum(["speech", "derived", "manual", "followup"]),
    status: z.enum(["ok", "needs_confirmation", "missing"]),
    flags: z.array(z.string().max(80)).max(20),
  })
  .passthrough();

export const VisitUpload = z
  .object({
    id: z.string().min(3).max(80),
    type: z.enum(["HBNC", "ANC"]),
    beneficiaryId: z.string().max(80).nullable(),
    status: z.enum(["draft", "confirmed"]),
    createdAt: z.number().int().positive(),
    followupCount: z.number().int().min(0).max(20),
    transcriptRaw: z.string().max(8000),
    state: z.object({ fields: z.record(z.string().max(60), Field) }).passthrough(),
  })
  .passthrough();
export type VisitUploadT = z.infer<typeof VisitUpload>;

/**
 * Saves a visit from the phone. Safe to repeat: the phone retries until it hears back.
 * The danger rules run again here, so an alert never depends on what the phone claims.
 */
export async function saveVisit(q: Q, user: SessionUser, v: VisitUploadT) {
  let householdId: string | null = null;
  if (v.beneficiaryId) {
    const { rows } = await q.query<{ household_id: string }>(
      `select b.household_id from beneficiaries b
         join households h on h.org_id = b.org_id and h.id = b.household_id
         join area_assignments a on a.area_id = h.area_id and a.asha_id = $3
        where b.org_id = $1 and b.id = $2`,
      [user.orgId, v.beneficiaryId, user.id],
    );
    if (!rows[0]) throw new HttpError("forbidden");
    householdId = rows[0].household_id;
  } else if (v.status === "confirmed") throw new HttpError("bad_request");

  const fields = v.state.fields as unknown as RecordFields;
  const { hits } = evaluateRules(fields, v.type as VisitType);
  const level = hits.some((h) => h.severity === "red") ? "red" : hits.length ? "amber" : "none";
  const visitedAt = new Date(Math.min(v.createdAt, Date.now())).toISOString();
  // A confirmed visit is final: a late retry of an older draft must not reopen it.
  const saved = await q.query(
    `insert into visits(org_id, id, asha_id, beneficiary_id, household_id, visit_type, status, alert_level, payload, visited_at)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (org_id, id) do update set
       beneficiary_id = excluded.beneficiary_id, household_id = excluded.household_id,
       visit_type = excluded.visit_type, status = excluded.status, alert_level = excluded.alert_level,
       payload = excluded.payload, updated_at = now()
     where visits.asha_id = excluded.asha_id and visits.status = 'draft'
     returning id`,
    [user.orgId, v.id, user.id, v.beneficiaryId, householdId, v.type, v.status, level, JSON.stringify({ ...v, hits }), visitedAt],
  );
  if (!saved.rows.length) {
    const own = await q.query("select 1 from visits where org_id=$1 and id=$2 and asha_id=$3", [user.orgId, v.id, user.id]);
    if (!own.rows.length) throw new HttpError("forbidden");
    return { hits, alreadyFinal: true };
  }
  await q.query("delete from alerts where org_id=$1 and visit_id=$2 and not (rule_id = any($3))", [
    user.orgId,
    v.id,
    hits.map((h) => h.ruleId),
  ]);
  for (const h of hits)
    await q.query(
      `insert into alerts(org_id, visit_id, rule_id, severity, message_hi, message_en)
       values ($1,$2,$3,$4,$5,$6) on conflict do nothing`,
      [user.orgId, v.id, h.ruleId, h.severity, h.messageHi, h.messageEn],
    );
  if (v.status === "confirmed") await closeDue(q, user.orgId, v, fields);
  return { hits, alreadyFinal: false };
}

async function closeDue(q: Q, orgId: string, v: VisitUploadT, fields: RecordFields) {
  const day = String(fields.visitDate?.value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new HttpError("bad_request");
  // Everything due up to this visit is covered by it. A future visit is never ticked off.
  await q.query(
    `update due_items set done_visit_id = $3, completed_date = $4
      where org_id = $1 and beneficiary_id = $2 and done_visit_id is null and due_date <= $4`,
    [orgId, v.beneficiaryId, v.id, day],
  );
  const next = (v.type === "HBNC" ? fields.next_due_date : fields.nextDueDate)?.value;
  if (typeof next === "string" && /^\d{4}-\d{2}-\d{2}$/.test(next))
    await q.query(
      `insert into due_items(org_id, id, beneficiary_id, due_date, visit_type) values ($1,$2,$3,$4,$5) on conflict do nothing`,
      [orgId, `due-${v.beneficiaryId}-${next}`, v.beneficiaryId, next, v.type],
    );
}
