"use client";
import { useState } from "react";
import { api } from "@/lib/client/api";
import { usePoll } from "@/lib/client/usePoll";
import { useUser } from "@/lib/client/session";
import type { VisitRow } from "@/lib/client/db";
import { toCsv, HBNC_COLUMNS, ANC_COLUMNS } from "@/lib/core/csv";
import { hitFields } from "@/lib/core/rules";
import { fieldDef } from "@/lib/core/schemas";
import { telLink } from "@/lib/core/share";
import type { Outcome } from "@/lib/core/outcome";
import type { Signal } from "@/lib/core/signals";
import { useT } from "@/lib/i18n/ui";
import { TopBar } from "@/components/TopBar";
import { Banner } from "@/components/Banner";
import { Sheet } from "@/components/Sheet";
import { RecordCard } from "@/components/RecordCard";
import { EvidenceSheet } from "@/components/EvidenceSheet";
import { Signals } from "@/components/Signals";
import { fmtDate, fmtWhen, outcomeText, replyText, type ReplyAction } from "@/components/format";

interface Item {
  id: string;
  type: "HBNC" | "ANC";
  status: "draft" | "confirmed";
  level: "none" | "amber" | "red";
  visitedAt: string;
  asha: string;
  ashaPhone: string | null;
  name: string | null;
  labelHi: string | null;
  area: string | null;
  alerts: { ruleId: string; severity: "red" | "amber"; hi: string; en: string }[];
  action: ReplyAction | null;
  respondedAt: string | null;
  outcome: Outcome | null;
  outcomeAt: string | null;
  /** worse since her last answer */
  worsened: boolean;
}
interface Overview {
  visits: Item[];
  overdue: { id: string; date: string; type: string; name: string; area: string; asha: string | null }[];
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function AnmPage() {
  const t = useT();
  const user = useUser();
  const { data, error, reload } = usePoll<Overview>("/api/anm/overview", 10_000);
  const illness = usePoll<{ signals: Signal[] }>("/api/illness", 15_000);
  const [record, setRecord] = useState<VisitRow | null>(null);
  const [field, setField] = useState<string | null>(null);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const canReply = user.role === "anm";

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setProblem("");
    try {
      await fn();
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy("");
  };
  const show = (id: string) => act(id, async () => setRecord((await api<{ visit: VisitRow }>(`/api/anm/visits/${encodeURIComponent(id)}`)).visit));
  const reply = (id: string, action: ReplyAction) =>
    act(id, async () => {
      await api(`/api/anm/alerts/${encodeURIComponent(id)}`, { body: { action } });
      await reload();
    });
  const decide = (s: Signal, decision: "verified" | "closed") =>
    act(`${s.areaId}|${s.symptom}`, async () => {
      await api("/api/anm/signals", { body: { areaId: s.areaId, symptom: s.symptom, decision, seenAt: s.lastAt } });
      await illness.reload();
    });
  const exportCsv = (type: "HBNC" | "ANC") =>
    act("csv", async () => {
      const ids = data!.visits.filter((v) => v.type === type && v.status === "confirmed").map((v) => v.id);
      const rows: Record<string, unknown>[] = [];
      for (const id of ids) {
        const v = (await api<{ visit: VisitRow }>(`/api/anm/visits/${encodeURIComponent(id)}`)).visit;
        rows.push({ ...Object.fromEntries(Object.entries(v.state.fields).map(([k, f]) => [k, f.value])), recordId: v.id, alerts: v.hits.map((h) => h.ruleId), status: v.status, sttProvider: v.sttProvider });
      }
      download(`bolti-${type.toLowerCase()}.csv`, toCsv(rows, type === "HBNC" ? HBNC_COLUMNS : ANC_COLUMNS));
    });

  const who = (v: Item) => (v.name ? t(v.labelHi ?? v.name, `${v.name}, ${v.area}`) : t("परिवार अभी नहीं चुना", "Family not chosen yet"));
  const needsAnswer = (v: Item) => v.level === "red" && (!v.action || v.worsened);
  const urgent = data?.visits.filter(needsAnswer) ?? [];
  const rest = data?.visits.filter((v) => !needsAnswer(v)) ?? [];
  const signals = illness.data?.signals ?? [];
  const how = (v: Item) => v.outcome && `${t("अब", "Now")}: ${outcomeText(v.outcome, t)}, ${fmtWhen(v.outcomeAt!, t)}`;

  return (
    <>
      <TopBar title={t("एएनएम डेस्क", "Nurse's desk")} back={user.role === "admin" ? "/admin" : null} wide />
      <main className="mx-auto grid max-w-5xl gap-8 p-4 pb-16">
        {(error || illness.error || problem) && <Banner tone="danger">{error || illness.error || problem}</Banner>}
        {!data && !error && <p role="status">{t("आ रहा है…", "Loading…")}</p>}
        {data && (
          <>
            <section>
              <h2 className="text-3xl font-bold">{urgent.length ? t(`${urgent.length} को आपका जवाब चाहिए`, `${urgent.length} waiting for your answer`) : t("अभी कोई ख़तरे की सूचना बाक़ी नहीं", "No danger alerts are waiting")}</h2>
              <ul className="mt-4 grid gap-4 md:grid-cols-2">
                {urgent.map((v) => (
                  <li key={v.id} className="grid content-between gap-3 rounded-2xl border-2 border-danger bg-white p-4">
                    <div>
                      <p className="text-xl font-bold">{who(v)}</p>
                      <p className="text-ink-soft">{v.asha} · {fmtWhen(v.visitedAt, t)}{v.status === "draft" && ` · ${t("आशा अभी भर रही हैं", "still being filled in")}`}</p>
                      <ul className="mt-2 list-disc pl-5 text-lg font-semibold text-danger">
                        {v.alerts.filter((a) => a.severity === "red").map((a) => <li key={a.ruleId}>{t(a.hi, a.en)}</li>)}
                      </ul>
                      {v.outcome && <p className={`mt-2 font-semibold ${v.worsened ? "text-danger" : ""}`}>{how(v)}</p>}
                    </div>
                    {canReply && (
                      <div className="grid gap-2 sm:grid-cols-3">
                        <button disabled={busy === v.id} className="btn-primary" onClick={() => void reply(v.id, "visiting")}>{t("मैं आ रही हूँ", "I'm coming")}</button>
                        <button disabled={busy === v.id} className="btn-danger" onClick={() => void reply(v.id, "refer")}>{t("PHC भेजिए", "Refer today")}</button>
                        <button disabled={busy === v.id} className="btn-outline" onClick={() => void reply(v.id, "seen")}>{t("देख लिया", "Seen")}</button>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <button className="btn-quiet flex-1" onClick={() => void show(v.id)}>{t("पूरा रिकॉर्ड", "Full record")}</button>
                      {v.ashaPhone && <a className="btn-quiet flex-1" href={telLink(v.ashaPhone)}>{t("आशा को कॉल", "Call the ASHA")}</a>}
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {signals.length > 0 && (
              <section>
                <h2 className="mb-2 text-xl font-bold">{t("मोहल्ले में बीमारी, पिछले 7 दिन", "Sickness in the wards, last 7 days")}</h2>
                <Signals
                  signals={signals}
                  actions={(s) =>
                    canReply && (
                      <div className="flex flex-wrap gap-2">
                        {s.level !== "alert" && <button className="btn-danger" disabled={busy === `${s.areaId}|${s.symptom}`} onClick={() => void decide(s, "verified")}>{t("जाँच ली, सच है", "Checked: confirm it")}</button>}
                        <button className="btn-outline" disabled={busy === `${s.areaId}|${s.symptom}`} onClick={() => void decide(s, "closed")}>{s.level === "alert" ? t("अब ख़त्म", "It is over") : t("चिंता की बात नहीं", "Not a concern")}</button>
                      </div>
                    )
                  }
                />
              </section>
            )}

            <section>
              <h2 className="mb-2 text-xl font-bold">{t("बाक़ी विज़िट, पिछले 60 दिन", "Other visits, last 60 days")}</h2>
              {rest.length === 0 ? (
                <p className="card">{t("आशा के रिकॉर्ड सेव करते ही यहाँ दिखेंगे।", "Visits appear here as soon as an ASHA saves them.")}</p>
              ) : (
                <ul className="register divide-y divide-rule before:hidden">
                  {rest.map((v) => (
                    <li key={v.id}>
                      <button className="grid min-h-tap w-full gap-x-4 px-4 py-3 text-left hover:bg-brand-light sm:grid-cols-[1.4fr_1fr_1.4fr]" onClick={() => void show(v.id)}>
                        <span className="font-semibold">{who(v)}</span>
                        <span className="text-ink-soft">{v.asha}, {fmtWhen(v.visitedAt, t)}</span>
                        <span className={v.level === "none" ? "text-ink-soft" : "font-semibold"}>
                          {v.level === "none" ? t("कोई नियम नहीं लगा", "No alert rule fired") : v.alerts.map((a) => t(a.hi, a.en)).join(", ")}
                          {v.action && <span className="block font-normal text-brand">{replyText(v.action, t)}</span>}
                          {v.outcome && <span className="block font-normal text-ink-soft">{how(v)}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="btn-outline" disabled={busy === "csv"} onClick={() => void exportCsv("HBNC")}>{t("नवजात रजिस्टर (CSV)", "Newborn register (CSV)")}</button>
                <button className="btn-outline" disabled={busy === "csv"} onClick={() => void exportCsv("ANC")}>{t("गर्भवती रजिस्टर (CSV)", "Pregnancy register (CSV)")}</button>
              </div>
            </section>

            <section>
              <h2 className="mb-2 text-xl font-bold">{t("छूटी हुई विज़िट", "Overdue visits")}</h2>
              {data.overdue.length === 0 ? (
                <p className="card">{t("कोई विज़िट छूटी नहीं है।", "Nothing is overdue.")}</p>
              ) : (
                <ul className="register divide-y divide-rule before:hidden">
                  {data.overdue.map((d) => (
                    <li key={d.id} className="flex flex-wrap justify-between gap-x-4 px-4 py-3">
                      <span className="font-semibold">{d.name}, {d.area}</span>
                      <span>{d.asha ?? t("कोई आशा नहीं", "No ASHA assigned")} · {t(`${fmtDate(d.date, t)} से बाक़ी`, `due since ${fmtDate(d.date, t)}`)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>

      <Sheet open={!!record && !field} onClose={() => setRecord(null)} title={record?.state.beneficiary?.displayName ?? t("रिकॉर्ड", "Record")}>
        {record && (
          <div className="grid gap-3">
            {record.transcriptRaw && <p className="rounded-xl bg-page p-3 leading-relaxed">{record.transcriptRaw}</p>}
            <p className="text-ink-soft">{t("किसी खाने को दबाइए: वह किन शब्दों से भरा है, दिखेगा।", "Tap a row to see the words it was filled from.")}</p>
            <RecordCard type={record.type} fields={record.state.fields} dangerIds={hitFields(record.hits.filter((h) => h.severity === "red"), record.state.fields)} onFieldTap={setField} />
          </div>
        )}
      </Sheet>
      <EvidenceSheet onClose={() => setField(null)} def={record && field ? fieldDef(record.type, field) : undefined} field={record && field ? record.state.fields[field] : undefined} transcriptRaw={record?.transcriptRaw ?? ""} transcriptNorm={record?.transcriptNorm ?? ""} />
    </>
  );
}
