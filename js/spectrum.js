// Herkennen of meerdere noten tegelijk klinken (dubbelgreep of powerchord).
// We kijken in het frequentiespectrum of de boventonen van elke noot er boven de ruis uit steken.

import { midiToFreq } from "./music.js";

const HARMONICS = 4;
const OTHER_HARMONICS = 6;

function median(values) {
  const sorted = Float32Array.from(values).sort();
  return sorted[Math.floor(sorted.length / 2)];
}

function binOf(freq, binHz) {
  return Math.round(freq / binHz);
}

// Hoogste waarde (in dB) rond een frequentie, binnen ongeveer een derde halve toon.
function peakNear(spectrumDb, freq, binHz) {
  const low = Math.max(0, Math.floor((freq * Math.pow(2, -0.35 / 12)) / binHz) - 1);
  const high = Math.min(spectrumDb.length - 1, Math.ceil((freq * Math.pow(2, 0.35 / 12)) / binHz) + 1);
  let best = -Infinity;
  for (let i = low; i <= high; i++) best = Math.max(best, spectrumDb[i]);
  return best;
}

function closeInPitch(a, b, semitones) {
  return Math.abs(12 * Math.log2(a / b)) < semitones;
}

// Hoe sterk steekt deze noot boven de ruis uit (in dB)?
// Boventonen die samenvallen met boventonen van de andere noten tellen niet mee,
// anders zou één noot de andere "verraden".
function noteStrength(spectrumDb, binHz, floorDb, midi, otherMidis) {
  const f0 = midiToFreq(midi);
  const others = otherMidis.flatMap((m) =>
    Array.from({ length: OTHER_HARMONICS }, (_, i) => midiToFreq(m) * (i + 1)),
  );
  const own = [];
  let shared = -Infinity;
  for (let h = 1; h <= HARMONICS; h++) {
    const f = f0 * h;
    if (f / binHz >= spectrumDb.length - 2) break;
    const strength = peakNear(spectrumDb, f, binHz) - floorDb;
    if (others.some((o) => closeInPitch(o, f, 0.6))) shared = Math.max(shared, strength);
    else own.push(strength);
  }
  // Minstens twee eigen boventonen moeten klinken: één losse piek kan toevallig
  // een boventoon van een heel andere noot zijn.
  own.sort((a, b) => b - a);
  if (own.length >= 2) return own[1];
  if (own.length === 1) return own[0];
  // Als alle boventonen gedeeld zijn (bijvoorbeeld twee keer dezelfde noot), dan maar die gebruiken.
  return shared;
}

/**
 * Welke van de gevraagde noten klinken er?
 * @param {Float32Array} spectrumDb uitvoer van AnalyserNode.getFloatFrequencyData
 * @param {number} sampleRate
 * @param {number} fftSize
 * @param {number[]} midis de noten van de stap
 * @param {object} level gevoeligheid uit LEVELS
 * @returns {boolean[]} per noot: klinkt hij?
 */
export function notesPresent(spectrumDb, sampleRate, fftSize, midis, level) {
  const binHz = sampleRate / fftSize;
  const band = spectrumDb.subarray(binOf(60, binHz), binOf(2000, binHz));
  // De "ruisvloer": het middelste niveau, maar nooit meer dan 45 dB onder de sterkste toon.
  // Zo telt de uitloop van een harde noot niet mee als tweede noot.
  const floorDb = Math.max(median(band), Math.max(...band) - 45);
  return midis.map((midi) => {
    const others = midis.filter((m) => m !== midi);
    const candidates = [midi];
    for (let d = 1; d <= level.fretTolerance; d++) candidates.push(midi - d, midi + d);
    const strength = Math.max(...candidates.map((m) => noteStrength(spectrumDb, binHz, floorDb, m, others)));
    return strength >= level.chordDb;
  });
}
