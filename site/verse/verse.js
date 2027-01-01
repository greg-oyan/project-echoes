import { $, copier, el, gloss, json, leading, roomy } from '../shared.js';
import { reader } from './refs.js';
import { Strip } from './strip.js';
import { lit, sharing } from './words.js';

const DATA = '../data/bible/';
const START = 'LUK.1.53';
const narrow = matchMedia('(max-width: 860px)');
const page = $('#page');

const { books, works, moved, surprises } = await json(`${DATA}books.json`).catch((error) => {
  page.replaceChildren(sorry());
  throw error;
});
const place = new Map(books.map(([code], k) => [code, k]));
const read = reader(books);
const isOld = (ref) => place.get(ref.slice(0, 3)) < 39;
const sizes = (code) => books[place.get(code)][2];
const bookName = (code) => (code === 'PSA' ? 'Psalm' : books[place.get(code)][1]);
function name(ref, more = 0) {
  const [code, chapter, verse] = ref.split('.');
  const end = more ? `–${Number(verse) + more}` : '';
  if (sizes(code).length === 1) return verse ? `${bookName(code)} ${verse}${end}` : bookName(code);
  return `${bookName(code)} ${chapter}${verse ? `:${verse}${end}` : ''}`;
}

/* What is known about a match. The letters come from scripts/build_verse_data.py. */
const KINDS = {
  q: { tone: 'known', name: 'Known quotation', means: 'On the United Bible Societies’ list of quotations and close parallels.' },
  l: { tone: 'known', name: 'On the public list', means: 'Readers have linked the two on OpenBible.info, and voted on it.' },
  n: { tone: 'known', name: 'Noted in commentaries', means: `On neither list, but cited in at least one of ${works.length} commentaries and reference works.` },
  h: { tone: 'known', name: 'Noticed before', means: 'Looked up one by one. Someone had already seen it, and the note says who.' },
  x: { tone: 'near', name: 'Beside a known link', means: 'Someone links verses within two of these.' },
  p: { tone: 'fresh', name: 'Partly noticed', means: 'Looked up one by one. Someone came close, and the note says how.' },
  '-': { tone: 'fresh', name: 'Not found elsewhere', means: `Not on the lists or in the ${works.length} works searched. That doesn’t mean nobody has noticed.` },
};
/* How strong a match looks. The number behind the word is how many in a hundred matches with
   about that score were already known, or right beside a link someone had made. */
const BANDS = [[70, 'Very strong'], [40, 'Strong'], [20, 'Fair'], [10, 'Weak'], [0, 'Faint']];
const STRONG = 40, FAIR = 20;
const strongly = (strength) => BANDS.find(([floor]) => strength >= floor)[1];
// Red says "look here", so a weak match nobody has noted stays grey.
const toneOf = (status, strength) => (status === '-' && strength < FAIR ? 'faint' : KINDS[status].tone);
$('#legend').append(...Object.values(KINDS).map((kind) => el('div', { className: kind.tone }, el('dt', {}, kind.name), el('dd', {}, kind.means))));

$('#works').textContent = new Intl.ListFormat('en-US').format(works.map(([work, year]) => (year ? `${work} (${year})` : work)));

/* ---------- Chapters, fetched once each ---------- */
const held = new Map();
function chapterOf(ref) {
  const [code, chapter] = ref.split('.'), path = `${code}/${chapter}`;
  if (!held.has(path)) held.set(path, json(`${DATA}${path}.json`).catch((error) => { held.delete(path); throw error; }));
  return held.get(path);
}
const verseOf = async (ref) => (await chapterOf(ref)).v[Number(ref.split('.')[2]) - 1];

/* The English of a whole Testament, as [ref, text] pairs in order. */
const testaments = {};
function english(name) {
  testaments[name] ??= json(`${DATA}${name}.json`).then((lines) => {
    const all = new Map();
    let k = 0;
    for (const [code, , counts] of name === 'old' ? books.slice(0, 39) : books.slice(39)) counts.forEach((size, c) => { for (let v = 1; v <= size; v++) all.set(`${code}.${c + 1}.${v}`, lines[k++]); });
    return all;
  }).catch((error) => { delete testaments[name]; throw error; });
  return testaments[name];
}

/* ---------- Choices that stay on this device ---------- */
const keep = { get: (key) => { try { return localStorage.getItem(`echoes-${key}`); } catch { return null; } }, set: (key, value) => { try { localStorage.setItem(`echoes-${key}`, value); } catch { /* Private windows may refuse. */ } } };
const choice = { greek: keep.get('greek') === 'yes', voice: keep.get('voice') === 'hebrew' ? 'hebrew' : 'greek' };

