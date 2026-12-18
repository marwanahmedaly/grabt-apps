// Notifications (flow 75): the feed the notifications page and the bell read. Each notification is an event with its own time and a link to what it
// concerns. Three sources: (1) each example order's status history (fixtures/shop-orders.json) and the order events of this tab (an order placed,
// cancelled or delivered: shop-data.js saveSessionEvent); (2) the example group, payment and hold events (fixtures/shop-notifications.json); (3) the
// group events of this tab (a request answered, the admin starting checkout). Unread means not in the read set of this tab and not flagged read in the
// fixture; a state can preset them all read. The feed is newest first, this tab's events on top (they read "Just now"). Screen text is in
// fixtures/shop-copy.json (copy.notifications).
import {esc} from './ui.js';
import {grabtMessages, chatOfShopper} from './grabt-link.js';
import {requests} from './offer-requests.js';
import {fill} from './discount.js';
import {marketGroupOf, minOrderOf} from './shop-group.js';
import {money} from './shop-money.js';
import {sourceOf, sessionEventsOf, notificationsReadOf, notificationPrefsOf, reportsOf} from './shop-data.js';
import {ORDER_ROUTE, dateValue, orderWhereOf} from './shop-orders.js';

const DISCOVER = 's65.discover';

const GROUP_OPEN = 's71.group-open';
const ORDERS = 's72.orders';
const CART = 's68.cart';
const HOLD_EXPIRED = 's69.hold-expired';

const minutesOf = time => {
  const [h, m] = String(time || '00:00').split(':').map(Number);
  return h * 60 + m;
};

// The time line of a card: "Today · 10:30" (the example's today), or "17 Oct · 16:05"; a notification of this tab is "Just now".
function whenText(c, s, at) {
  if (!at) return c.justNow;
  if (at.date === s.today) return fill(c.todayAt, {time: at.time});
  return fill(c.dateAt, {date: String(at.date).replace(/ \d{4}$/, ''), time: at.time});
}

// An order's items for a card: its one item by name, or the first and the number of the others.
function itemsOf(c, s, order) {
  const names = order.lines.map(l => (sourceOf(s, l.code) || {}).product).filter(Boolean);
  return names.length > 1 ? fill(c.moreItems, {first: names[0], count: names.length - 1}) : (names[0] || '');
}

// One order notification: the status at that step, as the order's mode words it. A delivery is preparing (again, with the store's new time),
// on its way, not delivered (with why), delivered or cancelled.
function orderEvent(s, order, status, at, id, read, reason = '') {
  const c = s.copy.notifications;
  const delivery = order.mode === 'delivery';
  const word = (delivery ? {preparing: reason ? 'retry' : 'preparing', ready: 'delivery', out: 'delivery', failed: 'failed', collected: 'delivered'}
    : {ready: 'ready', collected: 'collected'})[status] || 'cancelled';
  return {
    id, kind: 'order', at, read,
    title: c[`${word}Title`],
    text: fill(c[`${word}Text`], {item: itemsOf(c, s, order), id: order.id, code: order.pickupCode || '', address: order.address || '', reason}),
    link: {route: ORDER_ROUTE, query: {id: order.id}},
  };
}

