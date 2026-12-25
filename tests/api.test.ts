// Real route handlers against a real Postgres engine (PGlite, in memory). Nothing is mocked except the clock-free AI key.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from "vitest";
import { getDb } from "@/lib/server/db";
import { _resetRateLimit } from "@/lib/server/ratelimit";
import { runTranscript, type VisitState } from "@/lib/core/pipeline";
import { istToday, addDays } from "@/lib/core/dates";
import type { Beneficiary } from "@/lib/core/types";
import * as demo from "@/app/api/auth/demo/route";
import * as signup from "@/app/api/auth/signup/route";
import * as loginR from "@/app/api/auth/login/route";
import * as logoutR from "@/app/api/auth/logout/route";
import * as me from "@/app/api/auth/me/route";
import * as sync from "@/app/api/sync/route";
import * as push from "@/app/api/sync/visits/route";
import * as families from "@/app/api/families/route";
import * as anm from "@/app/api/anm/overview/route";
import * as anmVisit from "@/app/api/anm/visits/[id]/route";
import * as respond from "@/app/api/anm/alerts/[visitId]/route";
import * as admin from "@/app/api/admin/overview/route";
import * as users from "@/app/api/admin/users/route";
import * as user1 from "@/app/api/admin/users/[id]/route";
import * as areas from "@/app/api/admin/areas/route";
import * as assign from "@/app/api/admin/assign/route";
import * as org from "@/app/api/admin/org/route";
import * as extract from "@/app/api/extract/route";
import * as health from "@/app/api/health/route";

/* eslint-disable @typescript-eslint/no-explicit-any */
type H = (r: Request, x?: any) => Promise<Response>;
async function hit(h: H, o: { cookie?: string; body?: unknown; method?: string; params?: any; q?: string; origin?: string } = {}) {
  const res = await h(
    new Request(`http://app.test/api${o.q ?? ""}`, {
      method: o.method ?? (o.body === undefined ? "GET" : "POST"),
      headers: { host: "app.test", ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.origin ? { origin: o.origin } : {}) },
      body: o.body === undefined ? undefined : JSON.stringify(o.body),
    }),
    { params: Promise.resolve(o.params ?? {}) },
  );
  return { status: res.status, json: (await res.json()) as any, cookie: res.headers.get("set-cookie")?.split(";")[0] };
}
const practice = async (role: string, cookie?: string) => (await hit(demo.POST, { body: { role }, cookie })).cookie!;

const FEVER =
  "Ward 3 wali Sunita ke ghar gayi, wajan do point teen kilo, doodh theek pee raha hai, saans tez nahi hai, jhatke nahi, peela nahi, naabhi mein mavaad nahi, sust nahi, chhaati nahi dhansti, bukhaar 38 degree hai";
const today = istToday();
function upload(s: VisitState, over: Record<string, unknown> = {}) {
  return {
    id: s.meta.recordId,
    type: s.visitType,
    beneficiaryId: s.beneficiary?.id ?? null,
    status: "confirmed",
    createdAt: Date.now(),
    followupCount: 0,
    transcriptRaw: s.transcriptRaw,
    state: s,
    ...over,
  };
}
const visit = (bens: Beneficiary[], id: string, text = FEVER) =>
  runTranscript(text, { beneficiaries: bens, today, extractor: "heuristic", recordId: id });

