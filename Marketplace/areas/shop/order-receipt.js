// Receipt (flow 73, state s73.receipt): a collected order's items, its figures and its pickup code, for the customer's records. The figures
// come from the order's lines and the items' approved prices. Back goes to the order.
import {mountShop} from '../../components/shop.js';
import {button, emptyBlock, esc, fact} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {orderTotals} from '../../components/shop-data.js';
import {methodOf, orderLinesHtml, totalsFactsHtml} from '../../components/shop-checkout.js';

const ORDER = 's73.order';
const ORDERS = 's72.orders';

mountShop({
  defaultRoute: 's73.receipt',
  build: ({params, s, view}) => {
    const c = s.copy.orders;
    const id = params.get('id') || view.id || '';
    const order = s.orders.find(o => o.id === id) || null;
    const back = {route: ORDER, label: s.copy.shell.back, query: {id}};
    if (!order) {
      return {tab: null, back: {route: ORDERS, label: s.copy.shell.back}, main: emptyBlock({
        title: c.notFoundTitle,
        text: c.notFoundText,
        action: `<div class="shop-actions">${button({label: c.backToOrders, variant: 'primary', route: ORDERS})}</div>`,
      })};
    }
    const t = orderTotals(s, order.lines, order);
    const method = methodOf(s, order.method);
    // A delivery receipt names the address and says delivered; a pickup receipt names the pickup code and says collected.
    const delivery = order.mode === 'delivery';
    const place = delivery ? fact(c.detailAddress, order.address || '') : fact(c.detailPickupCode, order.pickupCode);
    const intro = delivery ? c.receiptDeliveredText : c.receiptText;
    return {
      tab: null,
      back,
      heading: c.receiptTitle, main:
        `<p class="shop-intro">${esc(fill(intro, {id}))}</p>` +
        `<dl class="shop-facts">${fact(s.copy.checkout.orderNumber, id)}${place}` +
        `${fact(c.detailPaid, method.label)}${fact(c.detailPlaced, order.date)}</dl>` +
        `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(s.copy.checkout.itemsTitle)}</h2>` +
        `${orderLinesHtml(s, t.rows)}${totalsFactsHtml(s.copy, t)}</section>` +
        `<div class="shop-actions">${button({label: c.backToOrder, variant: 'primary', route: ORDER, query: {id}})}</div>`,
    };
  },
});
