import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Q } from "./db";

export type UserRole = "admin" | "anm" | "asha";
export interface SessionUser {
  id: string;
  orgId: string;
  orgName: string;
  village: string;
  isDemo: boolean;
  name: string;
  role: UserRole;
}

export const COOKIE = "bolti_session";
const SESSION_DAYS = 30;
const DEMO_HOURS = 48;
const MAX_FAILED = 5;
const scryptAsync = promisify(scrypt) as (p: string, s: Buffer, n: number) => Promise<Buffer>;

export async function hashPin(pin: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scryptAsync(pin, salt, 32)).toString("hex")}`;
}

export async function verifyPin(pin: string, stored: string): Promise<boolean> {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(Buffer.from(hash, "hex"), await scryptAsync(pin, Buffer.from(salt, "hex"), 32));
}

const sha = (t: string) => createHash("sha256").update(t).digest("hex");

/** Only a hash of the token is stored, so a leaked database does not leak sessions. */
export async function createSession(q: Q, userId: string, demo = false) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + (demo ? DEMO_HOURS : SESSION_DAYS * 24) * 3_600_000);
  await q.query("insert into sessions(token_hash, user_id, expires_at) values ($1,$2,$3)", [
    sha(token),
    userId,
    expires.toISOString(),
  ]);
  return { token, expires };
}

export async function destroySession(q: Q, token: string) {
  await q.query("delete from sessions where token_hash = $1", [sha(token)]);
}

export async function userForToken(q: Q, token: string | null): Promise<SessionUser | null> {
  if (!token) return null;
  const { rows } = await q.query<SessionUser>(
    `select u.id, u.org_id as "orgId", o.name as "orgName", o.village, o.is_demo as "isDemo", u.name, u.role
       from sessions s join users u on u.id = s.user_id join orgs o on o.id = u.org_id
      where s.token_hash = $1 and s.expires_at > now() and u.is_active`,
    [sha(token)],
  );
  return rows[0] ?? null;
}

let dummy: Promise<string> | null = null;

export type LoginResult = { ok: true; userId: string } | { ok: false; code: "bad_login" | "locked" };

export async function login(q: Q, phone: string, pin: string): Promise<LoginResult> {
  const { rows } = await q.query<{ id: string; pin_hash: string | null; locked: boolean }>(
    `select id, pin_hash, coalesce(locked_until > now(), false) as locked from users where phone = $1 and is_active`,
    [phone],
  );
  const u = rows[0];
  if (!u?.pin_hash) {
    await verifyPin(pin, await (dummy ??= hashPin("000000"))); // same time whether or not the phone exists
    return { ok: false, code: "bad_login" };
  }
  if (u.locked) return { ok: false, code: "locked" };
  if (!(await verifyPin(pin, u.pin_hash))) {
    await q.query(
      `update users set
         locked_until = case when failed_logins + 1 >= $2 then now() + interval '15 minutes' end,
         failed_logins = case when failed_logins + 1 >= $2 then 0 else failed_logins + 1 end
       where id = $1`,
      [u.id, MAX_FAILED],
    );
    return { ok: false, code: "bad_login" };
  }
  await q.query("update users set failed_logins = 0, locked_until = null where id = $1", [u.id]);
  return { ok: true, userId: u.id };
}
