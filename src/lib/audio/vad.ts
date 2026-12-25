// Energy VAD on 50 ms frames (pure).
import type { AudioMetrics } from "./quality";

export const FRAME_MS = 50;

export function rms(x: Float32Array | number[], start = 0, end = x.length): number {
  let s = 0;
  const n = Math.max(1, end - start);
  for (let i = start; i < end; i++) s += x[i] * x[i];
  return Math.sqrt(s / n);
}

/**
 * Frames louder than this are speech. The noise floor is the quietest tenth of everything heard so far, so it does
 * not matter whether she waits before talking or starts at once.
 */
export function vadThreshold(frames: number[]): number {
  if (!frames.length) return 0.01;
  const s = [...frames].sort((x, y) => x - y);
  const floor = s[Math.floor((s.length - 1) * 0.1)];
  const loud = s[Math.floor((s.length - 1) * 0.9)];
  return Math.max(0.01, Math.min(3 * floor, Math.max(1.5 * floor, 0.5 * loud)));
}

/** Auto-stop: 2 s of silence after at least 1 s of speech, 12 s with no speech at all, or maxSec. */
export class VadTracker {
  private frames: number[] = [];
  speechFrames = 0;
  silentRun = 0;
  constructor(
    private silenceStopSec = 2,
    private minSpeechSec = 1,
    private maxSec = 90,
    private noSpeechSec = 12,
  ) {}
  /** returns "stop" when recording should end */
  push(frameRms: number): "continue" | "stop" {
    this.frames.push(frameRms);
    const threshold = vadThreshold(this.frames);
    this.speechFrames = this.frames.filter((r) => r >= threshold).length;
    this.silentRun = this.frames.length - 1 - this.frames.findLastIndex((r) => r >= threshold);
    const f = 1000 / FRAME_MS;
    if (this.frames.length >= this.maxSec * f) return "stop";
    if (this.speechFrames >= this.minSpeechSec * f && this.silentRun >= this.silenceStopSec * f)
      return "stop";
    if (this.speechFrames < this.minSpeechSec * f && this.frames.length >= this.noSpeechSec * f) return "stop";
    return "continue";
  }
}

/** Metrics over decoded mono PCM. */
export function analysePcm(pcm: Float32Array, sampleRate: number): AudioMetrics {
  const fl = Math.max(1, Math.round((sampleRate * FRAME_MS) / 1000));
  const frames: number[] = [];
  for (let i = 0; i + fl <= pcm.length; i += fl) frames.push(rms(pcm, i, i + fl));
  const th = vadThreshold(frames);
  const speech = frames.filter((r) => r >= th);
  let clipped = 0;
  for (let i = 0; i < pcm.length; i++) if (Math.abs(pcm[i]) > 0.98) clipped++;
  return {
    durationSec: pcm.length / sampleRate,
    speechSec: (speech.length * FRAME_MS) / 1000,
    meanRms: speech.length ? speech.reduce((a, b) => a + b, 0) / speech.length : 0,
    clipRatio: pcm.length ? clipped / pcm.length : 0,
  };
}
