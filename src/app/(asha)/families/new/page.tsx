"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/client/db";
import { api, ApiError } from "@/lib/client/api";
import { syncNow } from "@/lib/client/sync";
import { todayStr } from "@/lib/client/runVisit";
import { addDays } from "@/lib/core/dates";
import { useT } from "@/lib/i18n/ui";
import { TopBar } from "@/components/TopBar";
import { Banner } from "@/components/Banner";

export default function NewFamily() {
  const t = useT();
  const router = useRouter();
  const areas = useLiveQuery(() => db().areas.orderBy("ward").toArray(), []);
  const [kind, setKind] = useState<"newborn" | "pregnant">("newborn");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const today = todayStr();

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    setError("");
    try {
      await api("/api/families", {
        body: {
          kind,
          areaId: f.areaId,
          headName: f.headName,
          womanName: f.womanName,
          womanNameHi: f.womanNameHi || undefined,
          ...(kind === "newborn" ? { dob: f.dob, birthWeightKg: f.weight ? Number(f.weight) : null } : { months: Number(f.months) }),
        },
      });
      await syncNow();
      router.push("/app");
    } catch (x) {
      setError(x instanceof ApiError && x.code === "offline" ? t("परिवार जोड़ने के लिए इंटरनेट चाहिए।", "Adding a family needs the internet.") : (x as Error).message);
      setBusy(false);
    }
  };

  return (
    <>
      <TopBar title={t("नया परिवार", "Add a family")} />
      <main className="mx-auto max-w-md p-4">
        {areas && !areas.length ? (
          <Banner tone="warn">{t("आपको अभी कोई इलाक़ा नहीं मिला है। अपनी सुपरवाइज़र से कहिए।", "No area is assigned to you yet. Ask your supervisor to assign one.")}</Banner>
        ) : (
          <form className="grid gap-4" onSubmit={(e) => void submit(e)}>
            <fieldset className="grid grid-cols-2 gap-2">
              <legend className="label">{t("किसकी विज़िट होगी?", "Who will be visited?")}</legend>
              {(["newborn", "pregnant"] as const).map((k) => (
                <button key={k} type="button" aria-pressed={kind === k} className={kind === k ? "btn-primary" : "btn-outline"} onClick={() => setKind(k)}>
                  {k === "newborn" ? t("नवजात शिशु", "A newborn") : t("गर्भवती महिला", "A pregnant woman")}
                </button>
              ))}
            </fieldset>
            <label><span className="label">{kind === "newborn" ? t("माँ का नाम (अंग्रेज़ी में)", "Mother's name") : t("महिला का नाम (अंग्रेज़ी में)", "Her name")}</span><input name="womanName" className="input" required minLength={2} maxLength={80} autoComplete="off" /></label>
            <label><span className="label">{t("वही नाम हिन्दी में (हो सके तो)", "The same name in Hindi (optional)")}</span><input name="womanNameHi" className="input" maxLength={80} autoComplete="off" lang="hi" /></label>
            <label><span className="label">{t("घर के मुखिया का नाम", "Head of the household")}</span><input name="headName" className="input" required minLength={2} maxLength={80} autoComplete="off" /></label>
            <label>
              <span className="label">{t("इलाक़ा", "Area")}</span>
              <select name="areaId" className="input" required>{areas?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            </label>
            {kind === "newborn" ? (
              <>
                <label><span className="label">{t("जन्म की तारीख़", "Date of birth")}</span><input name="dob" type="date" className="input" required max={today} min={addDays(today, -60)} /></label>
                <label><span className="label">{t("जन्म का वज़न, किलो (पता हो तो)", "Birth weight in kg (if known)")}</span><input name="weight" type="number" step="0.01" min="0.4" max="7" className="input" /></label>
              </>
            ) : (
              <label><span className="label">{t("कितने महीने का गर्भ है?", "Months pregnant")}</span><input name="months" type="number" min="1" max="10" className="input" required /></label>
            )}
            {error && <Banner tone="danger">{error}</Banner>}
            <button className="btn-primary" disabled={busy}>{busy ? t("जोड़ रहे हैं…", "Adding…") : t("परिवार जोड़ें", "Add the family")}</button>
          </form>
        )}
      </main>
    </>
  );
}
