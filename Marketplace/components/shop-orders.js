// Orders (flows 72 to 75): the order card on the list, the status chip, the status timeline, and the order's title and quantity. An order
// comes from shop-data.js (allOrders): lines {code, qty, rate}, a status (a pickup: ready, collected or cancelled; a delivery: preparing, out, failed, collected or cancelled), a date and a pickup code. Screen
// text is in fixtures/shop-copy.json (copy.orders). The figures come from shop-data.js (orderTotals).
import {esc, chip} from './ui.js';
import {fill} from './discount.js';
import {sourceOf, orderTotals, isOpenStatus} from './shop-data.js';
import {money} from './shop-money.js';
import {shopIcon} from './icons.js';

export const ORDER_ROUTE = 's73.order';

const MONTHS = {Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11};

// The date of an order as a number, read from its date text such as "16 Oct 2026". A date that does not read gives 0 (last).
export function dateValue(text) {
  const m = /(\d{1,2}) (\w{3}) (\d{4})/.exec(String(text || ''));
  return m && MONTHS[m[2]] !== undefined ? Date.UTC(Number(m[3]), MONTHS[m[2]], Number(m[1])) : 0;
}

// The orders newest first: by the date they were placed, then by the order number (the higher number is the later one on the same day).
export function sortedOrders(orders) {
  const num = o => Number(String(o.id).replace(/\D/g, ''));
  return [...orders].sort((a, b) => (dateValue(b.date) - dateValue(a.date)) || (num(b) - num(a)));
}

// The status as words and a colour that goes with them: ready and on its way are the success tone, a failed delivery is a warning, the others
// are neutral. A delivery says "Preparing", "On its way", "Could not deliver" and "Delivered".
export function statusLabelOf(copy, status, mode = 'pickup') {
  if (mode === 'delivery' && status === 'collected') return copy.statusCollectedDelivery;
  return {ready: copy.statusReady, preparing: copy.statusPreparing, out: copy.statusOut, failed: copy.statusFailed,
    collected: copy.statusCollected, cancelled: copy.statusCancelled}[status] || status;
}
export function statusChipOf(copy, status, mode = 'pickup') {
  return chip(status === 'ready' || status === 'out' || status === 'collected' ? 'success' : status === 'failed' ? 'warning' : 'neutral', statusLabelOf(copy, status, mode));
}

// The order's name: its first item, and how many more lines it has.
export function orderTitleOf(s, order) {
  const first = sourceOf(s, order.lines[0].code);
  const more = order.lines.length - 1;
  return (first ? first.product : order.lines[0].code) + (more > 0 ? ' ' + fill(s.copy.orders.moreItems, {count: more}) : '');
}

export function orderQuantityOf(order) {
  return order.lines.reduce((n, l) => n + l.qty, 0);
}

