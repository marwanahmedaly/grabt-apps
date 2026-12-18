// Marketplace bridge (owner, 25 Nov 2026): the customer shop and the retailer's stores are one business. Al Olaya's shop items (store OLY) that name a batch
// kept in Inventory are sold only while the retailer has a live approved offer on that batch, marked "show in the marketplace", at that offer's rate
// and for no more than the units Inventory can sell. A shop order for such an item becomes a customer order in Sales (it reserves the units), and a shop
// cancel cancels it. Items the retailer does not keep in Inventory stay as the example market of other stores.
import {serviceFeeRate, serviceLimitsOf} from './grabt-link.js';
import {peekDemo, available} from './demo-data.js';
import {isLive, stateOf, batchOf, costOf, priceAt, loadOffers, marketOf, shopUnitsOf} from './offers-data.js';
import {loadSales, saveSales, createOrder, cancelOrder, dayIso, saleableUnits, isMarketOrder, timeNow, duplicateOf} from './sales-data.js';
import {addPoints, usableOn, balanceOf, valueOf} from './loyalty-data.js';
import {priceAt as rateAt} from './discount.js';
import {companyName} from './settings-data.js';
import {beforeVat, belowCost} from './vat.js';
import {loadMarket, closedToday, windowOf as storeWindow, openRound, stepsFor, ladderOf, priceLine, groupingOff, joinRound, leaveRound, basketPhase, basketBlock, promoPhase, ALIAS, inventoryCodeOf, shopCodeOf, OWN_STORE as OWN, SHOP_ITEMS, PRESETS, feeSar, singleMinSar} from './market-store.js';
import {MAIN, HERE} from './place.js';
import {grabtSuspended, grabtHold} from './grabt-link.js';

export const OWN_STORE = OWN;
export {ALIAS, inventoryCodeOf, shopCodeOf};
// Where the customer app keeps an order's status and its notifications (components/shop-data.js reads the same keys).
export const SHOP_STATUS_KEY = 'grabt-shop-status';
export const SHOP_EVENTS_KEY = 'grabt-shop-events';
// The shop's item code for a batch kept in Inventory under another code (the shop catalog was drawn before Inventory).

// The live, listed offer on an Inventory batch, or null. A below-cost offer is shown too: the approver accepted the loss when approving it.
export function listedOffer(code, demo = peekDemo(), O = loadOffers()) {
  const b = demo && demo.stock.find(x => x.code === code);
  if (!b || !O || marketOf(O).paused || closedToday(loadMarket()) || grabtSuspended()) return null;
  const o = O.offers.find(x => x.batch === code && x.listed && isLive(x, demo) && !grabtHold(x.id));
  return o || null;
}
// Why an approved offer is not showing to customers, or ''.
// The products the customer shop has a page for. Only the shop uses this; the retailer's Marketplace treats every offer the same.
const hasShopPage = code => Object.keys(ALIAS).concat(['YOG-018', 'BAN-009']).some(k => inventoryCodeOf(k) === code);
export function hiddenReason(o, demo = peekDemo()) {
  if (grabtSuspended()) return 'Grabt suspended the store';
  if (grabtHold(o.id)) return `By Grabt: ${grabtHold(o.id).reason}`;
  if (marketOf(loadOffers()).paused) return 'The marketplace is paused';
  if (closedToday(loadMarket())) return 'The store is closed today';
  if (!o.listed) return 'Not shown in the marketplace';
  if (!isLive(o, demo)) return stateOf(o, demo) === 'paused' ? 'The offer is paused' : 'The offer is over';
  return '';
}

