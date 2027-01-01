# Changelog

All notable changes to Project Echoes are recorded here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses semantic versioning once releases begin.

## [Unreleased]

### Security

- Update `pyarrow` from 25.0.0 to 26.0.1 for GHSA-9v8h-qqgm-4m35 (out-of-bounds
  write in the Brotli decoder). The completed `final-discovery-v1` run used
  25.0.0 and is not re-run.

### Added

- ADR 0030 and `site/verse/`: a lookup page with the ten closest Old Testament verses for every
  verse of the New, seen from either side, marked as already known or not. It lists the 500
  strongest matches that were on no list, each read by an AI assistant, and is built by
  `scripts/build_verse_data.py`.
- `site/review/`: a blind review page where a scholar can judge the leads before seeing what the
  computer made of them. Its batch also opens in `app/review_console/`.
- A print style for the site, and browser tests of it in Firefox and WebKit as well as Chromium.
- Eleven more leads between the Testaments, 40 in all, and a check of every match against 24
  commentaries and reference works.
- ADR 0029, `experiments/between_testaments/` and a new section of `site/`: an
  exploratory search between the Greek Old Testament and the New Testament, kept
  apart from the 2,060 pairs. It adds 29 leads that were looked up, one of them
  worth a specialist's attention. Nothing in `final-discovery-v1` changed.
- ADR 0028 and `site/`: a public site showing all 2,060 retained pairs from
  `final-discovery-v1` with public-domain text, built by
  `scripts/build_public_site_data.py` from the authenticated tier ledgers. No
  score, tier, threshold or review status changed.

### Fixed

- ADR 0031: the two Testaments' word lists filed about 110 words, among them Moses and David,
  under different headwords, and some verses had lost part of their list. Every printed word now has
  one headword. The locked settings are unchanged. Known links in the top ten went from 26.1% to
  25.9%, and the typical place of a known link from 86th to 79th.
- The verse lookup underlines English words that stand for the same Greek word, not words that look
  alike in English.
- Notes on who had noticed each lead now name the verse where a commentary says it. M. R. James (1924)
  is credited with hearing 1 Kings 22:38 behind another early Christian text.
- The lead on 2 Peter 2:22 says what Callan's footnote covers and that both chapters have false
  prophets. Its count of shared words was checked in Rahlfs' edition too.
- A lead's label in the verse lookup no longer contradicts its note: 28 of the 40 said "Not found
  elsewhere" above a note naming who had noticed them, or come close.
- On the front page, Hebrew words joined by a hyphen no longer go missing in Safari's engine.
- On a phone held sideways the front page sets the text beside the drawing, at the right brightness.
- The drawing comes back if the graphics card drops it, and lowers its quality only where that helps.
  Browsers without WebGL get still pictures, taken by `app/stills.mjs`.
- The lookup keeps the chosen verse in view in its chapter when the typeface loads late.

### Changed

- The search between the Testaments now uses Brenton's Greek Old Testament of 1851, which is in the
  public domain and has Ecclesiastes, in place of `lxx-swete`. The locked settings are unchanged.
  Known links in the top ten went from 25.8% to 26.1%.

- ADR 0027 records the separately authorized preservation-only retirement
  maintenance after the completed campaign's recovery deadline. Keep that
  deadline and original evidence unchanged, use a bounded rescue session, and
  require the unchanged cleanup verifier plus verified off-server preservation
  before retiring the exact dedicated resources. B2 and scientific policy are
  retained. The unchanged cleanup verifier subsequently passed with its receipt
  hash retained in the ADR. The owner authorized early poweroff after verified
  preservation, audit supplementation and closed-log closeout, keeping the
  twelve-hour fallback unchanged. The completion hook was armed on September 30
  without restarting the active worker. The final closeout was authenticated
  from B2 on October 1: its verified receipts establish cleanup, preservation of
  207,103 entries in 27 shards and 114 compressed parts, the operational audit
  supplement, and final log closeout. Verification authenticates the retained
  full-readback proofs without repeating the complete archive download. The
  latest stopped state is owner-reported; no resource deletion has occurred.
  Human review and scientific acceptance requirements remain unchanged.

- Authenticate the 2026-09-24 finalization receipt and selected private review
  delivery. Record the matching terminal checkpoint transfer inventory
  (689 objects, 92,540,069,172 bytes), proof hashes, and the 217-file private
  handoff without publishing source-bearing artifacts. A bounded B2 inventory
  and six-file critical-proof recheck passed without a new full content check.
  The full package remains in B2, and the provider independently confirmed
  the instance is stopped after retrieval. Human review remains incomplete.
  No destructive cleanup gate or deletion is claimed, and scientific policy
  remains unchanged.

