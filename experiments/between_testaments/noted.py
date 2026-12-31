"""Find who has already put two verses side by side.

Reads commentaries and cross-reference works in the JSON format of bible.helloao.org and
collects every verse reference inside every note. A pair of verses counts as noted when a
note on one of them cites the other.

    python noted.py FOLDER          # one ``<id>.json`` for each work in WORKS

Only the fact that a work cites a pair is kept. None of its wording is.
"""

# ruff: noqa: RUF001

from __future__ import annotations

import collections
import json
import re
import sys
from collections.abc import Iterator
from pathlib import Path
from typing import NamedTuple

Verse = tuple[str, int, int]


class Work(NamedTuple):
    name: str
    year: str
    language: str = "en"


# Years are those of first publication, or of the last volume for works that took decades.
WORKS = {
    "catena": Work("the Catena Aurea of Thomas Aquinas", "1260s"),
    "luther": Work("Martin Luther", "1500s"),
    "calvincommentaries": Work("John Calvin", "1540s–60s"),
    "john-calvin": Work("John Calvin", "1540s–60s"),
    "geneva": Work("the Geneva Bible notes", "1599"),
    "dutkant": Work("the Dutch States Bible notes", "1637", "nl"),
    "lightfoot": Work("John Lightfoot", "1600s"),
    "burkitt": Work("William Burkitt", "1700s"),
    "matthew-henry": Work("Matthew Henry", "1700s"),
    "john-gill": Work("John Gill", "1740s–60s"),
    "rieger": Work("Carl Heinrich Rieger", "1828", "de"),
    "adam-clarke": Work("Adam Clarke", "1810s–20s"),
    "tsk": Work("the Treasury of Scripture Knowledge", "1830s"),
    "barnes": Work("Albert Barnes", "1830s–50s"),
    "family": Work("the Family Bible notes", "1850s"),
    "keil-delitzsch": Work("Keil and Delitzsch", "1860s–70s"),
    "jamieson-fausset-brown": Work("Jamieson, Fausset and Brown", "1871"),
    "abbott": Work("John S. C. Abbott", "1878"),
    "dtn": Work("John Nelson Darby", "1890"),
    "pnt": Work("the People’s New Testament", "1891"),
    "tfg": Work("the Fourfold Gospel", "1914"),
    "scofield": Work("the Scofield Bible", "1917"),
    "quotingpassages": Work("a list of Scripture quoting Scripture", ""),
    "mak": Work("Matthias Ansorg", "2000s", "de"),
    "tyndale": Work("the Tyndale study notes", "2019"),
}

