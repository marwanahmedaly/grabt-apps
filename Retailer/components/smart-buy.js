// The records behind smarter buying (owner, 12 Dec 2026): quote requests (kept with Purchasing), a supplier's price list, and the scanner setting.
import * as PD from './purchasing-data.js';
import * as PR from './pricing-data.js';
import {parseCsv} from './move-data.js';

export const QUOTE_STAGE = {review: ['warning', 'To review'], waiting: ['warning', 'Waiting'], done: ['success', 'Done'], expired: ['danger', 'Expired']};
// The sample: one to review, one still waiting, one that became an order and one that ran out of time.
const sample = () => [
  {id: 'QR-012', asked: '2026-10-17', answerBy: '2026-10-21', by: 'Layla Mansour', lines: [{product: 'P-009', units: 60}, {product: 'P-010', units: 48}], suppliers: ['SUP-004', 'SUP-001', 'SUP-002'],
    answers: {'SUP-004': {'P-009': '4.40', 'P-010': '5.10'}, 'SUP-001': {'P-009': '4.75'}, 'SUP-002': {'P-009': '4.55', 'P-010': '4.95'}}},
  {id: 'QR-011', asked: '2026-10-15', answerBy: '2026-10-19', by: 'Layla Mansour', lines: [{product: 'P-001', units: 120}, {product: 'P-002', units: 96}], suppliers: ['SUP-001', 'SUP-003'], answers: {'SUP-001': {'P-001': '2.45', 'P-002': '1.78'}}},
  {id: 'QR-010', asked: '2026-10-02', answerBy: '2026-10-06', by: 'Layla Mansour', lines: [{product: 'P-004', units: 40}], suppliers: ['SUP-003', 'SUP-004'], answers: {'SUP-003': {'P-004': '2.10'}, 'SUP-004': {'P-004': '2.30'}}, orders: []},
  {id: 'QR-009', asked: '2026-09-25', answerBy: '2026-09-29', by: 'Layla Mansour', lines: [{product: 'P-005', units: 80}], suppliers: ['SUP-002', 'SUP-005'], answers: {}},
];
export function quotesOf(P) {
  if (!P.quotes) {
    P.quotes = sample();
    // The finished request points at a real earlier order.
    P.quotes[2].orders = P.orders.filter(o => o.status === 'received').slice(0, 1).map(o => o.id);
    PD.savePurchasing(P);
  }
  return P.quotes;
}
export const askedOf = q => (q.orders ? 'done' : q.suppliers.every(s => q.answers[s]) ? 'review' : q.answerBy < PD.TODAY_ISO ? (Object.keys(q.answers).length ? 'review' : 'expired') : 'waiting');
export function saveQuote(P, {lines, suppliers, answerBy}, by) {
  const n = Math.max(0, ...quotesOf(P).map(q => Number(q.id.slice(3)))) + 1;
  const q = {id: 'QR-' + String(n).padStart(3, '0'), asked: PD.TODAY_ISO, answerBy, by: by.name, lines, suppliers, answers: {}};
  P.quotes = [q, ...P.quotes]; PD.savePurchasing(P);
  return q;
}
// The lowest price of each product, among those answered.
export const cheapest = q => q.lines.map(l => {
  const offers = q.suppliers.filter(s => (q.answers[s] || {})[l.product]).sort((a, b) => Number(q.answers[a][l.product]) - Number(q.answers[b][l.product]));
  return offers.length ? {product: l.product, units: l.units, supplier: offers[0], price: q.answers[offers[0]][l.product]} : null;
}).filter(Boolean);
// One draft order for each supplier that won a product, at the quoted price, in whole cases.
export function ordersFromQuote(P, q, by) {
  const best = cheapest(q), made = [];
  for (const sup of [...new Set(best.map(b => b.supplier))]) {
    const mine = best.filter(b => b.supplier === sup);
    for (const b of mine) if (!PD.refOf(PD.supplierOf(P, sup), b.product)) PD.saveRef(P, sup, {product: b.product, code: `${q.id}-${b.product}`, perCase: 12, price: (Number(b.price) * 12).toFixed(2)});
    const lines = mine.map(b => ({product: b.product, cases: Math.ceil(b.units / PD.refOf(PD.supplierOf(P, sup), b.product).perCase)}));
    const o = PD.createOrder(P, {supplier: sup, lines, delivery: '2026-10-25', note: `From quotes ${q.id}`}, by, {draft: true});
    for (const l of o.lines) l.price = (Number(mine.find(b => b.product === l.product).price) * l.perCase).toFixed(2);
    made.push(o.id);
  }
  q.orders = made; PD.savePurchasing(P);
  return made;
}