- Record the sanitized 2026-09-24 final-discovery handoff snapshot in readable
  and machine-readable run-status files, with aggregate counts and retained
  proof hashes. Update the README's stale milestone summary. All 11 stages
  and passing all-stage validation are recorded; finalization, delivery, and
  human-review completion remain unconfirmed. Record the owner's confirmation
  that the instance is stopped and scope current synchronization to GitHub/B2.
  This is a documentation handoff only and changes no scientific or implementation
  policy. Restore identical thin AGENTS/CLAUDE summaries and the detached-running
  rules; the scoped recovery details remain in the master plan and ADR 0022.

- ADR 0026 stores the complete production review CSV as deterministic lossless
  gzip, preserving exact decompressed CSV bytes and canonical logical hashes.
  Stage 9 measures the compressed size and reserves validation scratch before
  allocation. Strict validation uses bounded typed Arrow inserts, shared
  per-invocation upstream authentication and phase-boundary disk checks.
  The exact eight-stage successor preserves prior artifacts and the fixed
  recovery deadline; packaging remains hardlink based with exact B2 verification.

- Bound Stage 9 review export disk use after its production ENOSPC failure
  (ADR 0025): compressed temporary partitions, bounded Parquet-first output,
  and an exact CSV allocation check retaining the 80-GiB reserve. Keep all
  review rows, CSV bytes, logical digests and scientific decisions. Prepare
  authenticated reuse of eight completed stages under the original deadline.
  The repair is locally prepared; final production results remain unverified.

- Repair final-discovery Stage 7 evidence export by separating narrow calibration
  joins from bounded hydration of full evidence records (ADR 0024). Preserve
  scientific outputs, ordering, thresholds and the 4-GiB DuckDB limit. Prepare
  authenticated reuse of all six completed stages with immutable payload
  hardlinks, independent completion/provenance records and a fresh namespace.
  Retain prior failures, the original recovery deadline and the 80-GiB floor.
  This repair is locally prepared; production completion remains unverified.

- Correct final-discovery's interpretation of the canonical M7 no-qualified-
  threshold sentinel (ADR 0023). Independently authenticate retained source
  null execution and exact candidate outcomes, preserve false/infinity values,
  and pass that proof through calibration and strict validation. Prepare reuse
  of completed Stages 1–5 under a new code identity without recomputing them or
  resetting the original recovery deadline. This repair is local and has not
  yet been deployed. The exact authenticated successor reserves the full
  original modeled artifact budget plus the unchanged 80-GiB disk floor;
  fresh and other runs retain the 280-GiB initial-space requirement.

- Prepare authenticated recovery of completed final-discovery Stage 1/2
  artifacts and the previously validated M7 projection (ADR 0021). Reuse
  preserves original completions and artifact provenance, publishes fresh
  authenticated completion records, and retains all scientific validators,
  frozen thresholds, resource limits, and shutdown safeguards. This local
  recovery change has not yet been deployed.

- Record the owner's 2026-09-20 operational recovery authorization (ADR 0022):
  remove dollar ceilings, manual verified-cost inputs, and billing-API
  prerequisites; allow monitoring and necessary recovery through verified
  delivery without startup-only or repeated approval stops. Replace the
  resettable per-launch 96-hour allowance with one persistent overall
  96-hour recovery deadline, from the recorded first boot at
  `2026-09-21T02:46:42Z` through `2026-09-25T02:46:42Z`, including downtime
  and all retries. Exact-target
  success/terminal-failure/expiry poweroff preserves evidence; scientific
  acceptance, frozen policy, actual provider permissions, and data protection
  remain unchanged. The historical M7 contract remains recorded separately.

- `final-discovery-v1` documentation now fixes the active UBS role to its
  24-row reference-only CC BY-SA 4.0 adaptation, with exact attribution,
  modification, and ShareAlike boundaries while keeping upstream biblical text
  and word-match strings inactive. The eight-group 15/3/6 split is explicitly
  descriptive: all six test rows form one correlated leakage group and have no
  independent original-language adjudication. Campaign documentation also
  records verse-only primary scope, candidate-universe-conditioned inference,
  multilingual/English transfer and exposure limits, ancient-language validity
  limits, the no-production/no-paid-compute boundary, and bounded dossiers for
  the first 100 score-ranked Tier A rows plus all Tier B rows alongside the
  complete retained-candidate CSV/Parquet ledger.

