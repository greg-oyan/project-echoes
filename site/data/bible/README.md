# The data behind the verse lookup

Every verse of the Protestant Bible, with the links a computer and other people have made between
the two Testaments. `scripts/build_verse_data.py` writes all of it. Method and test results are in
[`experiments/between_testaments`](https://github.com/greg-oyan/project-echoes/tree/main/experiments/between_testaments).

The matches are a computer's ranking. Nobody has checked them, apart from the 500 in `finds.json`,
which an AI assistant read. None of this is a list of discoveries.

References look like `ISA.28.16` and are numbered as in English Bibles.

## Files

**`books.json`** has `books` (code, name and how many verses each chapter has), `works` (the name
and date of each commentary and reference work, in the order other files count them), `moved`
(references whose number differs in the Greek New Testament used here) and `surprises` (verses
with a very strong match or a written-up lead).

**`old.json`, `new.json`** hold the World English Bible's text of each Testament, a line for each
verse, in the order `books.json` gives.

**`finds.json`** holds the 500 strongest matches that were on neither public list. Each row: New
Testament verse, Old Testament verse, what seems to explain the match, strength, status, works that
cite it, the two texts, the shared Greek words with their meanings, the words to underline in each
text, and for a lead what was found out.

**`MAT/1.json`** and so on, one file for each chapter. `v` lists its verses, each with:

| Key | In the New Testament | In the Old Testament |
|---|---|---|
| `e` | World English Bible | World English Bible, from the Hebrew |
| `g` | Greek (Nestle 1904) | Greek (Brenton 1851) |
| `s` | | Brenton's English, from the Greek |
| `h` | | Hebrew or Aramaic, without cantillation |
| `gr`, `hr` | | The verse's number in the Greek or Hebrew edition, where it differs |
| `m` | Its ten closest Old Testament verses | New Testament verses that have it in their ten |
| `mn` | | How many there are, if `m` leaves some out |
| `k`, `kn` | Other links that people make, and how many | The same |
| `p`, `pn` | Its pairs from the first search, inside one Testament, and how many | The same |

A match in `m` is a list:

1. the other verse
2. its strength, from 1 to 99: how many in a hundred matches with about that score were already
   known, or within two verses of a link someone had made
3. its status: `q` on the United Bible Societies' list of quotations, `l` on OpenBible.info's list
   of cross-references, `n` cited in one of the works, `x` within two verses of any of these,
   `-` none of them
4. votes on OpenBible.info, or `null`
5. the works that cite it, by their place in `works`
6. in a New Testament file: how alike the two are in wording and then in meaning, each from 1 to 5,
   the place it would have without the comparison in English, and the rarer Greek words they share.
   Each of those has its headword and its places in five lines: the Greek of the New Testament verse,
   the Greek of the Old, and the English of `e` in the New, `s` in the Old and `e` in the Old. In an
   Old Testament file: its place among the ten, then the words to underline in those three English
   lines.

Places count words from 0. In English a word is a run of letters and apostrophes. Which English word
stands for which Greek one is worked out by a program (`scripts/word_links.py`), so now and then a
word is missed or wrong.

A link in `k` is the verse, how many more verses it runs, votes, works, and 1 if it is a quotation.

The rest of a New Testament file: `t` has the English of each verse in `m`, `w` the dictionary form
and meaning of each shared word, `s` the text of each verse in `p`, and `d` notes on the leads.

## Sources and license

The Bible texts are in the public domain. The links, statuses and citations draw on
[OpenBible.info](https://www.openbible.info/labs/cross-references/) (CC BY 4.0),
[UBS Parallel Passages](https://github.com/ubsicap/ubs-open-license) (CC BY-SA 4.0), and
commentaries gathered by the [Free Use Bible API](https://bible.helloao.org), among them the
Tyndale Open Study Notes (CC BY-SA 4.0). Greek headwords come from
[GreekResources](https://github.com/openscriptures/GreekResources) (CC BY 4.0) and
[Biblical Humanities](https://github.com/biblicalhumanities/Nestle1904) (CC0), meanings from
[Dodson's lexicon](https://github.com/biblicalhumanities/Dodson-Greek-Lexicon) (public domain), and
the Hebrew from the [Open Scriptures Hebrew Bible](https://github.com/openscriptures/morphhb) (CC BY 4.0).

These files are shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