// A supplier's price list (owner, 13 Dec 2026): a CSV file with a barcode or a name, and a buying price. It is saved on the supplier, and the
// owner or a store manager updates buying prices, selling prices or both from it. Selling prices are always typed by the person.
export function readPriceList(name, text) {
  const [head = [], ...body] = parseCsv(text), col = re => head.findIndex(h => re.test(h));
  const code = col(/bar ?code|ean|upc/i), label = col(/name|product|item/i), price = col(/price|cost/i);
  const error = !/\.csv$/i.test(name) ? 'Choose a CSV file. A spreadsheet can be saved as CSV.' : price < 0 ? 'The file has no price column.' : code < 0 && label < 0 ? 'The file has no barcode or name column.' : '';
  const rows = error ? [] : body.map(r => ({code: code < 0 ? '' : r[code] || '', name: label < 0 ? '' : r[label] || '', price: (r[price] || '').replace(/[^0-9.]/g, '')}));
  return {name, rows, error: error || (rows.length ? '' : 'The file has no rows under the column names.')};
}
export const listsOf = sup => (sup && sup.lists) || [];
export const listOf = (sup, id) => listsOf(sup).find(l => l.id === id);
export function saveList(P, supplier, {name, rows, per}, by) {
  const sup = PD.supplierOf(P, supplier);
  const n = Math.max(0, ...P.suppliers.flatMap(x => listsOf(x).map(l => Number(l.id.slice(3))))) + 1;
  const list = {id: 'PL-' + String(n).padStart(3, '0'), name, rows, per, on: PD.TODAY_ISO, by: by.name, applied: null};
  sup.lists = [list, ...listsOf(sup)];
  PD.savePurchasing(P);
  return list;
}
// Each row of a list against the products and this supplier's packs. Prices in the answer are for one unit.
export function listLines(P, pricing, supplier, list, products) {
  const sup = PD.supplierOf(P, supplier), low = v => String(v || '').trim().toLowerCase();
  return list.rows.map((r, i) => {
    const p = products.find(x => (r.code && x.barcode === r.code) || (r.name && low(x.name) === low(r.name)));
    const rec = p && pricing.products[p.code], title = (p && p.name) || r.name || r.code;
    if (!rec || rec.archived) return {i, title, problem: 'Not in your products'};
    const ref = PD.refOf(sup, p.code);
    if (!ref) return {i, title, product: p.code, problem: 'Not from this supplier'};
    const per = list.per === 'pack' ? ref.perCase : 1, next = Number(r.price) / per;
    if (!(next > 0)) return {i, title, product: p.code, problem: 'No price'};
    return {i, title, product: p.code, problem: '', ref, next: next.toFixed(2), was: (Number(ref.price) / ref.perCase).toFixed(2), selling: PR.currentPrice(rec)};
  });
}
// Writes what was chosen: buying prices on the supplier's packs, and the selling prices the person typed.
export function applyList(P, pricing, supplier, list, {buying, sells, effective}, by) {
  const sup = PD.supplierOf(P, supplier), log = [];
  for (const x of buying) {
    PD.saveRef(P, supplier, {product: x.product, code: x.ref.code, perCase: x.ref.perCase, price: (Number(x.next) * x.ref.perCase).toFixed(2)});
    log.push({product: x.product, buyingWas: x.was, buying: x.next});
  }
  let sold = 0;
  for (const x of sells) if (PR.changePrice(pricing, x.product, {price: x.price, effective, reason: `Price list from ${sup.name}`})) sold += 1;
  const what = buying.length && sold ? 'both' : sold ? 'selling' : 'buying';
  const before = list.applied || {bought: 0, sold: 0, log: []};
  const bought = before.bought + buying.length, total = before.sold + sold;
  list.applied = {on: PD.TODAY_ISO, by: by.name, effective: sold ? effective : before.effective || '', bought, sold: total,
    what: bought && total ? 'both' : total ? 'selling' : what, log: [...log, ...before.log.filter(o => !log.some(n => n.product === o.product))]};
  PD.savePurchasing(P);
  return {bought: buying.length, sold};
}
export const LIST_STATE = {buying: ['success', 'Buying prices updated'], selling: ['success', 'Selling prices updated'], both: ['success', 'Buying and selling updated']};
export const listState = l => (l.applied ? LIST_STATE[l.applied.what] : ['info', 'Saved, not used']);

const SCAN = 'grabt.demo.scanner.v1';
export const scannerOf = () => { try { return JSON.parse(sessionStorage.getItem(SCAN) || 'null') || {kind: 'none'}; } catch (e) { return {kind: 'none'}; } };
export const saveScanner = v => { try { sessionStorage.setItem(SCAN, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };
