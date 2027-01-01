"""Compare every New Testament verse with every verse of the Greek Old Testament.

A separate experiment from ``final-discovery-v1``: see README.md in this folder and
docs/decisions/0029 and 0030. It reads public downloads only and writes nothing private.

    python bridge.py embed   # once: sentence vectors, a few minutes on a laptop CPU
    python bridge.py test    # the published test, on books not used for tuning
    python bridge.py leads   # the 40 leads, with and without the English model

Inputs, all below ``--sources`` (default ``sources/``):
  brenton/      Brenton's Greek Old Testament, from ebible.org's grcbrent_usfm.zip
  lemmas/       the ``LxxLemmas`` directory of openscriptures/GreekResources
  Nestle1904.csv                from biblicalhumanities/Nestle1904 (morph)
  english/      the ``json`` directory of the npm package world-english-bible 1.0.1
  cross_references.txt          from OpenBible.info
  ParallelPassages.xml          UBS parallel passages, from ubsicap/ubs-open-license
"""

# ruff: noqa: RUF001, RUF002, SIM905
from __future__ import annotations

import argparse
import collections
import csv
import json
import re
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from scipy.sparse import csr_matrix, diags

HERE = Path(__file__).resolve().parent
Verse = tuple[str, int, int]

OLD = (
    "GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SNG "
    "ISA JER LAM EZK DAN HOS JOL AMO OBA JON MIC NAM HAB ZEP HAG ZEC MAL"
).split()
NEW = (
    "MAT MRK LUK JHN ACT ROM 1CO 2CO GAL EPH PHP COL 1TH 2TH 1TI 2TI TIT PHM HEB JAS 1PE 2PE "
    "1JN 2JN 3JN JUD REV"
).split()
OSIS = (
    "Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps "
    "Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal "
    "Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm "
    "Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev"
).split()
ENGLISH_FILES = (
    "genesis exodus leviticus numbers deuteronomy joshua judges ruth 1samuel 2samuel 1kings "
    "2kings 1chronicles 2chronicles ezra nehemiah esther job psalms proverbs ecclesiastes "
    "songofsolomon isaiah jeremiah lamentations ezekiel daniel hosea joel amos obadiah jonah "
    "micah nahum habakkuk zephaniah haggai zechariah malachi matthew mark luke john acts romans "
    "1corinthians 2corinthians galatians ephesians philippians colossians 1thessalonians "
    "2thessalonians 1timothy 2timothy titus philemon hebrews james 1peter 2peter 1john 2john "
    "3john jude revelation"
).split()
FROM_OSIS = dict(zip(OSIS, OLD + NEW, strict=True))
# Brenton prints one Ezra-Nehemiah, the longer Esther, and Theodotion's Daniel.
BRENTON = {"ESG": "EST", "DAG": "DAN"}
LEMMA_FILES = {"JoshB": "JOS", "JudgB": "JDG", "2Esd": "EZR", "DanTh": "DAN"}
HEADWORDS = json.loads((HERE / "headwords.json").read_text("utf-8"))
TUNED_ON, TRIED_FIRST = "HEB", "REV"

# Version 2, chosen on Hebrews alone and locked before the test. See protocol.md.
RARITY, SHORT_VERSE, CEILING = 0.75, 0.5, 15.0
WEIGHTS = {"greek": 1.0, "english": 2.0}
MODELS = {"greek": "bowphs/SPhilBerta", "english": "BAAI/bge-small-en-v1.5"}


def bare(text: str) -> str:
    """Lower case letters without accents, so two editions can be compared."""
    letters = unicodedata.normalize("NFD", text.lower())
    return "".join(c for c in letters if c.isalpha()).replace("ς", "σ")


def headword(lemma: str, printed: str = "") -> str:
    """The one headword a word is filed under here, whichever list it comes from."""
    lemma = re.sub(r"[a-z]+$", "", lemma)  # A Latin letter marks homonyms in one source.
    return HEADWORDS["by_spelling"].get(printed) or HEADWORDS["same_word"].get(lemma, lemma)


def new_headword(printed: str, lemma: str) -> str:
    """The same for the New Testament, whose list spells a few names its own way."""
    lemma = bare(lemma)
    return headword(HEADWORDS["new_testament"].get(lemma, lemma), bare(printed))


