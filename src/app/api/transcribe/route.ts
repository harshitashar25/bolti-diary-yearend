export const dynamic = "force-dynamic";
import { HttpError } from "@/lib/server/errors";
import { route } from "@/lib/server/route";
import { meter } from "@/lib/server/usage";
import { transcribe } from "@/lib/server/providers/sarvam";
import { beneficiariesFor } from "@/lib/server/repo/families";
import { isLang } from "@/lib/i18n/langs";
import { wavDurationSec } from "@/lib/audio/wav";

const MAX_BYTES = 1.2 * 1024 * 1024; // 30 s of 16 kHz mono WAV is under 1 MB

export const POST = route("transcribe", { roles: ["asha"], perMin: 30 }, async ({ req, db, user }) => {
  if (Number(req.headers.get("content-length") ?? 0) > MAX_BYTES) throw new HttpError("bad_audio");
  const fd = await req.formData().catch(() => null);
  const audio = fd?.get("audio");
  const lang = fd?.get("lang");
  if (!(audio instanceof File) || audio.size < 100 || audio.size > MAX_BYTES) throw new HttpError("bad_audio");
  if (!isLang(lang)) throw new HttpError("bad_request");
  const head = Buffer.from(await audio.slice(0, 12).arrayBuffer()).toString("latin1");
  if (!head.startsWith("RIFF") || head.slice(8) !== "WAVE") throw new HttpError("bad_audio");
  const durationSec = Math.round(wavDurationSec(audio.size) * 10) / 10;
  if (durationSec > 30.5) throw new HttpError("bad_audio");
  const names = (await beneficiariesFor(db, user.id)).map((b) => b.motherName ?? b.displayName);
  await meter(db, user.orgId);
  return { transcript: await transcribe(audio, lang, names), durationSec };
});
