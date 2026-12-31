/* Reading what people type: "Rom 9:33", "1 cor 13", "Song of Songs 2.1", "ps 23 v 4". */

// Short forms that aren't simply the start of the name, or that would be ambiguous.
const SHORT = {
  GEN: 'gn', EXO: 'ex exod', LEV: 'lv', NUM: 'nm nb', DEU: 'dt', JOS: 'jos josh', JDG: 'jdg jg jgs', RUT: 'rth ru',
  '1SA': '1sm', '2SA': '2sm', '1KI': '1kgs 1kg', '2KI': '2kgs 2kg', '1CH': '1ch', '2CH': '2ch', EZR: 'ezr', NEH: 'ne',
  EST: 'est', JOB: 'jb', PSA: 'psalm ps pss psa psm', PRO: 'prv pr', ECC: 'eccles qoh qoheleth', SNG: 'songofsongs song sos canticles canticle cant',
  ISA: 'is', JER: 'je jr', LAM: 'la', EZK: 'ezek eze ezk ez', DAN: 'dn da', HOS: 'ho', JOL: 'jl', AMO: 'am', OBA: 'ob', JON: 'jon jnh',
  MIC: 'mi', NAM: 'na', HAB: 'hb', ZEP: 'zp', HAG: 'hg', ZEC: 'zc zech', MAL: 'ml', MAT: 'mt matt', MRK: 'mk mr mrk', LUK: 'lk',
  JHN: 'jn jhn joh jo', ACT: 'ac', ROM: 'rm ro', '1CO': '1co', '2CO': '2co', GAL: 'ga', EPH: 'eph', PHP: 'php phil', COL: 'col',
  '1TH': '1th 1thes', '2TH': '2th 2thes', '1TI': '1tm', '2TI': '2tm', TIT: 'ti', PHM: 'phm phlm philem', HEB: 'he', JAS: 'jas jam jm',
  '1PE': '1pt', '2PE': '2pt', '1JN': '1jn 1jo', '2JN': '2jn 2jo', '3JN': '3jn 3jo', JUD: 'jd', REV: 'rv apocalypse apoc',
};
const FIRST = { first: 1, second: 2, third: 3, i: 1, ii: 2, iii: 3, '1st': 1, '2nd': 2, '3rd': 3 };

export function reader(books) {
  const names = books.map(([code, name]) => [code, name.toLowerCase().replace(/ /g, '')]);
  const exact = new Map();
  for (const [code, name] of names) for (const form of [name, code.toLowerCase(), ...(SHORT[code] || '').split(' ')]) if (form) exact.set(form, code);

  function book(text) {
    const words = text.toLowerCase().replace(/[.,]/g, ' ').trim().split(/\s+/);
    if (words.length > 1 && FIRST[words[0]]) words[0] = FIRST[words[0]];
    const typed = words.join('').replace(/^(\d)(?:st|nd|rd)/, '$1');
    if (exact.has(typed)) return exact.get(typed);
    // "Roman", "Corinth" and the like: the start of a name, if it's long enough to mean one.
    if (typed.replace(/\d/, '').length < 3) return null;
    return names.find(([, name]) => name.startsWith(typed))?.[0] ?? null;
  }

  /* Returns { book, chapter, verse } or, when it isn't a reference, null. */
  return function read(text) {
    const match = text.trim().match(/^((?:[1-3]|i{1,3}|1st|2nd|3rd|first|second|third)?\s*[a-z][a-z .]*?)\.?\s*(?:(?:ch|chapter)\.?\s*)?(\d+)?(?:\s*(?:[:.,]|v|vv|verse|\s)\s*(\d+)[a-f]?)?(?:\s*[-–—]\s*[\d:.]+)?$/i);
    const code = match && book(match[1]);
    if (!code) return null;
    const sizes = books.find(([other]) => other === code)[2];
    let chapter = Number(match[2]) || null, verse = Number(match[3]) || null;
    // "Jude 6" is a verse: the book has one chapter.
    if (sizes.length === 1 && chapter && !verse) [chapter, verse] = [1, chapter];
    return { book: code, chapter, verse };
  };
}
