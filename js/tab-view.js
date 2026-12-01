// Tekent een tab zoals op papier: dunne e boven, dikke E onder, één kolom per stap.

const ROWS = ["e", "B", "G", "D", "A", "E"];

function element(className, text) {
  const el = document.createElement("div");
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function renderTabView(container, steps) {
  const columns = [];
  const labels = element("tab-col tab-labels");
  for (const row of ROWS) labels.append(element("tab-cell", row));
  columns.push(labels);

  // Begin en lengte van elke maat, om lange maten (8 noten of meer) per 4 op te delen.
  const barStart = [];
  steps.forEach((step, i) => {
    barStart[i] = i === 0 || step.barBefore ? i : barStart[i - 1];
  });
  const barSize = (i) => barStart.filter((b) => b === barStart[i]).length;

  steps.forEach((step, i) => {
    if (step.barBefore) columns.push(element("tab-bar"));
    const posInBar = i - barStart[i];
    if (posInBar > 0 && posInBar % 4 === 0 && barSize(i) >= 8) {
      // Lichtgrijs tussenstreepje: makkelijker tellen bij veel dezelfde noten achter elkaar.
      columns.push(element("tab-beat"));
    }
    const col = element("tab-col tab-step");
    col.dataset.index = i;
    for (const row of ROWS) {
      const cell = element("tab-cell");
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
  container.replaceChildren(...columns);
}

// Markeert de kolom die nu klinkt (bij afspelen). i = null haalt de markering weg.
export function markPlaying(container, i) {
  container.querySelectorAll(".tab-step.playing").forEach((c) => c.classList.remove("playing"));
  if (i === null) return;
  const col = container.querySelector(`.tab-step[data-index="${i}"]`);
  if (col) {
    col.classList.add("playing");
    col.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }
}
