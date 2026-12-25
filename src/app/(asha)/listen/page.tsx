"use client";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Banner } from "@/components/Banner";
import { TopBar } from "@/components/TopBar";
import { Waveform } from "@/components/Waveform";
import { HouseholdPicker } from "@/components/HouseholdPicker";
import { Sheet } from "@/components/Sheet";
import { db, type VisitRow } from "@/lib/client/db";
import { ashaOf, createVisit, rerunVisit, unseenRed } from "@/lib/client/runVisit";
import { enqueueAudio, transcribeAll } from "@/lib/client/queue";
import { ApiError } from "@/lib/client/api";
import { getLang } from "@/lib/client/settings";
import { useUser } from "@/lib/client/session";
import { qualityGate, MAX_REPROMPTS } from "@/lib/audio/quality";
import { playPhrase, stopAudio } from "@/lib/audio/play";
import { startCapture, toRecording, type CaptureHandle, type Recording } from "@/lib/audio/capture";
import { SAMPLES } from "@/lib/core/samples";
import { PHRASES } from "@/lib/i18n/hi";
import { useT } from "@/lib/i18n/ui";
import type { Lang } from "@/lib/i18n/langs";

type Phase = "opening" | "recording" | "sample" | "writing" | "filling" | "typing" | "noise" | "which" | "pick" | "error" | "queued";
const HOLD_MS = 120_000;

