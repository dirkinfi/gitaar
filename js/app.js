import { LEVELS } from "./music.js";
import { Listener } from "./listener.js";
import { Matcher } from "./matcher.js";
import { loadSettings, saveSettings } from "./settings.js";
import { createListenTest } from "./listen-test.js";
import { createPractice, loadExercises } from "./practice.js";
import { bestTime, formatTime } from "./scores.js";
import { SUCCESS_SOUND_MS, successSound } from "./sound.js";

const $ = (id) => document.getElementById(id);
const settings = loadSettings();
const matcher = new Matcher();
const listenTest = createListenTest({ matcher, settings });
const practice = createPractice({ matcher, onDone: () => (location.hash = "#/") });

let exercises = [];
let activeScreen = null; // het scherm dat de metingen krijgt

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
    ...exercises.map((ex) => {
      const card = document.createElement("a");
      card.className = "exercise-card";
      card.href = `#/oefening/${ex.id}`;
      const best = ex.timer ? bestTime(ex.id) : null;
      card.innerHTML = `
        <div class="exercise-title"></div>
        <div class="exercise-meta muted"></div>
        <div class="exercise-badges"></div>`;
      card.querySelector(".exercise-title").textContent = ex.titel;
      card.querySelector(".exercise-meta").textContent = [ex.artiest, ex.uitleg].filter(Boolean).join(" · ");
      const badges = [`${ex.steps.length} noten`];
      if (ex.steps.some((s) => s.notes.length > 1)) badges.push("twee snaren");
      if (ex.timer) badges.push(best === null ? "⏱ timer" : `⏱ record ${formatTime(best)}`);
      card.querySelector(".exercise-badges").replaceChildren(
        ...badges.map((b) => {
          const span = document.createElement("span");
          span.className = "badge";
          span.textContent = b;
          return span;
        }),
      );
      // Meteen de microfoon vragen, nu er toch getikt wordt (iPadOS wil dat).
      card.addEventListener("click", () => {
        if (!listener.running) listener.start().then(route).catch(() => {});
      });
      return card;
    }),
  );
}

// ---------- Schermen wisselen ----------

const SCREENS = ["start-screen", "home-screen", "practice-screen", "listen-screen"];

function showScreen(id, subtitle) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  $("subtitle").textContent = subtitle;
  $("back").hidden = id === "home-screen";
}

function route() {
  const hash = location.hash || "#/";
  practice.hide();
  activeScreen = null;

  const needsMic = hash.startsWith("#/oefening/") || hash === "#/luistertest";
  if (needsMic && !listener.running) {
    showScreen("start-screen", "");
    return;
  }

  if (hash.startsWith("#/oefening/")) {
    const ex = exercises.find((e) => e.id === hash.slice("#/oefening/".length));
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
    exercises = list;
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
