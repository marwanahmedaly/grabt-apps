// Checkout pieces shared by the checkout screens (flow 69): the pickup rows, the payment method options, the order lines and the
// totals. The figures come from shop-data.js (orderTotals, cartTotals). Screen text is in fixtures/shop-copy.json (copy.checkout).
import {serviceFeeRate} from './grabt-link.js';
import {esc, fact, chip, notice, button} from './ui.js';
import {shopIcon} from './icons.js';
import {fill} from './discount.js';
import {money} from './shop-money.js';
import {slotTextOf, modesText, orderTotals, parseOrdered, pickupCodeFor, checkoutOrdersOf} from './shop-data.js';

// The collection time of each item (its pickup window, or the delivery time), in the order the items are in the cart. rows = [{item, qty}].
export function pickupRowsHtml(s, rows, mode = s.mode) {
  return `<div class="product-list is-rows">` + rows.map(r =>
    `<article class="cart-line"><div class="cart-line-head"><div>` +
    `<h3 class="product-name">${esc(r.item.product)}</h3>` +
    `<p class="product-meta">${esc(slotTextOf(s, r.item, mode))}</p>` +
    `</div></div></article>`).join('') + `</div>`;
}

// One store's Pickup / Delivery choice (checkout step one). os is the store's scope at the mode the customer chose (pickup until chosen); lines and
// view are the cart and the screen data at those modes, so the other stores keep theirs (modesText). Delivery is off, with the reason under the
// choice, where the store does not deliver: that store stays at pickup.
export function storeModeHtml(view, lines, os, code) {
  const c = view.copy.cart;
  const i = view.copy.item;
  const delivery = os.mode === 'delivery';
  const set = mode => `modes=${modesText(view, lines, code, mode)}`;
  const named = mode => esc(fill(c.modeFor, {mode, store: os.branch}));
  const pickupSeg = !delivery
    ? `<span class="seg is-on" aria-current="true">${esc(i.modePickup)}</span>`
    : `<button class="seg" type="button" data-set="${esc(set('pickup'))}" aria-label="${named(i.modePickup)}">${esc(i.modePickup)}</button>`;
  const deliverySeg = !os.branchDelivery.offered
    ? `<button class="seg" type="button" disabled aria-label="${named(i.modeDelivery)}" aria-describedby="nodelivery-${esc(code)}">${esc(i.modeDelivery)}</button>`
    : delivery
      ? `<span class="seg is-on" aria-current="true">${esc(i.modeDelivery)}</span>`
      : `<button class="seg" type="button" data-set="${esc(set('delivery'))}" aria-label="${named(i.modeDelivery)}">${esc(i.modeDelivery)}</button>`;
  return `<div class="mode-group"><div class="segmented" role="group" aria-label="${esc(fill(c.modeLabel, {store: os.branch}))}">${pickupSeg}${deliverySeg}</div>` +
    (os.branchDelivery.offered ? '' : `<p class="field-help" id="nodelivery-${esc(code)}">${esc(fill(view.copy.checkout.noDelivery, {store: os.branch}))}</p>`) + `</div>`;
}

// The hold notice of the payment steps: the items are held for the customer for 10 minutes while they pay (the cart itself holds nothing).
// One calm line, not a card (R1, 17 Dec 2026): the payment method and the total come first, so the hold is a line under the step, not a quarter of the screen.
export const holdNoticeHtml = copy => `<p class="shop-hold" role="status">${esc(copy.checkout.holdLine)}</p>`;

// The cart lines that ask for more than is left, as a list: the item, what is left and what the cart has (see shortLinesOf).
export function shortLinesHtml(copy, lines) {
  return `<ul class="request-list">` + lines.map(l => `<li class="request-row"><p class="product-name">${esc(fill(copy.checkout.stockLine,
    {item: l.item.product, count: l.got, wanted: l.wanted}))}</p></li>`).join('') + `</ul>`;
}

// The payment methods as a radio group. The chosen one is marked with a check mark and aria-checked. Each option sets method=ID.
export function methodOptionsHtml(copy, methods, selectedId) {
  return `<div class="method-options" role="radiogroup" aria-label="${esc(copy.checkout.paymentTitle)}">` + methods.map(m => {
    const on = m.id === selectedId;
    return `<div class="method-option${on ? ' is-selected' : ''}" role="radio" tabindex="${on ? 0 : -1}" aria-checked="${on}"` +
      ` data-set="method=${esc(m.id)}" data-key="method-${esc(m.id)}">` +
      `<div class="method-text"><p class="method-label">${esc(m.label)}</p><p class="method-detail">${esc(m.detail)}</p></div>` +
      `<span class="method-end">${m.default ? chip('success', copy.card.default) : ''}` +
      `${on ? `<span class="method-check">${shopIcon('check')}</span>` : ''}</span></div>`;
  }).join('') + `</div>`;
}

