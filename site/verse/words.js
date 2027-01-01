/* Underlining words in English verses. */


// Too small, or too common in these pages, to be worth pointing at.
const SMALL = new Set(`a about after again all also am an and any are as at away be because been before behold being but by came can come comes
did do does down each even every for from god had has hath have having he her here herself him himself his how i if in into is it its itself let lord
made make many may me mine more my myself no nor not now o of off oh on one or other our out over own said saith same say saying says she should so some
such than that the thee their them themselves then there therefore these they thine this those thou through thus thy to too unto up upon us very was we
went were what when where which who whom whose why will with would yahweh ye yes yet you your yours shall art hast wilt went go goes`.split(/\s+/));
const SAME = { men: 'man', women: 'woman', feet: 'foot', children: 'child', brethren: 'brother', brothers: 'brother', gave: 'give', given: 'give', giveth: 'give',
  spoke: 'speak', spake: 'speak', spoken: 'speak', knew: 'know', known: 'know', saw: 'see', seen: 'see', heard: 'hear', took: 'take', taken: 'take', slew: 'slay',
  slain: 'slay', fell: 'fall', fallen: 'fall', stood: 'stand', ate: 'eat', eaten: 'eat', wrote: 'write', written: 'write', sent: 'send', built: 'build', heavens: 'heaven',
  died: 'die', dead: 'dead', bore: 'bear', born: 'bear', borne: 'bear', kept: 'keep', left: 'leave', brought: 'bring', bought: 'buy', sold: 'sell', sat: 'sit', chose: 'choose',
  chosen: 'choose', threw: 'throw', thrown: 'throw', swore: 'swear', sworn: 'swear', sought: 'seek', taught: 'teach', thought: 'think', rose: 'rise', risen: 'rise', arose: 'rise',
  arise: 'rise', drank: 'drink', drunk: 'drink', gentiles: 'nation', heathen: 'nation', harlot: 'prostitute', harlots: 'prostitute', swine: 'pig', sepulchre: 'tomb', forgot: 'forget', forgotten: 'forget', broke: 'break', broken: 'break', wept: 'weep', slept: 'sleep', wives: 'wife', lives: 'life' };

function root(word) {
  let w = word.toLowerCase().replace(/[’']s?$/, '');
  if (SMALL.has(w) || /[’'](t|ll|re|ve|d|m)$/.test(w)) return null;
  if (SAME[w]) return SAME[w];
  w = w.replace(/^(arm|behavi|clam|col|endeav|fav|hon|lab|neighb|sav|savi|splend|vap)our/, '$1or').replace(/ies$|ied$/, 'y').replace(/(ings?|eth|est|ed|es|s)$/, (end, _, at) => (at >= 3 ? '' : end)).replace(/([^aeiouls])\1$/, '$1').replace(/e$/, '');
  return SMALL.has(w) || w.length < 2 ? null : w;
}
const WORD = /([\p{L}’']+)/u;

/* Splits a text into pieces, with the words that pass a test in <mark>. */
function marking(text, test) {
  let at = -1;
  return text.split(WORD).filter(Boolean).map((piece) => {
    if (!WORD.test(piece)) return piece;
    at += 1;
    if (!test(piece, at)) return piece;
    const mark = document.createElement('mark');
    mark.textContent = piece;
    return mark;
  });
}

/* Marks words by number. scripts/word_links.py counts them the same way, and works out which
   ones stand for a Greek word that two verses share. */
export function lit(text, places) {
  const wanted = new Set(places);
  return marking(text, (_, at) => wanted.has(at));
}

/* Marks the words a text has in common with another. For two verses from one Testament. */
export function sharing(text, other) {
  const theirs = new Set(other.split(WORD).map(root).filter(Boolean));
  return marking(text, (word) => theirs.has(root(word)));
}
