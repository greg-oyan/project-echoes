"""Compare every New Testament verse with every verse of the Greek Old Testament.

A separate experiment from ``final-discovery-v1``: see README.md in this folder and
docs/decisions/0029. It reads public downloads only and writes nothing private.

    python bridge.py embed   # once: sentence vectors, a few minutes on a laptop CPU
    python bridge.py test    # the published test, on books not used for tuning
    python bridge.py leads   # the 29 leads, with and without the English model

Inputs, all below ``--sources`` (default ``sources/``):
  swete/        the ``data`` directory of nathans/lxx-swete
  lemmas/       the ``LxxLemmas`` directory of openscriptures/GreekResources
  Nestle1904.csv                from biblicalhumanities/Nestle1904 (morph)
  english/      the ``json`` directory of the npm package world-english-bible 1.0.1
  cross_references.txt          from OpenBible.info
  ParallelPassages.xml          UBS parallel passages, from ubsicap/ubs-open-license
"""

# ruff: noqa: RUF001, SIM905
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
# File numbers in lxx-swete. 56 is the Old Greek Daniel, kept beside Theodotion's (57).
SWETE = dict(
    pair.split(":")
    for pair in (
        "01:GEN 02:EXO 03:LEV 04:NUM 05:DEU 06:JOS 08:JDG 10:RUT 11:1SA 12:2SA 13:1KI 14:2KI "
        "15:1CH 16:2CH 18:EZR 19:EST 27:PSA 29:PRO 30:ECC 31:SNG 32:JOB 36:HOS 37:AMO 38:MIC "
        "39:JOL 40:OBA 41:JON 42:NAM 43:HAB 44:ZEP 45:HAG 46:ZEC 47:MAL 48:ISA 49:JER 51:LAM "
        "53:EZK 56:DAG 57:DAN"
    ).split()
)
LEMMA_FILES = {"JoshB": "JOS", "JudgB": "JDG", "2Esd": "EZR", "DanTh": "DAN", "DanOG": "DAG"}
SAME_WORD = {
    "ουτω": "ουτωσ",
    "ειπον": "λεγω",
    "ενωπιον": "ενωπιοσ",
    "δεικνυμι": "δεικνυω",
    "τεσσερακοντα": "τεσσαρακοντα",
    "χηροσ": "χηρα",
    "ιεροσολυμα": "ιερουσαλημ",
}
TUNED_ON, TRIED_FIRST = "HEB", "REV"

# Version 2, chosen on Hebrews alone and locked before the test. See protocol.md.
RARITY, SHORT_VERSE, CEILING = 0.75, 0.5, 15.0
WEIGHTS = {"greek": 1.0, "english": 2.0}
MODELS = {"greek": "bowphs/SPhilBerta", "english": "BAAI/bge-small-en-v1.5"}


def bare(text: str) -> str:
    """Lower case letters without accents, so two editions can be compared."""
    letters = unicodedata.normalize("NFD", text.lower())
    return "".join(c for c in letters if c.isalpha()).replace("ς", "σ")


def headword(lemma: str) -> str:
    lemma = re.sub(r"[a-z]+$", "", lemma)  # A Latin letter marks homonyms in one source.
    return SAME_WORD.get(lemma, lemma)


def verse_of(ref: str) -> Verse:
    book, chapter, verse = ref.split(".")
    return FROM_OSIS[book], int(chapter), int(verse)


