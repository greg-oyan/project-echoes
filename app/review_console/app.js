"use strict";

const $ = (id) => document.getElementById(id);
const PREFIX = "echoes-review-v1";
const REVIEWERS = ["A", "B"];
const VERDICTS = ["Clear Echo / Quotation", "Plausible Allusion", "Weak / Uncertain", "Not a Link"];
const CONFIDENCES = ["High", "Medium", "Low"];
const TYPES = {
  tier_a_candidate: "Tier A candidate",
  known_control: "Known control",
  random_pair: "Random pair",
  between_testaments_lead: "Lead between the Testaments",
};
const state = {
  batch: null, index: 0, reviewer: "A", view: "review", judgments: new Map(),
  drafts: new Map(), skipped: new Set(),
};
const pickKeys = { verdict: ["1", "2", "3", "4"], confidence: ["H", "M", "L"] };
const picks = { verdict: VERDICTS, confidence: CONFIDENCES };
const keys = {
  next: ["N", "J"], previous: ["P", "K"], skip: ["S"],
  save: ["Ctrl/⌘ Enter"], commands: ["Ctrl/⌘ K"], shortcuts: ["?"],
};
const preferredDark = matchMedia("(prefers-color-scheme: dark)");
let themeChoice;
let dialogReturnFocus;
let loadSequence = 0;

function showError(message) {
  $("error").textContent = message;
  $("error").hidden = !message;
}

function validText(value) {
  return typeof value === "string";
}

function validList(value) {
  return Array.isArray(value) && value.every(validText);
}

function validPassage(value) {
  return value && validText(value.reference) && value.reference.trim() &&
    (value.text == null || validText(value.text));
}

function validateBatch(batch) {
  if (!batch || batch.schema_version !== "echoes-review-batch-v1" ||
      !validText(batch.batch_id) || !batch.batch_id.trim() ||
      typeof batch.is_sample !== "boolean" || !Array.isArray(batch.items) ||
      !validText(batch.attribution)) {
    throw new Error("Invalid batch schema");
  }

  const ids = new Set();
  for (const { id, source, target, evidence, reveal } of batch.items) {
    if (!validText(id) || !id.trim() || ids.has(id) ||
        !validPassage(source) || !validPassage(target) ||
        !evidence || !validList(evidence.shared_lemmas) || !validList(evidence.features) ||
        !validText(evidence.notes) || !reveal || !Object.hasOwn(TYPES, reveal.type) ||
        (reveal.detector_families !== undefined && !validList(reveal.detector_families)) ||
        !(reveal.rank === null || (Number.isSafeInteger(reveal.rank) && reveal.rank > 0)) ||
        !(reveal.score === null || Number.isFinite(reveal.score))) {
      throw new Error("Invalid batch item");
    }
    ids.add(id);
  }
  return batch;
}

function judgmentKey(item, reviewer) {
  return JSON.stringify([item.id, reviewer]);
}

function judgmentFor(item, reviewer) {
  return state.judgments.get(judgmentKey(item, reviewer));
}

function draftKey(item, reviewer) {
  return JSON.stringify([state.batch.batch_id, item.id, reviewer]);
}

function formValues() {
  return {
    verdict: $("verdict").value,
    confidence: $("confidence").value,
    rationale: $("rationale").value,
  };
}

function storageKey() {
  return JSON.stringify([PREFIX, state.batch.batch_id]);
}

function validJudgment(value) {
  return value && VERDICTS.includes(value.verdict) && CONFIDENCES.includes(value.confidence) &&
    validText(value.rationale);
}

function loadJudgments() {
  state.judgments = new Map();
  try {
    const entries = JSON.parse(localStorage.getItem(storageKey()) ?? "{}");
    for (const item of state.batch.items) {
      for (const reviewer of REVIEWERS) {
        const key = judgmentKey(item, reviewer);
        if (validJudgment(entries[key])) state.judgments.set(key, entries[key]);
      }
    }
  } catch {
    showError("Saved judgments could not be read. Check this browser’s local storage before continuing.");
  }
}

