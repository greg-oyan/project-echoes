import { Scene } from './scene.js';
import { $, copier, el, json, marked } from './shared.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 860px) and (orientation: portrait), (max-width: 600px)');
const EVIDENCE = [[1, 'shared words'], [2, 'grammar'], [4, 'word meanings'], [8, 'language model'], [16, 'story structure']];
const GEMS = [
  ['GEN 29:16', '1SA 1:2', 'Two women, one household', 'Leah and Rachel; Hannah and Peninnah. The sentence naming them has the same shape.'],
  ['MRK 14:62', 'ACT 7:56', 'What Jesus said, Stephen saw', 'The Son of Man at God’s right hand: promised at one trial, seen at another.'],
  ['MAT 20:32', 'MRK 10:36', '“What do you want me to do for you?”', 'Asked of two blind men in Matthew, and of James and John in Mark.'],
  ['JOS 5:10', '2CH 35:1', 'Two Passovers', 'The first one kept in the land, and the one King Josiah brought back.'],
  ['EXO 36:35', '2CH 3:14', 'Two veils', 'Blue, purple and cherubim: one for the tabernacle, one for Solomon’s temple.'],
  ['1KI 14:25', 'JER 39:1', 'Two kings come against Jerusalem', 'Shishak of Egypt, then Nebuchadnezzar of Babylon.'],
];

// A link to one pair opens on its verses, so their typeface comes along with the data.
if (location.hash.includes('=')) document.fonts.load('1rem Literata', 'aαἀ').catch(() => {});

const bytes = (path) => fetch(path).then((r) => { if (!r.ok) throw new Error(path); return r.arrayBuffer(); });

const [books, { categories, pairs, verses }, { leads, best, searched }, degreeBuffer, knownBuffer] = await Promise.all(
  [json('data/books.json'), json('data/pairs.json'), json('data/between.json'), bytes('data/degree.bin'), bytes('data/known.bin')])
  .catch((error) => {
    document.documentElement.classList.add('flat', 'failed');
    $('.hero .lead').after(el('p', { className: 'failure', role: 'alert' }, 'The verses didn’t load. Check your connection, then ', el('a', { href: '' }, 'try again'), '.'));
    throw error;
  });

/* ---------- Verses and references ---------- */
const refs = [], index = new Map();
books.forEach(([code, name, chapters]) => chapters.forEach((chapter, c) => {
  const list = Array.isArray(chapter) ? chapter : Array.from({ length: chapter }, (_, k) => k + 1);
  for (const v of list) { index.set(`${code} ${c + 1}:${v}`, refs.length); refs.push({ code, name: name === 'Psalms' ? 'Psalm' : name, place: `${c + 1}:${v}` }); }
}));
const label = (v) => `${refs[v].name} ${refs[v].place}`;
const greek = (v) => v >= index.get('MAT 1:1');
// The verse's own page, which counts verses as English Bibles do.
const lookUp = (code, place, text) => el('a', { href: `verse/#${code}.${place.replace(':', '.')}` }, text);
const pairKey = (k) => pairs[k].slice(0, 2).map((v) => `${refs[v].code}.${refs[v].place.replace(':', '.')}`).join('_');
const findPair = (a, b) => { const x = index.get(a), y = index.get(b); return pairs.findIndex((p) => (p[0] === x && p[1] === y) || (p[0] === y && p[1] === x)); };

function original(v, other) {
  const shared = new Set(other === undefined ? [] : verses[other].o.filter(Array.isArray).map((t) => t[1]));
  const line = el('p', { className: 'original', lang: greek(v) ? 'grc' : 'he' });
  let previous = '';
  for (const token of verses[v].o) {
    const [text, lemma] = Array.isArray(token) ? token : [token];
    if (previous && !previous.endsWith('־')) line.append(' ');
    line.append(shared.has(lemma) ? el('mark', {}, text) : text);
    previous = text;
  }
  line.normalize();
  return line;
}

