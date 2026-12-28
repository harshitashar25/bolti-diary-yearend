// After a red alert: how is the mother or baby now?
import { DAY_MS } from "./dates";

export const OUTCOMES = ["better", "same", "worse", "hospital"] as const;
export type Outcome = (typeof OUTCOMES)[number];

/** Ask from the next day, and again each day until they are better or in hospital. Stops after two weeks. */
export function outcomeDue(
  v: { status: string; createdAt: number; hits: { severity: string }[]; outcome?: { value: Outcome; at: number } },
  now: number,
): boolean {
  if (v.status !== "confirmed" || !v.hits.some((h) => h.severity === "red")) return false;
  if (v.outcome?.value === "better" || v.outcome?.value === "hospital") return false;
  return now - (v.outcome?.at ?? v.createdAt) >= DAY_MS && now - v.createdAt <= 14 * DAY_MS;
}
