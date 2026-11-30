import { LEVELS, describeNote, freqToMidi, noteName, parseStep, positionsFor, stringById } from "./music.js";
import { Listener } from "./listener.js";
import { Matcher } from "./matcher.js";
import { loadSettings, saveSettings } from "./settings.js";

const PRESETS = ["E0", "A2", "A4", "D2", "D4", "G0", "e0", "G0+B3", "E0+A2"];

const $ = (id) => document.getElementById(id);
const settings = loadSettings();
const matcher = new Matcher();
let hitCount = 0;
let feedbackTimer = null;

function applySettings() {
  const level = LEVELS[settings.level];
  matcher.configure(level, settings.chordMode);
  $("volume-threshold").style.left = `${volumeToPercent(level.minRms)}%`;
  $("clarity-threshold").style.left = `${clarityToPercent(level.minClarity)}%`;
}

// Volume op een logaritmische schaal, zodat zachte tonen ook zichtbaar zijn.
function volumeToPercent(rms) {
  const db = 20 * Math.log10(Math.max(rms, 1e-5));
  return Math.min(100, Math.max(0, ((db + 60) / 60) * 100));
}

function clarityToPercent(clarity) {
  return Math.min(100, Math.max(0, ((clarity - 0.5) / 0.5) * 100));
}

// ---------- Doel kiezen ----------

function setTarget(step) {
  matcher.setTarget(step);
  hitCount = 0;
  $("hit-count").textContent = "0";
  $("target-token").textContent = step.token;
  $("target-notes").replaceChildren(
    ...step.notes.map((n, i) => {
      const li = document.createElement("li");
      li.dataset.index = i;
      li.textContent = describeNote(n);
      return li;
    }),
  );
  document.querySelectorAll("#presets button").forEach((b) => b.classList.toggle("selected", b.textContent === step.token));
  showFeedback("Speel maar!", "");
}

function buildPresets() {
  $("presets").replaceChildren(
    ...PRESETS.map((token) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = token;
      b.addEventListener("click", () => setTarget(parseStep(token)));
      return b;
    }),
  );
}

$("custom-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const error = $("custom-error");
  try {
    setTarget(parseStep($("custom-step").value));
    error.hidden = true;
  } catch (e) {
    error.textContent = e.message;
    error.hidden = false;
  }
});

// ---------- Terugkoppeling ----------

function showFeedback(text, kind) {
  const el = $("feedback");
  el.textContent = text;
  el.className = `feedback ${kind}`;
}

function onHit() {
  hitCount += 1;
  $("hit-count").textContent = String(hitCount);
  showFeedback("Goed! ✓", "good");
  clearTimeout(feedbackTimer);
  feedbackTimer = setTimeout(() => showFeedback("Nog een keer!", ""), 1200);
}

// ---------- Metingen tonen ----------

function showFrame(frame, result) {
  const level = LEVELS[settings.level];
  $("volume-bar").style.width = `${volumeToPercent(frame.rms)}%`;
  $("clarity-bar").style.width = `${clarityToPercent(frame.clarity)}%`;

  const clear = frame.rms >= level.minRms && frame.freq > 0 && frame.clarity >= level.minClarity;
  if (clear) {
    const exact = freqToMidi(frame.freq);
    const midi = Math.round(exact);
    const cents = Math.round((exact - midi) * 100);
    $("heard-note").textContent = noteName(midi);
    $("heard-freq").textContent = `${frame.freq.toFixed(1).replace(".", ",")} Hz · ${cents > 0 ? "+" : ""}${cents} cent`;
    $("tuner-needle").style.left = `${50 + cents}%`;
    $("tuner-needle").classList.toggle("in-tune", Math.abs(cents) <= 10);
    $("heard-positions").textContent = positionsFor(midi)
      .map((p) => (p.fret === 0 ? `${stringById(p.string).name} los` : `${stringById(p.string).name} fret ${p.fret}`))
      .join(" · ");
  }

  if (result.present) {
    document.querySelectorAll("#target-notes li").forEach((li) => {
      li.classList.toggle("present", Boolean(result.present[Number(li.dataset.index)]));
    });
  } else if (frame.rms < level.minRms) {
    document.querySelectorAll("#target-notes li").forEach((li) => li.classList.remove("present"));
  }
}

// ---------- Starten ----------

const listener = new Listener((frame) => {
  const result = matcher.feed(frame);
  showFrame(frame, result);
  if (result.hit) onHit();
});
listener.wantSpectrum = () => matcher.needsSpectrum;

$("start").addEventListener("click", async () => {
  const error = $("start-error");
  error.hidden = true;
  try {
    await listener.start();
    $("start-screen").hidden = true;
    $("test-screen").hidden = false;
  } catch (e) {
    error.textContent =
      e.name === "NotAllowedError"
        ? "De app mag de microfoon niet gebruiken. Zet het aan via Instellingen › Safari › Microfoon en probeer opnieuw."
        : `Het luisteren lukt niet: ${e.message}`;
    error.hidden = false;
  }
});

// ---------- Instellingen ----------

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
  form.addEventListener("change", () => {
    settings.level = form.elements.level.value;
    settings.chordMode = form.elements.chordMode.value;
    saveSettings(settings);
    applySettings();
  });
}

$("open-settings").addEventListener("click", () => $("settings").showModal());

buildPresets();
buildSettings();
applySettings();
setTarget(parseStep("A4"));