/* ---------- The second search: Old Testament to New ---------- */
for (const lead of leads) {
  lead.old = index.get(lead.b); lead.new = index.get(lead.a);
  // Leads are named as English Bibles number them, since that's where readers will look.
  lead.names = [lead.english ? `${refs[lead.old].name} ${lead.english}` : label(lead.old), label(lead.new)];
}
const bridges = [...best.map(([a, b, listed]) => [index.get(b), index.get(a), 0, listed]), ...leads.map((lead) => [lead.old, lead.new, 1, 0])];
const leadAt = (ref) => leads.findIndex((lead) => lead.a === ref);
const KINDS = [['promising', 'Worth a closer look'], ['nearly', 'Nearly in print'], ['weak', 'Not found, but ordinary'], ['printed', 'Already in print']];
function leadVerses(lead) {
  const side = (v, name, note, greekText, english) => el('div', { className: 'verse' }, el('h3', {}, lookUp(refs[v].code, name.split(' ').pop(), name), note ? el('small', {}, note) : ''),
    el('p', { className: 'original', lang: 'grc' }, ...marked(greekText)), el('p', { className: 'english' }, ...marked(english)));
  const old = [lead.greek && `${lead.greek} in the Greek`, lead.translated && 'translated from the Greek by Brenton'].filter(Boolean).join(', ');
  return el('div', { className: 'verses' }, side(lead.old, lead.names[0], old, lead.gb, lead.eb), side(lead.new, lead.names[1], '', lead.ga, lead.ea));
}

/* ---------- Scene ---------- */
let scene = null;
const build = () => new Scene($('#stage'), { books, degree: new Uint8Array(degreeBuffer), known: new Uint16Array(knownBuffer), pairs, categories, bridges });
try {
  scene = build();
} catch (error) {
  console.warn('Showing the pairs without the drawing:', error.message);
  document.documentElement.classList.add('flat');
}
const focusOf = (name) => categories.findIndex(([id]) => id === name);
const SCENES = {
  roll: { unroll: 0, known: 0, pairs: 0, gather: 0, dim: 0 },
  strip: { unroll: 1, known: 0, pairs: 0, gather: 0, dim: 0 },
  known: { unroll: 1, known: 1, pairs: 0, gather: 0, dim: 0 },
  pairs: { unroll: 1, known: 0.18, pairs: 1, gather: 0, dim: 0.5 },
  gather: { unroll: 1, known: 0, pairs: 1, gather: 1, dim: 0.85 },
  other: { unroll: 1, known: 0, pairs: 1, gather: 0, dim: 0.8 },
  explore: { unroll: 1, known: 0, pairs: 1, gather: 0, dim: 0.7 },
  between: { unroll: 1, known: 0, pairs: 0, bridges: 1, gather: 0, dim: 0.55 },
  leads: { unroll: 1, known: 0, pairs: 0, bridges: 1, gather: 0, dim: 0.7 },
  rest: { unroll: 1, known: 0, pairs: 0.4, gather: 0, dim: 0.9 },
};
const steps = [...document.querySelectorAll('[data-scene]')];
const target = { ...SCENES.roll, focus: -1 };
const panels = new Set(['explore', 'leads']);
const view = { lead: 0, arrange: 'strip', filter: -1, chosen: -1, gem: -1, step: steps[0] };

function readScroll() {
  const middle = innerHeight * 0.5;
  let current = 0;
  steps.forEach((step, k) => { if (step.getBoundingClientRect().top <= middle) current = k; });
  const step = view.step = steps[current], next = steps[current + 1], name = step.dataset.scene;
  Object.assign(target, { bridges: 0 }, SCENES[name]);
  // Scrub the unrolling with the scroll itself, so the reader does the opening.
  if (next && name === 'roll' && next.dataset.scene === 'strip') {
    const through = 1 - (next.getBoundingClientRect().top - innerHeight * 0.1) / (innerHeight * 0.95);
    target.unroll = Math.min(1, Math.max(0, through));
  } else if (name === 'strip') {
    target.unroll = Math.min(1, Math.max(0, 1 - (step.getBoundingClientRect().top - innerHeight * 0.1) / (innerHeight * 0.95)));
  }
  target.focus = step.dataset.focus ? focusOf(step.dataset.focus) : -1;
  if (name === 'explore') {
    target.gather = view.arrange === 'gather' ? 1 : 0;
    target.focus = view.filter;
  }
  target.set = Number(step.dataset.set ?? -1);
  if (scene) scene.chosenBridge = name === 'leads' ? view.lead : step.dataset.lead ? leadAt(step.dataset.lead) : -1;
  if (scene && scene.chosenBridge >= 0) scene.chosenBridge += best.length;
  if (scene) scene.chosenPair = name === 'explore' ? view.chosen : name === 'other' ? view.gem : -1;
  $('.bar').classList.toggle('solid', scrollY > innerHeight * 0.6);
}

