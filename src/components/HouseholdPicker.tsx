"use client";
import { useMemo, useState } from "react";
import type { Beneficiary } from "@/lib/core/types";
import { jaroWinkler, phoneticKey } from "@/lib/core/resolve";
import { Sheet } from "./Sheet";
import { useT } from "@/lib/i18n/ui";

/** Read-only fuzzy search over romanised and Devanagari names. */
export function HouseholdPicker({
  open,
  onClose,
  beneficiaries,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  beneficiaries: Beneficiary[];
  onPick: (b: Beneficiary) => void;
}) {
  const t = useT();
  const [q, setQ] = useState("");
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return beneficiaries;
    return beneficiaries
      .map((b) => {
        const names = [
          b.displayName,
          b.displayNameHi,
          b.motherName ?? "",
          b.motherNameHi ?? "",
          ...b.aliases,
          `ward ${b.ward}`,
        ];
        const score = Math.max(
          ...names.map((n) => {
            const nl = n.toLowerCase();
            if (!nl) return 0;
            if (nl.includes(s)) return 1;
            if (phoneticKey(nl) === phoneticKey(s)) return 1;
            return Math.max(...nl.split(/\s+/).map((w) => jaroWinkler(w, s)));
          }),
        );
        return { b, score };
      })
      .filter((x) => x.score >= 0.75)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.b);
  }, [q, beneficiaries]);
  return (
    <Sheet open={open} onClose={onClose} title={t("किसकी विज़िट थी?", "Whose visit was it?")}>
      <input
        className="input mb-3"
        placeholder={t("नाम खोजें", "Search a name")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label={t("नाम खोजें", "Search a name")}
      />
      <ul className="grid gap-2">
        {list.map((b) => (
          <li key={b.id}>
            <button className="btn-outline w-full justify-between text-left" onClick={() => onPick(b)}>
              <span>{t(b.labelHi, `${b.displayName}, ward ${b.ward}`)}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="text-ink-soft">{t("कोई नहीं मिला", "Nobody found")}</li>}
      </ul>
    </Sheet>
  );
}
