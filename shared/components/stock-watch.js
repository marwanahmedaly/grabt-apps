// Alerts and stock intelligence (owner, 12 Dec 2026, packages 2, 10 and 5), worked out from the saved stores. Nothing is typed: low stock comes
// from Inventory against the reorder points, a spike from Sales, and a branch's expiry ratio from its write-offs, offer sales and returns.
import {peekDemoAt} from './demo-data.js';
import {pointOf, saleableOf, needOf} from './purchasing-data.js';
import {allSales, peekSalesAt} from './sales-data.js';
import {addDays, TODAY_ISO} from './team-data.js';
import {stockRules} from './settings-data.js';
import {activeBranches, loadOrg} from './org-data.js';

// ---------- low stock ----------
export function lowStock(P, demo, products) {
  const when = stockRules().when;
  return products.filter(p => !p.archived).map(p => ({product: p, left: saleableOf(demo, p.code), point: pointOf(P, p.code), target: needOf(P, demo, p.code).target}))
    .filter(x => x.target > 0 && (x.left === 0 || (when === 'reorder' && x.point > 0 && x.left <= x.point)));
}

// ---------- selling faster than usual ----------
export function soldIn(S, product, days, until = TODAY_ISO) {
  const from = addDays(until, -days + 1);
  let n = 0;
  for (const s of allSales(S)) if (s.date >= from && s.date <= until) for (const l of s.lines) if (l.product === product) n += l.qty;
  for (const r of S.returns || []) if (r.date >= from && r.date <= until) for (const l of r.lines) if (l.product === product) n -= l.qty;
  return Math.max(0, n);
}
export function spikes(S, codes) {
  const {factor, days, usual} = stockRules(), rows = [];
  for (const product of codes) {
    const now = soldIn(S, product, days) / days, before = soldIn(S, product, usual, addDays(TODAY_ISO, -days)) / usual;
    if (before > 0 && now * days >= 3 && now >= before * factor) rows.push({product, now, before, days, times: now / before});
  }
  return rows.sort((a, b) => b.times - a.times);
}

// ---------- how much near-date stock each place saved ----------
// The sample's history: August and September as they closed, and October up to the 9th, before the tab's records begin. [saved, written off], SAR at cost.
// What happens after that comes from the records: offer sales and supplier returns count as saved, expired write-offs as lost.
const CLOSED = {
  'BR-001': {October: [640, 120], September: [1540, 360], August: [1650, 420]},
  'BR-002': {October: [330, 180], September: [970, 410], August: [960, 450]},
  'BR-003': {October: [260, 290], September: [800, 470], August: [765, 470]},
  'WH-001': {October: [310, 30], September: [700, 60], August: [640, 80]},
  'WH-002': {October: [180, 110], September: [380, 190], August: [350, 200]},
};
const sum = list => list.reduce((n, x) => n + x, 0);
export const ratioOf = m => (m.saved + m.lost > 0 ? Math.round((m.saved / (m.saved + m.lost)) * 100) : null);
const round = n => Math.round(n * 100) / 100;
const month = (name, saved, lost, onShelf = 0) => ({month: name, saved: round(saved), lost: round(lost), near: round(saved + lost + onShelf)});
function october(id) {
  const demo = peekDemoAt(id), S = peekSalesAt(id), stock = (demo && demo.stock) || [];
  const rows = ((demo && demo.writeoffs) || []).filter(w => w.status === 'posted' && /expired/i.test(`${w.condition} ${w.reason}`));
  const cost = Object.fromEntries(stock.map(b => [b.productCode, Number(b.cost) || 0]));
  let offers = 0;
  if (S) for (const s of allSales(S)) if (s.date >= '2026-10-10' && s.date <= TODAY_ISO) for (const l of s.lines) if (l.off) offers += l.qty * (cost[l.product] || 0);
  const onShelf = sum(stock.filter(b => b.status === 'Expiring soon' && b.onHand > 0).map(b => b.onHand * (Number(b.cost) || 0)));
  const [saved, lost] = (CLOSED[id] || {}).October || [0, 0];
  return {...month('October', saved + offers, lost + sum(rows.map(w => w.value)), onShelf), rows};
}
export function branchScores() {
  return activeBranches(loadOrg()).map(p => {
    const now = october(p.id), past = ['September', 'August'].filter(m => CLOSED[p.id]).map(m => month(m, ...CLOSED[p.id][m]));
    const months = [now, ...past], ratio = ratioOf(now), last = past[0] ? ratioOf(past[0]) : null;
    return {id: p.id, name: p.name, manager: p.manager || '', months, ratio, change: ratio === null || last === null ? null : ratio - last, lost: now.lost};
  }).filter(b => b.ratio !== null).sort((a, b) => b.ratio - a.ratio);
}
export const BRANCH_GOOD = 70, BRANCH_POOR = 60;
export const gradeOf = ratio => (ratio >= BRANCH_GOOD ? ['success', 'Good'] : ratio < BRANCH_POOR ? ['danger', 'Poor'] : ['warning', 'Fair']);
