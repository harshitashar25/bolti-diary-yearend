"use client";
// Asks at most three questions, out loud, in the ASHA's language. She can speak the answer or tap it.
import { useEffect, useRef, useState } from "react";
import type { VisitRow } from "@/lib/client/db";
import { PHRASES, QUESTIONS_EN, SWEEP_CHIPS } from "@/lib/i18n/hi";
import { useT } from "@/lib/i18n/ui";
import { playPhrase, stopAudio } from "@/lib/audio/play";
import { startCapture, type CaptureHandle } from "@/lib/audio/capture";
import { transcribeWav } from "@/lib/client/api";
import { Waveform } from "./Waveform";

type Phase = "asking" | "listening" | "thinking" | "idle";

export function FollowupBubble({ visit, voice, paused, onAnswer, onChip, onChipsDone }: {
  visit: VisitRow;
  /** she spoke this visit, so open the microphone after each question */
  voice: boolean;
  /** a red alert is about to be shown: don't ask or listen yet */
  paused: boolean;
  onAnswer: (questionId: string, answer: string) => Promise<void>;
  onChip: (fieldId: string) => Promise<void>;
  onChipsDone: () => Promise<void>;
}) {
  const t = useT();
  const q = visit.state.followupQueue[0];
  const [phase, setPhase] = useState<Phase>("idle");
  const [heard, setHeard] = useState("");
  const [num, setNum] = useState("");
  const [spoken, setSpoken] = useState<string | undefined>();
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const cap = useRef<CaptureHandle | null>(null);
  const busy = useRef(false);
  const turn = useRef(0); // goes up when the question changes; stale audio or mic results are dropped

  const closeMic = () => {
    cap.current?.cancel();
    cap.current = null;
    setAnalyser(null);
  };

  const submit = async (answer: string) => {
    if (!q || busy.current) return;
    busy.current = true;
    turn.current++;
    closeMic();
    stopAudio();
    setHeard(answer);
    setPhase("thinking");
    try {
      await onAnswer(q.questionId, answer);
    } finally {
      busy.current = false;
      setNum("");
      setPhase("idle");
    }
  };

  const listen = async () => {
    const mine = turn.current;
    setPhase("listening");
    try {
      const h = await startCapture({ maxSec: 15, onAutoStop: () => void stopAndSend() });
      if (turn.current !== mine) return h.cancel();
      cap.current = h;
      setAnalyser(h.analyser);
    } catch {
      setPhase("idle");
    }
  };

  const stopAndSend = async () => {
    const h = cap.current;
    if (!h) return;
    const mine = turn.current;
    cap.current = null;
    setAnalyser(null);
    setHeard("");
    setPhase("thinking");
    try {
      const rec = await h.stop();
      const r = await transcribeWav(rec.wav, visit.lang);
      if (turn.current !== mine) return;
      if (r.transcript.trim()) await submit(r.transcript);
      else setPhase("idle");
    } catch {
      if (turn.current === mine) setPhase("idle");
    }
  };

  const key = q && !paused ? `${visit.id}:${visit.followupCount}:${q.questionId}` : "";
  useEffect(() => {
    if (!key) return;
    const mine = ++turn.current;
    void (async () => {
      setSpoken(undefined);
      setPhase("asking");
      await playPhrase(q.questionId, visit.lang, (text) => turn.current === mine && setSpoken(text));
      if (turn.current !== mine) return;
      if (voice) await listen();
      else setPhase("idle");
    })();
    return () => {
      turn.current++;
      closeMic();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!q && visit.state.chipsNeeded)
    return (
      <section className="card border-2 border-warn" aria-live="polite">
        <p className="text-lg font-bold">{t("कौन सा लक्षण है?", "Which sign?")}</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {SWEEP_CHIPS.map((c) => {
            const on = visit.fields[c.fieldId]?.value === true;
            return (
              <button key={c.fieldId} aria-pressed={on} className={on ? "btn-danger" : "btn border border-danger text-danger"} onClick={() => void onChip(c.fieldId)}>
                {t(c.labelHi, c.labelEn)}
              </button>
            );
          })}
        </div>
        <button className="btn-primary mt-3 w-full" onClick={() => void onChipsDone()}>{t("हो गया", "Done")}</button>
      </section>
    );
  if (!q || paused) return null;

  const tap = (label: string, answer: string) => (
    <button className="btn-outline" onClick={() => void submit(answer)}>{label}</button>
  );
  return (
    <section className="card border-2 border-brand" aria-live="polite">
      <p className="text-sm text-ink-soft">
        {t(`सवाल ${visit.followupCount + 1}, ज़्यादा से ज़्यादा 3`, `Question ${visit.followupCount + 1} of at most 3`)}
        {q.reason === "disagreement" && t(" · पक्का करने के लिए", " · to be sure")}
      </p>
      <p className="text-xl font-bold leading-snug">{t(PHRASES[q.questionId], QUESTIONS_EN[q.questionId] ?? "")}</p>
      {spoken && visit.lang !== "hi-IN" && <p className="mt-1 text-lg" lang={visit.lang}>{spoken}</p>}

      {phase === "listening" && (
        <div className="mt-3">
          <Waveform analyser={analyser} />
          <button className="btn-danger mt-2 w-full" onClick={() => void stopAndSend()}>{t("बोल दिया", "I have answered")}</button>
        </div>
      )}
      {phase === "thinking" && <p className="mt-3">{heard ? `“${heard}”` : t("समझ रही हूँ…", "Listening back…")}</p>}

      {phase !== "thinking" && (
        <div className="mt-3 grid gap-2">
          {(q.kind === "yesno" || q.kind === "sweep") && (
            <div className="grid grid-cols-2 gap-2">
              {tap(t("हाँ", "Yes"), "haan")}
              {tap(t("नहीं", "No"), "nahi")}
            </div>
          )}
          {q.kind === "enum" && (
            <>
              {tap(t("ठीक से पी रहा", "Feeding well"), "haan theek pee raha")}
              {tap(t("कम पी रहा", "Feeding less"), "kam pee raha")}
              {tap(t("नहीं पी रहा", "Not feeding"), "nahi pee raha")}
            </>
          )}
          {q.kind === "unit" && (
            <div className="grid grid-cols-2 gap-2">
              {tap(t("फ़ारेनहाइट", "Fahrenheit"), "fahrenheit")}
              {tap(t("सेल्सियस", "Celsius"), "celsius")}
            </div>
          )}
          {(q.kind === "number" || q.kind === "bp") && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (num.trim()) void submit(q.kind === "bp" ? num.replace(/\s*\/\s*/, " by ") : num);
              }}
            >
              <input className="input" inputMode={q.kind === "bp" ? "text" : "decimal"} placeholder={q.kind === "bp" ? "120/80" : ""} value={num} onChange={(e) => setNum(e.target.value)} aria-label={t("जवाब", "Answer")} />
              <button className="btn-primary" type="submit">{t("ठीक", "OK")}</button>
            </form>
          )}
          <div className="flex gap-2">
            {phase === "idle" && <button className="btn-primary flex-1" onClick={() => void listen()}>{t("जवाब बोलिए", "Speak the answer")}</button>}
            <button className="btn-quiet flex-1" onClick={() => void playPhrase(q.questionId, visit.lang)}>{t("फिर सुनिए", "Hear it again")}</button>
          </div>
        </div>
      )}
    </section>
  );
}
