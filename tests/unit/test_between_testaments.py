"""The between-Testaments experiment: small checks that need no downloaded text."""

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
    assert sum(result["no English"] <= 3 for result in results["leads"]) == 37


def test_the_site_quotes_the_saved_test() -> None:
    test = load(EXPERIMENT / "results.json")["test"]
    page = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
    known = "unseen, allusion, "
    for name, shown in (("words alone", "17%"), ("all", "26%")):
        share = test[known + name]["right passage in the top 10"]
        assert f"{share:.0%}" == shown
        assert f'style="--w: {share * 100:.1f}">{shown}' in page
    assert test[known + "no English"]["right passage in the top 10"] == 0.2
    assert "in the first ten guesses 20% of the time, and 37 of the 40 leads" in page
    assert test["best 100 matches already listed, all"] == 83
    assert "Of its 100 best matches, 83 were" in page
    assert sum(match[-1] for match in test["best 100 matches"]) == 83
    assert f"all {load(ROOT / 'site' / 'data' / 'between.json')['searched']:,} verses" in page