// The order's lines: the name, the code, the unit price, the quantity and the line total. rows = orderTotals(...).rows.
export function orderLinesHtml(s, rows) {
  const c = s.copy.checkout;
  return `<div class="product-list is-rows">` + rows.map(r =>
    `<article class="cart-line"><div class="cart-line-head"><div>` +
    `<h3 class="product-name">${esc(r.item.product)}</h3>` +
    `<p class="product-meta">${esc(fill(s.copy.cart.unit, {price: money(r.unit)}))}</p>` +
    `<p class="product-meta">${esc(fill(c.quantityLine, {count: r.qty}))}</p>` +
    `</div><p class="cart-line-total">${esc(money(r.lineTotal))}</p></div></article>`).join('') + `</div>`;
}

// The service fee's name with what it is: "Service fee (10% of your items, at least SAR 1)".
export function serviceLabel(copy, t) {
  const lim = t.serviceLimits || {}, c = copy.cart, parts = [fill(c.serviceNote, {rate: t.serviceRate})];
  if (lim.min != null) parts.push(fill(c.serviceLeast, {min: money(lim.min)}));
  if (lim.max != null) parts.push(fill(c.serviceMost, {max: money(lim.max)}));
  return `${c.serviceFee} (${parts.join(c.serviceJoin || ', ')})`;
}
// The figures: before discounts, your savings, the delivery fee (delivery only; "free on your first order" when waived) and the total the
// customer pays. t = the cartTotals or orderTotals figures.
export function totalsFactsHtml(copy, t) {
  return `<dl class="shop-facts">` +
    fact(copy.cart.beforeDiscounts, money(t.before)) +
    fact(copy.cart.savings, money(t.savings)) +
    (t.delivery ? fact(copy.cart.deliveryFee, t.fee > 0 ? money(t.fee) : copy.cart.deliveryFree) : '') +
    (t.service ? fact(serviceLabel(copy, t), money(t.service)) : '') +
    (t.codeOff ? fact(fill(copy.cart.promoLine, {code: t.codeName}), `−${money(t.codeOff)}`) : '') +
    (t.pointsOff ? fact('Loyalty points', `−${money(t.pointsOff)}`) : '') +
    fact(copy.cart.total, money(t.payable)) + `</dl>`;
}

// The collection time of each line as facts: the item's name and its window (or the delivery time).
export function pickupFactsHtml(s, rows, mode = s.mode) {
  const slots = [...new Set(rows.map(r => slotTextOf(s, r.item, mode)))];
  const facts = slots.length === 1 ? fact(mode === 'delivery' ? s.copy.checkout.timeLabel : s.copy.checkout.windowLabel, slots[0])
    : rows.map(r => fact(r.item.product, slotTextOf(s, r.item, mode))).join('');
  return `<dl class="shop-facts">${facts}</dl>`;
}

// The address the order goes to: the address parameter (an empty one is kept, so the screen can ask for it), else the state's address,
// else the selected address of the example customer (the address the shop's pill shows).
export function addressOf(s, params, view) {
  if (params.has('address')) return params.get('address');
  return view.address !== undefined ? view.address : s.address.text;
}

// The phone the driver calls: the phone parameter (an empty one is kept, so the screen can ask for it), else the state's phone, else the signed-in customer's.
export function phoneOf(s, params, view) {
  if (params.has('phone')) return params.get('phone');
  return view.phone !== undefined ? view.phone : s.account.customer.phone;
}
export const phoneOk = text => /^(05\d{8}|\+9665\d{8}|9665\d{8})$/.test(String(text || '').replace(/[\s-]/g, ''));

// A payment method as a delivery words it: cash is paid at the door, not at the counter.
export const methodFor = (m, mode) => (mode === 'delivery' && m.delivery ? {...m, ...m.delivery} : m);
// The name and detail of a payment method, by its id (the first method when the id is not one of them).
export function methodOf(s, id, mode = 'pickup') {
  return methodFor(s.account.methods.find(m => m.id === id) || s.account.methods.find(m => m.default) || s.account.methods[0], mode);
}

// ---- The order confirmed (the one screen after Pay): one card for each order the checkout placed (one per store). Each card has its order number and
// how it is collected (for a pickup, the pickup code and the pickup window of each item; for a delivery, the address and that store's delivery time),
// its lines, and its totals (with the delivery fee it was paid with, free on the first order). The orders are the placed ones in this tab (their saved fee
// and address win over the store's figures now); a screen opened by its URL shows the example lines it names.

