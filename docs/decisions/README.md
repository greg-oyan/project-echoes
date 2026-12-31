# Architecture and research decision records

Decision records preserve durable methodological, data, licensing, architecture, and claim-governance choices. They explain why a choice was made and make later revisions explicit rather than silently rewriting project history.

## Process

1. Copy the template below into the next zero-padded file, for example `0005-source-version-policy.md`.
2. Use one of: `Proposed`, `Accepted`, `Superseded by ADR NNNN`, `Deprecated`, or `Rejected`.
3. Cite the evidence and affected configurations or schemas.
4. Obtain normal code review and pass the active milestone gate.
5. Supersede an accepted decision with a new ADR; do not erase it.

## Template

```markdown
# NNNN — Short decision title

- Status: Proposed
- Date: YYYY-MM-DD
- executing_agent: Codex | Claude | ChatGPT | Human | Mixed

## Context

## Decision

## Rationale

## Consequences

## Alternatives considered
```

## Current records

- [0001 — Primary corpus boundary](0001-primary-corpus-boundary.md)
- [0002 — Layered corpus strategy](0002-layered-corpus-strategy.md)
- [0003 — No LLM primary discovery](0003-no-llm-primary-discovery.md)
- [0004 — Local-first architecture](0004-local-first-architecture.md)
- [0005 — Select pinned MACULA Hebrew node data](0005-macula-hebrew-source-selection.md)
- [0006 — Derive canonical Hebrew token identifiers](0006-canonical-token-identifiers.md)
- [0007 — Preserve source forms and derive conservative Hebrew analytical forms](0007-hebrew-normalization-policy.md)
- [0008 — Apply approved methodological amendments](0008-methodology-amendments.md)
- [0009 — Supply Ketiv readings from OSHB keyed to MACULA word-number gaps](0009-oshb-ketiv-qere-supplementation.md)
- [0010 — Select pinned MACULA Greek Nestle1904 node data](0010-macula-greek-source-selection.md)
- [0011 — Separate source order from disputed-passage analysis](0011-disputed-passage-segmentation-policy.md)
- [0012 — Defer STEPBible activation](0012-defer-stepbible-activation.md)
- [0013 — Passage identity, membership, and analytical continuity](0013-passage-identity-membership-and-analytical-continuity.md)
- [0014 — Known-link benchmark identity, tiering, mapping, and leakage control](0014-known-link-benchmark-identity-tiering-mapping-and-leakage-control.md)
- [0015 — Transparent lexical retrieval, calibration, and candidate evidence](0015-transparent-lexical-retrieval-calibration-and-candidate-evidence.md)
- [0016 — Sanitized Build Week demonstration export](0016-sanitized-build-week-demonstration-export.md)
- [0017 — Single-node cloud execution exception](0017-single-node-cloud-execution-exception.md)
- [0018 — Close the lexical baseline and authorize final-discovery-v1](0018-close-m7-and-authorize-final-discovery-v1.md)
- [0019 — Defer the LXX bridge and govern the supplemental embedding model](0019-defer-lxx-and-govern-multilingual-e5.md)
- [0020 — Use direct authenticated object trees for production-scale persistence](0020-use-direct-authenticated-object-trees.md)
- [0021 — Authenticate preserved final-discovery artifacts for recovery](0021-authenticated-final-discovery-recovery.md)
- [0022 — Owner-authorized operational recovery with a fixed deadline](0022-owner-authorized-operational-recovery.md)
- [0023 — Authenticate M7 null execution separately from threshold selection](0023-authenticate-m7-null-execution-separately.md)
- [0024 — Bound calibration evidence hydration](0024-bounded-calibration-evidence-hydration.md)
- [0025 — Bound review export disk usage](0025-bound-review-export-disk.md)
- [0026 — Compress review CSV and bound final validation](0026-compress-review-csv-and-bound-final-validation.md)
- [0027 — Preserve evidence before retiring the completed campaign's server](0027-preservation-only-retirement-maintenance.md)
- [0028 — Publish the final-discovery pairs as a static public site](0028-publish-the-final-discovery-pairs.md)
