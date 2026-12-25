// Transcript -> register fields (Sarvam 105B), plus an independent danger-sign check (Sarvam Prism).
import { z } from "zod";
import type { ExtractedFields, FieldDef, FieldValue, VisitType } from "@/lib/core/types";
import { spokenFields } from "@/lib/core/schemas";
import { chatJson, decide } from "./providers/sarvam";
import { UpstreamError } from "./errors";
import { EXTRACT_SYSTEM_PROMPT, buildUserMessage } from "./extractPrompt";

/** Strip <think> and code fences, return the first balanced {...}. */
export function firstJsonObject(text: string): string | null {
  const s = text.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/```(?:json)?/gi, "");
  const start = s.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return s.slice(start, i + 1);
  }
  return null;
}

const FieldOut = z.object({
  value: z.union([z.number(), z.string(), z.boolean(), z.null()]).default(null),
  confidence: z.coerce.number().default(0),
  evidence: z.union([z.string(), z.null()]).default(null),
});
const Out = z.object({ fields: z.record(z.string(), z.unknown()) });

function coerce(value: FieldValue, d: FieldDef): FieldValue {
  if (value === null) return null;
  switch (d.type) {
    case "number": {
      const n = typeof value === "number" ? value : value === "" ? NaN : Number(value);
      return Number.isFinite(n) ? n : null;
    }
    case "boolean":
      return value === true || value === "true" ? true : value === false || value === "false" ? false : null;
    case "enum":
      return d.enum?.includes(String(value)) ? String(value) : null;
    default:
      return String(value).trim() || null;
  }
}

/** Keep only known fields with valid values. Throws when there is no usable JSON at all. */
export function sanitiseExtraction(raw: string, defs: FieldDef[]): ExtractedFields {
  const js = firstJsonObject(raw);
  if (!js) throw new Error("no JSON object found");
  const parsed = Out.parse(JSON.parse(js));
  const out: ExtractedFields = {};
  for (const d of defs) {
    const r = FieldOut.safeParse(parsed.fields[d.id] ?? {});
    const value = r.success ? coerce(r.data.value, d) : null;
    out[d.id] =
      r.success && value !== null
        ? { value, confidence: Math.min(1, Math.max(0, r.data.confidence || 0)), evidence: r.data.evidence }
        : { value: null, confidence: 0, evidence: null };
  }
  return out;
}

export function extractionSchema(defs: FieldDef[]) {
  const nullable = (type: string) => ({ anyOf: [{ type }, { type: "null" }] });
  const props = Object.fromEntries(
    defs.map((d) => [
      d.id,
      {
        type: "object",
        additionalProperties: false,
        required: ["value", "confidence", "evidence"],
        properties: {
          value:
            d.type === "enum"
              ? { anyOf: [{ type: "string", enum: d.enum }, { type: "null" }] }
              : nullable(d.type),
          confidence: { type: "number" },
          evidence: nullable("string"),
        },
      },
    ]),
  );
  return {
    type: "object",
    additionalProperties: false,
    required: ["fields"],
    properties: {
      fields: { type: "object", additionalProperties: false, required: defs.map((d) => d.id), properties: props },
    },
  };
}

export async function extractFields(transcript: string, type: VisitType): Promise<ExtractedFields> {
  const defs = spokenFields(type);
  const run = () =>
    chatJson(EXTRACT_SYSTEM_PROMPT, buildUserMessage(defs, transcript), "visit_record", extractionSchema(defs));
  const wordy = transcript.trim().split(/\s+/).length >= 5;
  let last: ExtractedFields | null = null;
  for (let i = 0; i < 2; i++) {
    try {
      last = sanitiseExtraction(await run(), defs);
      if (!wordy || Object.values(last).some((f) => f.value !== null)) return last;
    } catch (e) {
      if (e instanceof UpstreamError) throw e;
      if ((e as { code?: string }).code) throw e;
    }
  }
  if (last) return last; // still empty: the follow-up questions protect the record
  throw new UpstreamError("invalid_output");
}

/** Danger signs Prism is asked about. Phrased so that "yes" always means danger. */
export const DANGER_QUESTIONS: Record<VisitType, Record<string, string>> = {
  HBNC: {
    fast_breathing: "Does the health worker say the baby is breathing fast?",
    chest_indrawing: "Does the health worker say the baby's chest is sinking in while breathing?",
    convulsions: "Does the health worker say the baby had fits or convulsions?",
    lethargy_or_limp: "Does the health worker say the baby is limp, very drowsy or lethargic?",
    yellow_palms_soles: "Does the health worker say the baby looks yellow (jaundice)?",
    umbilical_pus_redness: "Does the health worker say there is pus or redness at the baby's navel?",
  },
  ANC: {
    severe_headache: "Does the health worker say the pregnant woman has a severe headache?",
    blurred_vision: "Does the health worker say the pregnant woman has blurred vision?",
    vaginal_bleeding: "Does the health worker say the pregnant woman is bleeding?",
    swelling_face_hands: "Does the health worker say the pregnant woman has swelling of the face or hands?",
  },
};

export function secondCheck(transcript: string, type: VisitType) {
  return decide(`Transcript of a community health worker describing one home visit:\n${transcript}`, DANGER_QUESTIONS[type]);
}