function setBatch(batch) {
  state.batch = validateBatch(batch);
  state.index = 0;
  state.view = "review";
  $("history").open = false;
  $("export-status").textContent = "";
  loadJudgments();
  $("sample-banner").hidden = !batch.is_sample;
  $("sample-banner").textContent = validText(batch.banner) && batch.banner.startsWith("SAMPLE DATA")
    ? batch.banner
    : "SAMPLE DATA — not a production review batch.";
  $("attribution").hidden = !batch.attribution;
  $("attribution").textContent = batch.attribution;
  $("item-select").replaceChildren(...batch.items.map((_, index) =>
    new Option("Item " + (index + 1) + " of " + batch.items.length, index)
  ));
  render();
}

async function loadBatch(read, message, isSample = false) {
  const sequence = ++loadSequence;
  showError("");
  $("retry-sample").hidden = true;
  $("loading").hidden = false;
  $("loading").textContent = message;
  updateEmpty();
  try {
    const batch = await read();
    if (sequence === loadSequence) setBatch(batch);
  } catch {
    if (sequence === loadSequence) {
      showError(isSample
        ? "Could not load the sample batch. Retry or choose a local batch."
        : "Could not load that batch. Choose a valid review batch JSON file.");
      $("retry-sample").hidden = !isSample;
    }
  } finally {
    if (sequence === loadSequence) {
      $("loading").hidden = true;
      render();
    }
  }
}

function loadSample() {
  return loadBatch(async () => {
    const response = await fetch("data/sample_review_batch.json");
    if (!response.ok) throw new Error("Sample unavailable");
    return response.json();
  }, "Loading the sample batch…", true);
}

function addDetail(list, title, value) {
  if (!value) return;
  const term = document.createElement("dt");
  const description = document.createElement("dd");
  term.textContent = title;
  description.textContent = value;
  list.append(term, description);
}

function renderReview(item) {
  $("item-select").value = state.index;
  $("previous").disabled = state.index === 0;
  $("next").disabled = state.index === state.batch.items.length - 1;
  for (const side of ["source", "target"]) {
    $(side + "-reference").textContent = item[side].reference;
    $(side + "-text").textContent = item[side].text?.trim() ? item[side].text : "Reference only";
  }

  const evidence = $("evidence");
  evidence.replaceChildren();
  addDetail(evidence, "Shared lemmas", item.evidence.shared_lemmas.join(", "));
  addDetail(evidence, "Shared features", item.evidence.features.join(", "));
  addDetail(evidence, "Notes", item.evidence.notes);
  $("evidence-empty").hidden = evidence.hasChildNodes();

  const saved = judgmentFor(item, state.reviewer);
  $("skip").disabled = !canSkip(item);
  $("item-status").textContent = !saved && state.skipped.has(draftKey(item, state.reviewer))
    ? "Skipped this session" : "";
  $("next").classList.toggle("suggested", !!saved && !$("next").disabled);
  $("next-unjudged").hidden = !saved || nextUnjudged() === -1;
  const results = $("machine-results");
  results.replaceChildren();
  results.hidden = !saved;
  $("blind-status").hidden = !!saved;
  if (saved) {
    const { type, rank, score, detector_families = [] } = item.reveal;
    addDetail(results, "Item type", TYPES[type] + (type === "tier_a_candidate" && state.batch.is_sample ? " (sample placeholder)" : ""));
    addDetail(results, "Machine rank", rank === null ? "Not ranked" : String(rank));
    addDetail(results, "Machine score", score === null ? "Not scored" : String(score));
    addDetail(results, "Detector families", detector_families.join(", "));
  }
  $("reviewer-label").textContent = "Reviewer " + state.reviewer;
  const values = saved ?? state.drafts.get(draftKey(item, state.reviewer));
  for (const field of ["verdict", "confidence", "rationale"]) {
    $(field).value = values?.[field] ?? "";
    $(field).disabled = !!saved;
  }
  $("judgment").querySelector('button[type="submit"]').disabled = !!saved;
  $("saved").textContent = saved ? "Judgment saved. Machine results are now visible." : "";
  updatePicksAndDraft(item);
}

