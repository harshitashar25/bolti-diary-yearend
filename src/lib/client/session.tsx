"use client";
// Who is signed in. The answer is cached so an ASHA with no signal can still open the app.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, ApiError } from "./api";
import { openDb } from "./db";
import type { SessionUser, UserRole } from "@/lib/server/auth";

export interface Session {
  user: SessionUser | null;
  anm: { name: string; phone: string | null } | null;
  ai: boolean;
}
const CACHE = "bolti-session";
export const HOME: Record<UserRole, string> = { asha: "/app", anm: "/anm", admin: "/admin" };

interface Ctx {
  session: Session | null; // null while unknown
  refresh: () => Promise<Session>;
  practise: (role: UserRole) => Promise<void>;
  /** `after` runs once the server has ended the session, before leaving the page */
  signOut: (after?: () => Promise<void>) => Promise<void>;
}
const C = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const router = useRouter();

  const accept = useCallback((s: Session) => {
    if (s.user?.role === "asha") openDb(s.user.id);
    if (s.user) localStorage.setItem(CACHE, JSON.stringify(s));
    else localStorage.removeItem(CACHE);
    setSession(s);
    return s;
  }, []);

  const refresh = useCallback(async () => {
    try {
      return accept(await api<Session>("/api/auth/me"));
    } catch (e) {
      const cached = localStorage.getItem(CACHE);
      const offline = e instanceof ApiError && e.status !== 401;
      const s: Session = offline && cached ? JSON.parse(cached) : { user: null, anm: null, ai: false };
      if (s.user?.role === "asha") openDb(s.user.id);
      setSession(s);
      return s;
    }
  }, [accept]);

  useEffect(() => void refresh(), [refresh]);

  const value = useMemo<Ctx>(
    () => ({
      session,
      refresh,
      practise: async (role) => {
        await api("/api/auth/demo", { body: { role } });
        await refresh();
        router.push(HOME[role]);
      },
      signOut: async (after) => {
        await api("/api/auth/logout", { body: {} });
        await after?.();
        localStorage.removeItem(CACHE);
        window.location.href = "/";
      },
    }),
    [session, refresh, router],
  );
  return <C.Provider value={value}>{children}</C.Provider>;
}

export function useSession(): Ctx {
  const c = useContext(C);
  if (!c) throw new Error("SessionProvider missing");
  return c;
}

/** Renders children only for the given roles; everyone else is sent where they belong. */
export function RequireRole({ roles, children }: { roles: UserRole[]; children: React.ReactNode }) {
  const { session } = useSession();
  const router = useRouter();
  const path = usePathname();
  const role = session?.user?.role;
  const ok = !!role && roles.includes(role);
  useEffect(() => {
    if (session && !ok) router.replace(role ? HOME[role] : `/login?next=${encodeURIComponent(path)}`);
  }, [session, ok, role, router, path]);
  if (!ok) return <p className="p-8 text-center text-ink-soft" role="status">…</p>;
  return <>{children}</>;
}

export function useUser(): SessionUser {
  const u = useSession().session?.user;
  if (!u) throw new Error("useUser outside RequireRole");
  return u;
}
