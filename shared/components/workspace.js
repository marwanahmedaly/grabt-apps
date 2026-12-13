// The pharmacy workspace (owner, 12 Dec 2026, plan PLAN-merge-20261212.md): signing up as Pharmacy opens the same screens with pharmacy sample data.
// The sample data is one set; here its products, categories, units, batch numbers and suppliers are renamed to pharmacy ones, so that every list,
// record and total stays linked exactly as before. Applied where sample data is first made, never to what a person typed afterwards.
const KEY = 'grabt.demo.settings.v1';
export const inPharmacy = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null')?.business?.workspace === 'pharmacy'; } catch (e) { return false; } };

// Words replaced wherever they stand in a text.
const WORDS = {
  'Bakery shelf': 'Baby care shelf', 'bakery shelf': 'baby care shelf', 'Fruit and yogurt': 'Winter wellness', 'yogurt shelf': 'syrup shelf',
  'Fresh yogurt': 'Panadol Extra 500 mg', 'Fresh milk': 'Prospan cough syrup', Bananas: 'Augmentin 1 g', Oranges: 'Mixtard 30 insulin', Apples: 'Amoxicillin strips',
  'White bread': 'Pampers size 3', 'Cheddar cheese': 'Zinc tablets', Eggs: 'Omeprazole 20 mg', Pasta: 'Omega 3 capsules', Chocolate: 'Cetaphil moisturiser',
  'Orange juice': 'Digital thermometer', 'Sparkling water': 'Blood pressure monitor', 'Greek yogurt': 'Vitamin C 1000 mg',
  'Al Safi Dairy': 'Gulf Pharma Supply', 'Gulf Fresh Produce': 'Najd Health Wholesale', 'Riyadh Bakeries': 'Medline Arabia', 'Sunrise Farms': 'Riyadh Beauty Trading', 'Najd Pantry Supply': 'Tabuk Medical Trading',
};
for (const [from, to] of Object.entries({...WORDS})) if (!from.includes(' ')) WORDS[from.toLowerCase()] = to;
const BATCHES = {YOG: 'PAN', MIL: 'PRO', MLK: 'PRS', BAN: 'AUG', ORA: 'MIX', APP: 'AMX', BRD: 'PMP', CHE: 'ZNC', EGG: 'OMP', PAS: 'OMG', CHO: 'CET'};
// Whole values only.
const CATEGORIES = {Dairy: 'Over the counter', Produce: 'Prescription', Bakery: 'Baby care', Pantry: 'Supplements', Sweets: 'Cosmetics', Drinks: 'Medical supplies'};
const UNITS = {Cup: 'Box', Loaf: 'Pack', Kilogram: 'Strip', Piece: 'Tube', Bag: 'Box'};

const words = new RegExp(`\\b(${Object.keys(WORDS).sort((a, b) => b.length - a.length).join('|')})\\b`, 'g');
const batches = new RegExp(`\\b(${Object.keys(BATCHES).join('|')})-(?=\\d)`, 'g');
const text = s => CATEGORIES[s] || s.replace(words, w => WORDS[w]).replace(batches, (_, p) => BATCHES[p] + '-');

// A pharmacy product's picture: a plain drawn pack of its kind (box, bottle, tube, strip pack, bag or device), with no brand artwork.
const SHAPES = {
  box: '<rect x="14" y="22" width="68" height="52" rx="4" fill="#fff" stroke="#8a8178" stroke-width="2"/><rect x="14" y="36" width="68" height="16" fill="TINT"/>',
  bottle: '<rect x="38" y="10" width="20" height="12" rx="2" fill="#8a8178"/><rect x="28" y="22" width="40" height="64" rx="10" fill="#fff" stroke="#8a8178" stroke-width="2"/><rect x="28" y="42" width="40" height="24" fill="TINT"/>',
  tube: '<path d="M32 16h32l-6 56H38z" fill="#fff" stroke="#8a8178" stroke-width="2"/><rect x="38" y="72" width="20" height="14" rx="2" fill="#8a8178"/><path d="M34 34h28l-2 18H36z" fill="TINT"/>',
  pen: '<g transform="rotate(35 48 48)"><rect x="40" y="10" width="16" height="66" rx="6" fill="#fff" stroke="#8a8178" stroke-width="2"/><rect x="40" y="32" width="16" height="20" fill="TINT"/><rect x="45" y="76" width="6" height="12" fill="#8a8178"/></g>',
  bag: '<path d="M20 24h56l-4 60H24z" fill="#fff" stroke="#8a8178" stroke-width="2"/><path d="M36 24c0-16 24-16 24 0" fill="none" stroke="#8a8178" stroke-width="2"/><rect x="30" y="44" width="36" height="22" rx="11" fill="TINT"/>',
  device: '<rect x="20" y="24" width="56" height="48" rx="10" fill="#fff" stroke="#8a8178" stroke-width="2"/><rect x="30" y="34" width="36" height="18" rx="3" fill="TINT"/><circle cx="48" cy="62" r="4" fill="#8a8178"/>',
};
const KIND = [[/syrup|vitamin|omega/i, 'bottle'], [/insulin/i, 'pen'], [/pampers|diaper/i, 'bag'], [/moisturiser|cream|gel/i, 'tube'], [/thermometer|monitor/i, 'device']];
const TINTS = ['#f6c9a5', '#e9dfc7', '#cfd9c3', '#e8cfc6'];
export function drawnPack(name) {
  const kind = (KIND.find(([re]) => re.test(name)) || [null, 'box'])[1];
  const tint = TINTS[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % TINTS.length];
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><rect width="96" height="96" fill="#f7f4ef"/>${SHAPES[kind].replace('TINT', tint)}</svg>`);
}

function walk(node, key) {
  if (typeof node === 'string') return key === 'image' ? '' : key === 'unit' ? UNITS[node] || node : text(node);
  if (Array.isArray(node)) return node.map(x => walk(x, key));
  if (node && typeof node === 'object') {
    const out = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v, k)]));
    if (node.image && typeof out.name === 'string') out.image = drawnPack(out.name);
    return out;
  }
  return node;
}
export const skin = data => (inPharmacy() ? walk(data) : data);

// A new business starts from its own sample: what the tab kept for the business before is made again on the next page.
const KEPT = [KEY, 'grabt.demo.actor', 'grabt.demo.signup-phone', 'grabt.demo.signup-draft'];
export function startSample() {
  try { for (const k of Object.keys(sessionStorage)) if (k.startsWith('grabt.demo.') && !KEPT.includes(k) && !k.startsWith('grabt.demo.brain')) sessionStorage.removeItem(k); } catch (e) { /* no storage */ }
}
