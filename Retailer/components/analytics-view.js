// The Analytics page (flow 10), as the approved sample (system/look/ analytics): the period at the top changes every number. Four figures
// against the period before, then sales, best sellers, categories, stock, discounts and the marketplace, each from the saved data.
import {expiringName} from './alert-days.js';
import {isWarehouse} from './place.js';
import {dropdown, esc} from './ui.js';
import {part, wide, panel, panelHead, figures, columns, split, bars, facts, nameCell} from './retail-parts.js';
import {pagedTable, numCell, money as sar} from './list-parts.js';
import {addDays, dayName, dayMonth, sum, salesBetween, returnsBetween, netBetween, moved} from './analytics-facts.js';
import {saleSource, orderOfSale, allSales} from './sales-data.js';
import {groupCodeOf, marketOrders} from './market-data.js';
import {expiryInfo, daysUntil} from './demo-data.js';
import {outcomeOf} from './offers-outcomes.js';
import {TODAY_ISO} from './team-data.js';
import * as F from './finance-data.js';

const money = c => sar(c / 100);
export const PERIODS = {7: {label: 'Last 7 days', against: 'than the 7 days before', bucket: 1}, 30: {label: 'Last 30 days', against: 'than the 30 days before', bucket: 6}};
export const periodOf = params => PERIODS[params.get('period')] ? Number(params.get('period')) : 7;
export const periodPicker = days => dropdown({id: 'period', label: 'Period', param: 'period', options: Object.entries(PERIODS).map(([value, p]) => ({value, label: p.label})), value: String(days), showValue: true}).replace('class="dd ', 'class="dd head-period ');

const channelOf = (S, x) => { const o = orderOfSale(S, x); return x.app ? 'app' : x.channel === 'group' || (o && groupCodeOf(o)) ? 'group' : saleSource(S, x); };
const CHANNELS = [['till', 'Till', 'orange'], ['market', 'Marketplace orders', 'dark'], ['group', 'Group orders', 'tint'], ['order', isWarehouse() ? 'Customer orders' : 'Store orders', 'quiet'], ...(isWarehouse() ? [] : [['app', 'Delivery apps', 'tint']])];
const METHODS = [['card', 'Card', 'orange'], ['cash', 'Cash', 'dark'], ['credit', 'Exchange credit', 'quiet'], ['points', 'Loyalty points', 'tint'], ...(isWarehouse() ? [] : [['app', 'Paid in a delivery app', 'dark']])];

// The period and the one before it, split into the columns of the chart.
function buckets(S, from, days, size) {
  return Array.from({length: Math.ceil(days / size)}, (_, i) => {
    const a = addDays(from, i * size), b = addDays(a, size - 1);
    return {short: size === 1 ? dayName(a, 'short') : dayMonth(a), long: size === 1 ? dayName(a) : `${dayMonth(a)} to ${dayMonth(b)}`,
      values: [Math.max(0, netBetween(S, a, b)), Math.max(0, netBetween(S, addDays(a, -days), addDays(b, -days)))]};
  });
}

