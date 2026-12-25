import type { Q } from "../db";

/** Houses covered is always counted from confirmed visits, never stored. `month` is "YYYY-MM" or null. */
export async function coverage(q: Q, orgId: string, month: string | null) {
  const inMonth = `($2::text is null or to_char(v.visited_at at time zone 'Asia/Kolkata', 'YYYY-MM') = $2)`;
  const areas = await q.query<{ id: string; name: string; ward: number; houses: number; covered: number }>(
    `select a.id, a.name, a.ward, count(distinct h.id)::int as houses,
            count(distinct v.household_id)::int as covered
       from areas a left join households h on h.area_id = a.id
       left join visits v on v.org_id = h.org_id and v.household_id = h.id and v.status = 'confirmed' and ${inMonth}
      where a.org_id = $1 group by a.id order by a.ward`,
    [orgId, month],
  );
  const users = await q.query<{ id: string; name: string; phone: string | null; role: string; is_active: boolean; area_ids: string[] }>(
    `select u.id, u.name, u.phone, u.role, u.is_active,
            coalesce(array_agg(aa.area_id::text) filter (where aa.area_id is not null), '{}') as area_ids
       from users u left join area_assignments aa on aa.asha_id = u.id
      where u.org_id = $1 group by u.id order by u.role, u.name`,
    [orgId],
  );
  return {
    areas: areas.rows,
    users: users.rows.map((u) => {
      const mine = areas.rows.filter((a) => u.area_ids.includes(a.id)); // keeps ward order
      return {
        ...u,
        area_ids: mine.map((a) => a.id),
        houses: mine.reduce((s, a) => s + a.houses, 0),
        covered: mine.reduce((s, a) => s + a.covered, 0),
      };
    }),
  };
}