function updatePicksAndDraft(item) {
  const saved = judgmentFor(item, state.reviewer);
  for (const button of $("judgment").querySelectorAll("[data-pick]")) {
    button.disabled = !!saved;
    button.setAttribute("aria-pressed", String($(button.dataset.pick).value === button.value));
  }
  const message = saved ? "Saved" : state.drafts.has(draftKey(item, state.reviewer))
    ? "Draft (session only — not saved)" : "No draft";
  if ($("draft-status").textContent !== message) $("draft-status").textContent = message;
}

function renderHistory() {
  const rows = [];
  state.batch.items.forEach((item, index) => {
    const entry = judgmentFor(item, state.reviewer);
    if (!entry) return;
    const row = document.createElement("li");
    const summary = document.createElement("p");
    summary.textContent = item.source.reference + " & " + item.target.reference +
      " · " + entry.verdict + " · " + entry.confidence + " confidence";
    const jump = document.createElement("button");
    jump.type = "button";
    jump.textContent = "Go to item " + (index + 1);
    jump.addEventListener("click", () => goToItem(index, true));
    row.append(summary, jump);
    rows.push(row);
  });
  $("history-empty").hidden = rows.length > 0;
  $("history-list").replaceChildren(...rows);
}

function disagreements() {
  return state.batch.items.flatMap((item) => {
    const a = judgmentFor(item, "A");
    const b = judgmentFor(item, "B");
    if (!a || !b || a.verdict === b.verdict) return [];
    return [{
      item_id: item.id,
      source_reference: item.source.reference,
      target_reference: item.target.reference,
      reviewer_a: a,
      reviewer_b: b,
    }];
  });
}

function renderDisagreements() {
  const rows = disagreements();
  $("no-disagreements").hidden = rows.length > 0;
  $("disagreement-list").replaceChildren(...rows.map((row) => {
    const listItem = document.createElement("li");
    const title = document.createElement("h3");
    title.textContent = row.source_reference + " & " + row.target_reference;
    const columns = document.createElement("div");
    columns.className = "two-columns";
    for (const [reviewer, entry] of [["A", row.reviewer_a], ["B", row.reviewer_b]]) {
      const summary = document.createElement("div");
      summary.className = "judgment-summary";
      const label = document.createElement("strong");
      label.textContent = "Reviewer " + reviewer;
      const judgment = document.createElement("p");
      judgment.textContent = entry.verdict + " · " + entry.confidence + " confidence";
      const rationale = document.createElement("p");
      rationale.textContent = entry.rationale;
      summary.append(label, judgment, rationale);
      columns.append(summary);
    }
    listItem.append(title, columns);
    return listItem;
  }));
}

function updateEmpty() {
  const showEmpty = !state.batch?.items.length && $("loading").hidden && $("retry-sample").hidden;
  $("empty").hidden = !showEmpty;
  $("choose-batch").hidden = !showEmpty;
}

function render() {
  const total = state.batch?.items.length ?? 0;
  const completed = state.batch?.items.filter((item) => judgmentFor(item, state.reviewer)).length ?? 0;
  $("progress").textContent = state.batch ? completed + " of " + total + " judged" : "No batch loaded";
  updateEmpty();
  $("queue-count").textContent = completed + " / " + total + " judged";
  $("queue-progress").max = total || 1;
  $("queue-progress").value = completed;
  $("completion").hidden = !total || completed !== total;
  $("views").hidden = !total;
  $("exports").hidden = !total;
  const review = state.view === "review";
  $("review-view").setAttribute("aria-pressed", String(review));
  $("disagreements-view").setAttribute("aria-pressed", String(!review));
  $("review-panel").hidden = !total || !review;
  $("disagreements-panel").hidden = !total || review;
  if (total && review) {
    renderReview(state.batch.items[state.index]);
    renderHistory();
  }
  if (total && !review) renderDisagreements();
}

function goToItem(index, focus = false) {
  if (!state.batch?.items[index]) return;
  state.index = index;
  state.view = "review";
  render();
  if (focus) $("queue-count").focus();
}

