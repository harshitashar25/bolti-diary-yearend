import type { FieldDef, FieldValue, RecordField } from "@/lib/core/types";
import type { Outcome } from "@/lib/core/outcome";
import { ENUM_EN, ENUM_HI } from "@/lib/i18n/hi";

export type T = (hi: string, en: string) => string;

export function fmtValue(v: FieldValue | undefined, t: T, def?: Pick<FieldDef, "type" | "unit">): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? t("हाँ", "Yes") : t("नहीं", "No");
  if (def?.type === "enum") return t(ENUM_HI[String(v)] ?? String(v), ENUM_EN[String(v)] ?? String(v));
  if (typeof v === "number") return `${Math.round(v * 100) / 100}${def?.unit ? ` ${def.unit}` : ""}`;
  return String(v);
}

export function statusLabel(f: RecordField | undefined, t: T): { text: string; cls: string } | null {
  if (!f || f.status === "missing") return { text: t("नहीं बताया", "Not said"), cls: "text-ink-soft" };
  if (f.status === "needs_confirmation") return { text: t("जाँचें", "Please check"), cls: "text-amber-800" };
  return null;
}

export function sourceLabel(f: RecordField | undefined, t: T): string {
  switch (f?.source) {
    case "derived":
      return t("अपने-आप", "worked out");
    case "manual":
      return t("हाथ से", "by hand");
    case "followup":
      return t("सवाल का जवाब", "answered");
    default:
      return t("बोला गया", "spoken");
  }
}
export const fmtDate = (d: string | null | undefined, t: T) =>
  d ? new Date(`${d}T00:00:00`).toLocaleDateString(t("hi-IN", "en-IN"), { day: "numeric", month: "short" }) : "—";
export const fmtWhen = (d: string | number, t: T) =>
  new Date(d).toLocaleString(t("hi-IN", "en-IN"), { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export function outcomeText(o: Outcome, t: T): string {
  if (o === "better") return t("पहले से ठीक", "Better");
  if (o === "same") return t("वैसा ही", "The same");
  if (o === "worse") return t("हालत बिगड़ी", "Worse");
  return t("अस्पताल में", "In hospital");
}

export type ReplyAction = "seen" | "visiting" | "refer";
/** The nurse's reply, as the ASHA reads it. */
export function replyText(a: ReplyAction, t: T): string {
  if (a === "visiting") return t("एएनएम ख़ुद आ रही हैं", "The nurse is coming");
  if (a === "refer") return t("आज ही स्वास्थ्य केंद्र भेजिए", "Send them to the health centre today");
  return t("एएनएम ने देख लिया", "The nurse has seen it");
}
