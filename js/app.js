import { LEVELS } from "./music.js";
import { Listener } from "./listener.js";
import { Matcher } from "./matcher.js";
import { loadSettings, saveSettings } from "./settings.js";
import { createListenTest } from "./listen-test.js";
import { createPractice, loadExercises } from "./practice.js";
import { bestTime, formatTime } from "./scores.js";
import { SUCCESS_SOUND_MS, successSound } from "./sound.js";
import { useSharedContext } from "./player.js";
import { createEditor } from "./editor.js";
import { loadMyMelodies, readSharedMelody } from "./my-melodies.js";
import { parseMelody } from "./music.js";

const $ = (id) => document.getElementById(id);
const settings = loadSettings();
const matcher = new Matcher();
const listenTest = createListenTest({ matcher, settings, status: () => listener.status() });
const practice = createPractice({ matcher, onDone: () => (location.hash = "#/") });

let repoExercises = []; // uit oefeningen.json
let activeScreen = null; // het scherm dat de metingen krijgt

// Oefeningen uit de repo plus de eigen melodieën op dit apparaat.
function allExercises() {
  const mine = [];
  for (const m of loadMyMelodies()) {
    try {
      mine.push({ ...m, local: true, steps: parseMelody(m.noten) });
    } catch {
      // Kapotte eigen melodie overslaan; via Bewerken is hij niet meer te bereiken, maar dat kan alleen
      // gebeuren als de opslag met de hand is aangepast.
    }
  }
  return [...repoExercises, ...mine];
}

function startMicDuringTap() {
  // Meteen de microfoon vragen, nu er toch getikt wordt (iPadOS wil dat).
  if (!listener.running) listener.start().then(route).catch(() => {});
}

const editor = createEditor({
  onChange: () => {},
  onPractice: (id) => {
    startMicDuringTap();
    location.hash = `#/oefening/${id}`;
  },
  onClose: () => (location.hash = "#/"),
});

// ---------- Microfoon ----------

const listener = new Listener((frame) => {
  const result = matcher.feed(frame);
  if (result.hit && settings.sound) {
    successSound(listener.ctx);
    matcher.muteUntil(frame.t + SUCCESS_SOUND_MS + 40);
  }
  activeScreen?.onFrame(frame, result);
});
listener.wantSpectrum = () => matcher.needsSpectrum;
useSharedContext(() => listener.ctx);

async function startListening() {
  const error = $("start-error");
  error.hidden = true;
  try {
    await listener.start();
    route();
  } catch (e) {
    error.textContent =
      e.name === "NotAllowedError"
        ? "De app mag de microfoon niet gebruiken. Zet het aan via Instellingen › Safari › Microfoon en probeer opnieuw."
        : `Het luisteren lukt niet: ${e.message}`;
    error.hidden = false;
  }
}

$("start").addEventListener("click", startListening);

// ---------- Beginscherm ----------

function renderHome() {
  $("exercise-list").replaceChildren(
    ...allExercises().map((ex) => {
      const card = document.createElement("div");
      card.className = "exercise-card";
      const link = document.createElement("a");
      link.className = "exercise-link";
      link.href = `#/oefening/${ex.id}`;
      const best = ex.timer ? bestTime(ex.id) : null;
      link.innerHTML = `
        <div class="exercise-title"></div>
        <div class="exercise-meta muted"></div>
        <div class="exercise-badges"></div>`;
      link.querySelector(".exercise-title").textContent = ex.titel;
      link.querySelector(".exercise-meta").textContent = [ex.artiest, ex.uitleg].filter(Boolean).join(" · ");
      const badges = [`${ex.steps.length} noten`];
      if (ex.steps.some((s) => s.notes.length > 1)) badges.push("twee snaren");
      if (ex.timer) badges.push(best === null ? "⏱ timer" : `⏱ record ${formatTime(best)}`);
      if (ex.local) badges.push("📱 op dit apparaat");
      link.querySelector(".exercise-badges").replaceChildren(
        ...badges.map((b) => {
          const span = document.createElement("span");
          span.className = "badge";
          span.textContent = b;
          return span;
        }),
      );
      link.addEventListener("click", startMicDuringTap);
      card.append(link);
      if (ex.local) {
        const edit = document.createElement("a");
        edit.className = "edit-link";
        edit.href = `#/bewerk/${ex.id}`;
        edit.setAttribute("aria-label", `${ex.titel} bewerken`);
        edit.textContent = "✎";
        card.append(edit);
      }
      return card;
    }),
  );
}