- ADR 0020 replaces production-scale stage and final archive materialization
  with direct authenticated object trees. Immutable stage artifacts are staged
  by same-filesystem hardlink, inventoried exactly, uploaded to registered
  prefixes, and accepted only after `check_tree` equality (including
  download-based B2 content verification). Stage 11 now uploads
  `package/` beside `package-receipt.json` with format
  `authenticated_directory_v1`; no per-stage or final tar is created, and
  `CampaignRunResult.package_path` identifies that receipt. This changes only
  storage and transfer mechanics: scientific artifact bytes, stage identities,
  detectors, nulls, tiers, configuration, and preregistration remain
  unchanged. Exact transport-interrupted partial prefixes can now resume by
  adding only absent objects with immutable/checksum-aware semantics, after
  which the complete tree is download-verified. Existing objects are never
  replaced or deleted, conflicting or unexpected objects remain blocking, and
  checkpoint receipts record `resumed_partial` separately.
  Stage 11 now also publishes its post-package campaign seal and production
  all-stage validation as authenticated checkpoint supplements. A stable
  `finalization-receipt.json` binds that remote payload while UUID-named
  per-attempt receipts preserve the actual new/resumed/existing transfer
  action; cleanup requires reverifying this checkpoint and retaining both
  receipt forms before the server can be deleted.
  Production now also rejects a direct foreground CLI by authenticating the
  exact systemd cgroup and immutable launch intent, verifies Python 3.12 plus
  every registered model-package version before launch, and binds a one-shot
  base-B2-namespace inspection into that intent. A separate non-destructive
  cleanup verifier reauthenticates the terminal checkpoint inventory and its
  small finalization records before owner-approved server destruction.

- Milestone 7 is formally closed as a technically successful, canonically
  sealed, scientifically negative/incomplete lexical experiment. The frozen
  1,248,779-candidate result has a zero-row strict queue, zero strict
  validation errors or warnings, no applicable RRF threshold satisfying the
  registered maximum empirical-FDR policy under both null families, and no
  post-result threshold weakening. The historical positive acceptance gate
  remains unmet. ADR 0018 amends the existing Milestone 8–16 plan to authorize
  a separately preregistered `final-discovery-v1` campaign while preserving M7
  exactly.

- ADR 0017 is amended from its original CCX43 selection because
  CCX43, CCX53, and CCX63 are unavailable to the owner's Hetzner account. The
  active Milestone 7 execution appliance is now an owner-provisioned CCX33 in
  Hillsboro, with Ashburn as fallback: Ubuntu 24.04, 8 dedicated AMD vCPUs,
  32 GiB RAM, 240 GB SSD, DuckDB 22 GiB, `MemoryHigh=26G`,
  `MemoryMax=28G`, a six-thread machine ceiling, 120 GiB launch floor, and
  checkpoint-bound safe stop below 25 GiB. The actual frozen thread count
  remains exactly one. Owner-supplied rates set formal gross ceilings of USD
  12.816 per 48-hour worker, USD 19.224 per 72-hour lifecycle, and USD 38.448
  for two lifecycles; the separate USD 25.00 credit leaves estimated exposure
  of USD 0.00 after one and USD 13.448 after two. This is operational only:
  the frozen scientific configuration and hash, scientific pipeline stages,
  protected database, corpus, passage, staging, checkpoint, generated-data and
  final-output transfer entries, promotion and recovery semantics, strict
  validation, and acceptance criteria remain unchanged. Only scoped
  tracked-file manifest metadata is refreshed.

### Added

- A standalone preproduction Output J draft at
  `outputs/publications/output-j-final-discovery-v1-preproduction.md` freezes
  the required candidate-selection, threshold/expected-noise, Tier A, Tier B,
  rejection, false-positive, artifact, formulaic, genre, common-vocabulary,
  scoring-lesson, limitation, and publication sections. Production and human
  review fields remain explicit placeholders; no candidate result is invented.

- ADR 0018 and
  `outputs/reports/milestone-7-closure-postmortem.md` record the post-M7
  methodological decision, canonical hashes and B2 archive, benchmark and
  null scope, zero-row queue, sensitivity outputs, resource/recovery history,
  composite production provenance, supported and unsupported conclusions, and
  the strict separation between statistically eligible Tier A and exploratory
  Tier B review rows.

- Safe single-node cloud execution preparation for the interrupted Milestone 7
  recovery. ADR 0017 and `docs/cloud-execution.md` preserve the local-first
  architecture while authorizing an owner-provisioned Ubuntu 24.04 Hetzner
  CCX43 as the initial, now-superseded narrow execution exception. The
  contract records explicit
  machine, memory, thread, disk, wall-clock, cost, checkpoint, status, abort,
  output, and retention field for every heavy milestone, treating unresolved
  future fields as launch blockers; fills every previously blank master-plan
  `time_budget`; and prohibits another real M7 run on the under-provisioned
  Windows laptop. Manifest-driven WinSCP transfer, systemd execution, one-shot
  status and validation, result packaging, and fail-closed Linux/DuckDB
  portability checks live under `cloud/`. The source-specific private
  processing determination excludes raw acquisitions and preserves the public
  release boundary. Explicit Windows/POSIX resource implementations fix Ubuntu
  typing; a transactional six-view passage rebind has pre/post database
  receipts; signal-aware atomic writes, pre-promotion strict validation, and
  retained recovery checkpoints prevent invalid or interrupted work from
  becoming canonical. A durable promotion journal closes the filesystem/DuckDB
  commit gap with a unique transaction marker and exact manifest/catalog
  identities: bounded restart recovery retains a wholly exposed canonical run,
  restores an unexposed tree to its exact staging path, and rejects ambiguous
  state without deletion. Active-or-archived recovery is retry-safe, while a
  failed, timed-out, signaled, OOM-killed, or otherwise non-successful systemd
  result remains gate-blocking. Restricted data, local databases, staging, and
  checkpoints remain untracked and are never automatically deleted.

