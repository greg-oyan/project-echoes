"use strict";

const $ = (id) => document.getElementById(id);
const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const knownLabel = "Known Link — UBS Benchmark, CC BY-SA 4.0";
const proposedLabel = "Candidate Link (Proposed — Pending Approval)";
const approvalStatus = "proposed / pending Greg's approval";
const views = { table: "1", chart: "2", sources: "3" };
const state = { publicData: null, references: [], ranked: [], proposed: null, visible: [], view: "table" };
const themeKey = "echoes-review-v1-theme";
const preferredDark = matchMedia("(prefers-color-scheme: dark)");
let themeChoice;
let dialogReturnFocus;
let previewRequest = 0;

function nonempty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function requirePairs(pairs) {
  if (!Array.isArray(pairs) || !pairs.every((pair) => pair &&
      nonempty(pair.reference_a) && nonempty(pair.reference_b) &&
      pair.reference_a !== pair.reference_b)) {
    throw new Error("Invalid reference pairs");
  }
  return pairs;
}

async function loadJSON(filename) {
  const response = await fetch("data/" + filename);
  if (!response.ok) throw new Error("Link data unavailable");
  const data = await response.json();
  if (data?.schema_version !== "echoes-public-links-v1") throw new Error("Unsupported data schema");
  return data;
}

function normalize(value) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function filteredReferences() {
  const query = normalize($("search").value);
  return state.references.filter((reference) => normalize(reference).includes(query));
}

function renderOptions() {
  const previous = $("passage").value;
  const references = filteredReferences();
  const placeholder = state.references.length ? "No matching passages" : "No published passages";
  $("passage").replaceChildren(...(references.length
    ? references.map((reference) => new Option(reference, reference))
    : [new Option(placeholder, "")]
  ));
  if (references.includes(previous)) $("passage").value = previous;
  $("passage").disabled = !references.length;
}

function linkedTo(pairs, reference, candidate) {
  return pairs
    .filter(({ reference_a, reference_b }) => reference_a === reference || reference_b === reference)
    .map(({ reference_a, reference_b }) => ({
      passage: reference,
      linked_passage: reference_a === reference ? reference_b : reference_a,
      link_type: candidate ? "proposed_candidate" : "known_link",
      status: candidate ? approvalStatus : "published",
      published: !candidate,
      is_sample: candidate,
    }));
}

function renderLinks() {
  const reference = $("passage").value;
  const known = reference ? linkedTo(state.publicData.known_links, reference, false) : [];
  const proposed = reference && $("preview").checked && state.proposed
    ? linkedTo(state.proposed, reference, true)
    : [];
  state.visible = [...known, ...proposed];
  $("result-status").textContent = reference
    ? known.length + " known " + (known.length === 1 ? "link" : "links") + " for " + reference + "." +
      ($("preview").checked && state.proposed
        ? " " + proposed.length + " proposed " + (proposed.length === 1 ? "placeholder." : "placeholders.")
        : "")
    : state.references.length ? "No published passages match your search." : "No published links are available.";

  $("link-list").replaceChildren(...state.visible.map((row) => {
    const item = document.createElement("li");
    const title = document.createElement("p");
    title.className = "pair-title";
    title.textContent = row.linked_passage;
    const badge = document.createElement("span");
    badge.className = "badge" + (row.published ? "" : " badge-proposed");
    badge.textContent = row.published ? knownLabel : proposedLabel;
    item.append(title, badge);
    if (!row.published) {
      const note = document.createElement("p");
      note.className = "hint";
      note.textContent = "SAMPLE PLACEHOLDER — not a research result.";
      item.append(note);
    }
    return item;
  }));
  for (const format of ["json", "csv"]) $("export-" + format).disabled = !canExport();
  $("permalink").disabled = !reference;
  $("clear-search").hidden = !!reference || !state.references.length || state.view !== "table";
  $("empty-dataset-sources").hidden = !!state.references.length || state.view === "sources";
}

function selectPassage(reference, focus = false) {
  if (!state.references.includes(reference)) return;
  $("search").value = "";
  renderOptions();
  $("passage").value = reference;
  setView("table");
  if (focus) $("passage").focus();
}

