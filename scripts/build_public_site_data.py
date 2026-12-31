"""Build the data behind the public site in ``site/data``.

Only references and scores are taken from the private tier ledgers. Every displayed
word comes from public-domain editions, fetched separately and named on the site.

Inputs, one directory each:
  --ledgers    tier-a.jsonl and tier-b.jsonl from the authenticated handoff
  --hebrew     the ``wlc`` directory of openscriptures/morphhb
  --greek      ``Nestle1904.csv`` from biblicalhumanities/Nestle1904 (morph)
  --english    the ``json`` directory of the npm package world-english-bible 1.0.1
  --links      ``cross_references.txt`` from OpenBible.info
"""

from __future__ import annotations

import argparse
import collections
import csv
import hashlib
import json
import re
import struct
import unicodedata
import xml.etree.ElementTree as ET
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "site" / "data"
LEDGERS = {
    "tier-a.jsonl": "702360665e1ed181fe394ffe677ad782a421df5a4330ec58a0669e0857bb0604",
    "tier-b.jsonl": "a0a66b62a36b7f904ab30f69c86854b8780e1a716b5ede11030adafacbb6a186",
}
CODES = [
    "GEN",
    "EXO",
    "LEV",
    "NUM",
    "DEU",
    "JOS",
    "JDG",
    "RUT",
    "1SA",
    "2SA",
    "1KI",
    "2KI",
    "1CH",
    "2CH",
    "EZR",
    "NEH",
    "EST",
    "JOB",
    "PSA",
    "PRO",
    "ECC",
    "SNG",
    "ISA",
    "JER",
    "LAM",
    "EZK",
    "DAN",
    "HOS",
    "JOL",
    "AMO",
    "OBA",
    "JON",
    "MIC",
    "NAM",
    "HAB",
    "ZEP",
    "HAG",
    "ZEC",
    "MAL",
    "MAT",
    "MRK",
    "LUK",
    "JHN",
    "ACT",
    "ROM",
    "1CO",
    "2CO",
    "GAL",
    "EPH",
    "PHP",
    "COL",
    "1TH",
    "2TH",
    "1TI",
    "2TI",
    "TIT",
    "PHM",
    "HEB",
    "JAS",
    "1PE",
    "2PE",
    "1JN",
    "2JN",
    "3JN",
    "JUD",
    "REV",
]
OSIS = [
    "Gen",
    "Exod",
    "Lev",
    "Num",
    "Deut",
    "Josh",
    "Judg",
    "Ruth",
    "1Sam",
    "2Sam",
    "1Kgs",
    "2Kgs",
    "1Chr",
    "2Chr",
    "Ezra",
    "Neh",
    "Esth",
    "Job",
    "Ps",
    "Prov",
    "Eccl",
    "Song",
    "Isa",
    "Jer",
    "Lam",
    "Ezek",
    "Dan",
    "Hos",
    "Joel",
    "Amos",
    "Obad",
    "Jonah",
    "Mic",
    "Nah",
    "Hab",
    "Zeph",
    "Hag",
    "Zech",
    "Mal",
    "Matt",
    "Mark",
    "Luke",
    "John",
    "Acts",
    "Rom",
    "1Cor",
    "2Cor",
    "Gal",
    "Eph",
    "Phil",
    "Col",
    "1Thess",
    "2Thess",
    "1Tim",
    "2Tim",
    "Titus",
    "Phlm",
    "Heb",
    "Jas",
    "1Pet",
    "2Pet",
    "1John",
    "2John",
    "3John",
    "Jude",
    "Rev",
]
NAMES = [
    "Genesis",
    "Exodus",
    "Leviticus",
    "Numbers",
    "Deuteronomy",
    "Joshua",
    "Judges",
    "Ruth",
    "1_Samuel",
    "2_Samuel",
    "1_Kings",
    "2_Kings",
    "1_Chronicles",
    "2_Chronicles",
    "Ezra",
    "Nehemiah",
    "Esther",
    "Job",
    "Psalms",
    "Proverbs",
    "Ecclesiastes",
    "Song_of_Solomon",
    "Isaiah",
    "Jeremiah",
    "Lamentations",
    "Ezekiel",
    "Daniel",
    "Hosea",
    "Joel",
    "Amos",
    "Obadiah",
    "Jonah",
    "Micah",
    "Nahum",
    "Habakkuk",
    "Zephaniah",
    "Haggai",
    "Zechariah",
    "Malachi",
    "Matthew",
    "Mark",
    "Luke",
    "John",
    "Acts",
    "Romans",
    "1_Corinthians",
    "2_Corinthians",
    "Galatians",
    "Ephesians",
    "Philippians",
    "Colossians",
    "1_Thessalonians",
    "2_Thessalonians",
    "1_Timothy",
    "2_Timothy",
    "Titus",
    "Philemon",
    "Hebrews",
    "James",
    "1_Peter",
    "2_Peter",
    "1_John",
    "2_John",
    "3_John",
    "Jude",
    "Revelation",
]
FROM_OSIS = dict(zip(OSIS, CODES, strict=True))
NAME = {code: name.replace("_", " ") for code, name in zip(CODES, NAMES, strict=True)}
NT = set(CODES[39:])
GOSPELS = {"MAT", "MRK", "LUK", "JHN"}
TORAH = {"EXO", "LEV", "NUM", "DEU"}
CATEGORIES = [
    ("word", "The word of the LORD came"),
    ("moses", "The LORD spoke to Moses"),
    ("speech", "Then he answered and said"),
    ("names", "The sons of"),
    ("years", "He lived, and he died"),
    ("reign", "In the year of the king"),
    ("psalm", "For the chief musician"),
    ("letter", "Grace to you and peace"),
    ("law", "Commands, offerings and measures"),
    ("retold", "Told again in another book"),
    ("other", "Everything else"),
]
EVIDENCE = {
    "lexical_m7": 1,
    "grammar_annotations": 2,
    "semantic_annotations": 4,
    "pretrained_semantic": 8,
    "structural_annotations": 16,
}
# Words too common to be worth highlighting as shared.
COMMON = {"853", "", "b", "c", "l", "d", "m", "k", "s", "i", "3588"} | set(
    ["ὁ", "καί", "δέ", "αὐτός", "ἐν", "εἰς", "οὐ", "εἰμί"]
)
MINIMUM_VOTES = 15
NS = "{http://www.bibletechnologies.net/2003/OSIS/namespace}"


