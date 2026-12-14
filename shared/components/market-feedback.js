// What customers send back to the retailer (owner, 25 Nov 2026): the ratings they give after collecting an order, and the reports they send about one.
// Read from the customer app's own records (components/shop-data.js); nothing is copied. A rating is 1 to 5 stars on an item of a collected order.
import {allOrders, votesOf, voteKey, voteDetail, reportsOf, resolveReport} from './shop-data.js';
import {shopOrderIdOf, shopCodeOf} from './market-data.js';

// The shop's example orders (fixtures/shop-orders.json), given by the page: the ratings of those collected orders count too.
let exampleOrders = [];
export const setExampleOrders = list => { exampleOrders = list || []; };
const examples = () => exampleOrders;
// Ratings of a batch's shop item, counted from this tab's marketplace orders that were collected.
export function ratingOfBatch(batchCode, S) {
  const code = shopCodeOf(batchCode), votes = votesOf();
  let sum = 0, n = 0;
  for (const o of allOrders(examples())) {
    if (o.status !== 'collected') continue;
    for (const l of o.lines) { if (l.code !== code) continue; const key = voteKey(o.id, l.code), v = votes[key]; if (v === 'up' || v === 'down') { sum += voteDetail(key, v).stars; n += 1; } }
  }
  return n ? {average: (sum / n).toFixed(1), count: n, sum} : null;
}
// The reports about marketplace orders (those that became a Sales order), newest first.
export function marketReports(S) {
  const mine = new Set(S.orders.map(shopOrderIdOf).filter(Boolean));
  return reportsOf().filter(r => mine.has(r.order)).reverse();
}
export const handleReport = (id, by, note) => resolveReport(id, by, note);
