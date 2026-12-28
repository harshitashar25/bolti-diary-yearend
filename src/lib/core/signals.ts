// Sickness in a ward: fixed counting rules, no model. The limits are for demonstration, not clinically validated.
import { DAY_MS } from "./dates";

export const SYMPTOMS = {
  fever: { hi: "बुख़ार", en: "Fever" },
  diarrhoea: { hi: "दस्त", en: "Diarrhoea" },
  vomiting: { hi: "उल्टी", en: "Vomiting" },
  cough: { hi: "बुख़ार और खाँसी", en: "Fever with cough" },
  rash: { hi: "बुख़ार और दाने", en: "Fever with rash" },
} as const;
export type Symptom = keyof typeof SYMPTOMS;
export const SYMPTOM_IDS = Object.keys(SYMPTOMS) as [Symptom, ...Symptom[]];

export const WINDOW_DAYS = 7;
const WATCH = { people: 5, houses: 3 };
const VERIFY = { people: 10, houses: 5 };
const WATERBORNE: Symptom[] = ["diarrhoea", "vomiting"];

/** log: only recorded. watch: rising. verify: the nurse should check. alert: the nurse has confirmed it. */
export type SignalLevel = "log" | "watch" | "verify" | "alert";
const ORDER: SignalLevel[] = ["alert", "verify", "watch", "log"];

export interface IllnessReport {
  areaId: string;
  area: string;
  symptom: Symptom;
  people: number;
  houses: number;
  sameWater: boolean;
  danger: boolean;
  /** when the ASHA noted it */
  reportedAt: number;
  /** when the server got it */
  receivedAt: number;
}
export interface SignalReview {
  areaId: string;
  symptom: Symptom;
  /** reports received up to here are settled */
  closedAt: number | null;
  verifiedAt: number | null;
}
export interface Signal {
  areaId: string;
  area: string;
  symptom: Symptom;
  level: SignalLevel;
  people: number;
  houses: number;
  reasons: { hi: string; en: string }[];
  /** newest report counted; a nurse's decision covers nothing later than this */
  lastAt: number;
}

export function buildSignals(reports: IllnessReport[], reviews: SignalReview[], now: number): Signal[] {
  const since = now - WINDOW_DAYS * DAY_MS;
  const key = (x: { areaId: string; symptom: string }) => `${x.areaId}|${x.symptom}`;
  const review = new Map(reviews.map((r) => [key(r), r]));
  const groups = new Map<string, IllnessReport[]>();
  for (const r of reports) {
    if (r.reportedAt < since || r.receivedAt <= (review.get(key(r))?.closedAt ?? -Infinity)) continue;
    groups.set(key(r), [...(groups.get(key(r)) ?? []), r]);
  }
  const out = [...groups].map(([k, rs]): Signal => {
    const { areaId, area, symptom } = rs[0];
    const people = rs.reduce((s, r) => s + r.people, 0);
    const houses = rs.reduce((s, r) => s + r.houses, 0);
    const water = WATERBORNE.includes(symptom) && houses >= 2 && rs.some((r) => r.sameWater);
    const danger = rs.some((r) => r.danger);
    const verified = (review.get(k)?.verifiedAt ?? -Infinity) >= since;

    const reasons = [
      {
        hi: `${WINDOW_DAYS} दिन में ${houses} घरों में ${people} लोग बीमार`,
        en: `${people} sick in ${houses} ${houses === 1 ? "house" : "houses"} in ${WINDOW_DAYS} days`,
      },
    ];
    if (water) reasons.push({ hi: "एक ही जगह का पानी पीते हैं", en: "They share a water source" });
    if (danger) reasons.push({ hi: "किसी में ख़तरे का लक्षण है", en: "Someone has a danger sign" });
    if (verified) reasons.push({ hi: "एएनएम ने पुष्टि की है", en: "Confirmed by the nurse" });

    const over = (l: typeof WATCH) => people >= l.people || houses >= l.houses;
    const level = verified ? "alert" : danger || water || over(VERIFY) ? "verify" : over(WATCH) ? "watch" : "log";
    return { areaId, area, symptom, level, people, houses, reasons, lastAt: Math.max(...rs.map((r) => r.receivedAt)) };
  });
  return out.sort((a, b) => ORDER.indexOf(a.level) - ORDER.indexOf(b.level) || b.lastAt - a.lastAt);
}
