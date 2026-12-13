// Catalog price store: the regular price, selling unit, pack size and archive state of each product, with the price history.
// Seeded from fixtures/catalog.json, kept in this browser tab (sessionStorage) like the inventory store, so a price saved on the
// product page shows on the product list, the Pricing pages and the bulk change. A fresh tab starts from the seed.
// Example data only; the clock is the demo clock (18 Oct 2026). The cost of a product is read from its stock, never typed here.
import {loadJson} from './data.js';
import {beforeVat} from './vat.js';
import {unitNames} from './alert-days.js';
import {loadDemo, saveDemo, TODAY, CURRENT_USER, isoOf, showDate, daysUntil, available} from './demo-data.js';

const KEY = 'grabt.demo.catalog.v2';
export const TODAY_ISO = isoOf(TODAY.day, TODAY.month);
// The units of this business (its type, or the ones a Custom business chose).
export const SELLING_UNITS = unitNames();
const COUNTED = u => u !== 'Kilogram';
export const isCounted = COUNTED;
// Plural of a selling unit for sentences (loaf, loaves).
export const plural = u => ({Loaf: 'Loaves', Box: 'Boxes', Each: 'Units'}[u] || u + 's');

let cache = null;
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const write = s => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* the state lives for this page only */ } };

function seed(cat) {
  const products = {};
  for (const p of cat.products) {
    const history = [{id: 1, date: '2026-09-01', price: p.price, from: null, by: CURRENT_USER.name, reason: 'Opening price'}];
    if (p.code === 'P-001') { history[0].price = '4.50'; history.push({id: 2, date: '2026-10-02', price: '5.00', from: '4.50', by: CURRENT_USER.name, reason: 'Supplier cost increase'}); }
    if (p.code === 'P-002') { history[0].price = '6.00'; history.push({id: 2, date: '2026-09-20', price: '6.50', from: '6.00', by: 'Rana Adel', reason: 'Supplier cost increase'}); }
    products[p.code] = {price: p.price, unit: p.unit, perCase: p.unit === 'Kilogram' ? 0 : 12, archived: !!p.archived, history, seq: history.length};
  }
  return {products};
}

export function loadPricing() {
  if (cache) return Promise.resolve(cache);
  const saved = read();
  if (saved) { cache = saved; return Promise.resolve(cache); }
  return loadJson('catalog.json').then(cat => { cache = seed(cat); write(cache); return cache; });
}
export const peekPricing = () => cache || read();
export const savePricing = (s = cache) => { cache = s; write(s); return s; };
export function resetPricing() { cache = null; try { sessionStorage.removeItem(KEY); } catch (e) { /* nothing to clear */ } }

export const money = n => 'SAR ' + Number(n).toFixed(2);
export const MONEY = /^\d{1,6}(\.\d{1,2})?$/;

// Entries in force today, and the entries that wait for a later date.
export const inForce = rec => rec.history.filter(h => !h.cancelled && h.date <= TODAY_ISO);
export const scheduled = rec => rec.history.filter(h => !h.cancelled && h.date > TODAY_ISO);
// The price in force today: the latest entry that has started.
export function currentPrice(rec) {
  const live = inForce(rec).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
  return live.length ? live[live.length - 1].price : rec.price;
}
// The catalog row with the stored price, unit and archive state applied (for the list and the pages).
export function applyStored(state, p) {
  const rec = state.products[p.code];
  return rec ? {...p, ...(rec.identity || {}), edited: !!rec.identity, price: currentPrice(rec), unit: rec.unit, archived: rec.archived} : p;
}
// Saves the name, barcode and category of a product. A new name is carried to the stock lines and records that show it, so every list agrees.
// image: left out, the product keeps its photo; '' takes it away.
export function setIdentity(state, code, {name, barcode, category, image}, demo = null, oldName = '') {
  const rec = state.products[code];
  if (!rec) return false;
  const picture = image === undefined ? rec.identity?.image : image;
  rec.identity = {name, barcode: barcode || null, category, ...(picture === undefined ? {} : {image: picture})};
  savePricing(state);
  if (demo && oldName && oldName !== name) {
    for (const key of ['stock', 'tasks', 'holds', 'moves', 'warehouse', 'transfers', 'refills', 'writeoffs', 'recalls']) {
      for (const item of demo[key] || []) if (item.product === oldName) item.product = name;
    }
    for (const c of demo.counts || []) for (const l of c.lines || []) if (l.product === oldName) l.product = name;
    for (const b of demo.stock) if (b.productCode === code) b.category = category;
    saveDemo(demo);
  }
  return true;
}

// The cost shown against a price: the cost of the saleable batch that expires first (not expired, not held out), or null when
// the product has no such stock. A missing cost is never treated as zero.
// The stock line the cost is read from, or null.
export function costLine(demo, code) {
  const lines = demo.stock.filter(b => b.productCode === code && available(b) > 0 && (!b.iso || daysUntil(b.iso) >= 0) && b.cost !== '' && b.cost != null)
    .sort((a, b) => (a.iso || '9999').localeCompare(b.iso || '9999'));
  return lines.length ? lines[0] : null;
}
// The cost of a product: the batch that sells first, else the cost kept on the product itself (set when it is added or edited), else null.
// New batches take this cost, so receiving stock never asks for it again.
export function costOf(demo, code) {
  const line = costLine(demo, code);
  if (line) return Number(line.cost);
  const rec = cache && cache.products[code];
  return rec && rec.cost != null && rec.cost !== '' ? Number(rec.cost) : null;
}
export const unitsOnHand = (demo, code) => demo.stock.filter(b => b.productCode === code).reduce((n, b) => n + b.onHand, 0);
// The margin on what is left of a price once its VAT is taken out.
export const marginPct = (cost, price) => (cost === null || !price ? null : Math.round(((beforeVat(price) - cost) / beforeVat(price)) * 1000) / 10);

