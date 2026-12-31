import { $, copier, el, gloss, json, leading, marked } from '../shared.js';

const main = $('#main');
const MAIL = 'gregory.oyan@gmail.com';
const VERDICTS = [
  ['Clear Echo / Quotation', 'Clear echo or quotation', 'The later writer is using the earlier text.'],
  ['Plausible Allusion', 'Plausible allusion', 'Likely enough to argue for in print.'],
  ['Weak / Uncertain', 'Weak or uncertain', 'Something is there, but not enough to say.'],
  ['Not a Link', 'Not a link', 'Chance, a common phrase, or a shared subject.'],
];
const place = (n) => `${n.toLocaleString('en-US')}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
const short = (verdict) => VERDICTS.find(([value]) => value === verdict)?.[1] ?? '';

const batch = await json('../data/review.json').catch((error) => {
  main.replaceChildren(el('p', { className: 'failure', role: 'alert' }, 'The pairs didn’t load. Check your connection, then ', el('a', { href: '' }, 'try again'), '.'));
  throw error;
});
const { items } = batch;

/* Answers stay on this device until the reviewer sends them. */
const KEY = `echoes-review-${batch.batch_id}`;
const blank = () => ({ name: '', answers: {}, at: 0, started: false });
function recall() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    const known = new Set(items.map((item) => item.id)), allowed = new Set(VERDICTS.map(([value]) => value));
    if (!saved || typeof saved.answers !== 'object') return blank();
    const answers = Object.fromEntries(Object.entries(saved.answers).filter(([id, a]) => known.has(id) && allowed.has(a?.verdict)));
    return { ...blank(), name: String(saved.name || ''), started: Boolean(saved.started), at: Math.min(items.length, Math.max(0, Number(saved.at) || 0)), answers };
  } catch { return blank(); }
}
let held = recall(), saving = true;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(held)); saving = true; } catch { saving = false; }
}
const done = () => Object.keys(held.answers).length;
function turn(at) { held.at = at; save(); draw(); }
function put(...parts) { main.replaceChildren(...parts.filter(Boolean)); scrollTo({ top: 0, behavior: 'instant' }); main.focus({ preventScroll: true }); }
const button = (text, act, className = 'button') => el('button', { type: 'button', className, onclick: act }, text);

/* ---------- Before ---------- */
function welcome() {
  const name = el('input', { type: 'text', autocomplete: 'name', value: held.name });
  name.oninput = () => { held.name = name.value; save(); };
  const begun = done() > 0;
  put(el('h1', {}, 'Do these verses echo each other?'),
    el('div', { className: 'intro' },
      el('p', {}, `A computer compared the Greek New Testament with the Greek Old Testament and picked out pairs that a public list of cross references doesn’t have. No scholar has judged them yet. This is a set of ${items.length}, for someone who reads Greek and knows the field.`),
      el('ol', {},
        el('li', {}, 'Read each pair in Greek and English. The rarer Greek words they share are underlined.'),
        el('li', {}, 'Say what you think, and where it has been noted before if you know.'),
        el('li', {}, 'Then you’ll see how the computer ranked the pair and what a search of commentaries turned up.')),
      el('p', {}, `The first ${batch.first} matter most. ${['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][batch.controls]} of the pairs were drawn at random, as a check. You can stop at any time and come back on the same device.`),
      el('label', { className: 'field' }, el('span', {}, 'Your name ', el('small', {}, '(optional, so you can be credited)')), name),
      el('div', { className: 'go' }, button(begun ? `Carry on from pair ${Math.min(held.at + 1, items.length)}` : 'Start', () => { held.started = true; turn(Math.min(held.at, items.length - 1)); }),
        begun ? button('See my answers', () => { held.started = true; turn(items.length); }, 'plain') : '')),
    credits());
}
const credits = () => el('p', { className: 'fine' }, batch.attribution);

