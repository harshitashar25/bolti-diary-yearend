// What a ward's pin on the supervisor's map says. Counts and fixed rules only.
import type { Signal, SignalLevel } from "./signals";

export type AreaStatus = "act" | "watch" | "calm";

export function areaStatus(a: { waiting: number; overdue: number }, levels: SignalLevel[]): AreaStatus {
  if (a.waiting > 0 || levels.includes("alert")) return "act";
  if (a.overdue > 0 || levels.includes("verify") || levels.includes("watch")) return "watch";
  return "calm";
}

export const signalsIn = (signals: Signal[], areaId: string) => signals.filter((s) => s.areaId === areaId);
