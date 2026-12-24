# Project Echoes: what was tried, what failed, and what it cost

Status: Draft / Unpublished — proposed / pending Greg's approval

## What Project Echoes set out to do

Project Echoes asks whether a reproducible analysis of the Hebrew and Aramaic
Old Testament and Greek New Testament can surface relationships between
passages that are missing from major cross-reference collections and
underdocumented in accessible scholarship. The aim is to recover established
links as a check, then give reviewers enough evidence to investigate other
pairs. A score can help decide what to read next; it cannot establish authorial
intent, literary dependence, or novelty.
([Master plan, sections 1 and 4](master-plan.md);
[research charter](research-charter.md).)

## What was tried

- **Milestones 0–5: build a corpus that can be checked.** The project set up
  source governance, ingested the MACULA Hebrew and Greek corpora, added an
  OSHB supplement for Hebrew written and read variants, and kept mappings
  between verse-numbering schemes separate from source identifiers. It then
  built reconstructable passage units and kept gaps and uncertain alignments
  explicit instead of filling them in.
- **Milestones 6–7: test a lexical baseline.** The project built a known-link
  benchmark using the OpenBible reference graph as a weak signal, not scholarly
  ground truth. It kept related records together when splitting evaluation
  data and generated presumed negatives. The lexical run retrieved and ranked
  passage pairs using shared words and phrases, checked recovery of held-out
  links, and compared observed scores against repeated null simulations.

The [experiment log](experiment-log.md) records those milestones;
[ADR 0013](decisions/0013-passage-identity-membership-and-analytical-continuity.md),
[ADR 0014](decisions/0014-known-link-benchmark-identity-tiering-mapping-and-leakage-control.md),
and [ADR 0015](decisions/0015-transparent-lexical-retrieval-calibration-and-candidate-evidence.md)
explain the passage, benchmark, and retrieval choices.

