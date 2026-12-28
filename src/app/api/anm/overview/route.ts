export const dynamic = "force-dynamic";
import { route } from "@/lib/server/route";
import { istToday } from "@/lib/core/dates";

export const GET = route("anm_overview", { roles: ["anm", "admin"], perMin: 60 }, async ({ db, user }) => {
  const visits = await db.query(
    `select v.id, v.visit_type as type, v.status, v.alert_level as level, v.visited_at as "visitedAt",
            u.name as asha, u.phone as "ashaPhone", b.data->>'displayName' as name, b.data->>'labelHi' as "labelHi",
            a.name as area, a.ward,
            coalesce((select json_agg(json_build_object('ruleId', x.rule_id, 'severity', x.severity, 'hi', x.message_hi, 'en', x.message_en) order by x.severity desc, x.rule_id)
               from alerts x where x.org_id = v.org_id and x.visit_id = v.id), '[]'::json) as alerts,
            r.action, r.created_at as "respondedAt", o.outcome, o.noted_at as "outcomeAt",
            (o.outcome = 'worse' and (r.created_at is null or r.created_at < o.received_at)) is true as worsened
       from visits v join users u on u.id = v.asha_id
       left join beneficiaries b on b.org_id = v.org_id and b.id = v.beneficiary_id
       left join households h on h.org_id = v.org_id and h.id = v.household_id
       left join areas a on a.id = h.area_id
       left join responses r on r.org_id = v.org_id and r.visit_id = v.id
       left join outcomes o on o.org_id = v.org_id and o.visit_id = v.id
      where v.org_id = $1 and v.visited_at > now() - interval '60 days'
      order by v.visited_at desc limit 300`,
    [user.orgId],
  );
  const overdue = await db.query(
    `select d.id, d.due_date as date, d.visit_type as type, b.data->>'displayName' as name, a.name as area,
            (select string_agg(u.name, ', ') from area_assignments x join users u on u.id = x.asha_id where x.area_id = a.id) as asha
       from due_items d join beneficiaries b on b.org_id = d.org_id and b.id = d.beneficiary_id
       join households h on h.org_id = b.org_id and h.id = b.household_id join areas a on a.id = h.area_id
      where d.org_id = $1 and d.done_visit_id is null and d.due_date < $2 order by d.due_date limit 100`,
    [user.orgId, istToday()],
  );
  return { visits: visits.rows, overdue: overdue.rows };
});