class Texts:
    def __init__(self, sources: Path) -> None:
        self.old: dict[Verse, list[str]] = {}
        for path in sorted((sources / "swete").glob("*.txt")):
            if book := SWETE.get(path.name[:2]):
                self._read_swete(path, book)
        self.new: dict[Verse, list[str]] = {}
        lemmas: dict[Verse, list[str]] = {}
        with (sources / "Nestle1904.csv").open(encoding="utf-8-sig", newline="") as stream:
            for row in csv.reader(stream, delimiter="\t", quoting=csv.QUOTE_NONE):
                if len(row) > 5 and row[0] != "BCV":
                    book, place = row[0].rsplit(" ", 1)
                    chapter, verse = map(int, place.split(":"))
                    key = (FROM_OSIS[book.replace(" ", "")], chapter, verse)
                    self.new.setdefault(key, []).append(row[1])
                    lemmas.setdefault(key, []).append(headword(bare(row[5])))
        self.english: dict[Verse, str] = {}
        for book, name in zip(OLD + NEW, ENGLISH_FILES, strict=True):
            for part in json.loads((sources / "english" / f"{name}.json").read_text("utf-8")):
                if "verseNumber" in part and "value" in part:
                    key = (book, part["chapterNumber"], part["verseNumber"])
                    joined = f"{self.english.get(key, '')} {part['value']}"
                    self.english[key] = re.sub(r"\s+", " ", joined).strip()
        self.old_keys, self.new_keys = list(self.old), list(self.new)
        self.old_at = {key: i for i, key in enumerate(self.old_keys)}
        self.new_words = [lemmas[key] for key in self.new_keys]
        self.old_words = self._old_lemmas(sources / "lemmas", lemmas)
        self._read_numbering()

    def _read_swete(self, path: Path, book: str) -> None:
        for line in path.read_text(encoding="utf-8").splitlines():
            fields = line.split(None, 1)
            if len(fields) < 2:
                continue
            place = fields[0].split(".")
            try:
                key = book, int(place[-2]), int(re.sub(r"\D.*", "", place[-1]) or 0)
            except ValueError:
                continue
            self.old.setdefault(key, []).append(fields[1].strip())

    def _old_lemmas(self, folder: Path, new: dict[Verse, list[str]]) -> list[list[str]]:
        """The lemma lists follow another edition, so match each to the verse it belongs to."""
        lists: dict[Verse, list[str]] = {}
        for path in sorted(folder.glob("*.js")):
            book = LEMMA_FILES.get(path.stem) or FROM_OSIS.get(path.stem)
            if not book or path.stem in ("Josh", "Judg", "Dan", "Ezra", "Neh"):
                continue
            for ref, words in json.loads(path.read_text("utf-8")).items():
                _, chapter, verse = ref.split(".")
                if number := re.sub(r"\D.*", "", verse):
                    lists[book, int(chapter), int(number)] = [bare(w["lemma"]) for w in words]
        form: dict[str, str] = {}
        for key, words in self.new.items():
            form.update(zip(map(bare, words), new[key], strict=True))

        def stems(words: list[str]) -> set[str]:
            return {word[:4] for word in words if len(word) >= 4}

        def overlap(a: set[str], b: set[str]) -> float:
            return len(a & b) / max(1, len(a | b))

        stem_of = {key: stems(words) for key, words in lists.items()}
        in_book: dict[str, list[Verse]] = {}
        for key in lists:
            in_book.setdefault(key[0], []).append(key)
        out = []
        for key in self.old_keys:
            words = [bare(word) for line in self.old[key] for word in line.split()]
            mine, score, home = stems(words), -1.0, key
            if key in lists:
                score = overlap(mine, stem_of[key])
            if score < 0.4:
                options = ((overlap(mine, stem_of[k]), k) for k in in_book.get(key[0], []))
                better = max(options, key=lambda option: option[0], default=(-1.0, key))
                if better[0] > score + 0.1:
                    score, home = better
            if score >= 0.2 and home in lists:
                out.append([headword(word) for word in lists[home]])
            elif len(mine) < 3 and key in lists:
                out.append([headword(word) for word in lists[key]])
            else:
                out.append([form.get(word, word) for word in words])
        return out

    def _read_numbering(self) -> None:
        table = json.loads((HERE / "numbering.json").read_text("utf-8"))

        def moves(name: str) -> dict[Verse, Verse]:
            return {
                (b, c, v + k): (b2, c2, v2 + k)
                for b, c, v, n, b2, c2, v2 in table[name]
                for k in range(n)
            }

        self._english_moves, self._hebrew_moves = (
            moves("english_to_greek"),
            moves("hebrew_to_greek"),
        )
        self.english_of: dict[Verse, Verse] = {}
        for key in self.english:
            greek = self.from_english(key)
            if key[0] in OLD and greek:
                self.english_of.setdefault(greek, key)
        for book, chapter, verse, c, v in table["english_shown"]:
            shown = book if book != "DAG" else "DAN"
            shown = "NEH" if book == "EZR" and chapter >= 11 else shown
            self.english_of[book, chapter, verse] = (shown, c, v)

    def from_english(self, key: Verse) -> Verse | None:
        if key not in self.english or key[0] == "ECC":
            return None  # Ecclesiastes is missing from lxx-swete.
        greek = self._english_moves.get(key, key)
        return greek if greek in self.old_at else None

    def from_hebrew(self, key: Verse) -> Verse | None:
        greek = self._hebrew_moves.get(key, key)
        return greek if greek in self.old_at else None


