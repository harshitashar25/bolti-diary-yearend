"use client";
import { useState } from "react";
import Link from "next/link";
import { HOME, useSession } from "@/lib/client/session";
import type { UserRole } from "@/lib/server/auth";
import { Banner } from "@/components/Banner";

// One invented visit, written out: which words fill which column.
const PARTS: { text: string; row?: number }[] = [
  { text: "वार्ड तीन वाली सुनीता", row: 0 },
  { text: " के घर गई। बच्चा " },
  { text: "सात दिन का", row: 1 },
  { text: " है। वज़न " },
  { text: "दो पॉइंट तीन किलो", row: 2 },
  { text: "। " },
  { text: "दूध ठीक से पी रहा है", row: 3 },
  { text: "। " },
  { text: "झटके नहीं आए", row: 4 },
  { text: "। " },
  { text: "साँस तेज़ चल रही है", row: 5 },
  { text: "।" },
];
const ROWS = [
  ["Family", "Sunita's baby, ward 3"],
  ["Age", "7 days"],
  ["Weight", "2.3 kg"],
  ["Feeding", "Feeding well"],
  ["Fits", "No"],
  ["Breathing fast", "Yes"],
];

function Example() {
  const [on, setOn] = useState<number | null>(null);
  return (
    <figure className="grid gap-3">
      <p lang="hi" className="rounded-2xl bg-brand-dark p-5 text-xl leading-loose text-white sm:text-2xl sm:leading-loose">
        {PARTS.map((p, i) =>
          p.row === undefined ? (
            <span key={i}>{p.text}</span>
          ) : (
            <button
              key={i}
              onMouseEnter={() => setOn(p.row!)}
              onFocus={() => setOn(p.row!)}
              onClick={() => setOn(p.row!)}
              onMouseLeave={() => setOn(null)}
              onBlur={() => setOn(null)}
              className={`rounded px-1 text-left underline decoration-2 underline-offset-8 ${on === p.row ? "bg-mark text-ink decoration-transparent" : p.row === 5 ? "decoration-[#ff9d94]" : "decoration-mark"}`}
            >
              {p.text}
            </button>
          ),
        )}
      </p>
      <div className="register text-ink">
        <ol>
          {ROWS.map(([k, v], i) => (
            <li key={k} className={`flex items-center border-b border-rule py-2 pr-4 transition-colors last:border-0 ${on === i ? "bg-mark" : i === 5 ? "bg-danger-light" : ""}`}>
              <span className="w-10 shrink-0 text-center text-sm text-ink-soft">{i + 1}</span>
              <span className="flex-1 pl-3">{k}</span>
              <b className={i === 5 ? "text-danger" : ""}>{v}</b>
            </li>
          ))}
        </ol>
      </div>
      <figcaption className="text-ink-soft">
        An invented visit. Every column keeps the exact words it came from: point at a phrase to see. Row 6 matches a danger rule, so the nurse is alerted.
      </figcaption>
    </figure>
  );
}

const SARVAM = [
  ["Saaras", "writes down the visit. It is told the names of the families this ASHA looks after, so it hears them correctly."],
  ["Sarvam 105B", "puts each statement in the right register column, with the words that prove it."],
  ["Prism", "answers the danger questions separately. If it disagrees with 105B, the ASHA is asked."],
  ["Mayura", "turns questions, alerts and family advice into the listener's language."],
  ["Bulbul", "says them out loud, so nobody has to read a screen."],
];