The separate **`final-discovery-v1`** campaign reused the sealed lexical
results as one evidence family. It combined lexical, semantic, grammatical,
structural, and anomaly signals for verse pairs, checked knownness and data
quality, and tested whether candidates still qualified after removing explicit
English-derived features. It estimated the false-discovery rate (FDR) by
comparing candidate counts against simulated scores that break agreement
between evidence groups. The estimate applies to the retained candidate set,
not all possible passage pairs.
([ADR 0018](decisions/0018-close-m7-and-authorize-final-discovery-v1.md);
[campaign specification](final-discovery-v1.md#normalization-nulls-and-ensemble).)

The verified handoff records **11 of 11 stages complete** and **zero final
validation errors**. It reports **1,960 statistically eligible Tier A
candidates** and **100 exploratory Tier B candidates**. Tier B did not receive
statistical acceptance. Neither count is a count of discoveries, and absence
from the pinned OpenBible snapshot is not proof of novelty.
([Run status](final-discovery-run-status.md#verified-computational-results);
[machine-readable snapshot](final-discovery-run-status.json);
[limitations](limitations.md).)

## What failed, broke, or hit limits

- **The lexical baseline did not pass its scientific gate.** Milestone 7
  passed technical validation, but no applicable frozen threshold met the
  empirical FDR rule under both required null models. The Greek
  New Testament–to–Greek New Testament stratum had insufficient evidence for a
  recovery claim. The strict review queue was empty; the project did not
  lower the thresholds. This does not show that underdocumented links are
  absent. ([Experiment log](experiment-log.md);
  [limitations](limitations.md#state-after-canonical-milestone-7-closure);
  [ADR 0018](decisions/0018-close-m7-and-authorize-final-discovery-v1.md).)
- **Computational recovery exposed memory and disk limits.** Stage 7 hit its
  DuckDB memory limit while exporting evidence; the repair split calibration
  from the work of loading full evidence rows. Stage 9 ran out of disk space,
  and a later attempt stopped at a space check before writing the full CSV.
  The final export used lossless compression, preserving the original CSV
  bytes on decompression. Strict validation also switched to bounded batches.
  These repairs did not change the scientific thresholds or decisions.
  ([Changelog](../CHANGELOG.md);
  [ADR 0024](decisions/0024-bounded-calibration-evidence-hydration.md);
  [ADR 0025](decisions/0025-bound-review-export-disk.md);
  [ADR 0026](decisions/0026-compress-review-csv-and-bound-final-validation.md).)
- **The benchmark, models, and licensing set limits on interpretation and
  release.** The UBS adaptation contains 24 reference-only pairs. Its test
  rows form one correlated group and lack independent original-language
  adjudication. The multilingual model's performance on ancient languages is
  not independently established, and removing explicit English features
  cannot undo possible exposure during pretraining. The Septuagint (LXX)
  bridge was deferred. The UBS adaptation is permitted with CC BY-SA 4.0
  attribution, a modification notice, and ShareAlike; that permission does not
  extend to restricted corpus material or private source-bearing outputs.
  ([Limitations](limitations.md);
  [ADR 0019](decisions/0019-defer-lxx-and-govern-multilingual-e5.md);
  [data licensing](data-licensing.md).)
- **Human review remains incomplete.** The verified handoff recorded zero
  candidate adjudications. A later maintenance closeout verified evidence
  preservation, not scholarly acceptance. It also did not verify current
  provider state or establish that any resources had been deleted.
  ([Run status](final-discovery-run-status.md);
  [machine-readable snapshot](final-discovery-run-status.json);
  [ADR 0027](decisions/0027-preservation-only-retirement-maintenance.md).)

## What it cost

**No verified actual billing invoice is stored in the repository.** The
recovery record notes that billing API access was denied. The
[recovery runbook](final-discovery-cloud-runbook.md#fixed-overall-recovery-deadline)
says not to fabricate cost data. The figures below are planning amounts,
resource limits, benchmark timings, and verified storage sizes—not charges.

| Record | What it establishes |
| --- | --- |
| Historical Milestone 7 budget | The recorded combined compute and IPv4 planning rate was USD 0.2670/hour. Gross ceilings were USD 12.816 for a 48-hour worker, USD 19.224 for one 72-hour server lifecycle, and USD 38.448 for two separately authorized lifecycles. A separate USD 25.00 account credit gave estimated cash exposure of USD 0.00 after one lifecycle and USD 13.448 after two. None is an actual bill. ([Master plan, section 34](master-plan.md); [ADR 0017](decisions/0017-single-node-cloud-execution-exception.md).) |
| Final-discovery recovery authorization | The [frozen experiment config](../config/experiments/final-discovery-v1.yaml) records a USD 75.00 budget field. [ADR 0022](decisions/0022-owner-authorized-operational-recovery.md) removed the dollar ceiling and billing prerequisites for the authorized recovery. The operational limit was one 96-hour window, including downtime and retries, not 96 hours of billed compute. The host specification was 16 dedicated vCPUs, 64 GB advertised RAM, and a 360 GB advertised SSD; the campaign ceiling was 12 CPU threads. The launch requirement was 280 GiB free with an 80 GiB checkpoint floor, subject to the documented exceptions for exact recovery successors. ([Recovery runbook](final-discovery-cloud-runbook.md#frozen-execution-contract).) |
| Preproduction measurement and projection | A local text-free benchmark took 51.834 seconds. The runbook's production planning range was 32.600–64.600 hours, with 130.235 GiB projected for persistent artifacts plus the M7 input. These are not measurements of production runtime or billed storage. ([Recovery runbook resource gate](final-discovery-cloud-runbook.md#measured-preproduction-resource-gate).) |
| Verified transfer and preservation sizes | The full private final package was 92,539,897,055 bytes; the selected private review handoff was 23,897,594 bytes excluding its transport manifest. The subsequent maintenance archive totaled 106,531,871,127 compressed bytes. These are separate inventory measurements, not a combined storage bill. ([Run status](final-discovery-run-status.md); [machine-readable snapshot](final-discovery-run-status.json).) |

## Open decisions before publication

1. **Approve the release scope.** Greg must approve what, if anything, to
   release publicly. The reference-only UBS adaptation has explicit license
   conditions. Candidate links, corpus extracts, private dossiers, and
   source-bearing outputs are not approved for public release by this draft.
   ([Data licensing](data-licensing.md);
   [Public Explorer release notes](../app/public_explorer/README.md).)
2. **Choose the root software and documentation license.** This remains an
   owner decision separate from the licenses of the underlying data.
   ([Data licensing](data-licensing.md);
   [limitations](limitations.md).)
3. **Complete and record human adjudication.** Review all 100 Tier B
   candidates as required by the campaign, and adjudicate the additional
   seeded sample of 100 of the 1,960 Tier A candidates from the unchanged
   local ledger. That sample is distinct from the score-ranked Tier A
   dossier selection in the original handoff. Report the tiers separately,
   retain rejections, and make no scholarly finding based on a score or tier
   alone. ([Campaign review requirements](final-discovery-v1.md#review-and-publication-artifacts);
   [run status](final-discovery-run-status.md#storage-and-handoff);
   [Review Console sampling instructions](../app/review_console/README.md).)
