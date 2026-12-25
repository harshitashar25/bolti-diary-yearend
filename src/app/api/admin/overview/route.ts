export const dynamic = "force-dynamic";
import { route } from "@/lib/server/route";
import { coverage } from "@/lib/server/repo/coverage";
import { HttpError } from "@/lib/server/errors";

export const GET = route("admin_overview", { roles: ["admin"], perMin: 60 }, async ({ req, db, user }) => {
  const month = new URL(req.url).searchParams.get("month");
  if (month && !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new HttpError("bad_request");
  return coverage(db, user.orgId, month);
});