- One-shot Milestone 7 operations tooling and a bounded candidate-ranking
  storage correction after sole-worker attempt 5n. The failed resume
  authenticated the existing recovery inventory and produced 2,535 aligned
  parts for each candidate artifact through the sorted 975,000-candidate
  prefix before DuckDB exhausted memory while repeatedly expanding a lazy
  global-rank view. The unchanged baseline and eight ablation window
  expressions are now materialized once in the existing spill-controlled
  temporary DuckDB database, after which bounded ID lookups read the table.
  Resumed leaves are still regenerated and compared logically. One-shot
  status, detached-start, and structural-validation PowerShell commands make
  long-run ownership explicit without polling. No frozen scientific
  configuration, candidate identity, score, rank, threshold, or
  preregistration value changed.

- Bounded Windows reader-lock tolerance for the ignored Milestone 7 resume
  progress marker. Sole-worker attempt 5l authenticated the preserved staging
  inventory and primary checkpoint, then failed closed when one live
  diagnostic rewrite received `PermissionError`; its stderr, failed execution
  sidecar, and complete 10.91-GB staging tree remain preserved. Marker writes
  now retry only transient permission failures for at most ten attempts and
  2.25 seconds, while other operating-system errors fail immediately and a
  persistent denial retains the original fail-closed behavior. Frozen
  scientific configuration, preregistration, scores, ranks, and artifacts are
  unchanged.

- Execution-attempt provenance and exact interrupted-build preservation for
  Milestone 7. A sidecar is created before pipeline work and binds the governed
  source tree, dependency lock, configuration and preregistration, pinned
  datasets and upstream table hashes, all three actual seeds, authenticated
  resume parts and checkpoints, promoted table/file inventories, runtime,
  hardware, warnings, errors, and a bounded `echoes reproduce <run_id>`
  command. Separate failed, recovered-composite, and fresh attempts are
  retained. Archived deterministic-build roots can be authenticated against
  the exact successful execution that produced them, and report acceptance
  requires distinct successful executions rather than copied directories.
  Private recovery checkpoints are quarantined transactionally across
  promotion, DuckDB loading, and manifest finalization, while fresh full builds
  preserve governed staging on error.

- Fail-closed adjacent-bin reconciliation for deterministic float64 detector
  evidence. Sole-worker attempt 5k completed all 26 Tier 3 checkpoint batches,
  all 600 frozen null replicates, calibration, global candidate ranking, and
  four aligned candidate/evidence parts before BM25 recomputation differed
  from the persisted score by one unit at the frozen 12-decimal precision.
  Exact matches remain byte-compatible; an adjacent one-bin result records
  both fixed decimals and the signed delta without changing either score or
  rank; larger or non-finite differences still fail. The failed attempt,
  stderr, posthoc inventory, checkpoints, null results, and partial candidate
  leaves remain preserved.

- Fail-closed Milestone 7 interrupted-build recovery after the fourth atomic
  attempt completed all ranking and sensitivity artifacts but hit a
  708,873,488-byte Rust allocator failure during Tier 3 strata discovery.
  Governed staging adoption now validates and hashes every preserved leaf,
  strata discovery projects one bounded Parquet leaf at a time, and a private
  content-hashed primary-candidate checkpoint prevents repeated recovery work.
  The one lost in-memory aggregate set is reconstructed exactly from persisted
  primary indexes while every regenerated ranking leaf is compared with the
  preserved logical rows; completed critical, Qere/Ketiv, and sensitivity
  stages are skipped. Ranking-derived split provenance is completed for the
  eight zero-ranking passages by an exact, spill-capped anchored mapping lookup
  whose canonical payload matches the original full expansion. After all 968
  regenerated primary batches matched and checkpointed, the repeated allocator
  failure isolated the next global candidate-universe grouping; directory
  inputs now build that identical sorted unique-target mapping one bounded leaf
  at a time. A subsequent 1,827,928,004-byte allocator failure isolated the
  next global per-detector ranking collection; evaluation now streams those
  filtered rows per leaf and produces the same canonically validated target
  and score maps. A later 1,632-byte allocation failure at the final
  critical-core composite exposed cumulative retention of all Tier 3 Python
  result rows. Each unchanged baseline/detector batch now receives a typed,
  identity- and SHA-256-validated private Parquet completion checkpoint and is
  released immediately; validated resumes skip completed detector passes, and
  the assembled governed frame is written and released before null
  calibration. Direct, checkpointed, and resumed outputs are fixture-equal.
  Windows background-launch diagnostics also exposed transient wrapper
  processes whose child workers could persist; two mistakenly overlapping
  resumes failed under combined memory pressure and remain preserved as failed
  attempts. A subsequent sole-worker resume validates every reusable
  checkpoint part by frozen run/configuration/preregistration identity, schema,
  lineage, row count, evaluation IDs, and physical SHA-256 before reuse.
  No frozen scope, method, seed, threshold, null, or acceptance parameter
  changed.

