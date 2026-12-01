// Draai met: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import FFT from "../vendor/fft.js";
import { LEVELS, matchesNote, midiToFreq, noteName, parseMelody, parseStep, positionsFor } from "../js/music.js";
import { correctOctave, notesPresent } from "../js/spectrum.js";
import { Matcher } from "../js/matcher.js";

const SR = 48000;

test("tab-notatie lezen", () => {
  assert.deepEqual(parseStep("A4").notes, [{ string: "A", fret: 4, midi: 49 }]);
  assert.equal(parseStep("A2+E0").token, "E0+A2");
  assert.equal(parseStep("e0").notes[0].midi, 64);
  assert.equal(parseMelody("A4 A2  A4\nD2").length, 4);
  assert.throws(() => parseStep("X3"));
  assert.throws(() => parseStep("A2+A4"));
});

test("noten en posities", () => {
  assert.equal(noteName(49), "C#3");
  assert.equal(noteName(40), "E2");
  assert.deepEqual(positionsFor(55), [
    { string: "A", fret: 10 },
    { string: "D", fret: 5 },
    { string: "G", fret: 0 },
  ]);
});

test("gevoeligheid bij losse noten", () => {
  const a4 = 49; // A-snaar fret 4
  const { streng, normaal, soepel } = LEVELS;
  assert.ok(matchesNote(midiToFreq(a4), a4, streng));
  assert.ok(!matchesNote(midiToFreq(a4 + 0.4), a4, streng), "40 cent vals is te vals voor Streng");
  assert.ok(matchesNote(midiToFreq(a4 + 0.4), a4, normaal));
  assert.ok(!matchesNote(midiToFreq(a4 + 1), a4, normaal), "fret ernaast telt niet bij Normaal");
  assert.ok(matchesNote(midiToFreq(a4 + 1), a4, soepel), "fret ernaast telt wel bij Soepel");
  assert.ok(!matchesNote(midiToFreq(a4 + 2), a4, soepel), "twee frets ernaast telt nooit");
  assert.ok(!matchesNote(midiToFreq(52 - 12), 52, soepel), "losse E is geen D-snaar fret 2 (octaaf lager)");
});

// Een geplukte snaar nabootsen: grondtoon plus boventonen.
function pluck(midis, seconds = 0.4, amp = 0.3) {
  const n = Math.round(seconds * SR);
  const out = new Float32Array(n);
  for (const midi of midis) {
    const f = midiToFreq(midi);
    for (let h = 1; h <= 6; h++) {
      const a = amp / (h * 1.3);
      for (let i = 0; i < n; i++) out[i] += a * Math.sin((2 * Math.PI * f * h * i) / SR) * Math.exp(-i / SR / 0.8);
    }
  }
  return out;
}

// Zoals AnalyserNode.getFloatFrequencyData: Blackman-venster, dB-waarden.
function spectrumDb(signal, size = 8192) {
  const fft = new FFT(size);
  const input = new Array(size).fill(0);
  for (let i = 0; i < size && i < signal.length; i++) {
    const w = 0.42 - 0.5 * Math.cos((2 * Math.PI * i) / size) + 0.08 * Math.cos((4 * Math.PI * i) / size);
    input[i] = signal[i] * w + (Math.random() - 0.5) * 1e-4;
  }
  const out = fft.createComplexArray();
  fft.realTransform(out, input);
  const db = new Float32Array(size / 2);
  for (let k = 0; k < size / 2; k++) {
    const mag = Math.hypot(out[2 * k], out[2 * k + 1]) / size;
    db[k] = 20 * Math.log10(mag + 1e-12);
  }
  return db;
}

test("dubbelgrepen herkennen", () => {
  const powerchord = [40, 47]; // E0+A2
  const both = notesPresent(spectrumDb(pluck(powerchord)), SR, 8192, powerchord, LEVELS.normaal);
  assert.deepEqual(both, [true, true]);

  const onlyLow = notesPresent(spectrumDb(pluck([40])), SR, 8192, powerchord, LEVELS.normaal);
  assert.deepEqual(onlyLow, [true, false], "alleen de E klinkt");

  const gotta = [55, 62]; // G0+B3
  assert.deepEqual(notesPresent(spectrumDb(pluck(gotta)), SR, 8192, gotta, LEVELS.streng), [true, true]);
  assert.deepEqual(notesPresent(spectrumDb(pluck([57, 64])), SR, 8192, gotta, LEVELS.streng), [false, false]);
});

