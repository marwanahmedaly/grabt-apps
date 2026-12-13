// Notifications (flow 75, states s75.notifications, s75.notifications-read and s75.notifications-empty): the customer's notifications as a list of
// cards, newest first, each a link to what it concerns (components/shop-notifications.js): an order's status (from its history, and what happens to it
// in this tab), a group, a payment that did not go through, a hold that ended. A line says how many are new. An unread card has a green dot and a bold
// title; opening the page marks them read after it is drawn (the bell's dot then goes), so this visit still shows what was new. The example events
// are examples (fixtures/shop-notifications.json). Empty is a view. View orders is the one primary (Discover items on the empty page). Back returns to
// the tab the bell was opened from; the bell is not shown here.
import {mountShop} from '../../components/shop.js';
import {button, emptyBlock, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {FROM_ROUTES, markNotificationsRead} from '../../components/shop-data.js';
import {notificationsOf, notificationCardHtml} from '../../components/shop-notifications.js';

const ORDERS = 's72.orders';
const DISCOVER = 's65.discover';

// The ids that were unread when this visit first drew the page: kept, so a second draw of the same visit still shows them as new.
const shown = new Set();
// Every notification id of the last draw, for Mark all read.
let lastIds = [];

// A group of notifications under its heading (Today, Earlier); none when the group is empty.
const groupHtml = (title, items, id, s) => items.length === 0 ? '' :
  `<section class="shop-section" aria-labelledby="${id}"><h2 class="shop-h2" id="${id}">${esc(title)}</h2><div class="note-list">${items.map(n => notificationCardHtml(s, n)).join('')}</div></section>`;

mountShop({
  defaultRoute: 's75.notifications',
  build: ({params, s, view}) => {
    const c = s.copy.notifications;
    // Back returns to the tab the bell was opened from (the from parameter, FROM_ROUTES), or to Orders.
    // The screen the bell was opened from (opener, openerq, from any screen); else the tab it was opened from (from), else Orders.
    const from = params.get('from') || '';
    const opener = params.get('opener') || '';
    const back = opener
      ? {route: opener, label: s.copy.shell.back, query: params.get('openerq') || ''}
      : {route: from === 'orders' ? ORDERS : (FROM_ROUTES[from] || ORDERS), label: s.copy.shell.back};
    const readAll = params.get('read') === '1';
    const list = notificationsOf(s, {allRead: view.allRead === true || readAll, empty: view.empty === true, keep: shown});
    lastIds = list.map(n => n.id);
    if (list.length === 0) {
      const action = `<div class="shop-actions">${button({label: s.copy.checkout.discoverItems, variant: 'primary', route: DISCOVER})}</div>`;
      return {tab: null, back, bell: false, heading: c.title, main: emptyBlock({title: c.emptyTitle, text: c.emptyText, action})};
    }
    const fresh = list.filter(n => n.unread);
    const today = list.filter(n => !n.at || n.at.date === s.today);
    const earlier = list.filter(n => n.at && n.at.date !== s.today);
    fresh.forEach(n => shown.add(n.id));
    return {
      tab: null,
      back,
      bell: false,
      heading: c.title,
      main: `<p class="shop-intro">${esc(fresh.length > 0 ? fill(c.countNew, {count: fresh.length}) : c.nothingNew)}</p>` +
        (fresh.length > 0 ? `<div class="shop-actions">${button({label: c.markRead, variant: 'secondary', set: 'read=1'})}</div>` : '') +
        groupHtml(c.todayHeading, today, 'today-h', s) + groupHtml(c.earlierHeading, earlier, 'earlier-h', s) +
        `<div class="shop-actions">${button({label: c.viewOrders, variant: 'primary', route: ORDERS})}</div>`,
    };
  },
  afterDraw: ({params}) => markNotificationsRead(params.get('read') === '1' ? [...shown, ...lastIds] : [...shown]),
});