/* ---------- Small pieces ---------- */
function sorry(again) {
  const retry = el('button', { type: 'button', className: 'plain' }, 'Try again');
  retry.onclick = () => (again ? again() : location.reload());
  return el('p', { className: 'failure', role: 'alert' }, 'The verses didn’t load. Check your connection. ', retry);
}
const link = (ref, text = name(ref)) => {
  const a = el('a', { href: `#${ref}` }, text);
  a.onclick = (event) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); go(ref); };
  return a;
};
function greekLine(text, places = [], lang = 'grc') {
  const line = el('p', { className: 'original', lang }), lit = new Set(places);
  text.split(' ').forEach((word, k) => {
    if (k) line.append(' ');
    const shown = lang === 'grc' ? roomy(word) : word;
    line.append(lit.has(k) ? el('mark', {}, shown) : shown);
  });
  return line;
}
/* The words of a match to underline, by where they stand: 3 is the New Testament verse in
   English, 4 is Brenton's English for the Old, and 5 is the English from the Hebrew. */
const spots = (match, side) => match[8].flatMap((word) => word[side]);
const gauge = (title, value) => el('span', { className: 'gauge' }, title, el('i', {}, ...Array.from({ length: 5 }, (_, k) => el('u', { className: k < value ? 'on' : '' }))));
const count = (n, one, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const nth = (n) => `${n.toLocaleString('en-US')}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;

/* "Cited by John Calvin, John Gill and 3 others", which opens to the full list. */
function citedBy(list) {
  const names = list.map((k) => works[k][0]);
  const line = el('p', { className: 'who' }, 'Cited by ');
  const all = (few) => new Intl.ListFormat('en-GB').format(few);
  if (names.length <= 3) { line.append(`${all(names)}.`); return line; }
  const more = el('button', { type: 'button' }, `${names.length - 2} others`);
  more.onclick = () => line.replaceChildren(`Cited by ${all(names)}.`);
  line.append(`${names[0]}, ${names[1]} and `, more, '.');
  return line;
}
function kindLine(status, votes) {
  if (status === 'l') return votes < 0 ? 'On the public list, voted down' : votes ? `On the public list, ${count(votes, 'vote')}` : 'On the public list';
  return KINDS[status].name;
}

/* ---------- The drawing ---------- */
let rows = [];
const strip = new Strip(books, { onPick: (k) => light(k), onOpen: (k) => rows[k]?.scrollIntoView({ block: 'center' }) });
function light(k) {
  if (!rows[k]) return;
  rows.forEach((row, i) => row.classList.toggle('lit', i === k));
  strip.light(k);
  rows[k].dispatchEvent(new CustomEvent('lit'));
}
function wire(row, k) {
  row.addEventListener('pointerenter', (event) => { if (event.pointerType === 'mouse') light(k); });
  row.addEventListener('click', () => light(k));
  row.addEventListener('focusin', () => light(k));
}

/* ---------- One verse ---------- */
function versePage(ref, chapter, others) {
  const verse = chapter.v[Number(ref.split('.')[2]) - 1], old = isOld(ref), said = el('div', { className: 'said' });
  const matches = verse.m || [];
  const line = el('p', { className: 'english' }, verse.e || 'This translation leaves the verse out. It isn’t in the oldest manuscripts.');
  const second = el('p', { className: 'english second' }, verse.s || '');
  if (old) {
    said.append(el('div', {}, el('small', {}, 'From the Hebrew: World English Bible'), line));
    if (choice.greek && verse.h) said.append(greekLine(verse.h, [], 'he'));
    if (verse.s) {
      const elsewhere = verse.gr ? `, ${verse.gr.includes(' ') ? verse.gr : `numbered ${verse.gr}`}` : '';
      said.append(el('div', {}, el('small', {}, `From the Greek: Brenton, 1851${elsewhere}`), second));
      if (choice.greek) said.append(greekLine(verse.g));
    }
  } else {
    said.append(line);
    if (choice.greek && verse.g) said.append(greekLine(verse.g));
  }

  const list = el('ol', { className: 'matches' });
  rows = matches.map((match, k) => {
    const row = old ? fromOld(match, others.get(match[0])) : fromNew(match, ref, chapter);
    wire(row, k);
    row.addEventListener('lit', () => {
      if (verse.e) line.replaceChildren(...lit(verse.e, old ? match[8] : spots(match, 3)));
      if (verse.s) second.replaceChildren(...lit(verse.s, match[7]));
      const greek = !old && $('.original', said);
      if (greek) greek.replaceWith(greekLine(verse.g, match[8].flatMap(([, places]) => places)));
      said.className = `said ${toneOf(match[2], match[1])}`;
    });
    list.append(row);
    return row;
  });

  const parts = [];
  if (matches.length) {
    strip.show(matches.map((match) => ({ from: ref, to: match[0], kind: toneOf(match[2], match[1]), strength: match[1], names: [name(ref), name(match[0])] })));
    parts.push(strip.node);
  }
  parts.push(heading(ref, verse), said);
  if (matches.length) {
    const title = old ? (verse.mn === 1 ? 'One New Testament verse has it in its ten' : `${count(verse.mn, 'New Testament verse')} have it in their ten`) : 'Its ten closest verses in the Old Testament';
    const about = `${old && verse.mn > matches.length ? `These are the strongest ${matches.length}. ` : ''}A computer ranked these by shared Greek words and closeness of meaning. No scholar has checked them. Underlined words are the same word in Greek.`;
    parts.push(el('section', { className: 'found-in' }, el('div', { className: 'head' }, el('div', {}, el('h2', {}, title), el('p', {}, about, ' ', commentaries(ref))), tools(old)), list));
  } else parts.push(...(verse.g || verse.h ? [tools(old)] : []), nothing(ref, verse, old));
  if (verse.k) parts.push(known(ref, verse, old, matches.length));
  if (verse.p) parts.push(echoes(ref, verse, chapter));
  page.replaceChildren(...parts);
  if (matches.length) light(0);
}

/* Where to check a match. Two verses exist only in the Greek numbering. */
function commentaries(ref) {
  const [code, chapter, verse] = ({ 'REV.12.18': 'REV.13.1', '3JN.1.15': '3JN.1.14' }[ref] || ref).split('.');
  const book = code === 'SNG' ? 'songs' : books[place.get(code)][1].toLowerCase().replace(/ /g, '_');
  return el('a', { href: `https://biblehub.com/commentaries/${book}/${chapter}-${verse}.htm` }, 'Read commentaries on the verse');
}

