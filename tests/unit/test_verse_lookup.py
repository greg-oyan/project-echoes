"""The verse lookup: reading citations, lining up editions, and the files the site serves."""

# ruff: noqa: RUF001

from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path
from types import ModuleType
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
def word_links() -> ModuleType:
    return module("word_links", ROOT / "scripts")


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


def test_learns_which_word_translates_which(word_links: ModuleType) -> None:
    verses = [
        (1, ["ο", "κυων", "τρεχω"], "the dog runs"),
        (2, ["ο", "κυων", "πινω"], "the dog drinks"),
        (3, ["ο", "υσ", "πινω"], "the sow drinks"),
        (4, ["υσ", "ο", "λουω"], "swine washed the"),
        (5, ["ο", "υσ", "τρεχω"], "the swine runs"),
        (6, ["ο", "ανηρ", "λουω"], "the man is washing"),
    ] * 3
    verses = [((copy, number), *rest) for copy, (number, *rest) in enumerate(verses)]
    links = word_links.WordLinks(verses, [("υσ", "sow swine"), ("κυων", "dog")])
    found = {number: links.english((copy, number), [0, 1, 2]) for copy, number in links.start}
    assert found == {1: [1, 2], 2: [1, 2], 3: [1, 2], 4: [0, 1], 5: [1, 2], 6: [1, 3]}
    assert links.english("no such verse", [0]) == []


def test_counts_words_and_endings(word_links: ModuleType) -> None:
    assert word_links.words("“Don’t,” he said—twice: 2 Kings") == [
        "Don’t",
        "he",
        "said",
        "twice",
        "Kings",
    ]
    for group in ("washed washing wash", "sought seek seeks", "honour honor", "city cities"):
        assert len({word_links.stem(word) for word in group.split()}) == 1, group
    assert word_links.small("The") and not word_links.small("sow")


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


def test_every_match_points_at_a_real_verse(site: dict[str, Any], word_links: ModuleType) -> None:
    places = {
        f"{code}.{number}.{verse}"
        for code, _, counts in site["books"]
        for number, count in enumerate(counts, 1)
        for verse in range(1, count + 1)
    }
    old = {code for code, *_ in site["books"][:OLD_BOOKS]}
    pairs: dict[tuple[str, str], tuple[Any, ...]] = {}

    def fits(spots: list[int], text: str) -> bool:
        """Whether these are words to underline: in order, and none of them small."""
        words = word_links.words(text)
        return spots == sorted(set(spots)) and all(not word_links.small(words[i]) for i in spots)

    def verse_at(place: str) -> dict[str, Any]:
        code, number, verse = place.split(".")
        found: dict[str, Any] = site["chapters"][code, int(number)]["v"][int(verse) - 1]
        return found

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
                assert 1 <= strength <= 99 and status in "qlnhxp-" and alone >= 1
                assert {wording, meaning} <= set(range(1, 6))
                assert (status != "-") or not works, "a cited match can't be called not found"
                assert all(work < len(site["works"]) for work in works)
                tokens = verse["g"].split(" ")
                assert all(word in chapter["w"] for word, *_ in words)
                assert all(spots and spots[-1] < len(tokens) for _, spots, *_ in words)
                old_verse = verse_at(to)
                greek = old_verse["g"].split(" ")
                assert all(spots and spots[-1] < len(greek) for _, _, spots, *_ in words)
                marks = [sorted({i for word in words for i in word[side]}) for side in (3, 4, 5)]
                assert chapter["t"][to] == old_verse["s"]
                for spots, text in zip(
                    marks, (verse["e"], old_verse["s"], old_verse["e"]), strict=True
                ):
                    assert fits(spots, text), (here, to)
                pairs[here, to] = (strength, status, *marks)
    assert len(pairs) == 79_420
    # The Old Testament files repeat the same matches from the other side.
    for (code, number), chapter in site["chapters"].items():
        for at, verse in enumerate(chapter["v"], 1) if code in old else ():
            for new, strength, status, _votes, _works, _place, *marks in verse.get("m", []):
                assert pairs[new, f"{code}.{number}.{at}"] == (strength, status, *marks)


def test_a_lead_s_label_agrees_with_its_note(site: dict[str, Any]) -> None:
    fits = {"Yes": "nh", "Nearly": "xp", "Partly": "p", "Loosely": "p", "Not": "-"}
    seen = 0
    for chapter in site["chapters"].values():
        for pair, note in chapter.get("d", {}).items():
            new, old = pair.split()
            rows = chapter["v"][int(new.split(".")[2]) - 1]["m"]
            status = next(row[2] for row in rows if row[0] == old)
            assert status in fits[note["noticed"].split()[0].strip(".,")], pair
            seen += 1
    assert seen == 40


def test_underlines_agree_with_the_words_marked_by_hand(
    site: dict[str, Any], word_links: ModuleType
) -> None:
    right = wrong = missed = 0
    for lead in load(EXPERIMENT / "leads.json")["leads"]:
        (book, chapter, verse), old = lead["new"], ".".join(map(str, lead["old"]))
        here = site["chapters"][book, chapter]["v"][verse - 1]
        there = site["chapters"][lead["old"][0], lead["old"][1]]["v"][lead["old"][2] - 1]
        words = next(match[8] for match in here["m"] if match[0] == old)
        second = ("s", 4) if lead.get("translated_from_greek") else ("e", 5)
        for text, side, marked in (
            (here["e"], 3, lead["english_new"]),
            (there[second[0]], second[1], lead["english_old"]),
        ):
            shown = {spot for word in words for spot in word[side]}
            line = word_links.words(text)
            for part in marked.split("…"):
                pieces = [
                    (word, piece.startswith("*"))
                    for piece in re.split(r"(\*[^*]+\*)", part)
                    for word in word_links.words(piece)
                ]
                if not pieces:
                    continue
                size, said = len(pieces), [word for word, _ in pieces]
                at = next(i for i in range(len(line)) if line[i : i + size] == said)
                for i, (word, starred) in enumerate(pieces, at):
                    right += starred and i in shown
                    wrong += not starred and i in shown
                    missed += starred and i not in shown and not word_links.small(word)
    assert (right, wrong, missed) == (204, 9, 14)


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
    for new, old, kind, _strength, status, works, one, other, _, ours, theirs, *_ in finds:
        assert ((new, old) in leads) == (kind == "lead")
        assert ours[-1:] <= [len(one.split())] and theirs[-1:] <= [len(other.split())]
        assert status in "nhxp-" and (status == "n") == bool(works)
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