// '18 Oct, 21:00', as the customer's screens write a closing time.
export const closeText = c => `${Number(c.date.slice(8, 10))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(c.date.slice(5, 7)) - 1]}, ${c.time}`;
// The shop customer joins the branch's group with these items (CODE:qty,...), or changes them. token names this one join, so showing the same screen again
// (a reload, the Back button) does not join a second time.
export function bridgeJoin(linesText, {address, phone, token, time = '12:00'}) {
  try {
    if (!peekDemo()) return null;
    const done = JSON.parse(sessionStorage.getItem('grabt-group-joins') || '[]'), key = `${token}|${linesText}`;
    if (done.includes(key)) return null;
    const M = loadMarket();
    const lines = String(linesText || '').split(',').map(x => x.split(':')).filter(x => x[0] && Number(x[1]) > 0).map(([code, qty]) => ({code, qty: Number(qty)}))
      .filter(l => !priceLine(M, l.code, l.qty, 1).why);
    if (!lines.length) return null;
    const r = joinRound(M, {key: 'shop', name: 'You (shop customer)', address, phone, pay: 'card', joinedOn: dayIso(0), lines}, {date: dayIso(0), time});
    if (!r.error) sessionStorage.setItem('grabt-group-joins', JSON.stringify([...done, key]));
    return r;
  } catch (e) { return null; }
}
export function bridgeLeave() {
  try { sessionStorage.removeItem('grabt-group-joins'); return leaveRound(loadMarket(), 'shop'); } catch (e) { return false; }
}

