// Tiny WebAudio-based SFX: no assets, CC0 beeps.
import { loadMutedPref, saveMutedPref } from "../scenes/SettingsScene";

let ctx: AudioContext | null = null;
let muted = loadMutedPref();

function getCtx(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    } catch {
      return null;
    }
  }
  return ctx;
}

function beep(freq: number, durationMs: number, type: OscillatorType = 'square', gain = 0.08) {
  const c = getCtx();
  if (!c) return;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  g.gain.setValueAtTime(gain, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + durationMs / 1000);
  osc.connect(g).connect(c.destination);
  osc.start();
  osc.stop(c.currentTime + durationMs / 1000);
}

export const Sfx = {
  mute(v: boolean) { muted = v; },
  isMuted() { return muted; },
  click() { beep(520, 60, 'square', 0.05); },
  interact() { beep(660, 80, 'triangle', 0.06); },
  correct() {
    beep(660, 90, 'triangle', 0.06);
    setTimeout(() => beep(880, 140, 'triangle', 0.06), 90);
  },
  wrong() { beep(180, 180, 'sawtooth', 0.05); },
  capture() {
    beep(440, 90, 'sine', 0.06);
    setTimeout(() => beep(660, 90, 'sine', 0.06), 90);
    setTimeout(() => beep(880, 140, 'sine', 0.06), 180);
  },
  levelUp() {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 120, 'triangle', 0.07), i * 90));
  },
  gameOver() {
    [523, 415, 349, 262].forEach((f, i) => setTimeout(() => beep(f, 180, 'triangle', 0.06), i * 130));
  },
};
