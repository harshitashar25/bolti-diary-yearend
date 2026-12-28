"use client";
// Runs the pure pipeline for a visit, stores each step on the phone, and asks for a sync when it matters.
import type { Outcome } from "@/lib/core/outcome";
import { db, logDebug, type VisitRow } from "./db";
import { syncNow } from "./sync";
import { ApiError, extractFields } from "./api";
import { uid } from "@/lib/core/uid";
import { localDate, localTime } from "@/lib/core/dates";
import {
  runTranscript,
  applyFollowupAnswer,
  applyManualEdit,
  type Extractor,
  type VisitState,
} from "@/lib/core/pipeline";
import type { Asha, ExtractedFields, FieldValue, VisitType } from "@/lib/core/types";
import type { SessionUser } from "@/lib/server/auth";
import type { Lang } from "@/lib/i18n/langs";
import { detectVisitType } from "@/lib/core/visitType";
import { normaliseTranscript } from "@/lib/core/normalise";
import { resolveBeneficiary } from "@/lib/core/resolve";

export const todayStr = () => localDate(new Date());

export function ashaOf(u: Pick<SessionUser, "id" | "name" | "village">): Asha {
  return { id: u.id, name: u.name, nameHi: u.name, village: u.village };
}

interface Reading {
  visitType: VisitType;
  extraction: ExtractedFields | null;
  secondCheck: Record<string, number> | null;
  extractor: Extractor;
}

/** 105B + Prism; if the service fails the visit still goes on with the built-in rule-based reader. */
async function read(transcript: string, visitType: VisitType): Promise<Reading> {
  try {
    const r = await extractFields(transcript, visitType);
    return { visitType, extraction: r.fields, secondCheck: r.secondCheck, extractor: r.fields ? "llm-result" : "heuristic" };
  } catch (e) {
    await logDebug("extract_fallback", e instanceof ApiError ? e.code : "error");
    return { visitType, extraction: null, secondCheck: null, extractor: "heuristic" };
  }
}

function rowFromState(prev: Partial<VisitRow>, s: VisitState): VisitRow {
  return {
    id: s.meta.recordId,
    type: s.visitType,
    beneficiaryId: s.beneficiary?.id ?? null,
    transcriptRaw: s.transcriptRaw,
    transcriptNorm: s.transcriptNorm,
    sttProvider: s.meta.sttProvider,
    durationSec: prev.durationSec ?? 0,
    repromptCount: prev.repromptCount ?? 0,
    followupCount: s.followupCount,
    disagreements: s.disagreements,
    flags: s.flags,
    cannotCheck: s.cannotCheck,
    fields: s.fields,
    editLog: s.editLog,
    hits: s.hits,
    status: prev.status ?? "draft",
    lang: prev.lang ?? "hi-IN",
    extractor: s.extractor,
    extraction: prev.extraction ?? null,
    state: s,
    alertedRuleIds: prev.alertedRuleIds ?? [],
    createdAt: prev.createdAt ?? Date.now(),
    confirmedAt: prev.confirmedAt,
    response: prev.response,
    dirty: 1,
    rev: (prev.rev ?? 0) + 1,
  };
}

async function store(prev: Partial<VisitRow>, s: VisitState): Promise<VisitRow> {
  const row = rowFromState(prev, s);
  await db().visits.put(row);
  // The ANM hears about danger now, not after the ASHA has finished the form.
  if (row.hits.some((h) => h.severity === "red")) void syncNow();
  return row;
}

export interface NewVisit {
  transcript: string;
  asha: Asha;
  lang: Lang;
  durationSec: number;
  repromptCount: number;
  source: "sarvam" | "manual";
  beneficiaryId?: string;
}

export async function createVisit(input: NewVisit): Promise<VisitRow> {
  const beneficiaries = await db().beneficiaries.toArray();
  const now = new Date();
  // Decide whose visit and which register first, so 105B is given the right form.
  const norm = normaliseTranscript(input.transcript);
  const who = input.beneficiaryId ?? resolveBeneficiary(norm, beneficiaries).beneficiaryId;
  const type = detectVisitType(norm, beneficiaries.find((b) => b.id === who)?.role) ?? "HBNC";
  const r: Reading = input.transcript
    ? await read(input.transcript, type)
    : { visitType: type, extraction: null, secondCheck: null, extractor: "heuristic" };
  const s = runTranscript(input.transcript, {
    beneficiaries,
    today: localDate(now),
    nowTime: localTime(now),
    ...r,
    beneficiaryId: input.beneficiaryId,
    asha: input.asha,
    recordId: uid("v"),
    sttProvider: input.source,
  });
  const row = await store(
    { durationSec: input.durationSec, repromptCount: input.repromptCount, extraction: r.extraction, lang: input.lang },
    s,
  );
  await logDebug("visit_created", `${row.type}:${row.extractor}`);
  return row;
}

