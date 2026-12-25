"use client";
import { useEffect } from "react";
import { unlockAudio } from "@/lib/audio/play";
import { SoundGate } from "@/components/SoundGate";
import { SessionProvider } from "@/lib/client/session";
import { UiProvider } from "@/lib/i18n/ui";

export default function Providers({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    const unlock = () => void unlockAudio();
    window.addEventListener("pointerdown", unlock, { once: true });
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    return () => window.removeEventListener("pointerdown", unlock);
  }, []);
  return (
    <UiProvider>
      <SessionProvider>
        {children}
        <SoundGate />
      </SessionProvider>
    </UiProvider>
  );
}