// The store and the pickup windows of an order: "Malaz branch · Evening · 17:00–20:00".
// The VAT in an order's total: shop prices include VAT (Saudi rate, 15%). The VAT invoice shows the price before VAT, the VAT and the total.
export const VAT_PERCENT = 15;
// Example values for the paper documents (the prototype takes no payment): the time the order was placed, and the seller's tax number, both steady for the same order or seller.
const digitsOf = text => [...String(text)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 1000003, 7);
export const timeOf = id => { const n = digitsOf(id); return `${String(9 + n % 12).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
export const taxNumberOf = seller => { const n = String(digitsOf(seller)).padStart(6, '0'); return `3100 ${n} 0000 03`; };
export function vatOf(payable) {
  const vat = Math.round(payable * VAT_PERCENT / (100 + VAT_PERCENT) * 100) / 100;
  return {vat, net: Math.round((payable - vat) * 100) / 100};
}

export function orderWhereOf(s, order) {
  const items = order.lines.map(l => sourceOf(s, l.code)).filter(Boolean);
  const store = items.length ? s.stores.get(items[0].branch) : null;
  // An order placed from a market's checkout has the one window the customer chose; the example orders carry their items' own windows.
  const windows = order.window || [...new Set(items.map(it => it.pickupLabel).filter(Boolean))].join(', ');
  return {store: store ? store.name : '', brand: store ? (store.brand || '') : '', windows};
}

// The order card: a link to the order's detail (flow 73) with its picture (thumb, from the caller), its number, its date, its status, its quantity and its
// total. A pickup order that is ready also shows where and when to collect it, and its code: the details a customer opens the card for.
export function orderCardHtml(s, order, {thumb = ''} = {}) {
  return orderCardInnerHtml(s, order, {thumb});
}
function orderCardInnerHtml(s, order, {thumb = ''} = {}) {
  const c = s.copy.orders;
  const query = new URLSearchParams({id: order.id}).toString();
  const collect = order.status === 'ready' && order.mode !== 'delivery';
  const where = orderWhereOf(s, order);
  const total = orderTotals(s, order.lines, order).payable;
  return `<a class="order-card${thumb ? ' has-thumb' : ''}" href="#" data-route-to="${esc(ORDER_ROUTE)}" data-query="${esc(query)}">` +
    thumb +
    `<div class="order-body"><div class="order-main">${statusChipOf(c, order.status, order.mode)}` +
    // The order is named by its store (17 Dec 2026 review): customers recognise an order by where and when, then by what.
    `<div class="order-name"><h3 class="product-name">${esc(where.brand || where.store || orderTitleOf(s, order))}</h3>` +
    `<p class="product-meta">${esc(fill(c.cardMeta, {id: order.id, date: order.date}))}</p>` +
    ((where.brand || where.store) ? `<p class="product-meta">${esc(orderTitleOf(s, order))}</p>` : '') + `</div></div>` +
    (collect ? `<p class="product-meta">${esc(fill(c.cardWhere, {store: where.store, window: where.windows}))}</p><p class="order-code">${esc(fill(c.cardCode, {code: order.pickupCode}))}</p>` : '') +
    // A delivery on its way shows where it goes, and the code the driver asks for once it is out.
    (order.mode === 'delivery' && isOpenStatus(order.status) ? `<p class="product-meta">${esc(fill(c.cardDeliverTo, {address: order.address || ''}))}</p>` : '') +
    (order.mode === 'delivery' && order.status === 'out' ? `<p class="order-code">${esc(fill(c.cardDeliveryCode, {code: order.pickupCode}))}</p>` : '') +
    `<p class="product-meta">${esc(fill(c.cardTotal, {quantity: fill(c.quantity, {count: orderQuantityOf(order)}), total: money(total)}))}</p>` +
    // Slide 14: every card ends in the orange underlined "View details" (the whole card opens the order).
    `<span class="order-more">${esc(c.viewDetails)}</span></div></a>`;
}

// The status timeline: the steps the order goes through, and whether each is done (the words say it, not the colour alone).
// A cancelled order goes from placed to cancelled; a pickup goes placed, ready, collected; a delivery goes placed, on its way, delivered, with
// "could not deliver" in between while a try has failed.
export function timelineSteps(copy, status, mode = 'pickup') {
  const placed = {label: copy.stepPlaced, done: true};
  if (status === 'cancelled') return [placed, {label: copy.stepCancelled, done: true}];
  if (mode === 'delivery') {
    return [placed, {label: copy.stepOut, done: ['out', 'failed', 'collected'].includes(status)},
      ...(status === 'failed' ? [{label: copy.stepFailed, done: true}] : []),
      {label: copy.stepCollectedDelivery, done: status === 'collected'}];
  }
  return [placed,
    {label: copy.stepReady, done: status === 'ready' || status === 'collected'},
    {label: copy.stepCollected, done: status === 'collected'}];
}
export function timelineHtml(copy, status, mode = 'pickup') {
  return `<ol class="timeline" aria-label="${esc(copy.timelineTitle)}">` + timelineSteps(copy, status, mode).map(st =>
    `<li class="timeline-step${st.done ? ' is-done' : ''}"><span class="timeline-mark" aria-hidden="true">${st.done ? shopIcon('check') : ''}</span>` +
    `<div class="timeline-text"><p class="timeline-label">${esc(st.label)}</p>` +
    `<p class="product-meta">${esc(st.done ? copy.stepDone : copy.stepToDo)}</p></div></li>`).join('') + `</ol>`;
}

// A note card (a notification, a question and answer): a title and a line of text.
export function noteCardHtml(title, text) {
  return `<article class="note-card"><h2 class="note-title">${esc(title)}</h2><p class="product-meta">${esc(text)}</p></article>`;
}
