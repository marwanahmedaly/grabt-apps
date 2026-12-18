// Shop data (customer app, flows 65 onward). The items are the approved discounts in fixtures/discount-shared.json, offered by
// fixtures/shop-catalog.json. A customer's price is the approved rate, or an approved promotion on that item, and nothing else.
// Cost is not sent to any screen. Example data only: no sales figures. A rating is counted only from the votes customers give here (ratingFor).
// The model is marketplace-like: one product (the stock batch's product name) can be offered by several stores. Each offer is an item with its
// own store, price and stock. The address decides which stores are in range; the screens list offers from those stores, one card per product
// (its best in-range offer), and the cart and the checkout hold offers from several stores, one order per store.
import {mergeGroupSteps, defaultLadderOf} from './shop-group-steps.js';
import {checkCode, codeOff} from './shop-promos.js';
import {shopLang, mergeCopy} from './shop-lang.js';
import {loadJson} from './data.js';
import {priceAt, round2, fill, customRate, approvedOffersOf} from './discount.js';
import {setShopMoney} from './shop-money.js';
import {initialsOf} from './picture.js';
import {distanceKm, distanceText} from './shop-distance.js';
import {mergeAddresses} from './shop-addresses.js';
import {loadDemo} from './demo-data.js';
import {loadOrg} from './org-data.js';
import {serviceFeeRate, serviceFeeFor, serviceLimitsOf, hiddenVotes} from './grabt-link.js';
// The logo the retailer added to a branch shows on that branch in the shop.
const ownMark = b => (b.brand === 'Al Noor Markets' && loadOrg().branches.find(x => x.name === b.name)?.logoPicture) || '';
import {overlay, overlayBaskets, marketNotice, bridgeOrder, bridgeCancel, bridgeLeave, OWN_STORE, SHOP_STATUS_KEY, SHOP_EVENTS_KEY} from './market-data.js';

// The shop's art: a catalogue file name is kept as it is; the templates draw it with artSvg (components/shop-art.js, from tools/shop-art.mjs).

// The tab bar's destinations. Each one is a state in flows-shop.json.
export const TAB_ROUTES = {home: 's65.home', map: 's80.offers-map', discover: 's65.discover', orders: 's72.orders', profile: 's70.profile'};
// Where an item, a card or the cart came from, so Back and Add to cart return there.
export const FROM_ROUTES = {home: 's65.home', map: 's80.offers-map', discover: 's65.discover', profile: 's70.profile', favourites: 's70.favourites', store: 's78.store', retailers: 's65.retailers'};

// Orders placed in this browser tab, and status changes such as a cancel. They are kept in sessionStorage for the prototype session.
// A state opened by its URL shows its own example data and places no order. Storage that is off or blocked is treated as empty.
const PLACED_KEY = 'grabt-shop-placed';
const STATUS_KEY = SHOP_STATUS_KEY;
const RATINGS_KEY = 'grabt-shop-ratings';
// The stars and the comment behind each vote (the vote itself stays 'up' for 4 and 5 stars, 'down' for 1 to 3: the retailer app and the Brain read it).
const STARS_KEY = 'grabt-shop-stars';
const MY_GROUPS_KEY = 'grabt-my-groups';
const EVENTS_KEY = SHOP_EVENTS_KEY;
const READ_KEY = 'grabt-notifications-read';
const PREFS_KEY = 'grabt-notification-prefs';

function readStore(key, fallback) {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null');
    return value === null ? fallback : value;
  } catch (err) {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // Storage is off: the screen still shows the order, but the order is not kept for the next screen.
  }
}

export const placedOrders = () => readStore(PLACED_KEY, []);

// Keeps an order once: placing the same order number again (a screen drawn twice) changes nothing.
export function savePlacedOrder(order) {
  const list = placedOrders();
  if (list.some(o => o.id === order.id)) return;
  writeStore(PLACED_KEY, [...list, order]);
  bridgeOrder(order);
  saveSessionEvent({id: `order:${order.id}:${order.status || 'ready'}`, kind: 'order', order: order.id, status: order.status || 'ready'});
}

// A delivery the store has sent out at least once (its history for an example order, or this tab's events).
export const wasSentOut = (id, history = []) => history.some(h => h.status === 'out') || sessionEventsOf().some(e => e.order === id && e.status === 'out');
// The statuses an order is still on its way in: a pickup that is ready, or a delivery being prepared, out, or not delivered yet.
export const isOpenStatus = status => ['ready', 'preparing', 'out', 'failed'].includes(status);
// The customer can cancel a pickup while it is ready, and a delivery until the store sends it out.
export const canCancel = o => !!o && (o.mode === 'delivery' ? o.status === 'preparing' && !wasSentOut(o.id, o.history) : o.status === 'ready');

// A status change (a cancel) is also a notification: the event is kept once for the order and the status.
export function setOrderStatus(id, status) {
  if (status === 'cancelled' && (wasSentOut(id) || ['collected', 'cancelled'].includes(readStore(STATUS_KEY, {})[id]))) return;
  writeStore(STATUS_KEY, {...readStore(STATUS_KEY, {}), [id]: status});
  if (status === 'cancelled') bridgeCancel(id);
  saveSessionEvent({id: `order:${id}:${status}`, kind: 'order', order: id, status});
}

// Reports a customer sends about an order (flow 74). The store reads them in the retailer app (Marketplace) and marks them handled.
const REPORTS_KEY = 'grabt-shop-reports';
// Reports the store already has (so the retailer's Marketplace list is never empty): one waiting, one handled.
const SEED_REPORTS = [
  {id: 'RPT-EX-1001-seed', order: 'EX-1001', kind: 'Pickup', text: 'The pickup code on my phone did not work at the counter', on: '2026-10-18', status: 'open'},
  {id: 'RPT-EX-1002-seed', order: 'EX-1002', kind: 'Quality', text: 'Two of the bananas were bruised when I collected them', on: '2026-10-17', status: 'handled', handledBy: 'Layla Haddad', handledOn: '2026-10-17', note: 'Refunded the bruised bananas at the till'},
  {id: 'RPT-EX-1003-seed', order: 'EX-1003', kind: 'Pickup', text: 'The order was cancelled and nobody told me why', on: '2026-10-15', status: 'handled', handledBy: 'Nora Aziz, Grabt', handledOn: '2026-10-16', note: 'The store ran out. Nothing was charged.', grabt: true},
  {id: 'RPT-EX-1007-seed', order: 'EX-1007', kind: 'Quality', text: 'The grapes at the bottom of the box were crushed', on: '2026-10-17', status: 'handled', handledBy: 'Nora Aziz, Grabt', handledOn: '2026-10-17', note: 'Sorry. SAR 3.50 is on its way back to you.', grabt: true, outcome: 'refunded', refund: 3.5, paidBy: 'store'},
];
export const reportsOf = () => readStore(REPORTS_KEY, null) || SEED_REPORTS;
export function saveReport({order, kind, text}) {
  const clean = String(text || '').trim();
  if (!order || clean.length < 10) return;
  const id = `RPT-${order}-${clean.length}-${[...clean].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 100000, 7)}`;
  const list = reportsOf();
  if (!list.some(r => r.id === id)) writeStore(REPORTS_KEY, [...list, {id, order, kind: kind || '', text: clean, on: '2026-10-18', status: 'open'}]);
}
// more: what Grabt adds when it answers (grabt, outcome, refund, paidBy). What the store had answered stays with the report.
export function resolveReport(id, by, note, more = {}) {
  writeStore(REPORTS_KEY, reportsOf().map(r => (r.id === id ? {...r, ...(r.status === 'handled' ? {storeBy: r.handledBy, storeNote: r.note} : {}), status: 'handled', handledBy: by, handledOn: '2026-10-18', note: String(note || '').trim(), ...more} : r)));
}

// The notifications that happen in this tab: {id, kind, ...references}, kept once by id (an order placed, cancelled or delivered; a group request
// answered; the admin starting checkout). The feed (components/shop-notifications.js) reads them with the example events and each order's history.
export const sessionEventsOf = () => readStore(EVENTS_KEY, []);
export function saveSessionEvent(event) {
  const list = sessionEventsOf();
  if (!list.some(e => e.id === event.id)) writeStore(EVENTS_KEY, [...list, event]);
}