// The catalog and the discount batches the shop reads, with Al Olaya's Inventory items overlaid (copy on write: the loaded files are not changed).
export function overlay(catalog, shared) {
  // The sales records are opened first: their reservations count from the first screen, not only from the second (14 Dec 2026).
  loadSales();
  const demo = peekDemo(), O = loadOffers(), M = loadMarket();
  if (!demo) return {catalog, shared};
  const batches = {...shared.batches};
  // The branch's group: any item of this branch that is on sale can join, with or without a group price of its own (the default ladder gives it steps, components/shop-group-steps.js).
  const round = openRound(M), others = round ? round.members.filter(x => x.key !== 'shop') : [], mine = round ? round.members.find(x => x.key === 'shop') : null;
  const items = catalog.items.map(raw => {
    if (raw.branch !== OWN_STORE) return raw;
    const ic = inventoryCodeOf(raw.code), b = batchOf(demo, ic), fb = shared.batches[raw.code];
    // A suspended store sells nothing, kept in Inventory or not.
    if (grabtSuspended() && fb) { batches[raw.code] = {...fb, listingExample: {...fb.listingExample, qty: 0}}; return {...raw, groupSteps: [], noGroup: true}; }
    if (!b || !fb) return raw;
    const o = listedOffer(ic, demo, O);
    if (!o) { batches[raw.code] = {...fb, units: Math.max(fb.units, 0), listingExample: {...fb.listingExample, qty: 0}}; return {...raw, groupSteps: [], noGroup: true}; }
    const original = o.original / 100, price = priceAt(o.original, o.rate) / 100, cost = Math.min(Number(costOf(b)) / 100, Math.floor(beforeVat(price) * 100) / 100);   // the shop stops on a price under cost, so for a loss it floors the cost at the offer price before VAT (the real cost stays in Inventory)
    const nb = {...fb, original, cost, units: b.places ? available(b) : b.onHand, listingExample: {...fb.listingExample, qty: Math.max(0, Math.min(shopUnitsOf(o, demo), saleableUnits(demo, b.productCode)))}};
    batches[raw.code] = nb;
    const steps = stepsFor(M, raw.code, o).filter((st, i) => i === 0 || (shared.presets.includes(st.rate) && !belowCost(rateAt(nb, st.rate), cost)));
    const entry = {...raw, approvedRate: o.rate, groupSteps: steps};
    if (!shared.presets.includes(o.rate)) entry.customApproval = {rate: o.rate, requestedBy: o.by, approvedBy: o.decidedBy};
    return entry;
  });
  // The store profile, the pickup windows and the retailer's promotion codes (components/market-store.js).
  const st = M.store, S0 = loadSales();
  // The market's own name is the business name kept in Settings.
  const own = catalog.branches.find(b => b.code === OWN_STORE), partners = (catalog.partners || []).map(p => (own && p.logo === own.logo ? {...p, name: companyName()} : p));
  const branches = catalog.branches.map(b => (b.code !== OWN_STORE ? b : {...b, brand: companyName(), name: st.name, address: st.address || b.address, delivery: {offered: !!st.delivery, fee: feeSar(M), minutes: `${st.fromMin}-${st.toMin} min`, minOrder: singleMinSar(M)}, pickupMinutes: `${st.pickupFrom}–${st.pickupTo} min`}));
  // What the customer's app knows about this branch's group: the other members and their goods, when it closes, and the customer's own items in it.
  const code = 'GRP-' + OWN_STORE, without = o2 => { const c = {...(o2 || {})}; delete c[code]; return c; };
  const goods = others.reduce((n, m) => n + m.lines.reduce((k, l) => k + priceLine(M, l.code, l.qty, round.members.length, demo, O).total, 0), 0) / 100;
  const group = {...catalog.group, defaultSteps: {...(catalog.group.defaultSteps || {}), [OWN_STORE]: ladderOf(M)}, minOrder: Number(st.minOrder), windowHours: Number(st.groupHours), freeDeliveryFrom: Number(st.freeFrom), leaveFine: Number(st.leaveFine), rangeKm: Number(st.rangeKm),
    buyers: {...without(catalog.group.buyers), ...(others.length ? {[code]: others.length} : {})}, amounts: {...without(catalog.group.amounts), ...(others.length ? {[code]: goods} : {})},
    live: {[code]: {member: !!mine, lines: mine ? mine.lines.map(l => `${l.code}:${l.qty}`).join(',') : '', closes: round ? closeText(round.closes) : '', token: round ? round.id : `after-${M.seq.group}`, off: groupingOff(M)}},
    mineLines: mine ? mine.lines.map(l => `${l.code}:${l.qty}`).join(',') : ''};
  const pickupWindows = M.windows.map(w => ({value: w.id, label: `${w.label} · ${w.from}–${w.to}`, active: w.active, full: windowLoad(S0, w.id) >= w.capacity}));
  // The standing codes come from the store, so one that is stopped, or has not started, leaves the shop.
  const standing = new Set(M.promos.filter(p => p.standing).map(p => p.code)), base = (catalog.promotions || []).filter(p => !standing.has(p.code));
  const have = new Set(base.map(p => p.code));
  const promos = M.promos.filter(p => promoPhase(p) === 'live' && !have.has(p.code) && (p.standing || items.some(e => e.code === p.item) && batches[p.item] && PRESETS.includes(p.rate) && !belowCost(priceAt(batches[p.item].original * 100, p.rate), batches[p.item].cost * 100))).map(p => ({code: p.code, item: p.item, rate: p.rate}));
  return {catalog: {...catalog, items, branches, partners, group, promotions: [...base, ...promos]}, shared: {...shared, batches, pickupWindows}};
}
// The baskets the shop knows: the catalog's own and the retailer's live ones that can be shown.
export function overlayBaskets(file) {
  const demo = peekDemo(), O = loadOffers(), M = loadMarket();
  if (!demo || !O) return file;
  const own = M.baskets.filter(b => basketPhase(b) === 'live' && b.items.every(c => SHOP_ITEMS.includes(c)) && !basketBlock(M, b, demo, O) && !closedToday(M) && !marketOf(O).paused && !grabtSuspended() && !b.items.some(c => O.offers.some(o => o.batch === inventoryCodeOf(c) && grabtHold(o.id)))).map(b => ({code: b.id, branch: OWN_STORE, title: b.title, rate: b.rate, pickup: b.pickup, items: b.items, groupSteps: b.steps && b.steps.length ? b.steps : [{buyers: 1, rate: b.rate}]}));
  return {...file, baskets: [...file.baskets.filter(b => !String(b.code).startsWith('BSK-R')), ...own]};
}
// Marketplace orders waiting in a pickup window (it takes only its capacity).
export const windowLoad = (S, id) => marketOrders(S).filter(o => o.status === 'open' && o.mk && o.mk.window === id).length;
// What customers are told when the shop cannot take orders now, or ''.
export function marketNotice() {
  const O = loadOffers(), M = loadMarket();
  if (grabtSuspended()) return `${companyName()} is not taking orders right now.`;
  if (marketOf(O).paused) return `The marketplace is paused: ${String(marketOf(O).note || '').replace(/[.!?]+$/, '')}.`;
  if (closedToday(M)) return `${M.store.name} is closed today. Offers come back on its next opening day.`;
  return '';
}
export const pickupCodeOf = id => String((Number(String(id).replace(/\D/g, '')) * 37) % 9000 + 1000);