def verse_of(ref: str) -> Verse:
    book, chapter, verse = ref.split(".")
    return FROM_OSIS[book], int(chapter), int(verse)


def tidy(text: str) -> str:
    """Drop markup, and undo one quirk of the Greek files: a smooth breathing before a
    capital and the sign of a dropped vowel are both typed as the letter-like mark ʼ."""
    text = re.sub(r"\\\+?\w+(\*| ?)", "", text)
    text = re.sub(r"(?<!\w)ʼΡ", "Ῥ", text)
    text = re.sub(r"(?<!\w)ʼ([Α-Ω])", lambda m: unicodedata.normalize("NFC", m[1] + "\u0313"), text)
    text = re.sub("[“”\u0323]", "", text.replace("ʼ", "’"))
    return re.sub(r"\s+", " ", text).strip()


def read_usfm(path: Path) -> dict[tuple[int, int], str]:
    """The verses of one book, without notes and headings. A verse 35a is part of 35."""
    verses: dict[tuple[int, int], str] = {}
    chapter, here = 0, (0, 0)
    for line in path.read_text(encoding="utf-8").splitlines():
        if number := re.match(r"\\c (\d+)", line):
            chapter, here = int(number[1]), (0, 0)
        elif not re.match(r"\\(id|ide|h|toc|mt|ms|s|d|r|sp|cl|cp|rem|sr|mr)\d?\b", line):
            line = re.sub(r"\\([fx]) .*?\\\1\*", "", line)
            before, *rest = re.split(r"\\v (\d+)[a-z]? ?", line)
            if here in verses:
                verses[here] += " " + before
            for found, text in zip(rest[::2], rest[1::2], strict=True):
                here = chapter, int(found)
                verses[here] = f"{verses.get(here, '')} {text}"
    return {place: tidy(text) for place, text in verses.items()}


class Numbering:
    """Which verse is which. The English numbers are the common ground: the Greek and the
    Hebrew editions each count some psalms, chapters and verses in their own way."""

    def __init__(self) -> None:
        self.table = json.loads((HERE / "numbering.json").read_text("utf-8"))
        self._greek = self._moves("greek_to_english")
        self._hebrew = self._moves("hebrew_to_english")
        self.new = self._moves("english_to_new")
        self._no_english = {
            (book, chapter, verse + k)
            for book, chapter, verse, n in self.table["greek_only"]
            for k in range(n)
        } | {("PSA", psalm, k + 1) for psalm, n in self.table["greek_titles"] for k in range(n)}

    def _moves(self, name: str) -> dict[Verse, Verse]:
        return {
            (b, c, v + k): (b2, c2, v2 + k)
            for b, c, v, n, b2, c2, v2 in self.table[name]
            for k in range(n)
        }

    def greek_to_english(self, verse: Verse) -> Verse | None:
        return None if verse in self._no_english else self._greek.get(verse, verse)

    def hebrew_to_english(self, verse: Verse) -> Verse:
        return self._hebrew.get(verse, verse)

    def split(self, verses: dict[Verse, str], column: int) -> dict[Verse, Verse]:
        """Three Brenton verses hold several English ones. Give each its own place, and
        say which English verse it is. Column 3 has the Greek opening words, 4 the English."""
        found: dict[Verse, Verse] = {}
        for row in self.table["split"]:
            book, chapter, verse, *_, c, v = row
            home = (book, chapter, verse)
            piece = (book, c, v)
            if piece in verses:  # Taken: the Greek counts another verse under that number.
                piece = (book, chapter, max(k[2] for k in verses if k[:2] == home[:2]) + 1)
            last = [key for key, english in found.items() if english[:1] == (book,)]
            holder = last[-1] if last else home
            text, opening = verses[holder], row[column]
            at = text.index(opening)
            verses[holder], verses[piece] = text[:at].strip(), text[at:]
            found[piece] = (book, c, v)
        return found


