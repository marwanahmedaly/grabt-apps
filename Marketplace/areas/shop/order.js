// Order detail (flow 73, states s73.order, s73.order-collected and s73.order-cancelled, and the delivery states). The order's figures, its pickup
// or delivery code and its status timeline. The actions follow the status: a ready order can be cancelled (s73.cancel) or reported, and so can a
// delivery until the store sends it out; only the store marks a delivery delivered, with the code given at the door. A collected order has its receipt
// (s73.receipt), can be reordered or reported; a cancelled order shows its refund status (not applicable: the prototype takes no payment)
// and can be reordered. Reorder puts the order's lines in the cart, and the cart keeps only what is left.
import {mountShop, splitActionsHtml, rowLinkHtml} from '../../components/shop.js';
import {button, emptyBlock, esc, fact} from '../../components/ui.js';
import {cartText, sourceOf, orderTotals, scopeOf, saveReport, isOpenStatus, canCancel} from '../../components/shop-data.js';
import {methodOf, orderLinesHtml, totalsFactsHtml} from '../../components/shop-checkout.js';
import {orderQuantityOf, orderTitleOf, statusChipOf, timelineHtml, orderWhereOf, VAT_PERCENT} from '../../components/shop-orders.js';
import {fill} from '../../components/discount.js';
// The store's message on an order: this tab's latest one (empty when the latest step has none), else the example order's own.
const storeNoteOf = (id, own = '') => { try { const n = (JSON.parse(sessionStorage.getItem('grabt-shop-notes') || '{}') || {})[id]; return n === undefined ? own : n; } catch (e) { return own; } };

const ORDERS = 's72.orders';
const VAT = 's73.vat-invoice';
const CART = 's68.cart';
const CANCEL = 's73.cancel';
const RECEIPT = 's73.receipt';
const REPORT = 's74.report';
const DIRECTIONS = 's73.directions';
const ITEM = 's67.item';