/* ---------- One pair ---------- */
function verse({ reference, greek, english, note }) {
  return el('section', {}, el('h2', {}, reference), el('p', { className: 'original', lang: 'grc' }, ...marked(greek)), el('p', { className: 'english' }, english), note ? el('small', {}, note) : '');
}
function pair(at) {
  const item = items[at], answer = held.answers[item.id];
  const form = el('form', {});
  const choices = el('div', { className: 'choices' }, ...VERDICTS.map(([value, title, means]) => {
    const input = el('input', { type: 'radio', name: 'verdict', value, checked: answer?.verdict === value, disabled: Boolean(answer) });
    return el('label', {}, input, el('b', {}, title), el('span', {}, means));
  }));
  const field = (label, hint, key) => {
    const input = el('textarea', { rows: 2, value: answer?.[key] ?? '', readOnly: Boolean(answer), name: key });
    return el('label', { className: 'field' }, el('span', {}, label, ' ', el('small', {}, hint)), input);
  };
  const submit = el('button', { className: 'button', disabled: true }, 'Save and see what the computer found');
  form.append(el('fieldset', { className: 'verdict' }, el('legend', {}, 'What do you think?'), choices),
    el('div', { className: 'extra' }, field('Has it been noted before?', '(optional) author, work, page', 'noted'), field('Why?', '(optional)', 'rationale')));
  if (!answer) form.append(el('div', { className: 'go' }, submit, button('Skip for now', () => turn(at + 1), 'plain')));
  form.onchange = () => { submit.disabled = !new FormData(form).get('verdict'); };
  form.onsubmit = (event) => {
    event.preventDefault();
    const said = new FormData(form);
    if (!said.get('verdict')) return;
    held.answers[item.id] = { verdict: said.get('verdict'), noted: said.get('noted').trim(), rationale: said.get('rationale').trim() };
    save(); draw(true);
  };
  const words = item.words.length ? el('p', { className: 'glosses' }, 'Shared words: ', ...item.words.flatMap(([lemma, means], k) => [k ? ', ' : '', el('i', { lang: 'grc' }, lemma), means ? ` (${gloss(means)})` : ''])) : '';
  put(el('div', { className: 'along' }, `Pair ${at + 1} of ${items.length}`, el('progress', { max: items.length, value: done(), ariaLabel: 'Pairs answered' }), `${done()} answered`),
    el('div', { className: 'sides' }, verse(item.source), verse(item.target)), words, form, answer ? told(item, at) : '',
    el('div', { className: 'go' }, at ? button('Previous pair', () => turn(at - 1), 'plain') : '', button('My answers', () => turn(items.length), 'plain')));
  return form;
}
function told(item, at) {
  const { reveal } = item;
  const parts = reveal.type === 'random_pair'
    ? [el('p', {}, `This pair was drawn at random, from verses that share at least two of the less common Greek words. For ${item.source.reference} the computer ranked it ${place(reveal.place)} of ${batch.verses.toLocaleString('en-US')} verses.`)]
    : [el('p', {}, el('b', {}, leading(reveal.title)), reveal.note), el('p', {}, el('b', {}, 'Already known? '), reveal.noticed), el('p', {}, `For ${item.source.reference} the computer ranked it ${place(reveal.place)} of ${batch.verses.toLocaleString('en-US')} verses, and ${place(reveal.place_without_english)} with the English comparison left out.`)];
  const next = items.findIndex((other, k) => k > at && !held.answers[other.id]);
  return el('section', { className: 'told', tabIndex: -1 }, el('h2', {}, 'What the computer made of it'), ...parts,
    el('div', { className: 'go' }, button(next < 0 ? 'See my answers' : 'Next pair', () => turn(next < 0 ? items.length : next))));
}

/* ---------- After ---------- */
function result() {
  return {
    schema_version: 'echoes-review-export-v1', batch_id: batch.batch_id, is_sample: false, attribution: batch.attribution, reviewer_name: held.name.trim(),
    judgments: items.filter((item) => held.answers[item.id]).map((item) => ({ item_id: item.id, source_reference: item.source.reference, target_reference: item.target.reference, reviewer: 'Reviewer A', confidence: null, ...held.answers[item.id] })),
    disagreements: [],
  };
}
function inWords() {
  const lines = items.flatMap((item, k) => {
    const a = held.answers[item.id];
    return a ? [`${k + 1}. ${item.source.reference} and ${item.target.reference}: ${short(a.verdict)}${a.noted ? `. Noted: ${a.noted}` : ''}${a.rationale ? `. ${a.rationale}` : ''}`] : [];
  });
  return [`Project Echoes review${held.name.trim() ? ` by ${held.name.trim()}` : ''}, ${done()} of ${items.length} pairs`, '', ...lines].join('\n');
}
function finish() {
  const list = el('ol', { className: 'answers' }, ...items.map((item, k) => {
    const a = held.answers[item.id];
    return el('li', {}, button(`${item.source.reference} and ${item.target.reference}`, () => turn(k), ''), el('span', {}, a ? short(a.verdict) : 'Not answered'));
  }));
  const download = button('Download my answers', () => {
    const file = URL.createObjectURL(new Blob([`${JSON.stringify(result(), null, 2)}\n`], { type: 'application/json' }));
    el('a', { href: file, download: 'project-echoes-review.json' }).click();
    setTimeout(() => URL.revokeObjectURL(file), 1000);
  });
  download.disabled = !done();
  put(el('h1', {}, done() === items.length ? 'That’s all of them. Thank you.' : `${done()} of ${items.length} answered`),
    el('div', { className: 'intro' },
      el('p', {}, 'Your answers are only on this device. To share them, download the file or copy them as text, and send them to Greg Oyan at ', el('a', { href: `mailto:${MAIL}?subject=${encodeURIComponent('Project Echoes review')}` }, MAIL), '.'),
      saving ? '' : el('p', {}, 'This browser isn’t keeping your answers, so save them before you close the page.'),
      el('div', { className: 'go' }, download, done() ? (() => { const copy = copier('Copy as text', inWords); copy.className = 'plain'; return copy; })() : '', button('Back to the pairs', () => { const next = items.findIndex((item) => !held.answers[item.id]); turn(next < 0 ? 0 : next); }, 'plain'))),
    list, credits());
}

function draw(answered) {
  if (!held.started) return welcome();
  if (held.at >= items.length) return finish();
  pair(held.at);
  if (answered) { const box = $('.told'); box.scrollIntoView({ block: 'nearest' }); box.focus({ preventScroll: true }); }
}
// Coming back always starts at the welcome page, which says where you left off.
held.started = false;
draw();
document.documentElement.classList.add('ready');
