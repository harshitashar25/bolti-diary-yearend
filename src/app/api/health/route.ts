export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { getEnv } from "@/lib/server/env";
import pkg from "../../../../package.json";

/** Railway's health check: 503 until the database answers and migrations have run. */
export async function GET() {
  let database = false;
  try {
    await (await getDb()).query("select 1", []);
    database = true;
  } catch (e) {
    console.error(JSON.stringify({ event: "health_db_failed", code: (e as { code?: string }).code ?? null }));
  }
  return NextResponse.json(
    { ok: database, version: pkg.version, database, sarvam: !!getEnv().sarvamKey },
    { status: database ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
