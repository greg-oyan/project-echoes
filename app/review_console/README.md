# Project Echoes review console

Local research instrument. No account, backend, cloud computation, or paid
service is needed. The bundled **SAMPLE DATA** is not a production result.

## Run locally

From the repository root:

~~~sh
python3 -m http.server 4173 --bind 127.0.0.1 --directory app
~~~

Open [the review console](http://127.0.0.1:4173/review_console/). The top
navigation opens the [public explorer](../public_explorer/README.md).
Use the local server rather than
opening the HTML as a file so the browser can load the bundled JSON. Everything
needed at runtime is included and works on loopback without internet access.
An already-open page can still import a batch, review, and export if the
network goes offline. Keep private batch files outside the served directory.
Local deployment costs $0/month in new services; no hosted deployment is
configured.

Select **Reviewer A** or **Reviewer B**, choose an item, compare the passages
and evidence, and save a verdict and confidence. The reviewer may add a
rationale. The first saved judgment is locked so a revealed machine result
cannot influence a subsequent edit. Unsaved drafts stay in memory as you
switch items, reviewers, or views, but are lost when you reload the page.
Switch reviewers to record the independent
second judgment. **Disagreements** shows pairs where both saved different
verdicts, with both judgments side by side. **Export JSON** and **Export CSV**
download the current batch's judgments and verdict disagreements. JSON
preserves rationale apart from surrounding whitespace; CSV prefixes values
that could be interpreted as spreadsheet formulas with an apostrophe.

The active slot and judgments are stored in this browser for this origin,
keyed by batch ID. Reload a private batch to resume it; the application does
not retain its passages or evidence in local storage. Take turns on the shared
device without looking at each other's work; the slots are not authenticated
accounts and there is no cross-device sync. Export before clearing browser
storage. Keep exports in private research storage when appropriate.

## Prepare a private production review batch

Use a verified local copy of the frozen **Tier A-only** ledger, not a rerun.
The sampler does not download any archive, rewrite any input, or recalculate
scores or thresholds. From the repository root, substitute your own private
paths:

~~~sh
uv run python -m echoes.review.sampling \
  --ledger "$HOME/private-echoes/tier-a.jsonl" \
  --output "$HOME/private-echoes/tier-a-review-batch.json"
~~~

Choose the resulting file using **Load local batch (JSON)**. The sampler
accepts CSV, JSONL, or a JSON array (also gzip-compressed). Each row needs
`candidate_pair_id`, `passage_a_reference`, `passage_b_reference`, and
`ensemble_score`. If present, `tier_a_eligible` and `output_label` must
identify a Tier A candidate. The frozen private `tier-a.jsonl` has
references and detector families but not full text or trace excerpts.
To display additional approved material, supply it in a **local copy**
of the same ledger joined by candidate identity: optional
`passage_a_original_text`, `passage_b_original_text`, `shared_lemmas`,
`shared_features`, and `evidence_notes`. Lemmas/features accept arrays of
strings, JSON-encoded arrays in CSV, or single strings. Detector families
appear only after a judgment is saved. Regenerate older batches before a
blind review if they used detector families as a fallback for shared features.
Leave text blank for reference-only review; do not invent text or include
licensed material in Git or public exports. Keep labels, machine results,
and knownness out of the evidence notes to preserve blinding.

The sampler validates 1,960 distinct Tier A rows, sorts the IDs, and draws
100 without replacement using Python 3.12's `random.Random` with default seed
**20260923**. It adds all 24 pinned UBS controls and 24 pseudorandom unordered
pairs from the combined passage-reference pool. Random pairs exclude every
supplied Tier A and UBS pair in either direction and are drawn without
replacement. They are **presumed controls**, not independently verified
unrelated verses. Then the same RNG shuffles the 148 items and assigns opaque
display IDs. A Tier A machine rank is its position among the 1,960 rows by
existing score descending and candidate ID ascending. The bundle's digest
identifies local judgments, not a scientific validation receipt. Reuse the
same seed, ledger data and Python version to reproduce the batch. An optional
`--seed` changes only the review sampling, not the experiment.

The page shows neither item type, rank, nor score until the active reviewer
saves. Passage content and evidence can still give clues. A local JSON file
contains the reveal fields in plaintext: this is workflow blinding, not an
access-control or adversarial blinding boundary.

## Bundled sample and attribution

The sample has real UBS reference pairs plus explicitly non-production
reference-only Tier A placeholders and randomly selected reference pairs. It
contains no scripture quotations and no research scores. To regenerate, use
`uv run python -m echoes.review.sampling --demo --output <new-path>.json`.
The generator refuses to overwrite an existing file.

The UBS reference adaptation is licensed under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
Source: **UBS Parallel Passage Database, copyright 2023 United Bible
Societies**, [pinned upstream commit](https://github.com/ubsicap/ubs-open-license/tree/3a6edd8212df2e1189037ad39687726990c80d56).
Project Echoes selected a bounded subset, omitted text and word matches, then
remapped and shuffled the references for the blind review queue. See the
[original control notice](../../data/benchmarks/POSITIVE_CONTROLS_NOTICE.md).

## UI checks

Use Node.js 24. From the repository root:

~~~sh
cd app
npm ci
npx playwright install chromium
npx playwright test
npm audit --omit=dev
~~~

Playwright serves the app on loopback, tests blind review, import and exports,
runs axe, applies mobile CPU/network throttling and captures fresh sample
screenshots to the system temp directory.
