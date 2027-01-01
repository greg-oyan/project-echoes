"""Build ``site/data/bible``: every chapter of the Bible, with its links between the Testaments.

For each New Testament verse this writes its ten closest Old Testament verses, under the locked
settings of ``experiments/between_testaments``, and says whether each one is already on a public
list or cited in a commentary. For each Old Testament verse it writes the New Testament verses
that have it among their ten. Verses are numbered as English Bibles number them.

  --sources    the experiment's inputs, as listed in ``bridge.py``, and beside them
                 brenton-english/   ebible.org's eng-Brenton_usfm.zip
                 dodson.csv         from biblicalhumanities/Dodson-Greek-Lexicon
                 commentaries/      ``<id>.json`` for each work in ``noted.py``
  --cache      the vectors written by ``bridge.py embed``
  --hebrew     the ``wlc`` directory of openscriptures/morphhb

The files are described in site/data/bible/README.md.
"""

from __future__ import annotations

import argparse
import collections
import csv
import json
import re
import shutil
import sys
import unicodedata
from collections.abc import Iterator
from pathlib import Path
from typing import NamedTuple

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
EXPERIMENT = ROOT / "experiments" / "between_testaments"
sys.path[:0] = [str(EXPERIMENT), str(ROOT / "scripts")]

import bridge  # noqa: E402
import noted  # noqa: E402
import word_links  # noqa: E402
from build_public_site_data import NAME, without_accents  # noqa: E402
from build_public_site_data import Texts as Editions  # noqa: E402

Verse = bridge.Verse
OUT = ROOT / "site" / "data" / "bible"
TEN = 10
COMMON = 2200  # Words in more Greek Old Testament verses than this aren't worth showing.
SHOWN_WORDS = 6
REACH = 2  # A match this close to a known link is called near, not unlisted.
KEPT = 12  # Links shown for a verse beyond its ten matches.
VERY_STRONG = 70  # The site's words for a match's strength are in site/verse/verse.js.
ENOUGH = 3  # Works that must cite a pair before it's shown without being on the public list.
# These works reach us as whole paragraphs under one verse, so what they cite is only near it.
PARAGRAPHS = {"luther", "mak", "rieger"}
WORKS = [work for work in noted.WORKS if work != "john-calvin"]  # Calvin comes in two files.


def places(word: str, words: list[str]) -> list[int]:
    return [i for i, other in enumerate(words) if other == word]


def ref(verse: Verse) -> str:
    return f"{verse[0]}.{verse[1]}.{verse[2]}"


def verse_at(place: str) -> Verse:
    book, chapter, verse = place.split(".")
    return book, int(chapter), int(verse)


def order(verse: Verse) -> tuple[int, int, int]:
    return (bridge.OLD + bridge.NEW).index(verse[0]), verse[1], verse[2]


def sides(one: Verse, other: Verse) -> tuple[Verse, Verse]:
    """The New Testament verse first."""
    return (one, other) if one[0] in bridge.NEW else (other, one)


class Link(NamedTuple):
    """A link someone made: the verse it points to, how many more verses it runs, the votes."""

    to: Verse
    more: int
    votes: int | None