// Which kinds of notification the customer wants: orders, groups and deals (Settings). Payment and hold notices are always shown. All on until changed.
export const notificationPrefsOf = () => ({orders: true, groups: true, deals: true, ...readStore(PREFS_KEY, {})});
export const saveNotificationPrefs = prefs => writeStore(PREFS_KEY, prefs);

// The notifications the customer has seen (ids): the page marks the unread ones read after it is drawn, so the visit that shows them still shows them as new.
export const notificationsReadOf = () => readStore(READ_KEY, []);
export function markNotificationsRead(ids) {
  const seen = notificationsReadOf();
  const next = [...new Set([...seen, ...ids])];
  if (next.length !== seen.length) writeStore(READ_KEY, next);
}

// The groups this customer is in (16 Nov 2026: the system puts the customer into their market's open group; there is no admin, request or code): one per
// group, {group, glines, buyers}: the market's group code, the customer's items in it (CODE:qty,...) and the buyers when they joined. Kept in this tab; the
// cart lists them (with the example's own group order), because a group order is not a cart line: the system charges every buyer when the group closes.
export const myGroupsOf = () => readStore(MY_GROUPS_KEY, []);
export function removeMyGroup(group) {
  writeStore(MY_GROUPS_KEY, myGroupsOf().filter(g => g.group !== group));
  // Leaving the store's own group takes the customer out of it on the retailer's side too.
  if (group === 'GRP-' + OWN_STORE) bridgeLeave();
}
export function saveMyGroup(group, glines = '', buyers = 1) {
  const list = myGroupsOf();
  if (!list.some(g => g.group === group)) writeStore(MY_GROUPS_KEY, [...list, {group, glines, buyers}]);
}

// The votes a customer gives after a collected order: one per order and item, "up" or "down", kept in this tab with the orders.
// Votes already given on collected marketplace orders (so a product has a rating from the start); the customer's own votes are added to them.
const SEED_VOTES = {'EX-1002:BAN-009': 'up', 'EX-0991:MLK-021': 'up', 'EX-0992:APL-004': 'down'};
export const allVotesOf = () => ({...SEED_VOTES, ...readStore(RATINGS_KEY, {})});
// A rating Grabt has hidden counts for nothing in the shop.
export const votesOf = () => { const hidden = hiddenVotes(); return Object.fromEntries(Object.entries(allVotesOf()).filter(([key]) => !hidden.includes(key))); };
export const voteKey = (orderId, code) => `${orderId}:${code}`;

// Keeps a rating once: a key that already has a vote is not changed. stars is 1 to 5 ('up' and 'down' read as 5 and 2).
export function saveVote(orderId, code, stars, comment = '') {
  const n = stars === 'up' ? 5 : stars === 'down' ? 2 : Number(stars);
  if (!Number.isInteger(n) || n < 1 || n > 5) return;
  const votes = allVotesOf(), key = voteKey(orderId, code);
  if (votes[key] !== undefined) return;
  writeStore(RATINGS_KEY, {...votes, [key]: n >= 4 ? 'up' : 'down'});
  writeStore(STARS_KEY, {...readStore(STARS_KEY, {}), [key]: {stars: n, comment: String(comment).trim().slice(0, 200)}});
}
const SEED_STARS = {'EX-1002:BAN-009': {stars: 5, comment: 'Ripe and sweet.'}, 'EX-0991:MLK-021': {stars: 4, comment: ''}, 'EX-0992:APL-004': {stars: 2, comment: 'A few were bruised.'}};
export function voteDetail(key, vote) {
  return {...SEED_STARS, ...readStore(STARS_KEY, {})}[key] || {stars: vote === 'up' ? 5 : 2, comment: ''};
}

// A rating is its distribution (dist: how many gave 5, 4, 3, 2 and 1 stars); the average, the count and the share of 4 and 5 come from it.
export function ratingOfDist(dist) {
  const count = dist.reduce((a, b) => a + b, 0);
  if (count === 0) return null;
  const sum = dist.reduce((a, n, i) => a + n * (5 - i), 0);
  return {dist, count, average: (Math.round((sum * 10) / count) / 10).toFixed(1), percent: Math.round(((dist[0] + dist[1]) * 100) / count)};
}
// A sample rating's distribution: its own, or one worked out from its share of 4 and 5 stars and its count.
function distOf(example) {
  if (example.dist) return example.dist;
  const up = Math.round((example.percent * example.count) / 100), down = example.count - up;
  const five = Math.round(up * 0.7), three = Math.ceil(down / 2), two = Math.ceil((down - three) / 2);
  return [five, up - five, three, two, down - three - two];
}

// The rating shown: the sample rating with the customers' own ratings counted on top, so a new one adds one; with no sample, theirs alone.
export function ratingWith(voted, example) {
  const parts = [voted && voted.dist, example && distOf(example)].filter(Boolean);
  return parts.length ? ratingOfDist([0, 1, 2, 3, 4].map(i => parts.reduce((n, d) => n + d[i], 0))) : null;
}

export function ratingFor(orders, votes, codes) {
  const dist = [0, 0, 0, 0, 0];
  for (const o of orders) {
    if (o.status !== 'collected') continue;
    for (const l of o.lines) {
      const key = voteKey(o.id, l.code), v = codes.includes(l.code) ? votes[key] : undefined;
      if (v === 'up' || v === 'down') dist[5 - voteDetail(key, v).stars] += 1;
    }
  }
  return ratingOfDist(dist);
}

// The order a customer can rate an item from: the first collected order with that item that has no vote yet, or null.
export function rateOrderFor(orders, votes, code) {
  return orders.find(o => o.status === 'collected' && o.lines.some(l => l.code === code) && votes[voteKey(o.id, code)] === undefined) || null;
}

// Every order the shop knows: the example orders from fixtures/shop-orders.json, then the orders placed in this tab. An order's owner is
// 'customer' (the example customer's own, and every order placed in this tab) or 'store' (another customer's order at a store: it takes
// stock and makes the top sellers, and it is not in the customer's Orders, rating or first-order rule). A status change (a cancel) replaces
// the status of its order. Each order has lines {code, qty, rate}; its prices come from the items. An order holds the lines of one store.
export function allOrders(exampleOrders) {
  const statuses = readStore(STATUS_KEY, {});
  const examples = exampleOrders.map(o => ({
    id: o.id,
    owner: o.owner === 'store' ? 'store' : 'customer',
    lines: [{code: o.code, qty: o.qty, rate: o.rate}],
    status: o.status,
    history: o.history || [],
    date: o.date,
    method: o.method,
    pickupCode: o.pickupCode,
    source: 'example',
    before: o.before === true,
    ...(o.mode === 'delivery' ? {mode: 'delivery', address: o.address, phone: o.phone, fee: o.fee, note: o.note || ''} : {}),
  }));
  return [...examples, ...placedOrders().map(o => ({...o, owner: 'customer'}))].map(o => ({...o, status: statuses[o.id] || o.status}));
}

// The quantity of one item that orders take, not counting cancelled orders. A basket line takes one of each of its items (baskets: the
// basket definitions, with their item codes), so a basket order takes the stock of its items too.
export function stockTaken(orders, code, baskets = []) {
  const takes = l => l.code === code || baskets.some(b => b.code === l.code && b.itemCodes.includes(code));
  return orders
    // An order marked "before" was placed before the shown quantity was counted, so it takes nothing from it.
    .filter(o => o.status !== 'cancelled' && !o.before)
    .reduce((n, o) => n + o.lines.filter(takes).reduce((m, l) => m + l.qty, 0), 0);
}

// The product a stock batch names, compared without case: the key that joins the offers of one product across stores.
export const productKeyOf = item => String(item.product || '').trim().toLowerCase();

// The best offer of each product among the given offers: the lowest price, a tie going to the nearer store. One per product, in the order the
// products first appear in the list.
export function bestOffers(items, order = items) {
  const best = new Map();
  for (const it of items) {
    const key = productKeyOf(it);
    const cur = best.get(key);
    if (!cur) best.set(key, it);
    else if (it.price < cur.price || (it.price === cur.price && it.km < cur.km)) best.set(key, it);
  }
  const keys = [];
  for (const it of order) {
    const key = productKeyOf(it);
    if (best.has(key) && !keys.includes(key)) keys.push(key);
  }
  return keys.map(key => best.get(key));
}

