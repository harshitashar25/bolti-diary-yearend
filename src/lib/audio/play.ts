"use client";
// One shared AudioContext + one HTMLAudioElement. Pre-generated WAV if present, else speechSynthesis (hi-IN).
import { silentWav } from "./wav";
import { PHRASES } from "@/lib/i18n/hi";
import type { Lang } from "@/lib/i18n/langs";
import { api, ApiError } from "@/lib/client/api";

let ctx: AudioContext | null = null;
let el: HTMLAudioElement | null = null;
let unlocked = false;
const exists = new Map<string, boolean>();
const listeners = new Set<(blocked: boolean) => void>();
let settle: ((ok: boolean) => void) | null = null;
let speechOff = false; // the server has no Sarvam key: stop asking until the page reloads
let lastBlocked: { src?: string; text: string } | null = null;

export function getAudioContext(): AudioContext {
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
  }
  return ctx;
}

function audioEl(): HTMLAudioElement {
  if (!el) {
    el = new Audio();
    el.preload = "auto";
  }
  return el;
}

export function onPlaybackBlocked(fn: (blocked: boolean) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function setBlocked(b: boolean) {
  listeners.forEach((f) => f(b));
}

/** Call on the first user tap (mic / demo clip). */
export async function unlockAudio() {
  if (unlocked) return;
  try {
    const c = getAudioContext();
    await c.resume().catch(() => undefined);
    const a = audioEl();
    const url = URL.createObjectURL(new Blob([silentWav(50)], { type: "audio/wav" }));
    a.src = url;
    await a.play().catch(() => undefined);
    if ("speechSynthesis" in window) {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      window.speechSynthesis.speak(u);
    }
    unlocked = true;
  } catch {
    /* ignore */
  }
}

let manifest: Promise<Set<string>> | null = null;

/** public/audio/manifest.json lists the pre-generated WAVs (written by scripts/make-audio.ts). */
async function hasWav(id: string): Promise<boolean> {
  if (exists.has(id)) return exists.get(id)!;
  if (!manifest) {
    manifest = fetch("/audio/manifest.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((ids: string[]) => new Set(Array.isArray(ids) ? ids : []))
      .catch(() => new Set<string>());
  }
  let ok = (await manifest).has(id);
  if (ok) {
    try {
      const r = await fetch(`/audio/${id}.wav`, { method: "HEAD" });
      ok = r.ok;
    } catch {
      ok = false;
    }
  }
  exists.set(id, ok);
  return ok;
}

function playSrc(src: string): Promise<boolean> {
  settle?.(false);
  return new Promise((resolve) => {
    settle = resolve;
    const a = audioEl();
    a.onended = () => resolve(true);
    a.onerror = () => resolve(false);
    a.src = src;
    a.play().then(
      () => setBlocked(false),
      () => {
        lastBlocked = { src, text: "" };
        setBlocked(true);
        resolve(false);
      },
    );
  });
}

function speak(text: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve(false);
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "hi-IN";
      const v = window.speechSynthesis.getVoices().find((x) => x.lang?.toLowerCase().startsWith("hi"));
      if (v) u.voice = v;
      u.rate = 0.95;
      let done = false;
      const finish = (ok: boolean) => {
        if (!done) {
          done = true;
          resolve(ok);
        }
      };
      u.onend = () => finish(true);
      u.onerror = () => finish(false);
      window.speechSynthesis.speak(u);
      setTimeout(() => finish(true), Math.min(15000, 1500 + text.length * 90));
    } catch {
      resolve(false);
    }
  });
}

export type PlayMode = "wav" | "voice-fallback" | "none";
export interface Spoken {
  mode: PlayMode;
}

/** Hindi text -> spoken in `lang` by Bulbul (translated by Mayura first when needed). */
async function say(
  body: { phrase: string } | { text: string },
  hindi: string,
  lang: Lang,
  onText?: (text: string) => void,
): Promise<Spoken> {
  if (navigator.onLine && !speechOff) {
    try {
      const r = await api<{ text: string; audio: string }>("/api/speak", { body: { ...body, lang } });
      onText?.(r.text); // on screen while it is being said
      const bytes = Uint8Array.from(atob(r.audio), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
      const ok = await playSrc(url);
      return { mode: ok ? "wav" : "none" };
    } catch (e) {
      speechOff = e instanceof ApiError && e.code === "key_not_set";
      /* fall through to the phone's own Hindi voice */
    }
  }
  return { mode: (await speak(hindi)) ? "voice-fallback" : "none" };
}

/** Play a phrase-bank id. Hindi is bundled with the app, so it works with no signal. */
export async function playPhrase(id: string, lang: Lang = "hi-IN", onText?: (text: string) => void): Promise<Spoken> {
  if (lang === "hi-IN" && (await hasWav(id)) && (await playSrc(`/audio/${id}.wav`))) return { mode: "wav" };
  return say({ phrase: id }, PHRASES[id] ?? "", lang, onText);
}

export const playText = (hindi: string, lang: Lang, onText?: (text: string) => void) =>
  say({ text: hindi.slice(0, 400) }, hindi, lang, onText);

export async function retryBlocked() {
  if (lastBlocked?.src) {
    const s = lastBlocked.src;
    lastBlocked = null;
    await playSrc(s);
  }
  setBlocked(false);
}

export function stopAudio() {
  try {
    el?.pause();
    settle?.(false); // whoever was waiting for the sentence to end can move on
    window.speechSynthesis?.cancel();
  } catch {
    /* ignore */
  }
}