class Known:
    """Who has already put a New Testament verse beside an Old Testament one."""

    def __init__(self, texts: bridge.Texts, answers: bridge.AnswerKey, folder: Path) -> None:
        table = collections.defaultdict
        self.quoted = answers.quoted
        self.links: dict[Verse, list[Link]] = table(list)
        self.votes: dict[Verse, dict[Verse, int]] = table(dict)
        self.works: dict[Verse, dict[Verse, set[int]]] = table(dict)
        self.beside: dict[Verse, set[Verse]] = table(set)  # Every verse anyone put beside it.
        self.from_old: dict[Verse, set[Verse]] = table(set)
        for start, run, votes in answers.rows:
            self.links[start].append(Link(run[0], len(run) - 1, votes))
            for verse in run:
                new, old = sides(start, verse)
                self.votes[new][old] = max(votes, self.votes[new].get(old, -999))
        renumber = texts.numbering.new
        for work, found in noted.collect(folder).items():
            number = WORKS.index("calvincommentaries" if work == "john-calvin" else work)
            for note in found:
                for cited in note.cites:
                    self._note(note, renumber.get(cited, cited), number, work in PARAGRAPHS)
        for new in {*self.votes, *self.works, *self.quoted}:
            olds = {*self.votes.get(new, ()), *self.works.get(new, ()), *self.quoted.get(new, ())}
            self.beside[new] |= olds
            for old in olds:
                self.from_old[old].add(new)

    def _note(self, note: noted.Note, cited: Verse, work: int, loose: bool) -> None:
        if (cited[0] in bridge.NEW) == (note.book in bridge.NEW):
            return
        for number in range(note.first, min(note.last, note.first + 30) + 1):
            new, old = sides((note.book, note.chapter, number), cited)
            self.beside[new].add(old)
            # A note on a long passage names a verse, but not which of its own verses it means.
            if not loose and (note.last - note.first < 5 or number == note.first):
                self.works[new].setdefault(old, set()).add(work)

    def cited(self, one: Verse, other: Verse) -> list[int]:
        new, old = sides(one, other)
        return sorted(self.works.get(new, {}).get(old, ()))

    def voted(self, one: Verse, other: Verse) -> int | None:
        new, old = sides(one, other)
        return self.votes.get(new, {}).get(old)

    def status(self, new: Verse, old: Verse) -> str:
        """q quoted, l on the public list, n noted in a commentary, x near one of these, or -."""
        if old in self.quoted.get(new, ()):
            return "q"
        if old in self.votes.get(new, ()):
            return "l"
        if self.cited(new, old):
            return "n"
        near = {(old[0], old[1], old[2] + step) for step in range(-REACH, REACH + 1)}
        for step in range(-REACH, REACH + 1):
            if near & self.beside.get((new[0], new[1], new[2] + step), set()):
                return "x"
        return "-"

    def others(self, verse: Verse, shown: set[Verse]) -> tuple[list[list[object]], int]:
        """The links readers and commentators make from a verse, apart from those shown."""
        found: list[tuple[Link, list[int]]] = []
        covered = set(shown)
        for link in sorted(self.links.get(verse, ()), key=lambda link: -(link.votes or 0)):
            run = [(link.to[0], link.to[1], link.to[2] + step) for step in range(link.more + 1)]
            if (link.votes or 0) >= 0 and not covered & set(run):
                covered |= set(run)
                found.append((link, sorted({w for to in run[:9] for w in self.cited(verse, to)})))
        partners = self.beside.get(verse, set()) | self.from_old.get(verse, set())
        for other in partners - covered:
            votes, works = self.voted(verse, other), self.cited(verse, other)
            known = (votes is not None and votes >= 0) or len(works) >= ENOUGH
            if known or self.is_quoted(verse, other):
                found.append((Link(other, 0, votes), works))

        def weight(item: tuple[Link, list[int]]) -> tuple[object, ...]:
            link, works = item
            quoted = self.is_quoted(verse, link.to)
            return not quoted, -4 * len(works) - (link.votes or 0), order(link.to)

        found.sort(key=weight)
        kept = [
            [ref(link.to), link.more, link.votes, works, int(self.is_quoted(verse, link.to))]
            for link, works in found[:KEPT]
        ]
        return kept, len(found)

    def is_quoted(self, one: Verse, other: Verse) -> bool:
        new, old = sides(one, other)
        return old in self.quoted.get(new, ())


