// What the Products list and a product's page both read about one product: its stock, its status word and what it sold.
import {available, daysUntil, isoOf, TODAY} from './demo-data.js';
import {allSales} from './sales-data.js';

export const LOW_AT = 10; // 10 units or fewer is low (a prototype assumption, owner 25 Nov 2026)

export const linesOf = (demo, code) => demo.stock.filter(b => b.productCode === code);
export const onHandOf = (demo, code) => linesOf(demo, code).reduce((n, b) => n + b.onHand, 0);
// [tone, word] for the stock of a product.
export const stockState = n => (n === 0 ? ['danger', 'No stock'] : n <= LOW_AT ? ['warning', 'Low stock'] : ['success', 'In stock']);

// The demo day, n days back, as YYYY-MM-DD.
export function daysBack(n) {
  const [y, m, d] = isoOf(TODAY.day, TODAY.month).split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d - n)).toISOString().slice(0, 10);
}
// Units of a product sold from one day to another (both counted), less what came back in those days. S: the saved sales.
export function soldBetween(S, code, from, to) {
  const inside = x => x.date >= from && x.date <= to;
  const sold = allSales(S).filter(inside).reduce((n, x) => n + x.lines.filter(l => l.product === code).reduce((m, l) => m + l.qty, 0), 0);
  const back = (S.returns || []).filter(inside).reduce((n, x) => n + x.lines.filter(l => l.product === code).reduce((m, l) => m + (l.back || 0), 0), 0);
  return Math.max(0, sold - back);
}
// This week against the week before: {now, before, tone, way, text}. More sold is better for the shop.
export function weekChange(S, code) {
  const now = soldBetween(S, code, daysBack(6), daysBack(0)), before = soldBetween(S, code, daysBack(13), daysBack(7));
  if (now === before) return {now, before, tone: 'plain', way: '', text: now ? 'Same' : 'None'};
  if (!before) return {now, before, tone: 'good', way: 'up', text: 'New'};
  const by = Math.round((now - before) / before * 100);
  return {now, before, tone: by > 0 ? 'good' : by < 0 ? 'bad' : 'plain', way: by > 0 ? 'up' : by < 0 ? 'down' : '', text: by ? `${Math.abs(by)}%` : 'Same'};
}
export const expired = b => !!b.iso && daysUntil(b.iso) < 0;
export const freeOf = b => (expired(b) ? 0 : available(b));
