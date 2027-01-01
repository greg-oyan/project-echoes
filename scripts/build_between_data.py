"""Build ``site/data/between.json``, the second search shown on the public site.

Reads the hand-written ``leads.json`` and the saved ``results.json`` of the experiment in
``experiments/between_testaments``, and checks every displayed line against its source.

  --sources    the experiment's inputs, as listed in ``bridge.py``, and beside them
                 brenton-english/   ebible.org's eng-Brenton_usfm.zip
  --hebrew     the ``wlc`` directory of openscriptures/morphhb, for its verse map
"""

from __future__ import annotations

import argparse
import collections
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXPERIMENT = ROOT / "experiments" / "between_testaments"
sys.path.insert(0, str(EXPERIMENT))

import bridge  # noqa: E402

COMMON = 2200  # Words in more Greek Old Testament verses than this are not worth marking.


def squash(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("*", "")).replace(" ;", ";").strip()


def check(shown: str, source: str, where: str) -> None:
    for part in shown.split("…"):
        if squash(part) not in squash(source):
            raise SystemExit(f"{where}: not in the source: {squash(part)!r}")


def main() -> None:
    parser = argparse.ArgumentParser(description=(__doc__ or "").split("\n")[0])
    parser.add_argument("--sources", type=Path, default=EXPERIMENT / "sources")
    parser.add_argument("--hebrew", type=Path, required=True)
    options = parser.parse_args()
    texts = bridge.Texts(options.sources)
    results = json.loads((EXPERIMENT / "results.json").read_text("utf-8"))
    written = json.loads((EXPERIMENT / "leads.json").read_text("utf-8"))
    brenton = texts.brenton(options.sources / "brenton-english")

    # The site counts Old Testament verses as the Hebrew edition does.
    to_hebrew: dict[bridge.Verse, bridge.Verse] = {}
    for node in ET.parse(options.hebrew / "VerseMap.xml").getroot().iter():
        wlc, kjv = node.get("wlc"), node.get("kjv")
        if wlc and kjv:
            clean = [bridge.verse_of(ref.split("!")[0]) for ref in (kjv, wlc)]
            to_hebrew.setdefault(clean[0], clean[1])

    def name(verse: bridge.Verse) -> str:
        return f"{verse[0]} {verse[1]}:{verse[2]}"

    frequency = collections.Counter(word for verse in texts.old_words for word in set(verse))
    lemmas = dict(zip(texts.new_keys, texts.new_words, strict=True))
    standing = {(tuple(r["new"]), tuple(r["old"])): r for r in results["leads"]}
    leads = []
    for lead in written["leads"]:
        new, old = tuple(lead["new"]), tuple(lead["old"])
        greek = texts.from_english(old)
        assert greek is not None
        source = texts.old[greek]
        for book, chapter, verse, wrong, right in written["corrections"]:
            if (book, chapter, verse) == old:
                source = source.replace(wrong, right)
        check(lead["greek_old"], source, name(old))
        check(lead["english_new"], texts.english[new], name(new))
        wording = brenton[greek] if lead.get("translated_from_greek") else texts.english[old]
        check(lead["english_old"], wording, name(old))
        shared = set(lemmas[new]) & set(texts.old_words[texts.old_at[greek]])
        shared -= set(lead.get("not_marked", []))
        shared = {word for word in shared if frequency[word] <= COMMON}
        greek_new = " ".join(
            f"*{word}*" if lemma in shared else word
            for word, lemma in zip(texts.new[new], lemmas[new], strict=True)
        )
        if "*" not in greek_new:
            raise SystemExit(f"{name(new)}: no shared word to mark")
        place = standing[new, old]
        hebrew = to_hebrew.get(old, old)
        entry = {
            "a": name(new),
            "b": name(hebrew),
            "kind": lead["verdict"],
            "title": lead["title"],
            "note": lead["note"],
            "noticed": lead["noticed"],
            "ga": greek_new,
            "ea": lead["english_new"],
            "gb": lead["greek_old"],
            "eb": lead["english_old"],
            "place": [place["all"], place["no English"]],
        }
        if hebrew != old:
            entry["english"] = f"{old[1]}:{old[2]}"
        if greek[1:] != old[1:]:
            entry["greek"] = f"{greek[1]}:{greek[2]}"
        if lead.get("translated_from_greek"):
            entry["translated"] = 1
        if "links" in lead:
            entry["links"] = lead["links"]
        leads.append(entry)

    best = []
    for *new, book, chapter, verse, listed in results["test"]["best 100 matches"]:
        old = (book, chapter, verse)
        best.append([name(tuple(new)), name(to_hebrew.get(old, old)), int(listed)])
    data = {
        "license": "CC BY-SA 4.0. The verses themselves are in the public domain.",
        "searched": len(texts.old_keys),
        "leads": leads,
        "best": best,
    }
    out = ROOT / "site" / "data" / "between.json"
    out.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", "utf-8")
    print(f"{len(leads)} leads, {len(best)} best matches, {out.stat().st_size:,} bytes")


if __name__ == "__main__":
    main()
