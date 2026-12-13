// Cancel an order (flow 73, state s73.cancel): the customer confirms, with the items that will be cancelled in front of them. Cancel order
// goes to the list as cancel=ID, and the list marks the order cancelled (orders.js), so its quantity goes back to the item. Keep order goes
// back to the order, and it is the one primary (Cancel order is never the orange button). Only a pickup that is ready, or a delivery the store has not sent out, can be cancelled; any other order says so.
import {mountShop} from '../../components/shop.js';
import {button, emptyBlock, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {orderTotals, canCancel} from '../../components/shop-data.js';
import {orderLinesHtml} from '../../components/shop-checkout.js';

const ORDERS = 's72.orders';
const ORDER = 's73.order';

mountShop({
  defaultRoute: 's73.cancel',
  build: ({params, s, view}) => {
    const c = s.copy.orders;
    const id = params.get('id') || view.id || '';
    const order = s.orders.find(o => o.id === id) || null;
    const back = {route: ORDER, label: s.copy.shell.back, query: {id}};
    if (!canCancel(order)) {
      return {tab: null, back, heading: c.cancelTitle, main: emptyBlock({
        title: c.cannotCancel,
        text: c.cannotCancelText,
        action: `<div class="shop-actions">${button({label: c.keepOrder, variant: 'primary', route: ORDER, query: {id}})}</div>`,
      })};
    }
    const t = orderTotals(s, order.lines, order);
    return {
      tab: null,
      back,
      heading: c.cancelTitle,
      main:
        `<p class="shop-intro">${esc(fill(c.cancelText, {id}))}</p>` +
        `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(s.copy.checkout.itemsTitle)}</h2>` +
        `${orderLinesHtml(s, t.rows)}</section>` +
        `<div class="shop-actions">${button({label: c.keepOrder, variant: 'primary', route: ORDER, query: {id}})}` +
        `${button({label: c.cancelOrder, variant: 'secondary', route: ORDERS, query: {cancel: id, notice: 'orderCancelled', id}})}</div>`,
    };
  },
});