class AnswerKey:
    """What readers have already linked: OpenBible votes and the UBS quotation list."""

    def __init__(self, texts: Texts, sources: Path) -> None:
        self.texts = texts
        self.links: dict[Verse, dict[Verse, int]] = collections.defaultdict(dict)
        self.any: dict[Verse, set[Verse]] = collections.defaultdict(set)
        for line in (sources / "cross_references.txt").read_text("utf-8").splitlines()[1:]:
            left, right, votes = line.split("\t")[:3]
            a, b = verse_of(left), verse_of(right.split("-")[0])
            if a[0] in NEW and b[0] in OLD:
                same_chapter = verse_of(right.split("-")[-1])[:2] == b[:2]
                for verse in self._span(right, 8) if same_chapter else []:
                    if greek := texts.from_english(verse):
                        best = max(int(votes), self.links[a].get(greek, -99))
                        self.links[a][greek] = best
                self.any[a].update(filter(None, map(texts.from_english, self._span(right, 40))))
            elif a[0] in OLD and b[0] in NEW and (greek := texts.from_english(a)):
                for verse in self._span(right, 40):
                    self.any[verse].add(greek)
        self.quotes: dict[Verse, set[Verse]] = collections.defaultdict(set)
        for passage in ET.parse(sources / "ParallelPassages.xml").getroot():
            refs = ["".join(node.itertext()).strip() for node in passage]
            old = [v for r in refs if r[:3] in OLD for v in self._range(r)]
            greek_old = set(filter(None, map(texts.from_hebrew, old)))
            for ref in refs:
                if ref[:3] in NEW:
                    for verse in self._range(ref):
                        self.quotes[verse] |= greek_old

    @staticmethod
    def _span(ref: str, cap: int) -> list[Verse]:
        parts = ref.split("-")
        (book, chapter, start), end = verse_of(parts[0]), verse_of(parts[-1])
        stop = min(end[2], start + cap) if end[:2] == (book, chapter) else start
        return [(book, chapter, verse) for verse in range(start, stop + 1)]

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
                found |= {at[b, chapter, v] for b in self._books(book) if (b, chapter, v) in at}
        return sorted(found)

    @staticmethod
    def _books(book: str) -> tuple[str, ...]:
        return ("DAN", "DAG") if book == "DAN" else (book,)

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

    def __call__(self, keys: list[Verse]) -> dict[str, np.ndarray]:
        at = {key: i for i, key in enumerate(self.texts.new_keys)}
        rows, v = [at[key] for key in keys], self.vectors

        def by_words(pair: list[csr_matrix]) -> np.ndarray:
            return standard((pair[0][rows] @ pair[1].T).toarray().astype("float32"))

        words = CEILING * np.tanh(by_words(self.tuned) / CEILING)
        greek = standard(v["greek_new"][rows] @ v["greek_old"].T)
        english = np.zeros_like(greek)
        english[:, v["english_index"]] = standard(v["english_new"][rows] @ v["english_old"].T)
        no_english = words + WEIGHTS["greek"] * greek
        return {
            "words alone": by_words(self.plain),
            "no English": no_english,
            "all": no_english + WEIGHTS["english"] * english,
        }


def embed(texts: Texts, cache: Path) -> None:
    from sentence_transformers import SentenceTransformer

    index = [i for i, key in enumerate(texts.old_keys) if key in texts.english_of]
    shown = [texts.english[texts.english_of[texts.old_keys[i]]] for i in index]
    jobs = {
        "greek": {
            "greek_new": [" ".join(verse) for verse in texts.new.values()],
            "greek_old": [" ".join(verse) for verse in texts.old.values()],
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
