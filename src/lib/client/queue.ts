"use client";
// Recordings made with no signal. Kept on the phone and turned into visits when it returns.
import { db, logDebug, type PendingAudioRow } from "./db";
import { uid } from "@/lib/core/uid";
import { transcribeWav, ApiError } from "./api";
import { createVisit } from "./runVisit";
import type { Asha } from "@/lib/core/types";
import { splitWav } from "@/lib/audio/capture";

const MAX_BACKOFF_S = 300;
let draining = false;

export const backoffSec = (attempts: number) => Math.min(MAX_BACKOFF_S, 2 ** Math.max(1, attempts));

/** `holdMs` keeps the background worker away while the page is processing the same recording. */
export async function enqueueAudio(blob: Blob, context: PendingAudioRow["context"], holdMs = 0) {
  const row: PendingAudioRow = {
    id: uid("pa"),
    blob,
    mime: blob.type || "audio/wav",
    createdAt: Date.now(),
    attempts: 0,
    lastError: null,
    nextAttemptAt: Date.now() + holdMs,
    context,
  };
  await db().pendingAudio.put(row);
  return row;
}

export const isWaiting = (a: PendingAudioRow) => !a.context.visitId;

/** Transcribe a recording of any length: Saaras takes 30 s at a time, so long notes are cut at a pause. */
export async function transcribeAll(wav: Blob, lang: PendingAudioRow["context"]["lang"]) {
  const texts: string[] = [];
  let durationSec = 0;
  for (const part of await splitWav(wav)) {
    const t = await transcribeWav(part, lang);
    texts.push(t.transcript);
    durationSec += t.durationSec;
  }
  return { transcript: texts.join(" ").trim(), durationSec };
}

export async function drainQueue(asha: Asha) {
  if (draining || !navigator.onLine) return;
  draining = true;
  try {
    const d = db();
    const due = (await d.pendingAudio.toArray()).filter((a) => isWaiting(a) && a.nextAttemptAt <= Date.now());
    for (const item of due) {
      try {
        const t = await transcribeAll(item.blob, item.context.lang);
        const v = await createVisit({
          transcript: t.transcript,
          asha,
          lang: item.context.lang,
          source: "sarvam",
          durationSec: t.durationSec,
          repromptCount: item.context.repromptCount ?? 0,
        });
        await d.pendingAudio.update(item.id, { context: { ...item.context, visitId: v.id }, lastError: null });
      } catch (e) {
        const attempts = item.attempts + 1;
        const code = e instanceof ApiError ? e.code : "error";
        await d.pendingAudio.update(item.id, {
          attempts,
          lastError: code,
          nextAttemptAt: Date.now() + backoffSec(attempts) * 1000,
        });
        await logDebug("queue_retry", code);
        if (code === "offline") break;
      }
    }
  } finally {
    draining = false;
  }
}

export function startQueue(asha: Asha): () => void {
  const go = () => document.visibilityState === "visible" && void drainQueue(asha);
  window.addEventListener("online", go);
  document.addEventListener("visibilitychange", go);
  const t = setInterval(go, 20_000);
  go();
  return () => {
    window.removeEventListener("online", go);
    document.removeEventListener("visibilitychange", go);
    clearInterval(t);
  };
}
