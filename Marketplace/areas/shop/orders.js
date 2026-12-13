// Orders (flow 72, states s72.orders*): the example orders and the orders placed in this tab, in Active (ready for pickup, or a delivery not yet delivered) and Past
// (collected and cancelled), newest first, with the customer's group orders between them (16 Nov 2026). Loading, offline and error are views (net), and empty is a view (empty). A cancel comes here as
// cancel=ID from the cancel screen: the order becomes cancelled (once, so a reload gives the same list), its quantity goes back to the
// item (stockTaken leaves cancelled orders out), and a toast says so. Only the store marks a delivery delivered.
import {mountShop, netLoadingHtml, netOfflineHtml, netErrorHtml} from '../../components/shop.js';
import {button, emptyBlock, esc} from '../../components/ui.js';
import {setOrderStatus, sourceOf, isOpenStatus} from '../../components/shop-data.js';
import {lineThumbHtml} from '../../components/shop-basket.js';
import {orderCardHtml, sortedOrders} from '../../components/shop-orders.js';
import {myGroupEntries, myGroupCardsHtml} from '../../components/shop-group.js';

const ORDERS = 's72.orders';
const DISCOVER = 's65.discover';
const NOTIFICATIONS = 's75.notifications';

// Written before the list is drawn: the list is loaded from the statuses, so the cancelled order shows as such.
const cancelId = new URLSearchParams(location.search).get('cancel');
if (cancelId) setOrderStatus(cancelId, 'cancelled');

function sectionHtml(title, id, orders, s) {
  return `<section class="shop-section" aria-labelledby="${id}"><h2 class="shop-h2" id="${id}">${esc(title)}</h2>` +
    `<div class="order-list">${orders.map(o => orderCardHtml(s, o, {thumb: lineThumbHtml(sourceOf(s, o.lines[0].code))})).join('')}</div></section>`;
}

function ordersMain(s, v) {
  const c = s.copy.orders;
  // The orders' own words for the offline and error states (the shared ones talk about items). A loading state has no button: the skeleton is the screen.
  const net = {...s.copy.net, offlineText: c.offlineText, errorTitle: c.errorTitle};
  if (v.net === 'loading') return netLoadingHtml(c.loading);
  if (v.net === 'error') return netErrorHtml(net, ORDERS);
  const groups = myGroupEntries(s);
  if (v.empty || (s.orders.length === 0 && groups.length === 0)) {
    return emptyBlock({
      title: c.emptyTitle,
      text: c.emptyText,
      action: `<div class="shop-actions">${button({label: c.discover, variant: 'primary', route: DISCOVER})}</div>`,
    });
  }
  const orders = sortedOrders(s.orders);
  const active = orders.filter(o => isOpenStatus(o.status));
  const past = orders.filter(o => !isOpenStatus(o.status));
  return (v.net === 'offline' ? netOfflineHtml(net) : '') +
    (active.length ? sectionHtml(c.active, 'active-h', active, s) : '') +
    // The customer's group orders (the system charges them when the group closes): one card for each group, between Active and Past.
    (groups.length ? `<section class="shop-section" aria-labelledby="groups-h"><h2 class="shop-h2" id="groups-h">${esc(c.groups)}</h2>${myGroupCardsHtml(s, groups)}</section>` : '') +
    (past.length ? sectionHtml(c.past, 'past-h', past, s) : '') +
    `<div class="shop-actions">${button({label: c.discover, variant: 'primary', route: DISCOVER})}` +
    `${button({label: c.notifications, variant: 'secondary', route: NOTIFICATIONS})}</div>`;
}

mountShop({
  defaultRoute: ORDERS,
  build: ({view, s}) => ({tab: 'orders', heading: s.copy.orders.title, main: ordersMain(s, view)}),
});