function renderChart() {
  $("chart-empty").hidden = !!state.ranked.length;
  const max = state.ranked[0]?.[1] ?? 1;
  const reference = $("passage").value;
  $("chart-list").replaceChildren(...state.ranked.map(([label, count]) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    const bar = document.createElement("span");
    const total = document.createElement("span");
    button.type = "button";
    button.className = "chart-row";
    if (label === reference) button.setAttribute("aria-current", "true");
    bar.className = "bar";
    bar.style.setProperty("--bar-width", (100 * count / max) + "%");
    bar.setAttribute("aria-hidden", "true");
    total.textContent = count + (count === 1 ? " link" : " links");
    button.append(label, bar, total);
    button.addEventListener("click", () => selectPassage(label, true));
    item.append(button);
    return item;
  }));
}

function setView(view, focus = false) {
  if (!state.publicData) return;
  state.view = view;
  const sources = view === "sources";
  const table = view === "table";
  for (const name of Object.keys(views)) $("view-" + name).setAttribute("aria-pressed", String(name === view));
  $("browse").hidden = sources;
  $("layout").classList.toggle("sources-layout", sources);
  $("sources-panel").hidden = !sources;
  const notes = $("source-notes");
  const notesParent = sources ? $("sources-panel") : $("layout");
  if (notes.parentElement !== notesParent) notesParent.append(notes);
  $("examples").hidden = !table || !state.ranked.length;
  $("chart-panel").hidden = view !== "chart";
  $("link-list").hidden = $("result-status").hidden = !table;
  renderLinks();
  if (view === "chart") renderChart();
  if (focus) $("view-" + view).focus();
}

function renderExamples() {
  $("example-list").replaceChildren(...state.ranked.slice(0, 3).map(([label]) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.textContent = label;
    chip.addEventListener("click", () => selectPassage(label));
    return chip;
  }));
}

async function loadPublicLinks() {
  $("loading").hidden = false;
  $("load-error").hidden = true;
  try {
    const data = await loadJSON("published_links.json");
    const { attribution } = data;
    if (Object.hasOwn(data, "proposed_candidates") ||
        !attribution || attribution.license !== "CC BY-SA 4.0" ||
        !nonempty(attribution.credit) || !nonempty(attribution.modification_notice) ||
        !["source_url", "license_url"].every((field) =>
          nonempty(attribution[field]) && new URL(attribution[field]).protocol === "https:")) {
      throw new Error("Invalid published link data");
    }
    const known = requirePairs(data.known_links);
    const counts = new Map();
    for (const { reference_a, reference_b } of known) {
      for (const reference of [reference_a, reference_b]) {
        counts.set(reference, (counts.get(reference) ?? 0) + 1);
      }
    }
    state.publicData = data;
    state.references = [...counts.keys()].sort();
    state.ranked = state.references.map((reference) => [reference, counts.get(reference)])
      .sort((a, b) => b[1] - a[1]);
    $("search").disabled = !known.length;
    $("preview").disabled = !known.length;
    $("preview-controls").hidden = !isLoopback;
    $("credit").textContent = attribution.credit;
    $("modification").textContent = attribution.modification_notice;
    $("pinned-source").href = attribution.source_url;
    $("license").href = attribution.license_url;
    $("attribution").hidden = false;
    $("results").hidden = false;
    $("view-controls").hidden = false;
    renderOptions();
    renderExamples();
    const params = new URLSearchParams(location.search);
    const passage = params.get("passage");
    const view = params.get("view");
    if (state.references.includes(passage)) $("passage").value = passage;
    setView(Object.hasOwn(views, view) ? view : "table");
  } catch {
    $("passage").replaceChildren(new Option("Published links unavailable", ""));
    $("load-error").hidden = false;
  } finally {
    $("loading").hidden = true;
  }
}