function nothing(ref, verse, old) {
  const why = old
    ? verse.g ? 'No verse in the New Testament has this one among its ten closest.' : 'This verse isn’t in the Greek Old Testament used here, so it couldn’t be compared.'
    : 'This verse isn’t in the Greek New Testament used here, so it has no matches. Older manuscripts leave it out.';
  return el('p', { className: 'empty' }, why);
}

function heading(ref, verse) {
  const [code, chapter, number] = ref.split('.');
  const before = neighbour(ref, -1), after = neighbour(ref, 1);
  const moves = el('div', { className: 'moves' }, move('Previous', before), move('Next', after), copier('Copy link', () => address(ref)));
  if (verse.m) moves.append(copier('Copy as text', () => asText(ref, verse)));
  const title = el('h1', {}, name(ref));
  if (sizes(code).length > 1) title.replaceChildren(`${bookName(code)} `, el('span', { className: 'nowrap' }, `${chapter}:${number}`));
  return el('header', { className: 'top' }, title, moves);
}

function move(text, to) {
  const button = el('button', { type: 'button', disabled: !to, onclick: () => go(to, { stay: true }) }, text);
  button.dataset.key = text;
  return button;
}
const address = (hash) => `${location.origin}${location.pathname}#${hash}`;

function asText(ref, verse) {
  const lines = verse.m.map(([to, strength, status, votes, by]) => `${name(to)}. ${kindLine(status, votes)}${by?.length ? `, cited by ${by.map((k) => works[k][0]).join('; ')}` : ''}. ${strongly(strength)}.`);
  return [`${name(ref)}: ${verse.e}`, '', isOld(ref) ? 'New Testament verses that have it among their ten closest:' : 'Ten closest Old Testament verses, ranked by computer and not checked:', ...lines, '', address(ref)].join('\n');
}

/* Which English to show for the Old Testament, and whether to show the original. */
function tools(old) {
  const box = el('div', { className: 'tools' });
  if (!old) {
    const voices = el('div', { className: 'view', role: 'group', ariaLabel: 'Old Testament wording' });
    for (const [voice, text] of [['greek', 'From the Greek'], ['hebrew', 'From the Hebrew']]) {
      const button = el('button', { type: 'button', ariaPressed: String(choice.voice === voice) }, text);
      button.dataset.key = voice;
      button.onclick = () => { choice.voice = voice; keep.set('voice', voice); redraw(); };
      voices.append(button);
    }
    box.append(voices);
  }
  const originals = el('button', { type: 'button', className: 'plain originals', ariaPressed: String(choice.greek) }, choice.greek ? `Hide ${old ? 'the originals' : 'Greek'}` : `Show ${old ? 'Hebrew and Greek' : 'Greek'}`);
  originals.dataset.key = 'originals';
  originals.onclick = () => { choice.greek = !choice.greek; keep.set('greek', choice.greek ? 'yes' : 'no'); redraw(); };
  box.append(originals);
  return box;
}