function nextUnjudged() {
  const items = state.batch.items;
  let skipped = -1;
  for (let offset = 1; offset < items.length; offset++) {
    const index = (state.index + offset) % items.length;
    const item = items[index];
    if (judgmentFor(item, state.reviewer)) continue;
    if (!state.skipped.has(draftKey(item, state.reviewer))) return index;
    if (skipped === -1) skipped = index;
  }
  return skipped;
}

function canSkip(item) {
  return !!item && !judgmentFor(item, state.reviewer) && !state.skipped.has(draftKey(item, state.reviewer));
}

function skipItem() {
  const item = state.batch?.items[state.index];
  if (!canSkip(item)) return;
  state.skipped.add(draftKey(item, state.reviewer));
  const next = nextUnjudged();
  goToItem(next !== -1 ? next : Math.min(state.index + 1, state.batch.items.length - 1), true);
}

function exportRows() {
  const judgments = state.batch.items.flatMap((item) =>
    REVIEWERS.flatMap((reviewer) => {
      const entry = judgmentFor(item, reviewer);
      return entry ? [{
        item_id: item.id,
        source_reference: item.source.reference,
        target_reference: item.target.reference,
        reviewer: "Reviewer " + reviewer,
        ...entry,
      }] : [];
    })
  );
  return {
    schema_version: "echoes-review-export-v1",
    batch_id: state.batch.batch_id,
    is_sample: state.batch.is_sample,
    attribution: state.batch.attribution,
    judgments,
    disagreements: disagreements(),
  };
}

function csvCell(value) {
  let text = String(value ?? "");
  // Keep imported references and free-text rationale inert in spreadsheets.
  if (/^[\t\r\n]|^\s*[=+\-@]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

function toCSV(data) {
  const columns = [
    "batch_id", "is_sample", "attribution", "item_id", "source_reference", "target_reference",
    "reviewer", "verdict", "confidence", "rationale", "disagreement",
    "reviewer_a_verdict", "reviewer_b_verdict",
  ];
  const byItem = new Map(data.disagreements.map((row) => [row.item_id, row]));
  const rows = data.judgments.map((row) => {
    const diff = byItem.get(row.item_id);
    return {
      ...row,
      batch_id: data.batch_id,
      is_sample: data.is_sample,
      attribution: data.attribution,
      disagreement: !!diff,
      reviewer_a_verdict: diff?.reviewer_a.verdict,
      reviewer_b_verdict: diff?.reviewer_b.verdict,
    };
  });
  return [columns.map(csvCell).join(","), ...rows.map((row) => columns.map((col) => csvCell(row[col])).join(","))].join("\r\n") + "\r\n";
}

function download(ext, mime, content) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "echoes-review" + (state.batch.is_sample ? "-sample" : "") + "." + ext;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  $("export-status").textContent = "Exported " + ext.toUpperCase();
}

function exportJudgments(format) {
  const data = exportRows();
  if (format === "json") download("json", "application/json", JSON.stringify(data, null, 2) + "\n");
  else download("csv", "text/csv;charset=utf-8", toCSV(data));
}

$("judgment").addEventListener("input", () => {
  const item = state.batch?.items[state.index];
  if (item && !judgmentFor(item, state.reviewer)) {
    const values = formValues();
    const key = draftKey(item, state.reviewer);
    if (Object.values(values).some(Boolean)) state.drafts.set(key, values);
    else state.drafts.delete(key);
    updatePicksAndDraft(item);
  }
});

$("judgment").addEventListener("submit", (event) => {
  event.preventDefault();
  const item = state.batch.items[state.index];
  const entry = formValues();
  entry.rationale = entry.rationale.trim();
  if (!validJudgment(entry) || judgmentFor(item, state.reviewer)) return;
  const key = judgmentKey(item, state.reviewer);
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()) ?? "{}");
    localStorage.setItem(storageKey(), JSON.stringify({
      ...saved,
      [key]: validJudgment(saved[key]) ? saved[key] : entry,
    }));
    state.drafts.delete(draftKey(item, state.reviewer));
    state.skipped.delete(draftKey(item, state.reviewer));
    showError("");
    loadJudgments();
    render();
    $("saved").tabIndex = -1;
    $("saved").focus();
  } catch {
    showError("Judgment could not be saved. Check browser storage; machine results are still hidden.");
  }
});

