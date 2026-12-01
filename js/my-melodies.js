// Eigen melodieën: bewaard op dit apparaat, te delen via een link en te kopiëren naar GitHub.

import { parseMelody } from "./music.js";

const KEY = "gitaar.eigen";

export function loadMyMelodies() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(list) ? list.filter((m) => m && m.id && m.titel && m.noten) : [];
  } catch {
    return [];
  }
}

function saveAll(list) {
  localStorage.setItem(KEY, JSON.stringify(list)); // fout laten doorgaan: de gebruiker moet het weten
}

function newId() {
  return "eigen-" + Math.random().toString(36).slice(2, 8);
}

// Slaat op (nieuw of bijgewerkt) en geeft de opgeslagen melodie terug.
export function saveMyMelody(melody) {
  const list = loadMyMelodies();
  const clean = cleanMelody(melody);
  clean.id = melody.id || newId();
  const i = list.findIndex((m) => m.id === clean.id);
  if (i >= 0) list[i] = clean;
  else list.push(clean);
  saveAll(list);
  return clean;
}

export function deleteMyMelody(id) {
  saveAll(loadMyMelodies().filter((m) => m.id !== id));
}

// Alleen de velden die in oefeningen.json horen, netjes opgeschoond.
function cleanMelody(m) {
  const clean = { titel: String(m.titel || "").trim() };
  if (m.artiest && String(m.artiest).trim()) clean.artiest = String(m.artiest).trim();
  if (m.uitleg && String(m.uitleg).trim()) clean.uitleg = String(m.uitleg).trim();
  if (m.timer) clean.timer = true;
  clean.noten = String(m.noten || "").trim().split(/\s+/).join(" ");
  return clean;
}

// Controleert titel en noten; gooit een fout met een begrijpelijke melding.
export function validateMelody(m) {
  if (!String(m.titel || "").trim()) throw new Error("Geef de melodie een titel.");
  return parseMelody(String(m.noten || ""));
}

// Het blok om in oefeningen.json te plakken (met komma, zodat het achter een bestaand blok past).
export function githubBlock(m) {
  const { id, ...fields } = cleanMelody(m);
  const json = JSON.stringify(fields, null, 2)
    .split("\n")
    .map((line) => "  " + line)
    .join("\n");
  return json + ",";
}

// ---------- Delen via een link ----------

function toBase64Url(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(code) {
  const binary = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

export function shareLink(m) {
  const { id, ...fields } = cleanMelody(m);
  const base = location.href.split("#")[0];
  return `${base}#/deel/${toBase64Url(JSON.stringify(fields))}`;
}

// Leest een gedeelde melodie uit het stukje achter #/deel/. Null als de link kapot is.
export function readSharedMelody(code) {
  try {
    const m = JSON.parse(fromBase64Url(code));
    validateMelody(m);
    return cleanMelody(m);
  } catch {
    return null;
  }
}