# Every way these works write a book's name, without the number in front.
ENGLISH = """
GEN genesis gen ge gn|EXO exodus exod exo ex|LEV leviticus lev le|NUM numbers numb num nu
DEU deuteronomy deut deu de dt|JOS joshua josh jos|JDG judges judg jdg jud|RUT ruth rut ru
EZR ezra ezr|NEH nehemiah neh ne|EST esther esth est es|JOB job jb|PSA psalms psalm psal psa pss ps
PRO proverbs prov pro pr|ECC ecclesiastes eccles eccl ecc ec
SNG song of solomon|SNG song of songs|SNG song canticles cant can sol so ca
ISA isaiah isa is|JER jeremiah jer je|LAM lamentations lam la|EZK ezekiel ezek eze ezk
DAN daniel dan da|HOS hosea hos ho|JOL joel joe jol|AMO amos amo am|OBA obadiah obad oba ob
JON jonah jon|MIC micah mic mi|NAM nahum nah nam na|HAB habakkuk hab|ZEP zephaniah zeph zep
HAG haggai hag|ZEC zechariah zech zec|MAL malachi mal
MAT matthew matth matt mat mt|MRK mark mar mrk mr mk|LUK luke luk lu lk|JHN john joh jhn jn
ACT acts of the apostles|ACT acts act ac|ROM romans rom ro|GAL galatians gal ga
EPH ephesians ephes eph ep|PHP philippians phil php|COL colossians col|TIT titus tit
PHM philemon philem phm phlm|HEB hebrews heb he|JAS james jas jam|JUD jude
REV revelation rev re apoc
"""
DUTCH = """
GEN genesis gen|EXO exodus exod ex|LEV leviticus lev|NUM numeri num|DEU deuteronomium deut
JOS jozua joz|JDG richteren richt|RUT ruth|EZR ezra|NEH nehemia neh|EST esther esth|JOB job
PSA psalmen psalm ps|PRO spreuken spreuk spr|ECC prediker pred|SNG hooglied hoogl
ISA jesaja jes|JER jeremia jer|LAM klaagliederen klaagl|EZK ezechiël ezechiel ezech|DAN daniël dan
HOS hosea hos|JOL joël joel|AMO amos|OBA obadja obad|JON jona|MIC micha mich|NAM nahum nah
HAB habakuk hab|ZEP zefanja zef|HAG haggai hagg|ZEC zacharia zach|MAL maleachi mal
MAT mattheüs mattheus matth|MRK markus mark|LUK lukas luk|JHN johannes joh|ACT handelingen hand
ROM romeinen rom|GAL galaten gal|EPH efeze ef|PHP filippenzen filipp fil|COL kolossenzen kol col
TIT titus tit|PHM filemon filem|HEB hebreeën hebr|JAS jakobus jak|JUD judas jud
REV openbaring openb
"""
GERMAN = """
JOS josua jos|JDG richter ri|RUT rut ruth|EZR esra|NEH nehemia neh|EST ester esther est|JOB hiob hi
PSA psalmen psalm ps|PRO sprüche spr|ECC prediger pred|SNG hoheslied hl|ISA jesaja jes
JER jeremia jer|LAM klagelieder klgl|EZK hesekiel hes|DAN daniel dan|HOS hosea hos|JOL joel
AMO amos am|OBA obadja|JON jona jon|MIC micha mi|NAM nahum nah|HAB habakuk habac hab
ZEP zefanja zef|HAG haggai hag
ZEC sacharja sach|MAL maleachi mal|MAT matthäus matth mt|MRK markus mark mk|LUK lukas luk lk
JHN johannes joh|ACT apostelgeschichte apg|ROM römer röm rm|GAL galater gal|EPH epheser eph
PHP philipper phil|COL kolosser kol|TIT titus tit|PHM philemon phlm|HEB hebräer hebr hebräerbrief
JAS jakobus jak|JUD judas|REV offenbarung offenb offb off
"""
NUMBERED = {
    "en": """1SA samuel sam sa sm|1KI kings kin kgs ki kg|1CH chronicles chron chr ch
1CO corinthians cor co|1TH thessalonians thess thes th|1TI timothy tim ti|1PE peter pet pe pt
1JN john joh jn jo""",
    "nl": """1SA samuël samuel sam|1KI koningen kon|1CH kronieken kron|1CO korinthe kor cor
1TH thessalonicenzen thess|1TI timotheüs tim|1PE petrus petr|1JN johannes joh""",
    "de": """1SA samuel sam|1KI könige kön|1CH chronik chr|1CO korinther kor
1TH thessalonicher thess|1TI timotheus tim|1PE petrus petr|1JN johannes joh|GEN mose mos mo""",
}
ORDER = {
    "1SA": ("1SA", "2SA"),
    "1KI": ("1KI", "2KI"),
    "1CH": ("1CH", "2CH"),
    "1CO": ("1CO", "2CO"),
    "1TH": ("1TH", "2TH"),
    "1TI": ("1TI", "2TI"),
    "1PE": ("1PE", "2PE"),
    "1JN": ("1JN", "2JN", "3JN"),
    "GEN": ("GEN", "EXO", "LEV", "NUM", "DEU"),
}
PLACE = {"1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "i": 1, "ii": 2, "iii": 3}
SPACED = {"song of solomon", "song of songs", "acts of the apostles"}


def _names(table: str) -> dict[str, str]:
    out: dict[str, str] = {}
    for entry in re.split(r"[|\n]", table.strip()):
        code, _, names = entry.strip().partition(" ")
        for name in [names] if names in SPACED else names.split():
            out[name] = code
    return out


def _pattern(language: str) -> tuple[re.Pattern[str], dict[str, str], dict[str, str]]:
    plain = _names({"en": ENGLISH, "nl": DUTCH, "de": GERMAN}[language])
    numbered = _names(NUMBERED[language])

    def either(names: dict[str, str]) -> str:
        return "|".join(sorted(map(re.escape, names), key=len, reverse=True))

    mark = r"[:.,]" if language == "de" else r"[:.]"
    letters = r"[^\W\d_]"
    second = rf"(?:{either(numbered)})(?!{letters})"
    # A number that opens the next book's name ("; 1 John 2:2") isn't another verse.
    another = rf"\d{{1,3}}(?!\d)(?!\s?\.?\s*{second})"
    pattern = rf"""(?<![^\W_])
        (?:(?:(?P<n>[1-5])\s?\.?\s*|(?P<roman>iii|ii|i)\s+)(?P<second>{second})
          |(?P<book>{either(plain)})(?!{letters}))
        \.?,?\s*(?P<c>\d{{1,3}}|[clxvi]+)\s?{mark}\s?(?P<v>\d{{1,3}})(?!\d)
        (?P<rest>(?:\s?[-–,;]\s?(?:\d{{1,3}}\s?[:.]\s?)?{another})*)"""
    return re.compile(pattern, re.IGNORECASE | re.VERBOSE), plain, numbered


PATTERNS = {language: _pattern(language) for language in ("en", "nl", "de")}


def _number(text: str) -> int:
    if text.isdigit():
        return int(text)
    value = {"i": 1, "v": 5, "x": 10, "l": 50, "c": 100}
    figures = [value[letter] for letter in text.lower()]
    pairs = zip(figures, [*figures[1:], 0], strict=True)
    return sum(-now if now < following else now for now, following in pairs)


def references(text: str, language: str = "en") -> Iterator[Verse]:
    """Every verse a passage of commentary names: 'Isa 40:3-5, 8; 53:7' gives five."""
    pattern, plain, numbered = PATTERNS[language]
    for match in pattern.finditer(text):
        if match["second"]:
            books = ORDER[numbered[match["second"].lower()]]
            place = PLACE[(match["n"] or match["roman"]).lower()]
            if place > len(books):
                continue
            book = books[place - 1]
        else:
            book = plain[match["book"].lower()]
        chapter, verse = _number(match["c"]), int(match["v"])
        yield book, chapter, verse
        for sign, other, number in re.findall(
            r"([-–,;])\s?(?:(\d{1,3})\s?[:.]\s?)?(\d{1,3})(?!\d)", match["rest"]
        ):
            if sign in "-–" and not other:
                for step in range(verse + 1, min(int(number), verse + 40) + 1):
                    yield book, chapter, step
            else:
                if other:
                    chapter = int(other)
                yield book, chapter, int(number)
            verse = int(number)


def _flat(node: object) -> str:
    if isinstance(node, str):
        return node + " "
    if isinstance(node, list):
        return "".join(map(_flat, node))
    if isinstance(node, dict):
        return "".join(
            _flat(value)
            for key, value in node.items()
            if key in ("text", "content", "introduction", "poem") or isinstance(value, list | dict)
        )
    return ""


class Note(NamedTuple):
    book: str
    chapter: int
    first: int
    last: int
    cites: frozenset[Verse]


def notes(path: Path, language: str) -> Iterator[Note]:
    """Each note with the verses it covers: up to the verse where the next note starts."""
    for book in json.loads(path.read_text("utf-8"))["books"]:
        for entry in book["chapters"]:
            chapter = entry.get("chapter", entry)
            found = [(x.get("number") or 1, x) for x in chapter["content"] if isinstance(x, dict)]
            if not found:
                continue
            starts = sorted({number for number, _ in found})
            end = max(entry.get("numberOfVerses") or 0, starts[-1])
            last = dict(zip(starts, [*(start - 1 for start in starts[1:]), end], strict=True))
            for number, item in found:
                cites = frozenset(references(_flat(item.get("content", item)), language))
                if cites:
                    yield Note(book["id"], chapter["number"], number, last[number], cites)


def collect(folder: Path) -> dict[str, list[Note]]:
    return {
        work: list(notes(folder / f"{work}.json", WORKS[work].language))
        for work in WORKS
        if (folder / f"{work}.json").exists()
    }


def main() -> None:
    counts = collections.Counter()
    for work, found in collect(Path(sys.argv[1])).items():
        counts[work] = sum(len(note.cites) for note in found)
        print(f"{work:24s} {len(found):6d} notes with references, {counts[work]:7d} verses cited")
    print(f"{sum(counts.values()):,} in all")


if __name__ == "__main__":
    main()