export default function Landing() {
  const { session, practise } = useSession();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const user = session?.user;
  const go = async (role: UserRole) => {
    setBusy(role);
    setError("");
    try {
      await practise(role);
    } catch (e) {
      setError((e as Error).message);
      setBusy("");
    }
  };

  return (
    <>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2">
        <span className="text-xl font-bold text-brand">Bolti Diary <span lang="hi" className="font-medium">बोलती डायरी</span></span>
        <nav>{user ? <Link href={HOME[user.role]} className="btn-quiet">Open the app</Link> : <Link href="/login" className="btn-quiet">Sign in</Link>}</nav>
      </header>
      <main>
        <section className="mx-auto grid max-w-6xl items-start gap-10 px-4 pb-16 pt-8 lg:grid-cols-[1fr_1.05fr] lg:pt-14">
          <div>
            <h1 className="text-4xl font-bold leading-[1.1] sm:text-6xl">Say the visit once. The register fills itself.</h1>
            <p className="mt-5 max-w-xl text-xl leading-relaxed">
              India&apos;s ASHA workers visit newborns and pregnant women at home, then copy it all into paper registers. With Bolti Diary she tells her phone what she saw. If she mentions a danger sign, the nurse is alerted straight away, and her answer comes back.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <button className="btn-primary min-h-[60px] px-6 text-lg" disabled={!!busy} onClick={() => void go("asha")}>{busy === "asha" ? "Setting up your team…" : "Try it as an ASHA"}</button>
              <button className="btn-outline min-h-[60px] px-6 text-lg" disabled={!!busy} onClick={() => void go("anm")}>{busy === "anm" ? "Setting up your team…" : "See the nurse's desk"}</button>
            </div>
            <p className="mt-3 text-ink-soft">No sign-up. You get a private practice team with invented families, deleted after 48 hours.</p>
            {error && <div className="mt-3"><Banner tone="danger">{error}</Banner></div>}
          </div>
          <Example />
        </section>

        <section className="bg-white py-16">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-3xl font-bold sm:text-4xl">One visit, three people</h2>
            <div className="mt-8 grid gap-8 md:grid-cols-3">
              <div>
                <h3 className="text-2xl font-bold text-brand">The ASHA speaks</h3>
                <p className="mt-2 text-lg">In Hindi or ten other languages. If something important was left out, she is asked, up to three questions, and can answer by voice. With no signal the recording waits on her phone.</p>
              </div>
              <div>
                <h3 className="text-2xl font-bold text-brand">The nurse answers</h3>
                <p className="mt-2 text-lg">Danger signs reach her before the record is even finished. She says she is coming, or sends the family to the health centre. The ASHA sees the reply on her phone.</p>
              </div>
              <div>
                <h3 className="text-2xl font-bold text-brand">The supervisor sees coverage</h3>
                <p className="mt-2 text-lg">Which houses were visited this month, by whom, and which ward has nobody. It is counted from the visits themselves, not reported separately.</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl gap-12 px-4 py-16 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-bold sm:text-4xl">The AI writes. It does not decide.</h2>
            <ul className="mt-6 grid gap-4 text-lg">
              <li><b>No evidence, no entry.</b> If a value cannot be traced to words she said, the column stays empty.</li>
              <li><b>Silence is not “no”.</b> A sign nobody mentioned is marked as not said, never as absent.</li>
              <li><b>Fixed rules raise alerts.</b> They are written down, versioned and run on the server. A model never picks who is in danger.</li>
              <li><b>She has the last word.</b> The record is read back to her and saved only when she says yes.</li>
            </ul>
          </div>
          <div>
            <h2 className="text-3xl font-bold sm:text-4xl">Built on Sarvam</h2>
            <dl className="mt-6 divide-y divide-rule border-y border-rule text-lg">
              {SARVAM.map(([k, v]) => (
                <div key={k} className="grid gap-x-4 py-3 sm:grid-cols-[9rem_1fr]"><dt className="font-bold text-brand">{k}</dt><dd>{v}</dd></div>
              ))}
            </dl>
          </div>
        </section>

        <section className="bg-brand-dark py-14 text-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-4">
            <div>
              <h2 className="text-3xl font-bold">Run it with your own team</h2>
              <p className="mt-2 max-w-xl text-lg">Add your wards, ASHAs and nurse. Each person signs in with a phone number and PIN and sees only what is theirs.</p>
            </div>
            <Link href="/start" className="btn min-h-[60px] bg-white px-6 text-lg text-brand-dark hover:bg-brand-light">Start a team</Link>
          </div>
        </section>
      </main>
      <footer className="mx-auto max-w-6xl px-4 py-8 text-ink-soft">
        <p className="max-w-3xl">Built for the Sarvam Year-End Hackathon. It is not a medical device, and its alert limits have not been clinically validated. Please do not enter real patients&apos; details.</p>
        <a className="mt-2 inline-flex min-h-tap items-center underline" href="https://github.com/harshitashar25/bolti-diary-yearend">Source code on GitHub</a>
      </footer>
    </>
  );
}
