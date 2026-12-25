"use client";
import { useEffect, useRef } from "react";

/** What the microphone hears. */
export function Waveform({ analyser }: { analyser: AnalyserNode | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const g = c.getContext("2d");
    if (!g) return;
    let raf = 0;
    const buf = analyser ? new Float32Array(analyser.fftSize) : null;
    const draw = () => {
      const w = (c.width = c.clientWidth * 2);
      const h = (c.height = c.clientHeight * 2);
      g.clearRect(0, 0, w, h);
      g.lineWidth = 4;
      g.strokeStyle = "#0b6b57";
      g.beginPath();
      const n = 96;
      for (let i = 0; i < n; i++) {
        let v = 0;
        if (buf && analyser) {
          if (i === 0) analyser.getFloatTimeDomainData(buf);
          v = buf[Math.floor((i / n) * buf.length)] * 2.5;
        }
        const x = (i / (n - 1)) * w;
        const y = h / 2 + Math.max(-1, Math.min(1, v)) * (h / 2 - 4);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      }
      g.stroke();
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [analyser]);
  return <canvas ref={ref} className="h-28 w-full rounded-2xl bg-brand-light" aria-hidden />;
}