class Glossary:
    """Each headword as a dictionary prints it, with its meaning in a few words."""

    def __init__(self, sources: Path) -> None:
        brief: dict[int, str] = {}
        long: dict[int, str] = {}
        with (sources / "dodson.csv").open(encoding="utf-8", newline="") as stream:
            for row in csv.reader(stream, delimiter="\t"):
                if row and row[0].isdigit():
                    brief[int(row[0])], long[int(row[0])] = row[3].strip(), row[4]
        seen: dict[str, collections.Counter[tuple[str, str]]]
        seen = collections.defaultdict(collections.Counter)
        with (sources / "Nestle1904.csv").open(encoding="utf-8-sig", newline="") as stream:
            for row in csv.reader(stream, delimiter="\t", quoting=csv.QUOTE_NONE):
                if len(row) > 5 and row[0] != "BCV":
                    word = bridge.new_headword(row[1], row[5])
                    # The list files a few words, such as "behold", under a verb they come from.
                    own = bridge.bare(row[1]) == word != bridge.bare(row[5])
                    seen[word][row[1].strip(".,·;").lower() if own else row[5], row[4]] += 1
        self.entry: dict[str, list[str]] = {}
        self.definitions: list[tuple[str, str]] = []
        for word, forms in seen.items():
            numbers = [
                int(re.sub(r"\D.*", "", strongs) or 0) for (_, strongs), _ in forms.most_common(3)
            ]
            lemma = forms.most_common(1)[0][0][0]
            self.entry[word] = [unicodedata.normalize("NFC", lemma), brief.get(numbers[0], "")]
            for number in dict.fromkeys(numbers):
                said = word_links.words(f"{brief.get(number, '')} {long.get(number, '')}")
                telling = [w for w in said if len(w) > 2 and not word_links.small(w)]
                self.definitions.append((word, " ".join(dict.fromkeys(telling))))


class Match(NamedTuple):
    new: Verse
    old: Verse  # Numbered as in English Bibles.
    greek: Verse  # Numbered as in Brenton.
    score: float
    place: int
    without_english: int
    words: float
    meaning: float
    shared: list[str]


def closest(texts: bridge.Texts, scorer: bridge.Scorer) -> dict[Verse, list[Match]]:
    """The ten closest Old Testament verses for every New Testament verse."""
    headwords = dict(zip(texts.new_keys, texts.new_words, strict=True))
    out: dict[Verse, list[Match]] = {}
    keys = [key for key in texts.new_keys if texts.english.get(key)]
    for start in range(0, len(keys), 400):
        batch = keys[start : start + 400]
        signal = scorer.signals(batch)
        greek_only = signal["words"] + bridge.WEIGHTS["greek"] * signal["greek"]
        meaning = sum(weight * signal[name] for name, weight in bridge.WEIGHTS.items())
        total = signal["words"] + meaning
        for i, new in enumerate(batch):
            found: dict[Verse, Match] = {}
            for at in map(int, np.argsort(-total[i], kind="stable")):
                greek = texts.old_keys[at]
                old = texts.english_of.get(greek)
                # A few Greek verses, like the prayers added to Daniel, are in no English Bible.
                if old is None or old in found:
                    continue
                shared = set(headwords[new]) & set(texts.old_words[at])
                rare = sorted((w for w in shared if scorer.frequency[w] <= COMMON), key=str)
                rare.sort(key=scorer.frequency.__getitem__)
                found[old] = Match(
                    new=new,
                    old=old,
                    greek=greek,
                    score=float(total[i, at]),
                    place=len(found) + 1,
                    without_english=bridge.rank(greek_only[i], [at]),
                    words=float(signal["words"][i, at]),
                    meaning=float(meaning[i, at]),
                    shared=rare[:SHOWN_WORDS],
                )
                if len(found) == TEN:
                    break
            out[new] = list(found.values())
    return out


