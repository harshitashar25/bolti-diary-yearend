export const dynamic = "force-dynamic";
import { route } from "@/lib/server/route";
import { beneficiariesFor } from "@/lib/server/repo/families";

/** Everything the ASHA's phone needs to work offline, plus the ANM's replies. */
export const GET = route("sync_pull", { roles: ["asha"], perMin: 60 }, async ({ db, user }) => {
  const [beneficiaries, areas, due, visits, responses, outcomes] = await Promise.all([
    beneficiariesFor(db, user.id),
    db.query(
      `select a.id, a.name, a.ward from areas a join area_assignments x on x.area_id = a.id where x.asha_id = $1 order by a.ward`,
      [user.id],
    ),
    db.query(
      `select d.id, d.due_date as date, d.beneficiary_id as "beneficiaryId", d.visit_type as type,
              d.done_visit_id as "doneVisitId", d.completed_date as "completedDate"
         from due_items d
         join beneficiaries b on b.org_id = d.org_id and b.id = d.beneficiary_id
         join households h on h.org_id = b.org_id and h.id = b.household_id
         join area_assignments x on x.area_id = h.area_id and x.asha_id = $1
        where d.done_visit_id is null or d.completed_date >= to_char(now() - interval '14 days', 'YYYY-MM-DD')`,
      [user.id],
    ),
    db.query<{ payload: unknown }>(
      `select payload from visits where asha_id = $1 and visited_at > now() - interval '60 days' order by visited_at desc limit 200`,
      [user.id],
    ),
    db.query(
      `select r.visit_id as "visitId", r.action, r.created_at as at, u.name as by
         from responses r join users u on u.id = r.anm_id
         join visits v on v.org_id = r.org_id and v.id = r.visit_id
        where v.asha_id = $1 and r.created_at > now() - interval '60 days'`,
      [user.id],
    ),
    db.query(
      `select o.visit_id as "visitId", o.outcome as value, o.noted_at as at
         from outcomes o join visits v on v.org_id = o.org_id and v.id = o.visit_id
        where v.asha_id = $1 and v.visited_at > now() - interval '60 days'`,
      [user.id],
    ),
  ]);
  return {
    beneficiaries,
    areas: areas.rows,
    due: due.rows,
    visits: visits.rows.map((v) => v.payload),
    responses: responses.rows,
    outcomes: outcomes.rows,
  };
});
