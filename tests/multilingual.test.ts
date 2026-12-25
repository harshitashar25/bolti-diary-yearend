import { describe, it, expect } from "vitest";
import { runTranscript, applyFollowupAnswer } from "@/lib/core/pipeline";
import { heuristicExtract } from "@/lib/core/heuristic";
import { parseFeedingAnswer, parseYesNo } from "@/lib/core/followups";
import { buildSeed } from "@/lib/core/seedData";
import { SAMPLES } from "@/lib/core/samples";
import { firstDue } from "@/lib/core/derive";

const today = "2026-12-25";
const { beneficiaries } = buildSeed(today);
const val = (t: string, type: "HBNC" | "ANC" = "HBNC") => {
  const r = heuristicExtract(t, type);
  return (id: string) => r[id].value;
};

describe("English notes (what Saaras returns for Tamil, Bengali, ...)", () => {
  it("reads signs stated present", () => {
    const v = val("The baby is breathing fast. There is pus in the navel. The baby looks yellow and had convulsions.");
    expect(["fast_breathing", "umbilical_pus_redness", "yellow_palms_soles", "convulsions"].map(v)).toEqual([true, true, true, true]);
  });
  it("reads a negation in front of the sign", () => {
    const v = val("The baby is not breathing fast. No convulsions. There is no pus in the navel. She isn't yellow.");
    expect(["fast_breathing", "convulsions", "umbilical_pus_redness", "yellow_palms_soles"].map(v)).toEqual([false, false, false, false]);
  });
  it("a negation does not leak across a full stop", () => {
    expect(val("No fever. Fits since morning.")("convulsions")).toBe(true);
  });
  it("Hindi negation still follows the sign", () => {
    const v = val("jhatke nahi peela hai");
    expect([v("convulsions"), v("yellow_palms_soles")]).toEqual([false, true]);
  });
  it("feeding", () => {
    expect(val("The baby is drinking milk well")("feeding_status")).toBe("feeding_well");
    expect(val("The baby is not feeding")("feeding_status")).toBe("not_feeding");
    expect(val("The baby is not feeding well")("feeding_status")).toBe("poor");
    expect(["well", "not well", "no", "very little"].map(parseFeedingAnswer)).toEqual(["feeding_well", "poor", "not_feeding", "poor"]);
    expect([parseYesNo("Yes."), parseYesNo("No, it isn't")]).toEqual([true, false]);
  });
  it("a translated Tamil note raises the breathing alert for the right baby", () => {
    const s = runTranscript(
      "Today I went to Pooja's house in ward 1. The baby is three days old. The weight is 2.8 kilos. The baby is drinking milk well. Body temperature is 37 degrees. The baby is breathing fast. No convulsions.",
      { beneficiaries, today, extractor: "heuristic" },
    );
    expect(s.beneficiary?.id).toBe("nb-0402");
    expect(s.fields.weight_kg.value).toBe(2.8);
    expect(s.fields.temperature_c.value).toBe(37);
    expect(s.hits.filter((h) => h.severity === "red").map((h) => h.ruleId)).toEqual(["HBNC-N04-FASTBR"]);
  });
});

describe("Prism second check", () => {
  const base = { beneficiaries, today, beneficiaryId: "nb-0402", extractor: "llm-result" as const, extraction: {} };
  const t = "Pooja ke bachche ko dekha, wajan teen kilo hai";
  it("a danger sign only Prism heard becomes a question, never a value", () => {
    const s = runTranscript(t, { ...base, secondCheck: { fast_breathing: 0.91, convulsions: 0.1 } });
    expect(s.fields.fast_breathing.value).toBeNull();
    expect(s.disagreements).toMatchObject([{ fieldId: "fast_breathing", source: "prism" }]);
    expect(s.followupQueue[0]).toMatchObject({ questionId: "q_breathing", reason: "disagreement" });
    const after = applyFollowupAnswer(s, "q_breathing", "haan");
    expect(after.hits.map((h) => h.ruleId)).toContain("HBNC-N04-FASTBR");
  });
  it("stays quiet when Prism is unsure or unavailable", () => {
    expect(runTranscript(t, { ...base, secondCheck: { fast_breathing: 0.4 } }).disagreements).toEqual([]);
    expect(runTranscript(t, { ...base, secondCheck: null }).disagreements).toEqual([]);
  });
});

describe("sample scripts and schedule", () => {
  it("the Hindi scripts resolve to the right family and alert as described", () => {
    const run = (id: string) =>
      runTranscript(SAMPLES.find((s) => s.id === id)!.script, { beneficiaries, today, extractor: "heuristic" });
    expect(run("newborn-hi").beneficiary?.id).toBe("nb-0102");
    const anc = run("pregnant-hi");
    expect([anc.beneficiary?.id, anc.visitType]).toEqual(["pw-0301", "ANC"]);
    expect([anc.fields.bp_systolic.value, anc.fields.bp_diastolic.value]).toEqual([150, 95]);
    expect(anc.hits.some((h) => h.severity === "red")).toBe(true);
  });
  it("first due date", () => {
    expect(firstDue("2026-12-25", today)).toBe("2026-12-28");
    expect(firstDue("2026-12-15", today)).toBe("2026-12-29");
    expect(firstDue("2026-10-01", today)).toBeNull();
  });
});
