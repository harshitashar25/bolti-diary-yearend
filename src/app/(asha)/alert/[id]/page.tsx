"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import { markAlerted } from "@/lib/client/runVisit";
import { useSession, useUser } from "@/lib/client/session";
import { playPhrase, stopAudio } from "@/lib/audio/play";
import { AMBULANCE, telLink, waAlertLink } from "@/lib/core/share";
import { DISCLAIMER } from "@/lib/i18n/hi";
import { useT } from "@/lib/i18n/ui";
import { fmtWhen, replyText } from "@/components/format";

export default function AlertPage() {
  const id = decodeURIComponent(useParams<{ id: string }>().id);
  const router = useRouter();
  const t = useT();
  const anm = useSession().session?.anm ?? null;
  const user = useUser();
  const visit = useLiveQuery(() => db().visits.get(id), [id]);
  const played = useRef(false);
  const red = visit?.hits.filter((h) => h.severity === "red") ?? [];

  useEffect(() => {
    if (!visit) return;
    if (!red.length) return router.replace(`/review/${id}`);
    if (played.current) return;
    played.current = true;
    void markAlerted(id, red.map((h) => h.ruleId));
    stopAudio(); // nothing else may talk over the alert
    if (red[0].audioId) void playPhrase(red[0].audioId, visit.lang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visit]);

  if (!visit || !red.length) return null;
  const b = visit.state.beneficiary;
  const name = b ? (b.motherNameHi ?? b.displayNameHi) : "लाभार्थी";
  const age = visit.fields.age_days?.value;
  const sent = visit.dirty === 0;

  return (
    <main className="min-h-dvh bg-danger px-4 pb-10 pt-6 text-white">
      <div className="mx-auto grid max-w-md gap-4">
        <div role="alert">
          <h1 className="text-4xl font-bold">{t("ख़तरे का लक्षण", "Danger sign")}</h1>
          <p className="mt-1 text-xl">{b ? t(b.labelHi, `${b.displayName}, ward ${b.ward}`) : t("परिवार नहीं चुना", "Family not chosen")}</p>
          <ul className="mt-4 divide-y divide-white/30 border-y border-white/30">
            {red.map((h) => <li key={h.ruleId} className="py-3 text-xl font-bold">{t(h.messageHi, h.messageEn)}</li>)}
          </ul>
        </div>
        <div className="rounded-2xl bg-white p-4 text-ink" aria-live="polite">
          {visit.response ? (
            <>
              <p className="text-xl font-bold text-brand">{replyText(visit.response.action, t)}</p>
              <p>{visit.response.by}, {fmtWhen(visit.response.at, t)}</p>
            </>
          ) : (
            <>
              <p className="text-xl font-bold">
                {sent
                  ? t(`${anm?.name ?? "एएनएम"} को सूचना पहुँच गई`, `${anm?.name ?? "Your nurse"} can now see this`)
                  : t("अभी भेजा नहीं गया। फ़ोन कीजिए।", "Not sent yet. Please call.")}
              </p>
              <p>{sent ? t("जवाब यहीं दिखेगा।", "The reply will appear here.") : t("इंटरनेट आते ही अपने-आप जाएगा।", "It will go by itself when the internet is back.")}</p>
            </>
          )}
        </div>
        {anm?.phone && <a href={telLink(anm.phone)} className="btn min-h-[64px] bg-white text-lg text-danger">{t(`${anm.name} को कॉल करें`, `Call ${anm.name}`)}</a>}
        <div>
          <a href={telLink(AMBULANCE)} className="btn min-h-[64px] w-full bg-white text-lg text-danger">{t(`एम्बुलेंस: ${AMBULANCE} पर कॉल`, `Call an ambulance: ${AMBULANCE}`)}</a>
          <p className="mt-1">
            {t(
              `बताइए: गाँव ${user.village}${b ? `, वार्ड ${b.ward}` : ""}, पास की पहचान, क्या हुआ है और आपका नंबर।`,
              `Tell them: ${user.village}${b ? `, ward ${b.ward}` : ""}, a landmark, what is wrong and your number.`,
            )}{" "}
            <Link href="/emergency" className="font-semibold underline">{t("मदद आने तक क्या करें", "What to do until they come")}</Link>
          </p>
        </div>
        <a
          href={waAlertLink(anm?.phone ?? "", { name, ward: b?.ward ?? null, ageDays: visit.type === "HBNC" && typeof age === "number" ? age : null, reasons: red.map((h) => h.messageHi) })}
          target="_blank"
          rel="noopener noreferrer"
          className="btn border-2 border-white text-white"
        >
          {t("WhatsApp से भेजें", "Send on WhatsApp")}
        </a>
        <button className="btn border-2 border-white text-white" onClick={() => red[0].audioId && void playPhrase(red[0].audioId, visit.lang)}>{t("फिर सुनिए", "Hear it again")}</button>
        <Link href={`/review/${id}`} className="btn min-h-[64px] bg-ink text-lg text-white">{t("रिकॉर्ड पूरा करें", "Continue with the record")}</Link>
        <p className="text-sm">{DISCLAIMER}</p>
      </div>
    </main>
  );
}
