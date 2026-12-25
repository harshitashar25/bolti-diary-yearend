// Read at request time, so a key added in Railway works after a restart without a rebuild.
const v = (name: string) => process.env[name]?.trim() ?? "";
const n = (name: string, dflt: number) => (Number(v(name)) > 0 ? Number(v(name)) : dflt);

export function getEnv() {
  return {
    sarvamKey: v("SARVAM_API_KEY"),
    sttModel: v("SARVAM_STT_MODEL") || "saaras:v4",
    ttsModel: v("SARVAM_TTS_MODEL") || "bulbul:v3",
    ttsSpeaker: v("SARVAM_TTS_SPEAKER") || "priya",
    orgDailyCalls: n("AI_CALLS_PER_TEAM_PER_DAY", 250),
    totalDailyCalls: n("AI_CALLS_TOTAL_PER_DAY", 3000),
  };
}
