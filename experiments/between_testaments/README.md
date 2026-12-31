# Between the Testaments

A second, separate search. It compares every New Testament verse with every verse of the
Greek Old Testament, by wording and by meaning, to look for links that
[`final-discovery-v1`](../../docs/final-discovery-v1.md) could not find: none of its 2,060
pairs joins the two Testaments.

It is exploratory. It is not part of the frozen run, and nothing here counts toward the
2,060. See [ADR 0029](../../docs/decisions/0029-explore-links-between-the-testaments.md) and
[ADR 0030](../../docs/decisions/0030-publish-the-verse-lookup.md).

**See it:** [look up any verse](https://greg-oyan.github.io/project-echoes/verse/),
[the 40 leads](https://greg-oyan.github.io/project-echoes/#leads), and
[a blind review page](https://greg-oyan.github.io/project-echoes/review/) for scholars.

## How it scores a pair

Three scores, each put on the same scale within a New Testament verse, then added:

1. Shared Greek headwords, with rare words counting more.
2. Closeness in Greek, by the `bowphs/SPhilBerta` sentence model.
3. Closeness in English, by `BAAI/bge-small-en-v1.5`, counted twice.

## The test

Settings were chosen on Hebrews, tried on Revelation, adjusted on Hebrews and then locked
([protocol](protocol.md)). An answer is right if it falls within one verse of a link with 10 or more
votes on OpenBible.info, or of a UBS quotation.

| 25 books not used for tuning | Words alone | Without English | All three |
|---|---|---|---|
| Known links (1,424 verses): right passage in the top 10 | 16.9% | 20.0% | 26.1% |
| The same, typical place among 22,967 verses | 204th | 128th | 86th |
| Quotations (305 verses): right passage in the top 10 | 83.6% | 89.8% | 91.5% |
| Best 100 matches already on a public list | 37 | 68 | 83 |

With the answers shuffled, 1.1% land in the top 10. Over resampled chapters, the gain on known
links from words alone to all three is 7.3 to 11.1 points.

**Changed after the test.** The first run, on Swete's edition of the Greek, scored 25.7%. Checking its
best matches showed that verse numbers were out of step in places. With that fixed it scored 25.8%.
Then the Greek was changed to Brenton's edition, which is cleaner and has Ecclesiastes, and the table
shows that run. The locked settings were the same each time.

## What is known about each match

`noted.py` reads 24 commentaries and reference works for verse references, and a match counts as
known if one of them cites it, if it is on OpenBible.info's list, or if it is on the UBS list of
quotations. Most of the ten matches the site shows for a verse are not known: 70,478 of 79,420.
Most of those are weak, and nobody has checked them.

## The 500

Claude, an AI assistant, read the 500 strongest matches that were on neither public list, and
wrote down what seems to explain each one ([`reading.json`](reading.json)).

| What seems to explain it | Matches |
|---|---|
| The same subject, in ordinary words | 184 |
| One shared word, or little more | 112 |
| A set phrase of the Bible | 78 |
| The same law or teaching | 42 |
| Names, numbers and lists | 38 |
| Looked into, as a lead | 37 |
| The same kind of scene | 9 |

## The leads

The 500 strongest were read twice, once for each edition of the Greek. That gave 40 leads, three from
the first reading alone. Each was looked up in commentaries, a church fathers collection, older
cross-reference lists, book search and articles.

- 28 were already in print in some form, 6 nearly so, and 3 were not found but are ordinary.
- 3 are worth a specialist's attention: 2 Peter 2:22 and 1 Kings 22:38, Revelation 21:26 and
  Psalm 96:7, and Matthew 12:5 and Ezekiel 22:26.
- 39 of the 40 are in the top three for their verse. The other is fifth. With every English-derived
  score removed, 37 are, and all three of those above stay first.

No scholar has reviewed them. "Not found" means not found in those sources, not new.

## Files

- `bridge.py`: the whole method. `python bridge.py embed`, then `test` or `leads`.
- `noted.py`: who has already put two verses side by side.
- `numbering.json`: which verse is which, where the Greek, Hebrew and English editions differ.
- `leads.json`: the 40 leads, with notes and who noticed them.
- `reading.json`: the 500 that were read, and what seems to explain each.
- `results.json`: the output of `test` and `leads`.
- `protocol.md`: the settings as locked, with their dates and hashes.

Three scripts in `scripts/` turn these into the site's data: `build_between_data.py` (the leads, with
every displayed line checked against its source), `build_verse_data.py` (every verse's matches) and
`build_review_batch.py` (the blind review).

## Limits

- The language models may have met these verses, and commentary on them, in training.
- The answer key is readers' votes, not scholarship.
- The headword lists follow another edition of the Greek than the text shown. About one shared word
  in 80 can't be found in the line on the page.
- The commentaries are read by a program, which can miss a reference or misread one.

## Sources

Greek Old Testament and its English translation: L. C. L. Brenton, 1851, from
[eBible.org](https://ebible.org/find/show.php?id=grcbrent) (public domain). Its headwords:
[GreekResources](https://github.com/openscriptures/GreekResources) (CC BY 4.0). Greek New Testament:
[Nestle 1904](https://github.com/biblicalhumanities/Nestle1904) (text public domain, lemmas CC0).
English: World English Bible (public domain). Meanings:
[Dodson's lexicon](https://github.com/biblicalhumanities/Dodson-Greek-Lexicon) (public domain).
Links: OpenBible.info (CC BY 4.0). Quotations:
[UBS Parallel Passages](https://github.com/ubsicap/ubs-open-license) (CC BY-SA 4.0), references only.
Commentaries: the [Free Use Bible API](https://bible.helloao.org), references only.
`leads.json`, `reading.json` and the site's data are shared under CC BY-SA 4.0.
