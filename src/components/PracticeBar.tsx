"use client";
import { useState } from "react";
import { useSession } from "@/lib/client/session";
import { useT } from "@/lib/i18n/ui";
import type { UserRole } from "@/lib/server/auth";

/** Practice teams only: says the families are invented, and lets one visitor play all three people. */
export function PracticeBar() {
  const { session, practise } = useSession();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const user = session?.user;
  if (!user?.isDemo) return null;
  const roles: [UserRole, string][] = [
    ["asha", t("आशा", "ASHA")],
    ["anm", t("एएनएम", "Nurse")],
    ["admin", t("सुपरवाइज़र", "Supervisor")],
  ];
  return (
    <div className="no-print bg-ink px-3 py-1 text-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-4">
        <p className="text-sm">{t("अभ्यास टीम: सब परिवार काल्पनिक हैं", "Practice team: every family is invented")}</p>
        <div className="flex items-center" role="group" aria-label={t("किस रूप में देखें", "View as")}>
          {roles.map(([r, label]) => (
            <button
              key={r}
              disabled={busy}
              aria-pressed={user.role === r}
              className={`min-h-[44px] px-3 text-sm font-semibold ${user.role === r ? "underline decoration-mark decoration-4 underline-offset-8" : "text-white/80 hover:text-white"}`}
              onClick={async () => {
                if (user.role === r) return;
                setBusy(true);
                await practise(r).catch(() => undefined);
                setBusy(false);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
