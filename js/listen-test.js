// Scherm "Luistertest": laat zien welke noot de app hoort, en oefen één losse stap.

import { LEVELS, describeNote, freqToMidi, midiToFreq, noteName, parseStep, positionsFor, stringById } from "./music.js";

const PRESETS = ["E0", "A2", "A4", "D2", "D4", "G0", "e0", "G0+B3", "E0+A2"];
const $ = (id) => document.getElementById(id);
const MAX_SHOWN_FRET = 6;

// Volume op een logaritmische schaal, zodat zachte tonen ook zichtbaar zijn.
function volumeToPercent(rms) {
  const db = 20 * Math.log10(Math.max(rms, 1e-5));
  return Math.min(100, Math.max(0, ((db + 60) / 60) * 100));
}

function clarityToPercent(clarity) {
  return Math.min(100, Math.max(0, ((clarity - 0.5) / 0.5) * 100));
}

const fmt = (n, d) => n.toFixed(d).replace(".", ",");

export function createListenTest({ matcher, settings, status = () => "" }) {
  let hitCount = 0;
  let diagAt = 0;
  let lastHeard = "nog niets gehoord";
  let feedbackTimer = null;
  let step = parseStep("A4");

  function showFeedback(text, kind) {
    const el = $("feedback");
    el.textContent = text;
    el.className = `feedback ${kind}`;
  }

  function setTarget(newStep) {
    step = newStep;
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
    document
      .querySelectorAll("#presets button")
      .forEach((b) => b.classList.toggle("selected", b.textContent === step.token));
    showFeedback("Speel maar!", "");
  }

  $("presets").replaceChildren(
    ...PRESETS.map((token) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = token;
      b.addEventListener("click", () => setTarget(parseStep(token)));
      return b;
    }),
  );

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

  // Meetgegevens: wat de microfoon ruw meet en waarom een toon wel of niet telt.
  function showDiagnostics(frame, result) {
    const level = LEVELS[settings.level];
    if (frame.rms >= level.minRms) {
      const db = Math.round(20 * Math.log10(frame.rms));
      const raw = frame.freq > 0 ? `${fmt(frame.freq, 1)} Hz (${noteName(Math.round(freqToMidi(frame.freq)))})` : "geen toon";
      const verdict =
        result.pitch !== null
          ? `herkend: ${noteName(Math.round(result.pitch))}`
          : `niet herkend: ${result.reason}`;
      lastHeard = `${raw} · duidelijkheid ${fmt(frame.clarity || 0, 2)} · ${db} dB → ${verdict}`;
    }
    if (frame.t - diagAt < 250) return;
    diagAt = frame.t;
    const nowDb = frame.rms > 0 ? `${Math.round(20 * Math.log10(frame.rms))} dB` : "stilte (0)";
    $("diag").textContent = `Meetgegevens: ${status()} · nu ${nowDb} · laatste toon: ${lastHeard}`;
  }

  function onFrame(frame, result) {
    const level = LEVELS[settings.level];
    showDiagnostics(frame, result);
    $("volume-bar").style.width = `${volumeToPercent(frame.rms)}%`;
    $("clarity-bar").style.width = `${clarityToPercent(frame.clarity)}%`;

    if (result.pitch !== null) {
      const exact = result.pitch;
      const midi = Math.round(exact);
      const cents = Math.round((exact - midi) * 100);
      $("heard-note").textContent = noteName(midi);
      $("heard-freq").textContent = `${midiToFreq(exact).toFixed(1).replace(".", ",")} Hz · ${cents > 0 ? "+" : ""}${cents} cent`;
      $("tuner-needle").style.left = `${50 + cents}%`;
      $("tuner-needle").classList.toggle("in-tune", Math.abs(cents) <= 10);
      // Alleen fret 0 t/m 6 tonen; hogere frets alleen als de noot nergens lager te spelen is.
      const low = positionsFor(midi, MAX_SHOWN_FRET);
      const shown = low.length ? low : positionsFor(midi, 19).slice(-1);
      $("heard-positions").textContent = shown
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

    if (result.hit) {
      hitCount += 1;
      $("hit-count").textContent = String(hitCount);
      showFeedback("Goed! ✓", "good");
      clearTimeout(feedbackTimer);
      feedbackTimer = setTimeout(() => showFeedback("Nog een keer!", ""), 1200);
    }
  }

  return {
    show() {
      setTarget(step);
    },
    applySettings() {
      const level = LEVELS[settings.level];
      $("volume-threshold").style.left = `${volumeToPercent(level.minRms)}%`;
      $("clarity-threshold").style.left = `${clarityToPercent(level.minClarity)}%`;
    },
    onFrame,
  };
}