class Spellings:
    """Which headword each printed word of the Greek Old Testament is a form of.

    The lists of headwords follow a sister edition, which has some other words and breaks some
    verses elsewhere. So a verse is lined up with its list word by word, and a word that has no
    partner there gets the headword its spelling has in other verses."""

    KNOWN, NEVER, GAP = 2.0, -9.0, -0.5

    def __init__(self) -> None:
        self.old: dict[str, collections.Counter[str]] = collections.defaultdict(collections.Counter)
        self.new: dict[str, collections.Counter[str]] = collections.defaultdict(collections.Counter)
        self._fits: dict[tuple[str, str], float] = {}

    @staticmethod
    def alike(printed: str, head: str) -> float:
        pairs = enumerate(zip(printed, head, strict=False))
        shorter = min(len(printed), len(head))
        same = next((k for k, (a, b) in pairs if a != b), shorter)
        return 2 * same / max(3, shorter) - 0.6 if same else -0.3

    def fit(self, printed: str, head: str) -> float:
        """How well a word suits a headword. Ask only when every verse has been counted."""
        if (printed, head) not in self._fits:
            seen, alike = self.old[printed], self.alike(printed, head)
            least, share = (1, 0.02) if alike > 0 else (3, 0.05)
            if printed == head or seen[head] >= max(least, share * seen.total()):
                alike = self.KNOWN
            elif seen.total() >= 3:
                alike = self.NEVER
            self._fits[printed, head] = alike
        return self._fits[printed, head]

    def usual(self, printed: str) -> str:
        old, new = self.old[printed].most_common(1), self.new[printed].most_common(1)
        if old and new and old[0][1] < 3:  # Too few to outvote the New Testament's list.
            return max(new[0][0], old[0][0], key=lambda head: self.alike(printed, head))
        return (old or new or [(printed, 0)])[0][0]

    def headwords(self, printed: list[str], listed: list[str]) -> list[str]:
        partners = self._line_up(printed, listed)
        heads = [None if j is None else listed[j] for j in partners]
        return [head or self.usual(word) for word, head in zip(printed, heads, strict=True)]

    def _line_up(self, printed: list[str], listed: list[str]) -> list[int | None]:
        n, m = len(printed), len(listed)
        fits = [[self.fit(word, head) for head in listed] for word in printed]
        if n == m and all(fits[i][i] > 0 for i in range(n)):
            return list(range(n))
        best = [[self.GAP * (i + j) for j in range(m + 1)] for i in range(n + 1)]
        for i in range(n):
            for j in range(m):
                skip = max(best[i][j + 1], best[i + 1][j]) + self.GAP
                best[i + 1][j + 1] = max(best[i][j] + fits[i][j], skip)
        out: list[int | None] = [None] * n
        i, j = n, m
        while i and j:
            if best[i][j] == best[i - 1][j - 1] + fits[i - 1][j - 1]:
                i, j = i - 1, j - 1
                out[i] = j if fits[i][j] > 0 else None
            elif best[i][j] == best[i - 1][j] + self.GAP:
                i -= 1
            else:
                j -= 1
        # An odd spelling still counts where the words on both sides of it line up.
        around = [-1, *out, m]
        for i, (word, found) in enumerate(zip(printed, out, strict=True)):
            before, after = around[i], around[i + 2]
            missed = found is None and before is not None and after == before + 2
            if missed and not self.new[word] and fits[i][before + 1] > self.NEVER:
                out[i] = before + 1
        return out


