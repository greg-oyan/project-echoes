# ADR 0031: Give every printed word one headword

Date: 2026-12-31

Status: Accepted

Amends: the preparation of the Greek texts in
[ADR 0030](0030-publish-the-verse-lookup.md). Nothing in `final-discovery-v1` is touched.

## Context

Before the leads were shown to any scholar, the owner asked for every claim to be checked. The check
of 2 Peter 2:22 turned up two faults in how the Greek Old Testament's words were prepared:

- The headword lists split some verses into parts, such as 26:11 and 26:11a in Proverbs. The second
  part replaced the first instead of joining it, so Proverbs 26:11 had lost its dog.
- The two Testaments have separate lists, and they file some words under different headwords. "Moses"
  in the New Testament met only 17 of some 700 verses about him in the Old. The same was true of
  David, Solomon, "golden" and about 100 other words.

The English lines on the verse page had a fault too. They underlined words that matched in English,
which could mark "according" and miss that the sow and the swine are one word in Greek.

## Decision

**One headword for each printed word.** Each verse is lined up with its list word by word. Parts of a
split verse are joined. A word with no partner gets the headword its spelling has in other verses.
`headwords.json` brings the two lists together. Every entry in it was checked by hand.

**The settings stay locked.** Version 2 and its vectors are unchanged. The repair was decided on before
its effect on the test was known, and it is kept although the main score moved from 26.1% to 25.9%.
It is reported as the third change made after the test.

**Underlines follow the Greek.** `scripts/word_links.py` learns which English word stands for which
Greek word, from the verses themselves and the dictionary's definitions. The page underlines only
English words that stand for a shared Greek word, and says so.

**Who noticed each lead.** The notes now name the verse at which a commentary makes the link, and the
site says that many of the modern books were seen only as search excerpts.

## Consequences

The ranking, the strengths and the list of 500 were made again. 446 of the 500 were on the list before;
the other 54 were read by the same AI assistant. The 40 leads are unchanged, but five of them, 2 Peter
2:22 included, are no longer among the 500. Human review remains incomplete.