def strengths(matches: list[Match], known: list[bool]) -> dict[tuple[Verse, Verse], int]:
    """How many in a hundred matches of about this score were known, or right beside a known link.

    Counted on the 25 books that had no part in choosing the settings, then smoothed so that
    a higher score never means a lower share."""
    tested = [
        (match.score, flag)
        for match, flag in zip(matches, known, strict=True)
        if match.new[0] not in (bridge.TUNED_ON, bridge.TRIED_FIRST)
    ]
    tested.sort()
    blocks: list[list[float]] = []  # Total known, how many, lowest score.
    for score, flag in tested:
        blocks.append([float(flag), 1.0, score])
        while len(blocks) > 1 and blocks[-2][0] * blocks[-1][1] >= blocks[-1][0] * blocks[-2][1]:
            total, size, _ = blocks.pop()
            blocks[-1][0] += total
            blocks[-1][1] += size
    # Pool the small blocks at the top, where a handful of matches would decide the share.
    while len(blocks) > 1 and blocks[-1][1] < 100:
        total, size, _ = blocks.pop()
        blocks[-1][0] += total
        blocks[-1][1] += size
    floors = np.array([block[2] for block in blocks])
    shares = np.array([block[0] / block[1] for block in blocks])
    at = np.clip(np.searchsorted(floors, [m.score for m in matches], "right") - 1, 0, None)
    return {
        (match.new, match.old): max(1, min(99, round(100 * float(shares[i]))))
        for match, i in zip(matches, at, strict=True)
    }