export function analyticsBody(data) {
  const {S, demo, f, P, offers, products, days, page, marketOnly, noMarket} = data;
  const p = PERIODS[days], to = TODAY_ISO, from = addDays(to, -days + 1), wasTo = addDays(from, -1), wasFrom = addDays(wasTo, -days + 1);
  const sales = salesBetween(S, from, to), before = salesBetween(S, wasFrom, wasTo);
  const net = netBetween(S, from, to), wasNet = netBetween(S, wasFrom, wasTo);
  const now = F.summary(from, to, f, S, P, demo), then = F.summary(wasFrom, wasTo, f, S, P, demo);
  const margin = x => (x.revenueNet > 0 ? Math.round(x.grossMargin / x.revenueNet * 1000) / 10 : 0);
  const average = (total, n) => (n ? Math.round(total / n) : 0);
  const figure = (name, value, move) => ({name, value, move, note: move.includes('No change') ? p.against.replace('than', 'from') : p.against});
  const product = code => products.find(x => x.code === code) || {name: code, category: '', image: ''};
  const empty = text => `<p class="card-text">${esc(text)}</p>`;

  // Sales: over time, where from, how paid, when.
  const bySource = {}, byMethod = {}, byHour = {};
  for (const s of sales) {
    bySource[channelOf(S, s)] = (bySource[channelOf(S, s)] || 0) + s.total - (s.service || 0);
    // Cash a driver took at the door is cash.
    for (const pay of s.payments || []) { const m = pay.method === 'cod' ? 'cash' : pay.method; byMethod[m] = (byMethod[m] || 0) + pay.amount; }
    const h = Number(String(s.time).slice(0, 2)); byHour[h] = (byHour[h] || 0) + 1;
  }
  // Refunds come off the channel and the way of paying, so each split adds up to the sales above.
  for (const r of returnsBetween(S, from, to)) {
    const s = allSales(S).find(x => x.id === r.sale), at = s ? channelOf(S, s) : 'till';
    bySource[at] = (bySource[at] || 0) - r.amount;
    const card = r.cardRefund || 0, cash = r.cashRefund || 0;
    byMethod.card = (byMethod.card || 0) - card; byMethod.cash = (byMethod.cash || 0) - cash; byMethod.points = (byMethod.points || 0) - (r.pointsRefund || 0);
    byMethod.credit = (byMethod.credit || 0) - (r.amount + (r.service || 0) - card - cash - (r.pointsRefund || 0));
  }
  const hours = Array.from({length: 14}, (_, i) => i + 8).map(h => ({short: String(h), long: `${String(h).padStart(2, '0')}:00 to ${String(h + 1).padStart(2, '0')}:00`, values: [byHour[h] || 0]}));
  const busiest = hours.reduce((best, h, i) => (h.values[0] > hours[best].values[0] ? i : best), 0);
  const parts = (list, values) => list.filter(([key]) => values[key] > 0).map(([key, name, tone]) => ({name, tone, value: values[key], text: money(values[key])}));
  const salesPart = sales.length ? panel(panelHead('Sales over time') + columns({id: 'chart-sales', label: 'Sales, this period and the one before', series: ['This period', 'Before'], total: money(net), totalLabel: `Sales, ${p.label.toLowerCase()}`, format: money, data: buckets(S, from, days, p.bucket)})) +
    `<div class="panel-pair">${panel(panelHead('Where they came from') + split('Sales by channel', parts(CHANNELS, bySource)))}${panel(panelHead('How they paid') + split('Sales by payment', parts(METHODS, byMethod)))}</div>` +
    panel(panelHead('Busiest hours', 'Sales by hour of the day') + columns({id: 'chart-hours', label: 'Sales by hour', total: hours[busiest].long, totalLabel: 'The busiest hour', format: v => `${v} ${v === 1 ? 'sale' : 'sales'}`, strong: busiest, data: hours}))
    : panel(empty('No sales in this period.'));

  // Products and categories: by the value of what was sold.
  const sold = list => list.reduce((m, s) => { for (const l of s.lines) { const r = (m[l.product] = m[l.product] || {units: 0, value: 0}); r.units += l.qty; r.value += l.qty * l.price - (l.off || 0); } return m; }, {});
  const here = sold(sales), earlier = sold(before);
  const sellers = Object.entries(here).sort((a, b) => b[1].value - a[1].value).slice(0, 5);
  const sellerRows = sellers.map(([code, r]) => ({cells: [
    nameCell({title: product(code).name, sub: product(code).category, image: product(code).image || '', route: 'f12.view-product-details', query: {product: code}}),
    numCell(String(r.units)), numCell(money(r.value)), `<div class="qty">${moved(r.units, (earlier[code] || {units: 0}).units)}</div>`]}));
  const categories = Object.entries(Object.entries(here).reduce((m, [code, r]) => { const c = product(code).category || 'Other'; m[c] = (m[c] || 0) + r.value; return m; }, {})).sort((a, b) => b[1] - a[1]);

  // Stock: what it is worth, what is close to its date, what was written off.
  const inStock = demo.stock.filter(b => b.onHand > 0);
  const group = b => { if (!b.iso) return 'none'; if (daysUntil(b.iso) < 0) return 'expired'; return expiryInfo(b.iso, b.category).status === 'Expiring soon' ? 'soon' : 'later'; };
  const ages = inStock.reduce((m, b) => { m[group(b)] = (m[group(b)] || 0) + b.onHand; return m; }, {});
  const units = n => `${n} ${n === 1 ? 'unit' : 'units'}`;
  const expiry = [['soon', expiringName(), 'orange'], ['none', 'No date', 'red'], ['expired', 'Expired', 'dark'], ['later', 'Later', 'quiet']].filter(([k]) => ages[k]).map(([k, name, tone]) => ({name, tone, value: ages[k], text: units(ages[k])}));
  const lossRows = demo.writeoffs.filter(w => w.status === 'posted' && F.postedIso(w) >= from && F.postedIso(w) <= to);
  const reasons = Object.entries(lossRows.reduce((m, w) => { const k = w.condition || w.reason || 'Other'; m[k] = (m[k] || 0) + Math.round(Number(w.value || 0) * 100); return m; }, {})).sort((a, b) => b[1] - a[1]);
  const share = (loss, total) => (total > 0 ? Math.round(loss / total * 1000) / 10 : 0);
  const withMove = (value, move) => `${esc(value)} ${move}`;

  // Discounts: what the approved offers sold.
  const results = offers.offers.filter(o => ['approved', 'ended'].includes(o.status)).map(o => ({o, out: outcomeOf(o, S, {from, to})})).filter(r => r.out.units > 0);
  const total = k => sum(results, r => r.out[k]);
  const byProduct = Object.values(results.reduce((m, r) => { const x = (m[r.o.productCode] = m[r.o.productCode] || {code: r.o.productCode, name: r.o.product, offers: 0, units: 0, revenue: 0, given: 0, margin: 0});
    x.offers += 1; for (const k of ['units', 'revenue', 'given', 'margin']) x[k] += r.out[k]; return m; }, {})).sort((a, b) => b.margin - a.margin);
  const offerRows = byProduct.map(x => ({cells: [nameCell({title: x.name, image: product(x.code).image || '', route: 'f12.view-product-details', query: {product: x.code}}),
    numCell(String(x.offers)), numCell(String(x.units)), numCell(money(x.revenue)), numCell(money(x.given)), numCell(money(x.margin))]}));

  // The marketplace: orders from the shop app.
  const online = list => list.filter(s => ['market', 'group'].includes(channelOf(S, s)));
  const grouped = list => list.filter(s => channelOf(S, s) === 'group');
  const cancelled = (a, b) => marketOrders(S).filter(o => o.status === 'cancelled' && o.cancelledOn >= a && o.cancelledOn <= b).length;
  const onOffer = list => sum(list, s => sum(s.lines.filter(l => l.off > 0), l => l.qty * l.price - l.off));
  const count = (n, was, better = 'up') => withMove(String(n), moved(n, was, {unit: '', better}));
  const worth = list => sum(list, s => s.total - (s.service || 0)), amount = (n, was) => withMove(money(n), moved(n, was));

  // Two parts both views share.
  function discountsPart() { return wide('discounts', 'Discounts', 'What the offers achieved.',
      panel(facts([['Units sold on offer', String(total('units'))], ['Offers that sold', String(results.length)], ['Revenue before tax', esc(money(total('revenue')))],
        ['Given up', esc(money(total('given')))], ['Margin made', esc(money(total('margin')))], ['Margin on this revenue', `${share(total('margin'), total('revenue'))}%`]])) +
      pagedTable({label: 'Offers by product', cols: [['Product', 'minmax(0,2fr)'], ['Offers', 'minmax(0,0.7fr)'], ['Units sold', 'minmax(0,0.9fr)'], ['Revenue', 'minmax(0,1fr)'], ['Given up', 'minmax(0,1fr)'], ['Margin', 'minmax(0,1fr)']], rows: offerRows, page, param: 'op', noun: ['product', 'products'], empty: {title: 'No sale on offer in this period', text: 'Approve a discount and sell the batch; the result appears here.'}})); }
  function marketPart() { return part('market', 'Marketplace', 'Orders from the shop app.',
      panel(facts([['Orders', count(online(sales).length, online(before).length)], ['Group orders', count(grouped(sales).length, grouped(before).length)],
        ['Cancelled', count(cancelled(from, to), cancelled(wasFrom, wasTo), 'down')], ['Sales', amount(worth(online(sales)), worth(online(before)))],
        ['Average order', amount(average(worth(online(sales)), online(sales).length), average(worth(online(before)), online(before).length))], ['Sold on offer', amount(onOffer(sales), onOffer(before))]]))); }
  if (marketOnly) return marketBody({S, p, days, from, to, wasFrom, wasTo, discounts: discountsPart(), market: marketPart()});
  return figures(`Key numbers, ${p.label.toLowerCase()}`, [
    figure('Sales', money(net), moved(net, wasNet)), figure('Orders', String(sales.length), moved(sales.length, before.length)),
    figure('Average order', money(average(net, sales.length)), moved(average(net, sales.length), average(wasNet, before.length))),
    figure('Margin before VAT', `${margin(now)}%`, moved(margin(now), margin(then), {unit: ' points'}))]) +
    part('sales', 'Sales', 'How much came in, from where and when.', salesPart) +
    wide('best-sellers', 'Best sellers', 'What sells, and what is slowing down. By sales value.', pagedTable({label: 'Best sellers', cols: [['Product', 'minmax(0,2fr)'], ['Sold', 'minmax(0,1fr)'], ['Sales', 'minmax(0,1fr)'], ['Change', 'minmax(0,1fr)']], rows: sellerRows, noun: ['product', 'products'], empty: {title: 'No sales in this period', text: 'Choose the other period.'}})) +
    part('products', 'Products', 'Which kinds sell most.', panel(panelHead('Sales by category') + (categories.length ? bars('Sales by category', categories.map(([name, value]) => ({name, value, text: money(value)}))) : empty('No sales in this period.')))) +
    part('stock', 'Stock', 'What is at risk and what was lost.',
      panel(facts([['Stock value at cost', esc(money(F.stockValue(demo)))], ['Waste', withMove(money(now.loss), moved(now.loss, then.loss, {better: 'down'}))],
        ['Waste share of sales', withMove(`${share(now.loss, net)}%`, moved(share(now.loss, net), share(then.loss, wasNet), {better: 'down', unit: ' points'}))]])) +
      panel(panelHead('Stock by expiry', `${units(sum(inStock, b => b.onHand))} on hand today`) + split('Stock by expiry', expiry)) +
      panel(panelHead('Why stock was lost') + (reasons.length ? bars('Losses by reason', reasons.map(([name, value]) => ({name, value, text: money(value)}))) : empty('Nothing was written off in this period.')))) +
    (noMarket ? '' : discountsPart() + marketPart());
}