/* A match for a New Testament verse. */
function fromNew(match, ref, chapter) {
  const [to, strength, status, votes, by, wording, meaning, alone, words] = match;
  const text = el('div', { className: 'text' }), said = el('p', { className: 'english' });
  const row = el('li', { className: `match ${toneOf(status, strength)}` },
    el('div', { className: 'name' }, el('h3', {}, link(to)), el('p', { className: 'kind' }, kindLine(status, votes))),
    text,
    el('div', { className: 'score' }, el('b', {}, strongly(strength)), gauge('Words', wording), gauge('Meaning', meaning)));
  said.append(...lit(chapter.t[to], spots(match, 4)));
  text.append(said);
  if (choice.voice === 'hebrew') verseOf(to).then((other) => said.replaceChildren(...lit(other.e, spots(match, 5)))).catch(() => {});
  if (choice.greek) {
    const line = el('p', { className: 'original', lang: 'grc' }, '…');
    text.append(line);
    verseOf(to).then((other) => line.replaceWith(greekLine(other.g, words.flatMap(([, , places]) => places)))).catch(() => line.remove());
  }
  text.append(words.length
    ? sharedWords(words.map(([word]) => chapter.w[word]))
    : el('p', { className: 'why' }, 'No rare Greek words in common. It matched on meaning.'));
  if (alone > 10) text.append(el('p', { className: 'why' }, `Without the comparison in English it would be ${nth(alone)}.`));
  if (by.length) text.append(citedBy(by));
  const lead = chapter.d?.[`${ref} ${to}`];
  if (lead) text.append(lookedInto(lead));
  return row;
}
const lookedInto = (lead) => el('div', { className: 'looked' }, el('p', {}, el('b', {}, leading(lead.title)), lead.note),
  el('p', {}, el('b', {}, 'Noticed before? '), lead.noticed, ' ', ...(lead.links || []).flatMap(([text, to]) => [el('a', { href: to }, text), '. ']), el('a', { href: `../#link=${lead.at}` }, 'See the two side by side'), '.'));
const sharedWords = (words) => el('p', { className: 'why' }, 'Shares ', ...words.map(([lemma, means]) => el('span', {}, el('i', { lang: 'grc' }, roomy(lemma)), means ? ` (${gloss(means)})` : '')));

/* A New Testament verse that has this Old Testament one among its ten. */
function fromOld([to, strength, status, votes, by, at, places], text) {
  const said = el('p', { className: 'english' }, ...lit(text, places));
  const row = el('li', { className: `match ${toneOf(status, strength)}` },
    el('div', { className: 'name' }, el('h3', {}, link(to)), el('p', { className: 'kind' }, kindLine(status, votes))),
    el('div', { className: 'text' }, said),
    el('div', { className: 'score' }, el('b', {}, strongly(strength)), at === 1 ? 'Its closest match' : `${nth(at)} of its ten`));
  if (by.length) $('.text', row).append(citedBy(by));
  return row;
}

/* ---------- Links others have made, and the first search ---------- */
function known(ref, verse, old, shown) {
  const some = verse.kn > verse.k.length ? `The strongest ${verse.k.length} of ${verse.kn} links` : count(verse.k.length, 'link');
  const box = el('details', { className: 'more' }, el('summary', {}, `${some} that readers and commentators make${shown ? ', and the search didn’t' : ''}`));
  const list = el('ul', { className: 'plainrows' });
  for (const [to, more, votes, by, quoted] of verse.k) {
    const facts = [quoted && 'known quotation', votes > 0 && count(votes, 'vote'), by.length && `cited in ${count(by.length, 'work')}`].filter(Boolean).join(', ') || 'on the public list';
    const text = el('p', { className: 'english' }, '…');
    text.dataset.ref = to; text.dataset.more = more;
    list.append(el('li', {}, el('h3', {}, link(to, name(to, more)), el('small', { className: quoted ? 'quoted' : '' }, facts[0].toUpperCase() + facts.slice(1))), text));
  }
  box.append(list);
  // Nobody should have to go looking for a quotation, or a link many works cite, that the search missed.
  box.open = !shown || verse.k.some(([, , , by, quoted]) => quoted || by.length >= 5);
  box.ontoggle = () => {
    if (!box.open) return;
    for (const text of box.querySelectorAll('.english')) {
      const { ref: to, more } = text.dataset, first = Number(to.split('.')[2]) - 1;
      chapterOf(to).then((chapter) => {
        const run = chapter.v.slice(first, first + Math.min(3, Number(more) + 1)).map((line) => (choice.voice === 'greek' && !old && line.s) || line.e).join(' ');
        text.textContent = run + (Number(more) > 2 ? ' …' : '');
      }).catch(() => { text.textContent = 'The text didn’t load.'; });
    }
  };
  return box;
}
function echoes(ref, verse, chapter) {
  const testament = isOld(ref) ? 'Old' : 'New';
  const list = el('ul', { className: 'plainrows' }, ...verse.p.map(([to, score]) => el('li', {},
    el('h3', {}, link(to), el('small', {}, `Score ${score.toFixed(2)} out of 1`)),
    el('p', { className: 'english' }, ...sharing(chapter.s[to], verse.e)))));
  list.className += ' fresh';
  return el('section', { className: 'more' }, el('h2', {}, `Its echoes inside the ${testament} Testament`),
    el('p', {}, `From the first search, which compared verses within each Testament.${verse.pn > verse.p.length ? ` These are the strongest ${verse.p.length} of ${verse.pn}.` : ''}`), list);
}