// Every in-range offer of the same product as an item, the cheapest first (the item page's "Also sold by").
export function offersOfProduct(s, item) {
  const key = productKeyOf(item);
  return s.rangeItems.filter(it => productKeyOf(it) === key)
    .sort((a, b) => a.price - b.price || a.km - b.km);
}

// The top sellers of the shop: the products with the most sold across their offers in range, most first (cancelled orders do not count;
// ties keep the catalogue's order). A product with no order takes the catalogue's own top list of the nearest store.
export function topSellersOf(s) {
  const counts = new Map();
  for (const order of s.allOrders) {
    if (order.status === 'cancelled') continue;
    for (const line of order.lines) counts.set(line.code, (counts.get(line.code) || 0) + line.qty);
  }
  const productCounts = new Map();
  for (const it of s.rangeItems) {
    const key = productKeyOf(it);
    productCounts.set(key, (productCounts.get(key) || 0) + (counts.get(it.code) || 0));
  }
  const ranked = s.products
    .map((item, index) => ({item, index, n: productCounts.get(productKeyOf(item)) || 0}))
    .filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n || a.index - b.index)
    .map(x => x.item);
  if (ranked.length > 0) return ranked;
  return (s.branchTopCodes || []).map(code => s.rangeItems.find(it => it.code === code)).filter(Boolean);
}

// A store's own top sellers: the items its orders hold (cancelled orders do not count; ties keep the store's order). The store page uses it.
export function storeTopSellersOf(s) {
  const counts = new Map();
  for (const order of s.branchOrders) {
    if (order.status === 'cancelled') continue;
    for (const line of order.lines) counts.set(line.code, (counts.get(line.code) || 0) + line.qty);
  }
  const ranked = s.storeItems
    .map((item, index) => ({item, index, n: counts.get(item.code) || 0}))
    .filter(x => x.n > 0)
    .sort((a, b) => b.n - a.n || a.index - b.index)
    .map(x => x.item);
  // A store with no example orders takes its top sellers from the catalogue (the reference's own list), in that order.
  if (ranked.length > 0) return ranked;
  return (s.branchTopCodes || []).map(code => s.storeItems.find(it => it.code === code)).filter(Boolean);
}

// The next example order number: EX- and the next number after the highest one in use.
export function nextOrderId(orders) {
  const top = orders.reduce((n, o) => Math.max(n, Number(String(o.id).replace(/\D/g, '')) || 0), 1003);
  return 'EX-' + (top + 1);
}

// The numbers of the orders one checkout places, one per store: the next number, then the numbers after it.
export function orderIdsFor(orders, count) {
  const first = Number(nextOrderId(orders).replace(/\D/g, ''));
  return Array.from({length: count}, (_, i) => 'EX-' + (first + i));
}

// The orders one checkout places: one per store in the lines, the nearest store first (the order the cart's groups have). Each has its id (the
// ids in that order), its lines at their rates (ordered), its store's figures (scopeOf: the mode from the modes parameter, the fee and the
// minutes), and its address (delivery only). Its total is orderTotals of its lines and fee.
export function checkoutOrdersOf(s, idText, orderedLines, address) {
  const ids = String(idText || '').split(',').filter(Boolean);
  const byStore = new Map();
  for (const l of orderedLines) {
    const code = sourceOf(s, l.code).branch;
    if (!byStore.has(code)) byStore.set(code, []);
    byStore.get(code).push(l);
  }
  return [...byStore.keys()]
    .sort((a, b) => s.stores.get(a).km - s.stores.get(b).km)
    .map((code, i) => {
      const store = scopeOf(s, code);
      const delivery = store.mode === 'delivery';
      return {id: ids[i] || '', code, store, lines: byStore.get(code), mode: store.mode,
        fee: delivery ? store.deliveryFee : 0, address: delivery ? address : ''};
    });
}

// An example pickup code for a placed order. Prototype data, not a real code.
export const pickupCodeFor = id => String((Number(String(id).replace(/\D/g, '')) * 37) % 9000 + 1000);

// The prices of an order's lines: each line at its rate, the before figure at the original price, and the totals.
export function orderTotals(s, lines, order = {}) {
  const rows = lines.map(l => {
    const item = sourceOf(s, l.code);
    const unit = priceAt({original: item.original}, l.rate);
    return {item, qty: l.qty, rate: l.rate, unit, lineBefore: round2(item.original * l.qty), lineTotal: round2(unit * l.qty)};
  });
  const before = round2(rows.reduce((n, r) => n + r.lineBefore, 0));
  const total = round2(rows.reduce((n, r) => n + r.lineTotal, 0));
  // A delivery order carries its fee as it was paid (order.fee, 0 when waived). A pickup order has no fee.
  const delivery = order.mode === 'delivery';
  const fee = delivery ? round2(order.fee || 0) : 0;
  // Grabt's service fee, on the items after discounts, at the rate the order was placed with.
  const service = round2(serviceFeeFor(total, 'SA', order.id ? order.date : '', 1, {rate: order.serviceRate ?? undefined, limits: order.serviceLimits || (order.id ? {min: null, max: null} : undefined)}));
  // A promo code placed with the order takes its percent off the goods (shop-promos.js).
  const off = order.promoCode ? codeOff(s, order.promoCode, total) : 0;
  return {rows, before, total, savings: round2(before - total), count: lines.reduce((n, l) => n + l.qty, 0),
    delivery, fee, service, serviceRate: order.serviceRate ?? serviceFeeRate(order.id ? order.date : ''), serviceLimits: order.serviceLimits || (order.id ? {min: null, max: null} : serviceLimitsOf('SA')), ...(order.pointsOff ? {pointsOff: order.pointsOff} : {}), ...(off ? {codeOff: off, codeName: order.promoCode} : {}),
    payable: round2(total + fee + service - (order.pointsOff || 0) - off)};
}

// The rate an item is sold at (its approvedRate) is an approved preset (10, 20, 30), or a custom rate with its own approval: the same rate,
// and approved by someone other than the requester (self-approval is denied). A custom rate follows the custom percentage rule of the
// discount pieces (above 0, at most 100, up to two decimals). Returns the problem as text, or null when the rate is fine.
export function approvedRateProblem(entry, shared) {
  const rate = entry.approvedRate;
  // 0 is no reduction: the price is the original (no tag, no struck price, no approval needed).
  if (rate === 0) return null;
  if (shared.presets.includes(rate)) return null;
  const approval = entry.customApproval;
  if (!approval) return `${entry.code} approved rate ${rate}% is not a preset and has no approval`;
  if (Number(approval.rate) !== rate) return `${entry.code} approval is for ${approval.rate}%, not ${rate}%`;
  if (customRate(String(rate)) === null) return `${entry.code} custom rate ${rate}% is not a valid percentage`;
  const who = name => String(name || '').trim().toLowerCase();
  if (who(approval.requestedBy) === '' || who(approval.approvedBy) === '') return `${entry.code} custom rate needs a requester and an approver`;
  if (who(approval.requestedBy) === who(approval.approvedBy)) return `${entry.code} custom rate is approved by its requester (self-approval is denied)`;
  return null;
}

// The modes a store can be shown in: "delivery" or "pickup". modes=CODE:mode,CODE:mode reads one mode per store; anything else is dropped.
export function parseModes(text) {
  const out = {};
  for (const part of String(text || '').split(',')) {
    const [code, mode] = part.split(':');
    if (code && (mode === 'delivery' || mode === 'pickup')) out[code] = mode;
  }
  return out;
}

// The units held by other customers: holds=CODE:n,CODE:n. A code with a whole number of units above 0 counts; anything else is dropped.
export function parseHolds(text) {
  const out = {};
  for (const part of String(text || '').split(',')) {
    const [code, n] = part.split(':');
    if (code && Number.isInteger(Number(n)) && Number(n) > 0) out[code] = Number(n);
  }
  return out;
}