beforeAll(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
beforeEach(() => _resetRateLimit());
afterAll(async () => (await getDb()).close());

describe("health", () => {
  it("reports the database and never the key", async () => {
    process.env.SARVAM_API_KEY = "sk-secret-value";
    const r = await hit(health.GET as H);
    delete process.env.SARVAM_API_KEY;
    expect(r.json).toMatchObject({ ok: true, database: true, sarvam: true });
    expect(JSON.stringify(r.json)).not.toContain("secret");
  });
});

describe("the loop: ASHA speaks -> ANM responds -> ASHA sees it", () => {
  it("works end to end and counts a house once", async () => {
    const asha = await practice("asha");
    const pulled = (await hit(sync.GET, { cookie: asha })).json;
    expect(pulled.beneficiaries.length).toBe(5);
    expect(pulled.due.length).toBe(5);

    const s = visit(pulled.beneficiaries, "v_loop");
    expect(s.beneficiary?.id).toBe("nb-0102");
    // draft first: the ANM must hear about danger before the ASHA has pressed yes
    expect((await hit(push.POST, { cookie: asha, body: upload(s, { status: "draft" }) })).json.red).toBeGreaterThan(0);

    const anmC = await practice("anm", asha);
    const seen = (await hit(anm.GET, { cookie: anmC })).json.visits[0];
    expect(seen).toMatchObject({ id: "v_loop", status: "draft", level: "red", action: null, asha: "Sunita Devi" });
    expect(seen.alerts.map((a: any) => a.ruleId)).toContain("HBNC-N01-FEVER");
    expect((await hit(respond.POST, { cookie: anmC, params: { visitId: "v_loop" }, body: { action: "visiting" } })).status).toBe(200);
    expect((await hit(sync.GET, { cookie: asha })).json.responses).toMatchObject([{ visitId: "v_loop", action: "visiting", by: "Kavita Singh" }]);

    const adminC = await practice("admin", asha);
    const covered = async (q = "") =>
      (await hit(admin.GET, { cookie: adminC, q })).json.users.find((u: any) => u.name === "Sunita Devi");
    expect(await covered()).toMatchObject({ houses: 8, covered: 0 });
    for (let i = 0; i < 3; i++) expect((await hit(push.POST, { cookie: asha, body: upload(s) })).status).toBe(200);
    expect(await covered()).toMatchObject({ houses: 8, covered: 1 });
    expect(await covered(`?month=${today.slice(0, 7)}`)).toMatchObject({ covered: 1 });
    expect(await covered("?month=2020-01")).toMatchObject({ covered: 0 });

    const after = (await hit(sync.GET, { cookie: asha })).json;
    const mine = after.due.filter((d: any) => d.beneficiaryId === "nb-0102");
    expect(mine.find((d: any) => d.doneVisitId === "v_loop").completedDate).toBe(today);
    expect(mine.find((d: any) => !d.doneVisitId).date).toBe(addDays(today, 7));
    expect(after.visits[0].id).toBe("v_loop"); // a new phone gets her records back
    // the ANM's answer survived the confirmation
    expect(after.responses.length).toBe(1);
  });

  it("re-runs the rules on the server, whatever the phone claims", async () => {
    const asha = await practice("asha");
    const bens = (await hit(sync.GET, { cookie: asha })).json.beneficiaries;
    const s = { ...visit(bens, "v_liar"), hits: [] };
    expect((await hit(push.POST, { cookie: asha, body: { ...upload(s), hits: [] } })).json.red).toBeGreaterThan(0);
  });

  it("a late draft cannot reopen a confirmed visit", async () => {
    const asha = await practice("asha");
    const bens = (await hit(sync.GET, { cookie: asha })).json.beneficiaries;
    const s = visit(bens, "v_final");
    await hit(push.POST, { cookie: asha, body: upload(s) });
    await hit(push.POST, { cookie: asha, body: upload(s, { status: "draft" }) });
    expect((await hit(sync.GET, { cookie: asha })).json.visits[0].status).toBe("confirmed");
  });
});

describe("who can see what", () => {
  it("teams are sealed off from each other", async () => {
    const a = await practice("asha");
    const bens = (await hit(sync.GET, { cookie: a })).json.beneficiaries;
    await hit(push.POST, { cookie: a, body: upload(visit(bens, "v_private")) });
    const other = await practice("anm");
    expect((await hit(anm.GET, { cookie: other })).json.visits).toEqual([]);
    expect((await hit(anmVisit.GET, { cookie: other, params: { id: "v_private" } })).status).toBe(404);
    expect((await hit(respond.POST, { cookie: other, params: { visitId: "v_private" }, body: { action: "seen" } })).status).toBe(404);
  });
  it("401 without a session, 403 for the wrong role", async () => {
    const asha = await practice("asha");
    for (const h of [admin.GET, anm.GET, sync.GET]) expect((await hit(h)).status).toBe(401);
    for (const [h, body] of [[admin.GET], [users.POST, {}], [areas.POST, {}], [assign.POST, {}]] as [H, unknown?][])
      expect((await hit(h, { cookie: asha, body })).status).toBe(403);
    expect((await hit(org.DELETE, { cookie: asha, body: {}, method: "DELETE" })).status).toBe(403);
  });
  it("an ASHA cannot file a visit for a family outside her areas", async () => {
    const asha = await practice("asha");
    const bens = (await hit(sync.GET, { cookie: asha })).json.beneficiaries;
    const adminC = await practice("admin", asha);
    const me1 = (await hit(admin.GET, { cookie: adminC })).json.users.find((u: any) => u.name === "Sunita Devi");
    expect((await hit(assign.POST, { cookie: adminC, body: { ashaId: me1.id, areaIds: [] } })).status).toBe(200);
    expect((await hit(push.POST, { cookie: asha, body: upload(visit(bens, "v_out")) })).status).toBe(403);
    expect((await hit(sync.GET, { cookie: asha })).json.beneficiaries).toEqual([]);
  });
  it("rejects a cross-site write and malformed bodies", async () => {
    const asha = await practice("asha");
    expect((await hit(push.POST, { cookie: asha, body: {}, origin: "https://evil.test" })).status).toBe(403);
    expect((await hit(push.POST, { cookie: asha, body: { id: 1 }, origin: "http://app.test" })).status).toBe(400);
  });
});

describe("a real team, from sign-up", () => {
  const admin1 = { team: "Sitapur Block", village: "Sitapur", name: "Dr Rao", phone: "+91 98765 43210", pin: "482913" };
  it("signs up, builds a team, adds a family", async () => {
    const a = await hit(signup.POST, { body: admin1 });
    expect(a.status).toBe(200);
    expect((await hit(signup.POST, { body: admin1 })).status).toBe(409);
    const cookie = a.cookie!;
    const u = await hit(users.POST, { cookie, body: { name: "Radha", phone: "9876500001", pin: "111222", role: "asha" } });
    const area = await hit(areas.POST, { cookie, body: { name: "Ward 7", ward: 7 } });
    expect((await hit(areas.POST, { cookie, body: { name: "Again", ward: 7 } })).status).toBe(409);
    await hit(assign.POST, { cookie, body: { ashaId: u.json.id, areaIds: [area.json.id] } });

    const radha = (await hit(loginR.POST, { body: { phone: "09876500001", pin: "111222" } })).cookie!;
    const fam = await hit(families.POST, {
      cookie: radha,
      body: { kind: "newborn", areaId: area.json.id, headName: "Vijay", womanName: "Lakshmi Bai", dob: addDays(today, -1), birthWeightKg: 2.9 },
    });
    expect(fam.json.beneficiary).toMatchObject({ ward: 7, motherName: "Lakshmi Bai" });
    const pulled = (await hit(sync.GET, { cookie: radha })).json;
    expect(pulled.due).toMatchObject([{ date: addDays(today, 2), type: "HBNC" }]);
    const s = visit(pulled.beneficiaries, "v_l", "Lakshmi ke ghar gayi, bachche ko jhatke aaye, wajan teen kilo");
    expect(s.beneficiary?.motherName).toBe("Lakshmi Bai");
    const future = { kind: "newborn", areaId: area.json.id, headName: "Vijay", womanName: "X Y", dob: addDays(today, 3), birthWeightKg: null };
    expect((await hit(families.POST, { cookie: radha, body: future })).status).toBe(400);

    // switching her off ends her session at once
    await hit(user1.PATCH, { cookie, params: { id: u.json.id }, body: { active: false }, method: "PATCH" });
    expect((await hit(sync.GET, { cookie: radha })).status).toBe(401);
    expect((await hit(loginR.POST, { body: { phone: "9876500001", pin: "111222" } })).status).toBe(401);

    expect((await hit(org.DELETE, { cookie, body: { confirmName: "nope" }, method: "DELETE" })).status).toBe(400);
    expect((await hit(org.DELETE, { cookie, body: { confirmName: "Sitapur Block" }, method: "DELETE" })).status).toBe(200);
    expect((await hit(me.GET, { cookie })).json.user).toBeNull();
  });
  it("locks after five wrong PINs, even for the right one", async () => {
    await hit(signup.POST, { body: { ...admin1, phone: "9876543211" } });
    for (let i = 0; i < 5; i++)
      expect((await hit(loginR.POST, { body: { phone: "9876543211", pin: "000000" } })).status).toBe(401);
    expect((await hit(loginR.POST, { body: { phone: "9876543211", pin: "482913" } })).status).toBe(423);
  });
  it("sign out kills the session on the server", async () => {
    const c = await practice("asha");
    await hit(logoutR.POST, { cookie: c, body: {} });
    expect((await hit(sync.GET, { cookie: c })).status).toBe(401);
  });
});

describe("AI routes", () => {
  it("says so when no key is configured", async () => {
    const r = await hit(extract.POST, { cookie: await practice("asha"), body: { transcript: "x y", visitType: "HBNC" } });
    expect([r.status, r.json.error]).toEqual([503, "key_not_set"]);
  });
  it("stops at the daily team limit", async () => {
    process.env.SARVAM_API_KEY = "k";
    process.env.AI_CALLS_PER_TEAM_PER_DAY = "1";
    const r = await hit(extract.POST, { cookie: await practice("asha"), body: { transcript: "x y", visitType: "HBNC" } });
    delete process.env.SARVAM_API_KEY;
    delete process.env.AI_CALLS_PER_TEAM_PER_DAY;
    expect([r.status, r.json.error]).toEqual([429, "quota"]);
  });
});