- Bounded Milestone 7 sensitivity materialization after the third unpromoted
  atomic attempt exposed a 13.4-GB global-join spill. The unchanged
  reference-keyed comparison now runs in deterministic
  corpus-pair/detector/query-reference-hash partitions with a 2-GiB
  per-partition spill cap and a pre-query reserve for the governed disk floor
  plus a 256-MiB safety margin. A full-scale operational diagnostic streamed
  all 28.3 million critical-sensitivity rows while retaining more than
  21.3 GB free. The failed attempt, exact staging/spill footprint, absence of
  held-out inspection, and physical-only correction are recorded in ADR 0015
  and the experiment log.

- Build Week demonstration export governance and implementation: ADR 0016
  defines a tracked `demo/data/echoes-demo-v1/` bundle of authenticated run
  metadata, real Tier 3 recoveries, a frozen unreviewed queue sample, and
  Qere/Ketiv and disputed-profile sensitivity examples. The deterministic
  exporter exposes stable lexical feature IDs, positions, frequencies, scores,
  ranks, flags, null comparisons, hashes, and attribution while prohibiting
  source lexical values, reconstructed text, glosses, morphology strings, raw
  records, and local paths. A recursive fail-closed schema validator and tests
  prevent restricted or unresolved redistribution fields from entering the
  public JSON. The export records no candidate review, interpretation, or
  novelty decision and does not begin Milestone 8.

- Milestone 7 pre-heldout implementation closure on 2026-07-13: ADR 0015 and
  the authenticated experiment preregistration now explicitly freeze the
  edition-complete primary verse experiment, full critical-core Greek
  sensitivity, and OSHB-locus-bounded Qere/Ketiv sensitivity. Typed lexical
  artifacts cover directional rankings, candidates, decomposed detector
  evidence, both repeated null families, threshold selection, full Tier 3
  evaluation strata, all eight recomputed ablations, sensitivity comparisons,
  an unreviewed queue, issues, and metadata. The audit-driven closure occurred
  before any held-out result or candidate identity was generated; it adds real
  presumed-negative discrimination, raw and penalty-adjusted RRF provenance,
  analytical-overlap and Benjamini-Hochberg scope, evidence/ablation digests,
  actual split and leakage provenance, and enforced process-memory/thread
  controls. No Milestone 8 review, semantic retrieval, embedding, or novelty
  decision has begun.

- Directional remove-English counterfactuals are now stored once on each
  content-hashed bridge ranking and exposed through the derived
  `lexical_directional_english_ablation` DuckDB view. The eight governed
  candidate-pair ablations remain typed rows in `ablation_results`; strict
  validation rejects any reintroduced directional duplicates. Frozen ranking
  and candidate hashes are unchanged. This lossless physical normalization
  removes a projected 6.589 GiB of redundant production output after two
  incomplete atomic attempts established that the duplication could violate
  the mandatory 10 GiB free-disk floor.

- Milestone 6 known-link benchmark implementation completed on 2026-07-13:
  ADR 0014
  governs stable source-record, relationship, endpoint, pair, and mapping
  identities; strict benchmark configuration and ten typed Parquet/DuckDB
  artifacts preserve source direction, duplicate provenance, tier permissions,
  reference schemes, mapping uncertainty, leakage groups, deterministic
  non-row-random splits, presumed negatives, and evaluation-metric metadata.
  The CLI now supports governed benchmark ingestion, strict validation, Tier 1
  placeholder validation, split and presumed-negative generation, summaries,
  and relationship/mapping inspection. PR #7 remains open and unmerged at
  `https://github.com/greg-oyan/project-echoes/pull/7`; CI run
  `29235763865` succeeded for commit
  `a680c0b4c14cb6e3bab7e8b5305fd6a516ec37de`, with the quality job completing
  in 32 seconds. No Milestone 7 work has begun.

