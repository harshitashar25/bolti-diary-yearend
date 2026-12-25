export const dynamic = "force-dynamic";
import { route } from "@/lib/server/route";
import { saveVisit, VisitUpload } from "@/lib/server/repo/visits";

export const POST = route(
  "sync_visit",
  { roles: ["asha"], perMin: 60, maxBytes: 200_000, body: VisitUpload },
  async ({ db, user, body }) => {
    const r = await db.tx((q) => saveVisit(q, user, body));
    return { ok: true, red: r.hits.filter((h) => h.severity === "red").length };
  },
);
