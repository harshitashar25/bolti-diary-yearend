"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { api } from "@/lib/client/api";
import { usePoll } from "@/lib/client/usePoll";
import { areaStatus, signalsIn } from "@/lib/core/areaStatus";
import type { Signal } from "@/lib/core/signals";
import { useT } from "@/lib/i18n/ui";
import { Banner } from "./Banner";
import { Signals } from "./Signals";

const AreaMap = dynamic(() => import("./AreaMap"), { ssr: false, loading: () => <div className="h-[340px] rounded-2xl border border-rule bg-white sm:h-[420px]" /> });

export interface Area {
  id: string;
  name: string;
  ward: number;
  houses: number;
  covered: number;
  lat: number | null;
  lng: number | null;
  waiting: number;
  overdue: number;
}

export function WardMap({ areas, ashasOf, reload }: { areas: Area[]; ashasOf: (areaId: string) => string; reload: () => Promise<void> }) {
  const t = useT();
  const illness = usePoll<{ signals: Signal[] }>("/api/illness", 20_000);
  const signals = illness.data?.signals ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const [placing, setPlacing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  const status = (a: Area) => areaStatus(a, signalsIn(signals, a.id).map((s) => s.level));
  const pins = areas.flatMap((a) => (a.lat === null || a.lng === null ? [] : [{ id: a.id, ward: a.ward, name: a.name, lat: a.lat, lng: a.lng, status: status(a) }]));
  const unplaced = areas.filter((a) => a.lat === null);
  const area = areas.find((a) => a.id === selected);
  const target = areas.find((a) => a.id === placing);

  const place = async (lat: number, lng: number) => {
    if (!placing || busy) return;
    setBusy(true);
    setProblem("");
    try {
      await api(`/api/admin/areas/${placing}`, { method: "PATCH", body: { lat, lng } });
      await reload();
      setSelected(placing);
      setPlacing(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  };
  const here = () => {
    const failed = () => setProblem(t("जगह नहीं मिली। नक्शे पर दबाकर चुनिए।", "Your location is not available. Tap the map instead."));
    if (!navigator.geolocation) return failed();
    navigator.geolocation.getCurrentPosition((p) => void place(p.coords.latitude, p.coords.longitude), failed, { enableHighAccuracy: true, timeout: 15_000 });
  };
  const startPlacing = (id: string) => {
    setProblem("");
    setPlacing(id);
  };

  return (
    <section className="grid gap-3">
      <h3 className="text-xl font-bold">{t("वार्ड का नक्शा", "Ward map")}</h3>
      {(problem || illness.error) && <Banner tone="danger">{problem || illness.error}</Banner>}
      {target && (
        <Banner>
          <b>{t(`${target.name} कहाँ है? नक्शे पर दबाइए।`, `Where is ${target.name}? Tap the map.`)}</b>
          <span className="mt-2 flex flex-wrap gap-2">
            <button className="btn-outline" disabled={busy} onClick={here}>{t("मैं अभी वहीं हूँ", "I am there now")}</button>
            <button className="btn-quiet" onClick={() => setPlacing(null)}>{t("रहने दें", "Cancel")}</button>
          </span>
        </Banner>
      )}
      <AreaMap pins={pins} selected={selected} placing={!!placing} onSelect={setSelected} onPlace={(lat, lng) => void place(lat, lng)} />
      <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-danger" />{t("! अभी ध्यान दें: ख़तरे का जवाब बाक़ी या पक्की बीमारी", "! Act now: danger alert unanswered, or sickness confirmed")}</li>
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-warn" />{t("नज़र रखें: छूटी विज़िट या बढ़ती बीमारी", "Watch: overdue visits, or sickness rising")}</li>
        <li className="flex items-center gap-2"><span className="h-3 w-3 rounded-full bg-brand" />{t("सब ठीक", "Nothing waiting")}</li>
      </ul>

      {area && (
        <div className="card grid gap-3" aria-live="polite">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h4 className="text-lg font-bold">{area.name}</h4>
              <p className="text-ink-soft">{ashasOf(area.id) || t("कोई आशा नहीं", "No ASHA")}</p>
            </div>
            <button className="btn-quiet" onClick={() => startPlacing(area.id)}>{t("जगह बदलें", "Move the pin")}</button>
          </div>
          <dl className="grid grid-cols-3 gap-3">
            <div><dt className="text-sm text-ink-soft">{t("घर देखे", "Houses visited")}</dt><dd className="text-xl font-bold">{area.covered} / {area.houses}</dd></div>
            <div><dt className="text-sm text-ink-soft">{t("ख़तरे, जवाब बाक़ी", "Danger alerts waiting")}</dt><dd className={`text-xl font-bold ${area.waiting ? "text-danger" : ""}`}>{area.waiting}</dd></div>
            <div><dt className="text-sm text-ink-soft">{t("छूटी विज़िट", "Overdue visits")}</dt><dd className="text-xl font-bold">{area.overdue}</dd></div>
          </dl>
          {signalsIn(signals, area.id).length > 0 && <Signals signals={signalsIn(signals, area.id)} />}
        </div>
      )}

      {unplaced.length > 0 && (
        <div className="grid gap-2">
          <p>{t("ये वार्ड अभी नक्शे पर नहीं हैं। दबाकर जगह चुनिए।", "These areas are not on the map yet. Choose one to place it.")}</p>
          <div className="flex flex-wrap gap-2">
            {unplaced.map((a) => <button key={a.id} aria-pressed={placing === a.id} className={placing === a.id ? "btn-primary" : "btn-outline"} onClick={() => startPlacing(a.id)}>{a.name}</button>)}
          </div>
        </div>
      )}
      <p className="text-sm text-ink-soft">{t("एक वार्ड का एक निशान। घर और नाम नक्शे पर नहीं दिखते।", "One pin per ward. Houses and names are never shown on the map.")}</p>
    </section>
  );
}
