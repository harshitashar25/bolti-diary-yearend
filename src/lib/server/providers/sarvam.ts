// Every call to Sarvam AI lives in this file. Request shapes follow https://docs.sarvam.ai/openapi/apis.json
//   Saaras  /speech-to-text        the visit and the spoken answers
//   105B    /v2/chat/completions   transcript -> register fields, each with a verbatim quote
//   Prism   /v2/systemone          independent yes/no second check on every danger sign
//   Mayura  /translate             questions, alerts and family advice in the listener's language
//   Bulbul  /text-to-speech        says them out loud
import { getEnv } from "../env";
import { HttpError, UpstreamError } from "../errors";
import { sttMode, type Lang } from "@/lib/i18n/langs";

const BASE = "https://api.sarvam.ai";
const RETRY = new Set([429, 500, 502, 503, 504]);

async function call<T>(path: string, body: FormData | object, timeoutMs: number): Promise<T> {
  const key = getEnv().sarvamKey;
  if (!key) throw new HttpError("key_not_set");
  const form = body instanceof FormData;
  for (let attempt = 0; ; attempt++) {
    let retryable = true;
    let failure: UpstreamError;
    try {
      const r = await fetch(BASE + path, {
        method: "POST",
        headers: { "api-subscription-key": key, ...(form ? {} : { "content-type": "application/json" }) },
        body: form ? body : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (r.ok) return (await r.json()) as T;
      retryable = RETRY.has(r.status);
      // Status only: an error body can echo the transcript.
      console.warn(JSON.stringify({ event: "sarvam_error", path, status: r.status, attempt }));
      failure = new UpstreamError("upstream_error");
    } catch (e) {
      const timedOut = (e as Error).name === "TimeoutError";
      retryable = !timedOut; // the user already waited once
      failure = new UpstreamError(timedOut ? "timeout" : "upstream_error");
    }
    if (!retryable || attempt >= 1) throw failure;
    await new Promise((res) => setTimeout(res, 700));
  }
}

/** `names` are the families this ASHA looks after: Saaras is biased towards them, so "Sunita" is not "Sunitha". */
export async function transcribe(wav: Blob, lang: Lang, names: string[]): Promise<string> {
  const fd = new FormData();
  fd.append("file", wav, "visit.wav");
  fd.append("model", getEnv().sttModel);
  fd.append("mode", sttMode(lang));
  fd.append("language_code", lang);
  const terms = [...new Set(names.map((x) => x.trim().slice(0, 64)).filter(Boolean))].slice(0, 50);
  if (terms.length) fd.append("keyterms", JSON.stringify(terms));
  const j = await call<{ transcript?: string }>("/speech-to-text", fd, 20_000);
  if (typeof j.transcript !== "string") throw new UpstreamError("invalid_output");
  return j.transcript;
}

/** Reasoning is off: it shares the token budget with the answer, and can leave the answer empty. */
export async function chatJson(system: string, user: string, name: string, schema: object): Promise<string> {
  const j = await call<{ choices?: { message?: { content?: string | null } }[] }>(
    "/v2/chat/completions",
    {
      model: "sarvam-105b",
      temperature: 0,
      max_tokens: 4096,
      reasoning_effort: null,
      response_format: { type: "json_schema", json_schema: { name, strict: true, schema } },
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    },
    30_000,
  );
  return j.choices?.[0]?.message?.content ?? "";
}

/** Returns P(yes) for each question. */
export async function decide(state: string, questions: Record<string, string>): Promise<Record<string, number>> {
  const j = await call<{ answers?: Record<string, { noul?: number }> }>(
    "/v2/systemone",
    {
      model: "sarvam-prism",
      state,
      questions: Object.fromEntries(
        Object.entries(questions).map(([id, instructions]) => [id, { type: "noul", instructions }]),
      ),
    },
    15_000,
  );
  const out: Record<string, number> = {};
  for (const id of Object.keys(questions)) {
    const p = j.answers?.[id]?.noul;
    if (typeof p === "number" && p >= 0 && p <= 1) out[id] = p;
  }
  return out;
}

export async function translate(hindi: string, to: Lang): Promise<string> {
  if (to === "hi-IN") return hindi;
  const j = await call<{ translated_text?: string }>(
    "/translate",
    {
      input: hindi.slice(0, 1000),
      source_language_code: "hi-IN",
      target_language_code: to,
      model: "mayura:v1",
      mode: "modern-colloquial",
      numerals_format: "international",
    },
    15_000,
  );
  if (!j.translated_text) throw new UpstreamError("invalid_output");
  return j.translated_text;
}

/** WAV, base64. */
export async function speak(text: string, lang: Lang): Promise<string> {
  const { ttsModel, ttsSpeaker } = getEnv();
  const j = await call<{ audios?: string[] }>(
    "/text-to-speech",
    { text, language_code: lang, model: ttsModel, speaker: ttsSpeaker },
    20_000,
  );
  if (!j.audios?.[0]) throw new UpstreamError("invalid_output");
  return j.audios[0];
}