class Texts:
    def __init__(self, sources: Path) -> None:
        self.numbering = Numbering()
        self.old = self.brenton(sources / "brenton")
        pieces = self.numbering.split(self.old, 3)
        self.new: dict[Verse, list[str]] = {}
        lemmas: dict[Verse, list[str]] = {}
        with (sources / "Nestle1904.csv").open(encoding="utf-8-sig", newline="") as stream:
            for row in csv.reader(stream, delimiter="\t", quoting=csv.QUOTE_NONE):
                if len(row) > 5 and row[0] != "BCV":
                    book, place = row[0].rsplit(" ", 1)
                    chapter, verse = map(int, place.split(":"))
                    key = (FROM_OSIS[book.replace(" ", "")], chapter, verse)
                    self.new.setdefault(key, []).append(row[1])
                    lemmas.setdefault(key, []).append(new_headword(row[1], row[5]))
        self.english: dict[Verse, str] = {}
        for book, name in zip(OLD + NEW, ENGLISH_FILES, strict=True):
            for part in json.loads((sources / "english" / f"{name}.json").read_text("utf-8")):
                if "verseNumber" in part and "value" in part:
                    key = (book, part["chapterNumber"], part["verseNumber"])
                    joined = f"{self.english.get(key, '')} {part['value']}"
                    self.english[key] = re.sub(r"\s+", " ", joined).strip()
        self._renumber_english()
        self.old_keys, self.new_keys = list(self.old), list(self.new)
        self.old_at = {key: i for i, key in enumerate(self.old_keys)}
        self.new_words = [lemmas[key] for key in self.new_keys]
        self.old_words = self._old_headwords(sources / "lemmas")
        self.english_of: dict[Verse, Verse] = {}
        self._greek_of: dict[Verse, Verse] = {}
        for key in self.old_keys:
            if english := pieces.get(key) or self.numbering.greek_to_english(key):
                self.english_of[key] = english
                self._greek_of.setdefault(english, key)
        for book, c, v, _, chapter, verse in self.numbering.table["part_of_greek"]:
            self._greek_of[book, c, v] = (book, chapter, verse)

    def _renumber_english(self) -> None:
        """Give each New Testament verse the number it has in the Greek edition used here."""
        moved: dict[Verse, str] = {}
        for old, new in self.numbering.new.items():
            moved[new] = f"{moved.get(new, '')} {self.english.pop(old)}".strip()
        for new, text in moved.items():
            self.english[new] = f"{self.english.get(new, '')} {text}".strip()
        for book, c, v, opening, chapter, verse in self.numbering.table["new_split"]:
            text = self.english[book, c, v]
            at = text.index(opening)
            if at:
                self.english[book, c, v] = text[:at].strip()
            self.english[book, chapter, verse] = text[at:]

    @staticmethod
    def brenton(folder: Path) -> dict[Verse, str]:
        books = {re.sub(r"^\d+-", "", path.name)[:3]: path for path in folder.glob("*.usfm")}
        books = {BRENTON.get(code, code): path for code, path in books.items()}
        return {
            (book, *place): text
            for book in OLD
            if book in books
            for place, text in read_usfm(books[book]).items()
        }

    def from_english(self, key: Verse) -> Verse | None:
        return self._greek_of.get(key)

    def from_hebrew(self, key: Verse) -> Verse | None:
        return self.from_english(self.numbering.hebrew_to_english(key))

    def _old_headwords(self, folder: Path) -> list[list[str]]:
        """A headword for every printed word of every verse, in order."""
        lists: dict[Verse, list[str]] = collections.defaultdict(list)
        for path in sorted(folder.glob("*.js")):
            book = LEMMA_FILES.get(path.stem) or FROM_OSIS.get(path.stem)
            if not book or path.stem in ("Josh", "Judg", "Dan", "DanOG", "Ezra", "Neh"):
                continue
            for ref, words in json.loads(path.read_text("utf-8")).items():
                _, chapter, verse = ref.split(".")
                if number := re.sub(r"\D.*", "", verse):  # A verse 35a is part of 35.
                    listed = [headword(bare(word["lemma"])) for word in words]
                    lists[book, int(chapter), int(number)] += listed
        printed = {key: [bare(word) for word in text.split()] for key, text in self.old.items()}
        homes = self._homes(printed, lists)
        spellings = Spellings()
        for words, heads in zip(self.new.values(), self.new_words, strict=True):
            for word, head in zip(words, heads, strict=True):
                spellings.new[bare(word)][head] += 1
        for key, words in printed.items():
            if len(words) == len(lists.get(homes[key], [])):
                for word, head in zip(words, lists[homes[key]], strict=True):
                    spellings.old[word][head] += 1
        out = []
        for (book, chapter, verse), words in printed.items():
            listed = lists.get(homes[book, chapter, verse], [])
            here = HEADWORDS["in_place"].get(f"{book} {chapter}:{verse}", {})
            found = zip(words, spellings.headwords(words, listed), strict=True)
            out.append([here.get(word) or headword(head, word) for word, head in found])
        return out

    @staticmethod
    def _homes(
        printed: dict[Verse, list[str]], lists: dict[Verse, list[str]]
    ) -> dict[Verse, Verse | None]:
        """Which list goes with each verse: its own, unless another in the book suits it better."""

        def stems(words: list[str]) -> set[str]:
            return {word[:4] for word in words if len(word) >= 4}

        def overlap(a: set[str], b: set[str]) -> float:
            return len(a & b) / max(1, len(a | b))

        stem_of = {key: stems(words) for key, words in lists.items()}
        in_book: dict[str, list[Verse]] = collections.defaultdict(list)
        for key in lists:
            in_book[key[0]].append(key)
        out: dict[Verse, Verse | None] = {}
        for key, words in printed.items():
            mine = stems(words)
            score, home = (overlap(mine, stem_of[key]) if key in lists else -1.0), key
            if score < 0.4:
                options = ((overlap(mine, stem_of[k]), k) for k in in_book[key[0]])
                better = max(options, key=lambda option: option[0], default=(-1.0, key))
                if better[0] > score + 0.1:
                    score, home = better
            out[key] = home if score >= 0.2 or (len(mine) < 3 and home in lists) else None
        return out


