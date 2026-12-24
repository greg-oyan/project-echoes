"""Project the approved UBS reference pairs into static explorer datasets."""

import argparse
import csv
import hashlib
import json
from itertools import combinations, islice
from pathlib import Path

HERE = Path(__file__).resolve().parent
CONTROLS = HERE.parents[1] / "data/benchmarks/positive_controls.csv"
EXPECTED_SHA256 = "58cad772a69e496046b45d24925c764d6b04798fb57cb767b6e633e2aa1eff9d"
SOURCE_COMMIT = "3a6edd8212df2e1189037ad39687726990c80d56"


def generate(*, check: bool) -> None:
    if hashlib.sha256(CONTROLS.read_bytes()).hexdigest() != EXPECTED_SHA256:
        raise ValueError("Expected the approved positive_controls.csv snapshot.")
    with CONTROLS.open(encoding="utf-8", newline="") as stream:
        pairs = sorted(
            tuple(sorted((row["reference_a"], row["reference_b"])))
            for row in csv.DictReader(stream)
        )
    if len(pairs) != len(set(pairs)) or len(pairs) != 24:
        raise ValueError("Expected all 24 distinct UBS reference pairs.")

    public = {
        "schema_version": "echoes-public-links-v1",
        "attribution": {
            "credit": "UBS Parallel Passage Database, copyright 2023 United Bible Societies",
            "source_url": "https://github.com/ubsicap/ubs-open-license/tree/" + SOURCE_COMMIT,
            "license": "CC BY-SA 4.0",
            "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
            "modification_notice": (
                "Modified by Project Echoes: selected 24 unordered reference pairs from the "
                "pinned source; omitted biblical text and UBS word-match strings. The explorer "
                "projects only the two passage references from each governed benchmark row. "
                "The reference adaptation is licensed under CC BY-SA 4.0."
            ),
        },
        "known_links": [{"reference_a": a, "reference_b": b} for a, b in pairs],
    }
    known_pairs = set(pairs)
    references = sorted({reference for pair in pairs for reference in pair})
    placeholders = islice(
        (pair for pair in combinations(references, 2) if pair not in known_pairs), 3
    )
    local_preview = {
        **public,
        "proposed_candidates": {
            "status": "proposed / pending Greg's approval",
            "published": False,
            "is_sample": True,
            "items": [{"reference_a": a, "reference_b": b} for a, b in placeholders],
        },
    }

    for filename, data in (
        ("published_links.json", public),
        ("public_links.json", local_preview),
    ):
        path = HERE / "data" / filename
        expected = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
        if check:
            if path.read_text(encoding="utf-8") != expected:
                raise ValueError(f"{filename} does not match the pinned control projection.")
        else:
            path.write_text(expected, encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="check assets without writing them")
    args = parser.parse_args()
    generate(check=args.check)
    if args.check:
        print("Verified both explorer datasets against the 24 pinned UBS references.")
    else:
        print("Wrote 24 known links and a separate local preview.")