function frameRegion() {
  if (!scene) return;
  const w = innerWidth, h = innerHeight, name = view.step.dataset.scene, strip = target.unroll > 0.5 && target.gather < 0.5;
  let r;
  if (narrow.matches && (name === 'between' || name === 'leads')) r = { x: 0, y: 56, w, h: h * 0.44 - 56 };
  else if (narrow.matches) r = name === 'explore' ? { x: 0, y: 105, w, h: h * 0.27 } : { x: 0, y: h * 0.06, w, h: h * (name === 'roll' ? 0.5 : 0.42) };
  else if (panels.has(name)) { const left = $('.finder', view.step).offsetWidth; r = { x: left + 10, y: 60, w: w - left - 30, h: Math.max(h * (name === 'leads' ? 0.3 : 0.4), h - $('.card', view.step).offsetHeight - 100) }; }
  else {
    const wide = name === 'other' || view.step.classList.contains('refrain');
    const text = wide ? Math.min(w * 0.46, 620) : Math.min(w * 0.42, 500);
    r = { x: text, y: 50, w: w - text - 20, h: h - 80 };
  }
  if (name === 'rest') r = { x: 0, y: 0, w, h };
  const k = still.matches ? 1 : 0.12;
  const first = scene.region.w <= 1;
  for (const key of 'xywh') scene.region[key] = first || Math.abs(r[key] - scene.region[key]) < 0.3 ? r[key] : scene.region[key] + (r[key] - scene.region[key]) * k;
  const glide = (key, value) => { scene[key] = scene[key] === undefined || Math.abs(value - scene[key]) < 0.3 ? value : scene[key] + (value - scene[key]) * k; };
  const hanging = panels.has(name) || name === 'between';
  glide('tall', strip && hanging ? 470 : 640);
  glide('lookY', hanging ? -110 : 0);
}

/* ---------- Labels drawn over the scene ---------- */
const labels = $('#labels');
const total = (c) => pairs.reduce((n, p) => n + (p[4] === c), 0);
const groupLabels = categories.map(([, title], c) => {
  const b = el('button', { type: 'button', tabIndex: -1 }, title, el('b', {}, `${total(c)} pairs`));
  b.onclick = () => { setFilter(c); view.arrange = 'gather'; syncView(); $('#explore').scrollIntoView(); };
  labels.append(b); return b;
});
const labelOrder = categories.map((_, c) => c).sort((a, b) => total(b) - total(a));
const tags = [0, 1].map(() => { const t = el('span', { className: 'tag' }); labels.append(t); return t; });
const hover = el('span', { className: 'tag' }); labels.append(hover); hover.hidden = true;

