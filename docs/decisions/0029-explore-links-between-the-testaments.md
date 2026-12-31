# ADR 0029: Explore links between the Testaments as a separate experiment

Date: 2026-12-31

Status: Accepted. Its source, publication and licensing parts are superseded by
[ADR 0030](0030-publish-the-verse-lookup.md).

## Context

The charter asks for links in meaning as well as wording, and the master plan's Phase 6 uses the
Greek Old Testament as a bridge to the New. [ADR 0019](0019-defer-lxx-and-govern-multilingual-e5.md)
put that bridge off so that `final-discovery-v1` could finish. That run kept 2,060 pairs, none of
them between the Testaments.

On 2026-12-31 the owner approved adding the first bridge experiment to the public site.

## Decision

Keep the experiment in `experiments/between_testaments/`, outside `src/`, the frozen run and its
ledgers. Publish it as its own section of the site, with its own count.

- It uses Swete's edition from `lxx-swete`, not a validated Phase 6 corpus. The Phase 6 exit
  gate is not met and none of its tables exist.
- Its leads are not Tier A or Tier B, and are not added to the 2,060.
- The charter's English ablation applies. The site shows each lead's place with and without the
  English model. Leads that fall out of the top three without it are kept and shown as they are.
- Only the 29 leads that were looked up are published. The rest of the 500 are not.

## Wording

The site says that Claude, an AI assistant, read and looked up the leads, that no scholar has
reviewed them, that most were already in print, and that not finding a link in print doesn't
show that it is new. The 2 Peter lead is shown with the case against it.

## Licensing

Displayed Greek Old Testament lines come from `lxx-swete` (CC BY-SA 4.0). Obvious typing errors in
the displayed lines are corrected and listed in `leads.json`. `leads.json` and
`site/data/between.json` are therefore shared under CC BY-SA 4.0, with attribution on the site.
Lines marked as translated from the Greek were translated for the site.

## Consequences

ADR 0019's deferral still holds for `final-discovery-v1`. A full Phase 6 needs its own source
review, alignment validation and preregistration. Human review remains incomplete.
