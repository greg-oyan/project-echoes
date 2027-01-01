"""The between-Testaments experiment: small checks that need no downloaded text."""

# ruff: noqa: RUF001

from __future__ import annotations

import importlib.util
import json
from pathlib import Path
from types import ModuleType, SimpleNamespace
from typing import Any

import numpy as np
import pytest

ROOT = Path(__file__).resolve().parents[2]
EXPERIMENT = ROOT / "experiments" / "between_testaments"


@pytest.fixture(scope="module")
def bridge() -> ModuleType:
    spec = importlib.util.spec_from_file_location("bridge", EXPERIMENT / "bridge.py")
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def load(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def test_compares_words_without_accents_or_final_sigma(bridge: ModuleType) -> None:
    assert bridge.bare("Κύνες·") == "κυνεσ"
    assert bridge.headword("ειπον") == "λεγω"


def test_the_two_testaments_file_a_word_under_one_headword(bridge: ModuleType) -> None:
    """Each row has a word and its list's headword, first in the New Testament, then in the Old."""
    for printed, lemma, old, listed in (
        ("Μωϋσῆς", "Μωϋσῆς", "Μωυσῆς", "Μωσεύς"),
        ("Δαυεὶδ", "Δαυίδ", "Δαυὶδ", "Δαβίδ"),
        ("Σολομῶνος", "Σολομών", "Σαλωμὼν", "Σαλωμών"),
        ("χρυσοῦν", "χρυσοῦς", "χρυσοῦν", "χρύσεος"),
        ("εἶδον", "ὁράω", "εἶδον", "εἴδω"),
        ("Βόες", "Βόες", "Βοὸζ", "Βοόζ"),
    ):
        same = bridge.headword(bridge.bare(listed), bridge.bare(old))
        assert bridge.new_headword(printed, lemma) == same, printed
    tables = load(EXPERIMENT / "headwords.json")
    same = tables["same_word"]
    assert not set(same) & set(same.values()), "no word is sent on twice"
    for name in ("same_word", "by_spelling", "new_testament"):
        assert all(bridge.bare(word) == word for pair in tables[name].items() for word in pair)


def test_a_verse_lines_up_with_a_list_from_another_edition(bridge: ModuleType) -> None:
    spellings = bridge.Spellings()
    for word, head in (("κυων", "κυων"), ("επελθη", "επερχομαι"), ("επι", "επι"), ("τον", "ο")):
        spellings.old[word][head] += 5
    spellings.old["εμετον"]["εμετοσ"] += 1
    printed = ["ωσπερ", "κυων", "οταν", "επελθη", "επι", "τον", "εαυτου", "εμετον"]
    # The list has no "whenever", and a word of its own before the last.
    listed = ["ωσπερ", "κυων", "επερχομαι", "επι", "ο", "εαυτου", "ιδιοσ", "εμετοσ"]
    found = spellings.headwords(printed, listed)
    assert found == ["ωσπερ", "κυων", "οταν", "επερχομαι", "επι", "ο", "εαυτου", "εμετοσ"]


def test_a_split_verse_keeps_both_halves_of_its_list(bridge: ModuleType, tmp_path: Path) -> None:
    words = [{"lemma": "κύων"}, {"lemma": "ἔμετος"}]
    more = [{"lemma": "ἄφρων"}]
    (tmp_path / "Prov.js").write_text(
        json.dumps({"Prov.26.11": words, "Prov.26.11a": more}), "utf-8"
    )
    texts = bridge.Texts.__new__(bridge.Texts)
    texts.old, texts.new, texts.new_words = {("PRO", 26, 11): "κύων ἔμετον ἄφρων"}, {}, []
    assert texts._old_headwords(tmp_path) == [["κυων", "εμετοσ", "αφρων"]]


def test_reads_verse_ranges(bridge: ModuleType) -> None:
    key = bridge.AnswerKey.__new__(bridge.AnswerKey)
    key.texts = SimpleNamespace(numbering=bridge.Numbering())
    assert key._range("EZK 1:5,13-14") == [("EZK", 1, 5), ("EZK", 1, 13), ("EZK", 1, 14)]
    assert key._span("Luke.1.79-Luke.2.3", 40) == [("LUK", 1, 79)]
    assert key._span("Rom.14.24-Rom.14.26", 40)[0] == ("ROM", 16, 25), "numbered as in the Greek"


def test_rare_shared_words_count_more_and_short_verses_less(bridge: ModuleType) -> None:
    scorer = bridge.Scorer
    old = scorer._counts(
        [["pig", "and"], ["and", "and"], ["and", "dog"]], {"pig": 0, "and": 1, "dog": 2}
    )
    rarity = np.array([1.4, 0.1, 1.4])
    plain, floored = (scorer._weigh(old, rarity, 1.0, floor).toarray() for floor in (0.0, 0.5))
    assert plain[0, 0] > plain[0, 1]
    assert np.linalg.norm(floored, axis=1).max() < np.linalg.norm(plain, axis=1).min()
    assert bridge.rank(np.array([0.2, 0.9, 0.5]), [0, 2]) == 2


def test_published_leads_match_the_saved_results() -> None:
    leads = load(EXPERIMENT / "leads.json")["leads"]
    results = load(EXPERIMENT / "results.json")
    site = load(ROOT / "site" / "data" / "between.json")
    assert len(leads) == len(results["leads"]) == len(site["leads"]) == 40
    for lead, shown, result in zip(leads, site["leads"], results["leads"], strict=True):
        assert (lead["new"], lead["old"]) == (result["new"], result["old"])
        assert shown["place"] == [result["all"], result["no English"]]
        assert (shown["kind"], shown["title"]) == (lead["verdict"], lead["title"])
        assert shown["ga"].count("*") % 2 == shown["gb"].count("*") % 2 == 0
    assert sum(result["all"] <= 3 for result in results["leads"]) == 39
    assert sum(result["no English"] <= 3 for result in results["leads"]) == 35


def test_the_site_quotes_the_saved_test() -> None:
    test = load(EXPERIMENT / "results.json")["test"]
    page = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    known = "unseen, allusion, "
    for name, shown in (("words alone", "18%"), ("all", "26%")):
        share = test[known + name]["right passage in the top 10"]
        assert f"{share:.0%}" == shown
        assert f'style="--w: {share * 100:.1f}">{shown}' in page
    least, most = (
        f"{test[known + name]['right passage in the top 10']:.1%}" for name in ("no English", "all")
    )
    assert f"the same settings scored {most}." in page
    assert f"in the first ten guesses {least} of the time instead of {most}, and 35 of" in page
    assert test["best 100 matches already listed, all"] == 84
    assert "Of its 100 best matches, 84 were" in page
    assert sum(match[-1] for match in test["best 100 matches"]) == 84
    assert f"all {load(ROOT / 'site' / 'data' / 'between.json')['searched']:,} verses" in page
