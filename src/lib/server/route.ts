// One wrapper for every API route: origin check, rate limit, session, role, body validation, errors, logging.
import { NextResponse } from "next/server";
import type { z } from "zod";
import { COOKIE, userForToken, type SessionUser, type UserRole } from "./auth";
import { getDb, type Db } from "./db";
import { errorResponse, HttpError } from "./errors";
import { clientIp, rateLimit } from "./ratelimit";

interface Ctx<B> {
  req: Request;
  db: Db;
  body: B;
  params: Record<string, string>;
}
interface Opts<B> {
  roles?: UserRole[] | "public";
  perMin?: number;
  body?: z.ZodType<B, unknown>;
  maxBytes?: number;
}

export function cookieToken(req: Request): string | null {
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`).exec(req.headers.get("cookie") ?? "");
  return m ? m[1] : null;
}

/** Cookies are SameSite=Lax; this also rejects any cross-site write outright. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

async function readJson(req: Request, maxBytes: number): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError("bad_request");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError("bad_request");
  }
}

export function route<B = undefined, P extends UserRole[] | "public" = UserRole[]>(
  name: string,
  opts: Opts<B> & { roles: P },
  fn: (c: Ctx<B> & { user: P extends "public" ? SessionUser | null : SessionUser }) => Promise<unknown>,
) {
  return async (req: Request, extra: { params: Promise<Record<string, string>> }): Promise<Response> => {
    const t0 = Date.now();
    let status = 200;
    try {
      if (req.method !== "GET" && !sameOrigin(req)) throw new HttpError("forbidden");
      const db = await getDb();
      const user = await userForToken(db, cookieToken(req));
      const wait = rateLimit(name, user?.id ?? clientIp(req), opts.perMin);
      if (wait !== null) throw new HttpError("rate_limited", { "Retry-After": String(wait) });
      if (opts.roles !== "public") {
        if (!user) throw new HttpError("unauthorized");
        if (!opts.roles.includes(user.role)) throw new HttpError("forbidden");
      }
      let body = undefined as B;
      if (opts.body) {
        const r = opts.body.safeParse(await readJson(req, opts.maxBytes ?? 20_000));
        if (!r.success) throw new HttpError("bad_request");
        body = r.data;
      }
      const out = await fn({ req, db, body, user: user as never, params: (await extra?.params) ?? {} });
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true }, { headers: { "cache-control": "no-store" } });
    } catch (e) {
      const err = e instanceof HttpError ? e : new HttpError("server_error");
      status = err.status;
      // Error class only: a database message can quote the row, and the row can hold a name.
      if (!(e instanceof HttpError))
        console.error(JSON.stringify({ route: name, error: (e as Error)?.name, code: (e as { code?: string })?.code }));
      return errorResponse(err);
    } finally {
      console.log(JSON.stringify({ route: name, method: req.method, status, ms: Date.now() - t0 }));
    }
  };
}

export function withSession(body: unknown, s: { token: string; expires: Date }) {
  const res = NextResponse.json(body, { headers: { "cache-control": "no-store" } });
  res.cookies.set(COOKIE, s.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
    path: "/",
    expires: s.expires,
  });
  return res;
}