def book(ref: str) -> str:
    return ref.split()[0]


def order(ref: str) -> tuple[int, int, int]:
    code, place = ref.split()
    chapter, verse = place.split(":")
    return CODES.index(code), int(chapter), int(verse)


def from_osis(ref: str) -> str:
    code, chapter, verse = ref.split("!")[0].split(".")
    return f"{FROM_OSIS[code]} {chapter}:{verse}"


class Texts:
    """Verses and lemmas in edition numbering, with their English counterparts."""

    def __init__(self, hebrew: Path, greek: Path, english: Path) -> None:
        self.tokens: dict[str, list[tuple[str, str]]] = {}
        for path in sorted(hebrew.glob("*.xml")):
            if path.name != "VerseMap.xml":
                self._read_hebrew(path)
        with greek.open(encoding="utf-8-sig", newline="") as stream:
            for row in csv.reader(stream, delimiter="\t", quoting=csv.QUOTE_NONE):
                if len(row) > 5 and row[0] != "BCV":
                    name, place = row[0].rsplit(" ", 1)
                    ref = f"{FROM_OSIS[name.replace(' ', '')]} {place}"
                    self.tokens.setdefault(ref, []).append((row[1], row[5]))
        self.to_english: dict[str, str] = {}
        for node in ET.parse(hebrew / "VerseMap.xml").getroot().iter():
            wlc, kjv = node.get("wlc"), node.get("kjv")
            if wlc and kjv:
                self.to_english.setdefault(from_osis(wlc), from_osis(kjv))
        self.from_english: dict[str, str] = {}
        for wlc, kjv in self.to_english.items():
            if wlc in self.tokens:
                self.from_english.setdefault(kjv, wlc)
        self.english: dict[str, str] = {}
        self.titles: dict[int, str] = {}
        for code, name in NAME.items():
            self._read_english(code, english / f"{name.lower().replace(' ', '')}.json")
        self.shifted = collections.Counter(self.to_english.values())

    def _read_hebrew(self, path: Path) -> None:
        for verse in ET.parse(path).getroot().iter(f"{NS}verse"):
            words: list[tuple[str, str]] = []

            def add(node: ET.Element, into: list[tuple[str, str]] = words) -> None:
                lemma = node.get("lemma", "")
                number = re.sub(r"[^0-9].*$", "", lemma.split("/")[-1].strip()) or lemma
                into.append(("".join(node.itertext()).replace("/", ""), number))

            for node in verse:
                kind = node.tag.removeprefix(NS)
                if kind == "w" and node.get("type") != "x-ketiv":
                    add(node)
                elif kind == "seg" and node.get("type") == "x-maqqef" and words:
                    words[-1] = (words[-1][0] + "־", words[-1][1])
                elif kind == "note":
                    for word in node.iter(f"{NS}w"):
                        add(word)
            self.tokens[from_osis(verse.get("osisID", ""))] = words

    def _read_english(self, code: str, path: Path) -> None:
        heading, seen = None, set()
        for part in json.loads(path.read_text(encoding="utf-8")):
            if part["type"] == "header" and not part["value"].upper().startswith("BOOK"):
                heading = part["value"].strip()
            chapter = part.get("chapterNumber")
            if chapter is None:
                continue
            if code == "PSA" and chapter not in seen:
                if heading:
                    self.titles[chapter] = heading
                heading = None
            seen.add(chapter)
            if "verseNumber" in part and "value" in part:
                ref = f"{code} {chapter}:{part['verseNumber']}"
                joined = f"{self.english.get(ref, '')} {part['value']}"
                self.english[ref] = re.sub(r"\s+", " ", joined).strip()

    def counterpart(self, ref: str) -> str:
        return self.to_english.get(ref, ref)

    def title(self, ref: str) -> str | None:
        """The psalm's heading, where the Hebrew edition numbers it as a verse."""
        if book(ref) != "PSA" or ref in self.to_english or not self.shifted[ref]:
            return None
        return self.titles.get(order(ref)[1])

    def plain(self, ref: str) -> str:
        return self.english[self.counterpart(ref)]

    def words(self, ref: str) -> list[str]:
        text = " ".join(word for word, _ in self.tokens[ref])
        if book(ref) in NT:
            return re.sub(r"[^\w\s]", "", text).lower().split()
        return re.sub(r"[^\u05d0-\u05ea ]", "", text.replace("־", " ")).split()

    def overlap(self, a: str, b: str) -> float:
        x, y = set(self.words(a)), set(self.words(b))
        return len(x & y) / max(1, min(len(x), len(y)))


