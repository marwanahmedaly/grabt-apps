// The result of a payment (flow 69). Processing is a named state: the payment is being checked, and nothing is placed. Success places one order
// for each store in the cart (once, kept for this tab) and offers the confirmation. Declined and failed place nothing, and the cart is kept, so
// the customer can try another method or again. Hold expired places nothing either: the items are back on the shelf. The route decides which of
// the five screens shows.
import {mountShop, skeletonListHtml, splitActionsHtml} from '../../components/shop.js';
import {markUsed} from '../../components/shop-promos.js';
import {valueOf as pointsValue} from '../../components/loyalty-data.js';
import {button, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {serviceFeeRate, serviceLimitsOf} from '../../components/grabt-link.js';
import {parseOrdered, savePlacedOrder, pickupCodeFor, checkoutOrdersOf, windowOf} from '../../components/shop-data.js';
import {methodOf, confirmationHtml} from '../../components/shop-checkout.js';

const CART = 's68.cart';
const PAYMENT = 's69.payment';
const PAY = 's69.payment';
const ORDERS = 's72.orders';
const DISCOVER = 's65.discover';

function resultParts(s, route, params, view, lines) {
  const c = s.copy.checkout;
  const back = {route: CART, label: s.copy.shell.back};
  const method = methodOf(s, params.get('method') || view.method || '', route === 's69.success-delivery' || String(params.get('modes') || view.modes || view.mode || '').includes('delivery') ? 'delivery' : 'pickup');

  if (route === 's69.processing') {
    return {tab: null, back: null, heading: c.processingTitle, main:
      `<p class="shop-intro">${esc(c.processingText)}</p>` +
      skeletonListHtml(1)};
  }

  if (route === 's69.success' || route === 's69.success-delivery') {
    const idText = params.has('order') ? params.get('order') : (view.order || '');
    const ordered = parseOrdered(params.has('ordered') ? params.get('ordered') : (view.ordered || ''), s);
    const address = params.has('address') ? params.get('address') : (view.address || '');
    const modes = params.get('modes') || view.modes || '';
    // One order per store: its number (in the order of the groups), its lines, and its mode, fee and address as it is paid. A store's fee is
    // its own (0 on the first order there, and for pickup). The order is placed once, when the success screen is drawn from the Pay button
    // (the URL carries the orders); a screen opened by its URL shows the same words but places nothing.
    const slot = windowOf(s, params.get('slot') || view.slot || '');
    const windowLabel = slot ? slot.label : '';
    const orders = checkoutOrdersOf(s, idText, ordered, address);
    if (params.get('order') && orders.length) {
      for (const o of orders) {
        savePlacedOrder({
          id: o.id, lines: o.lines, status: o.mode === 'delivery' ? 'preparing' : 'ready', date: s.today, method: method.id,
          pickupCode: pickupCodeFor(o.id), source: 'placed', group: params.get('kind') === 'group',
          mode: o.mode, address: o.address, fee: o.fee, serviceRate: serviceFeeRate(), serviceLimits: serviceLimitsOf('SA'), window: windowLabel, windowId: o.mode === 'delivery' || !slot ? '' : slot.value,
          phone: o.mode === 'delivery' ? params.get('phone') || s.account.customer.phone : '',
          promoCode: params.get('pcode') || '', account: s.account.customer.phone, points: orders.length === 1 ? Number(params.get('pts')) || 0 : 0,
          pointsOff: orders.length === 1 && Number(params.get('pts')) ? pointsValue(Number(params.get('pts'))) / 100 : 0,
        });
      }
    }
    if (params.get('order') && params.get('pcode') && orders.length) markUsed(params.get('pcode'));
    const cash = method.id === 'cash';
    const delivered = orders.length > 0 && orders[0].mode === 'delivery';
    const many = orders.length > 1;
    const id = orders.length ? orders[0].id : '';
    const text = many ? fill(c.successManyText, {count: orders.length})
      : fill(delivered ? c.successDeliveryText : c.successText, {id});
    // The confirmation is this screen: the code, the store, the window and the totals, with Directions to the store as the next step for one pickup order.
    const body = confirmationHtml(s, {idText, ordered: params.has('ordered') ? params.get('ordered') : (view.ordered || ''), address, method, windowLabel, promoCode: params.get('order') ? (params.get('pcode') || '') : '', pointsOff: params.get('order') && !String(params.get('order')).includes(',') && Number(params.get('pts')) ? pointsValue(Number(params.get('pts'))) / 100 : 0});
    const onePickup = !many && !delivered && orders.length === 1;
    // Other markets still in the cart: the next step is back to the cart (the one primary); otherwise Directions for one pickup, or View orders.
    const next = lines.length > 0
      ? button({label: c.backToCart, variant: 'primary', route: CART}) + button({label: c.viewOrders, variant: 'secondary', route: ORDERS}) +
        button({label: c.backToDiscover, variant: 'secondary', route: DISCOVER})
      : onePickup
      ? button({label: s.copy.orders.directions, variant: 'primary', route: 's80.offers-map', query: {branch: orders[0].store.branchCode}}) +
        button({label: c.viewOrders, variant: 'secondary', route: ORDERS}) + button({label: c.backToDiscover, variant: 'secondary', route: DISCOVER})
      : button({label: c.viewOrders, variant: 'primary', route: ORDERS}) + button({label: c.backToDiscover, variant: 'secondary', route: DISCOVER});
    return {tab: null, back: null, heading: cash ? c.placedTitle : c.confirmTitle, main:
      `<p class="shop-intro">${esc(text)}</p>` + body.html + splitActionsHtml(next)};
  }

  // The hold ran out before the payment: the items are back on the shelf, and the cart is kept. The cart is where they are held again.
  if (route === 's69.hold-expired') {
    return {tab: null, back, heading: c.holdEndedTitle, main:
      `<p class="shop-intro">${esc(c.holdEndedText)}</p>` +
      `<div class="shop-actions">${button({label: c.checkCart, variant: 'primary', route: CART})}</div>`};
  }

  if (route === 's69.declined') {
    return {tab: null, back, heading: c.declinedTitle, main:
      `<p class="shop-intro">${esc(fill(c.declinedText, {method: method.label}))}</p>` +
      `<div class="shop-actions">${button({label: c.tryAnother, variant: 'primary', route: PAYMENT, query: {method: ''}})}` +
      `${button({label: c.backToCart, variant: 'secondary', route: CART})}</div>`};
  }

  // s69.failed
  return {tab: null, back, heading: c.failedTitle, main:
    `<p class="shop-intro">${esc(c.failedText)}</p>` +
    `<div class="shop-actions">${button({label: c.tryAgain, variant: 'primary', route: PAY})}` +
    `${button({label: c.backToCart, variant: 'secondary', route: CART})}</div>`};
}

mountShop({
  defaultRoute: 's69.success',
  build: ({route, params, s, view, lines}) => resultParts(s, route, params, view, lines),
});