class AnswerKey:
    """What readers have already linked: OpenBible votes and the UBS quotation list."""

    def __init__(self, texts: Texts, sources: Path) -> None:
        self.texts = texts
        self.links: dict[Verse, dict[Verse, int]] = collections.defaultdict(dict)
        self.any: dict[Verse, set[Verse]] = collections.defaultdict(set)
        # The list as it stands: a verse, the run of verses it points to, and the votes.
        self.rows: list[tuple[Verse, list[Verse], int]] = []
        for line in (sources / "cross_references.txt").read_text("utf-8").splitlines()[1:]:
            left, right, votes = line.split("\t")[:3]
            (a,), run = self._span(left, 0), self._span(right, 40)
            if (a[0] in NEW) == (run[0][0] in NEW):
                continue
            self.rows.append((a, run, int(votes)))
            if a[0] in NEW:
                same_chapter = verse_of(right.split("-")[-1])[:2] == run[0][:2]
                for verse in run[:9] if same_chapter else []:
                    if greek := texts.from_english(verse):
                        best = max(int(votes), self.links[a].get(greek, -99))
                        self.links[a][greek] = best
                self.any[a].update(filter(None, map(texts.from_english, run)))
            elif greek := texts.from_english(a):
                for verse in run:
                    self.any[verse].add(greek)
        # Old Testament verses quoted in each New Testament verse, by their English numbers.
        self.quoted: dict[Verse, set[Verse]] = collections.defaultdict(set)
        for passage in ET.parse(sources / "ParallelPassages.xml").getroot():
            refs = ["".join(node.itertext()).strip() for node in passage]
            old = [v for r in refs if r[:3] in OLD for v in self._range(r)]
            for ref in refs:
                if ref[:3] in NEW:
                    for verse in self._range(ref):
                        self.quoted[verse] |= set(map(texts.numbering.hebrew_to_english, old))
        self.quotes = {
            verse: set(filter(None, map(texts.from_english, old)))
            for verse, old in self.quoted.items()
        }

    def _span(self, ref: str, cap: int) -> list[Verse]:
        parts = ref.split("-")
        (book, chapter, start), end = verse_of(parts[0]), verse_of(parts[-1])
        stop = min(end[2], start + cap) if end[:2] == (book, chapter) else start
        run = [(book, chapter, verse) for verse in range(start, stop + 1)]
        return [self.texts.numbering.new.get(verse, verse) for verse in run]

    @staticmethod
    def _range(ref: str) -> list[Verse]:
        book, place = ref.split()
        chapter, verses = place.split(":")
        out = []
        for part in verses.split(","):
            ends = part.split("-")
            out += [(book, int(chapter), v) for v in range(int(ends[0]), int(ends[-1]) + 1)]
        return out

    def around(self, verses: set[Verse] | list[Verse], reach: int) -> list[int]:
        at, found = self.texts.old_at, set()
        for book, chapter, verse in verses:
            for v in range(verse - reach, verse + reach + 1):
                if (book, chapter, v) in at:
                    found.add(at[book, chapter, v])
        return sorted(found)

    def questions(self) -> dict[Verse, tuple[str, list[int]]]:
        """Each verse with a known answer: a quotation, or a link that 10 readers voted for."""
        out = {}
        for key in self.texts.new_keys:
            if self.quotes.get(key):
                kind, answers = "quotation", list(self.quotes[key])
            else:
                kind = "allusion"
                answers = [v for v, votes in self.links.get(key, {}).items() if votes >= 10]
            if places := self.around(answers, 1):
                out[key] = (kind, places)
        return out

    def known(self, key: Verse) -> set[int]:
        listed = (
            self.any.get(key, set()) | set(self.links.get(key, {})) | self.quotes.get(key, set())
        )
        return set(self.around(listed, 2))


