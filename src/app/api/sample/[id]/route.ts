export const dynamic = "force-dynamic";
import { route } from "@/lib/server/route";
import { meter } from "@/lib/server/usage";
import { speak } from "@/lib/server/providers/sarvam";
import { getEnv } from "@/lib/server/env";
import { HttpError } from "@/lib/server/errors";
import { SAMPLES } from "@/lib/core/samples";

/** A spoken sample note, made once by Bulbul from an invented script. The phone then treats it like any recording. */
export const GET = route("sample", { roles: ["asha"], perMin: 20 }, async ({ db, user, params }) => {
  const s = SAMPLES.find((x) => x.id === params.id);
  if (!s) throw new HttpError("not_found");
  const key = `sample:${s.id}:${getEnv().ttsModel}:${s.script.length}`;
  const hit = await db.query<{ audio: string }>("select audio_b64 as audio from speech_cache where key = $1", [key]);
  let audio = hit.rows[0]?.audio;
  if (!audio) {
    await meter(db, user.orgId);
    audio = await speak(s.script, s.lang);
    await db.query("insert into speech_cache(key, text, audio_b64) values ($1,$2,$3) on conflict do nothing", [
      key,
      s.script,
      audio,
    ]);
  }
  return new Response(new Uint8Array(Buffer.from(audio, "base64")), {
    headers: { "content-type": "audio/wav", "cache-control": "private, max-age=86400" },
  });
});