/* ---------- A whole chapter ---------- */
function chapterPage(ref, chapter, others) {
  const old = isOld(ref), best = chapter.v.flatMap((verse, k) => (verse.m ? [[`${ref}.${k + 1}`, verse, verse.m[0]]] : []))
    .sort((a, b) => b[2][1] - a[2][1] || a[2][5] - b[2][5]).slice(0, 10);
  rows = best.map(([from, verse, match], k) => {
    const [to, strength, status, votes] = match, text = old ? others.get(to) : chapter.t[to];
    const row = el('li', { className: `match ${toneOf(status, strength)}` },
      el('div', { className: 'name' }, el('h3', {}, link(from)), el('p', { className: 'kind' }, kindLine(status, votes))),
      el('div', { className: 'text' }, el('p', { className: 'english' }, ...lit(verse.e, old ? match[8] : spots(match, 3))), el('p', { className: 'why' }, link(to), `: ${text}`)),
      el('div', { className: 'score' }, el('b', {}, strongly(strength))));
    wire(row, k);
    return row;
  });
  strip.show(best.map(([from, , match]) => ({ from, to: match[0], kind: toneOf(match[2], match[1]), strength: match[1], names: [name(from), name(match[0])] })));
  const parts = [el('header', { className: 'top' }, el('h1', {}, name(ref)), el('div', { className: 'moves' }, move('Previous', beside(ref, -1)), move('Next', beside(ref, 1)), copier('Copy link', () => address(ref))))];
  if (best.length) {
    parts.unshift(strip.node);
    parts.push(el('section', { className: 'found-in' }, el('div', { className: 'head' }, el('div', {},
      el('h2', {}, old ? 'Where the New Testament comes closest to it' : 'Its strongest links to the Old Testament'),
      el('p', {}, `Each verse’s best match, strongest first. Pick a verse to see ${old ? 'every one' : 'all ten'}.`))), el('ol', { className: 'matches' }, ...rows)));
  } else parts.push(el('p', { className: 'empty' }, 'No verse in the New Testament has any of this chapter among its ten closest.'));
  page.replaceChildren(...parts);
  if (best.length) light(0);
}