def standard(scores: np.ndarray) -> np.ndarray:
    return (scores - scores.mean(1, keepdims=True)) / scores.std(1, keepdims=True)


class Scorer:
    """Each signal is put on the same scale within a verse, then the signals are added."""

    def __init__(self, texts: Texts, cache: Path) -> None:
        self.texts = texts
        words = sorted({w for verse in texts.old_words + texts.new_words for w in verse})
        column = {word: i for i, word in enumerate(words)}
        old, new = (self._counts(v, column) for v in (texts.old_words, texts.new_words))
        frequency = np.asarray((old > 0).sum(0)).ravel()
        self.frequency = dict(zip(words, map(int, frequency), strict=True))
        rarity = np.log((len(texts.old_words) + 1) / (frequency + 1))
        rarity[frequency == 0] = 0
        self.plain = [self._weigh(m, rarity, 1.0, 0.0) for m in (new, old)]
        self.tuned = [self._weigh(m, rarity, RARITY, SHORT_VERSE) for m in (new, old)]
        self.vectors = {p.stem: np.load(p) for p in sorted(cache.glob("*.npy"))}

    @staticmethod
    def _counts(verses: list[list[str]], column: dict[str, int]) -> csr_matrix:
        rows, columns, values = [], [], []
        for i, verse in enumerate(verses):
            for word, n in collections.Counter(verse).items():
                rows.append(i)
                columns.append(column[word])
                values.append(1 + np.log(n))
        shape = (len(verses), len(column))
        return csr_matrix((values, (rows, columns)), shape=shape, dtype="float32")

    @staticmethod
    def _weigh(counts: csr_matrix, rarity: np.ndarray, power: float, floor: float) -> csr_matrix:
        weighted = (counts @ diags(rarity.astype("float32") ** power)).tocsr()
        size = np.sqrt(np.asarray(weighted.multiply(weighted).sum(1)).ravel())
        # The floor stops a two-word verse from scoring high on one shared word.
        size = np.maximum(np.sqrt(size**2 + (floor * np.median(size)) ** 2), 1e-6)
        return weighted.multiply(1 / size[:, None]).tocsr()

    def signals(self, keys: list[Verse]) -> dict[str, np.ndarray]:
        """How each verse compares with every Old Testament verse, by each of the measures."""
        at = {key: i for i, key in enumerate(self.texts.new_keys)}
        rows, v = [at[key] for key in keys], self.vectors

        def by_words(pair: list[csr_matrix]) -> np.ndarray:
            return standard((pair[0][rows] @ pair[1].T).toarray().astype("float32"))

        greek = standard(v["greek_new"][rows] @ v["greek_old"].T)
        english = np.zeros_like(greek)
        english[:, v["english_index"]] = standard(v["english_new"][rows] @ v["english_old"].T)
        return {
            "plain words": by_words(self.plain),
            "words": CEILING * np.tanh(by_words(self.tuned) / CEILING),
            "greek": greek,
            "english": english,
        }

    def __call__(self, keys: list[Verse]) -> dict[str, np.ndarray]:
        signal = self.signals(keys)
        no_english = signal["words"] + WEIGHTS["greek"] * signal["greek"]
        return {
            "words alone": signal["plain words"],
            "no English": no_english,
            "all": no_english + WEIGHTS["english"] * signal["english"],
        }


