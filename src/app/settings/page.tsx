"use client";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { deleteLocalData } from "@/lib/client/db";
import { getSetting, setSetting } from "@/lib/client/settings";
import { unsyncedCount } from "@/lib/client/sync";
import { HOME, RequireRole, useSession, useUser } from "@/lib/client/session";
import { RULES_VERSION } from "@/lib/core/rules";
import { DISCLAIMER } from "@/lib/i18n/hi";
import { LANGS, type Lang } from "@/lib/i18n/langs";
import { useT, useUi } from "@/lib/i18n/ui";
import { TopBar } from "@/components/TopBar";
import { Banner } from "@/components/Banner";

function AshaSettings() {
  const t = useT();
  const s = useLiveQuery(async () => ({ consent: await getSetting("consent", false), lang: await getSetting<Lang>("lang", "hi-IN") }), []);
  if (!s) return null;
  return (
    <section className="card grid gap-4">
      <label><span className="label">{t("मैं इस भाषा में बोलती हूँ", "The language I speak")}</span>
        <select className="input" value={s.lang} onChange={(e) => void setSetting("lang", e.target.value)}>{LANGS.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select>
      </label>
      <label className="flex min-h-tap items-center gap-3">
        <input type="checkbox" className="h-6 w-6 accent-[#0b6b57]" checked={s.consent} onChange={(e) => void setSetting("consent", e.target.checked)} />
        {t("मेरी आवाज़ लिखने के लिए Sarvam AI को भेजी जा सकती है", "My recordings may be sent to Sarvam AI to be written down")}
      </label>
    </section>
  );
}

function Settings() {
  const t = useT();
  const { ui, setUi } = useUi();
  const user = useUser();
  const { signOut } = useSession();
  const [problem, setProblem] = useState("");
  const role = { asha: t("आशा", "ASHA"), anm: t("एएनएम", "Nurse"), admin: t("सुपरवाइज़र", "Supervisor") }[user.role];
  const leave = async () => {
    if (user.role === "asha" && (await unsyncedCount()) > 0 && !confirm(t("कुछ रिकॉर्ड अभी भेजे नहीं गए और इस फ़ोन से मिट जाएँगे। फिर भी साइन आउट करें?", "Some records have not been sent yet and will be erased from this phone. Sign out anyway?"))) return;
    try {
      // Server first: if that fails she is still signed in and nothing has been erased.
      await signOut(async () => void (user.role === "asha" && (await deleteLocalData())));
    } catch {
      setProblem(t("साइन आउट के लिए इंटरनेट चाहिए।", "Signing out needs the internet."));
    }
  };
  return (
    <>
      <TopBar title={t("सेटिंग", "Settings")} back={HOME[user.role]} />
      <main className="mx-auto grid max-w-md gap-4 p-4 pb-16">
        <section className="card">
          <p className="text-xl font-bold">{user.name}</p>
          <p className="text-ink-soft">{role}, {user.orgName}, {user.village}</p>
        </section>
        {user.role === "asha" && <AshaSettings />}
        <section className="card">
          <label><span className="label">{t("स्क्रीन की भाषा", "Screen language")}</span>
            <select className="input" value={ui} onChange={(e) => setUi(e.target.value as "hi" | "en")}><option value="hi">हिन्दी</option><option value="en">English</option></select>
          </label>
        </section>
        {problem && <Banner tone="danger">{problem}</Banner>}
        <button className="btn-outline" onClick={() => void leave()}>{t("साइन आउट", "Sign out")}</button>
        {user.role === "asha" && <p className="text-ink-soft">{t("साइन आउट करने पर इस फ़ोन से सारे रिकॉर्ड मिट जाते हैं। सर्वर पर रहते हैं।", "Signing out erases the records from this phone. They stay on the server.")}</p>}
        <p className="text-sm text-ink-soft">{DISCLAIMER} Rules {RULES_VERSION}.</p>
      </main>
    </>
  );
}

export default function SettingsPage() {
  return (
    <RequireRole roles={["asha", "anm", "admin"]}>
      <Settings />
    </RequireRole>
  );
}