async function changePreview() {
  const request = ++previewRequest;
  $("preview-error").hidden = true;
  $("preview-status").textContent = "";
  if (!isLoopback || !$("preview").checked) {
    renderLinks();
    return;
  }
  if (!state.proposed) {
    $("preview-status").textContent = "Loading local preview…";
    try {
      const { proposed_candidates: section } = await loadJSON("public_links.json");
      if (request !== previewRequest) return;
      if (section?.status !== approvalStatus || section.published !== false || section.is_sample !== true) {
        throw new Error("Invalid local preview");
      }
      state.proposed = requirePairs(section.items);
    } catch {
      if (request !== previewRequest) return;
      $("preview-error").hidden = false;
    }
  }
  $("preview-status").textContent = state.proposed ? "Local preview is on. Proposed placeholders are not published." : "";
  renderLinks();
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[\t\r\n]|^\s*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function csv(data) {
  const fields = [
    "passage", "linked_passage", "link_type", "status", "published", "is_sample",
    "credit", "source_url", "license", "license_url", "modification_notice",
  ];
  const rows = data.links.map((link) => {
    const entry = { ...(link.published ? data.attribution : {}), ...link };
    return fields.map((key) => csvCell(entry[key])).join(",");
  });
  return [fields.map(csvCell).join(","), ...rows].join("\r\n") + "\r\n";
}

function canExport() {
  return state.view === "table" && state.visible.length > 0;
}

function exportLinks(format) {
  if (!canExport()) return;
  const preview = state.visible.some((row) => !row.published);
  const data = {
    schema_version: "echoes-explorer-export-v1",
    includes_local_preview: preview,
    attribution: state.publicData.attribution,
    links: state.visible,
  };
  const text = format === "csv" ? csv(data) : JSON.stringify(data, null, 2) + "\n";
  const type = format === "csv" ? "text/csv;charset=utf-8" : "application/json";
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = (preview ? "echoes-local-preview." : "echoes-public-links.") + format;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showAction("Exported " + format.toUpperCase());
}

function showAction(message) {
  $("manual-copy").hidden = true;
  $("action-status").textContent = message;
}

async function copyPermalink() {
  const passage = $("passage").value;
  if (!state.references.includes(passage)) return;
  const url = new URL(location.href);
  url.search = new URLSearchParams({ passage, view: state.view });
  url.hash = "";
  history.replaceState(null, "", url);
  try {
    await navigator.clipboard.writeText(url.href);
    showAction("Permalink copied");
  } catch {
    showAction("Could not copy automatically. Copy the permalink from the field below.");
    $("manual-copy").hidden = false;
    $("permalink-url").value = url.href;
    $("permalink-url").select();
    $("permalink-url").focus();
  }
}

function applyTheme() {
  const dark = themeChoice ? themeChoice === "dark" : preferredDark.matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("theme").setAttribute("aria-pressed", String(dark));
}

function showDialog(dialog) {
  dialogReturnFocus = document.activeElement;
  dialog.showModal();
}

function closeDialog(dialog) {
  dialog.close();
  dialogReturnFocus?.focus();
}

const shortcutRows = [
  ["Table view", views.table], ["Chart view", views.chart], ["Sources tab", views.sources],
  ["Open commands", "Ctrl/⌘ K"], ["Open keyboard shortcuts", "?"],
  ["Move through command results", "↑ / ↓"], ["Run a command", "Enter"], ["Close a dialog", "Esc"],
];

function makeKey(label) {
  const key = document.createElement("kbd");
  key.textContent = label;
  return key;
}

function commandScore(label, query) {
  const text = normalize(label);
  if (text === query) return 4;
  if (text.startsWith(query)) return 3;
  if (text.includes(query)) return 2;
  return query.split(" ").every((word) => {
    let offset = 0;
    for (const character of word) {
      offset = text.indexOf(character, offset) + 1;
      if (!offset) return false;
    }
    return true;
  }) ? 1 : 0;
}

function renderCommands() {
  const loaded = !!state.publicData;
  const exportable = canExport();
  const actions = [
    ["Table view", views.table, loaded, () => setView("table", true)],
    ["Chart view", views.chart, loaded, () => setView("chart", true)],
    ["Sources tab", views.sources, loaded, () => setView("sources", true)],
    ["Copy permalink", "Enter", !$("permalink").disabled && loaded, copyPermalink],
    ["Export CSV", "Enter", exportable, () => exportLinks("csv")],
    ["Export JSON", "Enter", exportable, () => exportLinks("json")],
    ["Toggle theme", "Enter", true, () => $("theme").click()],
    ["Shortcuts", "?", true, () => showDialog($("shortcuts"))],
    ...state.references.map((reference) => [reference, "Enter", true, () => selectPassage(reference, true)]),
  ];
  const query = normalize($("command-search").value);
  const matches = actions.map((entry) => ({ entry, score: commandScore(entry[0], query) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  const rows = matches.map(({ entry: [label, key, enabled, run] }) => {
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.disabled = !enabled;
    button.append(label, makeKey(key));
    button.addEventListener("click", () => {
      closeDialog($("palette"));
      run();
    });
    row.append(button);
    return row;
  });
  $("command-count").textContent = rows.length ? rows.length + " matching commands" : "No matching commands";
  $("command-list").replaceChildren(...rows);
}

function openPalette() {
  $("command-search").value = "";
  renderCommands();
  showDialog($("palette"));
}

function showOffline() {
  $("offline").hidden = navigator.onLine;
}

function updatePassage() {
  renderLinks();
  if (state.view === "chart") renderChart();
}

$("search").addEventListener("input", () => { renderOptions(); updatePassage(); });
$("passage").addEventListener("change", updatePassage);
$("clear-search").addEventListener("click", () => {
  $("search").value = "";
  renderOptions();
  updatePassage();
  $("search").focus();
});
for (const view of Object.keys(views)) $("view-" + view).addEventListener("click", () => setView(view));
$("empty-dataset-sources").addEventListener("click", () => setView("sources", true));
$("permalink").addEventListener("click", copyPermalink);
$("preview").addEventListener("change", changePreview);
$("retry").addEventListener("click", loadPublicLinks);
$("export-json").addEventListener("click", () => exportLinks("json"));
$("export-csv").addEventListener("click", () => exportLinks("csv"));
window.addEventListener("online", showOffline);
window.addEventListener("offline", showOffline);
$("preview").checked = false;
showOffline();
void loadPublicLinks();

try {
  const stored = localStorage.getItem(themeKey);
  if (stored === "dark" || stored === "light") themeChoice = stored;
} catch {}
applyTheme();
preferredDark.addEventListener("change", applyTheme);
$("theme").addEventListener("click", () => {
  themeChoice = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme();
  try {
    localStorage.setItem(themeKey, themeChoice);
  } catch {}
});

for (const dialog of [$("palette"), $("shortcuts")]) {
  dialog.querySelector("[data-close]").addEventListener("click", () => closeDialog(dialog));
  const dismiss = (event) => {
    event.preventDefault();
    closeDialog(dialog);
  };
  dialog.addEventListener("keydown", (event) => { if (event.key === "Escape") dismiss(event); });
  dialog.addEventListener("cancel", dismiss);
}
for (const [label, shortcut] of shortcutRows) {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.append(makeKey(shortcut));
  $("shortcut-list").append(term, description);
}
$("open-palette").addEventListener("click", openPalette);
$("open-shortcuts").addEventListener("click", () => showDialog($("shortcuts")));
$("command-search").addEventListener("input", renderCommands);
$("palette").addEventListener("keydown", (event) => {
  if (event.isComposing || event.keyCode === 229) return;
  const buttons = [...$("command-list").querySelectorAll("button:not(:disabled)")];
  const index = buttons.indexOf(event.target);
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    if (event.target !== $("command-search") && index < 0) return;
    event.preventDefault();
    const next = event.key === "ArrowDown" ? index + 1 : index === -1 ? buttons.length - 1 : index - 1;
    (buttons[next] ?? $("command-search")).focus();
  } else if (event.key === "Enter" && event.target === $("command-search") && buttons.length) {
    event.preventDefault();
    buttons[0].click();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || event.repeat || event.altKey || document.querySelector("dialog[open]")) return;
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === "k") {
    event.preventDefault();
    openPalette();
    return;
  }
  if (event.ctrlKey || event.metaKey || (event.target instanceof HTMLElement &&
      (event.target.matches("input, textarea, select") || event.target.isContentEditable))) return;
  if (event.key === "?") {
    event.preventDefault();
    showDialog($("shortcuts"));
  } else {
    const view = Object.keys(views).find((name) => views[name] === event.key);
    if (view && state.publicData) {
      event.preventDefault();
      setView(view, true);
    }
  }
});