// Loads everything a shop screen reads: the copy, the catalog, the example account, the orders (with the placed ones), the pickup
// windows, the stores and the offers. The address (the addr parameter, else the state's, else the selected one) decides the stores in range:
// those within catalog.radiusKm. Every offer is in s.items (its store's own figures, and the stock left after every order); s.rangeItems
// are the offers of the stores in range; s.products is the best in-range offer of each product. The active store (the branch parameter, else
// the state's, else the nearest in range, else the first) is the one a store page, the map and a Back link name; s.storeItems are its offers.
// Each store's own figures are in s.stores (see scopeOf). Every promotion must be an approved rate at or above cost, or the shop stops.
export function loadShop(params = new URLSearchParams(), view = {}) {
  // The retailer's stock is loaded first, so the shop and the retailer's screens are one business even when the shop is opened first.
  return Promise.all([loadJson('shop-copy.json'), loadJson('shop-catalog.json'), loadJson('shop-account.json'),
    loadJson('discount-shared.json'), loadJson('shop-orders.json'), loadJson('shop-baskets.json'), loadJson('shop-notifications.json'), loadDemo().catch(() => null),
    shopLang(params) === 'ar' ? loadJson('shop-copy-ar.json') : Promise.resolve(null)])
    .then(([copyEn, catalog0, account, shared0, example, basketFile0, notifFile, , copyAr]) => {
      const copy = mergeCopy(copyEn, copyAr);
      const basketFile = overlayBaskets(basketFile0);
      // Al Olaya's items kept in Inventory follow the retailer's live marketplace offers (components/market-data.js).
      const {catalog, shared} = overlay(catalog0, shared0);
      setShopMoney(copy.money);
      // The windows a customer can choose: on, and not full (the retailer sets them and their capacity in the Marketplace area). Every window keeps its label.
      const windowLabel = Object.fromEntries(shared.pickupWindows.map(w => [w.value, w.label]));
      const windows = shared.pickupWindows.filter(w => w.active !== false && !w.full).map(w => ({value: w.value, label: w.label}));
      for (const p of catalog.promotions) {
        const entry = catalog.items.find(e => e.code === p.item);
        const batch = entry && shared.batches[entry.code];
        if (!batch) throw new Error(`promotion ${p.code} is for an item that is not in discount-shared.json`);
        if (!shared.presets.includes(p.rate)) throw new Error(`promotion ${p.code} is not an approved rate`);
        if (priceAt(batch, p.rate) < batch.cost) throw new Error(`promotion ${p.code} is below cost`);
      }
      // An example order's history ends in its status and its date, in order, with a time on every step. An example event has a known kind and a time.
      for (const o of example.orders) {
        const h = o.history || [];
        const last = h[h.length - 1];
        if (h.length > 0 && (last.status !== o.status || last.date !== o.date)) throw new Error(`order ${o.id}: its history does not end in its status and date`);
        if (h.some(step => !['ready', 'preparing', 'out', 'failed', 'collected', 'cancelled'].includes(step.status) || !/^\d{2}:\d{2}$/.test(step.time || ''))) throw new Error(`order ${o.id}: a history step has an unknown status or no time`);
      }
      for (const e of notifFile.events) {
        if (!['group-dropped', 'group-open', 'payment-failed', 'hold-ended', 'pickup-reminder', 'deal-favourite', 'deal-ending'].includes(e.kind) || !/^\d{2}:\d{2}$/.test(e.time || '') || !e.date) throw new Error(`notification ${e.id}: unknown kind or no date and time`);
      }
      const everyOrder = allOrders(example.orders);
      const customerAll = everyOrder.filter(o => o.owner === 'customer');
      const votes = votesOf();
      const radiusKm = Number(catalog.radiusKm) || 5;

      // The address: the addr parameter, else the state's addr, else the customer's selected address.
      const addresses = mergeAddresses(account.customer.addresses, params.has('addrs') ? params.get('addrs') : (view.addrs || ''));
      const wantedAddress = params.has('addr') ? params.get('addr') : (view.addr !== undefined ? view.addr : account.customer.selectedAddress);
      const address = addresses.find(a => a.id === wantedAddress) || addresses.find(a => a.id === account.customer.selectedAddress) || addresses[0];

      // The baskets' codes, branches and items, read before the items: an item's stock takes one of each item of a basket the orders hold.
      // A basket is offered only while it beats its items bought one by one and stays above their cost. The retailer's own offers (overlay) can change an item's price, so a
      // basket that stops being a deal is left out of the shop, and a group step that stops being one is dropped, instead of stopping the shop.
      const dealOf = def => {
        const its = def.itemCodes.map(c => ({e: catalog.items.find(x => x.code === c), b: shared.batches[c]}));
        if (its.some(x => !x.e || !x.b)) return null;
        const original = round2(its.reduce((n, x) => n + x.b.original, 0)), cost = round2(its.reduce((n, x) => n + x.b.cost, 0)), one = round2(its.reduce((n, x) => n + priceAt(x.b, x.e.approvedRate), 0));
        return rate => { const pr = priceAt({original}, rate); return pr >= cost && pr < one; };
      };
      const basketDefs = basketFile.baskets.map(b => ({ratingExample: b.ratingExample || null, code: b.code, branch: b.branch, itemCodes: b.items, title: b.title, rate: b.rate, pickup: b.pickup, groupSteps: b.groupSteps || []}))
        .filter(def => { const ok = dealOf(def); return !ok || ok(def.rate); })
        .map(def => { const ok = dealOf(def); return ok ? {...def, groupSteps: def.groupSteps.filter((st, i) => i === 0 || ok(st.rate))} : def; });
      const branchOfCode = code => (catalog.items.find(e => e.code === code) || basketDefs.find(b => b.code === code) || {}).branch;
      const priorAt = code => view.priorOrder === true || customerAll.some(o => o.lines.some(l => branchOfCode(l.code) === code));
      const modeMap = parseModes(params.get('modes') || view.modes || '');
      const modeParam = params.get('mode') || view.mode || '';
      // Units other customers hold for 10 minutes while they pay (holds=CODE:n, an example; the prototype has no other customer). A held unit is not for sale.
      const heldMap = parseHolds(params.get('holds') || view.holds || '');

      // Each store, with its distance from the address, its fee and its mode. The mode: the modes parameter for that store, else the mode
      // parameter, else the store's own default; delivery only where the store offers it.
      const stores = new Map();
      const branches = catalog.branches.map(b => {
        const km = distanceKm(address, b);
        const delivery = {offered: b.delivery?.offered === true, fee: Number(b.delivery?.fee || 0), minutes: b.delivery?.minutes || '',
          minOrder: Number(b.delivery?.minOrder ?? catalog.group.singleMinOrder)};
        // Group buyers arrive within the hour, so a delivering branch's longest time must be 60 minutes or less.
        if (delivery.offered && Number((delivery.minutes.match(/(\d+)\s*min/) || [])[1]) > 60) throw new Error(`branch ${b.code} delivery takes more than an hour`);
        const firstOrder = !priorAt(b.code);
        const requested = modeMap[b.code] || modeParam || b.defaultMode || '';
        const mode = requested === 'delivery' && delivery.offered ? 'delivery' : 'pickup';
        const codes = catalog.items.filter(e => e.branch === b.code).map(e => e.code);
        const ctx = {
          code: b.code, name: b.name, brand: b.brand, address: b.address || '', lat: b.lat, lng: b.lng,
          km, distance: distanceText(km), inRange: km <= radiusKm,
          picture: b.picture, hero: b.hero || '', logo: ownMark(b) || b.logo || '', brandEta: b.brandEta || '', brandRank: b.brandRank,
          pickupMinutes: b.pickupMinutes || '', defaultMode: b.defaultMode || '', sponsored: b.sponsored === true,
          sections: b.sections || 'categories', topCodes: b.topCodes || [], itemCount: codes.length,
          delivery, firstOrder, mode, deliveryFee: mode === 'delivery' && !firstOrder ? delivery.fee : 0,
          rating: ratingWith(ratingFor(customerAll, votes, codes), b.ratingExample),
        };
        stores.set(b.code, ctx);
        return ctx;
      });
      const nearby = branches.filter(b => b.inRange).sort((a, b) => a.km - b.km);
      const inRange = new Set(nearby.map(b => b.code));

      // Every offer: the item's own figures, the store it is from, and the stock left after every order of it.
      // An offer published in the back office in this tab (approvedOffersOf) sets that product's approved rate: its group steps keep the steps above the new
      // rate, and the first step is one buyer at it. Only an approved preset counts; a product inside a basket, or a rate that puts the price below cost, keeps its own.
      const approved = approvedOffersOf();
      const inBasket = new Set(basketDefs.flatMap(b => b.itemCodes));
      const approvedEntryOf = raw => {
        const rate = approved[raw.code];
        const batch = shared.batches[raw.code];
        if (!rate || !batch || rate === raw.approvedRate || inBasket.has(raw.code) || !(shared.presets || []).includes(rate) || priceAt(batch, rate) < batch.cost) return raw;
        return {...raw, approvedRate: rate, groupSteps: [{buyers: 1, rate}, ...(raw.groupSteps || []).filter(st => st.buyers > 1 && st.rate > rate)]};
      };
      const items = catalog.items.map(rawEntry => {
        const entry = approvedEntryOf(rawEntry);
        const batch = shared.batches[entry.code];
        if (!batch) throw new Error(entry.code + ' is not in discount-shared.json');
        const store = stores.get(entry.branch);
        const price = priceAt(batch, entry.approvedRate);
        const listing = batch.listingExample;
        // The shop's sample stock (17 Dec 2026): an offer may list fewer units than the batch example, so the low and sold-out tags have real cases.
        const listedQty = entry.listedQty !== undefined ? entry.listedQty : listing.qty;
        // The rate the shop sells at is an approved preset or a custom rate with its own approval; its price is not below cost; the listed quantity is not more than the units.
        const rateProblem = approvedRateProblem(entry, shared);
        if (rateProblem) throw new Error(rateProblem);
        if (price < batch.cost) throw new Error(`${entry.code} approved price is below cost`);
        if (listing.qty > batch.units) throw new Error(`${entry.code} lists more units than it has`);
        // An item on its use-by date, or past it, is never offered: the example data must not hold one.
        if (daysUntil(example.today, batch.expires) <= 0) throw new Error(`${entry.code} is on or past its use-by date and must not be offered`);
        // The lowest price in the last 30 days, when the catalogue holds one: a price above zero and not above the original.
        const lowest30 = entry.lowest30 == null ? null : Number(entry.lowest30);
        if (lowest30 !== null && !(lowest30 > 0 && lowest30 <= batch.original)) throw new Error(`${entry.code} lowest 30-day price is not a price below the original`);
        // The group steps: the first is one buyer at the item's own approved rate (0 for an item with no approved rate, its regular price), so a
        // lone buyer pays the individual price. Each later step is an approved preset, higher than the step before it, for more buyers, and
        // below the individual price. No group price is below the cost. A step that breaks any of these stops the shop.
        // Every item can join its group: its own steps and the market's default ladder, the better of the two (components/shop-group-steps.js). Only an item that cannot be sold now has none.
        const merged = entry.noGroup ? [] : mergeGroupSteps({first: entry.approvedRate, own: (entry.groupSteps || []).filter(st => st.buyers > 1), defaults: defaultLadderOf(catalog.group, entry.branch),
          ok: r => shared.presets.includes(r) && priceAt(batch, r) < price && priceAt(batch, r) >= batch.cost});
        const groupSteps = merged.map(st => ({buyers: st.buyers, rate: st.rate, price: priceAt(batch, st.rate)}));
        groupSteps.forEach((st, i) => {
          if (i === 0 && (st.buyers !== 1 || st.rate !== entry.approvedRate)) throw new Error(`${entry.code} group steps must start at one buyer, at its own approved rate`);
          if (i > 0) {
            const prev = groupSteps[i - 1];
            if (!shared.presets.includes(st.rate)) throw new Error(`${entry.code} group step ${st.rate}% is not an approved rate`);
            if (st.buyers <= prev.buyers || st.rate <= prev.rate) throw new Error(`${entry.code} group steps must rise in buyers and rate`);
            if (st.price >= price) throw new Error(`${entry.code} group step ${st.rate}% is not below the individual price`);
          }
          if (st.price < batch.cost) throw new Error(`${entry.code} group step ${st.rate}% is below cost`);
        });
        return {
          groupSteps,
          code: entry.code,
          branch: entry.branch,
          branchName: store.name,
          branchLogo: store.logo,
          inRange: inRange.has(entry.branch),
          km: store.km,
          category: entry.category,
          product: batch.product,
          size: entry.size || '',
          lowest30,
          original: batch.original,
          rate: entry.approvedRate,
          price,
          saving: round2(batch.original - price),
          listed: listedQty,
          left: Math.max(0, listedQty - stockTaken(everyOrder, entry.code, basketDefs) - (heldMap[entry.code] || 0)),
          expires: batch.expires,
          shelfDays: shelfDaysOf(catalog, entry),
          description: listing.description,
          pickup: listing.pickup,
          pickupLabel: windowLabel[listing.pickup] || '',
          photo: entry.picture,
          photoAlt: entry.pictureAlt,
          // A picture that loads after its tile is in view (the video shows the bag placeholder on these tiles): see productCardHtml.
          photoLate: entry.photoLoad === 'late',
          initials: initialsOf(batch.product),
          // The rating counted from the votes (null until a customer rates it), the order the customer can rate it from ('' when none), and
          // paid placement.
          // Whether the item has an approved promotion: the Promotions category lists these.
          promoted: catalog.promotions.some(p => p.item === entry.code),
          rating: ratingWith(ratingFor(customerAll, votes, [entry.code]), entry.ratingExample),
          rateOrder: (rateOrderFor(customerAll, votes, entry.code) || {}).id || '',
          sponsored: entry.sponsored === true,
        };
      });
      // A sold-out offer (nothing left after the orders and the units other customers hold) is not shown anywhere (16 Nov 2026): not in the lists, the
      // shelves, the search or the store page. It stays in s.items, so an order or a cart line that names it still reads.
      const rangeItems = items.filter(it => it.inRange && it.left > 0);
      const products = bestOffers(rangeItems);
      // Discover's collections: the catalogue's themes, matched by product name (an offer's code belongs to one store). Each keeps its product
      // names (keys) for the item filter, the number of stores in range that offer them, and one photo from an offer in range. A theme is listed
      // on Discover (browseCollections) when at least two stores in range offer its products; a single-store shelf stays on its store's page.
      const collectionValueOf = label => String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const themes = (catalog.collections || []).map(col => {
        const keys = [...new Set(items.filter(it => col.items.includes(it.code)).map(it => productKeyOf(it)))];
        const offers = rangeItems.filter(it => keys.includes(productKeyOf(it)));
        return {value: collectionValueOf(col.label), label: col.label, keys, stores: new Set(offers.map(it => it.branch)).size,
          photo: offers.length ? offers[0].photo : ''};
      });

      // The active store: the branch parameter, else the state's, else the nearest in range, else the first branch.
      const requestedCode = params.get('branch') || view.branch || '';
      const active = stores.get(requestedCode) || nearby[0] || stores.get(catalog.branches[0].code);
      const storeItems = items.filter(it => it.branch === active.code && it.left > 0);

      // The baskets. Each is checked against its items and the shared figures, and a break stops the shop (as the promotions do): 3 to 5 different
      // items at its branch, an approved preset rate, a price at or above the items' cost and below the items bought one by one at their approved
      // prices, and a pickup window. The end is the earliest use-by date of its items; the basket has ended when that date is before the example's
      // today. The basket is priced like an item: its original is the items' originals, its price the rate applied to them (never a typed price).
      const todayTime = Date.parse(example.today);
      const useBy = text => Date.parse(`${text} ${String(example.today).slice(-4)}`);
      const baskets = basketDefs.map(def => {
        const store = stores.get(def.branch);
        const members = def.itemCodes.map(code => items.find(it => it.code === code));
        if (!store) throw new Error(`basket ${def.code} is for a branch that is not in the catalogue`);
        if (def.itemCodes.length < 3 || def.itemCodes.length > 5 || new Set(def.itemCodes).size !== def.itemCodes.length) throw new Error(`basket ${def.code} must hold 3 to 5 different items`);
        if (members.some(it => !it || it.branch !== def.branch)) throw new Error(`basket ${def.code} holds an item that is not at its branch`);
        if (!shared.presets.includes(def.rate)) throw new Error(`basket ${def.code} rate ${def.rate}% is not an approved rate`);
        if (!windowLabel[def.pickup]) throw new Error(`basket ${def.code} has no pickup window ${def.pickup}`);
        const original = round2(members.reduce((n, it) => n + it.original, 0));
        const cost = round2(def.itemCodes.reduce((n, code) => n + shared.batches[code].cost, 0));
        const approvedSum = round2(members.reduce((n, it) => n + it.price, 0));
        const price = priceAt({original}, def.rate);
        if (price < cost) throw new Error(`basket ${def.code} is below cost`);
        if (price >= approvedSum) throw new Error(`basket ${def.code} is not below its items bought one by one`);
        const ends = members.reduce((best, it) => (best === null || useBy(it.expires) < useBy(best.expires) ? it : best), null).expires;
        const ended = useBy(ends) < todayTime;
        const saving = round2(original - price);
        // Group buying: the first step is the basket's own price (one buyer, its rate), and each further step is a higher rate for more buyers.
        // Each step is an approved preset, its price is not below cost and is below the items bought one by one, and the buyers rise.
        const groupSteps = mergeGroupSteps({first: def.rate, own: def.groupSteps.filter(st => st.buyers > 1), defaults: defaultLadderOf(catalog.group, def.branch),
          ok: r => shared.presets.includes(r) && priceAt({original}, r) < approvedSum && priceAt({original}, r) >= cost}).map(st => ({buyers: st.buyers, rate: st.rate, price: priceAt({original}, st.rate)}));
        if (groupSteps.length > 0 && (groupSteps[0].buyers !== 1 || groupSteps[0].rate !== def.rate)) throw new Error(`basket ${def.code} group steps must start at one buyer, at its own rate`);
        groupSteps.forEach((st, i) => {
          if (!shared.presets.includes(st.rate)) throw new Error(`basket ${def.code} group step ${st.rate}% is not an approved rate`);
          if (i > 0 && (st.buyers <= groupSteps[i - 1].buyers || st.rate < groupSteps[i - 1].rate)) throw new Error(`basket ${def.code} group steps must rise in buyers and rate`);
          if (st.price < cost) throw new Error(`basket ${def.code} group step ${st.rate}% is below cost`);
          if (st.price >= approvedSum) throw new Error(`basket ${def.code} group step ${st.rate}% is not below its items bought one by one`);
        });
        return {
          basket: true, code: def.code, branch: def.branch, brand: store.brand, branchName: store.name, branchLogo: store.logo, km: store.km,
          inRange: inRange.has(def.branch) && !ended, ended, ends,
          product: def.title, category: 'basket', size: '', original, rate: def.rate, price, saving,
          percent: Math.round((saving * 100) / original),
          // What the items cost bought one by one at their own prices, and what the basket saves against them (the customer's comparison).
          itemsPrice: approvedSum, youSave: round2(approvedSum - price),
          itemCodes: def.itemCodes, items: members,
          left: Math.min(...members.map(it => it.left)),
          groupSteps, promoted: false, sponsored: false, rating: ratingWith(null, def.ratingExample), rateOrder: '', lowest30: null,
          pickup: def.pickup, pickupLabel: windowLabel[def.pickup],
          photo: '', photoAlt: '', photoLate: false, description: '', initials: '',
        };
      });
      const activeCodes = new Set([...storeItems.map(e => e.code), ...baskets.filter(b => b.branch === active.code).map(b => b.code)]);
      // The store's orders: they take the store's stock and make its top sellers.
      const branchOrders = everyOrder.filter(o => o.lines.every(l => activeCodes.has(l.code)));
      const lowestShown = storeItems.length > 0 && storeItems.every(it => it.lowest30 !== null && it.lowest30 === it.original);

      // The best promotion in range: the banner. Promotions of the stores out of range are not offered.
      const promotions = catalog.promotions.filter(p => inRange.has(branchOfCode(p.item)));
      const best = promotions.reduce((b, p) => (b === null || p.rate > b.rate ? p : b), null);
      const bannerPromo = best && {code: best.code, rate: best.rate, product: items.find(it => it.code === best.item).product};

      // The top rate of a store: its highest approved rate, from its items and its promotions.
      const topRateOf = code => Math.max(0, ...catalog.items.filter(e => e.branch === code).map(e => e.approvedRate),
        ...catalog.promotions.filter(p => branchOfCode(p.item) === code).map(p => p.rate));
      for (const b of branches) b.topRate = topRateOf(b.code);

      const welcome = active.firstOrder && active.delivery.offered;
      return {
        copy, catalog, account, windows, marketNotice: marketNotice(), items, rangeItems, products, storeItems, lowestShown, bannerPromo, promotions,
        // The baskets: every basket (its lines read it by code), the ones on offer in range (Home and Discover), and the active store's (its page).
        baskets, browseBaskets: baskets.filter(b => b.inRange && b.left > 0), storeBaskets: baskets.filter(b => b.branch === active.code && b.inRange && b.left > 0),
        exampleEvents: notifFile.events,
        orders: customerAll, branchOrders, accountOrders: customerAll, allOrders: everyOrder,
        address, addresses, radiusKm, stores, branches, nearby,
        // The active store. Its figures are the store page's and the map's (mode, fee, first-order rule and the delivery terms).
        mode: active.mode, firstOrder: active.firstOrder, deliveryFee: active.deliveryFee, welcome,
        branchDelivery: active.delivery,
        today: example.today,
        partners: catalog.partners || [],
        localShops: catalog.localShops,
        offersMap: catalog.offersMap,
        branchCode: active.code,
        topRate: active.topRate,
        branch: active.name,
        branchAddress: active.address,
        brand: active.brand,
        branchDistance: active.distance,
        branchPicture: active.picture,
        // The store's hero: its own picture when the branch has one (the reference's hero frame), else the card picture.
        branchHero: active.hero || active.picture,
        branchLogo: active.logo,
        branchSponsored: active.sponsored,
        branchRating: active.rating,
        today: example.today,
        // The customer's own votes on these items, newest order first, as the Reviews screen lists them.
        votesFor: codes => customerAll.filter(o => o.status === 'collected').flatMap(o => o.lines.filter(l => codes.includes(l.code) && votes[voteKey(o.id, l.code)])
          .map(l => ({...voteDetail(voteKey(o.id, l.code), votes[voteKey(o.id, l.code)]), code: l.code, name: '', date: o.date, you: true}))).reverse(),
        branchSections: active.sections,
        branchTopCodes: active.topCodes,
        branchPickupMinutes: active.pickupMinutes,
        modes: modeMap,
        // Themed collections (the reference's grid sections): a collection's items that belong to the active store; empty ones are not shown.
        collections: (catalog.collections || []).map(c => ({label: c.label, items: c.items.filter(code => activeCodes.has(code))}))
          .filter(c => c.items.length > 0),
        discoverCollections: themes,
        browseCollections: themes.filter(t => t.stores >= 2),
        categories: catalog.categories,
      };
    });
}