// A placed shop order becomes a customer order in Sales for the lines of Al Olaya that are kept in Inventory.
export function bridgeOrder(order, demo = peekDemo(), O = loadOffers()) {
  try {
    if (!demo || !O || !order || order.source === 'example') return null;
    const S = loadSales(), note = `Marketplace order ${order.id}`;
    if (S.orders.some(x => x.note === note)) return null;
    const lines = [];
    for (const l of order.lines || []) {
      const basket = loadMarket().baskets.find(x => x.id === l.code);
      for (const c of basket ? basket.items : [l.code]) {
        const b = demo.stock.find(x => x.code === inventoryCodeOf(c));
        const o = b && O.offers.find(x => x.batch === b.code && x.listed && (x.status === 'approved' || x.status === 'ended'));
        if (!b || !o) continue;
        const price = priceAt(o.original, basket ? l.rate || basket.rate : o.rate);
        const same = lines.find(x => x.product === b.productCode);
        if (same) { same.price = Math.floor((same.price * same.qty + price * l.qty) / (same.qty + l.qty)); same.qty += l.qty; }
        else lines.push({product: b.productCode, name: b.product, unit: 'Unit', price, qty: l.qty});
      }
    }
    if (!lines.length) return null;
    // What the customer chose is kept as they chose it: delivery or pickup, the address and phone, the fee, the payment, and the pickup window.
    const M = loadMarket(), delivery = order.mode === 'delivery';
    const free = M.windows.find(w => w.active && windowLoad(S, w.id) < w.capacity);
    const r = createOrder(S, demo, {walkin: `Marketplace customer · ${order.id}`, channel: 'Online', pickup: dayIso(0), note, lines, method: delivery ? 'delivery' : 'pickup', address: order.address || '', market: true}, {name: 'Marketplace', role: 'System'});
    if (!r.order) return null;
    r.order.serviceRate = order.serviceRate ?? serviceFeeRate();
    r.order.serviceLimits = order.serviceLimits ?? serviceLimitsOf('SA');
    // The shop customer is found by their phone number: the order earns points for them, and any they used come off their balance now.
    const member = duplicateOf(S, order.account || '');
    if (member) {
      r.order.member = member.id;
      if (order.points) addPoints(member, 'spend', -order.points, r.order.id);
    }
    const base = {code: order.pickupCode || pickupCodeOf(order.id), pay: order.method || 'card', ...(member && order.points ? {points: order.points} : {})};
    if (delivery) {
      const fee = Math.round(Number(order.fee || 0) * 100);
      r.order.mk = {...base, fee, ...(fee ? {} : {feeNote: order.group ? 'with the group' : 'on the first order'}), minutes: `${M.store.fromMin}-${M.store.toMin} min`, at: timeNow(S), phone: order.phone || ''};
    } else {
      const want = storeWindow(M, order.windowId || '');
      r.order.mk = {...base, window: want && want.active ? want.id : (free ? free.id : '')};
    }
    saveSales(S);
    return r.order;
  } catch (e) { return null; }
}
export function bridgeCancel(orderId) {
  try {
    const S = loadSales(), o = S.orders.find(x => x.note === `Marketplace order ${orderId}` && x.status === 'open');
    // A delivery the store has sent out stays with the store: the customer can no longer cancel it.
    if (o && o.method === 'delivery' && (!['pending', 'assigned'].includes(o.delivery.state) || o.delivery.attempts.length)) return;
    if (o) cancelOrder(S, o, 'The customer cancelled in the shop');
  } catch (e) { /* the shop order is cancelled either way */ }
}
// Every marketplace order: the ones customers placed in the shop and the ones made when a group was closed.
export const marketOrders = (S = loadSales()) => S.orders.filter(isMarketOrder);
export const groupCodeOf = order => (order && order.mk && order.mk.group) || '';
// Where an order came from, and who it is for, as the Marketplace screens name them.
export const orderSourceOf = order => (groupCodeOf(order) ? `Group order · ${groupCodeOf(order)}` : `Shop order ${shopOrderIdOf(order)}`);
export const buyerOf = order => String((order && order.who) || '').replace(/^Marketplace customer · /, '').replace(/ · group .+$/, '');

