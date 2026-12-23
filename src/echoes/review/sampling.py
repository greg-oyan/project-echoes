"""Build local, seed-reproducible review batches without altering frozen inputs."""

from __future__ import annotations

import argparse
import csv
import gzip
import hashlib
import json
import math
import random
from collections.abc import Iterator
from itertools import combinations
from pathlib import Path
from typing import Final

DEFAULT_SEED: Final = 20260923
SAMPLE_SIZE: Final = 100
POPULATION_SIZE: Final = 1960
SCHEMA_VERSION: Final = "echoes-review-batch-v1"
CONTROLS: Final = Path("data/benchmarks/positive_controls.csv")
NOTICE: Final = (
    "UBS Parallel Passage Database, copyright 2023 United Bible Societies "
    "(ubsicap/ubs-open-license commit 3a6edd8212df2e1189037ad39687726990c80d56). "
    "Adapted by Project Echoes: bounded reference-only subset; text and word matches omitted, "
    "reference pairs remapped to review items and shuffled. The UBS reference adaptation "
    "is licensed under CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/)."
)
SAMPLE_BANNER: Final = (
    "SAMPLE DATA — real UBS reference controls mixed with generated reference pairs and "
    "Tier A placeholders. No production candidates, production scores, or scripture text."
)


def _row(value: object) -> dict[str, object]:
    if not isinstance(value, dict) or not all(isinstance(key, str) for key in value):
        raise ValueError("Each ledger row must be an object with named fields.")
    return dict(value)


def _read_rows(path: Path) -> Iterator[dict[str, object]]:
    compressed = path.suffix.lower() == ".gz"
    suffix = (path.with_suffix("") if compressed else path).suffix.lower()
    opener = gzip.open if compressed else open
    with opener(path, "rt", encoding="utf-8-sig", newline="") as stream:
        if suffix == ".csv":
            yield from (_row(value) for value in csv.DictReader(stream))
        elif suffix == ".jsonl":
            yield from (_row(json.loads(line)) for line in stream if line.strip())
        elif suffix == ".json":
            values = json.load(stream)
            if not isinstance(values, list):
                raise ValueError("A JSON ledger must be an array of rows.")
            yield from (_row(value) for value in values)
        else:
            raise ValueError("Expected a CSV, JSONL, or JSON ledger (optionally gzip-compressed).")


def _required(row: dict[str, object], key: str) -> str:
    value = row.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Missing or invalid ledger field: {key}.")
    return value.strip()


def _optional(row: dict[str, object], key: str) -> str:
    value = row.get(key)
    return value if isinstance(value, str) else ""


def _strings(value: object) -> list[str]:
    if isinstance(value, str) and value.strip():
        text = value.strip()
        if text.startswith("[") and text.endswith("]"):
            try:
                decoded = json.loads(text)
            except json.JSONDecodeError:
                return [value]
            value = decoded
        else:
            return [value]
    if isinstance(value, list):
        return [item for item in value if isinstance(item, str) and item.strip()]
    return []


def _pair(a: str, b: str) -> tuple[str, str]:
    return (a, b) if a < b else (b, a)


def _item(
    a: str,
    b: str,
    kind: str,
    *,
    row: dict[str, object] | None = None,
    rank: int | None = None,
    score: float | None = None,
) -> dict[str, object]:
    fields = row if row is not None else {}
    detector_families = _strings(fields.get("families"))
    return {
        "source": {"reference": a, "text": _optional(fields, "passage_a_original_text")},
        "target": {"reference": b, "text": _optional(fields, "passage_b_original_text")},
        "evidence": {
            "shared_lemmas": _strings(fields.get("shared_lemmas")),
            "features": _strings(fields.get("shared_features")),
            "notes": _optional(fields, "evidence_notes"),
        },
        "reveal": {
            "type": kind,
            "rank": rank,
            "score": score,
            "record_id": _optional(fields, "candidate_pair_id") or _optional(fields, "control_id"),
            **({"detector_families": detector_families} if detector_families else {}),
        },
    }


def _control_items(path: Path) -> dict[tuple[str, str], dict[str, object]]:
    controls: dict[tuple[str, str], dict[str, object]] = {}
    for row in _read_rows(path):
        a, b = _required(row, "reference_a"), _required(row, "reference_b")
        if a == b or _pair(a, b) in controls:
            raise ValueError("Control pairs must be distinct and non-reflexive.")
        controls[_pair(a, b)] = _item(a, b, "known_control", row=row)
    if len(controls) != 24:
        raise ValueError("Expected all 24 pinned UBS controls.")
    return controls


def _score(row: dict[str, object]) -> float:
    value = row.get("ensemble_score")
    if not isinstance(value, (int, float, str)) or isinstance(value, bool):
        raise ValueError("Tier A rows require an ensemble_score.")
    score = float(value)
    if not math.isfinite(score) or not 0 <= score <= 1:
        raise ValueError("Tier A ensemble_score must be finite and between 0 and 1.")
    return score