// The store's own figures as the screens read them, for one store: a copy of the screen's data that names this store's mode, fee, delivery
// and distance. A card, a tile or a cart group uses it so each item shows its own store's terms.
export function scopeOf(s, code) {
  const c = s.stores && s.stores.get(code);
  if (!c) return s;
  return {...s, mode: c.mode, deliveryFee: c.deliveryFee, firstOrder: c.firstOrder, branchDelivery: c.delivery,
    branch: c.name, brand: c.brand, branchCode: c.code, branchDistance: c.distance, branchAddress: c.address, branchLogo: c.logo,
    branchPickupMinutes: c.pickupMinutes, branchPicture: c.picture, branchRating: c.rating, branchSponsored: c.sponsored, topRate: c.topRate};
}

// The offers that match a Discover or Groceries view: the search text, the category, the savings (20 = 20% or more), the pickup window and, when
// v.keys is given, the collection (the product names it holds, by productKeyOf).
export function offersMatching(items, v) {
  const q = String(v.q || '').trim().toLowerCase();
  return items.filter(it =>
    (v.category === 'all' || (v.category === 'promotions' ? it.promoted : it.category === v.category)) &&
    (v.savings !== '20' || it.rate >= 20) &&
    (v.pickup === 'any' || it.pickup === v.pickup) &&
    (v.ending !== '2' || daysUntil(v.today, it.expires) <= 2) &&
    (!v.keys || v.keys.includes(productKeyOf(it))) &&
    (q === '' || [it.product, it.code, it.description].some(t => t.toLowerCase().includes(q))));
}