- Two complete Milestone 6 builds reproduced run
  `benchmark-v1-dff1d3ef650c8ccd4930`, benchmark version
  `known-links-v1-dff1d3ef650c`, every logical table hash, every content-table
  physical hash, and every row count. Wall times were 551.3 and 533.7 seconds;
  persisted pipeline runtimes were 501.93041979987174 and
  479.37766140000895 seconds. Both builds reported 672,790,515 bytes and strict
  validation returned zero errors, zero warnings, and 18 informational findings.
  Metadata Parquet differed physically only because it retains measured runtime
  telemetry; its registered logical content remained identical.

- The validated benchmark contains 344,799 source records and relationships,
  689,598 endpoints, 1,379,196 endpoint mappings, 4,561,525 leakage memberships,
  1,723,995 split assignments, 29,275 presumed negatives, 18 informational
  issues, and one metadata row. Mapping statuses are 639 profile exclusions,
  781 partial, 1,371,984 provisional, 5,756 missing-target, and 36 unresolved
  reference mappings. The source graph contains 187,117 OT–OT, 84,369 NT–NT,
  and 73,313 cross-testament relationships.

- The exact OpenBible.info Tier 3 snapshot
  `snapshot-2026-07-12-sha256-18e63e370308` was audited and acquired from the
  official cross-reference archive under CC BY 4.0. The archive SHA-256 is
  `18e63e370308868391a8458cfa7454e3b29bb8f94c0ca11dcac2d267d449c492`;
  its sole extracted file has SHA-256
  `eb7a78dbd5a8a88f1a87689de11f6d87806dc9fa20c3e88f7800665deb6b5c37`.
  All 344,799 observed records contain references and signed integer votes, not
  biblical quotation text. OpenBible remains weak supervision and broad
  knownness support only: it is not scholarly truth, primary evaluation, or a
  route to Tier 1.

- The project-curated Tier 1 quotation file remains the approved header and
  zero data rows. Its schema-v1 header-only SHA-256 is
  `7d687548139586fe97479429e121e89c2a3f4494806e7e0aaa7ee3e72ea5136b`.
  Typed future-row checks use synthetic fixtures only; population, independent
  scholarly review, and curation remain human work. No copyrighted UBS,
  Nestle-Aland, or comparable quotation appendix was copied or reconstructed.

- PR #6, the accepted Milestone 5 passage implementation, merged to `main` as
  `00f5e84a4a83227585bd77dd9a08a0567cd58a7f` before Milestone 6 began. Its
  post-merge source, corpus, supplement, and passage anchors remained unchanged.

- Milestone 5 passage segmentation: an accepted schema-v1 pipeline now derives
  clause, sentence, verse, two-verse, and five-verse units across six governed
  Hebrew/Aramaic and Greek profile/reading streams. ADR 0013 establishes
  content-derived passage identity, authoritative exact membership,
  language-aware reconstruction, distinct physical succession and analytical
  continuity, and explicit Ketiv sensitivity exclusions. Deterministic
  book-partitioned Parquet artifacts and transactional DuckDB views expose
  passages, 21,530,271 membership rows, adjacency, exclusions, issues, and run
  metadata; the CLI supports full or exact-scope generation, strict persisted
  validation, summaries, passage display, reconstruction, and membership
  inspection.

- Milestone 5 full-corpus acceptance produced run ID
  `passages-v1-00e261abea9ed44ef087` twice from the pinned inputs: 914,497
  passages, 913,445 adjacency rows, 148,948 explicit exclusions, zero
  segmentation issues, and one metadata row. Both strict validations completed
  with zero errors, warnings, or informational findings. All six logical table
  hashes, all five deterministic content-table physical hashes, and all 3,570
  non-metadata leaf hashes agreed. The metadata Parquet physical hash alone
  changed because it contains the measured runtime; its logical hash excludes
  that registered telemetry and remained stable. The two generations took
  2,245.249 and 2,225.401 seconds, each reporting 627,780,157 output bytes;
  strict validation took 743.4 and 749.5 seconds.

- Milestone 4 governance closure after PR #4 merged to `main` as
  `0eb04697eb2c3d6cb70a96e85ff25c4d0a44a27b`: the completed OSHB
  Ketiv/Qere supplement, generic beside-not-over annotation and
  conflict-preservation infrastructure, explicit Ketiv structural mappings,
  unresolved-alignment reporting, separate versification crosswalk,
  source-native identities, deterministic analysis streams, and unchanged
  primary-corpus digests now form the acceptance basis. ADR 0012 records the
  owner-approved deferral of STEPBible activation pending a demonstrated
  missing capability, exact-file selection, measurable benefit, file-level
  provenance and licensing review, and a conflict-preserving integration
  design. The deferral is neither rejection nor a licensing determination.
  Milestone 5 structural-uncertainty constraints are documented without
  implementing passage generation.

