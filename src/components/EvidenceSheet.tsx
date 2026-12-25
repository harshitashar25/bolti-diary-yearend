"use client";
import { useState } from "react";
import type { FieldDef, FieldValue, RecordField } from "@/lib/core/types";
import { Sheet } from "./Sheet";
import { fmtValue, sourceLabel } from "./format";
import { ENUM_EN, ENUM_HI } from "@/lib/i18n/hi";
import { useT } from "@/lib/i18n/ui";

export function Marked({ text, evidence }: { text: string; evidence: string | null }) {
  const i = evidence ? text.toLowerCase().indexOf(evidence.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  const end = i + evidence!.length;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded bg-mark px-0.5 font-semibold text-ink">{text.slice(i, end)}</mark>
      {text.slice(end)}
    </>
  );
}

export function EvidenceSheet({ onClose, def, field, transcriptRaw, transcriptNorm, onSave }: {
  onClose: () => void;
  def?: FieldDef;
  field?: RecordField;
  transcriptRaw: string;
  transcriptNorm: string;
  /** omitted when the record is final */
  onSave?: (v: FieldValue) => void;
}) {
  const [draft, setDraft] = useState("");
  const t = useT();
  const has = (s: string) => !!field?.evidence && s.toLowerCase().includes(field.evidence.toLowerCase());
  const shown = !has(transcriptRaw) && has(transcriptNorm) ? transcriptNorm : transcriptRaw;
  const close = () => {
    setDraft("");
    onClose();
  };
  const save = (v: FieldValue) => {
    onSave?.(v);
    close();
  };
  return (
    <Sheet open={!!def} onClose={close} title={def ? t(def.labelHi, def.labelEn) : ""}>
      {def && (
        <>
          <p className="text-3xl font-bold">{fmtValue(field?.value, t, def)}</p>
          <p className="text-ink-soft">{field?.value != null && sourceLabel(field, t)}</p>
          {transcriptRaw && (
            <>
              <h3 className="mt-4 font-semibold">{t("आपने क्या कहा", "What you said")}</h3>
              <p className="mt-1 rounded-xl bg-page p-3 leading-relaxed">
                <Marked text={shown} evidence={field?.evidence ?? null} />
              </p>
            </>
          )}
          {field?.source === "followup" && field.evidence && (
            <p className="mt-2">
              {t("सवाल का जवाब", "Your answer")}: <mark className="rounded bg-mark px-1">{field.evidence}</mark>
            </p>
          )}
          {!field?.evidence && field?.source !== "manual" && (
            <p className="mt-2 text-ink-soft">{t("यह बात रिकॉर्डिंग में नहीं मिली, इसलिए खाना ख़ाली है।", "This was not in the recording, so the column stays empty.")}</p>
          )}
          {field?.suggestion !== undefined && (
            <p className="mt-2">{t(`शायद फ़ारेनहाइट था: लगभग ${field.suggestion} °C`, `Possibly Fahrenheit: about ${field.suggestion} °C`)}</p>
          )}
          {onSave && (
            <>
              <h3 className="mb-2 mt-5 font-semibold">{t("ठीक करें", "Correct it")}</h3>
              {field?.suggestion !== undefined && (
                <button className="btn-outline mb-2 w-full" onClick={() => save(field.suggestion!)}>
                  {t(`${field.suggestion} °C लिखें`, `Use ${field.suggestion} °C`)}
                </button>
              )}
              {def.type === "boolean" && (
                <div className="grid grid-cols-2 gap-2">
                  <button className="btn-outline" onClick={() => save(true)}>{t("हाँ", "Yes")}</button>
                  <button className="btn-outline" onClick={() => save(false)}>{t("नहीं", "No")}</button>
                </div>
              )}
              {def.type === "enum" && (
                <div className="grid gap-2">
                  {def.enum!.map((e) => (
                    <button key={e} className="btn-outline" onClick={() => save(e)}>{t(ENUM_HI[e] ?? e, ENUM_EN[e] ?? e)}</button>
                  ))}
                </div>
              )}
              {(def.type === "number" || def.type === "string") && (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const s = draft.trim();
                    if (!s) return;
                    if (def.type === "string") return save(s);
                    const n = Number(s.replace(",", "."));
                    if (Number.isFinite(n)) save(n);
                  }}
                >
                  <input className="input" inputMode={def.type === "number" ? "decimal" : "text"} placeholder={def.unit ?? ""} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={t(def.labelHi, def.labelEn)} />
                  <button className="btn-primary" type="submit">{t("सेव", "Save")}</button>
                </form>
              )}
            </>
          )}
        </>
      )}
    </Sheet>
  );
}