// The marketplace manager's overview (plan, section 7): what the shop app sold, the offers and the orders. Nothing of the till or the stock.
function marketBody({S, p, days, from, to, wasFrom, wasTo, discounts, market}) {
  const isMarket = x => ['market', 'group'].includes(channelOf(S, x));
  const mine = {...S, sales: allSales(S).filter(isMarket), past: []}, ids = new Set(mine.sales.map(x => x.id));
  mine.returns = (S.returns || []).filter(r => ids.has(r.sale));
  const sales = salesBetween(mine, from, to), before = salesBetween(mine, wasFrom, wasTo), net = netBetween(mine, from, to), wasNet = netBetween(mine, wasFrom, wasTo);
  const average = (total, n) => (n ? Math.round(total / n) : 0);
  const figure = (name, value, move) => ({name, value, move, note: move.includes('No change') ? p.against.replace('than', 'from') : p.against});
  const chart = sales.length ? panel(panelHead('Marketplace sales over time') + columns({id: 'chart-sales', label: 'Marketplace sales, this period and the one before', series: ['This period', 'Before'], total: money(net), totalLabel: `Marketplace sales, ${p.label.toLowerCase()}`, format: money, data: buckets(mine, from, days, p.bucket)}))
    : panel('<p class="card-text">No marketplace sale in this period.</p>');
  return figures(`Marketplace numbers, ${p.label.toLowerCase()}`, [
    figure('Marketplace sales', money(net), moved(net, wasNet)), figure('Orders paid', String(sales.length), moved(sales.length, before.length)),
    figure('Average order', money(average(net, sales.length)), moved(average(net, sales.length), average(wasNet, before.length)))]) +
    part('sales', 'Marketplace sales', 'What the shop app brought in.', chart) + discounts + market;
}
