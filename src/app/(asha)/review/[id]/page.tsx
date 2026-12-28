"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import { answerFollowup, chipsDone, confirmVisit, manualEdit, rerunVisit, unseenRed } from "@/lib/client/runVisit";
import { transcribeWav } from "@/lib/client/api";
import { startCapture, type CaptureHandle } from "@/lib/audio/capture";
import { playText, playPhrase, stopAudio } from "@/lib/audio/play";
import { parseYesNo } from "@/lib/core/followups";
import { familyMessage } from "@/lib/core/readback";
import { fieldDef, schemaFor } from "@/lib/core/schemas";
import { hitFields } from "@/lib/core/rules";
import { LANGS, type Lang } from "@/lib/i18n/langs";
import { useT } from "@/lib/i18n/ui";
import { Banner } from "@/components/Banner";
import { TopBar } from "@/components/TopBar";
import { RecordCard } from "@/components/RecordCard";
import { EvidenceSheet } from "@/components/EvidenceSheet";
import { HouseholdPicker } from "@/components/HouseholdPicker";
import { OutcomeButtons } from "@/components/OutcomeButtons";
import { FollowupBubble } from "@/components/FollowupBubble";
import { fmtDate, fmtWhen, replyText } from "@/components/format";

/** After saving: say the advice to the family, in their language. */
function TellFamily({ message, initial }: { message: string; initial: Lang }) {
  const t = useT();
  const [lang, setLang] = useState<Lang>(initial);
  const [text, setText] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  return (
    <section className="card grid gap-3">
      <h2 className="text-xl font-bold">{t("परिवार को सुनाइए", "Tell the family")}</h2>
      <p>{text && lang !== "hi-IN" ? <span lang={lang}>{text}</span> : message}</p>
      <div className="flex gap-2">
        <select className="input flex-1" aria-label={t("परिवार की भाषा", "The family's language")} value={lang} onChange={(e) => { setLang(e.target.value as Lang); setText(undefined); }}>
          {LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}
        </select>
        <button
          className="btn-primary flex-1"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await playText(message, lang, setText);
            setBusy(false);
          }}
        >
          {busy ? t("बोल रही हूँ…", "Speaking…") : t("बोलकर सुनाइए", "Say it aloud")}
        </button>
      </div>
    </section>
  );
}

