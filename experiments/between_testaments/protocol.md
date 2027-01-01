# Settings as locked

The two notes below are copied as they were written, each before the books it names were scored.

## Version 1

SHA-256 `d224b6c8d6b0d9e9b5476374208d1f577fb00be320943a4cf27221ae54b3d841`

```text
Frozen 2026-12-31T07:35:07Z, before any Revelation score was computed.
Primary method: z(words tf-idf cosine) + 1*z(Greek meaning, SPhilBerta) + 2*z(English meaning, bge-small-en-v1.5), verse to verse.
Comparisons reported: words alone; Greek meaning alone; English meaning alone; words+2*Greek; 1/1/1.
Answer key: OpenBible.info Revelation-to-OT links with 10+ votes; hit = within 1 verse; candidates = 23,128 Swete LXX verses.
Primary measures: share of verses with a right answer in top 10; median rank. Paired bootstrap (10,000) on the difference from words alone.
One run. No changes after seeing the result.
```

Result: on 156 Revelation verses with known links, the right passage was in the top 10 for 39%,
against 28% for words alone.

## Version 2

SHA-256 `ef8a4fe7f2cba9991d6293aa7ababc4ec4d1d737e28ab6180bfb043d66558155`

```text
Version 2, frozen 2026-12-31T18:12:55Z, before any verse outside Hebrews and Revelation was scored.
Change from version 1 (chosen on Hebrews only, middle of a broad plateau): idf^0.75; verse length floor 0.5 x median; word z-score softly capped, 15*tanh(z/15). Blend unchanged: words + Greek meaning + 2 x English meaning.
Test: the 25 NT books other than Hebrews and Revelation. Answer key: OpenBible links with 10+ votes for verses without a UBS quotation (allusions); UBS parallels (quotations), reported apart. Hit = within 1 verse.
Primary: top-10 share on allusions, version 2 minus words alone, chapter-level bootstrap. Secondary: version 2 minus version 1; share already known (any non-negative vote, within 2 verses) among the best 100/500/1000 verse matches overall.
One run. No change after seeing it.
Candidate list rule: per NT verse the 3 best OT verses; drop any within 2 verses of a listed link of that verse (any vote count, negatives included) or of its neighbours up to 2 verses away, or of a UBS parallel.
```

Version 2 did little better than version 1 on known links (25.8% against 25.5%). What it improved was
the top of the list: 80 of its best 100 matches were already on a public list, against 58.

## After the test

The settings have not changed since. The inputs have, three times, and each change came after the
results were known:

1. Greek and English verse numbers were out of step in places, some word lists sat beside the wrong
   verse, and the public list was read in one direction only. With those fixed, 25.7% became 25.8%.
2. The Greek Old Testament was changed from Swete's edition to Brenton's
   ([ADR 0030](../../docs/decisions/0030-publish-the-verse-lookup.md)), and it became 26.1%.
3. The two Testaments' lists filed about 110 words under different headwords, and some verses had lost
   part of their list. With one headword for each printed word
   ([ADR 0031](../../docs/decisions/0031-one-headword-for-each-word.md)), it became 25.9%.

Results are in [README.md](README.md).
