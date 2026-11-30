// Kort bevestigingsgeluid ("ploink") als een noot goed is.
// Hoog en kort, zodat het niet lijkt op een gitaarnoot en de app het kan negeren.

export const PLOINK_MS = 160;

export function ploink(ctx) {
  if (!ctx || ctx.state !== "running") return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(1760, now);
  osc.frequency.exponentialRampToValueAtTime(1180, now + 0.08);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.35, now + 0.005);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + PLOINK_MS / 1000);
  osc.connect(gain).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + PLOINK_MS / 1000 + 0.02);
}