$("batch-file").addEventListener("change", (event) => {
  const file = event.target.files[0];
  if (file) void loadBatch(async () => JSON.parse(await file.text()), "Loading local batch…");
  event.target.value = "";
});

try {
  const reviewer = localStorage.getItem(PREFIX + "-reviewer");
  if (REVIEWERS.includes(reviewer)) state.reviewer = reviewer;
} catch {
  showError("Browser local storage is unavailable.");
}
$("reviewer").value = state.reviewer;
function switchReviewer(reviewer) {
  $("reviewer").value = state.reviewer = reviewer;
  try {
    localStorage.setItem(PREFIX + "-reviewer", state.reviewer);
    if (state.batch) loadJudgments();
  } catch {
    showError("Could not save the active reviewer on this device.");
  }
  render();
}

$("reviewer").addEventListener("change", () => switchReviewer($("reviewer").value));
$("item-select").addEventListener("change", () => goToItem(Number($("item-select").value)));
$("previous").addEventListener("click", () => goToItem(state.index - 1));
$("next").addEventListener("click", () => goToItem(state.index + 1));
$("skip").addEventListener("click", skipItem);
$("next-unjudged").addEventListener("click", () => goToItem(nextUnjudged(), true));
$("review-view").addEventListener("click", () => { state.view = "review"; render(); });
$("disagreements-view").addEventListener("click", () => { state.view = "disagreements"; render(); });
$("export-json").addEventListener("click", () => exportJudgments("json"));
$("export-csv").addEventListener("click", () => exportJudgments("csv"));
$("completion-export").addEventListener("click", () => $("export-json").focus());
$("choose-batch").addEventListener("click", () => $("batch-file").click());
$("retry-sample").addEventListener("click", loadSample);

function selectPick(field, value) {
  const select = $(field);
  if (select.disabled) return;
  select.value = value;
  select.dispatchEvent(new Event("input", { bubbles: true }));
}

function makeKey(label) {
  const key = document.createElement("kbd");
  key.textContent = label;
  return key;
}

for (const [field, values] of Object.entries(picks)) {
  values.forEach((value, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.pick = field;
    button.value = value;
    const key = makeKey(pickKeys[field][index]);
    key.setAttribute("aria-hidden", "true");
    button.setAttribute("aria-keyshortcuts", pickKeys[field][index]);
    button.append(key, " " + value);
    button.addEventListener("click", () => selectPick(field, value));
    $(field + "-picks").append(button);
  });
}

function applyTheme() {
  const dark = themeChoice ? themeChoice === "dark" : preferredDark.matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("theme").setAttribute("aria-pressed", String(dark));
}

try {
  const stored = localStorage.getItem(PREFIX + "-theme");
  if (stored === "dark" || stored === "light") themeChoice = stored;
} catch {}
applyTheme();
preferredDark.addEventListener("change", applyTheme);
$("theme").addEventListener("click", () => {
  themeChoice = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme();
  try {
    localStorage.setItem(PREFIX + "-theme", themeChoice);
  } catch {}
});

function showDialog(dialog) {
  dialogReturnFocus = document.activeElement;
  dialog.showModal();
}

function closeDialog(dialog) {
  dialog.close();
  dialogReturnFocus?.focus();
}

for (const dialog of [$("palette"), $("shortcuts")]) {
  dialog.querySelector("[data-close]").addEventListener("click", () => closeDialog(dialog));
  dialog.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    closeDialog(dialog);
  });
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeDialog(dialog);
  });
}

const shortcutRows = [
  ...Object.entries(picks).flatMap(([field, values]) => values.map((value, index) => [value, pickKeys[field][index]])),
  ["Next item", keys.next.join(" / ")], ["Previous item", keys.previous.join(" / ")],
  ["Skip item", keys.skip[0]], ["Save judgment", keys.save[0]],
  ["Open commands", keys.commands[0]], ["Open keyboard shortcuts", keys.shortcuts[0]],
  ["Move through command results", "↑ / ↓"], ["Run a command", "Enter"], ["Close a dialog", "Esc"],
];
for (const [label, shortcut] of shortcutRows) {
  const term = document.createElement("dt");
  term.textContent = label;
  const description = document.createElement("dd");
  description.append(makeKey(shortcut));
  $("shortcut-list").append(term, description);
}

