"use client";
// Loaded only in the browser (see WardMap.tsx): Leaflet needs a window.
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { AreaStatus } from "@/lib/core/areaStatus";
import { useT } from "@/lib/i18n/ui";

export interface Pin {
  id: string;
  ward: number;
  name: string;
  lat: number;
  lng: number;
  status: AreaStatus;
}

const COLOUR: Record<AreaStatus, string> = { act: "bg-danger text-white", watch: "bg-warn text-ink", calm: "bg-brand text-white" };
const INDIA: L.LatLngTuple = [22.6, 79];

export default function AreaMap({ pins, selected, placing, onSelect, onPlace }: { pins: Pin[]; selected: string | null; placing: boolean; onSelect: (id: string) => void; onPlace: (lat: number, lng: number) => void }) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const framed = useRef("");
  const on = useRef({ onSelect, onPlace, placing });
  on.current = { onSelect, onPlace, placing };
  const [noTiles, setNoTiles] = useState(false);

  useEffect(() => {
    const m = L.map(box.current!, { scrollWheelZoom: false }).setView(INDIA, 4);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors',
      referrerPolicy: "origin", // OpenStreetMap refuses requests that do not say which site they come from
    })
      .on("tileerror", () => setNoTiles(true))
      .on("tileload", () => setNoTiles(false))
      .addTo(m);
    m.on("click", (e) => on.current.placing && on.current.onPlace(e.latlng.lat, e.latlng.wrap().lng));
    map.current = m;
    layer.current = L.layerGroup().addTo(m);
    return () => {
      m.remove();
      map.current = null;
      framed.current = "";
    };
  }, []);

  // Polling hands over a new array every time; redraw only when something on the map changed.
  const key = JSON.stringify([pins, selected]);
  useEffect(() => {
    layer.current?.clearLayers();
    for (const p of pins)
      L.marker([p.lat, p.lng], {
        title: p.name,
        alt: p.name,
        zIndexOffset: p.id === selected ? 1000 : 0,
        icon: L.divIcon({
          className: "",
          iconSize: [44, 44],
          // ward is a number, so nothing typed by a person reaches this HTML
          html: `<span class="flex h-11 w-11 items-center justify-center rounded-full border-2 border-white text-lg font-bold shadow-md ${COLOUR[p.status]} ${p.id === selected ? "outline outline-4 outline-ink" : ""}">${Number(p.ward)}${p.status === "act" ? "!" : ""}</span>`,
        }),
      })
        .on("click", () => on.current.onSelect(p.id))
        .addTo(layer.current!);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Frame the wards when they first appear or move, not while she is looking around.
  const where = pins.map((p) => `${p.id}:${p.lat},${p.lng}`).join("|");
  useEffect(() => {
    if (!where || framed.current === where) return;
    framed.current = where;
    map.current?.fitBounds(L.latLngBounds(pins.map((p) => [p.lat, p.lng])), { padding: [48, 48], maxZoom: 15, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [where]);

  return (
    <div className={`grid gap-2 ${placing ? "[&_.leaflet-container]:!cursor-crosshair" : ""}`}>
      {/* isolate: Leaflet's own z-indexes must stay under the top bar. This class list must never change: Leaflet adds its own to it. */}
      <div ref={box} role="region" aria-label={t("वार्ड का नक्शा", "Map of the wards")} className="isolate h-[340px] rounded-2xl border border-rule sm:h-[420px]" />
      {noTiles && <p role="status" className="text-ink-soft">{t("नक्शे की तस्वीर नहीं आई। वार्ड के निशान सही हैं।", "The map background did not load. The ward pins are still right.")}</p>}
    </div>
  );
}
