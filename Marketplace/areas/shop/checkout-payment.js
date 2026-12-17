// Pay (flow 69, states s69.payment*, s69.stock-changed): the second and last step of checkout (step 2 of 2). Reaching it holds the cart's items for the
// customer for 10 minutes (a notice says so; the cart itself holds nothing). If other customers hold some of them, so that fewer are left than the cart has,
// the step shows which, with Update my cart as its one primary, and nothing is held. Otherwise it is the order in one screen: the items of each store at
// the price they are paid at, how each store's items are collected (the pickup window of each, or in delivery the address and that store's delivery
// time), the payment method (the default or the one chosen; Change opens the list), and the totals: one total for the whole checkout, with each store's
// delivery fee. Pay (or Place order, for cash) goes to the success screen, which places one order for each store; a wallet payment goes to the declined
// screen in this example and places nothing. The order numbers are the next ones, so the same screen always gives the same orders.
import {mountShop} from '../../components/shop.js';
import {shopPointsOf} from '../../components/market-data.js';
import {button, emptyBlock, esc, fact} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {money} from '../../components/shop-money.js';
import {round2} from '../../components/discount.js';
import {cartAllTotals, orderIdsFor, orderedText, modesText, scopeOf, shortLinesOf, checkoutStoreOf, storeLinesOf, otherLinesOf, cartText, windowOf, sourceOf} from '../../components/shop-data.js';
import {orderLinesHtml, totalsFactsHtml, methodOf, addressOf, phoneOf, holdNoticeHtml, shortLinesHtml} from '../../components/shop-checkout.js';

const CART = 's68.cart';
const PICKUP = 's69.pickup';
const METHODS = 's69.methods';
const SUCCESS = 's69.success';
const DECLINED = 's69.declined';
const DISCOVER = 's65.discover';

