"use client";
// Screen language: Hindi or English. The language an ASHA speaks is separate (see langs.ts).
import { createContext, useCallback, useContext, useEffect, useState } from "react";

type Ui = "hi" | "en";
const C = createContext<{ ui: Ui; setUi: (u: Ui) => void }>({ ui: "en", setUi: () => undefined });

export function UiProvider({ children }: { children: React.ReactNode }) {
  const [ui, set] = useState<Ui>("en");
  useEffect(() => {
    const saved = localStorage.getItem("bolti-ui");
    set(saved === "hi" || saved === "en" ? saved : navigator.language.startsWith("hi") ? "hi" : "en");
  }, []);
  useEffect(() => void (document.documentElement.lang = ui), [ui]);
  const setUi = useCallback((u: Ui) => {
    localStorage.setItem("bolti-ui", u);
    set(u);
  }, []);
  return <C.Provider value={{ ui, setUi }}>{children}</C.Provider>;
}

export const useUi = () => useContext(C);
/** t("हिन्दी", "English") */
export function useT() {
  const { ui } = useUi();
  return useCallback((hi: string, en: string) => (ui === "hi" ? hi : en), [ui]);
}

export function UiToggle({ className = "" }: { className?: string }) {
  const { ui, setUi } = useUi();
  return (
    <button
      className={`min-h-tap min-w-tap px-2 font-semibold ${className}`}
      onClick={() => setUi(ui === "hi" ? "en" : "hi")}
      lang={ui === "hi" ? "en" : "hi"}
      aria-label={ui === "hi" ? "Show the screens in English" : "स्क्रीन हिन्दी में दिखाएँ"}
    >
      {ui === "hi" ? "English" : "हिन्दी"}
    </button>
  );
}
