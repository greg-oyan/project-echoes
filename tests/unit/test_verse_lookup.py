"""The verse lookup: reading citations, lining up editions, and the files the site serves."""

# ruff: noqa: RUF001

from __future__ import annotations

import importlib.util
import json
import sys
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any

import pytest

ROOT = Path(__file__).resolve().parents[2]
EXPERIMENT = ROOT / "experiments" / "between_testaments"
BIBLE = ROOT / "site" / "data" / "bible"


def module(name: str, folder: Path) -> ModuleType:
    spec = importlib.util.spec_from_file_location(name, folder / f"{name}.py")
    assert spec and spec.loader
    loaded = importlib.util.module_from_spec(spec)
    sys.modules[name] = loaded
    spec.loader.exec_module(loaded)
    return loaded


@pytest.fixture(scope="module")
def noted() -> ModuleType:
    return module("noted", EXPERIMENT)


@pytest.fixture(scope="module")
def builder() -> ModuleType:
    return module("build_verse_data", ROOT / "scripts")


@pytest.fixture(scope="module")
def numbering(builder: ModuleType) -> Any:
    return builder.bridge.Numbering()


def load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.mark.parametrize(
    ("text", "language", "expected"),
    [
        ("See Isa 40:3-5, 8; 53:7.", "en", "ISA 40:3 ISA 40:4 ISA 40:5 ISA 40:8 ISA 53:7"),
        ("compare Isa. xl. 3 and 1 Kings xxii. 38", "en", "ISA 40:3 1KI 22:38"),
        ("(Luke 2:1; 1 John 2:2)", "en", "LUK 2:1 1JN 2:2"),
        ("II Sam 7:14", "en", "2SA 7:14"),
        ("Isa 1:1", "en", "ISA 1:1"),
        ("Song of Solomon 2:1", "en", "SNG 2:1"),
        ("Zie Jes. 28:16 en 1 Kon. 19:10", "nl", "ISA 28:16 1KI 19:10"),
        ("5. Mose 6,4 und Jes 40,3", "de", "DEU 6:4 ISA 40:3"),
        ("at 10:30 on the 4th; is 5:1 odds good?", "en", "ISA 5:1"),
        ("nothing here", "en", ""),
    ],
)
def test_finds_the_verses_a_note_cites(
    noted: ModuleType, text: str, language: str, expected: str
) -> None:
    found = [
        f"{book} {chapter}:{verse}" for book, chapter, verse in noted.references(text, language)
    ]
    assert " ".join(found) == expected


def test_a_note_covers_the_verses_up_to_the_next_one(noted: ModuleType, tmp_path: Path) -> None:
    content = [
        {"type": "verse", "number": 1, "content": ["As in Gen 1:1."]},
        {"type": "verse", "number": 4, "content": ["As in Ps 2:7."]},
    ]
    chapter = {"chapter": {"number": 1, "content": content}, "numberOfVerses": 6}
    empty = {"chapter": {"number": 2, "content": []}, "numberOfVerses": 3}
    work = tmp_path / "work.json"
    work.write_text(json.dumps({"books": [{"id": "JHN", "chapters": [chapter, empty]}]}), "utf-8")
    first, second = noted.notes(work, "en")
    assert (first.first, first.last, first.cites) == (1, 3, {("GEN", 1, 1)})
    assert (second.first, second.last, second.cites) == (4, 6, {("PSA", 2, 7)})


def test_editions_agree_on_which_verse_is_which(numbering: Any) -> None:
    greek, hebrew = numbering.greek_to_english, numbering.hebrew_to_english
    assert greek(("PSA", 21, 2)) == hebrew(("PSA", 22, 2)) == ("PSA", 22, 1)
    assert greek(("PSA", 21, 1)) is None, "the psalm's title"
    assert greek(("JER", 38, 31)) == ("JER", 31, 31)
    assert greek(("JOL", 3, 1)) == hebrew(("JOL", 3, 1)) == ("JOL", 2, 28)
    assert greek(("MAL", 3, 23)) == ("MAL", 4, 6)
    assert greek(("DAN", 3, 50)) is None, "the prayers added to Daniel"
    assert greek(("EZR", 11, 1)) == ("NEH", 1, 1)
    assert hebrew(("MAL", 3, 23)) == ("MAL", 4, 5)
    assert hebrew(("GEN", 1, 1)) == greek(("GEN", 1, 1)) == ("GEN", 1, 1)


