// Muziektheorie voor de gitaar: snaren, noten en tab-notatie.
// Puur rekenwerk zonder browser-API's, zodat het ook in Node te testen is.

// Standaardstemming, van dik naar dun. Hoofdletter E = dikke E, kleine e = dunne e.
export const STRINGS = [
  { id: "E", name: "dikke E-snaar", midi: 40 },
  { id: "A", name: "A-snaar", midi: 45 },
  { id: "D", name: "D-snaar", midi: 50 },
  { id: "G", name: "G-snaar", midi: 55 },
  { id: "B", name: "B-snaar", midi: 59 },
  { id: "e", name: "dunne e-snaar", midi: 64 },
];

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MAX_FRET = 19;

export function stringById(id) {
  return STRINGS.find((s) => s.id === id);
}

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// Geeft een kommagetal terug: 45.0 is precies A2, 45.3 is A2 iets te hoog.
export function freqToMidi(freq) {
  return 69 + 12 * Math.log2(freq / 440);
}

export function noteName(midi) {
  const m = Math.round(midi);
  return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
}

// Alle plekken (snaar + fret) waar je deze noot kunt spelen.
export function positionsFor(midi, maxFret = 12) {
  const m = Math.round(midi);
  return STRINGS.filter((s) => m - s.midi >= 0 && m - s.midi <= maxFret).map((s) => ({
    string: s.id,
    fret: m - s.midi,
  }));
}

// Eén noot in tab-notatie: snaarletter + fret, bijvoorbeeld "A4" of "e0".
export function parseNote(token) {
  const match = /^([EADGBe])(\d{1,2})$/.exec(token.trim());
  if (!match) throw new Error(`"${token}" snap ik niet. Gebruik snaar + fret, bijvoorbeeld A4 of e0.`);
  const string = stringById(match[1]);
  const fret = Number(match[2]);
  if (fret > MAX_FRET) throw new Error(`Fret ${fret} is te hoog (maximaal ${MAX_FRET}).`);
  return { string: string.id, fret, midi: string.midi + fret };
}

// Eén stap: een losse noot ("A4") of meerdere snaren in één haal ("E0+A2").
export function parseStep(token) {
  const parts = token.trim().split("+").filter((p) => p.length > 0);
  if (parts.length === 0) throw new Error("Lege stap.");
  const notes = parts.map(parseNote);
  const strings = new Set(notes.map((n) => n.string));
  if (strings.size !== notes.length) throw new Error(`In "${token}" staat dezelfde snaar twee keer.`);
  // Van dik naar dun sorteren, zodat de weergave altijd hetzelfde is.
  const order = STRINGS.map((s) => s.id);
  notes.sort((a, b) => order.indexOf(a.string) - order.indexOf(b.string));
  return { token: notes.map((n) => n.string + n.fret).join("+"), notes };
}

// Een hele melodie: stappen gescheiden door spaties of nieuwe regels.
// Een losse | is een maatstreep: alleen voor de weergave.
export function parseMelody(text) {
  const steps = [];
  let barBefore = false;
  for (const token of text.split(/\s+/).filter((t) => t.length > 0)) {
    if (token === "|") {
      barBefore = steps.length > 0;
      continue;
    }
    steps.push({ ...parseStep(token), barBefore });
    barBefore = false;
  }
  if (steps.length === 0) throw new Error("Deze oefening heeft geen noten.");
  return steps;
}

// Korte naam voor in de adresbalk en als sleutel voor de beste tijd.
export function slugify(title) {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// Beschrijving voor op het scherm, bijvoorbeeld "A-snaar, fret 4".
export function describeNote(note) {
  const s = stringById(note.string);
  return note.fret === 0 ? `${s.name}, los` : `${s.name}, fret ${note.fret}`;
}

// Gevoeligheid. "Soepel" rekent ook goed als de vinger op het fretbalkje zit,
// waardoor de noot een fret te hoog of te laag klinkt.
export const LEVELS = {
  streng: {
    label: "Streng",
    uitleg: "De noot moet zuiver en duidelijk klinken.",
    centsTolerance: 30,
    fretTolerance: 0,
    minClarity: 0.92,
    minRms: 0.006, // ~-44 dB
    holdMs: 120,
    onsetRatio: 2.0,
    chordDb: 18,
  },
  normaal: {
    label: "Normaal",
    uitleg: "De goede fret, maar de toon mag een beetje vals of rommelig zijn.",
    centsTolerance: 50,
    fretTolerance: 0,
    minClarity: 0.85,
    minRms: 0.003, // ~-50 dB: de iPad-microfoon is zacht
    holdMs: 80,
    onsetRatio: 1.7,
    chordDb: 14,
  },
  soepel: {
    label: "Soepel",
    uitleg: "Ook goed als je vinger op het fretbalkje zit (een fret ernaast) of de snaar niet netjes klinkt.",
    centsTolerance: 50,
    fretTolerance: 1,
    minClarity: 0.75,
    minRms: 0.002, // ~-54 dB
    holdMs: 50,
    onsetRatio: 1.5,
    chordDb: 10,
  },
};

// Hoeveel halve tonen zit de gemeten toon naast de gevraagde noot?
// Een octaaf ernaast telt niet: dat is op de gitaar echt een andere plek.
export function semitoneDistance(freq, targetMidi) {
  return Math.abs(freqToMidi(freq) - targetMidi);
}

export function matchesNote(freq, targetMidi, level) {
  if (!(freq > 0)) return false;
  return semitoneDistance(freq, targetMidi) <= level.fretTolerance + level.centsTolerance / 100;
}
