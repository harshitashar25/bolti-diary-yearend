import type { Q } from "../db";
import type { SessionUser } from "../auth";
import { buildSignals, WINDOW_DAYS, type IllnessReport, type Symptom } from "@/lib/core/signals";

type Row = Omit<IllnessReport, "reportedAt" | "receivedAt"> & { reportedAt: string | Date; receivedAt: string | Date };
const ms = (d: string | Date | null) => (d === null ? null : new Date(d).getTime());

/** Wards an ASHA is assigned to; the whole team for the nurse and supervisor. */
export async function signalsFor(q: Q, user: Pick<SessionUser, "id" | "orgId" | "role">) {
  const mine = user.role === "asha" ? user.id : null;
  const reports = await q.query<Row>(
    `select i.area_id as "areaId", a.name as area, i.symptom, i.people, i.houses, i.same_water as "sameWater",
            i.danger, i.reported_at as "reportedAt", i.received_at as "receivedAt"
       from illness_reports i join areas a on a.id = i.area_id
      where i.org_id = $1 and i.reported_at > now() - make_interval(days => $3::int)
        and ($2::uuid is null or exists (select 1 from area_assignments x where x.area_id = i.area_id and x.asha_id = $2))`,
    [user.orgId, mine, WINDOW_DAYS],
  );
  const reviews = await q.query<{ areaId: string; symptom: Symptom; closedAt: string | null; verifiedAt: string | null }>(
    `select area_id as "areaId", symptom, closed_at as "closedAt", verified_at as "verifiedAt"
       from signal_reviews where org_id = $1`,
    [user.orgId],
  );
  return buildSignals(
    reports.rows.map((r) => ({ ...r, reportedAt: ms(r.reportedAt)!, receivedAt: ms(r.receivedAt)! })),
    reviews.rows.map((r) => ({ ...r, closedAt: ms(r.closedAt), verifiedAt: ms(r.verifiedAt) })),
    Date.now(),
  );
}
