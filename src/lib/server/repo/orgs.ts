import type { Q } from "../db";
import type { UserRole } from "../auth";
import { HttpError } from "../errors";
import { buildSeed } from "@/lib/core/seedData";
import { insertFamily } from "./families";

export async function createUser(
  q: Q,
  u: { orgId: string; name: string; role: UserRole; phone?: string; pinHash?: string },
): Promise<string> {
  try {
    const { rows } = await q.query<{ id: string }>(
      "insert into users(org_id, name, role, phone, pin_hash) values ($1,$2,$3,$4,$5) returning id",
      [u.orgId, u.name, u.role, u.phone ?? null, u.pinHash ?? null],
    );
    return rows[0].id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError("phone_taken");
    throw e;
  }
}

export async function createOrg(q: Q, name: string, village: string, demo = false): Promise<string> {
  const { rows } = await q.query<{ id: string }>(
    "insert into orgs(name, village, is_demo) values ($1,$2,$3) returning id",
    [name, village, demo],
  );
  return rows[0].id;
}

export async function createArea(q: Q, orgId: string, name: string, ward: number): Promise<string> {
  try {
    const { rows } = await q.query<{ id: string }>(
      "insert into areas(org_id, name, ward) values ($1,$2,$3) returning id",
      [orgId, name, ward],
    );
    return rows[0].id;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError("ward_taken");
    throw e;
  }
}

/** A private practice team: real accounts, real database rows, invented families. Deleted after 48 hours. */
export async function createDemoOrg(q: Q, today: string) {
  await q.query("delete from orgs where is_demo and created_at < now() - interval '48 hours'");
  const orgId = await createOrg(q, "Rampur practice team", "Rampur", true);
  const ids = {
    admin: await createUser(q, { orgId, name: "Anita Rao", role: "admin" }),
    anm: await createUser(q, { orgId, name: "Kavita Singh", role: "anm" }),
    asha: await createUser(q, { orgId, name: "Sunita Devi", role: "asha" }),
  };
  const second = await createUser(q, { orgId, name: "Geeta Kumari", role: "asha" });
  const areaByWard = new Map<number, string>();
  for (let w = 1; w <= 6; w++) areaByWard.set(w, await createArea(q, orgId, `Ward ${w}`, w));
  for (let w = 1; w <= 5; w++)
    await q.query("insert into area_assignments(asha_id, area_id) values ($1,$2)", [ids.asha, areaByWard.get(w)]);
  await q.query("insert into area_assignments(asha_id, area_id) values ($1,$2)", [second, areaByWard.get(6)]);
  const seed = buildSeed(today);
  for (const h of seed.households) {
    const b = seed.beneficiaries.find((x) => x.householdId === h.id);
    const areaId = areaByWard.get(h.ward)!;
    if (b) await insertFamily(q, { orgId, areaId, householdId: h.id, headName: h.headName, beneficiary: b, today });
    else
      await q.query("insert into households(org_id, id, area_id, head_name) values ($1,$2,$3,$4)", [
        orgId,
        h.id,
        areaId,
        h.headName,
      ]);
  }
  // Invented positions. Ward 6 is left off the map, so a visitor can place it.
  for (const [ward, lat, lng] of [[1, 28.812, 79.021], [2, 28.818, 79.034], [3, 28.806, 79.037], [4, 28.799, 79.024], [5, 28.809, 79.05]])
    await q.query("update areas set lat = $2, lng = $3 where id = $1", [areaByWard.get(ward), lat, lng]);
  // Two invented counts, so the nurse has something to decide on.
  for (const [ward, symptom, people, houses, water] of [[4, "diarrhoea", 4, 3, true], [2, "fever", 2, 2, false]] as const)
    await q.query(
      `insert into illness_reports(org_id, id, asha_id, area_id, symptom, people, houses, same_water, danger, reported_at, received_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,false,$9,$9)`,
      [orgId, `ill_demo_${ward}`, ids.asha, areaByWard.get(ward), symptom, people, houses, water, new Date().toISOString()],
    );
  return ids;
}