- Milestone 4 Part 1, OSHB Ketiv/Qere supplement (ADR 0009, ratified):
  governed canonical-byte acquisition of openscriptures/morphhb at pinned
  commit `3d15126` (42 files, externally verified anchors); a supplement
  adapter keying all 1,268 OSHB ketiv words into vacant MACULA word-number
  slots across 1,260 loci (1,245 paired, 6 ketiv-only, 9 qere-only) with
  zero gap violations, 1,254/1,254 exact qere-surface agreement, and zero
  conflicts; `variant_type=ketiv` canonical schema v2 tokens with IDs from
  the shared identity module and no collisions against either corpus; a
  queryable K/Q locus registry with per-locus alignment method and
  confidence (the Milestone 7 `data_quality_status` input); deterministic
  `analysis_reading=ketiv` stream substitution with the qere stream
  byte-identical to its pre-supplement state; a surface/lemma compatibility digest
  (`corpus_content_digest`) recorded for both corpora as permanent
  regression anchors alongside the identity digests; generalized
  supplementary annotation-alignment tables enforcing the beside-not-over
  contract with overwrite-attempt failure tests; the first governed
  versification-crosswalk instance (39 OSHB-to-MACULA book mappings with
  method and confidence); and a validated segmentation declaration of the
  initial MRK 16:20-to-16:99 source-order declaration, now superseded by the
  separate source-successor and forbidden analytical-boundary policy below.
  Hebrew and Greek identity digests, surface/lemma digests, and token counts
  (475,911 / 137,779) are unchanged throughout.

### Fixed

- PR #4 repair: OSHB Ketiv token identity now derives from the normalized
  source-native OSIS book identifier (`2Kgs` → `2KGS`) while canonical MACULA
  codes remain separate join keys; the supplement retains both reference
  schemes. A deterministic supplementary structural table maps Ketiv tokens
  to MACULA sentence, clause, and phrase units only through explicit Qere or
  two-sided adjacency consensus, preserving every boundary disagreement and
  leaving OSHB source-native syntax null. A versioned comprehensive analytical
  digest now protects stable Hebrew and Greek downstream fields beside the
  historical surface/lemma compatibility digest. The disputed-passage policy
  now separates source succession from analytical continuity, forbids Mark
  16:20/16:99 multi-verse windows, registers `edition_complete` and
  `critical_core` profiles, and pins reference-gap and future-candidate review
  rules without implementing Milestone 5 passage generation.

- Canonical-byte checksum remediation: the Milestone 2 SHA-256 inventory had been
  computed on a Windows text-mode (CRLF) checkout. Acquisition checkouts now disable
  Git text conversion (`core.autocrlf=false` plus a `* -text` attributes rule), the
  932-file MACULA Hebrew inventory and manifest anchor hashes were recomputed from the
  pinned commit's canonical bytes and externally verified, `validate-sources`
  recomputes canonical hashes when raw data is present locally, and the regenerated
  Milestone 2 report retains the superseded text-mode inventory. The corpus identity
  digest `91e923e6…` and the 475,911 token count were unchanged, and the opt-in
  full-corpus regression now asserts both.

### Added

- Milestone 4 preparation (docs, schema, and tests only): a
  versification-crosswalk schema and validator with alignment method and
  confidence fields, cardinality-constrained mapping types (including
  unmatched, addition, and alternate-structure cases), no data rows, and
  synthetic-fixture tests proving invalid crosswalks fail;
  `docs/versification-crosswalk.md` covering the master plan section 10.5
  hazards; and `docs/milestone-4-execution-plan.md` enumerating the
  STEPBible subset-audit questions that require human licensing judgment,
  deliberately unresolved.

- Milestone 3 MACULA Greek ingestion: governed canonical-byte acquisition of
  release `24.06.17` (commit `b5b7ece`), ADR 0010 selecting the Nestle1904 node
  dataset over the annotation-incomplete SBLGNT representation, an active typed
  Greek normalization policy (lossless punctuation separation, preserved
  elision and crasis, accent-insensitive folded forms, preserved source
  accent regularization), a `WLC`-pattern Greek adapter emitting 137,779
  `GNT_` tokens through the shared source-edition-only identity module,
  Greek Parquet/DuckDB tables with a unified `unified_tokens` cross-corpus
  view, full GNT validation (27 books, 260 chapters, declared edition verse
  gaps, MRK 16:99 shorter ending), `ingest-greek`/`validate-corpus
  --corpus greek|unified`/`corpus-summary --corpus greek` CLI workflows,
  17 scripted spot checks with recorded expectations, an extended opt-in
  full-corpus regression, and a Milestone 3 ingestion report whose token
  count matches the pinned upstream test expectation.