function drawLabels() {
  const gathered = scene.state.gather > 0.75 && scene.state.pairs > 0.4 && view.step.dataset.scene !== 'rest';
  const taken = [];
  for (const c of labelOrder) {
    const b = groupLabels[c], focused = scene.state.focus < 0 || scene.state.focus === c;
    if (!gathered || (narrow.matches && scene.state.focus !== c)) { b.style.visibility = 'hidden'; continue; }
    const { x, y, r } = scene.centres[c], [px, sy] = scene.screen([x, y - r - 4, 0]);
    const half = b.offsetWidth / 2, sx = Math.min(innerWidth - half - 4, Math.max(half + 4, px));
    // Where two labels would collide, the bigger refrain keeps its name.
    const clash = taken.some(([ox, oy, oh]) => Math.abs(ox - sx) < half + oh && Math.abs(oy - sy) < b.offsetHeight);
    b.style.visibility = clash ? 'hidden' : 'visible';
    if (clash) continue;
    taken.push([sx, sy, half]);
    b.style.opacity = focused ? 1 : 0.3;
    b.style.transform = `translate(${sx}px, ${sy}px) translate(-50%, 0)`;
  }
  const pair = scene.chosen, lead = leads[scene.chosenBridge - best.length];
  let last = null;
  tags.forEach((t, k) => {
    t.hidden = !pair;
    if (!pair) return;
    const [x, y] = scene.locate(pair[k]); t.textContent = lead ? lead.names[k] : label(pair[k]);
    const near = last && Math.abs(last[0] - x) < 130 && Math.abs(last[1] - y) < 30;
    const half = t.offsetWidth / 2 + 6;
    t.style.transform = `translate(${Math.min(innerWidth - half, Math.max(half, x))}px, ${y - (near ? 50 : 24)}px) translate(-50%, -50%)`;
    last = [x, y];
  });
}

let previous = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (document.hidden) return;
  const took = (now - previous) / 1000 || 0.016, dt = Math.min(0.1, took); previous = now;
  readScroll(); frameRegion();
  if (view.step.dataset.scene === 'rest' && $('.method').getBoundingClientRect().top < 0) { labels.style.display = 'none'; return; }
  labels.style.display = '';
  const s = scene.state, ease = still.matches ? 1 : 1 - Math.exp(-dt * 4.2);
  for (const key of ['known', 'pairs', 'bridges', 'gather', 'dim']) s[key] += (target[key] - s[key]) * ease;
  s.unroll += (target.unroll - s.unroll) * (still.matches ? 1 : 1 - Math.exp(-dt * 9));
  if (Math.abs(target.unroll - s.unroll) < 0.0004) s.unroll = target.unroll;
  s.focus = target.focus; s.set = target.set;
  scene.draw(still.matches ? 0 : dt, took < 2 ? took : 0.016);  // A longer gap means the page was out of sight.
  drawLabels();
}

/* ---------- The story's refrains and hand-picked pairs ---------- */
for (const step of document.querySelectorAll('[data-verses]')) {
  const list = el('ul', { className: 'lines' });
  for (const ref of step.dataset.verses.split(',')) {
    const v = index.get(ref);
    if (!verses[v]) continue;
    list.append(el('li', {}, original(v), el('small', {}, `${label(v)}. ${verses[v].e}`)));
  }
  const c = focusOf(step.dataset.focus), go = el('button', { type: 'button', className: 'go' }, `See all ${pairs.filter((p) => p[4] === c).length} pairs`);
  go.onclick = () => { setFilter(c); $('#explore').scrollIntoView(); };
  $('.text', step).append(list, go);
}
for (const [a, b, title, note] of GEMS) {
  const k = findPair(a, b);
  if (k < 0) continue;
  const button = el('button', { type: 'button' }, el('strong', {}, title), el('span', {}, note));
  button.onpointerenter = button.onfocus = () => { view.gem = k; };
  button.onclick = () => { setFilter(-1); choose(k); $('#explore').scrollIntoView(); };
  $('#gems').append(el('li', {}, button));
  if (view.gem < 0) view.gem = k;
}

for (const step of document.querySelectorAll('[data-lead]:not([data-plain])')) {
  $('h2', step).after(leadVerses(leads[leadAt(step.dataset.lead)]));
}

const linkTo = (hash) => copier('Copy link', () => { history.replaceState(null, '', hash); return location.href; });
// On a phone the verses sit above the list, so go to them.
const showCard = (section) => { if (narrow.matches) $(section).scrollIntoView(); };