// One order's figures: the placed record when there is one (its saved lines, mode, fee and address), else the checkout's own figures.
function confirmedFiguresOf(s, o) {
  const record = s.orders.find(r => r.id === o.id) || null;
  const lines = record ? record.lines : o.lines;
  const mode = record ? (record.mode || 'pickup') : o.mode;
  const fee = record ? (record.fee || 0) : o.fee;
  const address = record ? (record.address || '') : o.address;
  return {o, record, lines, mode, fee, address, t: orderTotals(s, lines, {mode, fee, pointsOff: record ? record.pointsOff : o.pointsOff, promoCode: record ? record.promoCode : o.promoCode, ...(record ? {serviceRate: record.serviceRate ?? serviceFeeRate(record.date)} : {})})};
}

// One order's card: its number and collection, its lines and totals. A card of several orders has the store's heading. A pickup shows its code first and
// large (the thing the customer needs at the store).
function confirmedCardHtml(s, f, many) {
  const c = s.copy.checkout;
  const {o, record, mode, address, t} = f;
  const windowLabel = (record && record.window) || f.windowLabel || '';
  const store = o.store;
  const pickupCode = record && record.pickupCode ? record.pickupCode : pickupCodeFor(o.id);
  const delivered = mode === 'delivery';
  const top = delivered
    ? `<section class="pickup-card" aria-label="${esc(s.copy.orders.detailCode)}"><p class="product-meta">${esc(s.copy.orders.detailCode)}</p><p class="pickup-card-code">${esc(pickupCode)}</p>` +
      `<p class="product-meta">${esc(s.copy.orders.codeText)}</p></section>` +
      `<dl class="shop-facts">${fact(c.orderNumber, o.id)}${fact(c.addressLabel, address)}${fact(c.timeLabel, store.branchDelivery.minutes)}</dl>` +
      `<p class="field-help">${esc(c.confirmDeliveryText)}</p>`
    : `<section class="pickup-card" aria-label="${esc(c.pickupCode)}"><p class="product-meta">${esc(c.pickupCode)}</p><p class="pickup-card-code">${esc(pickupCode)}</p>` +
      `<p class="product-meta">${esc(fill(c.pickupCodeText, {branch: store.branch}))}</p></section>` +
      `<dl class="shop-facts">${fact(c.orderNumber, o.id)}</dl>` +
      `<section class="shop-section" aria-labelledby="pick-${esc(o.id)}-h"><h2 class="shop-h2" id="pick-${esc(o.id)}-h">${esc(c.pickupSection)}</h2>${windowLabel ? `<dl class="shop-facts">${fact(c.windowLabel, windowLabel)}</dl>` : pickupFactsHtml(store, t.rows, mode)}</section>`;
  const heading = many ? `<h2 class="shop-h2" id="order-${esc(o.id)}-h">${esc(fill(c.orderHeading, {store: store.branch}))}</h2>` : '';
  const labelled = many ? ` aria-labelledby="order-${esc(o.id)}-h"` : '';
  return `<section class="shop-section"${labelled}>${heading}${top}` +
    `<section class="shop-section" aria-labelledby="items-${esc(o.id)}-h"><h2 class="shop-h2" id="items-${esc(o.id)}-h">${esc(c.itemsTitle)}</h2>${orderLinesHtml(store, t.rows)}</section>` +
    totalsFactsHtml(s.copy, t) + `</section>`;
}

// The confirmation: the cards, the total paid when there is more than one order, and the payment method. Returns the html and the orders (for the actions).
export function confirmationHtml(s, {idText, ordered, address, method, windowLabel = '', pointsOff = 0, promoCode = ''}) {
  const c = s.copy.checkout;
  const lines = parseOrdered(ordered, s);
  const many = idText.includes(',');
  const figures = checkoutOrdersOf(s, idText, lines, address).map(o => ({...confirmedFiguresOf(s, {...o, pointsOff, promoCode}), windowLabel}));
  const paid = figures.reduce((n, f) => n + f.t.payable, 0);
  const totalPaid = many ? `<dl class="shop-facts">${fact(c.totalPaid, money(Math.round(paid * 100) / 100))}</dl>` : '';
  return {
    html: figures.map(f => confirmedCardHtml(s, f, many)).join('') + totalPaid + `<dl class="shop-facts">${fact(c.paidWith, method.label)}</dl>`,
    figures,
  };
}

// A small map of the market's area under the delivery address (a picture, not a control): the market's name on a pin and the map's credit as text.
export function mapPeekHtml(s, os) {
  const c = s.copy.checkout;
  return `<section class="shop-section map-peek" aria-label="${esc(fill(c.mapPeekLabel, {store: os.branch}))}">` +
    `<img class="map-peek-img" src="img/map/offers-map.webp" alt="">` +
    `<p class="map-peek-pin">${shopIcon('store')}<span>${esc(os.branch)}</span></p>` +
    `<p class="map-peek-credit">${esc(c.mapPeekCredit)}</p></section>`;
}
