// Herkennen of meerdere noten tegelijk klinken (dubbelgreep of powerchord).
// We kijken in het frequentiespectrum of de boventonen van elke noot er boven de ruis uit steken.

import { midiToFreq } from "./music.js";

const HARMONICS = 4;
const OTHER_HARMONICS = 6;

// Middelste waarde. NaN (Safari geeft dat soms) telt niet mee.
function median(values) {
  const sorted = Float32Array.from(values).filter((v) => !Number.isNaN(v)).sort();
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : -Infinity;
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

// De "ruisvloer": het middelste niveau, maar nooit meer dan 45 dB onder de sterkste toon.
// Zo telt de uitloop van een harde noot niet mee als tweede noot.
function noiseFloor(spectrumDb, binHz) {
  const band = spectrumDb.subarray(binOf(60, binHz), binOf(2000, binHz));
  let max = -Infinity;
  for (let i = 0; i < band.length; i++) if (band[i] > max) max = band[i];
  return Math.max(median(band), max - 45);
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
  const floorDb = noiseFloor(spectrumDb, binHz);
  return midis.map((midi) => {
    const others = midis.filter((m) => m !== midi);
    const candidates = [midi];
    for (let d = 1; d <= level.fretTolerance; d++) candidates.push(midi - d, midi + d);
    const strength = Math.max(...candidates.map((m) => noteStrength(spectrumDb, binHz, floorDb, m, others)));
    return strength >= level.chordDb;
  });
}

// ---------- Octaaffouten herstellen ----------
// Toonherkenning zit soms een of twee octaven naast de echte noot. Twee oorzaken:
// - de iPad-microfoon pikt lage tonen slecht op, zodat de grondtoon bijna ontbreekt;
// - een andere snaar trilt zachtjes mee (bij de dunne e-snaar trilt de dikke E-snaar mee).
// Het verschil zie je aan de oneven boventonen (1e, 3e, 5e): die heeft alleen de lage noot.
// Een E4 (330 Hz) heeft geen energie bij 82 of 247 Hz, een E2 wel. Zachtjes meetrillen
// telt niet: de oneven boventonen moeten in de buurt komen van de sterkste toon.

const LOWEST_GUITAR_MIDI = 40;
const HIGHEST_GUITAR_MIDI = 64 + 19;
const ODD_HARMONIC_DB = 12; // boven de ruis
const ODD_HARMONIC_MAX_BELOW_PEAK_DB = 22; // en niet veel zachter dan de sterkste toon

function strongestPeak(spectrumDb, binHz) {
  const band = spectrumDb.subarray(Math.round(60 / binHz), Math.round(2000 / binHz));
  let max = -Infinity;
  for (let i = 0; i < band.length; i++) if (band[i] > max) max = band[i];
  return max;
}

function oddHarmonicsSound(spectrumDb, binHz, floorDb, peakDb, midi) {
  const f0 = midiToFreq(midi);
  const strongest = Math.max(...[1, 3, 5].map((h) => peakNear(spectrumDb, f0 * h, binHz)));
  return strongest - floorDb >= ODD_HARMONIC_DB && peakDb - strongest <= ODD_HARMONIC_MAX_BELOW_PEAK_DB;
}

/**
 * Geeft de toonhoogte terug, zo nodig een of twee octaven verschoven.
 * @param {number} midi gemeten toonhoogte als (komma)getal
 * @returns {number}
 */
export function correctOctave(spectrumDb, sampleRate, fftSize, midi) {
  const binHz = sampleRate / fftSize;
  const floorDb = noiseFloor(spectrumDb, binHz);
  const peakDb = strongestPeak(spectrumDb, binHz);
  const sounds = (m) => oddHarmonicsSound(spectrumDb, binHz, floorDb, peakDb, m);
  let result = midi;
  // Geen bruikbaar spectrum (bijvoorbeeld alleen -Infinity, zoals Safari soms geeft): niets verschuiven.
  if (!Number.isFinite(floorDb) || !Number.isFinite(peakDb) || !Number.isFinite(midi)) {
    while (Number.isFinite(result) && Math.round(result) < LOWEST_GUITAR_MIDI) result += 12;
    return result;
  }
  // Lager dan de dikke E-snaar kan niet: dan zit de herkenning er zeker een octaaf naast.
  while (Math.round(result) < LOWEST_GUITAR_MIDI) result += 12;
  // Te laag gemeten: van de gemeten noot klinken de oneven boventonen niet (genoeg).
  for (let i = 0; i < 2 && !sounds(Math.round(result)) && Math.round(result) + 12 <= HIGHEST_GUITAR_MIDI; i++) {
    result += 12;
  }
  if (result !== midi) return result;
  // Te hoog gemeten: de noot een octaaf lager klinkt wel echt.
  if (Math.round(midi) - 12 >= LOWEST_GUITAR_MIDI && sounds(Math.round(midi) - 12)) return midi - 12;
  return midi;
}
