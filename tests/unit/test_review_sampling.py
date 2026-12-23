import csv
import json
from collections import Counter
from pathlib import Path
from typing import Any

import pytest

from echoes.review.sampling import DEFAULT_SEED, demo_batch, sample_review_batch

Row = dict[str, Any]


@pytest.fixture
def population() -> list[Row]:
    return [
        {
            "candidate_pair_id": f"fixture-{i:04}",
            "passage_a_reference": f"Fixture A {i}",
            "passage_b_reference": f"Fixture B {i}",
            "passage_a_original_text": "Synthetic test text",
            "ensemble_score": (1959 - i) / 1959,
            "output_label": "statistically_eligible",
            "families": ["lexical"],
        }
        for i in range(1960)
    ]


def _write(path: Path, rows: list[Row]) -> Path:
    if path.suffix == ".csv":
        with path.open("w", newline="", encoding="utf-8") as stream:
            writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
            writer.writeheader()
            writer.writerows(
                {
                    key: json.dumps(value) if isinstance(value, list) else value
                    for key, value in row.items()
                }
                for row in rows
            )
    else:
        content = "\n".join(map(json.dumps, rows)) if path.suffix == ".jsonl" else json.dumps(rows)
        path.write_text(content, encoding="utf-8")
    return path


def test_review_sample_is_reproducible_and_input_order_independent(
    tmp_path: Path, population: list[Row]
) -> None:
    ledger = _write(tmp_path / "tier-a.jsonl", population)
    original = ledger.read_bytes()
    batch = sample_review_batch(ledger)
    assert ledger.read_bytes() == original
    assert batch == sample_review_batch(ledger, seed=DEFAULT_SEED)
    assert batch == sample_review_batch(_write(tmp_path / "reversed.json", population[::-1]))
    assert batch != sample_review_batch(ledger, seed=DEFAULT_SEED + 1)


@pytest.mark.parametrize("suffix", [".csv", ".jsonl", ".json"])
def test_draws_100_of_1960_and_shuffles_controls(
    tmp_path: Path, suffix: str, population: list[Row]
) -> None:
    batch = sample_review_batch(_write(tmp_path / f"tier-a{suffix}", population))
    assert batch["schema_version"] == "echoes-review-batch-v1"
    assert batch["seed"] == 20260923
    assert batch["tier_a_population_size"] == 1960
    assert batch["is_sample"] is False
    assert isinstance(batch["attribution"], str)
    assert "CC BY-SA 4.0" in batch["attribution"]
    items = batch["items"]
    assert isinstance(items, list)
    types = [row["reveal"]["type"] for row in items]
    assert Counter(types) == {"tier_a_candidate": 100, "known_control": 24, "random_pair": 24}
    assert types != sorted(types)
    assert "known_control" in types[10:100] and "random_pair" in types[10:100]
    assert len({row["id"] for row in items}) == 148
    assert (
        len({frozenset((row["source"]["reference"], row["target"]["reference"])) for row in items})
        == 148
    )
    assert {row["id"] for row in items} == {f"item-{i:03}" for i in range(1, 149)}
    excluded = {
        frozenset((row["passage_a_reference"], row["passage_b_reference"])) for row in population
    }
    for item in items:
        assert set(item) == {"id", "source", "target", "evidence", "reveal"}
        assert set(item["source"]) == set(item["target"]) == {"reference", "text"}
        assert set(item["evidence"]) == {"shared_lemmas", "features", "notes"}
        reveal = item["reveal"]
        if reveal["type"] == "tier_a_candidate":
            i = int(reveal["record_id"].split("-")[1])
            assert reveal["score"] == population[i]["ensemble_score"]
            assert reveal["rank"] == i + 1
            assert item["source"]["text"] == "Synthetic test text"
            assert item["evidence"]["features"] == []
            assert reveal["detector_families"] == ["lexical"]
        else:
            assert reveal["score"] is reveal["rank"] is None
            assert not item["source"]["text"]
            assert frozenset((item["source"]["reference"], item["target"]["reference"])) not in (
                excluded
            )


@pytest.mark.parametrize(("lemmas", "expected"), [("[]", []), ("[invalid]", ["[invalid]"])])
def test_sample_parses_json_array_cells_in_csv(
    tmp_path: Path, population: list[Row], lemmas: str, expected: list[str]
) -> None:
    for row in population:
        row.update(
            shared_lemmas=lemmas,
            shared_features='  ["a", "b"]  ',
            families='["lexical", "syntactic"]',
            evidence_notes="Local evidence note",
        )
    batch = sample_review_batch(_write(tmp_path / "tier-a.csv", population))
    items = batch["items"]
    assert isinstance(items, list)
    for item in items:
        if item["reveal"]["type"] == "tier_a_candidate":
            assert item["evidence"] == {
                "shared_lemmas": expected,
                "features": ["a", "b"],
                "notes": "Local evidence note",
            }
            assert item["reveal"]["detector_families"] == ["lexical", "syntactic"]


def test_empty_and_invalid_ledgers_fail_closed(tmp_path: Path, population: list[Row]) -> None:
    with pytest.raises(ValueError, match="Expected 1,960 Tier A rows; got 0"):
        sample_review_batch(_write(tmp_path / "empty.json", []))
    population[0]["output_label"] = "exploratory_not_statistically_accepted"
    with pytest.raises(ValueError, match="Tier A-only ledger"):
        sample_review_batch(_write(tmp_path / "invalid.json", population))
    population[0] = population[1]
    with pytest.raises(ValueError, match="IDs and pairs must be unique"):
        sample_review_batch(_write(tmp_path / "duplicate.json", population))


def test_tracked_demo_matches_generator_and_ubs_controls() -> None:
    path = Path("app/review_console/data/sample_review_batch.json")
    batch = demo_batch()
    assert json.loads(path.read_text(encoding="utf-8")) == batch
    assert batch["is_sample"] is True
    assert "SAMPLE DATA" in str(batch["banner"])
    with Path("data/benchmarks/positive_controls.csv").open(encoding="utf-8") as stream:
        controls = {(row["reference_a"], row["reference_b"]) for row in csv.DictReader(stream)}
    items = batch["items"]
    assert isinstance(items, list)
    assert {
        (item["source"]["reference"], item["target"]["reference"])
        for item in items
        if item["reveal"]["type"] == "known_control"
    } == controls
    assert {item["reveal"]["type"] for item in items} == {
        "tier_a_candidate",
        "known_control",
        "random_pair",
    }
    assert all(
        not item["source"]["text"]
        and not item["target"]["text"]
        and item["reveal"]["score"] is None
        for item in items
    )
