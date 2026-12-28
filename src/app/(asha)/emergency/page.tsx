"use client";
import { useUser } from "@/lib/client/session";
import { AMBULANCE, telLink } from "@/lib/core/share";
import { useT } from "@/lib/i18n/ui";
import { TopBar } from "@/components/TopBar";

/** Kept in the app, so it opens with no signal. General first steps only: no medicine, no dose. */
const STEPS: { hi: [string, string]; en: [string, string] }[] = [
  {
    hi: ["नवजात बीमार है", "माँ की छाती से त्वचा लगाकर रखें, सिर और पीठ ढकें। दूध पी सके तो पिलाते रहें।"],
    en: ["A sick newborn", "Hold the baby skin to skin on the mother's chest, head and back covered. Keep breastfeeding if the baby can suck."],
  },
  {
    hi: ["झटके आ रहे हैं", "करवट से लिटाएँ और आसपास की सख़्त चीज़ें हटाएँ। मुँह में कुछ न डालें, पकड़कर न दबाएँ।"],
    en: ["Fits", "Lay them on their side and move hard things away. Put nothing in the mouth and do not hold them down."],
  },
  {
    hi: ["गर्भवती को ख़ून आ रहा है", "बाईं करवट लिटाएँ और गर्म रखें। अकेला न छोड़ें। तुरंत अस्पताल ले जाएँ।"],
    en: ["Bleeding in pregnancy", "Lay her on her left side and keep her warm. Do not leave her alone. She must reach a hospital at once."],
  },
  {
    hi: ["चोट से ख़ून", "साफ़ कपड़े से ज़ोर से दबाकर रखें, मदद आने तक।"],
    en: ["Bleeding from a wound", "Press firmly with a clean cloth until help comes."],
  },
  {
    hi: ["जलना", "20 मिनट तक साफ़ बहते पानी में रखें। घी, पेस्ट या बर्फ़ न लगाएँ।"],
    en: ["A burn", "Hold it under clean running water for 20 minutes. No ghee, no paste, no ice."],
  },
];

export default function EmergencyPage() {
  const t = useT();
  const user = useUser();
  return (
    <>
      <TopBar title={t("आपात मदद", "Emergency help")} />
      <main className="mx-auto grid max-w-md gap-6 p-4 pb-16">
        <a href={telLink(AMBULANCE)} className="btn-danger min-h-[88px] text-2xl">{t(`एम्बुलेंस: ${AMBULANCE} पर कॉल`, `Call an ambulance: ${AMBULANCE}`)}</a>
        <section className="card">
          <h2 className="text-xl font-bold">{t("फ़ोन पर यह बताइए", "Tell them")}</h2>
          <ul className="mt-2 grid list-disc gap-1 pl-5">
            <li>{t("किसे क्या हुआ है, और उम्र", "Who is ill, their age, and what is wrong")}</li>
            <li>{t(`गाँव ${user.village}, वार्ड, और पास की कोई पहचान`, `The village, ${user.village}, the ward, and a landmark nearby`)}</li>
            <li>{t("आपका फ़ोन नंबर", "Your phone number")}</li>
          </ul>
        </section>
        <section>
          <h2 className="mb-2 text-xl font-bold">{t("मदद आने तक", "Until help comes")}</h2>
          <dl className="register divide-y divide-rule before:hidden">
            {STEPS.map((s) => (
              <div key={s.en[0]} className="px-4 py-3">
                <dt className="font-bold">{t(s.hi[0], s.en[0])}</dt>
                <dd>{t(s.hi[1], s.en[1])}</dd>
              </div>
            ))}
          </dl>
        </section>
        <p className="text-sm text-ink-soft">{t("ये सामान्य पहले क़दम हैं, इलाज नहीं। किसी डॉक्टर ने इनकी जाँच अभी नहीं की है।", "General first steps, not treatment. They have not been reviewed by a clinician.")}</p>
      </main>
    </>
  );
}