def capitals(text: str) -> tuple[int, float]:
    words = re.sub(r"[^A-Za-z\s-]", "", text).split()
    return len(words), sum(word[0].isupper() for word in words) / max(1, len(words))


def verse_refrain(texts: Texts, ref: str) -> str | None:
    """Name the set phrase a verse is built on, by simple wording rules."""
    if texts.title(ref):
        return "psalm"
    english = texts.plain(ref)
    if book(ref) in NT:
        closing = (
            r"(grace|mercy|peace).{0,60}(be with|to you|from god)|be with (you|your)"
            r"|^paul, an apostle|greet|glory .*for ?ever|amen\.?$"
        )
        epistle = book(ref) not in GOSPELS | {"ACT"}
        return "letter" if epistle and re.search(closing, english, re.IGNORECASE) else None
    words = texts.words(ref)
    hebrew, count = " ".join(words), len(words)
    to_moses = re.search(r"משה|אהרן", hebrew)
    came = r"(דבר|וידבר) יהוה.*(אל|ביד)|היה דבר יהוה|דבר יהוה אשר היה|הדבר אשר היה"
    if re.search(came, hebrew) and not to_moses:
        return "word"
    if re.search(r"(וידבר|ויאמר|דבר) (יהוה|אלהים).*(משה|אהרן)", hebrew) and count <= 14:
        return "moses"
    regnal = r"(מלך|במלכו|למלך).*(שנה|שנת|בשנת|שנים)|(בשנת|שנה).*מלך|אביו.*וימלך|וימלך"
    if re.search(regnal, hebrew) and re.search(r"reign|king|year", english):
        return "reign"
    if re.search(r"שנה|שנים", hebrew) and re.search(
        r"(lived|became the father|all the days)", english
    ):
        return "years"
    if re.search(r"^(ויען|ויסף|ויאמר|ודבר|לאמר|וידבר)", hebrew) and count <= 9:
        return "speech"
    speaking = re.search(r"spoke|said|saying", english)
    lineage = (
        r"\bsons of\b|became the father of|^the son of|the son of\b.*\bthe son of"
        r"|the family of the|generations of|^of [A-Z]"
    )
    if re.search(lineage, english) and not speaking:
        return "names"
    length, share = capitals(english)
    narrative = re.search(r"spoke|said|saying|did|prayed|Praise", english)
    return "names" if 0 < length <= 10 and share >= 0.4 and not narrative else None