// The notifications, newest first. allRead presets them all read (a state); empty gives none (a state).
// keep: ids that were unread when the screen was first drawn, so a second draw of the same visit still shows them as new.
export function notificationsOf(s, {allRead = false, empty = false, keep = new Set()} = {}) {
  if (empty) return [];
  const c = s.copy.notifications;
  const seen = new Set(notificationsReadOf());
  const list = [];

  // 1. The orders: each example order's history, then this tab's order events (placed, cancelled, delivered).
  for (const order of s.orders) {
    (order.history || []).forEach(step => {
      list.push(orderEvent(s, order, step.status, {date: step.date, time: step.time}, `order:${order.id}:${step.status}`, step.read === true, step.reason || ''));
    });
  }
  const mine = sessionEventsOf();
  for (const e of mine) {
    if (e.kind === 'order') {
      const order = s.orders.find(o => o.id === e.order);
      // An example order's own history already has its example steps; this tab's event is a new step (or a placed order's first).
      if (order && !list.some(n => n.id === e.id)) list.push({...orderEvent(s, order, e.status, null, e.id, false, e.reason || ''), session: true});
    } else if (e.kind === 'group-news') {
      // What the store did with the customer's group order (closed, extended, stopped, an item taken out).
      const member = !!((s.catalog.group.live || {})[e.group] || {}).member;
      list.push({id: e.id, kind: 'group', at: null, read: false, session: true, title: e.title, text: e.text,
        link: member ? {route: GROUP_OPEN, query: {group: e.group}} : {route: ORDERS, query: {}}});
    } else if (e.kind === 'group-joined') {
      // The customer joined (or started) their market's group at checkout: the system added them. It opens the group order.
      const market = marketGroupOf(s, e.group);
      if (!market) continue;
      list.push({id: e.id, kind: 'group', at: null, read: false, session: true, title: c.groupJoinedTitle,
        text: fill(c.groupJoinedText, {group: e.group, item: market.name}), link: {route: GROUP_OPEN, query: {group: e.group, buyers: e.buyers, glines: e.glines}}});
    }
  }

  // 2. The example events: the customer's own group, a payment that did not go through, a hold that ended.
  for (const e of s.exampleEvents) {
    const at = {date: e.date, time: e.time};
    if (e.kind === 'group-dropped') {
      // An example: the customer's group order reached a price level (the buyers the catalogue gives it).
      const market = marketGroupOf(s, e.group);
      if (!market || (market.live && !market.live.member)) continue;
      list.push({id: e.id, kind: 'group', at, read: e.read === true, title: c.groupDropTitle, text: fill(c.groupDropText, {count: s.catalog.group.buyers[e.group], group: e.group, item: market.name}),
        link: {route: GROUP_OPEN, query: {group: e.group, buyers: s.catalog.group.buyers[e.group], glines: s.catalog.group.mineLines}}});
    } else if (e.kind === 'group-open') {
      // An example: a group is open at a market near the customer (the system tells the people in range; nobody presses an invite button). It opens Discover to add items.
      const market = marketGroupOf(s, e.group);
      if (!market) continue;
      const left = minOrderOf(s, market).remaining;
      list.push({id: e.id, kind: 'group', at, read: e.read === true, title: c.groupOpenTitle, text: fill(c.groupOpenText, {store: market.name, left: money(left)}), link: {route: DISCOVER, query: {}}});
    } else if (e.kind === 'pickup-reminder') {
      // A reminder for a pickup order that is ready: where and when to collect it (an example event, for the order the example customer has ready).
      const order = s.orders.find(o => o.id === e.order);
      if (!order) continue;
      const where = orderWhereOf(s, order);
      list.push({id: e.id, kind: 'order', at, read: e.read === true, title: c.reminderTitle,
        text: fill(c.reminderText, {item: itemsOf(c, s, order), store: where.store, window: where.windows, id: order.id}), link: {route: ORDER_ROUTE, query: {id: order.id}}});
    } else if (e.kind === 'deal-favourite' || e.kind === 'deal-ending') {
      // A deal alert (an example): a favourite that is on offer, or an item that is about to expire. It opens the item.
      const item = sourceOf(s, e.item);
      if (!item) continue;
      const link = {route: 's67.item', query: {code: item.code, from: 'discover'}};
      if (e.kind === 'deal-favourite') {
        list.push({id: e.id, kind: 'deal', at, read: e.read === true, title: c.dealTitle, text: fill(c.dealText, {item: item.product, rate: item.rate, store: item.branchName}), link});
      } else {
        list.push({id: e.id, kind: 'deal', at, read: e.read === true, title: c.endingTitle, text: fill(c.endingText, {item: item.product, date: item.expires}), link});
      }
    } else if (e.kind === 'payment-failed') {
      list.push({id: e.id, kind: 'payment', at, read: e.read === true, title: c.paymentFailedTitle, text: c.paymentFailedText, link: {route: CART, query: {}}});
    } else if (e.kind === 'hold-ended') {
      list.push({id: e.id, kind: 'hold', at, read: e.read === true, title: c.holdEndedTitle, text: c.holdEndedText, link: {route: HOLD_EXPIRED, query: {}}});
    }
  }

  // 3. What Grabt sent to shoppers. It opens Discover.
  for (const m of grabtMessages('shopper')) {
    const [y, mo, day] = m.on.split('-');
    list.push({id: `grabt:${m.id}`, kind: 'grabt', at: m.now ? null : {date: `${Number(day)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1]} ${y}`, time: '10:00'},
      read: false, session: !!m.now, title: m.title, text: m.text, link: {route: DISCOVER, query: {}}});
  }

  // 3a. Grabt's answer to the customer's chat; it stays in the list once read and opens the chat.
  const chat = chatOfShopper(s.account.customer.name), last = chat && chat.thread[chat.thread.length - 1];
  if (last && last.from === 'grabt') {
    const [y, mo, day] = last.on.split('-');
    list.push({id: `chat:${chat.id}:${chat.thread.length}`, kind: 'grabt', at: {date: `${Number(day)} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1]} ${y}`, time: last.time},
      read: chat.seen >= chat.thread.length, title: s.copy.help.chatReplyTitle, text: last.text, link: {route: 's76.chat', query: {}}});
  }

  // 3b. A store's answer to "Ask for offers".
  for (const r of requests()) {
    if (!r.mine || !['answered', 'none'].includes(r.status)) continue;
    const at = r.now ? null : {date: `${Number(r.answeredOn.slice(8))} Oct ${r.answeredOn.slice(0, 4)}`, time: '11:00'};
    list.push({id: `ask:${r.id}`, kind: 'offer-answer', at, read: false, session: !!r.now,
      title: r.offer ? `${r.storeName} sent you an offer` : `${r.storeName} has no offer now`,
      text: r.offer ? `${r.offer.name}, ${r.offer.rate}% off.` : 'You can ask again another day.',
      link: r.offer ? {route: 's67.item', query: {code: r.offer.code, from: 'discover'}} : {route: 's78.store', query: {branch: r.store}}});
  }

  // 4. An answer to a report about one of the customer's orders, from the store or from Grabt.
  for (const r of reportsOf()) {
    if (r.status !== 'handled' || !r.note || !s.orders.some(o => o.id === r.order)) continue;
    list.push({id: `report:${r.id}:${r.handledBy}`, kind: 'order', at: null, read: false, session: true, title: `Your report on ${r.order} was answered`,
      text: r.refund ? `${r.note} Refunded ${money(r.refund)}.` : r.note, link: {route: ORDER_ROUTE, query: {id: r.order}}});
  }

  // Newest first: this tab's events on top (the later one first), then by date and time.
  const stamp = n => (n.at ? dateValue(n.at.date) / 60000 + minutesOf(n.at.time) : Infinity);
  const sessionOnes = list.filter(n => n.session).reverse();
  const rest = list.filter(n => !n.session).sort((a, b) => stamp(b) - stamp(a));
  // The kinds the customer turned off in Settings are left out (orders, groups, deals; payment and hold notices always show).
  const prefs = notificationPrefsOf();
  const wanted = n => (n.kind === 'order' ? prefs.orders : n.kind === 'group' ? prefs.groups : n.kind === 'deal' ? prefs.deals : true);
  return [...sessionOnes, ...rest].filter(wanted).map(n => ({...n, unread: !allRead && (keep.has(n.id) || (!n.read && !seen.has(n.id))), when: whenText(c, s, n.at)}));
}

// One card: a link to what the notification concerns, with its unread dot, title, text and time. The dot is a mark; the screen-reader text says "new".
export function notificationCardHtml(s, n) {
  const c = s.copy.notifications;
  const query = new URLSearchParams(n.link.query).toString();
  return `<a class="note-card${n.unread ? ' is-unread' : ''}" href="#" data-route-to="${esc(n.link.route)}"${query ? ` data-query="${esc(query)}"` : ''}>` +
    (n.unread ? `<span class="note-dot" aria-hidden="true"></span><span class="sr-only">${esc(c.newLabel)}, </span>` : '') +
    `<span class="note-title">${esc(n.title)}</span><span class="product-meta">${esc(n.text)}</span><span class="product-meta note-time">${esc(n.when)}</span></a>`;
}
