"use strict";

const $ = (id) => document.getElementById(id);
const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
const knownLabel = "Known Link — UBS Benchmark, CC BY-SA 4.0";
const proposedLabel = "Candidate Link (Proposed — Pending Approval)";
const approvalStatus = "proposed / pending Greg's approval";
const state = { publicData: null, references: [], proposed: null, visible: [] };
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
  for (const format of ["json", "csv"]) $("export-" + format).disabled = !state.visible.length;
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
    state.publicData = data;
    state.references = [...new Set(known.flatMap(({ reference_a, reference_b }) =>
      [reference_a, reference_b]
    ))].sort();
    $("search").disabled = !known.length;
    $("preview").disabled = !known.length;
    $("preview-controls").hidden = !isLoopback;
    $("credit").textContent = attribution.credit;
    $("modification").textContent = attribution.modification_notice;
    $("pinned-source").href = attribution.source_url;
    $("license").href = attribution.license_url;
    $("attribution").hidden = false;
    $("results").hidden = false;
    renderOptions();
    renderLinks();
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

function exportLinks(format) {
  if (!state.visible.length) return;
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
}

function showOffline() {
  $("offline").hidden = navigator.onLine;
}

$("search").addEventListener("input", () => { renderOptions(); renderLinks(); });
$("passage").addEventListener("change", renderLinks);
$("preview").addEventListener("change", changePreview);
$("retry").addEventListener("click", loadPublicLinks);
$("export-json").addEventListener("click", () => exportLinks("json"));
$("export-csv").addEventListener("click", () => exportLinks("csv"));
window.addEventListener("online", showOffline);
window.addEventListener("offline", showOffline);
$("preview").checked = false;
showOffline();
void loadPublicLinks();