def pair_refrain(texts: Texts, near: Links, a: str, b: str) -> str:
    x, y = verse_refrain(texts, a), verse_refrain(texts, b)
    ta, tb, ba, bb = texts.plain(a), texts.plain(b), book(a), book(b)
    size = min(len(set(texts.words(a))), len(set(texts.words(b))))
    if x == y == "psalm":
        return "psalm"
    if ba in GOSPELS and bb in GOSPELS and ba != bb:
        return "retold" if texts.overlap(a, b) >= 0.5 or near.beside(a, b, 1) else "other"
    verdict = (
        r"(evil|right) in Yahweh’s (sight|eyes)|which was (evil|right)"  # noqa: RUF001
        r"|high places were not|rest of the acts|slept with his fathers"
    )
    if re.search(verdict, ta) and re.search(verdict, tb):
        return "reign"
    lifespan = r"then he died|All (of )?the days of"
    if re.search(lifespan, ta) and re.search(lifespan, tb):
        return "years"
    if x and x == y:
        copied = ba != bb and texts.overlap(a, b) >= 0.8 and size >= 6
        return "retold" if x in {"names", "reign"} and copied else x
    if x and y and {x, y} <= {"word", "moses", "speech"}:
        return "speech"
    for one, other in ((x, y), (y, x)):
        if one in {"word", "letter", "reign"} and not other:
            return one
    if ba != bb and texts.overlap(a, b) >= 0.6 and size >= 6:
        return "retold"
    (na, fa), (nb, fb) = capitals(ta), capitals(tb)
    if min(fa, fb) >= 0.4 and max(na, nb) <= 16:
        return "names"
    return "law" if ba in TORAH and bb in TORAH else "other"


class Links:
    """OpenBible cross references, in English numbering."""

    def __init__(self, path: Path, texts: Texts) -> None:
        self.texts = texts
        self.rows: list[tuple[str, str, int]] = []
        self.start: dict[str, list[tuple[str, int]]] = {}
        for line in path.read_text(encoding="utf-8").splitlines()[1:]:
            source, target, votes = line.split("\t")[:3]
            a, b = from_osis(source), from_osis(target.split("-")[0])
            self.rows.append((a, b, int(votes)))
            end = target.split("-")[-1].split(".")
            self.start.setdefault(a, []).append((b, int(end[2])))

    def beside(self, a: str, b: str, reach: int) -> bool:
        x, y = (order(self.texts.counterpart(ref)) for ref in (a, b))
        for one, other in ((x, y), (y, x)):
            for shift in range(-reach, reach + 1):
                for target, end in self.start.get(f"{CODES[one[0]]} {one[1]}:{one[2] + shift}", []):
                    t = order(target)
                    if t[:2] == other[:2] and t[2] - reach <= other[2] <= max(t[2], end) + reach:
                        return True
        return False


def without_accents(text: str) -> str:
    """Drop cantillation, keep vowels."""
    if not re.search("[\u05d0-\u05ea]", text):
        return text
    return "".join(
        c
        for c in unicodedata.normalize("NFD", text)
        if not ("\u0591" <= c <= "\u05af" or c == "\u05bd")
    )


