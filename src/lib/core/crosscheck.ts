// Cross-check the (post-evidence) LLM values against two independent readers. Never mutates values.
import type { Disagreement, ExtractedFields } from "./types";
import { DANGER_SIGNS } from "./schemas";

export function crossCheck(llm: ExtractedFields, heuristic: ExtractedFields): Disagreement[] {
  const out: Disagreement[] = [];
  for (const id of DANGER_SIGNS) {
    const h = heuristic[id];
    const l = llm[id];
    if (h && h.value === true && (!l || l.value !== true)) {
      out.push({ fieldId: id, heuristicValue: true, llmValue: l ? l.value : null, evidence: h.evidence, source: "rules" });
    }
  }
  return out;
}

/** Prism must be this sure before the ASHA is asked again. Tuned to ask too often rather than too rarely. */
export const PRISM_ASK_AT = 0.7;

/** Danger signs Prism heard in the transcript that did not make it into the record. */
export function prismCheck(fields: ExtractedFields, p: Record<string, number>): Disagreement[] {
  return Object.entries(p)
    .filter(([id, prob]) => prob >= PRISM_ASK_AT && id in fields && fields[id].value !== true)
    .map(([fieldId]) => ({
      fieldId,
      heuristicValue: true,
      llmValue: fields[fieldId].value,
      evidence: null,
      source: "prism" as const,
    }));
}