// What the retailer does to a marketplace order in Sales reaches the customer: a hand-over is a collected order (the customer can rate it), a cancel is a
// cancelled one. The same two records the shop writes itself (status and notification), so the customer's Orders, order page and bell all follow.
export const shopOrderIdOf = order => { const m = /^Marketplace order (.+)$/.exec(String((order && order.note) || '')); return m ? m[1] : ''; };
export const SHOP_NOTES_KEY = 'grabt-shop-notes';
// A delivery also passes through preparing (again, after a new time), out and failed.
const DELIVERY_STEPS = ['preparing', 'out', 'failed', 'collected', 'cancelled'];
export function pushShopStatus(order, status, reason = '') {
  const id = shopOrderIdOf(order), delivery = !!order && order.method === 'delivery';
  if (HERE !== MAIN || !id || !(delivery ? DELIVERY_STEPS : ['collected', 'cancelled']).includes(status)) return false;
  try {
    const read = (k, d) => { try { return JSON.parse(sessionStorage.getItem(k) || 'null') ?? d; } catch (e) { return d; } };
    // The message from the store belongs to the latest step: a step without one clears it.
    const notes = read(SHOP_NOTES_KEY, {});
    notes[id] = reason;
    sessionStorage.setItem(SHOP_NOTES_KEY, JSON.stringify(notes));
    sessionStorage.setItem(SHOP_STATUS_KEY, JSON.stringify({...read(SHOP_STATUS_KEY, {}), [id]: status}));
    // A delivery can go out and fail more than once, so each try has its own notification.
    const tries = ((order.delivery || {}).attempts || []).length;
    const again = delivery && ['preparing', 'out', 'failed'].includes(status) ? `:${status === 'out' ? tries + 1 : tries}` : '';
    const ev = read(SHOP_EVENTS_KEY, []), eid = `order:${id}:${status}${again}`;
    if (!ev.some(e => e.id === eid)) sessionStorage.setItem(SHOP_EVENTS_KEY, JSON.stringify([...ev, {id: eid, kind: 'order', order: id, status, ...(reason ? {reason} : {})}]));
    return true;
  } catch (e) { return false; }
}
// What the customer's app shows for a marketplace order in Sales.
export function customerStatusOf(order) {
  const delivery = order.method === 'delivery';
  if (order.status === 'handed') return delivery ? 'Delivered' : 'Collected';
  if (order.status === 'cancelled') return order.mk && order.mk.missed ? 'Cancelled, not collected' : 'Cancelled';
  return delivery ? {out: 'On its way', failed: 'Could not deliver'}[order.delivery.state] || 'Preparing' : 'Ready for pickup';
}

// What the shop customer can use at this checkout: their points at this business, or null when the shop is another store's.
export function shopPointsOf(store, phone, payable) {
  if (store !== OWN_STORE || !peekDemo() || !loadOffers()) return null;
  const member = duplicateOf(loadSales(), phone);
  if (!member) return null;
  const most = usableOn(member, Math.round(payable * 100));
  return {balance: balanceOf(member), most, off: valueOf(most) / 100};
}
