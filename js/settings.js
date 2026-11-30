// Instellingen, bewaard op dit apparaat.

import { LEVELS } from "./music.js";

const KEY = "gitaar.instellingen";
const DEFAULTS = { level: "normaal", chordMode: "soepel", sound: true };

export function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    const settings = { ...DEFAULTS, ...saved };
    if (!LEVELS[settings.level]) settings.level = DEFAULTS.level;
    if (!["soepel", "streng"].includes(settings.chordMode)) settings.chordMode = DEFAULTS.chordMode;
    settings.sound = settings.sound !== false;
    return settings;
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Opslaan lukt niet (bijvoorbeeld privé-venster): de instelling geldt dan alleen nu.
  }
}
