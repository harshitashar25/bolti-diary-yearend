"use client";
import Dexie, { type Table } from "dexie";
import type {
  Beneficiary,
  Disagreement,
  EditLogEntry,
  ExtractedFields,
  RecordFields,
  RuleHit,
  VisitType,
} from "@/lib/core/types";
import type { VisitState, Extractor } from "@/lib/core/pipeline";
import type { Outcome } from "@/lib/core/outcome";
import type { Symptom } from "@/lib/core/signals";
import type { Lang } from "@/lib/i18n/langs";

export interface DueItem {
  id: string;
  date: string;
  beneficiaryId: string;
  type: VisitType;
  doneVisitId?: string | null;
  completedDate?: string | null;
}

export type VisitStatus = "draft" | "pending" | "confirmed";

export interface VisitRow {
  id: string;
  type: VisitType;
  beneficiaryId: string | null;
  transcriptRaw: string;
  transcriptNorm: string;
  sttProvider: string;
  durationSec: number;
  repromptCount: number;
  followupCount: number;
  disagreements: Disagreement[];
  flags: string[];
  cannotCheck: string[];
  fields: RecordFields;
  editLog: EditLogEntry[];
  hits: RuleHit[];
  status: VisitStatus;
  lang: Lang;
  extractor: Extractor;
  extraction: ExtractedFields | null;
  state: VisitState;
  alertedRuleIds: string[];
  createdAt: number;
  confirmedAt?: number;
  /** 1 while the server has not acknowledged this version */
  dirty: 0 | 1;
  /** goes up on every local change, so an upload cannot hide a newer edit */
  rev: number;
  /** what the ANM decided */
  response?: { action: "seen" | "visiting" | "refer"; by: string; at: string };
  /** how they are after a red alert */
  outcome?: { value: Outcome; at: number };
  /** 1 while the server has not acknowledged the outcome */
  outcomeDirty?: 0 | 1;
}

/** A sickness count waiting to be sent. Deleted once the server has it. */
export interface IllnessRow {
  id: string;
  areaId: string;
  symptom: Symptom;
  people: number;
  houses: number;
  sameWater: boolean;
  danger: boolean;
  at: number;
}

export interface AreaRow {
  id: string;
  name: string;
  ward: number;
}

export interface PendingAudioRow {
  id: string;
  blob: Blob;
  mime: string;
  createdAt: number;
  attempts: number;
  lastError: string | null;
  nextAttemptAt: number;
  context: { visitId?: string; lang: Lang; repromptCount?: number };
}

export interface SettingRow {
  key: string;
  value: unknown;
}

export interface DebugRow {
  id?: number;
  ts: number;
  event: string;
  detail?: string;
}

class BoltiDB extends Dexie {
  areas!: Table<AreaRow, string>;
  beneficiaries!: Table<Beneficiary, string>;
  visits!: Table<VisitRow, string>;
  dueList!: Table<DueItem, string>;
  pendingAudio!: Table<PendingAudioRow, string>;
  settings!: Table<SettingRow, string>;
  debugLog!: Table<DebugRow, number>;
  illness!: Table<IllnessRow, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      areas: "id, ward",
      beneficiaries: "id, householdId, role",
      visits: "id, beneficiaryId, status, createdAt, dirty",
      dueList: "id, date, beneficiaryId",
      pendingAudio: "id, createdAt, nextAttemptAt",
      settings: "key",
      debugLog: "++id, ts",
    });
    this.version(2).stores({ illness: "id" });
  }
}

let current: BoltiDB | null = null;

/** Each signed-in ASHA has her own database on a shared phone. */
export function openDb(userId: string) {
  const name = `bolti-${userId}`;
  if (current?.name === name) return;
  current?.close();
  current = new BoltiDB(name);
}

export function db(): BoltiDB {
  if (!current) throw new Error("no local database is open");
  return current;
}

export async function deleteLocalData() {
  await current?.delete();
  current = null;
}

/** Ring buffer of 200 rows. Never personal data: event names and codes only. */
export async function logDebug(event: string, detail?: string) {
  try {
    const d = db();
    await d.debugLog.add({ ts: Date.now(), event, detail });
    const n = await d.debugLog.count();
    if (n > 200) {
      const old = await d.debugLog
        .orderBy("id")
        .limit(n - 200)
        .primaryKeys();
      await d.debugLog.bulkDelete(old as number[]);
    }
  } catch {
    /* ignore */
  }
}
