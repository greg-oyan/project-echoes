"""Build ``site/data/review.json``, the pairs a scholar can judge before seeing the results.

It holds the 40 leads of ``experiments/between_testaments`` and six pairs drawn at random, in
Greek and in English translated from the Greek. The first 20 hold every lead that hadn't been
found in print, mixed with others, for a reviewer who can't do them all. The file also opens in
``app/review_console``, for two reviewers at one desk.

  --sources    the experiment's inputs, as listed in ``bridge.py`` and ``build_verse_data.py``
  --cache      the vectors written by ``bridge.py embed``
"""

# ruff: noqa: RUF001
from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT / "experiments" / "between_testaments"), str(ROOT / "scripts")]

import bridge  # noqa: E402
import build_verse_data as verses  # noqa: E402

Verse = bridge.Verse
SEED = 20261231
RANDOM_PAIRS = 6
FIRST = 20  # The opening run, which holds every lead that isn't in print yet.
OPENING_CHECKS = 4  # Random pairs among them.
UNCOMMON = 400  # A random pair shares two words found in no more Old Testament verses than this.


class Batch:
    def __init__(self, options: argparse.Namespace) -> None:
        self.texts = texts = bridge.Texts(options.sources)
        self.scorer = bridge.Scorer(texts, options.cache)
        self.words = verses.Glossary(options.sources)
        self.words.learn(texts)
        self.brenton = texts.brenton(options.sources / "brenton-english")
        texts.numbering.split(self.brenton, 4)
        written = json.loads((verses.EXPERIMENT / "leads.json").read_text("utf-8"))
        self.leads = {(tuple(lead["new"]), tuple(lead["old"])): lead for lead in written["leads"]}
        self.corrections = written["corrections"]
        self.known = bridge.AnswerKey(texts, options.sources)
        self.lemmas = dict(zip(texts.new_keys, texts.new_words, strict=True))

    def shared(self, new: Verse, old: Verse) -> list[str]:
        greek = self.texts.from_english(old)
        words = set(self.lemmas[new]) & set(self.texts.old_words[self.texts.old_at[greek]])
        frequency = self.scorer.frequency
        rare = sorted(word for word in words if frequency[word] <= verses.COMMON)
        return sorted(rare, key=frequency.__getitem__)

    def draw(self, chance: random.Random) -> list[tuple[Verse, Verse]]:
        """Pairs drawn at random from those that share at least two of the less common words."""
        new = [key for key in self.texts.new_keys if len(self.lemmas[key]) >= 8]
        old = [key for key in self.texts.english_of.values() if self.texts.from_english(key)]
        found: list[tuple[Verse, Verse]] = []
        while len(found) < RANDOM_PAIRS:
            pair = chance.choice(new), chance.choice(old)
            uncommon = [w for w in self.shared(*pair) if self.scorer.frequency[w] <= UNCOMMON]
            if len(uncommon) < 2 or not self.texts.english.get(pair[0]):
                continue
            at = self.texts.old_at[self.texts.from_english(pair[1])]
            if at not in self.known.known(pair[0]):
                found.append(pair)
        return found

    def item(self, number: int, new: Verse, old: Verse) -> dict[str, object]:
        texts, lead = self.texts, self.leads.get((new, old))
        greek = texts.from_english(old)
        assert greek is not None
        at, shared = texts.old_at[greek], self.shared(new, old)
        table = self.scorer([new])
        place, alone = (bridge.rank(table[name][0], [at]) for name in ("all", "no English"))
        line = texts.old[greek]
        for *where, wrong, right in self.corrections:
            if tuple(where) == old:
                line = line.replace(wrong, right)
        spots = verses.place_words(line.split(), texts.old_words[at], self.words.form)
        lit = {
            spot for spot, word in zip(spots, texts.old_words[at], strict=True) if word in shared
        }
        tokens = [(token, word in shared) for token, word in self._new(new)]
        # Another edition may have a word that the line shown here lacks.
        words = [
            self.words.entry[word]
            for word in shared
            if any(
                w == word and s is not None for w, s in zip(texts.old_words[at], spots, strict=True)
            )
        ]
        reveal: dict[str, object] = {"type": "random_pair"}
        if lead:
            notes = {name: lead[name] for name in ("title", "note", "noticed")}
            reveal = {"type": "between_testaments_lead", **notes}
        reveal |= {"rank": place, "score": None, "record_id": None}
        reveal |= {"place": place, "place_without_english": alone}
        elsewhere = "" if greek == old else f"{greek[1]}:{greek[2]} in the Greek. "
        return {
            "id": f"pair-{number:02}",
            "source": passage(new, starred(tokens), texts.english[new], "World English Bible"),
            "target": passage(
                old,
                starred([(token, i in lit) for i, token in enumerate(line.split())]),
                self.brenton[greek],
                f"{elsewhere}Brenton’s translation from the Greek, 1851",
            ),
            "words": words,
            "evidence": {
                "shared_lemmas": [lemma for lemma, _ in words],
                "features": [f"{lemma}: {meaning}" for lemma, meaning in words if meaning],
                "notes": "The Greek words both verses use, leaving out the very common ones.",
            },
            "reveal": reveal,
        }

    def _new(self, verse: Verse) -> list[tuple[str, str]]:
        return list(zip(self.texts.new[verse], self.lemmas[verse], strict=True))

    def build(self) -> dict[str, object]:
        chance = random.Random(SEED)
        drawn = self.draw(chance)
        unsettled = [pair for pair, lead in self.leads.items() if lead["verdict"] != "printed"]
        printed = [pair for pair, lead in self.leads.items() if lead["verdict"] == "printed"]
        chance.shuffle(printed)
        fill = FIRST - len(unsettled) - OPENING_CHECKS
        opening = unsettled + drawn[:OPENING_CHECKS] + printed[:fill]
        rest = printed[fill:] + drawn[OPENING_CHECKS:]
        chance.shuffle(opening)
        chance.shuffle(rest)
        items = [self.item(k + 1, *pair) for k, pair in enumerate(opening + rest)]
        return {
            "schema_version": "echoes-review-batch-v1",
            "batch_id": "between-testaments-2026-12",
            "is_sample": False,
            "banner": "Pairs of verses from the Greek Bible. No scholar has judged them yet.",
            "seed": SEED,
            "attribution": (
                "Greek New Testament: Nestle 1904. Greek Old Testament and its translation: "
                "L. C. L. Brenton, 1851. English New Testament: World English Bible. All are in "
                "the public domain. Headwords: Biblical Humanities (CC0) and Open Scriptures "
                "GreekResources (CC BY 4.0). Meanings: Dodson’s lexicon (public domain)."
            ),
            "first": FIRST,
            "controls": RANDOM_PAIRS,
            "verses": len(self.texts.old_keys),
            "items": items,
        }


def starred(tokens: list[tuple[str, bool]]) -> str:
    return " ".join(f"*{token}*" if lit else token for token, lit in tokens)


def passage(verse: Verse, greek: str, english: str, note: str) -> dict[str, object]:
    name = "Psalm" if verse[0] == "PSA" else verses.NAME[verse[0]]
    text = f"{greek.replace('*', '')}\n{english}"
    return {
        "reference": f"{name} {verse[1]}:{verse[2]}",
        "text": text,
        "greek": greek,
        "english": english,
        "note": note,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument("--sources", type=Path, default=verses.EXPERIMENT / "sources")
    parser.add_argument("--cache", type=Path, default=verses.EXPERIMENT / "cache")
    batch = Batch(parser.parse_args()).build()
    out = ROOT / "site" / "data" / "review.json"
    out.write_text(json.dumps(batch, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"{len(batch['items'])} pairs, {out.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