// Meetmomenten nabootsen: elke 16 ms een frame.
let t = 0; // doorlopende klok over alle tests heen
function frames(parts) {
  const list = [];
  for (const { ms, rms, midi = 0, clarity = 0.97 } of parts) {
    for (let i = 0; i < ms / 16; i++) {
      const decay = rms * Math.exp(-(i * 16) / 800);
      list.push({ t: (t += 16), rms: decay, freq: midi ? midiToFreq(midi) : 0, clarity: midi ? clarity : 0.2 });
    }
  }
  return list;
}

function countHits(matcher, list) {
  return list.reduce((n, f) => n + (matcher.feed(f).hit ? 1 : 0), 0);
}

test("twee keer dezelfde noot vraagt twee aanslagen", () => {
  const m = new Matcher();
  m.configure(LEVELS.normaal, "soepel");
  m.setTarget(parseStep("A4"));
  // Eén lange aanslag: maar één keer goed, ook al blijft de noot klinken.
  assert.equal(countHits(m, frames([{ ms: 100, rms: 0.0001 }, { ms: 1500, rms: 0.1, midi: 49 }])), 1);
  // Nog een aanslag: weer goed.
  assert.equal(countHits(m, frames([{ ms: 500, rms: 0.1, midi: 49 }])), 1);
});

test("verkeerde noot telt niet, ook niet als hij lang klinkt", () => {
  const m = new Matcher();
  m.configure(LEVELS.normaal, "soepel");
  m.setTarget(parseStep("A4"));
  assert.equal(countHits(m, frames([{ ms: 100, rms: 0.0001 }, { ms: 800, rms: 0.1, midi: 47 }])), 0);
});

test("te onduidelijk telt niet bij Streng, wel bij Soepel", () => {
  const blurry = frames([{ ms: 100, rms: 0.0001 }, { ms: 600, rms: 0.1, midi: 50, clarity: 0.8 }]);
  const strict = new Matcher();
  strict.configure(LEVELS.streng, "soepel");
  strict.setTarget(parseStep("D0"));
  assert.equal(countHits(strict, blurry), 0);
  const easy = new Matcher();
  easy.configure(LEVELS.soepel, "soepel");
  easy.setTarget(parseStep("D0"));
  assert.equal(countHits(easy, blurry), 1);
});

// Zoals de iPad-microfoon: de grondtoon van lage noten komt nauwelijks door.
function weakFundamental(midi) {
  const f = midiToFreq(midi);
  const n = 8192;
  const out = new Float32Array(n);
  for (let h = 1; h <= 6; h++) {
    const a = h === 1 && f < 200 ? 0.002 : 0.3 / h;
    for (let i = 0; i < n; i++) out[i] += a * Math.sin((2 * Math.PI * f * h * i) / SR);
  }
  for (let i = 0; i < n; i++) out[i] += (Math.random() - 0.5) * 2e-3;
  return out;
}

test("octaaffouten herstellen", () => {
  const fix = (played, measured) => Math.round(correctOctave(spectrumDb(weakFundamental(played)), SR, 8192, measured));
  assert.equal(fix(52, 40), 52, "D-snaar fret 2 te laag gemeten wordt hersteld");
  assert.equal(fix(52, 64), 52, "D-snaar fret 2 te hoog gemeten wordt hersteld");
  assert.equal(fix(52, 52), 52);
  assert.equal(fix(40, 40), 40, "lage E blijft lage E, ook met zwakke grondtoon");
  assert.equal(fix(40, 52), 40, "lage E te hoog gemeten wordt hersteld");
  assert.equal(fix(64, 64), 64, "hoge e blijft hoge e");
  assert.equal(fix(45, 45), 45);
  assert.equal(fix(49, 49), 49);
  assert.equal(fix(40, 28), 40, "lager dan de dikke E bestaat niet op de gitaar");
});

test("meetrillende dikke E-snaar bij de losse dunne e", () => {
  // Dunne e (E4) hard, dikke E (E2) zachtjes mee (30 dB zachter).
  const n = 8192;
  const sig = new Float32Array(n);
  const add = (midi, amp) => {
    const f = midiToFreq(midi);
    for (let h = 1; h <= 6; h++) for (let i = 0; i < n; i++) sig[i] += (amp / h) * Math.sin((2 * Math.PI * f * h * i) / SR);
  };
  add(64, 0.3);
  add(40, 0.01);
  for (let i = 0; i < n; i++) sig[i] += (Math.random() - 0.5) * 2e-3;
  assert.equal(Math.round(correctOctave(spectrumDb(sig), SR, 8192, 40)), 64);
  assert.equal(Math.round(correctOctave(spectrumDb(sig), SR, 8192, 52)), 64);
  assert.equal(Math.round(correctOctave(spectrumDb(sig), SR, 8192, 64)), 64);
});