class Builder:
    def __init__(self, options: argparse.Namespace) -> None:
        sources = options.sources
        self.texts = texts = bridge.Texts(sources)
        self.known = Known(texts, bridge.AnswerKey(texts, sources), sources / "commentaries")
        self.scorer = bridge.Scorer(texts, options.cache)
        self.words = Glossary(sources)
        self.ten = closest(texts, self.scorer)
        flat = [match for found in self.ten.values() for match in found]
        self.status = {(m.new, m.old): self.known.status(m.new, m.old) for m in flat}
        self.strength = strengths(flat, [self.status[m.new, m.old] != "-" for m in flat])
        self.to: dict[Verse, list[Match]] = collections.defaultdict(list)
        for match in sorted(flat, key=lambda match: -match.score):
            self.to[match.old].append(match)
        self._read_old(options)
        self.links = word_links.WordLinks(self._verses(), self.words.definitions)
        self._read_pairs()
        written = json.loads((EXPERIMENT / "leads.json").read_text("utf-8"))["leads"]
        self.leads = {(tuple(lead["new"]), tuple(lead["old"])): lead for lead in written}
        self.new_at = {key: i for i, key in enumerate(texts.new_keys)}
        self.tokens = {(m.new, m.old): self._tokens(m) for m in flat}

    def _read_old(self, options: argparse.Namespace) -> None:
        """The Greek, its English translation, and the Hebrew, under their English numbers."""
        texts, numbering = self.texts, self.texts.numbering
        brenton = texts.brenton(options.sources / "brenton-english")
        brenton = {key: text for key, text in brenton.items() if text}
        numbering.split(brenton, 4)
        self.lines = brenton
        self.greek: dict[Verse, list[Verse]] = collections.defaultdict(list)
        for greek, old in texts.english_of.items():
            self.greek[old].append(greek)
        self.brenton = {
            old: " ".join(brenton[key] for key in keys) for old, keys in self.greek.items()
        }
        self.psalm_titles = {
            texts.english_of["PSA", psalm, count + 1][1]: " ".join(
                brenton["PSA", psalm, k + 1] for k in range(count)
            )
            for psalm, count in numbering.table["greek_titles"]
        }
        nestle, english = options.sources / "Nestle1904.csv", options.sources / "english"
        editions = Editions(options.hebrew, nestle, english)
        self.titles = editions.titles
        self.hebrew: dict[Verse, list[tuple[Verse, str]]] = collections.defaultdict(list)
        for place, tokens in editions.tokens.items():
            book, _, number = place.partition(" ")
            if book in bridge.OLD:
                chapter, verse = map(int, number.split(":"))
                line = re.sub("־ ", "־", " ".join(without_accents(word) for word, _ in tokens))
                key = (book, chapter, verse)
                self.hebrew[numbering.hebrew_to_english(key)].append((key, line))
        for key, verses in self.hebrew.items():
            verses.sort()
            if key[0] == "PSA" and key[2] == 1:
                del verses[:-1]  # What stands before a psalm's first verse is its title.
        for book, chapter, verse, *home in numbering.table["part_of_hebrew"]:
            key = tuple(home)
            line = next(text for held in self.hebrew.values() for k, text in held if k == key)
            self.hebrew[book, chapter, verse].append((key, line))

    def _read_pairs(self) -> None:
        """The first search's pairs, each inside one Testament, under their English numbers."""
        data = ROOT / "site" / "data"
        places = [
            (book, chapter + 1, verse)
            for book, _, chapters in json.loads((data / "books.json").read_text("utf-8"))
            for chapter, count in enumerate(chapters)
            for verse in (count if isinstance(count, list) else range(1, count + 1))
        ]
        self.pairs: dict[Verse, list[tuple[Verse, float]]] = collections.defaultdict(list)
        for a, b, score, *_ in json.loads((data / "pairs.json").read_text("utf-8"))["pairs"]:
            one, other = (self.texts.numbering.hebrew_to_english(places[i]) for i in (a, b))
            if one != other and one in self.texts.english and other in self.texts.english:
                self.pairs[one].append((other, score))
                self.pairs[other].append((one, score))

    def _verses(self) -> Iterator[tuple[object, list[str], str]]:
        """Every Greek verse beside its English, and the Old Testament's beside both of its."""
        texts = self.texts
        for key, heads in zip(texts.new_keys, texts.new_words, strict=True):
            yield ("new", key), heads, texts.english.get(key, "")
        for key, heads in zip(texts.old_keys, texts.old_words, strict=True):
            yield ("greek", key), heads, self.lines.get(key, "")
            yield ("hebrew", key), heads, texts.english.get(texts.english_of.get(key, key), "")

    def _tokens(self, match: Match) -> list[list[object]]:
        """Each shared word, with its places in the two Greek verses as they are shown, and in the
        English of the New, in Brenton's English and in the English from the Hebrew."""
        greek, english = 0, 0  # An English verse can take in several Greek ones.
        for key in self.greek[match.old]:
            if key == match.greek:
                break
            greek += len(self.texts.old[key].split())
            english += len(word_links.words(self.lines[key]))
        out: list[list[object]] = []
        for word in match.shared:
            new = places(word, self.texts.new_words[self.new_at[match.new]])
            old = places(word, self.texts.old_words[self.texts.old_at[match.greek]])
            out.append(
                [
                    word,
                    new,
                    [spot + greek for spot in old],
                    self.links.english(("new", match.new), new),
                    [spot + english for spot in self.links.english(("greek", match.greek), old)],
                    self.links.english(("hebrew", match.greek), old),
                ]
            )
        return out

    def _underlined(self, match: Match) -> list[list[int]]:
        """The English words to underline: in the New, in Brenton and in the one from the Hebrew."""
        tokens = self.tokens[match.new, match.old]
        return [sorted({spot for token in tokens for spot in token[side]}) for side in (3, 4, 5)]

    def chapters(self) -> dict[tuple[str, int], list[int]]:
        out: dict[tuple[str, int], list[int]] = collections.defaultdict(list)
        listed = {*self.texts.english, *(k for k in self.texts.new_keys if k in self.ten)}
        for book, chapter, verse in sorted(listed, key=order):
            out[book, chapter].append(verse)
        for (book, chapter), verses in out.items():
            if verses != list(range(1, len(verses) + 1)):
                raise SystemExit(f"{book} {chapter}: verses out of step, {verses}")
        return out

    def new_chapter(self, book: str, chapter: int, verses: list[int]) -> dict[str, object]:
        lines, texts, words, notes, nearby = [], {}, {}, {}, {}
        for number in verses:
            key = (book, chapter, number)
            entry: dict[str, object] = {"e": self.texts.english.get(key, "")}
            if key in self.texts.new:
                entry["g"] = " ".join(self.texts.new[key])
            found = self.ten.get(key, [])
            if found:
                entry["m"] = [self._match(match) for match in found]
            for match in found:
                texts[ref(match.old)] = self.brenton[match.old]
                words.update({word: self.words.entry[word] for word in match.shared})
                if note := self.lead_note(match.new, match.old):
                    notes[f"{ref(match.new)} {ref(match.old)}"] = note
            self._links(key, entry, {match.old for match in found}, nearby)
            lines.append(entry)
        out = {"v": lines, "t": texts, "w": words, "s": nearby, "d": notes}
        return {name: value for name, value in out.items() if value}

    def lead_note(self, new: Verse, old: Verse) -> dict[str, object] | None:
        """What was found out about a match that was looked into, and its place on the front page,
        which numbers the Old Testament as the Hebrew edition does."""
        lead = self.leads.get((new, old))
        if not lead:
            return None
        kept = {name: lead[name] for name in ("title", "note", "noticed", "links") if name in lead}
        return {**kept, "at": f"{ref(new)}_{ref(self.hebrew[old][0][0])}"}

    def finds(self) -> list[list[object]]:
        """The 500 strongest matches on no list, with what reading them one by one suggested."""
        rows = []
        for one, other, kind in json.loads((EXPERIMENT / "reading.json").read_text("utf-8"))[
            "read"
        ]:
            new, old = (verse_at(place) for place in (one, other))
            match = next(match for match in self.ten[new] if match.old == old)
            shared = [self.words.entry[word] for word in match.shared]
            row = [one, other, kind, *self._match(match)[1:3], self.known.cited(new, old)]
            row += [
                self.texts.english[new],
                self.brenton[old],
                shared,
                *self._underlined(match)[:2],
            ]
            rows.append([*row, note] if (note := self.lead_note(new, old)) else row)
        return rows

    def surprises(self) -> list[str]:
        """Verses worth landing on: those with a lead, or with a first match that is very strong."""
        firsts = (found[0] for found in self.ten.values() if found)
        strong = {m.new for m in firsts if self.strength[m.new, m.old] >= VERY_STRONG}
        return [ref(new) for new in sorted(strong | {new for new, _ in self.leads}, key=order)]

    def _label(self, pair: tuple[Verse, Verse]) -> str:
        """The status to show. Where a match was looked up one by one, what that found outranks the
        program's search of the lists and commentaries: h noticed before, p partly noticed."""
        status, lead = self.status[pair], self.leads.get(pair)
        if lead and status in "x-":
            found = lead["noticed"].split()[0].strip(".,")
            if found == "Yes":
                return "h"
            if status == "-" and found != "Not":
                return "p"
        return status

    def _match(self, match: Match) -> list[object]:
        pair = (match.new, match.old)
        return [
            ref(match.old),
            self.strength[pair],
            self._label(pair),
            self.known.voted(*pair),
            self.known.cited(*pair),
            level(match.words, WORDING),
            level(match.meaning, MEANING),
            match.without_english,
            self.tokens[pair],
        ]

    def _links(
        self, key: Verse, entry: dict[str, object], shown: set[Verse], nearby: dict[str, str]
    ) -> None:
        links, total = self.known.others(key, shown)
        if links:
            entry["k"], entry["kn"] = links, total
        if pairs := sorted(self.pairs.get(key, []), key=lambda pair: (-pair[1], order(pair[0]))):
            entry["p"] = [[ref(other), score] for other, score in pairs[:KEPT]]
            entry["pn"] = len(pairs)
            nearby.update({ref(other): self.texts.english[other] for other, _ in pairs[:KEPT]})

    def old_chapter(self, book: str, chapter: int, verses: list[int]) -> dict[str, object]:
        lines, nearby = [], {}
        for number in verses:
            key = (book, chapter, number)
            entry: dict[str, object] = {"e": self.texts.english[key]}
            if held := self.hebrew.get(key):
                entry["h"] = " ".join(line for _, line in held)
                if [k for k, _ in held] != [key]:
                    entry["hr"] = f"{held[0][0][1]}:{held[0][0][2]}"
            if greek := self.greek.get(key):
                entry["s"] = self.brenton[key]
                entry["g"] = " ".join(self.texts.old[k] for k in greek)
                if place := self._greek_place(key, greek[0]):
                    entry["gr"] = place
            found = self.to.get(key, [])
            if found:
                entry["m"] = [
                    [ref(m.new), *self._match(m)[1:5], m.place, *self._underlined(m)]
                    for m in found[:KEPT]
                ]
                entry["mn"] = len(found)
            self._links(key, entry, {match.new for match in found[:KEPT]}, nearby)
            lines.append(entry)
        out: dict[str, object] = {"v": lines, "s": nearby}
        if book == "PSA":
            out["title"] = self.titles.get(chapter, "")
        return {name: value for name, value in out.items() if value}

    def _greek_place(self, key: Verse, greek: Verse) -> str:
        """The number in the Greek edition, where it isn't the English one."""
        home = {
            (row[0], *place): (row[1], row[2])
            for row in self.texts.numbering.table["split"]
            for place in [(row[5], row[6])]
        }.get(key)
        chapter, verse = home or greek[1:]
        if greek[0] == "EZR" and key[0] == "NEH":
            return f"2 Esdras {chapter}:{verse}"
        return f"{chapter}:{verse}" if (chapter, verse) != key[1:] else ""

    def write(self) -> None:
        chapters = self.chapters()
        for path in OUT.iterdir() if OUT.exists() else []:
            if path.is_dir():
                shutil.rmtree(path)
            elif path.suffix == ".json":
                path.unlink()
        size = 0
        counts: dict[str, list[int]] = collections.defaultdict(list)
        for (book, chapter), verses in chapters.items():
            counts[book].append(len(verses))
            make = self.new_chapter if book in bridge.NEW else self.old_chapter
            size += save(OUT / book / f"{chapter}.json", make(book, chapter, verses))
        for name, books in (("old", bridge.OLD), ("new", bridge.NEW)):
            english = [
                self.texts.english.get((book, chapter, verse), "")
                for (book, chapter), verses in chapters.items()
                for verse in verses
                if book in books
            ]
            size += save(OUT / f"{name}.json", english)
        moved = {ref(a): ref(b) for a, b in self.texts.numbering.new.items() if a not in self.ten}
        index = {
            "books": [[book, NAME[book], counts[book]] for book in bridge.OLD + bridge.NEW],
            "works": [[noted.WORKS[work].name, noted.WORKS[work].year] for work in WORKS],
            "moved": moved,
            "surprises": self.surprises(),
        }
        size += save(OUT / "books.json", index) + save(OUT / "finds.json", self.finds())
        print(f"{len(chapters):,} chapters, {size / 1e6:.1f} MB")


# The scores behind the two small gauges, wording and meaning, that go with each match.
WORDING, MEANING = (3.0, 6.0, 9.0, 12.0), (6.0, 9.0, 12.0, 15.0)


def level(value: float, steps: tuple[float, ...]) -> int:
    return 1 + sum(value >= step for step in steps)


def save(path: Path, data: object) -> int:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    path.write_text(text, encoding="utf-8")
    return len(text.encode())


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument("--sources", type=Path, default=EXPERIMENT / "sources")
    parser.add_argument("--cache", type=Path, default=EXPERIMENT / "cache")
    parser.add_argument("--hebrew", type=Path, required=True)
    Builder(parser.parse_args()).write()


if __name__ == "__main__":
    main()