mountShop({
  defaultRoute: 's69.payment',
  build: ({s, lines: cartLines, params, view}) => {
    const c = s.copy.checkout;
    // This market's checkout: its lines only; the others stay in the cart.
    const store = checkoutStoreOf(s, cartLines, params.get('store') || view.store || '');
    const lines = storeLinesOf(s, cartLines, store);
    const rest = cartText(otherLinesOf(s, cartLines, store));
    // The cart as typed, for this market (a line the stock no longer covers is cut in `lines`, so the shortage is read from the typed text).
    const rawText = params.has('cart') ? params.get('cart') : (view.cart || '');
    const rawStoreText = rawText.split(',').filter(part => { const src = sourceOf(s, part.split(':')[0]); return src && src.branch === store; }).join(',');
    const windowValue = params.has('window') ? params.get('window') : (view.window || '');
    const back = {route: PICKUP, label: s.copy.shell.back, query: {store}};
    if (lines.length === 0) {
      return {tab: null, back, heading: c.paymentTitle, main: emptyBlock({
        title: c.emptyTitle,
        text: c.emptyText,
        action: `<div class="shop-actions">${button({label: c.discoverItems, variant: 'primary', route: DISCOVER})}</div>`,
      })};
    }
    const short = shortLinesOf(s, rawStoreText);
    if (short.length > 0) {
      return {tab: null, back, heading: c.stockTitle, main:
        `<p class="shop-intro">${esc(c.stockText)}</p>` + shortLinesHtml(s.copy, short) +
        `<div class="shop-actions">${button({label: c.updateCart, variant: 'primary', route: CART})}</div>`};
    }
    const promo = params.get('promo') || view.promo || '';
    const t = cartAllTotals(s, lines, promo);
    const method = methodOf(s, params.get('method') || view.method || '', t.delivery ? 'delivery' : 'pickup');
    // A single delivery needs the store's minimum in goods: a cart below it goes back to the first step.
    const short1 = t.groups.find(g => g.t.delivery && g.t.total < scopeOf(s, g.code).branchDelivery.minOrder);
    if (short1) {
      const min = scopeOf(s, short1.code).branchDelivery.minOrder;
      return {tab: null, back, heading: c.paymentTitle, main:
        `<p class="shop-intro">${esc(fill(c.singleShort, {left: money(round2(min - short1.t.total)), min: money(min)}))}</p>` +
        `<div class="shop-actions">${button({label: c.backToDelivery, variant: 'primary', route: PICKUP, query: {store}})}</div>`};
    }
    const many = false;
    const declines = method.id === 'wallet';
    const address = addressOf(s, params, view);
    const phone = params.get('phone') || phoneOf(s, new URLSearchParams(), view);
    // Loyalty points: one switch, all the points that can be used on this order or none.
    const held = shopPointsOf(store, s.account.customer.phone, t.payable - t.service);
    const use = held && held.most && params.get('pts') === '1' ? held : null;
    const payable = use ? round2(t.payable - use.off) : t.payable;
    const pointsBlock = !held ? '' : `<section class="shop-section" aria-labelledby="points-h"><h2 class="shop-h2" id="points-h">Loyalty points</h2>` +
      `<dl class="shop-facts">${fact('Your points', String(held.balance))}</dl>` +
      (held.most ? `<div class="shop-actions">${button({label: use ? 'Do not use points' : `Use ${held.most} points, ${money(held.off)} off`, variant: 'secondary', set: use ? 'pts=0' : 'pts=1'})}</div>` : `<p class="field-help">Not enough points to use yet.</p>`) + `</section>`;
    const payLabel = method.id === 'cash' ? c.placeOrder : fill(c.pay, {total: money(payable)});
    // The success screen places one order per store from these: the order numbers (in the store order of the groups), the lines at their rates,
    // the method, each store's mode (modes), and the address (when a store delivers). The cart is cleared.
    const query = declines
      ? {method: method.id}
      : {order: orderIdsFor(s.allOrders, t.groups.length).join(','),
        ordered: orderedText(t.rows.map(r => ({code: r.item.code, qty: r.qty, rate: r.rate}))),
        cart: rest, store: '', window: '', how: '', promo: '', pcode: t.codeOff ? promo.trim().toUpperCase() : '', method: method.id, modes: modesText(s, lines), address: t.delivery ? address : '', slot: windowValue, phone: t.delivery ? phone : '', pts: use ? String(use.most) : ''};
    const blocks = t.groups.map(g => {
      const os = scopeOf(s, g.code);
      const delivered = os.mode === 'delivery';
      const modeWord = delivered ? s.copy.item.modeDelivery : s.copy.item.modePickup;
      const itemsHead = many ? fill(c.groupHeading, {store: os.branch, mode: modeWord}) : c.itemsTitle;
      const collection = delivered
        ? `<section class="shop-section" aria-labelledby="pick-${esc(g.code)}-h"><h2 class="shop-h2" id="pick-${esc(g.code)}-h">${esc(c.deliverySection)}</h2>` +
          `<dl class="shop-facts">${fact(c.addressLabel, address)}${fact(c.phoneLabel, phone)}${fact(c.timeLabel, os.branchDelivery.minutes)}</dl></section>`
        : `<section class="shop-section" aria-labelledby="pick-${esc(g.code)}-h"><h2 class="shop-h2" id="pick-${esc(g.code)}-h">${esc(c.pickupSection)}</h2><dl class="shop-facts">${fact(c.windowLabel, (windowOf(s, windowValue) || {label: ''}).label)}</dl></section>`;
      return `<section class="shop-section" aria-labelledby="items-${esc(g.code)}-h"><h2 class="shop-h2" id="items-${esc(g.code)}-h">${esc(itemsHead)}</h2>${orderLinesHtml(os, g.t.rows)}</section>` +
        collection;
    }).join('');
    return {
      tab: null,
      back,
      heading: c.paymentTitle, main:
        `<p class="shop-intro">${esc(fill(c.stepOf, {n: 2, total: 2}))}</p>` + holdNoticeHtml(s.copy) +
        // The payment method comes first, with its change action beside it (R1, R18, 17 Dec 2026); then how the order is got, the items, the points and the totals.
        `<section class="shop-section" aria-labelledby="pay-h"><h2 class="shop-h2" id="pay-h">${esc(c.paymentSection)}</h2>` +
        `<dl class="shop-facts">${fact(method.label, method.detail)}</dl>` +
        `<p class="field-help">${esc(method.id === 'cash' ? (t.delivery ? c.cashNoteDelivery : c.cashNote) : c.payNote)}</p>` +
        `<div class="shop-actions is-rows">${button({label: c.changePayment, variant: 'secondary', route: METHODS, query: {method: method.id}})}${t.delivery ? button({label: c.changeAddress, variant: 'secondary', route: PICKUP}) : ''}</div></section>` +
        blocks + pointsBlock + totalsFactsHtml(s.copy, use ? {...t, pointsOff: use.off, payable} : t) +
        `<div class="shop-actions is-foot">${button({label: payLabel, variant: 'primary', route: declines ? DECLINED : SUCCESS, query})}</div>`,
    };
  },
});