def test_a_verse_that_holds_several_is_split(builder: ModuleType) -> None:
    numbering = builder.bridge.Numbering()
    rows = numbering.table["split"] = [r for r in numbering.table["split"] if r[0] == "ISA"]
    ((book, chapter, verse, opening, *_, c, v),) = rows
    verses = {(book, chapter, verse): f"Before. {opening} after", (book, c, v): "taken"}
    ((piece, english),) = numbering.split(verses, 3).items()
    assert english == (book, c, v) and piece == (book, chapter, verse + 1)
    assert verses[book, chapter, verse] == "Before." and verses[piece].startswith(opening)


def test_reads_the_usfm_files(builder: ModuleType, tmp_path: Path) -> None:
    path = tmp_path / "02-GENgrcbrent.usfm"
    path.write_text(
        "\\id GEN\n\\h ΓΕΝΕΣΙΣ\n\\c 1\n\\p\n\\v 1 ʼΑβιὰ ἐπʼ \\add τὴν\\add* γῆν\\f + a note\\f*\n"
        "\\q and more\n\\v 2 two\n\\v 2a extra\n\\c 2\n\\s a heading\n\\v 1 next\n",
        "utf-8",
    )
    assert builder.bridge.read_usfm(path) == {
        (1, 1): "Ἀβιὰ ἐπ’ τὴν γῆν and more",
        (1, 2): "two extra",
        (2, 1): "next",
    }


def test_headwords_find_their_places(builder: ModuleType) -> None:
    tokens = ["καὶ", "ἔλουσαν", "τὸ", "αἷμα", "οἱ", "κύνες"]
    words = ["και", "λουω", "ο", "αιμα", "ο", "κυων"]
    form = {"κυνεσ": "κυων", "ελουσαν": "λουω"}
    assert builder.place_words(tokens, words, form) == [0, 1, 2, 3, 4, 5]
    # The sister edition lacks one word here and has an extra one.
    assert builder.place_words(tokens, ["και", "αιμα", "ιδου", "κυων"], form)[1] == 3


def test_strength_never_falls_as_the_score_rises(builder: ModuleType) -> None:
    blank = {"old": ("GEN", 1, 1), "greek": ("GEN", 1, 1), "place": 1, "without_english": 1}
    matches = [
        builder.Match(new=("ROM", 1, k), score=float(k), words=0.0, meaning=0.0, shared=[], **blank)
        for k in range(1, 1001)
    ]
    known = [(match.new[2] * 7919) % 1000 < match.new[2] for match in matches]
    strength = builder.strengths(matches, known)
    in_order = [strength[match.new, match.old] for match in matches]
    assert in_order == sorted(in_order) and in_order[0] < 15 and in_order[-1] > 85


def test_learns_spellings_from_verses_that_line_up(builder: ModuleType) -> None:
    first, second = ("GEN", 1, 1), ("GEN", 1, 2)
    books = SimpleNamespace(
        old_keys=[first, second],
        old={first: "καὶ ἐκέκραξεν", second: "καὶ εἶδε φῶς"},
        old_words=[["και", "κραζω"], ["και", "οραω"]],
    )
    words = builder.Glossary.__new__(builder.Glossary)
    words.form = {}
    words.learn(books)
    assert words.form == {"και": "και", "εκεκραξεν": "κραζω"}, "a verse out of step teaches nothing"


OLD_BOOKS = 39


@pytest.fixture(scope="module")
def site() -> dict[str, Any]:
    """Every chapter file, with the index that says how long each should be."""
    index = load(BIBLE / "books.json")
    chapters = {
        (code, number): load(BIBLE / code / f"{number}.json")
        for code, _, counts in index["books"]
        for number in range(1, len(counts) + 1)
    }
    return {**index, "chapters": chapters}


def test_every_chapter_is_there_and_whole(site: dict[str, Any]) -> None:
    old = [code for code, *_ in site["books"][:OLD_BOOKS]]
    english = {name: iter(load(BIBLE / f"{name}.json")) for name in ("old", "new")}
    files = {path.relative_to(BIBLE).as_posix() for path in BIBLE.rglob("*.json")}
    expected = {f"{code}/{number}.json" for code, number in site["chapters"]}
    assert files == expected | {"books.json", "finds.json", "new.json", "old.json"}
    for code, _, counts in site["books"]:
        for number, count in enumerate(counts, 1):
            verses = site["chapters"][code, number]["v"]
            assert len(verses) == count, (code, number)
            side = english["old" if code in old else "new"]
            assert [verse["e"] for verse in verses] == [next(side) for _ in verses], (code, number)
    assert all(next(rest, None) is None for rest in english.values())


