"""Learn which English word stands for which Greek word, so a page can underline a shared Greek
word in two English verses: the sow in 2 Peter and the swine in 1 Kings are one word in Greek.

Nothing marks this in the texts. It is worked out from them, by the method behind the program
fast_align (Dyer, Chahuneau and Smith, 2013): a word pair that turns up together in many verses, at
about the same place in each, is probably a translation. The Greek dictionary's own definitions
count as short extra verses, which helps with rare words. The learning runs twice, from Greek to
English and from English to Greek, and a link is kept only if both agree.
"""

# ruff: noqa: RUF001, SIM905
from __future__ import annotations

import re
from collections.abc import Iterable

import numpy as np
from scipy.special import digamma

# The page counts words by the same rule, in site/verse/words.js.
WORD = re.compile(r"(?:[^\W\d_]|[’'])+")
SMALL = set(
    """a about after again all also am an and any are as at away be because been before behold being
    but by can could did do does down each even every for from had has hast hath have having he her
    here herself him himself his how i if in into is it its itself let may me might mine more must
    my myself no nor not now o of off oh on one or other our ourselves out over shall shalt should
    so some such than that the thee their them themselves then there therefore these they thine this
    those thou through thus thy to too unto up upon us very was we were what when where which who
    whom whose why will wilt with would ye yes yet you your yours yourself yourselves art""".split()
)
IRREGULAR = {
    form: word
    for line in """arise arose risen rose rise; ate eaten eat; bore born borne bear; bought buy;
    bound bind; brake broke broken break; bent bend; became become; began begun begin; brethren
    brother; brought bring; built build; came come; children child; chose chosen choose; died die;
    done doth do; drank drunk drink; drawn drew draw; driven drove drive; dwelt dwell; feet foot;
    fallen fell fall; fled flee; forgot forgotten forget; found find; gave given give; gone went go;
    grew grown grow; heard hear; held hold; kept keep; knew known know; laid lay; lay lie; led lead;
    left leave; lives life; loaves loaf; lost lose; made make; men man; oxen ox; ran run; rode ride;
    said saith says say; sang sung sing; sat sit; saw seen see; sent send; sheaves sheaf; shone
    shine; slain slew slay; slept sleep; smitten smote smite; sold sell; sought seek; spake spoke
    spoken speak; stood stand; struck strike; sware swore sworn swear; taken took take; taught
    teach; teeth tooth; thought think; threw thrown throw; wept weep; wives wife; women woman;
    written wrote write""".split(";")
    for *forms, word in [line.split()]
    for form in forms
}
CLOSENESS, NOTHING, ROUNDS = 4.0, 0.08, 6  # fast_align's usual settings.
SURE = 0.15


def words(text: str) -> list[str]:
    return WORD.findall(text)


def small(word: str) -> bool:
    return word.lower().strip("’'") in SMALL or not any(map(str.isalpha, word))


def stem(word: str) -> str:
    """Near enough to a dictionary form for "washed" and "washing" to count as one word."""
    word = re.sub(r"[’']s?$", "", word.lower()).strip("’'")
    if word in IRREGULAR:
        return IRREGULAR[word]
    word = re.sub(r"(hon|fav|lab|neighb|savi|sav|vap|col|arm)our", r"\1or", word)
    word = re.sub(r"(ies|ied)$", "y", word)
    ending = re.search(r"(ings?|eth|est|ed|es|s)$", word)
    if ending and ending.start() >= 3:
        word = word[: ending.start()]
    return re.sub(r"e$", "", re.sub(r"([^aeiouls])\1$", r"\1", word))


class WordLinks:
    """`verses` are a name, the Greek headwords in order, and the English."""

    def __init__(
        self,
        verses: Iterable[tuple[object, list[str], str]],
        dictionary: Iterable[tuple[str, str]] = (),
    ) -> None:
        self.start: dict[object, int] = {}
        self.shape: dict[object, tuple[int, list[str]]] = {}
        greek: dict[str, int] = {}
        english: dict[str, int] = {}
        pairs, columns, rows, near = [], [], [], []
        cell = column = row = 0
        entries = [(None, [head], meaning) for head, meaning in dictionary]
        for name, heads, text in [*verses, *entries, *entries]:
            line = words(text)
            n, m = len(heads), len(line)
            if name is not None:
                self.start[name], self.shape[name] = cell, (n, line)
            if not n or not m:
                continue
            g = np.array([greek.setdefault(head, len(greek)) for head in heads], np.int64)
            e = np.array([english.setdefault(stem(word), len(english)) for word in line], np.int64)
            pairs.append((g[:, None] << 32 | e).ravel())
            rows.append(np.repeat(np.arange(row, row + n, dtype=np.int32), m))
            columns.append(np.tile(np.arange(column, column + m, dtype=np.int32), n))
            place = (np.arange(m) + 0.5) / m if name is not None else np.full(m, 0.5)
            apart = np.abs((np.arange(n)[:, None] + 0.5) / n - place)
            near.append(np.exp(-CLOSENESS * apart).ravel().astype(np.float32))
            cell, row, column = cell + n * m, row + n, column + m
        kinds, kind = np.unique(np.concatenate(pairs), return_inverse=True)
        both = kinds >> 32, kinds & 0xFFFFFFFF
        beside, across, down = map(np.concatenate, (near, columns, rows))
        to_english = learn(kind, both[0], beside, across, len(english))
        to_greek = learn(kind, both[1], beside, down, len(greek))
        self.score = np.sqrt(to_english * to_greek)

    def english(self, name: object, places: Iterable[int]) -> list[int]:
        """The English words, by number, that stand for these Greek ones: at most one for each,
        and none where it is a word like "the" or isn't clear."""
        if name not in self.start:
            return []
        (n, line), start = self.shape[name], self.start[name]
        if not line:
            return []
        score = self.score[start : start + n * len(line)].reshape(n, len(line))
        best = {(i, int(score[i].argmax())) for i in places}
        return sorted({j for i, j in best if score[i, j] >= SURE and not small(line[j])})


def learn(
    kind: np.ndarray, given: np.ndarray, near: np.ndarray, target: np.ndarray, size: int
) -> np.ndarray:
    """How likely each cell is to be the one that explains its target word."""
    count = int(target.max()) + 1
    prior = near / np.bincount(target, near, count)[target] * (1 - NOTHING)
    chance = np.full(len(given), 1 / size)
    for turn in range(ROUNDS + 1):
        weight = chance[kind] * prior
        share = weight / (np.bincount(target, weight, count) + NOTHING / size)[target]
        if turn < ROUNDS:
            seen = np.bincount(kind, share, len(given))
            total = np.bincount(given, seen)[given]
            # Pulls unproven pairs toward zero, so one chance meeting isn't taken for a translation.
            chance = np.exp(digamma(seen + 0.01) - digamma(total + 0.01 * size))
    return share.astype(np.float32)