def build(arguments: argparse.Namespace) -> None:
    rows = []
    for name, expected in LEDGERS.items():
        raw = (arguments.ledgers / name).read_bytes()
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError(f"{name} is not the authenticated ledger.")
        rows += [json.loads(line) for line in raw.decode("utf-8").splitlines()]
    texts = Texts(arguments.hebrew, arguments.greek, arguments.english)
    links = Links(arguments.links, texts)
    refs = sorted(texts.tokens, key=order)
    index = {ref: position for position, ref in enumerate(refs)}

    books = []
    for code in CODES:
        chapters: dict[int, list[int]] = collections.defaultdict(list)
        for ref in refs:
            if book(ref) == code:
                chapters[order(ref)[1]].append(order(ref)[2])
        columns = [
            len(v) if v == list(range(1, len(v) + 1)) else v for _, v in sorted(chapters.items())
        ]
        books.append([code, NAME[code], columns])

    identity = {name: position for position, (name, _) in enumerate(CATEGORIES)}
    pairs, used = [], set()
    for row in rows:
        a, b = sorted((row["passage_a_reference"], row["passage_b_reference"]), key=order)
        used |= {a, b}
        evidence = sum(EVIDENCE.get(g, 0) for g in row["original_language_independence_groups"])
        pairs.append(
            [
                index[a],
                index[b],
                round(row["ensemble_score"], 3),
                evidence,
                identity[pair_refrain(texts, links, a, b)],
                0 if row["tier_a_eligible"] else 1,
            ]
        )
    pairs.sort(key=lambda pair: (-pair[2], pair[0], pair[1]))

    lemmas: dict[str, int] = {}
    verses: dict[int, dict[str, object]] = {}
    for ref in sorted(used, key=order):
        language = "g" if book(ref) in NT else "h"
        line: list[object] = []
        for word, lemma in texts.tokens[ref]:
            shown = without_accents(word)
            known = lemma in COMMON
            line.append(
                shown if known else [shown, lemmas.setdefault(language + lemma, len(lemmas))]
            )
        title, counterpart = texts.title(ref), texts.counterpart(ref)
        entry: dict[str, object] = {"o": line, "e": title or texts.plain(ref)}
        if title:
            entry["t"] = 1
        elif counterpart != ref:
            entry["r"] = counterpart.split()[1]
        verses[index[ref]] = entry

    degree: collections.Counter[int] = collections.Counter()
    strongest: dict[tuple[int, int], int] = {}
    for a, b, votes in links.rows:
        ends = sorted(index.get(texts.from_english.get(ref, ref), -1) for ref in (a, b))
        if ends[0] < 0 or ends[0] == ends[1]:
            continue
        degree.update(ends)
        if votes >= MINIMUM_VOTES:
            key = (ends[0], ends[1])
            strongest[key] = max(votes, strongest.get(key, votes))
    drawn = sorted(strongest, key=lambda key: (-strongest[key], key))

    def dump(name: str, value: object) -> None:
        text = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
        (OUT / name).write_text(text + "\n", encoding="utf-8")

    OUT.mkdir(parents=True, exist_ok=True)
    dump("books.json", books)
    dump("pairs.json", {"categories": CATEGORIES, "pairs": pairs, "verses": verses})
    (OUT / "known.bin").write_bytes(b"".join(struct.pack("<HH", *key) for key in drawn))
    (OUT / "degree.bin").write_bytes(bytes(min(255, degree[i]) for i in range(len(refs))))
    beside = sum(links.beside(refs[a], refs[b], 2) for a, b, *_ in pairs)
    counts = collections.Counter(CATEGORIES[pair[4]][0] for pair in pairs)
    print(f"{len(refs)} verses, {len(pairs)} pairs, {len(drawn)} of {len(links.rows)} links drawn")
    print(f"{beside} pairs within two verses of an existing link; {dict(counts)}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0] if __doc__ else None)
    for option in ("ledgers", "hebrew", "greek", "english", "links"):
        parser.add_argument(f"--{option}", type=Path, required=True)
    build(parser.parse_args())
