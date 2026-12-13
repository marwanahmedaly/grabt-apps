// The waste forecast of one batch (owner, 10 Dec 2026): how much of it may still be there when it expires, from what the product has
// really sold. Sales take the batches that expire first, so a later batch only gets what those leave. Held units cannot sell, so they
// count as left. The real product would use the developer's AI estimate; this is the prototype's plain rule.
import {available, daysUntil} from './demo-data.js';
import {soldBetween, daysBack} from './product-facts.js';

export const SALES_DAYS = 14;
export const MORE_SOLD_PER_PERCENT = 0.012; // each 1% off sells 1.2% more (a prototype assumption)
const SHELVED = b => b.location !== 'Receiving bay';

// null: no forecast for this line (in the receiving bay, expired or nothing left). {why}: no estimate yet ('date' or 'sales').
// Otherwise {units, left, perDay, tone, word, at(rate)}: at(rate) is what would be left with that percentage off.
export function wasteForecast(demo, S, line, offerRate = 0) {
  if (!SHELVED(line) || (line.iso && daysUntil(line.iso) < 0)) return null;
  const lines = demo.stock.filter(b => b.code === line.code && b.onHand > 0 && SHELVED(b));
  const units = lines.reduce((n, b) => n + b.onHand, 0);
  if (!units) return null;
  if (!line.iso) return {why: 'date'};
  const perDay = soldBetween(S, line.productCode, daysBack(SALES_DAYS - 1), daysBack(0)) / SALES_DAYS;
  if (!perDay) return {why: 'sales'};
  const days = iso => Math.max(1, daysUntil(iso));
  // What the batches that expire sooner take first.
  const sooner = demo.stock.filter(b => b.productCode === line.productCode && b.code !== line.code && b.onHand > 0 && SHELVED(b) && b.iso && daysUntil(b.iso) >= 0 &&
    (b.iso < line.iso || (b.iso === line.iso && b.code < line.code))).sort((a, b) => a.iso.localeCompare(b.iso) || a.code.localeCompare(b.code));
  const taken = sooner.reduce((sum, b) => sum + Math.min(available(b), Math.max(0, perDay * days(b.iso) - sum)), 0);
  const free = lines.reduce((n, b) => n + available(b), 0);
  const at = rate => units - Math.round(Math.min(free, Math.max(0, perDay * (1 + rate * MORE_SOLD_PER_PERCENT) * days(line.iso) - taken)));
  const left = at(offerRate);
  const [tone, word] = !left ? ['success', 'Low risk'] : left / units < 0.25 ? ['warning', 'Some risk'] : ['danger', 'High risk'];
  return {units, left, perDay, tone, word, at};
}