function commandEntries() {
  const items = state.batch?.items ?? [];
  const current = items[state.index];
  const actions = [
    ["Next item", keys.next.join(" / "), !!items[state.index + 1], () => goToItem(state.index + 1, true)],
    ["Previous item", keys.previous.join(" / "), state.index > 0, () => goToItem(state.index - 1, true)],
    ["Skip item", keys.skip[0], canSkip(current), skipItem],
    ["Switch reviewer", "Enter", true, () => {
      switchReviewer(state.reviewer === "A" ? "B" : "A");
      $("reviewer").focus();
    }],
    ["Disagreements", "Enter", !!current, () => {
      $("disagreements-view").click();
      $("disagreements-view").focus();
    }],
    ["History", "Enter", !!current, () => {
      $("review-view").click();
      $("history").open = true;
      $("history").querySelector("summary").focus();
    }],
    ["Export JSON", "Enter", !!current, () => $("export-json").click()],
    ["Export CSV", "Enter", !!current, () => $("export-csv").click()],
    ["Toggle theme", "Enter", true, () => $("theme").click()],
    ["Shortcuts", keys.shortcuts[0], true, () => showDialog($("shortcuts"))],
  ];
  return [
    ...actions,
    ...items.map((item, index) => [
      "Item " + (index + 1) + " · " + item.source.reference + " & " + item.target.reference,
      "Enter", true, () => goToItem(index, true),
    ]),
  ];
}

function normalizeCommand(value) {
  return value.toLowerCase().trim().replace(/\s+/g, " ");
}

function commandScore(label, query) {
  const text = normalizeCommand(label);
  if (text === query || text.startsWith(query + " · ")) return 4;
  if (text.startsWith(query)) return 3;
  if (text.includes(query)) return 2;
  return query.split(" ").every((token) => {
    let offset = 0;
    for (const character of token) {
      offset = text.indexOf(character, offset) + 1;
      if (!offset) return false;
    }
    return true;
  }) ? 1 : 0;
}

function renderCommands() {
  const query = normalizeCommand($("command-search").value);
  const matches = commandEntries().map((entry) => ({ entry, score: commandScore(entry[0], query) }))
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
  const key = event.key.toUpperCase();
  const modified = event.ctrlKey || event.metaKey;
  const editing = event.target instanceof HTMLElement &&
    (event.target.matches("input, textarea, select") || event.target.isContentEditable);
  const review = !$("review-panel").hidden;
  if (modified && !event.shiftKey && key === "K") {
    event.preventDefault();
    openPalette();
  } else if (modified && !event.shiftKey && key === "ENTER" && review &&
             (!editing || $("judgment").contains(event.target))) {
    event.preventDefault();
    if (!$("judgment").querySelector('button[type="submit"]').disabled) $("judgment").requestSubmit();
  } else if (!modified && !editing && key === "?") {
    event.preventDefault();
    showDialog($("shortcuts"));
  } else if (!modified && !editing && review) {
    const field = Object.keys(pickKeys).find((type) => pickKeys[type].includes(key));
    if (field) {
      selectPick(field, picks[field][pickKeys[field].indexOf(key)]);
    } else if (keys.next.includes(key) && !$("next").disabled) {
      goToItem(state.index + 1, true);
    } else if (keys.previous.includes(key) && !$("previous").disabled) {
      goToItem(state.index - 1, true);
    } else if (keys.skip.includes(key) && !$("skip").disabled) {
      skipItem();
    } else {
      return;
    }
    event.preventDefault();
  }
});

function showOffline() {
  $("offline").hidden = navigator.onLine;
}
window.addEventListener("online", showOffline);
window.addEventListener("offline", showOffline);
showOffline();

void loadSample();
