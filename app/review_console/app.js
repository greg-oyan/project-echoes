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
};
const state = { batch: null, index: 0, reviewer: "A", view: "review", judgments: new Map(), drafts: new Map() };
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

async function loadBatch(read, message) {
  const sequence = ++loadSequence;
  showError("");
  $("loading").hidden = false;
  $("loading").textContent = message;
  try {
    const batch = await read();
    if (sequence === loadSequence) setBatch(batch);
  } catch {
    if (sequence === loadSequence) {
      showError("Could not load that batch. Choose a valid review batch JSON file.");
    }
  } finally {
    if (sequence === loadSequence) {
      $("loading").hidden = true;
      render();
    }
  }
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
  $("judgment").querySelector("button").disabled = !!saved;
  $("saved").textContent = saved ? "Judgment saved. Machine results are now visible." : "";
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

function render() {
  const total = state.batch?.items.length ?? 0;
  const completed = state.batch?.items.filter((item) => judgmentFor(item, state.reviewer)).length ?? 0;
  $("progress").textContent = state.batch ? completed + " of " + total + " judged" : "No batch loaded";
  $("empty").hidden = total > 0 || !$("loading").hidden;
  $("views").hidden = !total;
  $("exports").hidden = !total;
  const review = state.view === "review";
  $("review-view").setAttribute("aria-pressed", String(review));
  $("disagreements-view").setAttribute("aria-pressed", String(!review));
  $("review-panel").hidden = !total || !review;
  $("disagreements-panel").hidden = !total || review;
  if (total && review) renderReview(state.batch.items[state.index]);
  if (total && !review) renderDisagreements();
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
}

$("judgment").addEventListener("input", () => {
  const item = state.batch?.items[state.index];
  if (item && !judgmentFor(item, state.reviewer)) {
    state.drafts.set(draftKey(item, state.reviewer), formValues());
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
$("reviewer").addEventListener("change", () => {
  state.reviewer = $("reviewer").value;
  try {
    localStorage.setItem(PREFIX + "-reviewer", state.reviewer);
    if (state.batch) loadJudgments();
  } catch {
    showError("Could not save the active reviewer on this device.");
  }
  render();
});

$("item-select").addEventListener("change", () => {
  state.index = Number($("item-select").value);
  render();
});
$("previous").addEventListener("click", () => { state.index--; render(); });
$("next").addEventListener("click", () => { state.index++; render(); });
$("review-view").addEventListener("click", () => { state.view = "review"; render(); });
$("disagreements-view").addEventListener("click", () => { state.view = "disagreements"; render(); });
$("export-json").addEventListener("click", () =>
  download("json", "application/json", JSON.stringify(exportRows(), null, 2) + "\n")
);
$("export-csv").addEventListener("click", () => download("csv", "text/csv;charset=utf-8", toCSV(exportRows())));

function showOffline() {
  $("offline").hidden = navigator.onLine;
}
window.addEventListener("online", showOffline);
window.addEventListener("offline", showOffline);
showOffline();

void loadBatch(async () => {
  const response = await fetch("data/sample_review_batch.json");
  if (!response.ok) throw new Error("Sample unavailable");
  return response.json();
}, "Loading the sample batch…");
