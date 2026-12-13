// What Stock intelligence can advise beyond its first three queues (owner approved the samples on 10 Dec 2026): moving stock to a branch that has
// less, pausing the ordering of a product that is often written off or sells slowly, and the history of what was done. Everything is worked out
// from the stores; only the pauses are kept, in the Purchasing store.
import {peekDemoAt} from './demo-data.js';
import {rawSaleable} from './sales-data.js';
import {loadOrg, activeBranches} from './org-data.js';
import {HERE} from './place.js';
import {savePurchasing} from './purchasing-data.js';
import {outcomeOf} from './offers-outcomes.js';
import {isLive} from './offers-data.js';
import {nameOf} from './team-data.js';

const TODAY = '2026-10-18';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// "14 Oct 2026" or "2026-10-14" as 2026-10-14.
const iso = text => {
  const m = /^(\d{1,2}) (\w{3}) (\d{4})$/.exec(String(text || ''));
  return m ? `${m[3]}-${String(MONTHS.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : String(text || '').slice(0, 10);
};

// ---------- the other branch that has least of a product ----------
// null when no other branch has fewer than the units that may be wasted here.
export function moveTo(product, atRisk) {
  // Only a branch in the same city: stock close to its date is not sent far.
  const all = activeBranches(loadOrg()), here = all.find(b => b.id === HERE);
  const others = all.filter(b => b.kind === 'Branch' && b.id !== HERE && here && b.city === here.city).map(b => {
    const demo = peekDemoAt(b.id);
    return demo ? {id: b.id, name: b.name, has: rawSaleable(demo, product)} : null;
  }).filter(x => x && x.has < atRisk).sort((a, b) => a.has - b.has);
  return others.length ? {...others[0], units: atRisk - others[0].has} : null;
}

// ---------- written off in the last 30 days, by product ----------
export function writtenOff(demo) {
  const by = new Map();
  for (const w of demo.writeoffs) {
    if (w.status === 'rejected' || w.status === 'cancelled') continue;
    const code = (demo.stock.find(b => b.code === w.batch) || demo.stock.find(b => b.product === w.product) || {}).productCode;
    if (!code) continue;
    const row = by.get(code) || {product: code, name: w.product, units: 0, value: 0};
    row.units += w.qty; row.value += Math.round((Number(w.value) || 0) * 100); // halalas, as every amount shown
    by.set(code, row);
  }
  return [...by.values()].sort((a, b) => b.value - a.value);
}

// ---------- pauses ----------
export const pausesOf = P => P.pauses || (P.pauses = []);
export const pauseOf = (P, product) => pausesOf(P).find(p => p.product === product && !p.resumedOn) || null;
export function pauseOrdering(P, product, by) {
  if (pauseOf(P, product)) return false;
  pausesOf(P).unshift({product, on: TODAY, by: by.name, resumedOn: ''});
  savePurchasing(P);
  return true;
}
export function resumeOrdering(P, product) {
  const p = pauseOf(P, product);
  if (!p) return false;
  p.resumedOn = TODAY;
  savePurchasing(P);
  return true;
}

// ---------- the history of actions ----------
// Each row: {on, by, product (code), name, action, result, saved (SAR recovered), units, state: 'approve'|'active'|'todo'|'done'|'rejected', offer}
export function historyOf({demo, O, S, P, T, products}) {
  const nameFor = code => (products.find(p => p.code === code) || demo.stock.find(b => b.productCode === code) || {}).name || (demo.stock.find(b => b.productCode === code) || {}).product || code;
  const offers = O.offers.map(o => {
    const out = outcomeOf(o, S), live = isLive(o, demo);
    const state = o.status === 'pending' || o.status === 'returned' ? 'approve' : o.status === 'rejected' || o.status === 'withdrawn' ? 'rejected' : live ? 'active' : 'done';
    return {on: iso(o.on), by: o.by, product: o.productCode, name: o.product, action: `${o.rate}% off · ${o.batch}`, result: state === 'approve' ? 'Waiting for approval' : state === 'rejected' ? 'Not put on offer' : `${out.units} sold`,
      saved: out.revenue || 0, units: out.units || 0, state, offer: o.id};
  });
  const tasks = T.tasks.filter(t => t.insight).map(t => ({on: iso(t.createdOn), by: nameOf(T, t.createdBy), product: t.insight, name: nameFor(t.insight), action: `Task: ${t.title.split(' (')[0]}`,
    result: t.status === 'done' ? `Done by ${t.doneBy}` : `Waiting for ${nameOf(T, t.who)}`, saved: 0, units: 0, state: t.status === 'done' ? 'done' : 'todo', task: t.id}));
  const pauses = pausesOf(P).map(p => ({on: p.on, by: p.by, product: p.product, name: nameFor(p.product), action: 'Ordering paused',
    result: p.resumedOn ? `Resumed on ${Number(p.resumedOn.slice(8))} ${MONTHS[Number(p.resumedOn.slice(5, 7)) - 1]}` : 'Left out of replenishment', saved: 0, units: 0, state: p.resumedOn ? 'done' : 'active'}));
  return [...offers, ...tasks, ...pauses].sort((a, b) => b.on.localeCompare(a.on));
}
