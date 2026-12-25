export const dynamic = "force-dynamic";
import { z } from "zod";
import { createHash } from "node:crypto";
import { route } from "@/lib/server/route";
import { meter } from "@/lib/server/usage";
import { speak, translate } from "@/lib/server/providers/sarvam";
import { getEnv } from "@/lib/server/env";
import { LANG_CODES } from "@/lib/i18n/langs";
import { PHRASES } from "@/lib/i18n/hi";
import { HttpError } from "@/lib/server/errors";

const Body = z.union([
  z.object({ phrase: z.string().max(40), lang: z.enum(LANG_CODES) }),
  z.object({ text: z.string().trim().min(1).max(400), lang: z.enum(LANG_CODES) }),
]);

/** Hindi in; text and speech in the listener's language out. Fixed phrases are cached, personal text never is. */
export const POST = route("speak", { roles: ["asha", "anm"], perMin: 40, body: Body }, async ({ db, user, body }) => {
  const fixed = "phrase" in body;
  const hindi = fixed ? PHRASES[body.phrase] : body.text;
  if (!hindi) throw new HttpError("bad_request");
  const env = getEnv();
  const key = createHash("sha256")
    .update([hindi, body.lang, env.ttsModel, env.ttsSpeaker].join("|"))
    .digest("hex");
  if (fixed) {
    const hit = await db.query<{ text: string; audio: string }>(
      "select text, audio_b64 as audio from speech_cache where key = $1",
      [key],
    );
    if (hit.rows[0]) return hit.rows[0];
  }
  await meter(db, user.orgId, body.lang === "hi-IN" ? 1 : 2);
  const text = await translate(hindi, body.lang);
  const audio = await speak(text, body.lang);
  if (fixed)
    await db.query("insert into speech_cache(key, text, audio_b64) values ($1,$2,$3) on conflict do nothing", [
      key,
      text,
      audio,
    ]);
  return { text, audio };
});