/* ---------- Leads ---------- */
const nth = (n) => `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n] || 'th'}`;
for (const [kind, title] of KINDS) {
  const rows = el('ul', { className: 'rows' });
  leads.forEach((lead, k) => {
    if (lead.kind !== kind) return;
    const button = el('button', { type: 'button' }, el('strong', {}, lead.title), el('span', {}, lead.names.join(' and ')));
    button.dataset.lead = k; button.onclick = () => { chooseLead(k, true); showCard('#leads'); };
    rows.append(el('li', {}, button));
  });
  $('#leadlist').append(el('h3', {}, title), rows);
}
const leadOrder = [...document.querySelectorAll('#leadlist button')].map((b) => Number(b.dataset.lead));
function chooseLead(k, byHand) {
  view.lead = k;
  const lead = leads[k], [all, greekOnly] = lead.place;
  const go = (by) => () => chooseLead(leadOrder[(leadOrder.indexOf(k) + by + leads.length) % leads.length], true);
  const move = (text, act) => el('button', { type: 'button', onclick: act }, text);
  $('#lead').replaceChildren(
    el('h3', { className: 'title' }, lead.title), el('p', { className: 'note' }, lead.note), leadVerses(lead),
    el('p', { className: 'noticed' }, el('b', {}, 'Already known? '), lead.noticed, ...(lead.links || []).flatMap(([text, to]) => [' ', el('a', { href: to }, text), '.'])),
    el('div', { className: 'facts' },
      el('span', {}, 'Ranked ', el('b', {}, nth(all)), ` of ${searched.toLocaleString('en-US')} verses`),
      el('span', {}, 'Without English, ', el('b', {}, nth(greekOnly))),
      el('span', { className: 'moves' }, move('Previous', go(-1)), move('Next', go(1)), linkTo(`#link=${`${lead.a}_${lead.b}`.replace(/[ :]/g, '.')}`))));
  $('#lead').scrollTop = 0;
  for (const button of document.querySelectorAll('#leadlist button')) {
    if (Number(button.dataset.lead) === k) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current');
  }
  if (byHand) history.replaceState(null, '', `#link=${`${lead.a}_${lead.b}`.replace(/[ :]/g, '.')}`);
}
chooseLead(0);

$('#try').onsubmit = (event) => {
  event.preventDefault();
  const typed = $('#verse').value.trim();
  location.href = `verse/${typed ? `#find=${encodeURIComponent(typed).replace(/%20/g, '+')}` : ''}`;
};

/* ---------- Explorer ---------- */
const plain = (text) => text.toLowerCase().replace(/[’‘']/g, "'").replace(/[“”"]/g, '').replace(/\bpsalms\b/g, 'psalm');
const haystack = pairs.map(([a, b]) => plain([a, b].map((v) => `${label(v)} ${refs[v].code} ${verses[v].e}`).join(' ')));
let found = [], shown = 0;
$('#filter').append(el('option', { value: -1 }, 'All'), ...categories.map(([, title], c) => el('option', { value: c }, `${title} (${pairs.filter((p) => p[4] === c).length})`)));

function search() {
  const q = plain($('#query').value.trim());
  const place = q.match(/^((?:[1-3] )?[a-z ]+?) (\d+)(?::(\d+))?$/);
  found = pairs.map((_, k) => k).filter((k) => {
    if (view.filter >= 0 && pairs[k][4] !== view.filter) return false;
    if (!q) return true;
    if (place) return pairs[k].slice(0, 2).some((v) => {
      const [c, n] = refs[v].place.split(':');
      return refs[v].name.toLowerCase().startsWith(place[1]) && c === place[2] && (!place[3] || n === place[3]);
    });
    return haystack[k].includes(q);
  });
  $('#count').textContent = found.length ? `${found.length.toLocaleString('en-US')} ${found.length === 1 ? 'pair' : 'pairs'}, strongest first` : 'No pairs match. Try a book name, or a single word.';
  $('#save').hidden = !found.length;
  $('#results').replaceChildren(); shown = 0; showMore();
}
function showMore() {
  for (const k of found.slice(shown, shown + 40)) {
    const [a, b] = pairs[k], button = el('button', { type: 'button' }, el('strong', {}, `${label(a)} and ${label(b)}`), el('span', {}, verses[a].e));
    button.dataset.pair = k; button.onclick = () => { choose(k, true); showCard('#explore'); };
    if (k === view.chosen) button.setAttribute('aria-current', 'true');
    $('#results').append(el('li', {}, button));
  }
  shown = Math.min(found.length, shown + 40);
  $('#more').hidden = shown >= found.length;
}
function setFilter(c) { view.filter = c; $('#filter').value = c; $('#query').value = ''; search(); if (c >= 0) choose(found[0]); }

