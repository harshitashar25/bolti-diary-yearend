// Languages an ASHA can speak and hear in. All are supported by Saaras, Mayura and Bulbul.
export const LANGS = [
  { code: "hi-IN", name: "हिन्दी", en: "Hindi" },
  { code: "bn-IN", name: "বাংলা", en: "Bengali" },
  { code: "mr-IN", name: "मराठी", en: "Marathi" },
  { code: "te-IN", name: "తెలుగు", en: "Telugu" },
  { code: "ta-IN", name: "தமிழ்", en: "Tamil" },
  { code: "gu-IN", name: "ગુજરાતી", en: "Gujarati" },
  { code: "kn-IN", name: "ಕನ್ನಡ", en: "Kannada" },
  { code: "ml-IN", name: "മലയാളം", en: "Malayalam" },
  { code: "od-IN", name: "ଓଡ଼ିଆ", en: "Odia" },
  { code: "pa-IN", name: "ਪੰਜਾਬੀ", en: "Punjabi" },
  { code: "en-IN", name: "English", en: "English" },
] as const;
export type Lang = (typeof LANGS)[number]["code"];
export const LANG_CODES = LANGS.map((l) => l.code) as [Lang, ...Lang[]];
export const isLang = (x: unknown): x is Lang => LANG_CODES.includes(x as Lang);

/**
 * Hindi stays romanised so the Hinglish rules can read it. Every other language is translated to
 * English by Saaras, so one evidence check and one rule set cover all of them.
 */
export function sttMode(lang: Lang): "translit" | "transcribe" | "translate" {
  return lang === "hi-IN" ? "translit" : lang === "en-IN" ? "transcribe" : "translate";
}
