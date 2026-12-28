"use client";
import Link from "next/link";
import { recordOutcome } from "@/lib/client/runVisit";
import type { VisitRow } from "@/lib/client/db";
import { OUTCOMES, type Outcome } from "@/lib/core/outcome";
import { useT } from "@/lib/i18n/ui";
import { fmtWhen, outcomeText } from "./format";

/** One tap on how the mother or baby is after a red alert. Works offline; the nurse sees it after the next sync. */
export function OutcomeButtons({ visit, onPick }: { visit: VisitRow; onPick?: (o: Outcome) => void }) {
  const t = useT();
  const now = visit.outcome;
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-2 gap-2">
        {OUTCOMES.map((o) => (
          <button key={o} aria-pressed={now?.value === o} className={now?.value === o ? "btn-primary" : "btn-outline"} onClick={() => void recordOutcome(visit.id, o).then(() => onPick?.(o))}>
            {outcomeText(o, t)}
          </button>
        ))}
      </div>
      {now && (
        <p className="text-ink-soft" aria-live="polite">
          {fmtWhen(now.at, t)} · {visit.outcomeDirty ? t("फ़ोन में सेव, भेजना बाक़ी", "Saved here, waiting to be sent") : t("एएनएम देख सकती हैं", "The nurse can see this")}
        </p>
      )}
      {now?.value === "worse" && <Link href="/emergency" className="btn-danger">{t("एम्बुलेंस चाहिए?", "Need an ambulance?")}</Link>}
    </div>
  );
}