function Listen() {
  const router = useRouter();
  const sp = useSearchParams();
  const t = useT();
  const user = useUser();
  const sample = SAMPLES.find((s) => s.id === sp.get("sample"));
  const [phase, setPhase] = useState<Phase>(sp.get("type") ? "typing" : "opening");
  const [seconds, setSeconds] = useState(0);
  const [text, setText] = useState("");
  const [transcript, setTranscript] = useState("");
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const [visit, setVisit] = useState<VisitRow | null>(null);
  const [error, setError] = useState("");
  const [tries, setTries] = useState(0);
  const cap = useRef<CaptureHandle | null>(null);
  const alive = useRef(true);
  const heldId = useRef<string | null>(null);
  const bens = useLiveQuery(() => db().beneficiaries.toArray(), [], []);

  const fail = (code: string) => {
    setError(code);
    setPhase("error");
  };
  const open = useCallback(
    (v: VisitRow) => alive.current && router.replace(unseenRed(v).length ? `/alert/${v.id}` : `/review/${v.id}`),
    [router],
  );

  const settle = useCallback(
    (v: VisitRow) => {
      setVisit(v);
      if (v.beneficiaryId) return open(v);
      if (v.state.resolve.ambiguity.length >= 2) {
        setPhase("which");
        void playPhrase("d_who", v.lang);
      } else setPhase("pick");
    },
    [open],
  );

  const process = useCallback(
    async (rec: Recording, lang: Lang) => {
      const noisy = () => {
        setPhase("noise");
        void playPhrase("noise", lang);
      };
      setPhase("writing");
      if (!qualityGate(rec.metrics).ok) return noisy();
      // Saved first: whatever happens next, the visit is not lost.
      const held = await enqueueAudio(rec.wav, { lang, repromptCount: tries }, HOLD_MS);
      heldId.current = held.id;
      let said: { transcript: string; durationSec: number };
      try {
        said = await transcribeAll(rec.wav, lang);
      } catch (e) {
        await db().pendingAudio.update(held.id, { nextAttemptAt: Date.now() + 5000 });
        const code = e instanceof ApiError ? e.code : "error";
        if (code === "offline") return setPhase("queued");
        return fail(code);
      }
      if (!qualityGate(rec.metrics, said.transcript).ok) {
        await db().pendingAudio.delete(held.id);
        return noisy();
      }
      setTranscript(said.transcript);
      setPhase("filling");
      const v = await createVisit({ ...said, asha: ashaOf(user), lang, repromptCount: tries, source: "sarvam" });
      await db().pendingAudio.update(held.id, { context: { ...held.context, visitId: v.id } });
      settle(v);
    },
    [settle, tries, user],
  );

  const stop = useCallback(async () => {
    const h = cap.current;
    if (!h) return;
    cap.current = null;
    setAnalyser(null);
    setPhase("writing");
    const rec = await h.stop().catch(() => null);
    if (rec) await process(rec, await getLang());
    else fail("bad_audio");
  }, [process]);
  const stopRef = useRef(stop);
  stopRef.current = stop;

  const begin = useCallback(async () => {
    setPhase("opening");
    setTranscript("");
    if (sample) {
      try {
        const r = await fetch(`/api/sample/${sample.id}`);
        if (!r.ok) {
          const { error: code } = (await r.json().catch(() => ({}))) as { error?: string };
          return fail(code === "quota" || code === "key_not_set" ? code : "no_sample");
        }
        const blob = await r.blob();
        const rec = await toRecording(blob);
        if (!alive.current) return;
        setPhase("sample");
        const a = new Audio(URL.createObjectURL(blob));
        void a.play().catch(() => undefined);
        sampleAudio.current = a;
        await process(rec, sample.lang);
      } catch {
        fail("offline");
      }
      return;
    }
    const lang = await getLang();
    // The cue ends before the microphone opens, so it is not recorded.
    await Promise.race([playPhrase("listen_cue", lang), new Promise((r) => setTimeout(r, 4000))]);
    if (!alive.current) return;
    stopAudio();
    try {
      const h = await startCapture({ onAutoStop: () => void stopRef.current(), maxSec: 90 });
      if (!alive.current) return h.cancel();
      cap.current = h;
      setAnalyser(h.analyser);
      setSeconds(0);
      setPhase("recording");
    } catch {
      fail("mic_unavailable");
    }
  }, [process, sample]);
  const sampleAudio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (phase !== "recording") return;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [phase]);

  // React runs effects twice in development; the timeout makes the first, discarded run harmless.
  useEffect(() => {
    alive.current = true;
    const id = sp.get("type") ? undefined : setTimeout(() => void begin(), 50);
    return () => {
      alive.current = false;
      clearTimeout(id);
      cap.current?.cancel();
      cap.current = null;
      sampleAudio.current?.pause();
      stopAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const typed = async (words: string) => {
    setPhase("filling");
    setTranscript(words);
    // She has typed it instead, so the failed recording must not become a second visit.
    if (heldId.current) await db().pendingAudio.delete(heldId.current);
    settle(await createVisit({ transcript: words.trim(), asha: ashaOf(user), lang: await getLang(), durationSec: 0, repromptCount: tries, source: "manual" }));
  };
  const choose = async (id: string) => {
    const v = visit && (await rerunVisit(visit.id, { beneficiaryId: id }));
    if (v) open(v);
  };

  const errors: Record<string, string> = {
    mic_unavailable: t("माइक नहीं खुला। ब्राउज़र में माइक की अनुमति दीजिए।", "The microphone did not open. Allow it in your browser and try again."),
    key_not_set: t("इस सर्वर पर आवाज़-सेवा चालू नहीं है। लिखकर रिकॉर्ड भर सकती हैं।", "Speech is not switched on for this server. You can still type the visit."),
    quota: t("आज की आवाज़-सीमा पूरी हो गई। लिखकर भरिए; रिकॉर्डिंग कल अपने-आप बनेगी।", "Your team has used today's speech limit. Type it now, or the recording is retried later."),
    no_sample: t("नमूना आवाज़ अभी नहीं मिली।", "The sample recording could not be fetched just now."),
    offline: t("इंटरनेट नहीं है।", "No internet connection."),
  };

  return (
    <>
      <TopBar title={sample ? t("नमूना नोट", "Sample note") : t("विज़िट", "Visit")} />
      <main className="mx-auto grid max-w-md gap-4 p-4">
        {phase === "opening" && <p className="card text-center text-xl font-bold">{sample ? t("नमूना आवाज़ आ रही है…", "Fetching the sample recording…") : t("माइक खुल रहा है…", "Opening the microphone…")}</p>}
        {phase === "recording" && (
          <section className="card grid gap-3 text-center">
            <p className="text-2xl font-bold">{t("बोलिए, मैं सुन रही हूँ", "Go ahead, I am listening")}</p>
            <Waveform analyser={analyser} />
            <p className="text-2xl tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>
            <button className="btn-danger min-h-[64px] text-lg" onClick={() => void stop()}>{t("बोल दिया", "I have finished")}</button>
            <p className="text-ink-soft">{t("चुप होने पर अपने-आप रुक जाएगा।", "It stops by itself when you go quiet.")}</p>
          </section>
        )}
        {(phase === "sample" || phase === "writing" || phase === "filling") && (
          <section className="card" aria-live="polite">
            <p className="text-xl font-bold">{phase === "filling" ? t("रजिस्टर भर रही हूँ…", "Filling the register…") : t("आपकी बात लिख रही हूँ…", "Writing down what was said…")}</p>
            {transcript && <p className="mt-3 rounded-xl bg-page p-3 leading-relaxed">{transcript}</p>}
          </section>
        )}
        {phase === "typing" && (
          <form
            className="card grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (text.trim().split(/\s+/).length >= 3) void typed(text);
            }}
          >
            <label htmlFor="note" className="text-xl font-bold">{t("विज़िट के बारे में लिखिए", "Write about the visit")}</label>
            <p className="text-ink-soft">{t("हिन्दी, Hinglish या English में।", "In Hindi, Hinglish or English.")}</p>
            <textarea id="note" className="input py-3" rows={6} maxLength={3500} value={text} onChange={(e) => setText(e.target.value)} placeholder="Ward 3 wali Sunita ke ghar gayi. Bachcha 7 din ka hai, wajan 2.3 kilo, saans tez hai." />
            <button className="btn-primary" type="submit">{t("रिकॉर्ड बनाइए", "Make the record")}</button>
            <button className="btn-quiet" type="button" onClick={() => void typed("")}>{t("सीधे रजिस्टर हाथ से भरें", "Fill the register by hand instead")}</button>
          </form>
        )}
        {phase === "noise" && (
          <section className="card grid gap-3 text-center">
            <p className="text-xl font-bold">{t(PHRASES.noise, "I could not hear that clearly. Hold the phone closer and try again.")}</p>
            <button className="btn-primary" onClick={() => { setTries((n) => n + 1); void begin(); }}>{t("दोबारा बोलिए", "Try again")}</button>
            <button className={tries >= MAX_REPROMPTS ? "btn-primary" : "btn-outline"} onClick={() => setPhase("typing")}>{t("लिखकर भरें", "Type it instead")}</button>
          </section>
        )}
        {phase === "queued" && (
          <section className="card grid gap-3 text-center">
            <p className="text-xl font-bold">{t("आवाज़ फ़ोन में सुरक्षित है", "Your recording is safe on this phone")}</p>
            <p>{t("इंटरनेट आते ही रिकॉर्ड अपने-आप बनेगा।", "The record is made by itself when the internet is back.")}</p>
            <Link href="/app" className="btn-primary">{t("होम", "Home")}</Link>
          </section>
        )}
        {phase === "error" && (
          <section className="grid gap-3">
            <Banner tone="danger">{errors[error] ?? t("आवाज़-सेवा ने जवाब नहीं दिया। आपकी रिकॉर्डिंग सुरक्षित है और दोबारा भेजी जाएगी।", "The speech service did not answer. Your recording is saved and will be sent again.")}</Banner>
            {error !== "key_not_set" && <button className="btn-primary" onClick={() => void begin()}>{t("फिर कोशिश करें", "Try again")}</button>}
            <button className="btn-outline" onClick={() => setPhase("typing")}>{t("लिखकर भरें", "Type it instead")}</button>
          </section>
        )}
      </main>

      <Sheet open={phase === "which"} onClose={() => setPhase("pick")} title={t(PHRASES.d_who, "Whose house was it?")}>
        <div className="grid gap-2">
          {(visit?.state.resolve.ambiguity ?? []).map((a) => {
            const b = bens.find((x) => x.id === a.beneficiaryId);
            return (
              <button key={a.beneficiaryId} className="btn-outline text-lg" onClick={() => void choose(a.beneficiaryId)}>
                {t(a.labelHi, b ? `${b.displayName}, ward ${b.ward}` : a.labelHi)}
              </button>
            );
          })}
          <button className="btn-quiet" onClick={() => setPhase("pick")}>{t("कोई और", "Someone else")}</button>
        </div>
      </Sheet>
      <HouseholdPicker open={phase === "pick"} onClose={() => visit && router.replace(`/review/${visit.id}`)} beneficiaries={bens} onPick={(b) => void choose(b.id)} />
    </>
  );
}

export default function ListenPage() {
  return (
    <Suspense>
      <Listen />
    </Suspense>
  );
}