/** Same words, different family or register. */
export async function rerunVisit(id: string, patch: { beneficiaryId?: string; visitType?: VisitType }) {
  const v = await db().visits.get(id);
  if (!v || v.status === "confirmed") return null;
  const beneficiaries = await db().beneficiaries.toArray();
  const beneficiaryId = patch.beneficiaryId ?? v.beneficiaryId ?? undefined;
  const role = beneficiaries.find((b) => b.id === beneficiaryId)?.role;
  const type = patch.visitType ?? detectVisitType(v.transcriptNorm, role) ?? v.type;
  const r: Reading =
    type === v.type || !v.transcriptRaw
      ? { visitType: type, extraction: v.extraction, secondCheck: v.state.secondCheck, extractor: v.extractor }
      : await read(v.transcriptRaw, type);
  const s = runTranscript(v.transcriptRaw, {
    beneficiaries,
    today: v.state.meta.today,
    nowTime: v.state.meta.nowTime,
    ...r,
    beneficiaryId,
    asha: v.state.meta.asha,
    recordId: v.id,
    sttProvider: v.sttProvider,
  });
  return store({ ...v, extraction: r.extraction }, s);
}

async function change(id: string, fn: (s: VisitState) => VisitState) {
  const v = await db().visits.get(id);
  return v && v.status !== "confirmed" ? store(v, fn(v.state)) : null;
}

const iso = () => new Date().toISOString();
export const answerFollowup = (id: string, questionId: string, answer: string) =>
  change(id, (s) => applyFollowupAnswer(s, questionId, answer, iso()));
export const manualEdit = (id: string, field: string, value: FieldValue, reason: "manual" | "chip" = "manual") =>
  change(id, (s) => applyManualEdit(s, field, value, iso(), reason));
export const chipsDone = (id: string) => change(id, (s) => ({ ...s, chipsNeeded: false }));

export async function markAlerted(id: string, ruleIds: string[]) {
  const v = await db().visits.get(id);
  if (v) await db().visits.update(id, { alertedRuleIds: [...new Set([...v.alertedRuleIds, ...ruleIds])] });
}

/** Red hits the ASHA has not been shown yet. */
export function unseenRed(v: VisitRow): string[] {
  return v.hits
    .filter((h) => h.severity === "red" && !(v.alertedRuleIds ?? []).includes(h.ruleId))
    .map((h) => h.ruleId);
}

export async function confirmVisit(id: string) {
  const d = db();
  await d.transaction("rw", [d.visits, d.pendingAudio, d.dueList], async () => {
    const v = await d.visits.get(id);
    if (!v?.beneficiaryId || v.status === "confirmed") return;
    const day = v.state.meta.today;
    await d.visits.update(id, { status: "confirmed", confirmedAt: Date.now(), dirty: 1, rev: v.rev + 1 });
    // The recording is deleted the moment the record is confirmed.
    const audio = await d.pendingAudio.toArray();
    await d.pendingAudio.bulkDelete(audio.filter((a) => a.context.visitId === id).map((a) => a.id));
    // Same rule as the server (repo/visits.ts), so the list is right before the sync comes back.
    const due = await d.dueList.where("beneficiaryId").equals(v.beneficiaryId).toArray();
    for (const x of due.filter((x) => !x.doneVisitId && x.date <= day))
      await d.dueList.update(x.id, { doneVisitId: id, completedDate: day });
    const next = (v.type === "HBNC" ? v.fields.next_due_date : v.fields.nextDueDate)?.value;
    if (typeof next === "string")
      await d.dueList.put({ id: `due-${v.beneficiaryId}-${next}`, date: next, beneficiaryId: v.beneficiaryId, type: v.type });
  });
  void syncNow();
}

export async function recordOutcome(id: string, value: Outcome) {
  await db().visits.update(id, { outcome: { value, at: Date.now() }, outcomeDirty: 1 });
  void syncNow();
}

export async function deleteDraft(id: string) {
  const d = db();
  const v = await d.visits.get(id);
  if (!v || v.status === "confirmed") return;
  await d.visits.delete(id);
  const audio = await d.pendingAudio.toArray();
  await d.pendingAudio.bulkDelete(audio.filter((a) => a.context.visitId === id).map((a) => a.id));
}
