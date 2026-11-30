// Beste tijden per oefening, bewaard op dit apparaat.
// Let op: iPadOS bewaart dit alleen betrouwbaar als de app via het beginscherm-icoon wordt geopend.

const KEY = "gitaar.scores";

function loadAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "{}");
  } catch {
    return {};
  }
}

export function bestTime(id) {
  const entry = loadAll()[id];
  return entry && typeof entry.bestMs === "number" ? entry.bestMs : null;
}

// Slaat de tijd op als het een record is. Geeft true terug bij een nieuw record.
export function recordTime(id, ms, misses) {
  const all = loadAll();
  const previous = all[id]?.bestMs;
  if (typeof previous === "number" && previous <= ms) return false;
  all[id] = { bestMs: ms, misses, date: new Date().toISOString() };
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Opslaan lukt niet: het record telt alleen nu.
  }
  return true;
}

// 12,3 s of 1:05,4
export function formatTime(ms) {
  const tenths = Math.round(ms / 100);
  const seconds = Math.floor(tenths / 10);
  const rest = tenths % 10;
  if (seconds < 60) return `${seconds},${rest} s`;
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")},${rest}`;
}
