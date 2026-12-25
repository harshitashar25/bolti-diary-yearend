export const dynamic = "force-dynamic";
import { route } from "@/lib/server/route";
import { getEnv } from "@/lib/server/env";

export const GET = route("auth_me", { roles: "public", perMin: 120 }, async ({ db, user }) => {
  if (!user) return { user: null };
  const { rows } = await db.query<{ name: string; phone: string | null }>(
    "select name, phone from users where org_id = $1 and role = 'anm' and is_active order by created_at limit 1",
    [user.orgId],
  );
  return { user, anm: rows[0] ?? null, ai: !!getEnv().sarvamKey };
});
