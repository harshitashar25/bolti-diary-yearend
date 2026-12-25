"use client";
import Link from "next/link";
import { useT, UiToggle } from "@/lib/i18n/ui";

export function TopBar({ title, back = "/app", wide = false }: { title: string; back?: string | null; wide?: boolean }) {
  const t = useT();
  return (
    <header className="sticky top-0 z-30 bg-brand text-white no-print">
      <div className={`mx-auto flex items-center gap-1 px-2 ${wide ? "max-w-5xl" : "max-w-md"}`}>
        {back !== null && (
          <Link href={back} className="flex min-h-tap min-w-tap items-center justify-center text-2xl" aria-label={t("वापस", "Back")}>
            ←
          </Link>
        )}
        <h1 className={`flex-1 truncate text-lg font-bold ${back === null ? "pl-2" : ""}`}>{title}</h1>
        <UiToggle />
        <Link href="/settings" className="flex min-h-tap items-center px-2 font-semibold">
          {t("सेटिंग", "Settings")}
        </Link>
      </div>
    </header>
  );
}
