import { describe, it, expect } from "vitest";
import { buildSignals, type IllnessReport } from "@/lib/core/signals";
import { areaStatus } from "@/lib/core/areaStatus";
import { outcomeDue } from "@/lib/core/outcome";
import { DAY_MS } from "@/lib/core/dates";

const NOW = Date.UTC(2026, 11, 28);
const r = (o: Partial<IllnessReport> = {}): IllnessReport => ({
  areaId: "a", area: "Ward 1", symptom: "fever", people: 2, houses: 1, sameWater: false, danger: false, reportedAt: NOW - 1000, receivedAt: NOW - 1000, ...o,
});
const level = (rs: IllnessReport[], reviews: Parameters<typeof buildSignals>[1] = []) => buildSignals(rs, reviews, NOW)[0]?.level;

describe("sickness signals", () => {
  it("rises with the count, adding reports up", () => {
    expect(level([r()])).toBe("log");
    expect(level([r({ people: 3, houses: 2 }), r({ houses: 1 })])).toBe("watch");
    expect(level([r({ people: 10, houses: 2 })])).toBe("verify");
  });
  it("shared water matters for diarrhoea, not for fever; a danger sign always goes to the nurse", () => {
    expect(level([r({ symptom: "diarrhoea", houses: 2, sameWater: true })])).toBe("verify");
    expect(level([r({ houses: 2, sameWater: true })])).toBe("log");
    expect(level([r({ danger: true })])).toBe("verify");
  });
  it("forgets reports older than a week and keeps wards and symptoms apart", () => {
    expect(buildSignals([r({ reportedAt: NOW - 8 * DAY_MS })], [], NOW)).toEqual([]);
    expect(buildSignals([r(), r({ areaId: "b" }), r({ symptom: "rash" })], [], NOW)).toHaveLength(3);
  });
  it("only the nurse makes it an alert, and closing covers only what she saw", () => {
    const rs = [r({ people: 200, houses: 100 })];
    expect(level(rs)).toBe("verify");
    expect(level(rs, [{ areaId: "a", symptom: "fever", closedAt: null, verifiedAt: NOW - 500 }])).toBe("alert");
    const closed = [{ areaId: "a", symptom: "fever" as const, closedAt: NOW - 1000, verifiedAt: null }];
    expect(level(rs, closed)).toBeUndefined();
    expect(level([...rs, r({ receivedAt: NOW - 500 })], closed)).toBe("log");
  });
});

describe("a ward's pin", () => {
  it("shows the most urgent thing", () => {
    const none = { waiting: 0, overdue: 0 };
    expect(areaStatus(none, ["log"])).toBe("calm");
    expect(areaStatus({ ...none, overdue: 1 }, [])).toBe("watch");
    expect(areaStatus(none, ["verify"])).toBe("watch");
    expect(areaStatus(none, ["log", "alert"])).toBe("act");
    expect(areaStatus({ waiting: 1, overdue: 0 }, [])).toBe("act");
  });
});

describe("asking how they are after a red alert", () => {
  const v = { status: "confirmed", createdAt: NOW - 2 * DAY_MS, hits: [{ severity: "red" }] };
  it("asks from the next day until better or in hospital", () => {
    expect(outcomeDue(v, NOW)).toBe(true);
    expect(outcomeDue({ ...v, createdAt: NOW - 1000 }, NOW)).toBe(false);
    expect(outcomeDue({ ...v, hits: [{ severity: "amber" }] }, NOW)).toBe(false);
    expect(outcomeDue({ ...v, outcome: { value: "better", at: NOW - DAY_MS } }, NOW)).toBe(false);
    expect(outcomeDue({ ...v, outcome: { value: "same", at: NOW - 1000 } }, NOW)).toBe(false);
    expect(outcomeDue({ ...v, outcome: { value: "same", at: NOW - DAY_MS } }, NOW)).toBe(true);
    expect(outcomeDue({ ...v, createdAt: NOW - 20 * DAY_MS }, NOW)).toBe(false);
  });
});
