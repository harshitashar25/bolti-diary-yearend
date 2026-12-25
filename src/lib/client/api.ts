"use client";
import type { ExtractedFields, VisitType } from "@/lib/core/types";
import type { Lang } from "@/lib/i18n/langs";

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
    message = code,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown; form?: FormData } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(path, {
      method: init.method ?? (init.body !== undefined || init.form ? "POST" : "GET"),
      body: init.form ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
      headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
      cache: "no-store",
    });
  } catch {
    throw new ApiError("offline", 0, "No internet connection");
  }
  if (r.ok) return r.json() as Promise<T>;
  const j = (await r.json().catch(() => ({}))) as { error?: string; message?: string };
  throw new ApiError(j.error ?? "server_error", r.status, j.message);
}

export function transcribeWav(wav: Blob, lang: Lang) {
  const form = new FormData();
  form.append("audio", wav, "visit.wav");
  form.append("lang", lang);
  return api<{ transcript: string; durationSec: number }>("/api/transcribe", { form });
}

export function extractFields(transcript: string, visitType: VisitType) {
  return api<{ fields: ExtractedFields | null; secondCheck: Record<string, number> | null }>("/api/extract", {
    body: { transcript, visitType },
  });
}