// Records a regular price change. effective is an ISO date (today or later). Returns the history entry, or null when nothing changes
// (same price, or the same entry was already saved: n is the history length the form was opened on).
// cost (optional, with demo): a new cost for the batch that sells first. The cost is a fact, so it updates that batch at once, whatever the start date.
export function changePrice(state, code, {price, effective, reason, n = null, bulk = '', cost = null, demo = null}) {
  const rec = state.products[code];
  if (!rec || (n !== null && rec.history.length !== Number(n))) return null;
  const to = Number(price).toFixed(2);
  const line = demo ? costLine(demo, code) : null;
  const shown = demo ? costOf(demo, code) : null;
  const costFrom = shown === null ? null : shown.toFixed(2);
  const costTo = demo && cost !== null && cost !== '' ? Number(cost).toFixed(2) : null;
  const costChanged = costTo !== null && costFrom !== costTo;
  if (to === currentPrice(rec) && effective <= TODAY_ISO && !costChanged) return null;
  rec.seq += 1;
  const entry = {id: rec.seq, date: effective, price: to, from: currentPrice(rec), by: CURRENT_USER.name, reason, ...(bulk ? {bulk} : {}),
    ...(costChanged ? {cost: costTo, costFrom, batch: line ? line.code : ''} : {})};
  if (costChanged) {
    rec.cost = costTo;
    if (line) { demo.stock.filter(b => b.code === line.code).forEach(b => { b.cost = costTo; }); saveDemo(demo); }
  }
  rec.history.push(entry);
  if (effective <= TODAY_ISO) rec.price = to;
  savePricing(state);
  return entry;
}
export function cancelScheduled(state, code, id) {
  const rec = state.products[code];
  const e = rec && rec.history.find(h => h.id === Number(id) && !h.cancelled && h.date > TODAY_ISO);
  if (!e) return false;
  e.cancelled = true;
  savePricing(state);
  return true;
}

// Selling unit and pack size. Counted units cannot become weight (or the reverse) while the product has stock: counted quantities
// are never reinterpreted (the migration guard of flow 28). Returns {ok, error}.
export function unitProblem(state, demo, code, {unit, perCase}) {
  const rec = state.products[code];
  if (!rec) return 'This product is not in the catalog.';
  if (!SELLING_UNITS.includes(unit)) return 'Choose a selling unit.';
  if (isCounted(unit) !== isCounted(rec.unit) && unitsOnHand(demo, code) > 0) {
    return isCounted(rec.unit)
      ? `${unitsOnHand(demo, code)} units are in stock, counted as ${rec.unit.toLowerCase()}s. Counted stock cannot become weight. Use a stock unit review or a new product.`
      : `${unitsOnHand(demo, code)} units are in stock, weighed in kilograms. Stock sold by weight cannot become counted units. Use a stock unit review or a new product.`;
  }
  if (isCounted(unit) && !/^[1-9]\d{0,3}$/.test(String(perCase))) return `Enter a whole number of ${unit.toLowerCase()}s in one case, such as 12.`;
  return '';
}
export function changeUnits(state, code, {unit, perCase, n = null}) {
  const rec = state.products[code];
  if (!rec || (n !== null && rec.unit + '|' + rec.perCase !== n)) return false;
  rec.unit = unit;
  rec.perCase = isCounted(unit) ? Number(perCase) : 0;
  savePricing(state);
  return true;
}
export const unitsKey = rec => rec.unit + '|' + rec.perCase;

export function setArchived(state, code, archived) {
  const rec = state.products[code];
  if (!rec || rec.archived === archived) return false;
  rec.archived = archived;
  savePricing(state);
  return true;
}

export const loadAll = () => Promise.all([loadPricing(), loadDemo()]);
export {showDate};

// ---- Products added by the user (Add product): kept here with the same record as the catalog products ----
// The catalog rows: products added in this tab first (newest first), then the seeded catalog.
export const catalogOf = (state, products) => [...(state.added || []).slice().reverse(), ...products];
// The next product code: one above the highest code in the catalog, the added products and the fixture's example new product (P-011).
export function nextCode(state, products) {
  const nums = [...products.map(x => x.code), ...(state.added || []).map(x => x.code), 'P-011'].map(c => parseInt(String(c).slice(2), 10) || 0);
  return 'P-' + String(Math.max(...nums) + 1).padStart(3, '0');
}
export function addProduct(state, products, {name, barcode, category, price, cost, unit, perCase, image = ''}) {
  const code = nextCode(state, products);
  const row = {code, name, barcode: barcode || null, category, batches: 0, onHand: 0, price: Number(price).toFixed(2), unit, supplier: null, image};
  state.added = [...(state.added || []), row];
  state.products[code] = {price: row.price, unit, perCase: isCounted(unit) ? Number(perCase) : 0, archived: false, cost: Number(cost).toFixed(2), seq: 1,
    history: [{id: 1, date: TODAY_ISO, price: row.price, from: null, by: CURRENT_USER.name, reason: 'Opening price'}]};
  savePricing(state);
  return row;
}
