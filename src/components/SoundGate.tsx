"use client";
import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/ui";
import { onPlaybackBlocked, retryBlocked } from "@/lib/audio/play";

/** Shown when the browser blocked autoplay. */
export function SoundGate() {
  const t = useT();
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const off = onPlaybackBlocked(setBlocked);
    return () => {
      off();
    };
  }, []);
  if (!blocked) return null;
  return (
    <button
      onClick={() => void retryBlocked()}
      className="btn-primary fixed bottom-6 right-4 z-40 shadow-xl no-print"
    >
      {t("सुनिए", "Tap to hear")}
    </button>
  );
}
