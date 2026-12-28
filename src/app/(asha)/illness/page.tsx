"use client";
import { useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import { syncNow } from "@/lib/client/sync";
import { usePoll } from "@/lib/client/usePoll";
import { SYMPTOM_IDS, SYMPTOMS, type Signal, type Symptom } from "@/lib/core/signals";
import { uid } from "@/lib/core/uid";
import { useT } from "@/lib/i18n/ui";
import { TopBar } from "@/components/TopBar";
import { Banner } from "@/components/Banner";
import { Signals } from "@/components/Signals";

export default function IllnessPage() {
  const t = useT();
  const areas = useLiveQuery(() => db().areas.orderBy("ward").toArray(), []);
  const waiting = useLiveQuery(() => db().illness.count(), [], 0);
  const { data, reload } = usePoll<{ signals: Signal[] }>("/api/illness", 30_000);
  const [symptom, setSymptom] = useState<Symptom | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ danger: boolean } | null>(null);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const people = Number(f.get("people"));
    const houses = Number(f.get("houses"));
    setSaved(null);
    if (!symptom) return setError(t("पहले बीमारी चुनिए।", "Choose the sickness first."));
    if (houses > people) return setError(t("घर बीमार लोगों से ज़्यादा नहीं हो सकते।", "There cannot be more houses than sick people."));
    setError("");
    const danger = f.get("danger") === "on";
    await db().illness.put({ id: uid("ill"), areaId: String(f.get("areaId")), symptom, people, houses, sameWater: f.get("sameWater") === "on", danger, at: Date.now() });
    form.reset();
    setSymptom(null);
    setSaved({ danger });
    await syncNow();
    await reload();
  };

  return (
    <>
      <TopBar title={t("मोहल्ले में बीमारी", "Ward sickness")} />
      <main className="mx-auto grid max-w-md gap-6 p-4 pb-16">
        {saved && (
          <Banner tone={saved.danger ? "danger" : "ok"}>
            <span role="status">{waiting ? t("फ़ोन में सेव हो गया। इंटरनेट आते ही जाएगा।", "Saved on this phone. It will be sent when the internet is back.") : t("भेज दिया।", "Sent.")}</span>
            {saved.danger && <Link href="/emergency" className="btn-danger mt-2 w-full">{t("ख़तरे का लक्षण: एम्बुलेंस चाहिए?", "Danger sign: need an ambulance?")}</Link>}
          </Banner>
        )}
        {areas && !areas.length ? (
          <Banner tone="warn">{t("आपको अभी कोई इलाक़ा नहीं मिला है। अपनी सुपरवाइज़र से कहिए।", "No area is assigned to you yet. Ask your supervisor to assign one.")}</Banner>
        ) : (
          <form className="grid gap-4" onSubmit={(e) => void submit(e)}>
            <p className="text-ink-soft">{t("कई घरों में एक जैसी बीमारी दिखे तो गिनती भेजिए। किसी का नाम नहीं जाता।", "Several houses with the same sickness? Send the count. No names are sent.")}</p>
            <fieldset className="grid grid-cols-2 gap-2">
              <legend className="label">{t("क्या बीमारी है?", "What is the sickness?")}</legend>
              {SYMPTOM_IDS.map((s) => (
                <button key={s} type="button" aria-pressed={symptom === s} className={symptom === s ? "btn-primary" : "btn-outline"} onClick={() => setSymptom(s)}>
                  {t(SYMPTOMS[s].hi, SYMPTOMS[s].en)}
                </button>
              ))}
            </fieldset>
            <label>
              <span className="label">{t("इलाक़ा", "Area")}</span>
              <select name="areaId" className="input" required>{areas?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            </label>
            <div>
              <div className="grid grid-cols-2 gap-2">
                <label><span className="label">{t("कितने नए बीमार?", "New people sick")}</span><input name="people" type="number" inputMode="numeric" min="1" max="500" required className="input" /></label>
                <label><span className="label">{t("कितने घरों में?", "In how many houses")}</span><input name="houses" type="number" inputMode="numeric" min="1" max="500" required className="input" /></label>
              </div>
              <p className="mt-1 text-sm text-ink-soft">{t("जिन्हें पहले बता चुकी हैं, उन्हें फिर न गिनें।", "Leave out anyone you have already reported.")}</p>
            </div>
            <label className="flex min-h-tap items-center gap-3"><input name="sameWater" type="checkbox" className="h-6 w-6 accent-[#0b6b57]" />{t("सब एक ही जगह का पानी पीते हैं", "They share a water source")}</label>
            <label className="flex min-h-tap items-center gap-3"><input name="danger" type="checkbox" className="h-6 w-6 shrink-0 accent-[#c1121f]" />{t("किसी में ख़तरे का लक्षण: मल में ख़ून, झटके, बेहोशी, बच्चा कुछ न पी रहा, या मौत", "A danger sign: blood in stool, fits, confusion, a child who cannot drink, or a death")}</label>
            {error && <Banner tone="danger">{error}</Banner>}
            <button className="btn-primary">{t("भेजिए", "Send the count")}</button>
          </form>
        )}
        {!!data?.signals.length && (
          <section>
            <h2 className="mb-2 text-xl font-bold">{t("आपके वार्ड, पिछले 7 दिन", "Your wards, last 7 days")}</h2>
            <Signals signals={data.signals} />
          </section>
        )}
      </main>
    </>
  );
}
