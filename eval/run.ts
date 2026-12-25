// Default: the rule-based reader, offline. EVAL_LLM=1: Sarvam 105B + Prism, the same code as /api/extract (paid calls).
import fs from "node:fs";
import path from "node:path";
import { runTranscript } from "../src/lib/core/pipeline";
import { buildSeed } from "../src/lib/core/seedData";
import { detectVisitType } from "../src/lib/core/visitType";
import { normaliseTranscript } from "../src/lib/core/normalise";
import type { ExtractedFields, VisitType } from "../src/lib/core/types";
import { getEnv } from "../src/lib/server/env";
import { extractFields, secondCheck } from "../src/lib/server/extract";

interface Case {
  id: string;
  tag: string;
  transcript: string;
  visitType?: VisitType;
  beneficiaryId?: string;
  expected: { fields: Record<string, unknown>; red: string[] };
}

const today = "2026-11-30";
const seed = buildSeed(today);
const cases: Case[] = fs
  .readFileSync(path.join(__dirname, "cases.jsonl"), "utf8")
  .split("\n")
  .filter((l) => l.trim())
  .map((l) => JSON.parse(l));

async function runMode(mode: "heuristic" | "llm") {
  if (mode === "llm" && !getEnv().sarvamKey) {
    console.log(
      "EVAL_LLM=1 but SARVAM_API_KEY is not set. Skipping that row.",
    );
    return null;
  }
  let fieldTotal = 0;
  let fieldOk = 0;
  let redExpected = 0;
  let redFound = 0;
  let redFired = 0;
  let redCorrect = 0;
  let unsafeMiss = 0;
  const failing: string[] = [];
  for (const c of cases) {
    let extraction: ExtractedFields | null = null;
    let prism: Record<string, number> | null = null;
    if (mode === "llm") {
      const t = c.visitType ?? detectVisitType(normaliseTranscript(c.transcript)) ?? "HBNC";
      try {
        [extraction, prism] = await Promise.all([extractFields(c.transcript, t), secondCheck(c.transcript, t)]);
      } catch {
        extraction = null;
      }
    }
    const s = runTranscript(c.transcript, {
      beneficiaries: seed.beneficiaries,
      today,
      visitType: c.visitType,
      beneficiaryId: c.beneficiaryId,
      extraction,
      secondCheck: prism,
      extractor: extraction ? "llm-result" : "heuristic",
    });
    let caseOk = true;
    for (const [id, want] of Object.entries(c.expected.fields)) {
      fieldTotal++;
      const got = s.fields[id]?.value ?? null;
      const eq =
        typeof want === "number" && typeof got === "number" ? Math.abs(want - got) < 0.001 : got === want;
      if (eq) fieldOk++;
      else caseOk = false;
    }
    const red = s.hits.filter((h) => h.severity === "red").map((h) => h.ruleId);
    redExpected += c.expected.red.length;
    redFound += c.expected.red.filter((r) => red.includes(r)).length;
    redFired += red.length;
    redCorrect += red.filter((r) => c.expected.red.includes(r)).length;
    if (c.expected.red.length && !red.length) unsafeMiss++;
    if ([...c.expected.red].sort().join() !== [...red].sort().join()) caseOk = false;
    if (!caseOk) failing.push(c.id);
  }
  return {
    mode,
    cases: cases.length,
    fieldAccuracy: fieldOk / fieldTotal,
    redRecall: redExpected ? redFound / redExpected : 1,
    redPrecision: redFired ? redCorrect / redFired : 1,
    unsafeMiss,
    failing,
  };
}

(async () => {
  const rows = [await runMode("heuristic")];
  if (process.env.EVAL_LLM === "1") rows.push(await runMode("llm"));
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
  console.log(
    "| extractor | cases | fieldAccuracy | redRecall | redPrecision | unsafeMiss | failing cases |",
  );
  console.log("|---|---|---|---|---|---|---|");
  for (const r of rows) {
    if (!r) continue;
    console.log(
      `| ${r.mode} | ${r.cases} | ${pct(r.fieldAccuracy)} | ${pct(r.redRecall)} | ${pct(r.redPrecision)} | ${r.unsafeMiss} | ${r.failing.join(", ") || "none"} |`,
    );
  }
})();
