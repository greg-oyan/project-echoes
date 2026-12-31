/* Small helpers shared by every page. */
export const $ = (selector, root = document) => root.querySelector(selector);
export const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
export const json = (path) => fetch(path).then((r) => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json(); });

/* A Greek capital's breathing mark hangs to its left, so it gets a little room. */
export const roomy = (text) => text.replace(/(^|[ *])(?=[Ἀ-ᾯ])(?=\p{Lu})/gu, '$1\u2009');

/* A dictionary's meaning, cut to its first two senses: "a price, honor" becomes "price, honor". */
export function gloss(meaning) {
  const senses = meaning.replace(/\([^)]*\)/g, '').split(/[;:,]/).map((sense) => sense.trim()).filter(Boolean)
    .map((sense) => sense.replace(/^I am /, 'be ').replace(/^(I|an?|the) /, ''));
  const [first = meaning, second] = [...new Set(senses)];
  return second && first.length + second.length < 26 ? `${first}, ${second}` : first;
}

/* Text whose shared words are wrapped in stars. */
export const marked = (text) => roomy(text).split('*').map((part, k) => (k % 2 ? el('mark', {}, part) : part));

/* A title that runs into the sentence after it: "Five loaves. " but "Why do we fast? " */
export const leading = (title) => `${title}${/[?!]”?$/.test(title) ? '' : '.'} `;

/* A button that copies whatever `read` returns, and says so. */
export function copier(label, read) {
  const button = el('button', { type: 'button' }, label);
  let reset;
  button.onclick = async () => {
    const text = read();
    try { await navigator.clipboard.writeText(text); button.textContent = 'Copied'; }
    catch { button.textContent = text.startsWith('http') ? 'Copy it from the address bar' : 'Your browser didn’t allow it'; }
    clearTimeout(reset); reset = setTimeout(() => { button.textContent = label; }, 2500);
  };
  return button;
}
