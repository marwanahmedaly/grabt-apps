// Loyalty points (owner approved the sample on 10 Dec 2026). A customer earns points on what they pay and spends them in whole steps, at the register and
// in the Grabt shop. The history is kept on the customer record, which the whole business shares, so the balance is the same in every branch.
// An entry: {on, kind: 'earn' | 'spend' | 'back' | 'undo', points (+ or -), ref}. Points that are older than the rule allows lapse by themselves.
import {loyaltyRule} from './settings-data.js';

const TODAY = '2026-10-18';
const plusMonths = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };

// What is left of each earning (the oldest is used first), and what has lapsed.
function lotsOf(c) {
  const rule = loyaltyRule(), lots = [];
  for (const e of [...(c.points || [])].sort((a, b) => a.on.localeCompare(b.on) || b.points - a.points)) {
    if (e.points > 0) { lots.push({on: e.on, left: e.points, until: plusMonths(e.on, rule.months)}); continue; }
    let take = -e.points;
    for (const lot of lots) { if (!take) break; if (lot.until <= e.on) continue; const n = Math.min(take, lot.left); lot.left -= n; take -= n; }
  }
  return lots;
}
export const balanceOf = c => (c ? lotsOf(c).filter(l => l.until > TODAY).reduce((n, l) => n + l.left, 0) : 0);
export const nextLapse = c => lotsOf(c).filter(l => l.until > TODAY && l.left > 0).sort((a, b) => a.until.localeCompare(b.until))[0] || null;
// The history, newest first, with the points that lapsed.
export const historyOf = c => [...(c.points || []), ...lotsOf(c).filter(l => l.until <= TODAY && l.left > 0).map(l => ({on: l.until, kind: 'lapsed', points: -l.left, ref: ''}))]
  .sort((a, b) => b.on.localeCompare(a.on));

export const valueOf = points => Math.floor(points / loyaltyRule().chunk) * loyaltyRule().worth; // halalas
// The most points that can be used on an amount: whole steps, no more than the balance and no more than the amount.
export function usableOn(c, amount) {
  const rule = loyaltyRule();
  return Math.min(Math.floor(balanceOf(c) / rule.chunk), Math.floor(amount / rule.worth)) * rule.chunk;
}
export const earnFor = paid => Math.max(0, Math.floor(paid / (loyaltyRule().per * 100)));
export function addPoints(c, kind, points, ref) {
  if (!c || !points) return;
  c.points = [...(c.points || []), {on: TODAY, kind, points, ref}];
}

// ---------- what the seeded customers hold (the sample sale paid partly with points is added from the sales seed) ----------
export const SEED_POINTS = {
  'C-001': [{on: '2026-07-04', kind: 'earn', points: 210, ref: 'Earlier purchases'}, {on: '2026-10-15', kind: 'undo', points: -4, ref: 'RET-002'}],
  'C-002': [{on: '2025-09-02', kind: 'earn', points: 60, ref: 'Earlier purchases'}, {on: '2026-08-15', kind: 'earn', points: 118, ref: 'Earlier purchases'}, {on: '2026-10-17', kind: 'undo', points: -1, ref: 'RET-005'}],
  'C-003': [{on: '2026-07-20', kind: 'earn', points: 700, ref: 'Earlier purchases'}, {on: '2026-10-12', kind: 'earn', points: 45, ref: 'Earlier purchases'}],
  'C-004': [{on: '2026-09-20', kind: 'earn', points: 96, ref: 'Earlier purchases'}],
  'C-005': [{on: '2026-06-11', kind: 'earn', points: 240, ref: 'Earlier purchases'}],
  'C-050': [{on: '2026-10-05', kind: 'earn', points: 130, ref: 'Earlier purchases'}, {on: '2026-10-08', kind: 'spend', points: -100, ref: 'Shop order'}, {on: '2026-10-09', kind: 'back', points: 100, ref: 'Order cancelled'}],
};
