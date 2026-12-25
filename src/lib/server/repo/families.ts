import type { Q } from "../db";
import type { Beneficiary } from "@/lib/core/types";
import { firstDue } from "@/lib/core/derive";

export async function insertFamily(
  q: Q,
  f: { orgId: string; areaId: string; householdId: string; headName: string; beneficiary: Beneficiary; today: string },
) {
  const b = f.beneficiary;
  await q.query("insert into households(org_id, id, area_id, head_name) values ($1,$2,$3,$4)", [
    f.orgId,
    f.householdId,
    f.areaId,
    f.headName,
  ]);
  await q.query("insert into beneficiaries(org_id, id, household_id, role, data) values ($1,$2,$3,$4,$5)", [
    f.orgId,
    b.id,
    f.householdId,
    b.role,
    JSON.stringify(b),
  ]);
  const type = b.role === "newborn" ? "HBNC" : "ANC";
  const due = b.role === "newborn" && b.dob ? firstDue(b.dob, f.today) : f.today;
  if (due)
    await q.query(
      "insert into due_items(org_id, id, beneficiary_id, due_date, visit_type) values ($1,$2,$3,$4,$5)",
      [f.orgId, `due-${b.id}-${due}`, b.id, due, type],
    );
}

/** Families in the areas assigned to this ASHA. */
export async function beneficiariesFor(q: Q, ashaId: string): Promise<Beneficiary[]> {
  const { rows } = await q.query<{ data: Beneficiary }>(
    `select b.data from beneficiaries b
       join households h on h.org_id = b.org_id and h.id = b.household_id
       join area_assignments a on a.area_id = h.area_id
      where a.asha_id = $1 order by b.created_at`,
    [ashaId],
  );
  return rows.map((r) => r.data);
}