// The order of a list's cards: recommended keeps the given order; the sorts read each card's own price or saving.
export function sortItems(items, sort, today = '') {
  const order = {
    ending: (a, b) => daysUntil(today, a.expires) - daysUntil(today, b.expires),
    savings: (a, b) => b.saving - a.saving,
    nearest: (a, b) => a.km - b.km,
    'top-rated': (a, b) => ((b.rating && b.rating.average) || 0) - ((a.rating && a.rating.average) || 0),
    discount: (a, b) => (b.rate || 0) - (a.rate || 0),
    'price-low': (a, b) => a.price - b.price,
    'price-high': (a, b) => b.price - a.price,
  }[sort];
  return order ? [...items].sort(order) : items;
}

// The cards of a Discover or Groceries list: the offers that match the view, one card per product with its best matching offer (the lowest
// price, then the nearest), in the catalogue's order, then sorted. The sort reads the card's offer, so a card and its place agree.
export function listProducts(all, v) {
  return sortItems(bestOffers(offersMatching(all, v), all), v.sort, v.today);
}

// One item by its code, or null.
export const itemByCode = (s, code) => s.items.find(it => it.code === code) || null;

// A line's source by its code: the item (its offer), or the basket (BSK- codes), or null. A basket is priced like an item: its original is the
// sum of its items' originals and its rate an approved preset. So the cart, the checkout and the orders read one figure set for both.
export function sourceOf(s, code) {
  return s.items.find(it => it.code === code) || (s.baskets || []).find(b => b.code === code) || null;
}

