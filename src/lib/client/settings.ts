"use client";
import { db } from "./db";
import type { Lang } from "@/lib/i18n/langs";

export type SettingKey = "consent" | "lang" | "lastSync";

export async function getSetting<T>(key: SettingKey, fallback: T): Promise<T> {
  const r = await db().settings.get(key);
  return r ? (r.value as T) : fallback;
}
export async function setSetting(key: SettingKey, value: unknown) {
  await db().settings.put({ key, value });
}
export const getLang = () => getSetting<Lang>("lang", "hi-IN");
