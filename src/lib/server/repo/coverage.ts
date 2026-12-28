import type { Q } from "../db";
import { istToday } from "@/lib/core/dates";

/** Houses covered is always counted from confirmed visits, never stored. `month` is "YYYY-MM" or null. */
export async function coverage(q: Q, orgId: string, month: string | null) {
  const inMonth = `($2::text is null or to_char(v.visited_at at time zone 'Asia/Kolkata', 'YYYY-MM') = $2)`;
  const areas = await q.query<{ id: string; name: string; ward: number; lat: number | null; lng: number | null; houses: number; covered: number }>(
    `select a.id, a.name, a.ward, a.lat, a.lng, count(distinct h.id)::int as houses,
            count(distinct v.household_id)::int as covered
       from areas a left join households h on h.area_id = a.id
       left join visits v on v.org_id = h.org_id and v.household_id = h.id and v.status = 'confirmed' and ${inMonth}
      where a.org_id = $1 group by a.id order by a.ward`,
    [orgId, month],
  );
  // What needs attention now, whatever month is chosen. "Waiting" is the same test as the nurse's desk.
  const now = await q.query<{ id: string; waiting: number; overdue: number }>(
    `select a.id,
            (select count(*)::int from visits v
               join households h on h.org_id = v.org_id and h.id = v.household_id
               left join responses r on r.org_id = v.org_id and r.visit_id = v.id
               left join outcomes o on o.org_id = v.org_id and o.visit_id = v.id
              where h.area_id = a.id and v.alert_level = 'red' and v.visited_at > now() - interval '60 days'
                and (r.visit_id is null or (o.outcome = 'worse' and r.created_at < o.received_at))) as waiting,
            (select count(*)::int from due_items d
               join beneficiaries b on b.org_id = d.org_id and b.id = d.beneficiary_id
               join households h on h.org_id = b.org_id and h.id = b.household_id
              where h.area_id = a.id and d.done_visit_id is null and d.due_date < $2) as overdue
       from areas a where a.org_id = $1`,
    [orgId, istToday()],
  );
  const attention = new Map(now.rows.map((r) => [r.id, r]));
  const users = await q.query<{ id: string; name: string; phone: string | null; role: string; is_active: boolean; area_ids: string[] }>(
    `select u.id, u.name, u.phone, u.role, u.is_active,
            coalesce(array_agg(aa.area_id::text) filter (where aa.area_id is not null), '{}') as area_ids
       from users u left join area_assignments aa on aa.asha_id = u.id
      where u.org_id = $1 group by u.id order by u.role, u.name`,
    [orgId],
  );
  return {
    areas: areas.rows.map((a) => ({ ...a, waiting: attention.get(a.id)?.waiting ?? 0, overdue: attention.get(a.id)?.overdue ?? 0 })),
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