// Whether a cart or order line takes a code: the item itself, or a basket that holds the item.
const holdsCode = (s, lineCode, code) => lineCode === code || (s.baskets || []).some(b => b.code === lineCode && b.itemCodes.includes(code));

// The units of an item code that a list of lines takes (its own lines and the baskets that hold it).
export function unitsOf(s, lines, code) {
  return lines.reduce((n, l) => n + (holdsCode(s, l.code, code) ? l.qty : 0), 0);
}

// How many more of a line the cart can take: for each item the line takes, its stock less what the other lines take of that item.
export function lineLeftOf(s, lines, line) {
  const src = sourceOf(s, line.code);
  const codes = src.basket ? src.itemCodes : [line.code];
  return Math.min(...codes.map(code => itemByCode(s, code).left - (unitsOf(s, lines, code) - line.qty)));
}

// Group buying (flow 71). A group is named by its code: GRP- and the item's code. Each buyer pays the price of the highest step the
// group has reached; a group that has closed has no group price.
export const groupCodeFor = code => 'GRP-' + code;
// The item or basket a group code names (a basket with group steps has its own group, GRP-BSK-…). Null when no group has that code.
export function groupSourceFor(s, groupCode) {
  const text = String(groupCode || '').trim().toUpperCase();
  return s.items.find(it => it.groupSteps.length > 0 && groupCodeFor(it.code) === text)
    || (s.baskets || []).find(b => b.groupSteps.length > 0 && groupCodeFor(b.code) === text) || null;
}
// The step reached by a number of buyers: the highest step at or below that number, or null when none is reached.
export function groupStepFor(item, buyers) {
  return item.groupSteps
    .filter(st => st.buyers <= buyers)
    .reduce((best, st) => (!best || st.buyers > best.buyers ? st : best), null);
}

// The cart is in the URL as cart=CODE:qty,CODE:qty (a basket's code is BSK-). A line with an unknown code or a quantity below 1 is dropped, and
// a quantity above what is left is cut to what is left. The lines are counted in order against the stock of each item, so a basket line (one of
// each of its items) and an item line never take more than the stock. So the cart on screen always matches the items for sale.
export function parseCart(text, s) {
  const lines = [];
  const taken = new Map();
  for (const part of String(text || '').split(',')) {
    const [code, qtyText] = part.split(':');
    const src = sourceOf(s, code);
    const wanted = Number(qtyText);
    if (!src || !Number.isInteger(wanted) || wanted < 1 || lines.some(l => l.code === code)) continue;
    const codes = src.basket ? src.itemCodes : [code];
    const qty = Math.min(wanted, ...codes.map(c => itemByCode(s, c).left - (taken.get(c) || 0)));
    if (qty < 1) continue;
    for (const c of codes) taken.set(c, (taken.get(c) || 0) + qty);
    lines.push({code, qty});
  }
  return lines;
}

// The cart's lines for the screens: the offers and baskets in range only. removed = the lines the URL holds for offers out of range (the address
// has changed since they were added); the screen says so.
export function cartLinesOf(s, text) {
  const parsed = parseCart(text, s);
  const lines = parsed.filter(l => sourceOf(s, l.code).inRange);
  return {lines, removed: parsed.length - lines.length};
}

// The cart lines that ask for more than is left (other customers hold some, or the stock changed): the text's wanted quantity and what is left to take.
// The payment step shows them instead of the payment methods, so no hold starts on units that are not there.
export function shortLinesOf(s, text) {
  const got = parseCart(text, s);
  const out = [];
  const seen = new Set();
  for (const part of String(text || '').split(',')) {
    const [code, qtyText] = part.split(':');
    const src = sourceOf(s, code);
    const wanted = Number(qtyText);
    if (!src || !src.inRange || !Number.isInteger(wanted) || wanted < 1 || seen.has(code)) continue;
    seen.add(code);
    const have = (got.find(l => l.code === code) || {qty: 0}).qty;
    if (have < wanted) out.push({item: src, wanted, got: have});
  }
  return out;
}

// The store a checkout is for (16 Nov 2026): the store parameter when that store has lines in the cart, else the nearest store's. '' for an empty cart.
export function checkoutStoreOf(s, lines, wanted) {
  const groups = cartGroups(s, lines);
  return (groups.find(g => g.code === wanted) || groups[0] || {code: ''}).code;
}
// The cart lines of one store, and the cart without them (what stays in the cart after that store is paid for).
export const storeLinesOf = (s, lines, code) => lines.filter(l => sourceOf(s, l.code).branch === code);
export const otherLinesOf = (s, lines, code) => lines.filter(l => sourceOf(s, l.code).branch !== code);
// A pickup window by its value ('' when it is not one of the shop's windows).
export const windowOf = (s, value) => s.windows.find(w => w.value === value) || null;

export const cartText = lines => lines.map(l => `${l.code}:${l.qty}`).join(',');

// The lines of a placed order in the URL: ordered=CODE:qty:rate,... (the rate is the rate the line was paid at).
export const orderedText = lines => lines.map(l => `${l.code}:${l.qty}:${l.rate}`).join(',');

// Reads ordered=CODE:qty:rate. A line with an unknown code, a quantity below 1 or a rate that is not an approved rate or a promotion
// on that item is dropped, so an order in the URL always has the prices the items were approved at.
export function parseOrdered(text, s) {
  const lines = [];
  for (const part of String(text || '').split(',')) {
    const [code, qtyText, rateText] = part.split(':');
    const item = sourceOf(s, code);
    const qty = Number(qtyText);
    const rate = Number(rateText);
    if (!item || !Number.isInteger(qty) || qty < 1) continue;
    const promoRate = s.promotions.some(p => p.item === code && p.rate === rate);
    const groupRate = item.groupSteps.some(st => st.rate === rate);
    if (rate !== item.rate && !promoRate && !groupRate) continue;
    lines.push({code, qty, rate});
  }
  return lines;
}

// The same cart with one item set to qty. A quantity below 1 removes the line; a new item is added at the end.
export function cartWithQty(lines, code, qty) {
  const has = lines.some(l => l.code === code);
  const next = has ? lines.map(l => (l.code === code ? {code, qty} : l)) : [...lines, {code, qty}];
  return cartText(qty < 1 ? next.filter(l => l.code !== code) : next);
}

// The cart in groups by store, the nearest store first: each group holds its store's code, its store figures (s.stores) and its lines.
export function cartGroups(s, lines) {
  const groups = new Map();
  for (const l of lines) {
    const src = sourceOf(s, l.code);
    if (!groups.has(src.branch)) groups.set(src.branch, []);
    groups.get(src.branch).push(l);
  }
  return [...groups.entries()]
    .map(([code, ls]) => ({code, store: s.stores.get(code), lines: ls}))
    .sort((a, b) => a.store.km - b.store.km);
}

