"use client";
import { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client/api";
import { usePoll } from "@/lib/client/usePoll";
import { useUser } from "@/lib/client/session";
import { istToday } from "@/lib/core/dates";
import { useT } from "@/lib/i18n/ui";
import { TopBar } from "@/components/TopBar";
import { Banner } from "@/components/Banner";
import { Sheet } from "@/components/Sheet";
import { WardMap, type Area } from "@/components/WardMap";

interface Person {
  id: string;
  name: string;
  phone: string | null;
  role: "admin" | "anm" | "asha";
  is_active: boolean;
  area_ids: string[];
  houses: number;
  covered: number;
}
interface Overview {
  areas: Area[];
  users: Person[];
}

function Bar({ covered, houses }: { covered: number; houses: number }) {
  return (
    <span className="block h-2 overflow-hidden rounded-sm bg-rule" aria-hidden>
      <span className="block h-full bg-brand" style={{ width: `${houses ? Math.round((covered / houses) * 100) : 0}%` }} />
    </span>
  );
}

export default function AdminPage() {
  const t = useT();
  const user = useUser();
  const [month, setMonth] = useState(istToday().slice(0, 7));
  const { data, error, reload } = usePoll<Overview>(`/api/admin/overview${month ? `?month=${month}` : ""}`, 20_000);
  const [open, setOpen] = useState<"person" | "area" | "delete" | null>(null);
  const [edit, setEdit] = useState<Person | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [problem, setProblem] = useState("");

  const run = async (fn: () => Promise<unknown>) => {
    setProblem("");
    try {
      await fn();
      await reload();
      setOpen(null);
      setEdit(null);
    } catch (e) {
      setProblem((e as Error).message);
    }
  };
  const form = (fn: (f: Record<string, string>) => Promise<unknown>) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    void run(() => fn(f));
  };
  const close = () => {
    setOpen(null);
    setEdit(null);
    setProblem("");
  };

  const ashas = data?.users.filter((u) => u.role === "asha") ?? [];
  const nurses = data?.users.filter((u) => u.role === "anm") ?? [];
  const ashasOf = (id: string) => ashas.filter((u) => u.area_ids.includes(id)).map((u) => u.name).join(", ");
  const areaName = (id: string) => data?.areas.find((a) => a.id === id)?.name ?? "";
  const pinProps = { name: "pin", className: "input", inputMode: "numeric" as const, pattern: "\\d{6}", minLength: 6, maxLength: 6, required: true, autoComplete: "off", title: "6 digits" };

  return (
    <>
      <TopBar title={user.orgName} back={null} wide />
      <main className="mx-auto grid max-w-5xl gap-8 p-4 pb-16">
        {error && <Banner tone="danger">{error}</Banner>}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-3xl font-bold">{t("किसने कितने घर देखे", "Houses visited")}</h2>
            <p className="text-ink-soft">{t("एक घर एक ही बार गिना जाता है, सिर्फ़ पक्के रिकॉर्ड से।", "Each house counts once, and only from confirmed records.")}</p>
          </div>
          <label><span className="label">{t("महीना", "Month")}</span><input type="month" className="input" value={month} max={istToday().slice(0, 7)} onChange={(e) => setMonth(e.target.value)} /></label>
        </div>

        {data && data.areas.length === 0 && (
          <section className="card">
            <h3 className="text-xl font-bold">{t("शुरू करने के लिए", "To get started")}</h3>
            <ol className="mt-2 list-decimal pl-6">
              <li>{t("एक इलाक़ा या वार्ड जोड़िए।", "Add an area or ward.")}</li>
              <li>{t("आशा और एएनएम को जोड़िए और उन्हें PIN दीजिए।", "Add your ASHAs and the nurse, and give each a PIN.")}</li>
              <li>{t("हर आशा को उसका इलाक़ा दीजिए।", "Assign each ASHA her areas.")}</li>
            </ol>
          </section>
        )}

        {!!data?.areas.length && <WardMap areas={data.areas} ashasOf={ashasOf} reload={reload} />}

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xl font-bold">{t("आशा", "ASHAs")}</h3>
            <button className="btn-primary" onClick={() => setOpen("person")}>{t("+ व्यक्ति जोड़ें", "+ Add a person")}</button>
          </div>
          <ul className="register divide-y divide-rule before:hidden">
            {ashas.map((u) => (
              <li key={u.id} className={`grid items-center gap-x-6 gap-y-1 px-4 py-3 sm:grid-cols-[1.2fr_1.6fr_auto] ${u.is_active ? "" : "bg-page"}`}>
                <span>
                  <span className="block text-lg font-semibold">{u.name}{!u.is_active && ` (${t("बंद", "switched off")})`}</span>
                  <span className="text-sm text-ink-soft">{u.area_ids.map(areaName).filter(Boolean).join(", ") || t("कोई इलाक़ा नहीं", "No area yet")}</span>
                </span>
                <span>
                  <span className="mb-1 block"><b>{u.covered}</b> {t(`/ ${u.houses} घर`, `of ${u.houses} houses`)}</span>
                  <Bar {...u} />
                </span>
                <button className="btn-quiet" onClick={() => { setEdit(u); setPicked(u.area_ids); }}>{t("बदलें", "Manage")}</button>
              </li>
            ))}
            {data && !ashas.length && <li className="px-4 py-3">{t("अभी कोई आशा नहीं।", "No ASHAs yet.")}</li>}
          </ul>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xl font-bold">{t("इलाक़े", "Areas")}</h3>
            <button className="btn-outline" onClick={() => setOpen("area")}>{t("+ इलाक़ा जोड़ें", "+ Add an area")}</button>
          </div>
          <ul className="register divide-y divide-rule before:hidden">
            {data?.areas.map((a) => (
              <li key={a.id} className="grid items-center gap-x-6 px-4 py-3 sm:grid-cols-[1.2fr_1.6fr_auto]">
                <span className="font-semibold">{a.name}</span>
                <span><span className="mb-1 block"><b>{a.covered}</b> {t(`/ ${a.houses} घर`, `of ${a.houses} houses`)}</span><Bar {...a} /></span>
                <span className="text-ink-soft">{ashasOf(a.id) || <b className="text-danger">{t("कोई आशा नहीं", "No ASHA")}</b>}</span>
              </li>
            ))}
            {data && !data.areas.length && <li className="px-4 py-3">{t("अभी कोई इलाक़ा नहीं।", "No areas yet.")}</li>}
          </ul>
        </section>

        <section>
          <h3 className="mb-2 text-xl font-bold">{t("एएनएम", "Nurses")}</h3>
          <ul className="register divide-y divide-rule before:hidden">
            {nurses.map((u) => (
              <li key={u.id} className="flex items-center justify-between px-4 py-2">
                <span className="font-semibold">{u.name}{!u.is_active && ` (${t("बंद", "switched off")})`}</span>
                <button className="btn-quiet" onClick={() => setEdit(u)}>{t("बदलें", "Manage")}</button>
              </li>
            ))}
            {data && !nurses.length && <li className="px-4 py-3">{t("अभी कोई एएनएम नहीं: ख़तरे की सूचना कोई नहीं देखेगा।", "No nurse yet, so nobody will see danger alerts.")}</li>}
          </ul>
          <Link href="/anm" className="btn-outline mt-3">{t("एएनएम डेस्क देखें", "Open the nurse's desk")}</Link>
        </section>

        <section className="border-t border-rule pt-4">
          <button className="btn-quiet text-danger" onClick={() => setOpen("delete")}>{t("टीम और उसका सारा डेटा मिटाएँ", "Delete this team and all its data")}</button>
        </section>
      </main>

      <Sheet open={open === "person"} onClose={close} title={t("व्यक्ति जोड़ें", "Add a person")}>
        <form className="grid gap-4" onSubmit={form((f) => api("/api/admin/users", { body: f }))}>
          <label><span className="label">{t("काम", "Role")}</span><select name="role" className="input"><option value="asha">{t("आशा", "ASHA")}</option><option value="anm">{t("एएनएम", "Nurse (ANM)")}</option></select></label>
          <label><span className="label">{t("नाम", "Name")}</span><input name="name" className="input" required minLength={2} maxLength={80} autoComplete="off" /></label>
          <label><span className="label">{t("फ़ोन नंबर", "Phone number")}</span><input name="phone" type="tel" className="input" required maxLength={16} autoComplete="off" /></label>
          <label><span className="label">{t("6 अंकों का PIN", "6-digit PIN")}</span><input {...pinProps} /></label>
          {problem && <Banner tone="danger">{problem}</Banner>}
          <button className="btn-primary">{t("जोड़ें", "Add")}</button>
        </form>
      </Sheet>
      <Sheet open={open === "area"} onClose={close} title={t("इलाक़ा जोड़ें", "Add an area")}>
        <form className="grid gap-4" onSubmit={form((f) => api("/api/admin/areas", { body: { name: f.name, ward: Number(f.ward) } }))}>
          <label><span className="label">{t("वार्ड नंबर (आशा यही बोलेगी)", "Ward number (the ASHA says this out loud)")}</span><input name="ward" type="number" min={1} max={999} className="input" required /></label>
          <label><span className="label">{t("नाम", "Name")}</span><input name="name" className="input" required minLength={2} maxLength={80} placeholder="Ward 7, Rampur East" autoComplete="off" /></label>
          {problem && <Banner tone="danger">{problem}</Banner>}
          <button className="btn-primary">{t("जोड़ें", "Add")}</button>
        </form>
      </Sheet>
      <Sheet open={!!edit} onClose={close} title={edit?.name ?? ""}>
        {edit && (
          <div className="grid gap-6">
            {problem && <Banner tone="danger">{problem}</Banner>}
            {edit.role === "asha" && (
              <fieldset className="grid gap-2">
                <legend className="label">{t("इलाक़े", "Areas")}</legend>
                {data?.areas.map((a) => (
                  <label key={a.id} className="flex min-h-[44px] items-center gap-3">
                    <input type="checkbox" className="h-6 w-6 accent-[#0b6b57]" checked={picked.includes(a.id)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))} />
                    {a.name}
                  </label>
                ))}
                <button className="btn-primary" onClick={() => void run(() => api("/api/admin/assign", { body: { ashaId: edit.id, areaIds: picked } }))}>{t("इलाक़े सेव करें", "Save areas")}</button>
              </fieldset>
            )}
            {!user.isDemo && (
              <form className="grid gap-2" onSubmit={form((f) => api(`/api/admin/users/${edit.id}`, { method: "PATCH", body: { pin: f.pin } }))}>
                <label><span className="label">{t("नया PIN", "New PIN")}</span><input {...pinProps} /></label>
                <button className="btn-outline">{t("PIN बदलें", "Set the new PIN")}</button>
              </form>
            )}
            <button className="btn border border-danger text-danger" onClick={() => void run(() => api(`/api/admin/users/${edit.id}`, { method: "PATCH", body: { active: !edit.is_active } }))}>
              {edit.is_active ? t("साइन इन बंद करें", "Switch off this account") : t("फिर चालू करें", "Switch the account back on")}
            </button>
          </div>
        )}
      </Sheet>
      <Sheet open={open === "delete"} onClose={close} title={t("टीम मिटाएँ", "Delete the team")}>
        <form className="grid gap-4" onSubmit={form(async (f) => { await api("/api/admin/org", { method: "DELETE", body: { confirmName: f.confirmName } }); localStorage.clear(); window.location.href = "/"; })}>
          <p>{t("हर खाता, परिवार, विज़िट और सूचना हमेशा के लिए मिट जाएगी।", "Every account, family, visit and alert is deleted for good. This cannot be undone.")}</p>
          <label><span className="label">{t(`पक्का करने के लिए “${user.orgName}” लिखिए`, `Type “${user.orgName}” to confirm`)}</span><input name="confirmName" className="input" required autoComplete="off" /></label>
          {problem && <Banner tone="danger">{problem}</Banner>}
          <button className="btn-danger">{t("सब मिटाएँ", "Delete everything")}</button>
        </form>
      </Sheet>
    </>
  );
}
