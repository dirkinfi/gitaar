// Een melodie laten horen met een nagebootste gitaartoon (Karplus-Strong: een "geplukte snaar").
// Elke stap duurt even lang; bij twee snaren tegelijk worden ze kort na elkaar aangeslagen, zoals een aanslag.

import { midiToFreq } from "./music.js";

export const STEP_MS = 600;
const STRUM_GAP_S = 0.025;
const RING_S = 1.6;

let ctx = null;
let shared = () => null;
const cache = new Map();

// Op de iPad liever één geluidsverbinding voor microfoon én afspelen:
// een tweede kan de microfoon verstoren.
export function useSharedContext(getContext) {
  shared = getContext;
}

function audioContext() {
  const common = shared();
  if (common && common.state !== "closed") return common;
  if (!ctx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    ctx = new AudioCtx();
  }
  return ctx;
}

// Geluid van één geplukte snaar, één keer berekend per noot.
function pluckBuffer(context, midi) {
  const key = `${context.sampleRate}:${midi}`;
  if (cache.has(key)) return cache.get(key);
  const sr = context.sampleRate;
  const length = Math.round(sr * RING_S);
  const buffer = context.createBuffer(1, length, sr);
  const out = buffer.getChannelData(0);
  const period = Math.max(2, Math.round(sr / midiToFreq(midi)));
  const ring = new Float32Array(period);
  for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
  // Hoge noten sterven sneller uit dan lage, net als bij een echte gitaar.
  const decay = 0.996 - Math.min(0.006, midi / 20000);
  let prev = 0;
  for (let i = 0; i < length; i++) {
    const j = i % period;
    const next = ring[(j + 1) % period];
    const value = decay * 0.5 * (ring[j] + next);
    out[i] = ring[j] * 0.5 + prev * 0.5; // licht filteren: zachtere klank
    prev = ring[j];
    ring[j] = value;
  }
  // Zachte uitloop aan het eind, zodat er geen klik is.
  const fade = Math.round(sr * 0.05);
  for (let i = 0; i < fade; i++) out[length - 1 - i] *= i / fade;
  cache.set(key, buffer);
  return buffer;
}

/**
 * Speelt de stappen af. Geeft een functie terug om te stoppen.
 * @param {Array<{notes:{midi:number}[]}>} steps
 * @param {{onStep?:(i:number)=>void, onEnd?:()=>void, stepMs?:number}} options
 */
export function playMelody(steps, { onStep = () => {}, onEnd = () => {}, stepMs = STEP_MS } = {}) {
  const context = audioContext();
  context.resume();
  const master = context.createGain();
  master.gain.value = 0.5;
  master.connect(context.destination);

  const start = context.currentTime + 0.1;
  const sources = [];
  steps.forEach((step, i) => {
    step.notes.forEach((note, k) => {
      const source = context.createBufferSource();
      source.buffer = pluckBuffer(context, note.midi);
      source.connect(master);
      source.start(start + (i * stepMs) / 1000 + k * STRUM_GAP_S);
      sources.push(source);
    });
  });

  // Meelopen op het scherm.
  const timers = steps.map((_, i) => setTimeout(() => onStep(i), 100 + i * stepMs));
  const endTimer = setTimeout(finish, 100 + steps.length * stepMs + 300);
  let stopped = false;

  function finish() {
    if (stopped) return;
    stopped = true;
    timers.forEach(clearTimeout);
    clearTimeout(endTimer);
    onEnd();
  }

  return function stop() {
    if (stopped) return;
    const now = context.currentTime;
    master.gain.setTargetAtTime(0, now, 0.03);
    sources.forEach((s) => {
      try {
        s.stop(now + 0.2);
      } catch {
        // al gestopt
      }
    });
    finish();
  };
}
