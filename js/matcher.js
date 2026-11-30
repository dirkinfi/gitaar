// Beslist per meetmoment of de gevraagde stap goed gespeeld is.
// Een stap telt pas als goed na een nieuwe aanslag, zodat twee keer dezelfde noot
// ook echt twee keer aangeslagen moet worden.

import { matchesNote } from "./music.js";
import { notesPresent } from "./spectrum.js";

const ONSET_WINDOW_MS = 80;
const ONSET_REFRACTORY_MS = 120;
// Bij twee snaren tegelijk wachten we iets langer, zodat de meting vooral over de
// nieuwe aanslag gaat en niet over de vorige noten die nog naklinken.
const CHORD_MIN_HOLD_MS = 180;

export class Matcher {
  constructor() {
    this.level = null;
    this.chordMode = "soepel"; // "soepel": één van de noten is genoeg, "streng": alle noten
    this.step = null;
    this.history = [];
    this.lastOnset = -Infinity;
    this.armed = true;
    this.lastHitMidi = null;
    this.goodSince = null;
  }

  configure(level, chordMode) {
    this.level = level;
    this.chordMode = chordMode;
  }

  setTarget(step) {
    this.step = step;
    this.goodSince = null;
  }

  get needsSpectrum() {
    return Boolean(this.step && this.step.notes.length > 1);
  }

  // Nieuwe aanslag: het volume springt omhoog ten opzichte van de laatste ~80 ms.
  detectOnset(t, rms) {
    while (this.history.length && t - this.history[0].t > ONSET_WINDOW_MS) this.history.shift();
    const recentMin = this.history.reduce((min, h) => Math.min(min, h.rms), Infinity);
    this.history.push({ t, rms });
    const onset =
      rms >= this.level.minRms &&
      recentMin < Infinity &&
      rms > recentMin * this.level.onsetRatio &&
      t - this.lastOnset > ONSET_REFRACTORY_MS;
    if (onset) this.lastOnset = t;
    return onset;
  }

  // Klinkt er duidelijk een andere noot dan bij de vorige goede stap? (Telt niet bij akkoorden,
  // want daar springt de gemeten toon heen en weer.)
  isOtherNote(heardMidi) {
    if (heardMidi === null || this.lastHitMidi === null) return false;
    return Math.abs(heardMidi - this.lastHitMidi) > this.level.fretTolerance;
  }

  /**
   * @param {{t:number, rms:number, freq:number, clarity:number, spectrum?:Float32Array, sampleRate?:number, fftSize?:number}} frame
   * @returns {{hit:boolean, onset:boolean, present:boolean[]|null}}
   */
  feed(frame) {
    const level = this.level;
    const onset = this.detectOnset(frame.t, frame.rms);
    const loud = frame.rms >= level.minRms;
    const clearNote = loud && frame.freq > 0 && frame.clarity >= level.minClarity;
    const heardMidi = clearNote ? Math.round(69 + 12 * Math.log2(frame.freq / 440)) : null;

    // Weer klaar voor een nieuwe stap na een aanslag, na stilte, of als er een andere noot klinkt.
    if (onset || !loud || this.isOtherNote(heardMidi)) this.armed = true;

    let good = false;
    let present = null;
    if (this.step && loud) {
      const notes = this.step.notes;
      if (notes.length === 1) {
        good = clearNote && matchesNote(frame.freq, notes[0].midi, level);
      } else if (frame.spectrum) {
        present = notesPresent(frame.spectrum, frame.sampleRate, frame.fftSize, notes.map((n) => n.midi), level);
        good = this.chordMode === "streng" ? present.every(Boolean) : present.some(Boolean);
      }
    }

    if (!good) {
      this.goodSince = null;
      return { hit: false, onset, present };
    }
    // Na een nieuwe aanslag opnieuw beginnen met tellen: wat er daarvoor klonk telt niet mee.
    if (this.goodSince === null || onset) this.goodSince = frame.t;
    const holdMs = this.step.notes.length > 1 ? Math.max(level.holdMs, CHORD_MIN_HOLD_MS) : level.holdMs;
    if (this.armed && frame.t - this.goodSince >= holdMs) {
      this.armed = false;
      this.lastHitMidi = this.step.notes.length === 1 ? heardMidi : null;
      this.goodSince = null;
      return { hit: true, onset, present };
    }
    return { hit: false, onset, present };
  }
}
