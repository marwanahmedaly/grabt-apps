// The shop's language (17 Dec 2026, on the owner's instruction: the shop must work in Arabic, right to left).
// English is the base copy (fixtures/shop-copy.json). Arabic is a parallel file with the same keys (fixtures/shop-copy-ar.json); a key the Arabic file
// does not have falls back to English, so a missing word never leaves a hole. The choice is kept for the browser (localStorage) and can be set by
// the lang parameter (lang=ar or lang=en), which the Settings screen and the tests use. Digits stay Western (0 to 9), as the shop's prices, codes and
// times are written in Saudi retail; the currency symbol moves after the figures (ر.س).

const KEY = 'grabt-shop-lang';
export const LANGS = ['en', 'ar'];

export function shopLang(params = new URLSearchParams(location.search)) {
  const asked = params.get('lang');
  if (LANGS.includes(asked)) { try { localStorage.setItem(KEY, asked); } catch (e) { /* private mode: the choice lasts for this page only */ } return asked; }
  try { const kept = localStorage.getItem(KEY); if (LANGS.includes(kept)) return kept; } catch (e) { /* no storage */ }
  return 'en';
}

// Puts the language on the page: lang and dir on the document (the shell does this once, so no HTML file is edited by hand), and the Arabic font.
export function applyLang(lang) {
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  if (lang === 'ar' && !document.getElementById('shop-font-ar')) {
    const link = document.createElement('link');
    link.id = 'shop-font-ar'; link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap';
    document.head.append(link);
  }
}

// English text with the Arabic text laid over it, key by key. Arrays and strings are replaced whole.
export function mergeCopy(base, over) {
  if (over === undefined || over === null) return base;
  if (typeof base !== 'object' || base === null || Array.isArray(base)) return over;
  const out = {...base};
  for (const key of Object.keys(over)) out[key] = key in base ? mergeCopy(base[key], over[key]) : over[key];
  return out;
}

// Dates, durations and units are written in the data and in code as English text ("18 Oct 2026", "25 min", "500 g"). In Arabic the screen is localised once it is drawn: the months, the
// time units and the weights are swapped in the text nodes (never the markup), so every screen gets it without each one being edited. Digits stay 0 to 9. Product and store names are
// catalogue data and stay as written.
const MONTHS_AR = {Jan: 'يناير', Feb: 'فبراير', Mar: 'مارس', Apr: 'أبريل', May: 'مايو', Jun: 'يونيو', Jul: 'يوليو', Aug: 'أغسطس', Sep: 'سبتمبر', Oct: 'أكتوبر', Nov: 'نوفمبر', Dec: 'ديسمبر'};
const RULES_AR = [
  [/\b(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, (m, d, mon) => `${d} ${MONTHS_AR[mon]}`],
  [/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{1,2})\b/g, (m, mon, d) => `${d} ${MONTHS_AR[mon]}`],
  [/(\d+) days\b/g, '$1 يومًا'], [/(\d+) day\b/g, '$1 يوم'],
  [/(\d+) h\b/g, '$1 س'], [/(\d+)\s?min\b/g, '$1 د'],
  [/(\d+(?:\.\d+)?) ?kg\b/g, '$1 كجم'], [/(\d+(?:\.\d+)?) ?g\b/g, '$1 جم'], [/(\d+(?:\.\d+)?) ?km\b/g, '$1 كم'], [/(\d+) ?m\b/g, '$1 م'],
  [/\b(\d+(?:\.\d+)?) ?L\b/g, '$1 لتر'], [/\b(\d+) ?ml\b/g, '$1 مل'],
  [/\bMorning\b/g, 'صباحًا'], [/\bEvening\b/g, 'مساءً'], [/\bAfternoon\b/g, 'ظهرًا'],
  [/\bbranch\b/g, 'فرع'], [/\b(\d+) left\b/g, 'متبقي $1'],
];
export function localiseDom(root, lang) {
  if (lang !== 'ar' || !root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => (n.parentElement && /^(SCRIPT|STYLE)$/.test(n.parentElement.tagName) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)});
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const n of nodes) {
    let t = n.nodeValue;
    for (const [re, to] of RULES_AR) t = t.replace(re, to);
    if (t !== n.nodeValue) n.nodeValue = t;
  }
}