function choose(k, byHand) {
  view.chosen = k;
  const [a, b, score, evidence, c, runnerUp] = pairs[k];
  const verse = (v, other) => {
    const { e, r, t } = verses[v], { code, place } = refs[v];
    const h = el('h3', {}, lookUp(code, t ? place.split(':')[0] : r || place, label(v)));
    if (t) h.append(el('small', {}, 'the psalm’s title')); else if (r) h.append(el('small', {}, `${r} in English Bibles`));
    return el('div', { className: 'verse' }, h, original(v, other), el('p', { className: 'english' }, e));
  };
  const step = (by) => { const at = found.indexOf(k), n = found[(Math.max(0, at) + by + found.length) % found.length]; if (n !== undefined) choose(n, true); };
  const move = (text, act) => { const m = el('button', { type: 'button' }, text); m.onclick = act; return m; };
  const agree = EVIDENCE.filter(([bit]) => evidence & bit).map(([, name]) => name);
  $('#pair').replaceChildren(
    el('div', { className: 'verses' }, verse(a, b), verse(b, a)),
    el('div', { className: 'facts' },
      el('span', {}, 'Score ', el('b', {}, score.toFixed(2)), ' out of 1'),
      el('span', {}, runnerUp ? 'Runner-up: missed at least one check' : `Agreed on: ${agree.join(', ')}`),
      el('span', {}, categories[c][1]),
      el('span', { className: 'moves' }, move('Previous', () => step(-1)), move('Next', () => step(1)), move('Surprise me', () => choose((Math.random() * pairs.length) | 0, true)), linkTo(`#pair=${pairKey(k)}`))));
  $('#pair').scrollTop = 0;
  for (const button of document.querySelectorAll('#results button')) {
    const on = Number(button.dataset.pair) === k;
    if (on) button.setAttribute('aria-current', 'true'); else button.removeAttribute('aria-current');
  }
  if (byHand) history.replaceState(null, '', `#pair=${pairKey(k)}`);
}
function syncView() { for (const b of document.querySelectorAll('.view button')) b.setAttribute('aria-pressed', String(b.dataset.view === view.arrange)); }
for (const b of document.querySelectorAll('.view button')) b.onclick = () => { view.arrange = b.dataset.view; syncView(); };
// The pairs now listed, as a spreadsheet file.
$('#save').onclick = () => {
  const cell = (value) => `"${String(value).replaceAll('"', '""')}"`;
  const rows = [['Verse 1', 'Verse 2', 'Score', 'Agreed on', 'Refrain', 'Runner-up', 'Verse 1 in English', 'Verse 2 in English'],
    ...found.map((k) => { const [a, b, score, evidence, c, runnerUp] = pairs[k]; return [label(a), label(b), score, EVIDENCE.filter(([bit]) => evidence & bit).map(([, name]) => name).join(', '), categories[c][1], runnerUp ? 'yes' : 'no', verses[a].e, verses[b].e]; })];
  const file = URL.createObjectURL(new Blob(['\ufeff' + rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  el('a', { href: file, download: `project-echoes-${found.length}-pairs.csv` }).click();
  setTimeout(() => URL.revokeObjectURL(file), 1000);
};
$('#more').onclick = showMore;
$('#query').oninput = search;
$('#filter').onchange = (event) => { view.filter = Number(event.target.value); search(); };

function openLink() {
  const match = location.hash.match(/^#(pair|link)=(\w+)\.(\d+)\.(\d+)_(\w+)\.(\d+)\.(\d+)$/);
  if (!match) return false;
  match.shift();
  if (match[0] === 'link') {
    const k = leads.findIndex((lead) => lead.a === `${match[1]} ${match[2]}:${match[3]}` && lead.b === `${match[4]} ${match[5]}:${match[6]}`);
    if (k < 0) return false;
    chooseLead(k); $('#leads').scrollIntoView({ behavior: 'instant' });
    return true;
  }
  const k = findPair(`${match[1]} ${match[2]}:${match[3]}`, `${match[4]} ${match[5]}:${match[6]}`);
  if (k < 0) return false;
  choose(k); $('#explore').scrollIntoView({ behavior: 'instant' });
  return true;
}
search(); choose(findPair('1SA 15:10', 'ISA 38:4') >= 0 ? findPair('1SA 15:10', 'ISA 38:4') : 0);
openLink(); addEventListener('hashchange', openLink);

/* ---------- Pointing at the scene ---------- */
if (scene) {
  addEventListener('resize', () => scene.resize());
  // A sleeping laptop or a busy graphics card can take the drawing away. Rebuild it where it was.
  $('#stage').addEventListener('webglcontextlost', (event) => event.preventDefault());
  $('#stage').addEventListener('webglcontextrestored', () => {
    const { state, region, quality, fixed, time } = scene;
    scene = Object.assign(build(), { state, region, quality, fixed, time });
    scene.resize();
  });
  const busy = (event) => event.target.closest?.('.finder, .card, .view, .bar, .text > *, #labels button, .method');
  const ends = leads.flatMap((lead) => [lead.old, lead.new]);
  const among = () => ({ explore: scene.members, pairs: scene.members, gather: scene.members, other: scene.members, leads: ends }[view.step.dataset.scene]);
  addEventListener('pointermove', (event) => {
    const v = among() && event.pointerType === 'mouse' && !busy(event) ? scene.nearest(event.clientX, event.clientY, 16, among()) : -1;
    hover.hidden = v < 0; document.body.style.cursor = v < 0 ? '' : 'pointer';
    if (v >= 0) { hover.textContent = leads.flatMap((lead) => (among() !== ends ? [] : lead.old === v ? [lead.names[0]] : lead.new === v ? [lead.names[1]] : []))[0] || label(v); hover.style.transform = `translate(${event.clientX}px, ${event.clientY - 26}px) translate(-50%, -50%)`; }
  }, { passive: true });
  addEventListener('click', (event) => {
    if (!among() || busy(event)) return;
    const v = scene.nearest(event.clientX, event.clientY, 22, among());
    if (v < 0) return;
    if (among() === ends) { chooseLead(leads.findIndex((lead) => lead.old === v || lead.new === v), true); return; }
    view.filter = -1; $('#filter').value = -1; $('#query').value = label(v); search();
    if (found.length) choose(found[0], true);
    if (view.step.dataset.scene !== 'explore') $('#explore').scrollIntoView();
  });
  scene.fixed = new URLSearchParams(location.search).get('quality') === 'full';
  requestAnimationFrame(frame);
  window.echoes = { get scene() { return scene; }, view, target };
} else {
  // Without WebGL, still pictures of the same scenes stand in. app/stills.mjs takes them.
  const picture = el('img', { id: 'still', alt: '' });
  const turn = () => {
    readScroll();
    const name = view.step.dataset.scene, same = { other: 'pairs', explore: view.arrange === 'gather' ? 'gather' : 'pairs', leads: 'between' };
    const file = `stills/${same[name] || name}.webp`;
    picture.hidden = name === 'rest'; picture.className = panels.has(name) ? 'beside' : '';
    if (!picture.hidden && picture.getAttribute('src') !== file) picture.src = file;
  };
  $('#stage').replaceWith(picture);
  for (const button of document.querySelectorAll('.view button')) button.addEventListener('click', turn);
  addEventListener('scroll', turn, { passive: true }); turn();
}
document.documentElement.classList.add('ready');