mountShop({
  defaultRoute: 's73.order',
  build: ({params, s, view}) => {
    const c = s.copy.orders;
    const id = params.get('id') || view.id || '';
    const order = s.orders.find(o => o.id === id) || null;
    const back = {route: ORDERS, label: s.copy.shell.back};
    if (!order) {
      return {tab: null, back, main: emptyBlock({
        title: c.notFoundTitle,
        text: c.notFoundText,
        action: `<div class="shop-actions">${button({label: c.backToOrders, variant: 'primary', route: ORDERS})}</div>`,
      })};
    }
    if (params.get('notice') === 'reportNoted') saveReport({order: id, kind: params.get('kind') || '', text: params.get('details') || ''});
    const t = orderTotals(s, order.lines, order);
    const windows = [...new Set(t.rows.map(r => r.item.pickupLabel))].join(', ');
    const delivery = order.mode === 'delivery';
    const method = methodOf(s, order.method, order.mode);
    const open = isOpenStatus(order.status);
    const done = order.status === 'collected' || order.status === 'delivered';
    // The order's own store (all its lines come from one store): its delivery time is that store's, not the active store's.
    const orderItem = sourceOf(s, order.lines[0].code);
    const store = orderItem ? scopeOf(s, orderItem.branch) : s;
    // A reorder of a delivery goes back to the cart in delivery mode.
    const reorder = {label: c.reorder, route: CART, query: {cart: cartText(order.lines), notice: 'reordered', id, ...(delivery ? {mode: 'delivery'} : {})}};
    // The next step comes first and Cancel is never the primary. A ready pickup order: Directions (the offers map on its store). A delivery waits for
    // the store: a report, and Cancel while it has not been sent out. A collected order: Reorder, and Rate items on its first
    // item's page (where ratings are given).
    let actions;
    if (open && delivery) {
      actions = button({label: c.reportIssue, variant: 'secondary', route: REPORT, query: {id}}) +
        (canCancel(order) ? button({label: c.cancelOrder, variant: 'secondary', route: CANCEL, query: {id}}) : '');
    } else if (order.status === 'ready') {
      actions = button({label: c.directions, variant: 'primary', route: DIRECTIONS, query: {id}}) +
        button({label: c.reportIssue, variant: 'secondary', route: REPORT, query: {id}}) +
        button({label: c.cancelOrder, variant: 'secondary', route: CANCEL, query: {id}});
    } else if (order.status === 'collected' || order.status === 'delivered') {
      // 18 Dec 2026 (slides 14 to 17): one orange Reorder, Report as a quiet link; Download sits by the store name and Rate your order is a row at the top.
      actions = button({label: c.reportIssue, variant: 'ghost', route: REPORT, query: {id}});
    } else {
      actions = '';
    }
    // A pickup order that is ready: its code is the card at the top (large), with where and when to collect it; the table below does not repeat them.
    const where = orderWhereOf(s, order);
    const collect = order.status === 'ready' && !delivery;
    // A delivery that has not arrived shows its code the same way: the customer gives it to the driver.
    const big = collect ? [c.detailPickupCode, fill(c.cardWhere, {store: where.store, window: where.windows})] : open && delivery ? [c.detailCode, c.codeText] : null;
    const codeCard = big
      ? `<section class="pickup-card" aria-label="${esc(big[0])}"><p class="product-meta">${esc(big[0])}</p>` +
        `<p class="pickup-card-code">${esc(order.pickupCode)}</p><p class="product-meta">${esc(big[1])}</p></section>`
      : '';
    const note = storeNoteOf(id, order.note);
    // The delivery time holds until a try has failed: then the store's message names the new time.
    const timed = delivery && ['preparing', 'out'].includes(order.status) && !note;
    const refund = order.status === 'cancelled'
      ? `<section class="shop-section" aria-labelledby="refund-h"><h2 class="shop-h2" id="refund-h">${esc(c.refundTitle)}</h2>` +
        `<p class="shop-intro">${esc(c.refundNone)}</p></section>`
      : '';
    return {
      tab: null,
      back,
      cart: false,
      heading: fill(c.detailTitle, {id}), main:
        `<div class="item-head"><div class="order-chip-row">${statusChipOf(c, order.status, order.mode)}` +
        (done ? button({label: c.downloadShort, variant: 'secondary', compact: true, route: RECEIPT, query: {id}}) : '') + `</div>` +
        `<p class="product-meta">${esc(orderWhereOf(s, order).brand || orderWhereOf(s, order).store || orderTitleOf(s, order))}</p></div>` +
        // The store's message comes before the code and the steps: it says why an order failed or was cancelled.
        (note ? `<section class="shop-section" aria-labelledby="note-h"><h2 class="shop-h2" id="note-h">Message from the store</h2><p class="shop-intro">${esc(note)}</p></section>` : '') +
        codeCard +
        (done ? rowLinkHtml(c.rateOrder, ITEM, new URLSearchParams({code: order.lines[0].code, from: 'discover'}).toString()) : '') +
        `<section class="shop-section" aria-labelledby="status-h"><h2 class="shop-h2" id="status-h">${esc(c.timelineTitle)}</h2>` +
        `${timelineHtml(c, order.status, order.mode)}</section>` +
        `<dl class="shop-facts">${delivery
          ? fact(c.detailAddress, order.address || '') + (order.phone ? fact(s.copy.checkout.phoneLabel, order.phone) : '') + (timed ? fact(s.copy.checkout.timeLabel, store.branchDelivery.minutes) : '')
          : (collect ? '' : fact(c.detailPickupCode, order.pickupCode) + fact(c.detailWindow, windows))}` +
        `${fact(c.detailQuantity, String(orderQuantityOf(order)))}${fact(c.detailPaid, method.label)}${fact(c.detailPlaced, order.date)}</dl>` +
        `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(s.copy.checkout.itemsTitle)}</h2>` +
        `${orderLinesHtml(s, t.rows)}${totalsFactsHtml(s.copy, t)}${done ? `<p class="product-meta">${esc(fill(c.vatIncluded, {rate: VAT_PERCENT}))}</p>` : ''}</section>` +
        (done ? rowLinkHtml(c.vatInvoice, VAT, new URLSearchParams({id}).toString()) : '') +
        `${refund}` +
        splitActionsHtml(actions),
    };
  },
});
