"use client";
// Two-way sync. Up: visits that are confirmed or carry a red alert, then outcomes and sickness counts.
// Down: families, due list, ANM replies.
import { db, logDebug, type AreaRow, type DueItem, type VisitRow } from "./db";
import { api, ApiError } from "./api";
import type { Beneficiary } from "@/lib/core/types";
import type { Outcome } from "@/lib/core/outcome";

interface Pull {
  beneficiaries: Beneficiary[];
  areas: AreaRow[];
  due: DueItem[];
  visits: VisitRow[];
  responses: { visitId: string; action: "seen" | "visiting" | "refer"; by: string; at: string }[];
  outcomes: { visitId: string; value: Outcome; at: string }[];
}

const isRed = (v: VisitRow) => v.hits.some((h) => h.severity === "red");
const wantsUpload = (v: VisitRow) => v.status === "confirmed" || isRed(v);

let running: Promise<void> | null = null;
let again = false;

/** Safe to call at any time; overlapping calls collapse into one more round. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await round();
    } while (again);
  })().finally(() => (running = null));
  return running;
}

/** Keeps a row the server refuses and goes on; stops the round when the server cannot be reached. */
async function attempt(event: string, fn: () => Promise<void>) {
  try {
    await fn();
  } catch (e) {
    if (e instanceof ApiError && (e.status === 0 || e.status === 401 || e.status >= 429)) throw e;
    await logDebug(event, e instanceof ApiError ? e.code : "error");
  }
}

async function round() {
  if (!navigator.onLine) return;
  const d = db();
  try {
    for (const v of (await d.visits.where("dirty").equals(1).toArray()).filter(wantsUpload)) {
      await attempt("visit_rejected", async () => {
        const { extraction: _x, dirty: _d, response: _r, outcome: _o, outcomeDirty: _od, ...rest } = v;
        await api("/api/sync/visits", {
          body: { ...rest, status: v.status === "confirmed" ? "confirmed" : "draft" },
        });
        // Mark clean only if nothing changed while the request was in flight.
        await d.visits
          .where("id")
          .equals(v.id)
          .modify((cur) => {
            if (cur.rev === v.rev) cur.dirty = 0;
          });
      });
    }
    for (const v of await d.visits.filter((x) => x.outcomeDirty === 1).toArray())
      await attempt("outcome_rejected", async () => {
        const sent = v.outcome!;
        await api("/api/sync/outcomes", { body: { visitId: v.id, ...sent } });
        await d.visits
          .where("id")
          .equals(v.id)
          .modify((cur) => {
            if (cur.outcome?.at === sent.at) cur.outcomeDirty = 0;
          });
      });
    for (const r of await d.illness.toArray())
      await attempt("illness_rejected", async () => {
        await api("/api/illness", { body: r });
        await d.illness.delete(r.id);
      });
    await pull();
  } catch (e) {
    await logDebug("sync_failed", e instanceof ApiError ? e.code : "error");
  }
}

async function pull() {
  const d = db();
  const p = await api<Pull>("/api/sync");
  await d.transaction("rw", [d.beneficiaries, d.areas, d.dueList, d.visits, d.settings], async () => {
    await d.beneficiaries.clear();
    await d.beneficiaries.bulkPut(p.beneficiaries);
    await d.areas.clear();
    await d.areas.bulkPut(p.areas);
    // Local "done" marks for visits still waiting to upload win over the server's older view.
    const waiting = new Set((await d.visits.where("dirty").equals(1).toArray()).map((v) => v.id));
    const localDone = (await d.dueList.toArray()).filter((x) => x.doneVisitId && waiting.has(x.doneVisitId));
    await d.dueList.clear();
    await d.dueList.bulkPut(p.due);
    await d.dueList.bulkPut(localDone);
    const have = new Set(await d.visits.toCollection().primaryKeys());
    await d.visits.bulkPut(
      p.visits.filter((v) => !have.has(v.id)).map((v) => ({ ...v, extraction: null, dirty: 0 as const, rev: 0 })),
    );
    for (const r of p.responses)
      await d.visits.update(r.visitId, { response: { action: r.action, by: r.by, at: r.at } });
    for (const o of p.outcomes)
      await d.visits
        .where("id")
        .equals(o.visitId)
        .modify((cur) => {
          if (!cur.outcomeDirty) cur.outcome = { value: o.value, at: new Date(o.at).getTime() };
        });
    await d.settings.put({ key: "lastSync", value: Date.now() });
  });
}

export function startSync(): () => void {
  const go = () => document.visibilityState === "visible" && void syncNow();
  window.addEventListener("online", go);
  document.addEventListener("visibilitychange", go);
  const t = setInterval(go, 15_000);
  void syncNow();
  return () => {
    window.removeEventListener("online", go);
    document.removeEventListener("visibilitychange", go);
    clearInterval(t);
  };
}

export async function unsyncedCount(): Promise<number> {
  const d = db();
  const visits = await d.visits.filter((v) => (v.dirty === 1 && v.status === "confirmed") || v.outcomeDirty === 1).count();
  return visits + (await d.illness.count());
}
