// Kort succes-geluid als een noot goed is: twee oplopende belletjes ("ding-ding").
// Hoog en kort, zodat het niet lijkt op een gitaarnoot en de app het kan negeren
// (de herkenning negeert tonen boven 700 Hz).

const NOTES = [
  { freq: 1318.5, at: 0 }, // E6
  { freq: 1975.5, at: 0.09 }, // B6
];
const RING_S = 0.18;

export const SUCCESS_SOUND_MS = Math.round((NOTES[NOTES.length - 1].at + RING_S) * 1000);

function bell(ctx, freq, start) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.3, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + RING_S);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + RING_S + 0.02);
}

export function successSound(ctx) {
  if (!ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;
  for (const note of NOTES) bell(ctx, note.freq, now + note.at);
}