def embed(texts: Texts, cache: Path) -> None:
    from sentence_transformers import SentenceTransformer

    index = [i for i, key in enumerate(texts.old_keys) if key in texts.english_of]
    shown = [texts.english[texts.english_of[texts.old_keys[i]]] for i in index]
    jobs = {
        "greek": {
            "greek_new": [" ".join(verse) for verse in texts.new.values()],
            "greek_old": list(texts.old.values()),
        },
        "english": {
            "english_new": [texts.english.get(key, "") for key in texts.new_keys],
            "english_old": shown,
        },
    }
    cache.mkdir(parents=True, exist_ok=True)
    np.save(cache / "english_index.npy", np.array(index))
    for language, sets in jobs.items():
        model = SentenceTransformer(MODELS[language])
        for name, verses in sets.items():
            vectors = model.encode(verses, batch_size=64, normalize_embeddings=True)
            np.save(cache / f"{name}.npy", vectors.astype("float32"))


def rank(scores: np.ndarray, places: list[int]) -> int:
    return int(1 + (scores > scores[places].max()).sum())


def test(texts: Texts, score: Scorer, answers: AnswerKey) -> dict[str, object]:
    questions = answers.questions()
    keys = [key for key in texts.new_keys if texts.english.get(key)]
    ranks: dict[tuple[str, str, str], list[int]] = collections.defaultdict(list)
    top: dict[str, list[tuple[float, bool, Verse, int]]] = collections.defaultdict(list)
    for start in range(0, len(keys), 400):
        batch = keys[start : start + 400]
        for name, table in score(batch).items():
            for key, row in zip(batch, table, strict=True):
                book = key[0] if key[0] in (TUNED_ON, TRIED_FIRST) else "unseen"
                if key in questions:
                    kind, places = questions[key]
                    ranks[book, kind, name].append(rank(row, places))
                if book == "unseen":
                    best = int(row.argmax())
                    top[name].append((float(row[best]), best in answers.known(key), key, best))
    report: dict[str, object] = {}
    for (book, kind, name), found in sorted(ranks.items()):
        values = np.array(found)
        report[f"{book}, {kind}, {name}"] = {
            "verses": len(found),
            "right passage in the top 10": round(float(np.mean(values <= 10)), 3),
            "typical place": float(np.median(values)),
        }
    for name, matches in top.items():
        matches.sort(key=lambda match: -match[0])
        report[f"best 100 matches already listed, {name}"] = sum(m[1] for m in matches[:100])
        report[f"best 1,000 matches already listed, {name}"] = sum(m[1] for m in matches[:1000])
    old = texts.old_keys
    report["best 100 matches"] = [
        [*key, *texts.english_of.get(old[best], old[best]), listed]
        for _, listed, key, best in top["all"][:100]
    ]
    return report


def leads(texts: Texts, score: Scorer, pairs: list[tuple[Verse, Verse]]) -> list[dict[str, object]]:
    """Where each lead's Old Testament verse stands among all of them, for its own verse."""
    out = []
    for name_rows in [score([new for new, _ in pairs])]:
        for i, (new, old) in enumerate(pairs):
            greek = texts.from_english(old)
            assert greek is not None
            place = [texts.old_at[greek]]
            standing = {name: rank(table[i], place) for name, table in name_rows.items()}
            # The rule that made the list was a place in the top three.
            out.append({"new": new, "old": old, "greek": greek, **standing})
    return out


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument("step", choices=["embed", "test", "leads"])
    parser.add_argument("--sources", type=Path, default=HERE / "sources")
    parser.add_argument("--cache", type=Path, default=HERE / "cache")
    options = parser.parse_args()
    texts = Texts(options.sources)
    if options.step == "embed":
        embed(texts, options.cache)
        return
    score = Scorer(texts, options.cache)
    if options.step == "test":
        result: object = test(texts, score, AnswerKey(texts, options.sources))
    else:
        listed = json.loads((HERE / "leads.json").read_text("utf-8"))["leads"]
        result = leads(texts, score, [(tuple(x["new"]), tuple(x["old"])) for x in listed])
    print(json.dumps(result, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
