"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import { getSetting, setSetting } from "@/lib/client/settings";
import { isWaiting } from "@/lib/client/queue";
import { deleteDraft, todayStr } from "@/lib/client/runVisit";
import { unsyncedCount } from "@/lib/client/sync";
import { useSession, useUser } from "@/lib/client/session";
import { unlockAudio } from "@/lib/audio/play";
import { LANGS, type Lang } from "@/lib/i18n/langs";
import { outcomeDue } from "@/lib/core/outcome";
import { SAMPLES } from "@/lib/core/samples";
import { useT } from "@/lib/i18n/ui";
import { TopBar } from "@/components/TopBar";
import { Banner } from "@/components/Banner";
import { OutcomeButtons } from "@/components/OutcomeButtons";
import { MicButton } from "@/components/MicButton";
import { Sheet } from "@/components/Sheet";
import { fmtDate, replyText } from "@/components/format";

export default function Home() {
  const router = useRouter();
  const t = useT();
  const user = useUser();
  const { session } = useSession();
  const today = todayStr();
  const [online, setOnline] = useState(true);
  const [ask, setAsk] = useState<string | null>(null); // where to go once she has agreed

  const data = useLiveQuery(async () => {
    const d = db();
    const [consent, lang, lastSync, due, bens, visits, audio, unsynced] = await Promise.all([
      getSetting("consent", false),
      getSetting<Lang>("lang", "hi-IN"),
      getSetting<number>("lastSync", 0),
      d.dueList.toArray(),
      d.beneficiaries.toArray(),
      d.visits.orderBy("createdAt").reverse().toArray(),
      d.pendingAudio.toArray(),
      unsyncedCount(),
    ]);
    return { consent, lang, lastSync, due, bens, visits, waiting: audio.filter(isWaiting).length, unsynced };
  }, []);

  useEffect(() => {
    const f = () => setOnline(navigator.onLine);
    f();
    window.addEventListener("online", f);
    window.addEventListener("offline", f);
    return () => {
      window.removeEventListener("online", f);
      window.removeEventListener("offline", f);
    };
  }, []);

  if (!data) return <TopBar title="Bolti Diary" back={null} />;
  const { consent, lang, lastSync, due, bens, visits, waiting, unsynced } = data;
  const byId = new Map(bens.map((b) => [b.id, b]));
  const nameOf = (id: string | null) => {
    const b = id ? byId.get(id) : undefined;
    return b ? t(b.labelHi, `${b.displayName}, ward ${b.ward}`) : t("परिवार नहीं चुना", "Family not chosen");
  };
  const open = due.filter((x) => !x.doneVisitId).sort((a, b) => a.date.localeCompare(b.date));
  const now = open.filter((x) => x.date <= today);
  const later = open.filter((x) => x.date > today).slice(0, 5);
  const doneToday = due.filter((x) => x.completedDate === today && x.doneVisitId);
  const drafts = visits.filter((v) => v.status !== "confirmed");
  const askHow = visits.filter((v) => outcomeDue(v, Date.now()));
  const replies = visits.filter((v) => v.response).slice(0, 3);

  const start = async (href: string) => {
    await unlockAudio();
    if (consent) router.push(href);
    else setAsk(href);
  };

  return (
    <>
      <TopBar title="Bolti Diary" back={null} />
      <main className="mx-auto grid max-w-md gap-6 p-4 pb-16">
        <div>
          <h2 className="text-3xl font-bold">{t(`नमस्ते, ${user.name}`, `Hello, ${user.name}`)}</h2>
          <p className="text-ink-soft">
            {user.village} · {t(`आज ${now.length} बाक़ी, ${doneToday.length} हो गईं`, `Today: ${now.length} to do, ${doneToday.length} done`)}
          </p>
        </div>

        {!online && <Banner tone="warn">{t("इंटरनेट नहीं है। बोलते रहिए, सब फ़ोन में सुरक्षित रहेगा।", "No internet. Keep recording: everything is kept on this phone.")}</Banner>}
        {(waiting > 0 || unsynced > 0) && (
          <Banner>{t(`${waiting + unsynced} रिकॉर्ड भेजे जाने बाक़ी`, `Records waiting to be sent: ${waiting + unsynced}`)}</Banner>
        )}
        {replies.map((v) => (
          <Link key={v.id} href={`/review/${v.id}`} className="card block border-brand bg-brand-light">
            <span className="block text-lg font-bold">{replyText(v.response!.action, t)}</span>
            <span>{nameOf(v.beneficiaryId)} · {v.response!.by}</span>
          </Link>
        ))}

        {askHow.map((v) => (
          <section key={v.id} className="card grid gap-3 border-danger">
            <h3 className="text-lg font-bold">{t(`${nameOf(v.beneficiaryId)}: अब हालत कैसी है?`, `${nameOf(v.beneficiaryId)}: how are they now?`)}</h3>
            {/* The card goes once answered; "worse" opens the record, which offers the ambulance. */}
            <OutcomeButtons visit={v} onPick={(o) => o === "worse" && router.push(`/review/${v.id}`)} />
          </section>
        ))}

        <section className="card grid justify-items-center gap-4 py-6">
          <MicButton label={t("विज़िट के बारे में बोलिए", "Tell me about the visit")} onClick={() => void start("/listen")} />
          <p className="text-center text-ink-soft">
            {t("किसका घर, कौन सा वार्ड, वज़न, दूध, साँस, बुखार। जैसे मन हो वैसे बोलिए।", "Whose house, which ward, weight, feeding, breathing, fever. Say it any way you like.")}
          </p>
          <label className="flex items-center gap-2">
            <span>{t("मैं बोलूँगी", "I will speak")}</span>
            <select className="min-h-[44px] rounded-lg border border-ink-soft/50 bg-white px-2 font-semibold" value={lang} onChange={(e) => void setSetting("lang", e.target.value)}>
              {LANGS.map((l) => (
                <option key={l.code} value={l.code}>{l.name}</option>
              ))}
            </select>
          </label>
          <button className="btn-quiet" onClick={() => router.push("/listen?type=1")}>{t("बोल नहीं सकती? लिखकर भरें", "Can't speak now? Type it")}</button>
        </section>

        <div className="grid grid-cols-2 gap-2">
          <Link href="/emergency" className="btn-danger">{t("आपात मदद", "Emergency help")}</Link>
          <Link href="/illness" className="btn-outline">{t("मोहल्ले में बीमारी", "Ward sickness")}</Link>
        </div>

        {user.isDemo && session?.ai && (
          <section>
            <h3 className="text-xl font-bold">{t("माइक नहीं है? एक नमूना सुनाइए", "No microphone? Use a sample note")}</h3>
            <p className="mb-2 text-ink-soft">
              {t("काल्पनिक नोट, मशीन की आवाज़ में। बाक़ी सब असली: आवाज़ से रिकॉर्ड अभी बनेगा।", "Invented notes in a synthetic voice. Everything after that is live: the audio is transcribed and read on the spot.")}
            </p>
            <div className="grid gap-2">
              {SAMPLES.map((s) => (
                <button key={s.id} className="btn-outline justify-start text-left" onClick={() => void start(`/listen?sample=${s.id}`)}>
                  {t(s.hi, s.en)}
                </button>
              ))}
            </div>
          </section>
        )}

        {drafts.length > 0 && (
          <section>
            <h3 className="mb-2 text-xl font-bold">{t("अधूरे रिकॉर्ड", "Not finished yet")}</h3>
            <ul className="register divide-y divide-rule before:hidden">
              {drafts.map((v) => (
                <li key={v.id} className="flex items-center">
                  <Link href={`/review/${v.id}`} className="min-h-tap flex-1 px-3 py-3 font-semibold hover:bg-brand-light">{nameOf(v.beneficiaryId)}</Link>
                  <button className="btn-quiet text-danger" onClick={() => confirm(t("यह अधूरा रिकॉर्ड मिटा दें?", "Delete this unfinished record?")) && void deleteDraft(v.id)}>
                    {t("मिटाएँ", "Delete")}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xl font-bold">{t("किसके घर जाना है", "Who to visit")}</h3>
            <Link href="/families/new" className="btn-quiet">{t("+ परिवार जोड़ें", "+ Add a family")}</Link>
          </div>
          {open.length + doneToday.length === 0 ? (
            <p className="card">
              {!lastSync
                ? t("सूची आ रही है…", "Loading your list…")
                : bens.length
                  ? t("अभी कोई विज़िट बाक़ी नहीं।", "Nothing is due.")
                  : t("अभी कोई परिवार नहीं। पहला परिवार जोड़िए।", "No families yet. Add the first one.")}
            </p>
          ) : (
            <ul className="register divide-y divide-rule before:hidden">
              {[...now, ...doneToday, ...later].map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 px-3 py-3">
                  <span>
                    <span className="block font-semibold leading-tight">{nameOf(d.beneficiaryId)}</span>
                    <span className="text-sm text-ink-soft">{d.type === "HBNC" ? t("नवजात विज़िट", "Newborn visit") : t("गर्भवती विज़िट", "Pregnancy visit")}</span>
                  </span>
                  {d.doneVisitId ? (
                    <Link href={`/review/${d.doneVisitId}`} className="btn-quiet">{t("हो गई ✓", "Done ✓")}</Link>
                  ) : (
                    <span className={`shrink-0 text-sm font-semibold ${d.date < today ? "text-danger" : ""}`}>
                      {d.date === today ? t("आज", "Today") : d.date < today ? t(`${fmtDate(d.date, t)} से बाक़ी`, `Due since ${fmtDate(d.date, t)}`) : fmtDate(d.date, t)}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>

      <Sheet open={!!ask} onClose={() => setAsk(null)} title={t("आपकी आवाज़ का क्या होगा", "What happens to your voice")}>
        <ul className="grid list-disc gap-2 pl-5">
          <li>{t("रिकॉर्डिंग लिखने के लिए Sarvam AI (भारत) को भेजी जाती है।", "The recording is sent to Sarvam AI, in India, to be written down.")}</li>
          <li>{t("आप 'हाँ' कहते ही रिकॉर्डिंग फ़ोन से मिट जाती है। हमारे सर्वर पर आवाज़ कभी नहीं रखी जाती।", "It is deleted from this phone when you confirm the record. Our server never stores audio.")}</li>
          <li>{t("लिखा हुआ रिकॉर्ड आपकी टीम की एएनएम और सुपरवाइज़र देख सकती हैं।", "The written record can be seen by your team's nurse and supervisor.")}</li>
          <li>{t("परिवार से पूछकर ही रिकॉर्ड कीजिए।", "Ask the family before you record.")}</li>
        </ul>
        <button
          className="btn-primary mt-5 w-full"
          onClick={async () => {
            await setSetting("consent", true);
            router.push(ask!);
          }}
        >
          {t("ठीक है, शुरू करें", "I agree, start")}
        </button>
      </Sheet>
    </>
  );
}