- OSHB Ketiv/Qere governance: a pinned, license-verified `oshb-morphhb`
  manifest entry (supplementary role, planned lifecycle, CC BY 4.0 with public
  domain WLC text, no acquisition) and proposed ADR 0009 describing how OSHB
  ketiv records key into the word-number gaps MACULA preserves (verified at
  2KI 8:10 slot 6), producing `variant_type=ketiv` tokens per canonical schema
  v2 with the Qere stream unchanged, an alignment-confidence field, and
  preserved annotation conflicts. Limitations and review documentation now
  record the interim qere-only exposure and the rubric question 14
  textual-variant obligation.

- Approved pre-Milestone-3 methodology amendments: source-edition-only token
  identity, non-destructive Ketiv/Qere analysis streams, tiered benchmark
  governance, version 1 Septuagint rescoping, empirical null requirements,
  conjunctive rare-evidence rules, English-feature ablation, Pauline chronology,
  Output J, blank milestone time budgets, and thin multi-agent handoff files.
- ADR 0008 records the amendment, its corrections, affected milestones,
  consequences, rejected alternatives, date, and executing agent.
- Full local schema-v2 validation preserved all 475,911 token identities exactly,
  produced a continuous Qere analysis stream, and passed with zero errors or
  warnings; the synthetic paired-reading suite exercises both configured streams.

- Milestone 2 governed MACULA Hebrew acquisition pinned to release `25.08.11` and commit `7ab368fcb14e4ad2e0f784138241a098fb516ec4`, with sparse checkout, non-overwrite behavior, a 932-file receipt, and SHA-256 verification.
- A typed MACULA `WLC/nodes` adapter that maps 475,911 Hebrew/Aramaic source records one-to-one into stable canonical tokens across 39 books and 929 chapters while retaining native identifiers and source provenance.
- Documented Hebrew normalization with immutable source forms, NFD-derived forms, explicit cantillation/vowel handling, combining-grapheme-joiner removal in derived values, and explicit zero-width morphemes.
- Versioned Parquet corpus tables, transactional DuckDB loading, logical and physical table hashes, stable run identities, duplicate prevention, and corpus summary queries.
- `acquire-source`, `verify-acquisition`, `ingest-hebrew`, `validate-corpus`, and `corpus-summary` CLI workflows with safe defaults and machine-readable output modes.
- Full-corpus validation for source/token identity, canonical references and order, coverage, language, normalization, provenance, annotation completeness, hashes, and Parquet/DuckDB agreement.
- Synthetic-fixture unit and integration tests for acquisition safety, adapter edge cases, normalization, deterministic storage, transactional reruns, CLI behavior, and clear failure paths without committing biblical source data.
- MACULA Hebrew licensing and source-selection decisions, canonical-token and normalization documentation, manual spot checks, reproducibility evidence, and a Milestone 2 ingestion report.

- Milestone 1 substantive research charter, layered corpus scope, source/provenance policy, and licensing procedure.
- Strict source-manifest schemas with lifecycle, license, edition, version, hash, duplicate-ID, and raw-data Git-policy validation.
- Preliminary metadata-only governance records for ten planned primary, bridge, supplementary, benchmark, validation, and reception sources.
- `validate-sources`, `list-sources`, and `show-source` CLI commands with filtering and governance summaries.
- Full experiment-governance schema and migrated planned experiment manifests.
- Four accepted decision records, a five-project prior-work comparison, methodological-trap register, and machine-readable literature matrix.
- Fixture-based unit and integration coverage for source and experiment governance failures.
- Source validation in the Makefile, pre-commit gate, and GitHub Actions workflow.

- Milestone 0 repository structure, Python 3.12 `uv` environment, and dependency lock.
- Typer CLI with version, configuration validation, and run-manifest generation commands.
- Pydantic-backed configuration schemas and structured JSON logging.
- Unit and integration tests, Ruff, mypy, pre-commit, and GitHub Actions quality checks.
- Governing master plan, agent instructions, and initial documentation skeleton.

### Known limitations

- MACULA Hebrew normally supplies its preferred Qere reading rather than complete parallel Ketiv material, so the pinned representation cannot support exhaustive Ketiv/Qere comparison.
- Raw MACULA files and full processed token tables remain local and Git-ignored; public redistribution requires a separate field-level rights and attribution review.
- STEPBible and all bridge, textual-witness, and reception sources remain
  inactive. The Milestone 6 local build and determinism gates are validated,
  and its still-unmerged PR #7 has successful CI acceptance evidence. No
  Milestone 7 lexical scoring, embedding, semantic analysis, candidate
  generation, or review-console work has begun.
- Most registered sources still have incomplete licensing or acquisition reviews, as recorded explicitly in `data/manifests/sources.yaml`.
