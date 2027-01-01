# ADR 0030: Publish the verse lookup, and move the experiment to Brenton's Greek

Date: 2026-12-31

Status: Accepted

Supersedes: the source, publication and licensing parts of
[ADR 0029](0029-explore-links-between-the-testaments.md). Its boundary still stands: this work is
outside `final-discovery-v1`, and nothing in it is added to the 2,060 pairs.

## Context

ADR 0029 published 29 leads from the search between the Testaments. The other 471 of the 500
strongest matches hadn't been looked at closely, a reader couldn't look up a verse of their own, no
scholar had been given a way to judge the leads, and the Greek text used had no Ecclesiastes. On
2026-12-31 the owner asked for all of these to be fixed.

## Decision

**Source.** Use the Greek Old Testament that L. C. L. Brenton printed in 1851, from eBible.org, in
place of `lxx-swete`. It is in the public domain, has every book including Ecclesiastes, and
matches Brenton's own English translation verse by verse. The Swete transcription had verses run
together and thousands of stray characters. Daniel is Theodotion's version, as Brenton prints it.

**Settings.** The locked settings of version 2 are unchanged. The vectors and the test were run
again on the new text. That second look is reported as such, not as a fresh blind test.

**What is published.** The ten closest Old Testament verses for each of the 7,942 New Testament
verses that can be compared, and the same matches from the Old Testament side. The page says that a
computer ranked them and nobody has checked them, gives each a strength in plain words, and shows
every match a list or commentary already has.

**Strength.** Each score is turned into the share of matches with about that score that were already
known, or within two verses of a known link, on the 25 books that had no part in choosing the
settings. It isn't the chance that a match is a real echo, and the page says so. A weak match that
nobody has noted is drawn in grey, so that red doesn't suggest a find.

**What counts as known.** As well as OpenBible.info and the UBS list, 24 commentaries and reference
works are read by a program for verse references. Only the fact that a work cites a pair is kept.
"Not found elsewhere" means not found in those, and the page says that it doesn't mean nobody has
noticed. The 40 leads were also looked up one by one, and carry what that found: "Noticed before" or
"Partly noticed".

**The 500.** Claude, an AI assistant, read the 500 strongest matches that were on neither public list
and sorted them by what seems to explain them. The list is published with that reading, which no
scholar has checked. Eleven more leads came out of it, so there are now 40.

**Review.** A blind review page holds the 40 leads and six pairs drawn at random. It shows what the
computer made of a pair only after the reviewer has judged it. Answers stay on the reviewer's
device until they send them. The same file opens in `app/review_console/`.

## Licensing

The texts shown are in the public domain, apart from the Hebrew of the Open Scriptures Hebrew Bible
(CC BY 4.0). The quotation marks come from the UBS list and some citations from the Tyndale Open
Study Notes, both CC BY-SA 4.0, so `site/data/bible/`, `site/data/between.json` and the
experiment's `leads.json` and `reading.json` are shared under CC BY-SA 4.0. Attribution is on the
site and in `site/data/bible/README.md`.

## Consequences

The published data grows by about 50 MB. It is built by `scripts/build_verse_data.py` and should be
rebuilt only when the method or a source changes. A full Phase 6 still needs its own source review,
alignment validation and preregistration. Human review remains incomplete.
