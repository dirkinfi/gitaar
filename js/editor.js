// Scherm "Eigen melodie": invoeren, bekijken, bewaren, delen en kopiëren voor GitHub.

import { deleteMyMelody, githubBlock, saveMyMelody, shareLink, validateMelody } from "./my-melodies.js";
import { markPlaying, renderTabView } from "./tab-view.js";
import { playMelody } from "./player.js";

const $ = (id) => document.getElementById(id);

export function createEditor({ onChange, onPractice, onClose }) {
  const form = $("editor-form");
  let current = null; // de melodie die bewerkt wordt (met id als hij al bewaard is)
  let deleteArmed = false;
  let statusTimer = null;
  let stopPlaying = null;

  function stopPlayback() {
    stopPlaying?.();
  }

  function values() {
    return {
      id: current?.id,
      titel: form.elements.titel.value,
      artiest: form.elements.artiest.value,
      uitleg: current?.uitleg,
      timer: form.elements.timer.checked,
      noten: form.elements.noten.value,
    };
  }

  // Controleert en tekent het voorbeeld. Geeft de stappen terug, of null bij een fout.
  // Tijdens het typen telt het laatste woord pas mee na een spatie (of bij Bewaren),
  // zodat je geen foutmelding krijgt over een noot die je nog aan het typen bent.
  function check({ requireTitle, whileTyping = false }) {
    const m = values();
    const error = $("editor-error");
    let noten = m.noten;
    if (whileTyping && !/\s$/.test(noten)) noten = noten.replace(/\S+$/, "");
    if (!noten.trim()) {
      $("editor-preview").replaceChildren();
      error.hidden = true;
      if (!whileTyping && !m.noten.trim()) {
        error.textContent = "Typ minstens één noot.";
        error.hidden = !requireTitle;
      }
      return null;
    }
    try {
      const steps = validateMelody({ ...m, noten, titel: requireTitle ? m.titel : m.titel || "x" });
      error.hidden = true;
      renderTabView($("editor-preview"), steps);
      return steps;
    } catch (e) {
      error.textContent = e.message;
      error.hidden = false;
      return null;
    }
  }

  function status(text) {
    const el = $("editor-status");
    el.textContent = text;
    el.hidden = false;
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => (el.hidden = true), 4000);
  }

  function save() {
    if (!check({ requireTitle: true })) return null;
    try {
      current = saveMyMelody(values());
    } catch {
      status("Bewaren lukt niet op dit apparaat (privévenster?). Kopieer de melodie voor GitHub.");
      return null;
    }
    $("editor-shared").hidden = true;
    $("editor-delete").hidden = false;
    // Adres aanpassen naar "bewerken", zodat een nieuwe melodie niet nog eens als nieuw wordt bewaard.
    const editHash = `#/bewerk/${current.id}`;
    if (location.hash !== editHash) history.replaceState(null, "", editHash);
    onChange();
    return current;
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Klembord niet beschikbaar: laat de tekst zien zodat hij met de hand gekopieerd kan worden.
      const fallback = $("editor-copy-fallback");
      fallback.value = text;
      fallback.hidden = false;
      fallback.focus();
      fallback.select();
      return false;
    }
  }

  form.addEventListener("input", () => {
    check({ requireTitle: false, whileTyping: true });
    deleteArmed = false;
    $("editor-delete").textContent = "Verwijderen";
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (save()) status("Bewaard op dit apparaat ✓");
  });

  $("editor-listen").addEventListener("click", () => {
    if (stopPlaying) return stopPlayback();
    const steps = check({ requireTitle: false });
    if (!steps) return;
    const button = $("editor-listen");
    button.textContent = "■ Stop";
    stopPlaying = playMelody(steps, {
      onStep: (i) => markPlaying($("editor-preview"), i),
      onEnd: () => {
        stopPlaying = null;
        button.textContent = "🔊 Luister";
        markPlaying($("editor-preview"), null);
      },
    });
  });

  $("editor-practice").addEventListener("click", () => {
    stopPlayback();
    const saved = save();
    if (saved) onPractice(saved.id);
  });

  $("editor-copy").addEventListener("click", async () => {
    if (!check({ requireTitle: true })) return;
    const copied = await copyText(githubBlock(values()));
    status(
      copied
        ? "Gekopieerd! Plak het in oefeningen.json op GitHub, vóór de laatste ]. Haal bij het laatste blok de komma weg."
        : "Kopiëren lukte niet automatisch: selecteer de tekst hieronder en kopieer hem.",
    );
  });

  $("editor-share").addEventListener("click", async () => {
    if (!check({ requireTitle: true })) return;
    const url = shareLink(values());
    const title = `Gitaar: ${values().titel.trim()}`;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (e) {
        if (e.name === "AbortError") return; // zelf geannuleerd
      }
    }
    const copied = await copyText(url);
    status(copied ? "Link gekopieerd. Stuur hem naar het andere apparaat en open hem daar." : "Kopieer de link hieronder.");
  });

  $("editor-delete").addEventListener("click", () => {
    if (!current?.id) return;
    if (!deleteArmed) {
      deleteArmed = true;
      $("editor-delete").textContent = "Zeker weten? Tik nog een keer";
      return;
    }
    deleteMyMelody(current.id);
    onChange();
    onClose();
  });

  return {
    hide: stopPlayback,
    // melody: bestaande eigen melodie, gedeelde melodie (zonder id) of null voor een nieuwe.
    show(melody, { shared = false } = {}) {
      stopPlayback();
      current = melody ? { ...melody } : null;
      deleteArmed = false;
      form.elements.titel.value = melody?.titel ?? "";
      form.elements.artiest.value = melody?.artiest ?? "";
      form.elements.noten.value = melody?.noten ?? "";
      form.elements.timer.checked = Boolean(melody?.timer);
      $("editor-delete").textContent = "Verwijderen";
      $("editor-delete").hidden = !melody?.id;
      $("editor-shared").hidden = !shared;
      $("editor-status").hidden = true;
      $("editor-copy-fallback").hidden = true;
      $("editor-error").hidden = true;
      $("editor-preview").replaceChildren();
      if (melody) check({ requireTitle: false });
    },
  };
}