export default function ReviewPage() {
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const router = useRouter();
  const t = useT();
  const visit = useLiveQuery(async () => (await db().visits.get(id)) ?? null, [id]);
  const bens = useLiveQuery(() => db().beneficiaries.toArray(), [], []);
  const [openField, setOpenField] = useState<string | null>(null);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const mic = useRef<CaptureHandle | null>(null);
  const readKey = useRef("");

  const s = visit?.state;
  const confirmed = visit?.status === "confirmed";
  const voice = visit?.sttProvider === "sarvam";
  const asking = !!s && !confirmed && (s.followupQueue.length > 0 || s.chipsNeeded);
  const pendingAlert = !!visit && !confirmed && unseenRed(visit).length > 0;

  const closeMic = () => {
    mic.current?.cancel();
    mic.current = null;
    setListening(false);
  };
  const confirmNow = async () => {
    closeMic();
    stopAudio();
    setBusy(true);
    await confirmVisit(id);
    setBusy(false);
  };

  useEffect(
    () => () => {
      mic.current?.cancel();
      mic.current = null;
      stopAudio();
    },
    [],
  );
  // A new red alert always goes first.
  useEffect(() => {
    if (!pendingAlert) return;
    stopAudio();
    router.push(`/alert/${id}`);
  }, [pendingAlert, id, router]);

  // When the questions are done, read the record back once and listen for a spoken "yes".
  const readback = s && s.beneficiary && !asking && !pendingAlert && !confirmed ? s.readbackText : "";
  useEffect(() => {
    if (!visit || !readback || !voice || readKey.current === readback) return;
    readKey.current = readback;
    let live = true;
    const lang = visit.lang;
    void (async () => {
      await playText(readback, lang);
      if (live) await playPhrase("confirm_prompt", lang);
      if (!live) return;
      try {
        const done = new Promise<void>((resolve) => {
          void startCapture({ maxSec: 6, onAutoStop: resolve }).then((h) => {
            if (!live) return h.cancel();
            mic.current = h;
            setListening(true);
          }, () => resolve());
        });
        await done;
        const h = mic.current;
        mic.current = null;
        setListening(false);
        if (!live || !h) return;
        const said = (await transcribeWav((await h.stop()).wav, lang)).transcript;
        if (!live) return;
        const yes = parseYesNo(said);
        if (yes === true || (yes === null && /\b(sahi|theek|thik|correct|right)\b|सही|ठीक/i.test(said))) await confirmVisit(id);
      } catch {
        setListening(false);
      }
    })();
    return () => {
      live = false;
      closeMic();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readback, voice, id]);

  if (visit === undefined) return <TopBar title={t("रिकॉर्ड", "Record")} />;
  if (!visit || !s)
    return (
      <>
        <TopBar title={t("रिकॉर्ड", "Record")} />
        <p className="mx-auto max-w-md p-6">{t("यह रिकॉर्ड इस फ़ोन में नहीं है।", "This record is not on this phone.")}</p>
      </>
    );

  const b = s.beneficiary;
  const red = s.hits.filter((h) => h.severity === "red");
  const amber = s.hits.filter((h) => h.severity === "amber");
  const label = (f: string) => {
    const d = fieldDef(visit.type, f);
    return d ? t(d.labelHi, d.labelEn) : f;
  };
  const unsure = s.disagreements.filter((d) => {
    const q = fieldDef(visit.type, d.fieldId)?.askId;
    return s.fields[d.fieldId]?.source !== "manual" && (!q || !s.asked.includes(q));
  });
  const next = (visit.type === "HBNC" ? s.fields.next_due_date : s.fields.nextDueDate)?.value;
  const nextDate = typeof next === "string" ? next : null;
  const schema = schemaFor(visit.type);

  return (
    <>
      <TopBar title={confirmed ? t("रिकॉर्ड", "Record") : t("रिकॉर्ड जाँचिए", "Check the record")} />
      <main className="mx-auto grid max-w-md gap-4 p-4 pb-48">
        <section>
          <h2 className="text-2xl font-bold">{b ? t(b.labelHi, `${b.displayName}, ward ${b.ward}`) : t("परिवार नहीं चुना", "Family not chosen")}</h2>
          <p className="text-ink-soft">{fmtWhen(visit.createdAt, t)}{confirmed && ` · ${visit.dirty ? t("फ़ोन में सेव, भेजना बाक़ी", "Saved here, waiting to be sent") : t("सेव हो गया", "Saved")}`}</p>
          {!confirmed && (
            <div className="mt-2 flex gap-2">
              <button className="btn-outline flex-1" onClick={() => setPicker(true)}>{t("परिवार बदलें", "Change family")}</button>
              <button className="btn-outline flex-1" onClick={() => void rerunVisit(id, { visitType: visit.type === "HBNC" ? "ANC" : "HBNC" })}>
                {visit.type === "HBNC" ? t("यह गर्भवती विज़िट है", "It was a pregnancy visit") : t("यह नवजात विज़िट है", "It was a newborn visit")}
              </button>
            </div>
          )}
        </section>

        {visit.response && (
          <Banner tone="ok"><b className="text-lg">{replyText(visit.response.action, t)}</b><br />{visit.response.by}, {fmtWhen(visit.response.at, t)}</Banner>
        )}
        {red.length > 0 && (
          <Link href={`/alert/${id}`} className="btn-danger w-full">
            {t(`ख़तरे के ${red.length} लक्षण: एएनएम को आज ही बताएँ`, `${red.length === 1 ? "Danger sign" : `${red.length} danger signs`}: tell the nurse today`)}
          </Link>
        )}
        {confirmed && red.length > 0 && (
          <section className="card grid gap-3">
            <h2 className="text-xl font-bold">{t("अब हालत कैसी है?", "How are they now?")}</h2>
            <OutcomeButtons visit={visit} />
          </section>
        )}
        {amber.map((h) => <Banner key={h.ruleId} tone="warn">{t(h.messageHi, h.messageEn)}</Banner>)}

        {!confirmed && (
          <FollowupBubble
            visit={visit}
            voice={voice}
            paused={pendingAlert}
            onAnswer={async (q, a) => void (await answerFollowup(id, q, a))}
            onChip={async (f) => void (await manualEdit(id, f, true, "chip"))}
            onChipsDone={async () => void (await chipsDone(id))}
          />
        )}
        {!asking && unsure.length > 0 && !confirmed && (
          <Banner tone="warn">{t("एक बार फिर देखिए", "Please look at these again")}: <b>{unsure.map((d) => label(d.fieldId)).join(", ")}</b></Banner>
        )}
        {!asking && s.cannotCheck.length > 0 && (
          <Banner tone="warn">{t("यह जाँच नहीं हो पाई", "These could not be checked")}: <b>{s.cannotCheck.map(label).join(", ")}</b></Banner>
        )}
        {visit.extractor === "heuristic" && voice && (
          <Banner>{t("AI सेवा नहीं मिली, इसलिए सादे नियमों से भरा है। ध्यान से जाँचिए।", "The AI service was not reachable, so simple rules filled this. Please check it carefully.")}</Banner>
        )}

        <RecordCard type={visit.type} fields={s.fields} dangerIds={hitFields(red, s.fields)} onFieldTap={setOpenField} />
        <p>{t("अगली विज़िट", "Next visit")}: <b>{fmtDate(nextDate, t)}</b></p>

        {confirmed && <TellFamily message={familyMessage(s.hits, nextDate)} initial={visit.lang} />}
        {confirmed && (
          <div className="grid grid-cols-2 gap-2">
            <Link href="/app" className="btn-primary">{t("होम", "Home")}</Link>
            <Link href={`/print/${id}`} className="btn-outline">{t("छापें", "Print")}</Link>
          </div>
        )}
      </main>

      {!asking && !confirmed && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-rule bg-white p-3 no-print">
          <div className="mx-auto grid max-w-md gap-2">
            {b ? <p className="text-lg font-semibold leading-snug" lang="hi">{s.readbackText}</p> : <p className="font-semibold text-danger">{t("पहले परिवार चुनिए", "Choose the family first")}</p>}
            {listening && <p className="font-semibold text-brand" aria-live="polite">{t("“हाँ” बोलिए, या नीचे दबाइए", "Say “haan” (yes), or tap below")}</p>}
            <div className="grid grid-cols-[2fr_1fr] gap-2">
              <button className="btn-primary min-h-[64px] text-xl" disabled={busy || !b} onClick={() => void confirmNow()}>{t("हाँ, सही है", "Yes, save it")}</button>
              <button className="btn-outline" onClick={() => { closeMic(); stopAudio(); setOpenField(schema.fields.find((f) => s.fields[f.id]?.status !== "ok")?.id ?? schema.fields[0].id); }}>{t("बदलें", "Change")}</button>
            </div>
          </div>
        </div>
      )}

      <EvidenceSheet
        onClose={() => setOpenField(null)}
        def={openField ? fieldDef(visit.type, openField) : undefined}
        field={openField ? s.fields[openField] : undefined}
        transcriptRaw={visit.transcriptRaw}
        transcriptNorm={visit.transcriptNorm}
        onSave={confirmed ? undefined : (v) => openField && void manualEdit(id, openField, v)}
      />
      <HouseholdPicker open={picker} onClose={() => setPicker(false)} beneficiaries={bens} onPick={(n) => { setPicker(false); void rerunVisit(id, { beneficiaryId: n.id }); }} />
    </>
  );
}
