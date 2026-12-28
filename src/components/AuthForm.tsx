"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client/api";
import { HOME, useSession } from "@/lib/client/session";
import { useT, UiToggle } from "@/lib/i18n/ui";
import { Banner } from "./Banner";

export interface AuthField {
  name: string;
  hi: string;
  en: string;
  type?: "text" | "tel" | "pin";
  autoComplete?: string;
}

export function AuthForm({ title, intro, fields, endpoint, submitLabel, children }: { title: string; intro: string; fields: AuthField[]; endpoint: string; submitLabel: string; children: React.ReactNode }) {
  const t = useT();
  const router = useRouter();
  const { session, refresh } = useSession();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // A practice visitor is not signed in to anything real: let them start a team or sign in.
  const role = session?.user?.isDemo ? undefined : session?.user?.role;
  useEffect(() => {
    if (!role) return;
    const next = new URLSearchParams(window.location.search).get("next") ?? "";
    router.replace(/^\/(?!\/)[\w/-]*$/.test(next) && next !== "/" ? next : HOME[role]);
  }, [role, router]);

  return (
    <main className="mx-auto max-w-md p-4 pb-16">
      <div className="flex items-center justify-between">
        <Link href="/" className="flex min-h-tap items-center text-lg font-bold text-brand">Bolti Diary</Link>
        <UiToggle className="text-brand" />
      </div>
      <h1 className="mt-6 text-3xl font-bold">{title}</h1>
      <p className="mb-6 mt-1 text-ink-soft">{intro}</p>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          const body = Object.fromEntries(new FormData(e.currentTarget));
          setBusy(true);
          setError("");
          try {
            await api(endpoint, { body });
            await refresh();
          } catch (x) {
            setError((x as Error).message);
            setBusy(false);
          }
        }}
      >
        {fields.map((f) => (
          <label key={f.name}>
            <span className="label">{t(f.hi, f.en)}</span>
            <input
              name={f.name}
              className="input"
              required
              autoComplete={f.autoComplete ?? "off"}
              {...(f.type === "pin" ? { type: "password", inputMode: "numeric" as const, pattern: "\\d{6}", minLength: 6, maxLength: 6, title: "6 digits" } : f.type === "tel" ? { type: "tel", inputMode: "tel" as const, maxLength: 16 } : { type: "text", minLength: 2, maxLength: 80 })}
            />
          </label>
        ))}
        {error && <Banner tone="danger">{error}</Banner>}
        <button className="btn-primary" disabled={busy}>{busy ? "…" : submitLabel}</button>
      </form>
      <div className="mt-6 grid gap-2">{children}</div>
    </main>
  );
}