def test_every_match_points_at_a_real_verse(site: dict[str, Any]) -> None:
    places = {
        f"{code}.{number}.{verse}"
        for code, _, counts in site["books"]
        for number, count in enumerate(counts, 1)
        for verse in range(1, count + 1)
    }
    old = {code for code, *_ in site["books"][:OLD_BOOKS]}
    pairs: dict[tuple[str, str], tuple[Any, ...]] = {}
    for (code, number), chapter in site["chapters"].items():
        for at, verse in enumerate(chapter["v"], 1):
            here = f"{code}.{number}.{at}"
            for link in verse.get("k", []):
                assert link[0] in places and (link[0][:3] in old) != (code in old)
            if code in old:
                continue
            assert len(verse.get("m", range(10))) == 10, here
            assert "m" in verse or "g" not in verse, here
            for to, strength, status, _votes, works, wording, meaning, alone, words in verse.get(
                "m", []
            ):
                assert to in places and to[:3] in old and to in chapter["t"], here
                assert 1 <= strength <= 99 and status in "qlnx-" and alone >= 1
                assert {wording, meaning} <= set(range(1, 6))
                assert (status != "-") or not works, "a cited match can't be called not found"
                assert all(work < len(site["works"]) for work in works)
                tokens = verse["g"].split(" ")
                assert all(word in chapter["w"] for word, *_ in words)
                assert all(spots and spots[-1] < len(tokens) for _, spots, _ in words)
                pairs[here, to] = (strength, status)
    assert len(pairs) == 79_420
    # The Old Testament files repeat the same matches from the other side.
    for (code, number), chapter in site["chapters"].items():
        for at, verse in enumerate(chapter["v"], 1) if code in old else ():
            for new, strength, status, *_ in verse.get("m", []):
                assert pairs[new, f"{code}.{number}.{at}"] == (strength, status)


def test_the_500_that_were_read_are_all_shown(site: dict[str, Any]) -> None:
    reading = load(EXPERIMENT / "reading.json")
    leads = {
        tuple(".".join(map(str, lead[side])) for side in ("new", "old"))
        for lead in load(EXPERIMENT / "leads.json")["leads"]
    }
    finds = load(BIBLE / "finds.json")
    assert len(finds) == 500
    assert [row[:3] for row in finds] == reading["read"]
    assert all(kind in reading["kinds"] for _, _, kind in reading["read"])
    for new, old, kind, _strength, status, works, *_ in finds:
        assert ((new, old) in leads) == (kind == "lead")
        assert status in "nx-" and (status == "n") == bool(works)
    strengths = [row[3] for row in finds]
    assert strengths == sorted(strengths, reverse=True)
    for ref in site["surprises"]:
        code, number, verse = ref.split(".")
        assert "m" in site["chapters"][code, int(number)]["v"][int(verse) - 1]


def test_the_review_batch_gives_nothing_away() -> None:
    batch = load(ROOT / "site" / "data" / "review.json")
    items, leads = batch["items"], load(EXPERIMENT / "leads.json")["leads"]
    kinds = [item["reveal"]["type"] for item in items]
    assert kinds.count("between_testaments_lead") == len(leads) == 40
    assert kinds.count("random_pair") == batch["controls"] == 6
    assert [item["id"] for item in items] == [f"pair-{k:02}" for k in range(1, len(items) + 1)]
    verdicts = {lead["title"]: lead["verdict"] for lead in leads}
    later = [item["reveal"].get("title") for item in items[batch["first"] :]]
    assert {verdicts[title] for title in later if title} == {"printed"}
    for item in items:
        assert set(item) == {"id", "source", "target", "words", "evidence", "reveal"}
        sides = item["source"], item["target"]
        assert all(set(side) == {"reference", "text", "greek", "english", "note"} for side in sides)
        assert item["evidence"]["notes"] == items[0]["evidence"]["notes"], "no hint in the notes"
        assert "*" in item["source"]["greek"] and "*" in item["target"]["greek"]