test("fout gespeelde noot telt als één fout, naklinkende vorige noot niet", () => {
  const m = new Matcher();
  m.configure(LEVELS.normaal, "soepel");
  m.setTarget(parseStep("A4"));
  const count = (list) =>
    list.reduce((acc, f) => {
      const r = m.feed(f);
      return { hits: acc.hits + (r.hit ? 1 : 0), misses: acc.misses + (r.miss ? 1 : 0) };
    }, { hits: 0, misses: 0 });
  assert.deepEqual(count(frames([{ ms: 100, rms: 0.0001 }, { ms: 600, rms: 0.1, midi: 49 }])), { hits: 1, misses: 0 });
  // Volgende stap is A2, maar A4 klinkt nog na: geen fout.
  m.setTarget(parseStep("A2"));
  assert.deepEqual(count(frames([{ ms: 400, rms: 0.02, midi: 49 }])), { hits: 0, misses: 0 });
  // Nu een verkeerde aanslag (D2): één fout, ook al klinkt hij lang.
  assert.deepEqual(count(frames([{ ms: 100, rms: 0.0001 }, { ms: 800, rms: 0.1, midi: 52 }])), { hits: 0, misses: 1 });
  // En dan de goede.
  assert.deepEqual(count(frames([{ ms: 100, rms: 0.0001 }, { ms: 400, rms: 0.1, midi: 47 }])), { hits: 1, misses: 0 });
});

test("eigen ploink telt niet als aanslag of fout", () => {
  const m = new Matcher();
  m.configure(LEVELS.normaal, "soepel");
  m.setTarget(parseStep("A4"));
  let hits = 0;
  let misses = 0;
  const feed = (list) => list.forEach((f) => {
    const r = m.feed(f);
    if (r.hit) {
      hits++;
      m.muteUntil(f.t + 200);
      m.setTarget(parseStep("A4")); // volgende stap is dezelfde noot
    }
    if (r.miss) misses++;
  });
  feed(frames([{ ms: 100, rms: 0.0001 }, { ms: 100, rms: 0.05, midi: 49 }]));
  assert.equal(hits, 1);
  // Ploink: hard en hoog, terwijl de A4 nog naklinkt. Geen extra goed, geen fout.
  feed(frames([{ ms: 160, rms: 0.3, midi: 90 }, { ms: 600, rms: 0.02, midi: 49 }]));
  assert.equal(hits, 1, "na ploink");
  assert.equal(misses, 0);
  // Opnieuw aanslaan: wel goed.
  feed(frames([{ ms: 100, rms: 0.0001 }, { ms: 300, rms: 0.05, midi: 49 }]));
  assert.equal(hits, 2);
});

test("eigen melodieën: bewaren, GitHub-blok en deellink", async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  globalThis.location = { href: "https://dirkinfi.github.io/gitaar/#/nieuw" };
  const mm = await import("../js/my-melodies.js");

  const a = mm.saveMyMelody({ titel: " Smoke ", noten: "D0  D3 D5 |\nD0 D3 D6 D5", timer: true, artiest: "" });
  mm.saveMyMelody({ titel: "Tweede", noten: "A4 A2" });
  assert.equal(mm.loadMyMelodies().length, 2, "meerdere melodieën");
  assert.equal(a.titel, "Smoke");
  assert.equal(a.noten, "D0 D3 D5 | D0 D3 D6 D5");
  mm.saveMyMelody({ ...a, titel: "Smoke on the Water" });
  assert.equal(mm.loadMyMelodies().length, 2, "bijwerken maakt geen nieuwe");

  const block = mm.githubBlock({ ...a, titel: "Smoke on the Water" });
  assert.deepEqual(JSON.parse(block.replace(/,$/, "")), { titel: "Smoke on the Water", timer: true, noten: "D0 D3 D5 | D0 D3 D6 D5" });

  const link = mm.shareLink({ titel: "Één & twee", noten: "E0+A2 e3" });
  assert.ok(link.startsWith("https://dirkinfi.github.io/gitaar/#/deel/"));
  assert.deepEqual(mm.readSharedMelody(link.split("#/deel/")[1]), { titel: "Één & twee", noten: "E0+A2 e3" });
  assert.equal(mm.readSharedMelody("kapot!!"), null);

  mm.deleteMyMelody(a.id);
  assert.equal(mm.loadMyMelodies().length, 1);
  assert.throws(() => mm.validateMelody({ titel: "", noten: "A4" }), /titel/);
  assert.throws(() => mm.validateMelody({ titel: "x", noten: "A4 X3" }), /X3/);
});
