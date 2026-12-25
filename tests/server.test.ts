import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { clientIp, rateLimit, _resetRateLimit } from "@/lib/server/ratelimit";
import { extractFields, extractionSchema, firstJsonObject, sanitiseExtraction } from "@/lib/server/extract";
import { decide, transcribe } from "@/lib/server/providers/sarvam";
import { isWaking } from "@/lib/server/db";
import { spokenFields } from "@/lib/core/schemas";

describe("ratelimit", () => {
  beforeEach(() => _resetRateLimit());
  it("limits one caller without touching another, then recovers", () => {
    for (let i = 0; i < 40; i++) expect(rateLimit("t", "a", 40, 1000)).toBeNull();
    expect(rateLimit("t", "a", 40, 1000)).toBeGreaterThan(0);
    expect(rateLimit("t", "b", 40, 1000)).toBeNull();
    expect(rateLimit("t", "a", 40, 62000)).toBeNull();
  });
  it("ignores a forged first x-forwarded-for entry", () => {
    const h = (x: Record<string, string>) => new Request("http://x", { headers: x });
    expect(clientIp(h({ "x-forwarded-for": "6.6.6.6, 10.0.0.1" }))).toBe("10.0.0.1");
    expect(clientIp(h({ "x-real-ip": "9.9.9.9", "x-forwarded-for": "6.6.6.6" }))).toBe("9.9.9.9");
  });
});

describe("database connection", () => {
  it("retries a waking database, not a wrong password", () => {
    expect(isWaking({ code: "ECONNREFUSED" })).toBe(true);
    expect(isWaking({ code: "57P03" })).toBe(true);
    expect(isWaking(Object.assign(new AggregateError([]), { code: "ETIMEDOUT" }))).toBe(true); // seen on Railway
    expect(isWaking({ code: "28P01", message: "password authentication failed" })).toBe(false);
  });
});

describe("model output parsing", () => {
  const defs = spokenFields("HBNC").filter((d) => ["weight_kg", "feeding_status", "convulsions"].includes(d.id));
  it("strips <think> and fences, takes the first balanced object", () => {
    const raw =
      '<think>{"x":1}</think>```json\n{"fields":{"weight_kg":{"value":"2.3","confidence":1.4,"evidence":"do point teen kilo"}}}\n``` trailing {}';
    expect(firstJsonObject(raw)).toContain('"fields"');
    const out = sanitiseExtraction(raw, defs);
    expect(out.weight_kg).toEqual({ value: 2.3, confidence: 1, evidence: "do point teen kilo" });
    expect(out.convulsions.value).toBeNull();
  });
  it("drops unknown fields and invalid values", () => {
    const out = sanitiseExtraction(
      '{"fields":{"hack":{"value":1},"weight_kg":{"value":""},"feeding_status":{"value":"great","confidence":0.9,"evidence":"x"}}}',
      defs,
    );
    expect(Object.keys(out).sort()).toEqual(["convulsions", "feeding_status", "weight_kg"]);
    expect(out.feeding_status.value).toBeNull();
    expect(out.weight_kg.value).toBeNull();
  });
  it("throws on no JSON", () => expect(() => sanitiseExtraction("sorry", defs)).toThrow());
  it("the strict schema requires every spoken field", () => {
    const all = spokenFields("ANC");
    expect(extractionSchema(all).properties.fields.required).toEqual(all.map((d) => d.id));
  });
});

describe("Sarvam client (fetch stubbed)", () => {
  const f = vi.fn();
  beforeEach(() => {
    process.env.SARVAM_API_KEY = "test-key";
    vi.stubGlobal("fetch", f.mockReset());
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => {
    delete process.env.SARVAM_API_KEY;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

  it("Saaras: translates Tamil, romanises Hindi, sends family names as keyterms", async () => {
    f.mockImplementation(async () => json({ transcript: "ok" }));
    await transcribe(new Blob(["x"]), "ta-IN", ["Sunita Kumari", "Sunita Kumari", " "]);
    const fd = f.mock.calls[0][1].body as FormData;
    expect([fd.get("mode"), fd.get("language_code"), fd.get("keyterms")]).toEqual(["translate", "ta-IN", '["Sunita Kumari"]']);
    await transcribe(new Blob(["x"]), "hi-IN", []);
    expect((f.mock.calls[1][1].body as FormData).get("mode")).toBe("translit");
  });
  it("105B: reasoning is off and the schema is strict", async () => {
    f.mockResolvedValue(
      json({ choices: [{ message: { content: '{"fields":{"weight_kg":{"value":3,"confidence":0.9,"evidence":"3 kilo"}}}' } }] }),
    );
    const out = await extractFields("wajan 3 kilo hai theek hai", "HBNC");
    expect(out.weight_kg.value).toBe(3);
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(body.reasoning_effort).toBeNull();
    expect(body.response_format.json_schema.strict).toBe(true);
  });
  it("Prism: returns probabilities and drops anything malformed", async () => {
    f.mockResolvedValue(json({ answers: { a: { noul: 0.93 }, b: { noul: "x" } } }));
    expect(await decide("s", { a: "?", b: "?", c: "?" })).toEqual({ a: 0.93 });
  });
  it("retries a 429 once, and never retries a rejected key", async () => {
    f.mockResolvedValueOnce(json({}, 429)).mockResolvedValueOnce(json({ answers: { a: { noul: 1 } } }));
    expect(await decide("s", { a: "?" })).toEqual({ a: 1 });
    f.mockReset().mockImplementation(async () => json({}, 403));
    await expect(decide("s", { a: "?" })).rejects.toMatchObject({ code: "upstream_error" });
    expect(f).toHaveBeenCalledTimes(1);
  });
});