/* ---------- Words ---------- */
const plainText = (text) => text.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”"]/g, '');
async function wordsPage(typed, turn) {
  page.replaceChildren(el('p', { className: 'wait' }, 'Searching the Bible…'));
  const all = [...await english('new'), ...await english('old')].map(([ref, text]) => [ref, text, plainText(text)]);
  if (turn !== latest) return;
  const phrase = /^["“].+["”]$/.test(typed.trim());
  const terms = phrase ? [plainText(typed).trim()] : plainText(typed).split(/[^a-z']+/).filter(Boolean);
  const each = terms.map((term) => new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  const hits = terms.length ? all.filter(([, , text]) => each.every((term) => term.test(text))) : [];
  rows = [];
  const parts = [el('header', { className: 'top' }, el('h1', {}, `“${typed.replace(/["“”]/g, '').trim()}”`))];
  if (!hits.length) parts.push(el('p', { className: 'empty' }, 'No verse in the World English Bible has that. Try a single word, or a reference like John 3:16.'));
  const any = new RegExp(`\\b(?:${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’]")).join('|')})[a-z’']*`, 'gi');
  for (const [title, group] of [['New Testament', hits.filter(([ref]) => !isOld(ref))], ['Old Testament', hits.filter(([ref]) => isOld(ref))]]) {
    if (!group.length) continue;
    const list = el('ul', { className: 'plainrows known' });
    let shown = 0;
    const more = el('button', { type: 'button', className: 'plain' }, 'Show more');
    const add = () => {
      for (const [ref, text] of group.slice(shown, shown + 25)) {
        const line = el('p', { className: 'english' });
        let from = 0;
        for (const found of text.matchAll(any)) { line.append(text.slice(from, found.index), el('mark', {}, found[0])); from = found.index + found[0].length; }
        line.append(text.slice(from));
        list.append(el('li', {}, el('h3', {}, link(ref)), line));
      }
      shown = Math.min(group.length, shown + 25); more.hidden = shown >= group.length;
    };
    more.onclick = add; add();
    parts.push(el('section', { className: 'more' }, el('h2', {}, `${count(group.length, 'verse')} in the ${title}`), list, more));
  }
  page.replaceChildren(...parts);
}

/* ---------- The 500 strongest that were on no list, sorted by what seems to explain them ---------- */
const READ = {
  lead: ['Looked into', 'Worth a second look at first sight. Each one was researched, and the note says what turned up.'],
  teaching: ['Same teaching', 'Both give the same law or make the same point.'],
  scene: ['Same scene', 'The same kind of thing happens in both.'],
  subject: ['Same subject', 'Both are about the same thing, in ordinary words.'],
  phrase: ['Set phrase', 'Both use an expression the Bible repeats.'],
  list: ['Names and numbers', 'Genealogies, lists and counts.'],
  word: ['One shared word', 'One word in common, or little more.'],
};
const sieve = { kind: '', book: '', shown: 20 };
async function findsPage(turn) {
  if (!page.querySelector('h1')) page.replaceChildren(el('p', { className: 'wait' }, 'Opening the list…'));
  const finds = await json(`${DATA}finds.json`);
  if (turn !== latest) return;
  const list = el('ol', { className: 'matches finds' }), said = el('p', { className: 'why', role: 'status' });
  const more = el('button', { type: 'button', className: 'plain' }, 'Show more');
  const kept = () => finds.filter(([one, other, kind]) => (!sieve.kind || kind === sieve.kind) && (!sieve.book || one.startsWith(sieve.book) || other.startsWith(sieve.book)));
  const fill = () => {
    const found = kept();
    rows = found.slice(0, sieve.shown).map(findRow);
    list.replaceChildren(...rows);
    more.hidden = found.length <= sieve.shown;
    said.textContent = `${count(found.length, 'match', 'matches')}${sieve.kind ? `. ${READ[sieve.kind][1]}` : ', strongest first.'}`;
    for (const chip of chips.children) chip.ariaPressed = String(chip.dataset.key === `kind-${sieve.kind}`);
  };
  const chips = el('div', { className: 'chips', role: 'group', ariaLabel: 'What explains the match' }, ...['', ...Object.keys(READ)].map((kind) => {
    const chip = el('button', { type: 'button' }, kind ? READ[kind][0] : 'All', el('i', {}, String(finds.filter((row) => !kind || row[2] === kind).length)));
    chip.dataset.key = `kind-${kind}`;
    chip.onclick = () => { Object.assign(sieve, { kind, shown: 20 }); fill(); };
    return chip;
  }));
  const present = new Set(finds.flatMap(([one, other]) => [one.slice(0, 3), other.slice(0, 3)]));
  const pick = el('select', {}, el('option', { value: '' }, 'Any book'), ...books.filter(([code]) => present.has(code)).map(([code, title]) => el('option', { value: code }, title)));
  pick.value = sieve.book;
  pick.onchange = () => { Object.assign(sieve, { book: pick.value, shown: 20 }); fill(); };
  more.onclick = () => { const from = rows.length; sieve.shown += 20; fill(); $('a', rows[from])?.focus({ preventScroll: true }); };
  const save = el('button', { type: 'button', className: 'plain' }, 'Download as a spreadsheet');
  save.onclick = () => download('project-echoes-500-matches.csv', table(kept()));
  const filters = el('div', { className: 'sieve' }, el('h2', {}, 'What explains the match'), chips, el('label', {}, el('span', {}, 'Book'), pick));
  page.replaceChildren(
    el('header', { className: 'top' }, el('h1', {}, 'The 500 strongest matches that were on no list'), el('div', { className: 'moves' }, save, copier('Copy link', () => address('finds')))),
    el('p', { className: 'about' }, 'Claude, an AI assistant, read each one and sorted them by what seems to explain them. Most have an ordinary explanation. No scholar has checked this. Five of the 40 leads aren’t here, because they came from earlier versions of the list. Underlined words are the same word in Greek.'),
    ...(narrow.matches ? [filters] : []), said, list, more);
  if (!narrow.matches) $('#beside').replaceChildren(filters);
  fill();
}
function findRow([one, other, kind, strength, status, by, text, second, words, places, seconds, lead]) {
  const box = el('div', { className: 'text' }, el('p', { className: 'english' }, ...lit(text, places)), el('p', { className: 'english second' }, ...lit(second, seconds)));
  if (words.length) box.append(sharedWords(words));
  if (by.length) box.append(citedBy(by));
  if (lead) box.append(lookedInto(lead));
  return el('li', { className: `match ${toneOf(status, strength)}` },
    el('div', { className: 'name' }, el('h3', {}, link(one)), el('h3', {}, link(other)), el('p', { className: 'kind' }, KINDS[status].name)),
    box, el('div', { className: 'score' }, el('b', {}, strongly(strength)), READ[kind][0]));
}
function table(finds) {
  const cell = (value) => (/[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
  const lines = finds.map(([one, other, kind, strength, status, by, text, second, words]) => [name(one), name(other), READ[kind][0], strongly(strength), KINDS[status].name,
    by.map((k) => works[k][0]).join('; '), words.map(([lemma, means]) => `${lemma} (${gloss(means)})`).join('; '), text, second]);
  const head = ['New Testament', 'Old Testament', 'What explains it, by an AI’s reading', 'Strength', 'Already known?', 'Cited by', 'Shared Greek words', 'New Testament text (World English Bible)', 'Old Testament text (Brenton, from the Greek)'];
  return `\ufeff${[head, ...lines].map((line) => line.map(cell).join(',')).join('\r\n')}\r\n`;
}
function download(file, text) {
  const a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })), download: file });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- The chapter beside it ---------- */
let open = '';
async function drawReader(ref, chapter) {
  const [code, number, verse] = ref.split('.');
  $('#book').value = code;
  if (open !== `${code}.${number}`) {
    open = `${code}.${number}`;
    $('#chapter').replaceChildren(...sizes(code).map((_, k) => el('option', { value: k + 1 }, code === 'PSA' ? `Psalm ${k + 1}` : `Chapter ${k + 1}`)));
    $('#title').textContent = chapter.title || ''; $('#title').hidden = !chapter.title;
    $('#lines').replaceChildren(...chapter.v.map((line, k) => {
      const best = line.m?.[0], button = el('button', { type: 'button' }, el('b', {}, String(k + 1)), el('span', {}, line.e || '(Not in this translation)'));
      // A number in colour marks a verse whose best match is strong.
      if (best && best[1] >= STRONG) button.className = `strong ${toneOf(best[2], best[1])}`;
      button.onclick = () => go(`${open}.${k + 1}`, { stay: true });
      return el('li', {}, button);
    }));
  }
  $('#chapter').value = number;
  $('#lines [aria-current]')?.removeAttribute('aria-current');
  if (verse) $('#lines').children[verse - 1]?.firstChild.setAttribute('aria-current', 'true');
  keepPlace();
}
/* Bring the verse into the part of the list on show. */
let scrolled = false;
function keepPlace() {
  const list = $('#lines'), line = $('#lines [aria-current]')?.parentNode;
  list.scrollTo(line ? { top: line.offsetTop - list.clientHeight * 0.3, left: line.offsetLeft - list.clientWidth / 2 + line.offsetWidth / 2 } : { top: 0, left: 0 });
  scrolled = false;
}
for (const kind of ['wheel', 'touchmove', 'pointerdown']) $('#lines').addEventListener(kind, () => { scrolled = true; }, { passive: true });
// The typeface can arrive later and move the lines. Put the verse back, unless the reader has scrolled.
document.fonts.addEventListener('loadingdone', () => { if (!scrolled) keepPlace(); });
$('#book').append(...books.map(([code, title], k) => el('option', { value: code }, title)));
$('#book').onchange = (event) => go(`${event.target.value}.1`, { stay: true });
$('#chapter').onchange = (event) => go(`${$('#book').value}.${event.target.value}`, { stay: true });

/* ---------- Getting around ---------- */
function neighbour(ref, by) {
  let [code, chapter, verse] = ref.split('.');
  verse = Number(verse) + by;
  if (verse >= 1 && verse <= sizes(code)[chapter - 1]) return `${code}.${chapter}.${verse}`;
  const next = beside(`${code}.${chapter}`, by);
  if (!next) return null;
  const [otherCode, other] = next.split('.');
  return `${next}.${by > 0 ? 1 : sizes(otherCode)[other - 1]}`;
}
function beside(ref, by) {
  const [code, chapter] = ref.split('.'), at = place.get(code), to = Number(chapter) + by;
  if (to >= 1 && to <= sizes(code).length) return `${code}.${to}`;
  const other = books[at + by];
  return other ? `${other[0]}.${by > 0 ? 1 : other[2].length}` : null;
}

/* Turn what was typed or linked into a reference that exists, or say what's wrong with it. */
function check({ book, chapter, verse }) {
  const counts = sizes(book), title = books[place.get(book)][1];
  if (!chapter) return { ref: `${book}.1` };
  if (chapter > counts.length || chapter < 1) return { oops: counts.length === 1 ? `${title} has one chapter.` : book === 'PSA' ? 'There are 150 psalms.' : `${title} has ${counts.length} chapters.` };
  if (!verse) return { ref: `${book}.${chapter}` };
  const ref = moved[`${book}.${chapter}.${verse}`] || `${book}.${chapter}.${verse}`;
  const [, c, v] = ref.split('.');
  if (Number(v) > counts[c - 1]) return { oops: `${name(`${book}.${chapter}`)} has ${counts[chapter - 1]} verses.` };
  return { ref };
}

let latest = 0, current = '';
async function show(target, { stay = false } = {}) {
  const turn = ++latest;
  current = target;
  page.setAttribute('aria-busy', 'true');
  $('#beside').replaceChildren(); $('#reader').hidden = target.startsWith('find');
  const inside = page.contains(document.activeElement) && document.activeElement !== page, key = inside && document.activeElement.dataset.key;
  try {
    if (target.startsWith('find=')) await wordsPage(target.slice(5), turn);
    else if (target === 'finds') await findsPage(turn);
    else {
      const slow = setTimeout(() => { if (turn === latest && !page.querySelector('h1')) page.replaceChildren(el('p', { className: 'wait' }, `Opening ${name(target)}…`)); }, 250);
      const [chapter, others] = await Promise.all([chapterOf(target), isOld(target) ? english('new') : null]).finally(() => clearTimeout(slow));
      if (turn !== latest) return;
      if (target.split('.').length === 3) versePage(target, chapter, others); else chapterPage(target, chapter, others);
      drawReader(target, chapter);
    }
  } catch (error) {
    if (turn !== latest) return;
    console.warn(error.message);
    page.replaceChildren(sorry(() => show(target)));
  }
  if (turn !== latest) return;
  const title = $('h1', page)?.textContent || 'Look up a verse';
  document.title = `${title}: Project Echoes`;
  $('#status').textContent = `${title}${rows.length && target.includes('.') ? `, ${count(rows.length, 'match', 'matches')}` : ''}`;
  page.setAttribute('aria-busy', 'false');
  if (inside) ((key && page.querySelector(`[data-key="${key}"]:not(:disabled)`)) || page).focus({ preventScroll: true });
  if (!stay) scrollTo({ top: narrow.matches && target !== START ? page.getBoundingClientRect().top + scrollY - 56 : 0, behavior: 'instant' });
}
const redraw = () => show(current, { stay: true });
function go(target, options) {
  $('#oops').textContent = '';
  const hash = `#${target.startsWith('find=') ? `find=${encodeURIComponent(target.slice(5)).replace(/%20/g, '+')}` : target}`;
  if (hash !== location.hash) history.pushState(null, '', hash);
  return show(target, options);
}
function fromHash() {
  if (location.hash === '#finds') return 'finds';
  const words = location.hash.match(/^#find=(.+)$/), ref = location.hash.match(/^#([A-Z\d]{3})\.(\d+)(?:\.(\d+))?$/);
  if (words) {
    let typed;
    try { typed = decodeURIComponent(words[1].replace(/\+/g, ' ')); } catch { return START; }
    // The front page sends whatever was typed there, which may be a reference.
    const place = read(typed), { ref: found, oops } = place ? check(place) : {};
    if (!place) return `find=${typed}`;
    if (oops) $('#oops').textContent = oops;
    history.replaceState(null, '', `#${found || START}`);
    return found || START;
  }
  if (!ref || !place.has(ref[1])) return START;
  const { ref: found, oops } = check({ book: ref[1], chapter: Number(ref[2]), verse: Number(ref[3]) || null });
  if (oops) $('#oops').textContent = oops;
  return found || START;
}
$('#surprise').onclick = () => {
  const others = surprises.filter((ref) => ref !== current);
  go(others[Math.floor(Math.random() * others.length)]);
};
narrow.addEventListener('change', () => { if (current === 'finds') redraw(); });
$('#to-finds').onclick = (event) => { if (event.metaKey || event.ctrlKey || event.shiftKey) return; event.preventDefault(); go('finds'); };
addEventListener('popstate', () => { $('#oops').textContent = ''; show(fromHash()); });

$('#find').onsubmit = (event) => {
  event.preventDefault();
  const typed = $('#query').value.trim();
  if (!typed) { $('#query').focus(); return; }
  const place = read(typed);
  if (place) {
    const { ref, oops } = check(place);
    if (oops) { $('#oops').textContent = oops; return; }
    go(ref);
  } else go(`find=${typed}`);
  if (narrow.matches) $('#query').blur();
};
addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey || /^(INPUT|SELECT|TEXTAREA)$/.test(event.target.tagName)) return;
  if (event.key === '/') { event.preventDefault(); $('#query').focus(); $('#query').select(); }
  const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
  if (!by || current.startsWith('find')) return;
  const to = current.split('.').length === 3 ? neighbour(current, by) : beside(current, by);
  if (to) go(to, { stay: true });
});

await show(fromHash(), { stay: !location.hash });
document.documentElement.classList.add('ready');
