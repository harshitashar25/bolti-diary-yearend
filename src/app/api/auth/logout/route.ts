export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { COOKIE, destroySession } from "@/lib/server/auth";
import { cookieToken, route } from "@/lib/server/route";

export const POST = route("auth_logout", { roles: "public" }, async ({ db, req }) => {
  const t = cookieToken(req);
  if (t) await destroySession(db, t);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE, "", { path: "/", maxAge: 0 });
  return res;
});
