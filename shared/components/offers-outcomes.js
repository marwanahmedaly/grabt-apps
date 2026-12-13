// What an offer achieved (owner, 25 Nov 2026): read from Sales, never stored. Units sold from the offer's batch since it was approved, at the offer price,
// what was given up against the full price, the margin that was made, and the units that were not wasted. Returns take their units back out.
import {loadSales, isMarketOrder, vatRateOf} from './sales-data.js';
import {OPEN} from './offers-data.js';

export function outcomeOf(o, S = loadSales(), win = null) {
  const out = {units: 0, revenue: 0, fullPrice: 0, given: 0, cost: 0, margin: 0, sales: 0, market: 0, till: 0};
  if (!o.decidedOn || o.status === 'pending' || o.status === 'returned' || o.status === 'rejected') return out;
  const upto = o.endedOn || '9999-12-31';
  const total = S.sales.length;
  const fromMarket = new Set((S.orders || []).filter(x => x.sale && isMarketOrder(x)).map(x => x.sale));
  for (let i = 0; i < total; i++) {
    const sale = S.sales[i], order = total - 1 - i;     // sales are kept newest first; order counts from the oldest
    if (sale.date < o.decidedOn || sale.date > upto || order < (o.sinceSales || 0) || (o.untilSales != null && order >= o.untilSales)) continue;
    if (win && (sale.date < win.from || sale.date > win.to)) continue;
    const market = fromMarket.has(sale.id);
    if (o.till === false && !market) continue;     // a marketplace-only offer takes nothing off at the till
    let counted = false;
    for (const l of sale.lines) {
      const lot = (l.lots || []).filter(x => x.lot === o.batch);
      // A till line counts when the offer came off it: a sale rung up earlier the same day, at the full price, is not a sale on offer.
      if (!lot.length || (!l.priced && !market && !(l.off > 0))) continue;
      const returned = (S.returns || []).filter(r => r.sale === sale.id).reduce((n, r) => n + r.lines.filter(x => x.product === l.product).reduce((m, x) => m + x.qty, 0), 0);
      const keep = 1 - Math.min(1, returned / Math.max(1, l.qty));
      for (const x of lot) {
        // A till line is at the list price and the offer comes off it; a marketplace line is already at the price the customer paid. Both include VAT,
        // so every price is brought to before tax.
        const net = 100 / (100 + vatRateOf(l));
        const q = x.qty * keep, full = (l.priced ? Math.max(o.original, l.price) : l.price) * net, paid = (l.priced ? l.price : l.price * (1 - o.rate / 100)) * net;
        out.units += q; out[market ? 'market' : 'till'] += q; out.fullPrice += q * full; out.revenue += q * paid; out.cost += q * o.cost;
      }
      if (keep > 0) counted = true;
    }
    if (counted) out.sales += 1;
  }
  for (const k of ['units', 'revenue', 'fullPrice', 'cost', 'market']) out[k] = Math.round(out[k]);
  out.till = out.units - out.market;
  out.given = out.fullPrice - out.revenue;
  out.margin = out.revenue - out.cost;
  return out;
}
export const wasteSaved = (o, S) => outcomeOf(o, S).units;
// All the offers that ever took effect, newest first, with their outcome.
export function outcomesOf(O, S = loadSales()) {
  return O.offers.filter(o => !OPEN.includes(o.status) || o.status === 'approved').filter(o => o.status === 'approved' || o.status === 'ended').map(o => ({offer: o, ...outcomeOf(o, S)}));
}
