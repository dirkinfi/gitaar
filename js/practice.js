// Scherm "Oefenen": de tab van een oefening, de noot die nu moet, en het resultaat.

import { describeNote, noteName, parseMelody, slugify } from "./music.js";
import { bestTime, formatTime, recordTime } from "./scores.js";
import { confetti } from "./confetti.js";

const $ = (id) => document.getElementById(id);
const ROWS = ["e", "B", "G", "D", "A", "E"]; // van boven naar beneden, zoals op papier

export function createPractice({ matcher, onDone }) {
  let exercise = null;
  let steps = [];
  let index = 0;
  let misses = 0;
  let firstHitT = null;
  let finished = false;
  let promptTimer = null;

  function renderTab() {
    const columns = [];
    const labels = document.createElement("div");
    labels.className = "tab-col tab-labels";
    for (const row of ROWS) {
      const cell = document.createElement("div");
      cell.className = "tab-cell";
      cell.textContent = row;
      labels.append(cell);
    }
    columns.push(labels);

    // Lengte van elke maat, om lange maten (8 noten of meer) per 4 op te delen.
    const barLength = [];
    steps.forEach((step, i) => {
      const start = i === 0 || step.barBefore ? i : barLength[i - 1].start;
      barLength[i] = { start };
    });
    steps.forEach((step, i) => {
      barLength[i].size = steps.filter((_, j) => barLength[j].start === barLength[i].start).length;
    });

    steps.forEach((step, i) => {
      if (step.barBefore) {
        const bar = document.createElement("div");
        bar.className = "tab-bar";
        columns.push(bar);
      }
      const posInBar = i - barLength[i].start;
      if (barLength[i].size >= 8 && posInBar > 0 && posInBar % 4 === 0) {
        // Lichtgrijs tussenstreepje: makkelijker tellen bij veel dezelfde noten achter elkaar.
        const beat = document.createElement("div");
        beat.className = "tab-beat";
        columns.push(beat);
      }
      const col = document.createElement("div");
      col.className = "tab-col tab-step";
      col.dataset.index = i;
      for (const row of ROWS) {
        const cell = document.createElement("div");
        cell.className = "tab-cell";
        const note = step.notes.find((n) => n.string === row);
        if (note) {
          const fret = document.createElement("span");
          fret.className = "fret";
          fret.textContent = note.fret;
          cell.append(fret);
        }
        col.append(cell);
      }
      columns.push(col);
    });
    $("tab").replaceChildren(...columns);
  }

  function stepColumn(i) {
    return $("tab").querySelector(`.tab-step[data-index="${i}"]`);
  }

  function describeStep(step) {
    if (step.notes.length === 1) return `Speel: ${describeNote(step.notes[0])}`;
    return `Samen: ${step.notes.map(describeNote).join(" + ")}`;
  }

  function setPrompt(text, kind = "") {
    const el = $("practice-prompt");
    el.textContent = text;
    el.className = `feedback ${kind}`;
  }

  function showCurrent() {
    document.querySelectorAll(".tab-step.current").forEach((c) => c.classList.remove("current"));
    const col = stepColumn(index);
    if (col) {
      col.classList.add("current");
      col.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
    $("practice-progress").textContent = `${index} / ${steps.length}`;
    setPrompt(describeStep(steps[index]));
    matcher.setTarget(steps[index]);
  }

  function restart() {
    index = 0;
    misses = 0;
    firstHitT = null;
    finished = false;
    clearTimeout(promptTimer);
    $("practice-misses").textContent = "0";
    $("practice-timer").textContent = formatTime(0);
    renderTab();
    showCurrent();
  }

  function finish(t) {
    finished = true;
    matcher.setTarget(null);
    $("practice-progress").textContent = `${steps.length} / ${steps.length}`;
    document.querySelectorAll(".tab-step.current").forEach((c) => c.classList.remove("current"));
    setPrompt("Klaar! 🎉", "good");

    const stars = misses === 0 ? 3 : misses <= 4 ? 2 : 1;
    $("result-stars").textContent = "⭐".repeat(stars) + "☆".repeat(3 - stars);
    $("result-title").textContent = stars === 3 ? "Perfect gespeeld!" : stars === 2 ? "Goed gedaan!" : "Gehaald!";
    $("result-detail").textContent =
      misses === 0 ? "Geen enkele fout." : `${misses} ${misses === 1 ? "fout" : "fouten"}.`;

    let isRecord = false;
    if (exercise.timer) {
      const ms = t - firstHitT;
      const previous = bestTime(exercise.id);
      isRecord = recordTime(exercise.id, ms, misses);
      $("result-time").textContent = formatTime(ms);
      $("result-time").hidden = false;
      $("practice-timer").textContent = formatTime(ms);
      if (!isRecord && previous !== null) {
        $("result-detail").textContent += ` Je record is ${formatTime(previous)}.`;
      }
    } else {
      $("result-time").hidden = true;
    }
    $("result-record").hidden = !isRecord;

    setTimeout(() => {
      $("result").showModal();
      confetti($("confetti"), { pieces: isRecord || stars === 3 ? 220 : 120 });
    }, 400);
  }

  function onFrame(frame, result) {
    if (!exercise || finished) return;
    if (exercise.timer && firstHitT !== null) {
      $("practice-timer").textContent = formatTime(frame.t - firstHitT);
    }

    if (result.hit) {
      if (firstHitT === null) firstHitT = frame.t;
      const col = stepColumn(index);
      col?.classList.remove("wrong");
      col?.classList.add("done");
      index += 1;
      if (index >= steps.length) finish(frame.t);
      else showCurrent();
      return;
    }

    if (result.miss) {
      misses += 1;
      $("practice-misses").textContent = String(misses);
      const col = stepColumn(index);
      if (col) {
        col.classList.remove("wrong");
        void col.offsetWidth; // animatie opnieuw starten
        col.classList.add("wrong");
      }
      const heard = result.pitch !== null && steps[index].notes.length === 1 ? ` (je speelde ${noteName(result.pitch)})` : "";
      setPrompt(`Bijna! Probeer nog eens${heard}`, "bad");
      clearTimeout(promptTimer);
      promptTimer = setTimeout(() => !finished && setPrompt(describeStep(steps[index])), 1800);
    }
  }

  $("practice-restart").addEventListener("click", restart);
  $("result").addEventListener("close", () => {
    if ($("result").returnValue === "again") restart();
    else onDone();
  });

  return {
    show(ex) {
      exercise = ex;
      steps = ex.steps;
      $("practice-title").textContent = ex.titel;
      const info = [ex.artiest, ex.uitleg].filter(Boolean).join(" · ");
      $("practice-info").textContent = info;
      $("practice-timer").hidden = !ex.timer;
      restart();
    },
    hide() {
      exercise = null;
      matcher.setTarget(null);
      clearTimeout(promptTimer);
    },
    onFrame,
  };
}

// Leest oefeningen.json. Een oefening met een fout wordt overgeslagen, met een melding.
export async function loadExercises() {
  const response = await fetch("oefeningen.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`De oefeningen konden niet geladen worden (${response.status}).`);
  const list = await response.json();
  const exercises = [];
  const problems = [];
  for (const item of list) {
    try {
      exercises.push({ ...item, id: slugify(item.titel), steps: parseMelody(item.noten) });
    } catch (e) {
      problems.push(`${item.titel ?? "Oefening zonder titel"}: ${e.message}`);
    }
  }
  return { exercises, problems };
}
