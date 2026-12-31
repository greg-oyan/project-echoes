# ADR 0028: Publish the final-discovery pairs as a static public site

Date: 2026-12-30

Status: Accepted

## Context

The `final-discovery-v1` campaign ended with 1,960 Tier A pairs and 100 Tier B
pairs. Until now only aggregate counts were public. The owner approved
publishing Project Echoes on 2026-12-30.

Earlier determinations do not approve publishing MACULA text or annotation
tables, and require a component review for any new public artifact.

## Decision

Publish a static site from `site/`, containing:

- **From the private ledgers:** the two passage references, the ensemble score
  rounded to three places, which kinds of original-language evidence agreed,
  and whether the pair is Tier A or Tier B. Nothing else. Candidate and evidence
  identifiers, token identifiers, traces, glosses and annotation values are
  excluded.
- **Displayed text:** the Westminster Leningrad Codex (public domain) from Open
  Scriptures Hebrew Bible, the Nestle 1904 Greek New Testament (public domain),
  and the World English Bible (public domain). None of it is taken from MACULA.
- **Shared-word highlighting:** lemma identity from the Open Scriptures Hebrew
  Bible (CC BY 4.0) and the Biblical Humanities Nestle 1904 morphology (CC0),
  stored as arbitrary numbers.
- **Existing links:** the OpenBible.info cross references (CC BY 4.0), snapshot of
  2026-12-28, filtered to 15 or more votes, plus a per-verse count. This is a
  background drawing. The campaign's own knownness check used the pinned
  2026-07-12 snapshot and is unchanged.

`scripts/build_public_site_data.py` builds the data and refuses any ledger whose
SHA-256 does not match the authenticated Stage 9 inventory.

## Wording

The site says that no scholar has reviewed the pairs, that a match shows two
verses are built alike and not that one writer had read the other, and that the
pairs are not claimed to be new. Tier B pairs are labeled as runners-up that
missed at least one check.

The refrain groups are a presentation aid. They were assigned after the run by
wording rules in the build script, and changed no score, tier or threshold.

"421 of 2,060 pairs land within two verses of an existing link" was computed
after the run against the December snapshot. Random verses drawn from the same
pair of books averaged 108 over eight draws. It is descriptive, not a
preregistered test.

## Consequences

Human review remains incomplete, and this publication does not count toward it.
The private archive, dossiers and evidence ledgers stay private. The older local
Public Explorer and Review Console are unchanged.

The site is served from the owner's website repository at
<https://greg-oyan.github.io/project-echoes/>, as a copy of `site/`.