// ---------- Schermen wisselen ----------

const SCREENS = ["start-screen", "home-screen", "practice-screen", "listen-screen", "editor-screen"];

function showScreen(id, subtitle) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  $("subtitle").textContent = subtitle;
  $("back").hidden = id === "home-screen";
}

function route() {
  const hash = location.hash || "#/";
  practice.hide();
  editor.hide();
  activeScreen = null;

  const needsMic = hash.startsWith("#/oefening/") || hash === "#/luistertest";
  if (needsMic && !listener.running) {
    showScreen("start-screen", "");
    return;
  }

  if (hash === "#/nieuw") {
    showScreen("editor-screen", "Eigen melodie");
    editor.show(null);
    return;
  }
  if (hash.startsWith("#/bewerk/")) {
    const m = loadMyMelodies().find((x) => x.id === hash.slice("#/bewerk/".length));
    if (m) {
      showScreen("editor-screen", "Eigen melodie");
      editor.show(m);
      return;
    }
  }
  if (hash.startsWith("#/deel/")) {
    const m = readSharedMelody(hash.slice("#/deel/".length));
    if (m) {
      showScreen("editor-screen", "Gedeelde melodie");
      editor.show(m, { shared: true });
      return;
    }
  }
  if (hash.startsWith("#/oefening/")) {
    const ex = allExercises().find((e) => e.id === hash.slice("#/oefening/".length));
    if (ex) {
      showScreen("practice-screen", "");
      practice.show(ex);
      activeScreen = practice;
      return;
    }
  }
  if (hash === "#/luistertest") {
    showScreen("listen-screen", "Luistertest");
    listenTest.show();
    activeScreen = listenTest;
    return;
  }
  matcher.setTarget(null);
  renderHome();
  showScreen("home-screen", "Oefeningen");
}

window.addEventListener("hashchange", route);

// ---------- Instellingen ----------

function applySettings() {
  matcher.configure(LEVELS[settings.level], settings.chordMode);
  listenTest.applySettings();
}

function buildSettings() {
  $("level-options").replaceChildren(
    ...Object.entries(LEVELS).map(([key, level]) => {
      const label = document.createElement("label");
      label.className = "option";
      label.innerHTML = `<input type="radio" name="level" value="${key}" /> <span><strong>${level.label}</strong><br /><span class="muted">${level.uitleg}</span></span>`;
      return label;
    }),
  );
  const form = $("settings").querySelector("form");
  form.elements.level.value = settings.level;
  form.elements.chordMode.value = settings.chordMode;
  form.elements.sound.checked = settings.sound;
  form.addEventListener("change", () => {
    settings.level = form.elements.level.value;
    settings.chordMode = form.elements.chordMode.value;
    settings.sound = form.elements.sound.checked;
    saveSettings(settings);
    applySettings();
  });
}

$("open-settings").addEventListener("click", () => $("settings").showModal());

// ---------- Starten ----------

buildSettings();
applySettings();

loadExercises()
  .then(({ exercises: list, problems }) => {
    repoExercises = list;
    if (problems.length) {
      $("exercise-error").textContent = `Niet alle oefeningen konden worden gelezen: ${problems.join("; ")}`;
      $("exercise-error").hidden = false;
    }
  })
  .catch((e) => {
    $("exercise-error").textContent = e.message;
    $("exercise-error").hidden = false;
  })
  .finally(route);
