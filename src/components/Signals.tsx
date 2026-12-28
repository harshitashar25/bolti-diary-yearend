"use client";
import { useT } from "@/lib/i18n/ui";
import { SYMPTOMS, type Signal, type SignalLevel } from "@/lib/core/signals";

const LEVEL: Record<SignalLevel, { hi: string; en: string; cls: string }> = {
  log: { hi: "दर्ज", en: "Recorded", cls: "bg-page text-ink-soft" },
  watch: { hi: "नज़र रखें", en: "Watch", cls: "bg-warn-light text-ink" },
  verify: { hi: "एएनएम जाँचें", en: "Nurse to check", cls: "bg-warn text-ink" },
  alert: { hi: "पुष्टि हुई", en: "Confirmed", cls: "bg-danger text-white" },
};

export function Signals({ signals, actions }: { signals: Signal[]; actions?: (s: Signal) => React.ReactNode }) {
  const t = useT();
  return (
    <ul className="register divide-y divide-rule before:hidden">
      {signals.map((s) => (
        <li key={`${s.areaId}|${s.symptom}`} className="grid gap-2 px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <span className="font-semibold">{s.area}: {t(SYMPTOMS[s.symptom].hi, SYMPTOMS[s.symptom].en)}</span>
            <span className={`chip shrink-0 ${LEVEL[s.level].cls}`}>{t(LEVEL[s.level].hi, LEVEL[s.level].en)}</span>
          </div>
          <p className="text-ink-soft">{s.reasons.map((r) => t(r.hi, r.en)).join(" · ")}</p>
          {actions?.(s)}
        </li>
      ))}
    </ul>
  );
}