def _batch(
    items: list[dict[str, object]], rng: random.Random, *, seed: int, is_sample: bool
) -> dict[str, object]:
    rng.shuffle(items)
    batch: dict[str, object] = {
        "schema_version": SCHEMA_VERSION,
        "is_sample": is_sample,
        "banner": SAMPLE_BANNER if is_sample else "",
        "seed": seed,
        "tier_a_population_size": None if is_sample else POPULATION_SIZE,
        "attribution": NOTICE,
        "items": [{"id": f"item-{i:03}", **item} for i, item in enumerate(items, 1)],
    }
    # This digest namespaces local review state; it is not a scientific receipt.
    batch["batch_id"] = hashlib.sha256(
        json.dumps(batch, sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()
    return batch


def _random_pairs(
    rng: random.Random, excluded: set[tuple[str, str]], count: int
) -> list[tuple[str, str]]:
    pool = sorted({ref for pair in excluded for ref in pair})
    pairs: set[tuple[str, str]] = set()
    if len(pool) * (len(pool) - 1) // 2 - len(excluded) < count:
        raise ValueError("Not enough distinct reference pairs for random controls.")
    if len(pool) <= 100:
        return rng.sample([pair for pair in combinations(pool, 2) if pair not in excluded], count)
    result: list[tuple[str, str]] = []
    while len(result) < count:
        a, b = rng.sample(pool, 2)
        pair = _pair(a, b)
        if pair not in excluded and pair not in pairs:
            pairs.add(pair)
            result.append(pair)
    return result


def sample_review_batch(
    ledger: Path, *, seed: int = DEFAULT_SEED, controls_path: Path = CONTROLS
) -> dict[str, object]:
    """Draw 100 Tier A rows and mix them with 24 known and 24 random controls."""
    controls = _control_items(controls_path)
    candidates: dict[str, tuple[str, str, float, dict[str, object]]] = {}
    pairs: set[tuple[str, str]] = set()
    for row in _read_rows(ledger):
        if ("output_label" in row and row["output_label"] != "statistically_eligible") or (
            "tier_a_eligible" in row and row["tier_a_eligible"] not in (True, "true", "True")
        ):
            raise ValueError("Use the Tier A-only ledger, not the retained-candidate ledger.")
        identity = _required(row, "candidate_pair_id")
        a = _required(row, "passage_a_reference")
        b = _required(row, "passage_b_reference")
        pair = _pair(a, b)
        if a == b or identity in candidates or pair in pairs or pair in controls:
            raise ValueError(
                "Tier A IDs and pairs must be unique and distinct from known controls."
            )
        candidates[identity] = (a, b, _score(row), row)
        pairs.add(pair)
    if len(candidates) != POPULATION_SIZE:
        raise ValueError(f"Expected {POPULATION_SIZE:,} Tier A rows; got {len(candidates):,}.")

    rng = random.Random(seed)
    ids = sorted(candidates)
    ranks = {
        identity: rank
        for rank, identity in enumerate(
            sorted(ids, key=lambda identity: (-candidates[identity][2], identity)), 1
        )
    }
    items = [
        _item(a, b, "tier_a_candidate", row=row, rank=ranks[identity], score=score)
        for identity in rng.sample(ids, SAMPLE_SIZE)
        for a, b, score, row in (candidates[identity],)
    ]
    items.extend(controls[pair] for pair in sorted(controls))
    items.extend(
        _item(a, b, "random_pair")
        for a, b in _random_pairs(rng, pairs | controls.keys(), len(controls))
    )
    return _batch(items, rng, seed=seed, is_sample=False)


def demo_batch(controls_path: Path = CONTROLS) -> dict[str, object]:
    """Make a reference-only demo with true controls and explicitly fake Tier A ranks."""
    rng = random.Random(DEFAULT_SEED)
    controls = _control_items(controls_path)
    pairs = _random_pairs(rng, set(controls), 8)
    items = [controls[pair] for pair in sorted(controls)]
    items.extend(_item(a, b, "tier_a_candidate", rank=i) for i, (a, b) in enumerate(pairs[:4], 1))
    items.extend(_item(a, b, "random_pair") for a, b in pairs[4:])
    return _batch(items, rng, seed=DEFAULT_SEED, is_sample=True)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group(required=True)
    source.add_argument("--ledger", type=Path, help="local Tier A-only CSV, JSONL or JSON file")
    source.add_argument("--demo", action="store_true", help="generate labeled reference-only demo")
    parser.add_argument("--output", type=Path, required=True, help="path to a new batch JSON file")
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    args = parser.parse_args()
    try:
        batch = (
            demo_batch()
            if args.ledger is None
            else sample_review_batch(args.ledger, seed=args.seed)
        )
        with args.output.open("x", encoding="utf-8") as stream:
            json.dump(batch, stream, ensure_ascii=False, indent=2)
            stream.write("\n")
    except (ValueError, OSError) as exc:
        parser.exit(1, f"Unable to prepare review batch: {exc}\n")


if __name__ == "__main__":
    main()