// A fire offer's timer (16 Nov 2026): a few products and baskets (catalog.fireOffers) have a time left, in hours, that has nothing to do with their use-by date. It is worked
// out from the example clock (the example's today and the status row's time), so it does not tick: it changes with the state, not with time. When the end time has passed
// the offer is renewed for another cycle, so there is always a time left (in the real app the offer would end and the item would go). null for an item or basket with no timer.
export function fireOfferOf(s, code) {
  const def = (s.catalog.fireOffers || {})[code];
  const ends = def && String(def.endsAt).match(/^(\d{1,2} \w{3}), (\d{2}):(\d{2})$/);
  const now = String(s.copy.shell.statusTime).match(/^(\d{1,2}):(\d{2})$/);
  if (!ends || !now) return null;
  const year = String(s.today).slice(-4);
  const end = Date.parse(`${ends[1]} ${year}`) / 60000 + Number(ends[2]) * 60 + Number(ends[3]);
  const from = Date.parse(s.today) / 60000 + Number(now[1]) * 60 + Number(now[2]);
  const cycle = def.cycleHours * 60;
  const left = end > from ? end - from : cycle - ((from - end) % cycle);
  const minutes = Math.min(left, cycle);
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return {minutes, cycleMinutes: cycle, share: minutes / cycle, text: h > 0 ? (m > 0 ? `${h} h ${m} min` : `${h} h`) : `${m} min`};
}

// The product's whole shelf life in days (an example value for its category; the prototype has no production dates). A category without one stops the shop.
function shelfDaysOf(catalog, entry) {
  const days = catalog.shelfLifeDays && catalog.shelfLifeDays[entry.category];
  if (!Number.isInteger(days) || days < 1) throw new Error(`product ${entry.code} has no shelf life for its category "${entry.category}"`);
  return days;
}

// The dates card of the item page: the production date (the use-by date less the shelf life), the use-by date, the shelf life and the share of it still left
// (0 to 1). Dates read "20 Oct 2026". An item on its use-by date or past it is never offered (the loader stops the shop), so the share is always above 0.
export function datesOf(s, item) {
  const year = String(s.today).slice(-4);
  const end = new Date(`${item.expires} ${year}`);
  const start = new Date(end); start.setDate(start.getDate() - item.shelfDays);
  const show = d => d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
  return {produced: show(start), expires: show(end), shelfDays: item.shelfDays, share: Math.min(1, daysUntil(s.today, item.expires) / item.shelfDays)};
}

// Days left before an item's use-by date ("21 Oct"), counted from the example's today: 0 on the day. The year is today's. Null when the date does not read.
export function daysUntil(today, expires) {
  const end = Date.parse(`${expires} ${String(today).slice(-4)}`);
  return Number.isFinite(end) ? Math.round((end - Date.parse(today)) / 86400000) : null;
}
export const daysLeftOf = (s, expires) => daysUntil(s.today, expires);

// A copy of the screen's data with each store at a chosen mode (pick(code) is "delivery" or "pickup"; delivery only where the store offers it, and its
// fee as the store's first-order rule gives it). The cart shows every store at pickup (the mode is chosen at checkout, step one); that step shows the
// mode the customer chose there (the modes parameter), pickup when none was chosen.
function withModes(s, pick) {
  const stores = new Map([...s.stores].map(([code, c]) => {
    const mode = pick(code) === 'delivery' && c.delivery.offered ? 'delivery' : 'pickup';
    return [code, {...c, mode, deliveryFee: mode === 'delivery' && !c.firstOrder ? c.delivery.fee : 0}];
  }));
  return {...s, stores};
}
export const pickupView = s => withModes(s, () => 'pickup');
export const chosenModesView = s => withModes(s, code => s.modes[code] || 'pickup');

// The modes of the stores in the cart, as the modes parameter reads them (CODE:mode,...), with one store's mode set to mode.
export function modesText(s, lines, code = '', mode = '') {
  return cartGroups(s, lines).map(g => `${g.code}:${g.code === code && mode ? mode : g.store.mode}`).join(',');
}

// When an item is collected, as text: its pickup window, or in delivery mode the store's delivery time (the same for every item of the store).
export function slotTextOf(s, item, mode = s.mode) {
  return mode === 'delivery'
    ? fill(s.copy.card.delivery, {minutes: s.branchDelivery.minutes})
    : fill(s.copy.card.pickup, {window: item.pickupLabel});
}

// The approved promotion a promo code names (case ignored), or null.
export function promoFor(s, code) {
  const text = String(code || '').trim().toUpperCase();
  return text ? (s.promotions.find(p => p.code === text) || null) : null;
}

// The cart's rows and figures. A row's rate is its item's approved rate, or the promotion's rate when the promo code is for that item.
// Before discounts less savings is the total, and the total is the sum of the rows.
export function cartTotals(s, lines, promoCode) {
  const promo = promoFor(s, promoCode);
  const rows = lines.map(l => {
    const item = sourceOf(s, l.code);
    const promoOn = !!promo && promo.item === item.code;
    const rate = promoOn ? promo.rate : item.rate;
    const unit = priceAt({original: item.original}, rate);
    return {item, qty: l.qty, rate, unit, promoOn, left: lineLeftOf(s, lines, l), lineBefore: round2(item.original * l.qty), lineTotal: round2(unit * l.qty)};
  });
  const before = round2(rows.reduce((n, r) => n + r.lineBefore, 0));
  const total = round2(rows.reduce((n, r) => n + r.lineTotal, 0));
  const service = round2(serviceFeeFor(total, 'SA'));
  // An account promo code (shop-promos.js) that is good now takes its percent off the goods, unless the code is an item promotion.
  const check = !promo && promoCode ? checkCode(s, promoCode) : {kind: 'none'};
  const off = check.kind === 'ok' ? codeOff(s, promoCode, total) : 0;
  return {
    rows, before, total, service, serviceRate: serviceFeeRate(), serviceLimits: serviceLimitsOf('SA'), codeOff: off, codeName: off ? check.code.code : '', codeCheck: check.kind,
    codeInfo: check.code || null,
    savings: round2(before - total),
    count: lines.reduce((n, l) => n + l.qty, 0),
    promo,
    promoApplied: rows.some(r => r.promoOn),
    // The delivery fee of the screen's mode (0 for pickup, and free on the first order): payable is the total the customer pays.
    delivery: s.mode === 'delivery',
    fee: s.deliveryFee || 0,
    waived: s.mode === 'delivery' && s.firstOrder === true,
    payable: round2(total + (s.deliveryFee || 0) + service - off),
  };
}

// The whole cart across its stores: each store's group with its own mode and fee, and the figures added up. The promo code applies to
// the one item it names, wherever that item is. The total the customer pays is the sum of the groups' payable figures.
export function cartAllTotals(s, lines, promoCode) {
  const groups = cartGroups(s, lines).map(g => ({...g, t: cartTotals(scopeOf(s, g.code), g.lines, promoCode)}));
  const sum = key => round2(groups.reduce((n, g) => n + g.t[key], 0));
  const total = sum('total');
  const fee = round2(groups.reduce((n, g) => n + (g.t.delivery ? g.t.fee : 0), 0));
  const service = sum('service');
  return {
    groups, service,
    rows: groups.flatMap(g => g.t.rows),
    before: sum('before'),
    total,
    savings: round2(sum('before') - total),
    count: lines.reduce((n, l) => n + l.qty, 0),
    promo: promoFor(s, promoCode),
    promoApplied: groups.some(g => g.t.promoApplied),
    delivery: groups.some(g => g.t.delivery),
    fee,
    waived: groups.some(g => g.t.waived),
    codeOff: sum('codeOff'), codeName: (groups.find(g => g.t.codeOff) || {t: {}}).t.codeName || '', codeCheck: (groups[0] || {t: {}}).t.codeCheck || 'none',
    payable: round2(total + fee + service - sum('codeOff')),
  };
}

// The green dots on the tab bar (the reference shows them on Discover and Profile). Discover has one while the shop has a promotion to
// see (the same promotion as the Discover banner). My Orders has one (it was on Account until 17 Dec 2026, but the order is listed in My Orders) while an order of the example customer is ready for pickup, at any
// store (the note on Notifications). Each dot carries its text, so it is never the only sign. Returns the text for each dot, or '' for no dot.
export function tabDotsOf(s) {
  return {
    discover: s.bannerPromo ? s.copy.shell.dotDiscover : '',
    orders: s.accountOrders.some(o => o.status === 'ready') ? s.copy.shell.dotProfile : '',
  };
}
