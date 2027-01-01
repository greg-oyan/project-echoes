# Between the Testaments

A second, separate search. It compares every New Testament verse with every verse of the
Greek Old Testament, by wording and by meaning, to look for links that
[`final-discovery-v1`](../../docs/final-discovery-v1.md) could not find: none of its 2,060
pairs joins the two Testaments.

It is exploratory. It is not part of the frozen run, and nothing here counts toward the
2,060. See [ADR 0029](../../docs/decisions/0029-explore-links-between-the-testaments.md),
[ADR 0030](../../docs/decisions/0030-publish-the-verse-lookup.md) and
[ADR 0031](../../docs/decisions/0031-one-headword-for-each-word.md).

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
| Known links (1,424 verses): right passage in the top 10 | 17.7% | 20.5% | 25.9% |
| The same, typical place among 22,967 verses | 200th | 122nd | 79th |
| Quotations (305 verses): right passage in the top 10 | 85.6% | 89.5% | 91.8% |
| Best 100 matches already on a public list | 37 | 72 | 84 |

With the answers shuffled, 1.1% land in the top 10. Over resampled chapters, the gain on known
links from words alone to all three is 6.1 to 10.2 points.

**Changed after the test.** The locked settings were the same each time, but the texts were repaired
three times:

1. The first run, on Swete's edition of the Greek, scored 25.7%. Checking its best matches showed that
   verse numbers were out of step in places. With that fixed it scored 25.8%.
2. The Greek was changed to Brenton's edition, which is cleaner and has Ecclesiastes: 26.1%.
3. The two Testaments come with separate lists of headwords, which filed some words under different
   ones. "Moses" in the New Testament met only 17 of some 700 verses about him in the Old. About 110
   words were brought together, and every printed word now has one headword: 25.9%. This repair was
   kept because it is right, not for its effect on the score. Of the verses it moved across the line,
   22 came into the top 10 and 24 fell out.

## What is known about each match

`noted.py` reads 24 commentaries and reference works for verse references, and a match counts as
known if one of them cites it, if it is on OpenBible.info's list, or if it is on the UBS list of
quotations. Most of the ten matches the site shows for a verse are not known: 70,412 of 79,420.
Most of those are weak, and nobody has checked them.

## The 500

Claude, an AI assistant, read the 500 strongest matches that were on neither public list, and
wrote down what seems to explain each one ([`reading.json`](reading.json)). Only the three best matches
of each verse were considered, and one match for each pair of chapters.

| What seems to explain it | Matches |
|---|---|
| The same subject, in ordinary words | 181 |
| One shared word, or little more | 123 |
| A set phrase of the Bible | 75 |
| The same law or teaching | 40 |
| Names, numbers and lists | 35 |
| Looked into, as a lead | 35 |
| The same kind of scene | 11 |

## The leads

The list of 500 was read again each time the texts were repaired. That gave 40 leads. Five of them
are no longer in the 500, and 2 Peter 2:22 is one: it falls just below the line. Each lead was
looked up in commentaries, a church fathers collection, older cross-reference lists, book search and
articles. Many of the modern books were seen only as search excerpts, not read in full.

- 28 were already in print in some form, 6 nearly so, and 3 were not found but are ordinary.
- 3 are worth a specialist's attention: 2 Peter 2:22 and 1 Kings 22:38, Revelation 21:26 and
  Psalm 96:7, and Matthew 12:5 and Ezekiel 22:26.
- 39 of the 40 are in the top three for their verse. The other is fourth. With every English-derived
  score removed, 35 are, and all three of those above stay first.

No scholar has reviewed them. "Not found" means not found in those sources, not new.

### The pigs in 2 Peter

The case rests on facts anyone can check:

- Dog, pig and washing meet in two verses of the Greek Old Testament, 1 Kings 21:19 and 22:38. That
  holds in Brenton's edition, in Swete's and in Rahlfs'. The Hebrew has no pigs in either verse, and
  the washing only in 22:38.
- 2 Peter 2 opens with false prophets, and in 1 Kings 22 false prophets send Ahab to his death.
  Commentaries already cite 1 Kings 22 at 2 Peter 2:1, among them Hillyer (1992, p. 184) and
  Wojciechowska and Rosik (2024, p. 275).
- 1 Kings 22:38 is the first choice for 2 Peter 2:22, just ahead of Proverbs 26:11, which everyone
  cites. On shared words alone it is second. If the English score counted 2.5 times instead of
  twice, Proverbs would be first.
- Every verse has a first choice, so coming first proves little. Of matches with about this score,
  one in three is a known link or right beside one.
- A lost gospel, probably of the second century (Papyrus Oxyrhynchus 840), has dogs, pigs, prostitutes
  and washing in one sentence. In *The Apocryphal New Testament* (1924) M. R. James wrote that it
  reminded him of 1 Kings 22:38 in the Septuagint. He doesn't mention 2 Peter.

Nobody was found who says 2 Peter has Ahab in mind. The nearest is a footnote by Callan (*Biblica* 90,
2009, p. 111, n. 37), which notes the pigs and dogs in both verses of Kings but not the washing. A text
search for Ahab's name found nothing in 15 modern books on 2 Peter: Kelly (1969), Reicke (1964),
Fornberg (1977), Green (1984), Watson (1988), Bauckham (1990), Hillyer (1992), Neyrey (1993), Perkins
(1995), Richard (2000), Kraftchick (2002), Schreiner (2003), Skaggs (2004), Davids (2011), and
Wojciechowska and Rosik (2024). Two likely places could not be searched: Bauckham's larger commentary
(1983) and Kruger's study of Papyrus Oxyrhynchus 840 (2005).

Against it: 2 Peter calls the saying a proverb, and its wording for the dog follows the Hebrew of
Proverbs 26:11, not the Greek. Ahikar has a washed pig. In Kings it's the prostitutes who wash. Dogs and
pigs were a stock pair, as in Matthew 7:6. Commentators who look for more in the washing see baptism.

## Files

- `bridge.py`: the whole method. `python bridge.py embed`, then `test` or `leads`.
- `headwords.json`: words the two Testaments' lists file under different headwords, each checked by hand.
- `noted.py`: who has already put two verses side by side.
- `numbering.json`: which verse is which, where the Greek, Hebrew and English editions differ.
- `leads.json`: the 40 leads, with notes and who noticed them.
- `reading.json`: the 500 that were read, and what seems to explain each.
- `results.json`: the output of `test` and `leads`.
- `protocol.md`: the settings as locked, with their dates and hashes.

Three scripts in `scripts/` turn these into the site's data: `build_between_data.py` (the leads, with
every displayed line checked against its source), `build_verse_data.py` (every verse's matches) and
`build_review_batch.py` (the blind review). `word_links.py` works out which English words stand for a
shared Greek word, so the lookup can underline them.

## Limits

- The language models may have met these verses, and commentary on them, in training.
- The answer key is readers' votes, not scholarship.
- The headword lists follow another edition of the Greek than the text shown. Of 478,691 words, 96% line
  up with the list. The rest get the headword their spelling has in other verses, and 949 have none.
- A program works out which English words to underline. Against the 40 leads, which were marked by
  hand, 204 of its 213 underlines were right and it missed 14 words. It never underlines a small word
  such as "in".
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
Rahlfs' Septuagint, for one check and not included here:
[CenterBLC](https://doi.org/10.5281/zenodo.5826308) (CC BY-NC 4.0).
`leads.json`, `reading.json` and the site's data are shared under CC BY-SA 4.0.
