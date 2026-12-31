# Between the Testaments

A second, separate search. It compares every New Testament verse with every verse of the
Greek Old Testament, by wording and by meaning, to look for links that
[`final-discovery-v1`](../../docs/final-discovery-v1.md) could not find: none of its 2,060
pairs joins the two Testaments.

It is exploratory. It is not part of the frozen run, and nothing here counts toward the
2,060. See [ADR 0029](../../docs/decisions/0029-explore-links-between-the-testaments.md).

## How it scores a pair

Three scores, each put on the same scale within a New Testament verse, then added:

1. Shared Greek headwords, with rare words counting more.
2. Closeness in Greek, by the `bowphs/SPhilBerta` sentence model.
3. Closeness in English, by `BAAI/bge-small-en-v1.5`, counted twice.

## The test

Settings were chosen on Hebrews, tried on Revelation, adjusted on Hebrews and then locked
([protocol](protocol.md)). The other 25 books were scored once. An answer is right if it falls
within one verse of a link with 10 or more votes on OpenBible.info, or of a UBS quotation.

| 25 unseen books | Words alone | Without English | All three |
|---|---|---|---|
| Known links (1,409 verses): right passage in the top 10 | 17.2% | 20.9% | 25.8% |
| The same, typical place among 23,128 verses | 208th | 131st | 85th |
| Quotations (305 verses): right passage in the top 10 | 83.9% | 89.2% | 91.5% |
| Best 100 matches already on a public list | 38 | 71 | 80 |

With the answers shuffled, 1.3% land in the top 10. Over resampled chapters, the gain on known
links from words alone to all three is 6.6 to 10.6 points.

**Changed after the test.** Checking the best matches showed that Greek and English verse numbers
were out of step in places, and that some word lists sat beside the wrong verse. Both were
fixed, the public list was read in both directions, and the locked settings were run again. The
main figure moved from 25.7% to 25.8%. The table shows the second run.

## The leads

The 500 strongest matches that were not within two verses of a listed link were read by Claude,
an AI assistant, which kept 29 and looked each one up in 26 commentaries, a church fathers
collection, older cross-reference lists, book search and articles.

- 24 were already in print in some form, 3 nearly so, and 1 was not found but is ordinary.
- 1 is worth a specialist's attention: 2 Peter 2:22 and 1 Kings 22:38.
- With every English-derived score removed, 25 of the 29 stay in the top three, the rule that
  put them on the list. The other four fall to 4th, 4th, 5th and 8th. The 2 Peter lead stays first.

No scholar has reviewed them. "Not found" means not found in those sources, not new.

## Files

- `bridge.py`: the whole method. `python bridge.py embed`, then `test` or `leads`.
- `numbering.json`: which Greek verse each English and Hebrew verse number matches, where they differ.
- `leads.json`: the 29 leads, with notes and who noticed them.
- `results.json`: the output of `test` and `leads`.
- `protocol.md`: the settings as locked, with their dates and hashes.

`scripts/build_between_data.py` turns these into `site/data/between.json` and checks every
displayed line against its source.

## Limits

- Ecclesiastes is missing from the Greek transcription, so nothing links to it.
- The language models may have met these verses, and commentary on them, in training.
- The answer key is readers' votes, not scholarship.
- The verse-number table was made by matching sentences by meaning, in order. It is good, not perfect.

## Sources

Greek Old Testament: Swete, from [lxx-swete](https://github.com/nathans/lxx-swete) (CC BY-SA 4.0).
Its headwords: [GreekResources](https://github.com/openscriptures/GreekResources) (CC BY 4.0).
Greek New Testament: [Nestle 1904](https://github.com/biblicalhumanities/Nestle1904) (text public domain,
lemmas CC0). English: World English Bible (public domain). Links: OpenBible.info (CC BY 4.0).
Quotations: [UBS Parallel Passages](https://github.com/ubsicap/ubs-open-license) (CC BY-SA 4.0), references only.
`leads.json` and `site/data/between.json` quote lxx-swete and are shared under CC BY-SA 4.0.
