// What the retailer does every day on the marketplace (owner, 26 Nov 2026): the orders queue by pickup window with a pickup-code hand-over, missed pickups and
// substitutions; closing the branch's group; the marketplace money; what sold and what did not; suggested listings; and what needs attention now (shop and Inventory
// disagreeing, late pickups, groups closing). Reads Sales, Inventory, Offers and the market store; writes only through their own functions.
import {discountOf, tierIndex} from './grabt-link.js';
import {loadSales, saveSales, setPicked, handOver, cancelOrder, createOrder, orderOf, saleableUnits, openSessions, TODAY_ISO, dayIso, netOf, totalsOf, handoverLines, isMarketOrder, isDelivery, marketPayOf, deliveryFeeOf, handoverTotal, payOf, timeNow, deliveryLate, readyToGo, unassign} from './sales-data.js';
import {outcomeOf} from './offers-outcomes.js';
import * as O from './offers-data.js';
import {grabtRefunds} from './grabt-link.js';
import {marketOrders, shopOrderIdOf, pushShopStatus, hiddenReason, inventoryCodeOf, pickupCodeOf} from './market-data.js';
import {marketReports} from './market-feedback.js';
import {loadMarket, saveMarket, openRound, roundOf, membersOf, roundFigures, roundPhase, minOf, tellShop, windowOf, mayRun, mayServe, feeOf, basketPhase, basketBlock, shopCodeOf, promoPhase, feeSar} from './market-store.js';
import {loadTeam} from './team-data.js';
import {expiryRows} from './offers-data.js';
import {MAIN, HERE} from './place.js';

const T0 = () => loadTeam();
export const mkOf = o => o.mk || {};

// ---------- the orders queue ----------
// A pickup goes waiting, picking, ready, collected (or missed). A delivery goes waiting, picking, ready to send, out for delivery, delivered (or failed).
export const QUEUE = {waiting: ['warning', 'Waiting'], picking: ['neutral', 'Picking'], ready: ['success', 'Ready'], send: ['warning', 'To send'], assigned: ['neutral', 'Assigned'], out: ['neutral', 'Delivering'], failed: ['danger', 'Delivery failed'], collected: ['success', 'Collected'], delivered: ['success', 'Delivered'], missed: ['danger', 'Not collected'], cancelled: ['neutral', 'Cancelled']};
export function queueStage(o) {
  if (o.status === 'handed') return isDelivery(o) ? 'delivered' : 'collected';
  if (o.status === 'cancelled') return mkOf(o).missed ? 'missed' : 'cancelled';
  if (isDelivery(o) && ['assigned', 'out', 'failed'].includes(o.delivery.state)) return o.delivery.state;
  const reserved = o.lines.reduce((n, l) => n + l.reserved, 0), picked = o.lines.reduce((n, l) => n + l.picked, 0);
  if (picked === 0) return 'waiting';
  return picked >= reserved ? (isDelivery(o) ? 'send' : 'ready') : 'picking';
}
export const shortOf = o => o.status === 'open' && o.lines.some(l => l.reserved < l.ordered);
export const lateOf = o => o.status === 'open' && !isDelivery(o) && o.pickup < TODAY_ISO;
export const codeOf = o => mkOf(o).code || pickupCodeOf(shopOrderIdOf(o));
export function pickAll(S, order, by, T = T0()) {
  if (!mayServe(T, by)) return {error: 'Your role cannot prepare orders.'};
  if (order.status !== 'open') return {error: 'Only an open order can be picked.'};
  if (!order.lines.some(l => l.reserved > 0)) return {error: 'Nothing is reserved for this order: the stock is not there.'};
  for (const l of order.lines) setPicked(S, order, l.product, l.reserved);
  return {order};
}
export function handoverProblem(order, {code, recipient}) {
  if (order.status !== 'open') return 'Only an open order can be handed over.';
  if (isDelivery(order)) return 'This is a delivery. It is confirmed at the door, not collected at the store.';
  if (queueStage(order) !== 'ready') return 'Pick every reserved unit first.';
  if (!/^\d{4}$/.test(String(code || '').trim())) return 'Enter the 4-digit pickup code from the customer’s phone.';
  if (String(code).trim() !== codeOf(order)) return 'This code does not match the order. Ask the customer to check their phone.';
  if (String(recipient || '').trim().length < 2) return 'Enter who collects the order.';
  return '';
}
export function handOverByCode(S, demo, order, {code, recipient, tendered = ''}, by, T = T0()) {
  if (!mayServe(T, by)) return {error: 'Your role cannot hand over orders.'};
  const p = handoverProblem(order, {code, recipient}); if (p) return {error: p};
  if (!openSessions(S).length) return {error: 'Open a register first: the hand-over is a sale at a register.'};
  const pay = marketPayOf(order) === 'cash' ? {method: 'cash', tendered} : {method: 'card'};
  const r = handOver(S, demo, order, {recipient: String(recipient).trim(), evidence: 'Pickup code from the phone', pay}, by);
  if (r.sale) pushShopStatus(order, 'collected');
  return r;
}
// A marketplace delivery is confirmed at the door with the customer's 4-digit code. The customer's own way of paying is recorded: cash goes into the open
// register, a card or wallet payment was already made in the shop.
export function deliveryProblem(order, {code, recipient}) {
  if (order.status !== 'open' || !isDelivery(order) || order.delivery.state !== 'out') return 'Only an order that is out for delivery can be confirmed.';
  if (!/^\d{4}$/.test(String(code || '').trim())) return 'Enter the 4-digit code the customer gives at the door.';
  if (String(code).trim() !== codeOf(order)) return 'This code does not match the order. Ask the customer to check their phone.';
  if (String(recipient || '').trim().length < 2) return 'Enter who received the order.';
  return '';
}
export function confirmDelivery(S, demo, order, {code, recipient, tendered = ''}, by, T = T0()) {
  if (!mayServe(T, by)) return {error: 'Your role cannot hand over orders.'};
  const p = deliveryProblem(order, {code, recipient}); if (p) return {error: p};
  if (!openSessions(S).length) return {error: 'Open a register first: the delivery is paid at a register.'};
  const pay = marketPayOf(order) === 'cash' ? {method: 'cash', tendered} : {method: 'card'};
  const r = handOver(S, demo, order, {recipient: String(recipient).trim(), evidence: 'Code given by the customer', pay}, by);
  if (r.sale) pushShopStatus(order, 'collected');
  return r;
}
export const MISS_REASON = 'It was not collected in its pickup window';
export function markMissed(S, order, by, T = T0()) {
  if (!mayServe(T, by)) return {error: 'Your role cannot change orders.'};
  if (order.status !== 'open') return {error: 'Only an open order can be marked as not collected.'};
  if (isDelivery(order)) return {error: 'A delivery is not collected at the store.'};
  if (order.pickup > TODAY_ISO) return {error: 'The pickup day has not come yet.'};
  const w = windowOf(loadMarket(), mkOf(order).window);
  if (order.pickup === TODAY_ISO && !w) return {error: 'This order has no pickup window.'};
  cancelOrder(S, order, MISS_REASON);
  order.mk = {...mkOf(order), missed: true, missedBy: by.name, missedOn: TODAY_ISO}; saveSales(S);
  pushShopStatus(order, 'cancelled', 'Your order was not collected in its pickup window, so the store put the items back on the shelf.');
  return {order};
}
export function cancelWithReason(S, order, reason, by, T = T0()) {
  if (!mayServe(T, by)) return {error: 'Your role cannot change orders.'};
  if (order.status !== 'open') return {error: 'Only an open order can be cancelled.'};
  if (isDelivery(order) && order.delivery.state === 'out') return {error: 'The order is out for delivery. Record it as delivered or failed first.'};
  if (String(reason || '').trim().length < 5) return {error: 'Say why: the customer reads it.'};
  cancelOrder(S, order, String(reason).trim()); pushShopStatus(order, 'cancelled', `The store cancelled your order: ${String(reason).trim()}`);
  return {order};
}
// A substitute: a line that cannot be filled is swapped for another listed item at a price that is not above the line's price.
export function substituteProblem(S, demo, Of, order, {from, to, reason}) {
  if (order.status !== 'open') return 'Only an open order can change.';
  const l = order.lines.find(x => x.product === from); if (!l) return 'Choose the line to replace.';
  const sub = Of.offers.find(o => o.productCode === to && o.listed && O.isLive(o, demo) && !hiddenReason(o, demo));
  if (!sub) return 'Choose an item that is showing in the marketplace.';
  if (sub.productCode === from) return 'Choose a different item.';
  if (O.priceAt(sub.original, sub.rate) > l.price) return 'The replacement costs more than the item it replaces. The customer never pays more.';
  if (order.lines.some(x => x.product === to)) return 'This item is already on the order.';
  if (saleableUnits(demo, to) < l.ordered - l.picked) return 'There are not enough units of the replacement.';
  if (String(reason || '').trim().length < 5) return 'Say why: the customer reads it.';
  return '';
}
export function substituteLine(S, demo, Of, order, {from, to, reason}, by, T = T0()) {
  if (!mayServe(T, by)) return {error: 'Your role cannot change orders.'};
  const p = substituteProblem(S, demo, Of, order, {from, to, reason}); if (p) return {error: p};
  const l = order.lines.find(x => x.product === from), sub = Of.offers.find(o => o.productCode === to && o.listed && O.isLive(o, demo));
  const qty = l.ordered - l.picked;
  order.lines = order.lines.filter(x => x !== l || l.picked > 0);
  if (l.picked > 0) { l.ordered = l.picked; l.reserved = l.picked; }
  order.lines.push({product: to, name: sub.product, unit: l.unit, price: O.priceAt(sub.original, sub.rate), was: sub.original, ordered: qty, reserved: Math.min(qty, saleableUnits(demo, to)), picked: 0});
  if (!readyToGo(order)) unassign(order, 'An item was replaced');
  order.mk = {...mkOf(order), subs: [...(mkOf(order).subs || []), {from: l.name, to: sub.product, reason: String(reason).trim(), by: by.name}]};
  saveSales(S);
  try { const id = shopOrderIdOf(order), k = 'grabt-shop-notes', n = JSON.parse(sessionStorage.getItem(k) || '{}'); if (id) n[id] = `We replaced ${l.name} with ${sub.product} at a price that is not higher: ${String(reason).trim()}.`; sessionStorage.setItem(k, JSON.stringify(n)); } catch (e) { /* storage blocked */ }
  return {order};
}
export const windowLoadOf = (S, id) => marketOrders(S).filter(o => o.status === 'open' && mkOf(o).window === id).length;

// ---------- closing the branch's group ----------
// The retailer closes the open group (once its goods reach the minimum order): every member gets one delivery order with all their items, at the prices for the
// number of members, made in Sales. Delivery is free for everyone from the Store tab's number of members; below it each member pays the store's delivery fee.
export const groupFeeOf = (M, r) => (membersOf(r) >= Number(M.store.freeFrom) ? 0 : Math.round(feeSar(M) * 100));
export function closeRoundProblem(M, S, demo, Of, r) {
  if (!r || r.state !== 'open') return 'Only an open group can be closed.';
  if (!r.members.length) return 'No one has joined yet.';
  const lost = r.members.find(m => !String(m.address || '').trim()); if (lost) return `${lost.name} has no delivery address.`;
  const f = roundFigures(M, r, demo, Of);
  if (f.missing.length) return `${f.missing[0].member.name}: ${f.missing[0].why} Extend the group until it can be sold, or end the group.`;
  if (f.goods < minOf(M)) return `The goods come to SAR ${(f.goods / 100).toFixed(2)}: SAR ${((minOf(M) - f.goods) / 100).toFixed(2)} short of the minimum order. Wait for more items, extend the group or end it.`;
  const wanted = new Map();
  for (const x of f.members.flatMap(m => m.rows).flatMap(row => row.parts)) wanted.set(x.product, {name: x.name, qty: (wanted.get(x.product)?.qty || 0) + x.qty});
  for (const [product, w] of wanted) if (w.qty > saleableUnits(demo, product)) return `${w.name}: only ${saleableUnits(demo, product)} units can be sold now, the group wants ${w.qty}.`;
  return '';
}
// The member who is the shop's own customer sees the order in their app, under the same number.
function showInShop(order, member, lines, fee) {
  if (HERE !== MAIN) return;
  try {
    const placed = JSON.parse(sessionStorage.getItem('grabt-shop-placed') || '[]');
    placed.unshift({id: order, lines, status: 'preparing', date: `${Number(TODAY_ISO.slice(8, 10))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(TODAY_ISO.slice(5, 7)) - 1]} ${TODAY_ISO.slice(0, 4)}`, method: member.pay || 'card', pickupCode: pickupCodeOf(order), source: 'placed', group: true, mode: 'delivery', address: member.address, fee: fee / 100, window: '', windowId: '', phone: member.phone || ''});
    sessionStorage.setItem('grabt-shop-placed', JSON.stringify(placed));
    const events = JSON.parse(sessionStorage.getItem('grabt-shop-events') || '[]');
    sessionStorage.setItem('grabt-shop-events', JSON.stringify([...events, {id: `order:${order}:preparing`, kind: 'order', order, status: 'preparing'}]));
  } catch (e) { /* storage blocked */ }
}
export function closeRound(M, S, demo, Of, id, by, T = T0()) {
  if (!mayRun(T, by)) return {error: 'Only a person who runs the marketplace can close a group.'};
  const r = roundOf(M, id), p = closeRoundProblem(M, S, demo, Of, r); if (p) return {error: p};
  const f = roundFigures(M, r, demo, Of), fee = groupFeeOf(M, r), made = [];
  for (const {member: m, rows} of f.members) {
    // One line per product: a product bought on its own and inside a basket at the same price is one line.
    const lines = [];
    for (const x of rows.flatMap(row => row.parts)) {
      const same = lines.find(l => l.product === x.product);
      if (!same) lines.push({product: x.product, name: x.name, unit: x.unit, price: x.price, was: x.was, qty: x.qty});
      else { same.price = Math.floor((same.price * same.qty + x.price * x.qty) / (same.qty + x.qty)); same.was = Math.floor((same.was * same.qty + x.was * x.qty) / (same.qty + x.qty)); same.qty += x.qty; }
    }
    const shopId = m.key === 'shop' ? `EX-${(M.seq.shopOrder = (M.seq.shopOrder || 2000) + 1)}` : '';
    const res = createOrder(S, demo, {walkin: shopId ? `Marketplace customer · ${shopId}` : `${m.name} · group ${r.id}`, channel: 'Online', pickup: dayIso(0), note: shopId ? `Marketplace order ${shopId}` : `Group ${r.id} · ${m.name}`, method: 'delivery', address: m.address, market: true, lines},
      {name: by.name, role: 'Store manager'});
    if (!res.order) return {error: `The order for ${m.name} could not be made: ${res.error || 'Sales refused it.'}`};
    // A delivery code that no other open marketplace order uses, so the hand-over by code finds one order. The shop customer's is the one their app shows.
    const taken = new Set(marketOrders(S).filter(o => o.status === 'open' && o !== res.order).map(codeOf));
    let pickup = shopId ? pickupCodeOf(shopId) : '';
    while (!pickup || taken.has(pickup)) pickup = String(1000 + Math.floor(Math.random() * 9000));
    res.order.mk = {code: pickup, group: r.id, member: m.key, pay: m.pay || 'card', fee, ...(fee ? {} : {feeNote: 'with the group'}), minutes: `${M.store.fromMin}-${M.store.toMin} min`, at: timeNow(S), phone: m.phone || ''};
    made.push(res.order.id);
    if (shopId) {
      const shopLines = rows.map(row => ({code: row.code, qty: row.qty, rate: row.parts[0].rate}));
      showInShop(shopId, m, shopLines, fee);
      tellShop(`${r.id}:closed`, 'Your group order is confirmed', `${M.store.name} is preparing order ${shopId}. You are charged now and it is delivered to ${m.address}.`);
    }
  }
  saveSales(S);
  Object.assign(r, {state: 'closed', value: f.goods, closedOn: TODAY_ISO, closedBy: by.name, orders: made});
  M.log = [...(M.log || []), {on: TODAY_ISO, by: by.name, what: `Closed ${r.id}: ${made.length} delivery orders`}];
  saveMarket(M); return {orders: made, round: r};
}

// ---------- money ----------
const saleOfOrder = (S, o) => (o.sale ? S.sales.find(x => x.id === o.sale) : null);
export const orderValue = (S, o) => { const sale = saleOfOrder(S, o); return sale ? sale.total - (sale.service || 0) : totalsOf(handoverLines(o)).total + deliveryFeeOf(o); };
// A day's money: sales include the delivery fees; Grabt's fee is on the goods only; cash is already in the register, so the bank pays the rest less the fee.
const withMoney = (d, settled = 0) => {
  const delivery = d.delivery || 0, cash = d.cash || 0, fee = feeOf(d.sales - delivery, d.date, d.rows || []), bank = d.sales - cash - fee + settled;
  const status = settled && !bank ? 'paid' : d.status !== 'expected' ? d.status : bank < 0 ? 'topay' : 'expected';
  return {...d, delivery, cash, fee, settled, status, net: d.sales - fee, bank, refunds: 0};
};
// One row per day: recorded payouts (paid or held) and, for the other days with collected orders, an expected payout.
export function daysOf(M, S) {
  const byDay = new Map();
  for (const o of marketOrders(S).filter(x => x.status === 'handed')) {
    const d = byDay.get(o.handedOn) || {date: o.handedOn, orders: 0, sales: 0, delivery: 0, cash: 0}, sale = saleOfOrder(S, o);
    // With a delivery office the fee is not the store's, and on a cash order the driver paid the store at the counter.
    const office = !!o.delivery?.byGrabt, fee = sale ? sale.fee || 0 : deliveryFeeOf(o);
    d.orders += 1; d.sales += orderValue(S, o) - (office ? fee : 0); d.delivery += office ? 0 : fee;
    d.cash += office ? (o.delivery.handover || {}).paid || 0 : sale ? sale.payments.filter(p => p.method === 'cash' || p.method === 'cod').reduce((n, p) => n + p.amount, 0) : 0;
    d.rows = d.rows || [];
    for (const l of (sale ? sale.lines : handoverLines(o))) { const i = tierIndex(discountOf(l.was, l.price), o.handedOn); d.rows[i] = (d.rows[i] || 0) + l.qty * l.price - (l.off || 0); }
    byDay.set(o.handedOn, d);
  }
  const rows = M.payouts.map(p => withMoney(p, M.settled?.[p.date]));
  for (const d of byDay.values()) if (!M.payouts.some(p => p.date === d.date)) rows.push(withMoney({...d, status: 'expected'}, M.settled?.[d.date]));
  // Refunds Grabt gave shoppers come out of that day's payout.
  for (const r of grabtRefunds()) {
    let d = rows.find(x => x.date === r.date);
    if (!d) rows.push(d = withMoney({date: r.date, orders: 0, sales: 0, delivery: 0, cash: 0, status: 'expected'}, M.settled?.[r.date]));
    d.refunds += r.amount; d.bank -= r.amount;
    if (d.status === 'expected' && d.bank < 0) d.status = 'topay';
  }
  // A service fee the store handed back with a return is Grabt's money, so Grabt owes it to the store.
  for (const r of (S.returns || []).filter(x => x.service)) {
    let d = rows.find(x => x.date === r.date);
    if (!d) rows.push(d = withMoney({date: r.date, orders: 0, sales: 0, delivery: 0, cash: 0, status: 'expected'}, M.settled?.[r.date]));
    d.serviceBack = (d.serviceBack || 0) + r.service; d.bank += r.service;
    if (d.status === 'topay' && d.bank >= 0) d.status = 'expected';
  }
  return rows.sort((a, b) => (a.date < b.date ? 1 : -1));
}
export const totalsOfDays = rows => Object.fromEntries(['orders', 'sales', 'delivery', 'cash', 'fee', 'net', 'bank', 'refunds', 'serviceBack'].map(k => [k, rows.reduce((n, r) => n + (r[k] || 0), 0)]));

// ---------- results: what every offer that took effect achieved ----------
// One row per approved or ended offer. Units and money come from outcomeOf (Sales), the same figures the Offers cards and Analytics add up; what is waiting
// to be collected comes from the open marketplace orders, and belongs to the live offer on the product.
export function resultsOf(M, S, demo, Of) {
  const orders = S.orders.filter(isMarketOrder);
  return Of.offers.filter(o => o.status === 'approved' || o.status === 'ended').map(o => {
    // A paused offer is not selling, but it is not finished: what is waiting and what is left are still current.
    const out = outcomeOf(o, S), state = O.stateOf(o, demo), live = state === 'approved', open = live || state === 'paused', b = O.batchOf(demo, o.batch);
    const line = x => x.lines.filter(l => l.product === o.productCode).reduce((n, l) => n + l.ordered, 0);
    const reserved = open ? orders.filter(x => x.status === 'open').reduce((n, x) => n + line(x), 0) : 0;
    const missed = open ? orders.filter(x => x.status === 'cancelled' && mkOf(x).missed).reduce((n, x) => n + line(x), 0) : 0;
    const left = open ? (b ? b.onHand : 0) : o.counted ?? o.left ?? (b ? b.onHand : 0), days = live && b ? O.daysLeftOf(b) : null;
    const total = out.units + reserved + left, through = total ? Math.round((out.units + reserved) * 100 / total) : 0;
    const verdict = !open ? (state === 'over' && !left ? 'soldout' : 'over') : !live ? 'paused' : left === 0 ? 'soldout' : through >= 50 ? 'well' : days !== null && days <= 4 ? 'slow-soon' : 'slow';
    return {offer: o, out, reserved, missed, left, through, days, live, open, verdict};
  });
}
export const resultTotals = rows => ({offers: rows.length, ...Object.fromEntries(['units', 'till', 'market', 'revenue', 'given', 'margin'].map(k => [k, rows.reduce((n, r) => n + r.out[k], 0)]))});
export const VERDICT = {soldout: ['success', 'Sold out'], well: ['success', 'Selling well'], slow: ['warning', 'Slow'], 'slow-soon': ['warning', 'Slow'], paused: ['warning', 'Paused'], over: ['warning', 'To close']};

// ---------- suggested listings ----------
export function suggestionsOf(demo, Of, limit = 6) {
  const out = [];
  for (const r of expiryRows(demo, Of)) {
    const days = r.info.daysLeft, b = r.batch;
    if (r.offer || days === null || days < 0 || days > 6) continue;
    out.push({kind: 'create', batch: b.code, title: `${b.product} · ${b.code}`, text: `${b.onHand} units, ${days} ${days === 1 ? 'day' : 'days'} left, no discount yet.`, action: 'Ask for a discount', route: 'f5.request-discount', query: {batch: b.code, from: 'results'}, days});
  }
  for (const o of Of.offers) if (o.status === 'approved' && O.isLive(o, demo) && !o.listed) out.push({kind: 'show', batch: o.batch, title: `${o.product} · ${o.id}`, text: `${o.rate}% off is approved but customers do not see it.`, action: 'Show in the marketplace', route: 'f64.listing-saving', query: {offer: o.id, on: 'yes', run: '1'}, days: 0});
  return out.sort((a, c) => a.days - c.days).slice(0, limit);
}

// The open group when it needs a person today: ready to close, or closing today. null otherwise.
export function groupToday(M, demo, Of) {
  const r = openRound(M); if (!r || !demo) return null;
  const ready = roundPhase(M, r, demo, Of) === 'ready';
  return ready || r.closes.date <= TODAY_ISO ? {round: r, ready} : null;
}

// ---------- what needs attention now ----------
export function healthOf(M, S, demo, Of) {
  const orders = marketOrders(S), notes = [];
  const short = orders.filter(shortOf), late = orders.filter(lateOf);
  const failed = orders.filter(o => o.status === 'open' && queueStage(o) === 'failed'), slow = orders.filter(o => deliveryLate(S, o));
  const hidden = basketsBlocked(M, demo, Of);
  if (short.length) notes.push({id: 'short', tone: 'danger', title: `${short.length} ${short.length === 1 ? 'order has' : 'orders have'} units Inventory cannot supply`, text: 'The shop took the order, but the units are not on the shelf. Replace the line or cancel it with a reason.', route: 'f64.listings', query: {tab: 'orders', q: ''}});
  if (late.length) notes.push({id: 'late', tone: 'warning', title: `${late.length} ${late.length === 1 ? 'order was' : 'orders were'} not collected`, text: 'The pickup day has passed. Mark them as not collected to put the units back on the shelf.', route: 'f64.listings', query: {tab: 'orders'}});
  if (failed.length) notes.push({id: 'faileddel', tone: 'danger', title: `${failed.length} ${failed.length === 1 ? 'delivery' : 'deliveries'} failed`, text: 'A new time is chosen in Delivery, or the order is cancelled with a reason. After the third try an order can only be cancelled.', route: 'f64.listings', query: {tab: 'orders', st: 'failed'}});
  if (slow.length) notes.push({id: 'latedel', tone: 'warning', title: `${slow.length} ${slow.length === 1 ? 'delivery is' : 'deliveries are'} late`, text: 'The promised time has passed. Open the order to see its driver, or give it one in Delivery.', route: 'f64.listings', query: {tab: 'orders', st: 'latedel'}});
  const g = groupToday(M, demo, Of);
  if (g) notes.push({id: 'groups', tone: 'info', title: g.ready ? `${g.round.id} is ready to close` : `${g.round.id} closes today at ${g.round.closes.time}`, text: g.ready ? 'The goods reach the minimum order. Close it so each member gets a delivery order.' : 'It is still under the minimum order. Extend it, or it expires and nothing is charged.', route: 'f64.group-view', query: {id: g.round.id}});
  if (hidden.length) notes.push({id: 'baskets', tone: 'warning', title: `${hidden.length} live ${hidden.length === 1 ? 'basket is' : 'baskets are'} not showing`, text: hidden.map(h => `${h.b.id}: ${h.why}`).join('. ') + '.', route: 'f8.open-active', query: {type: 'baskets', tab: 'action'}});
  const full = M.windows.filter(w => w.active && windowLoadOf(S, w.id) >= w.capacity);
  for (const w of full) notes.push({id: 'full-' + w.id, tone: 'info', title: `${w.label} is full`, text: 'Customers cannot choose a full window. Raise its capacity if you can serve more.', action: 'Edit window', route: 'f64.window-edit', query: {w: w.id}});
  return notes;
}
export const basketsBlocked = (M, demo, Of) => M.baskets.filter(b => basketPhase(b) === 'live').map(b => ({b, why: basketBlock(M, b, demo, Of)})).filter(x => x.why);

// ---------- the counts the Dashboard inbox and the bell read ----------
export function workOf(M = loadMarket(), S = loadSales(), demo, Of = O.loadOffers()) {
  const orders = marketOrders(S), open = orders.filter(o => o.status === 'open');
  const stages = open.map(queueStage);
  return {
    prepare: stages.filter(s => s === 'waiting' || s === 'picking').length, handover: stages.filter(s => s === 'ready').length, late: orders.filter(lateOf).length, short: orders.filter(shortOf).length,
    send: stages.filter(s => s === 'send').length, out: stages.filter(s => s === 'out').length, failed: stages.filter(s => s === 'failed').length, lateDelivery: orders.filter(o => deliveryLate(S, o)).length,
    groups: groupToday(M, demo, Of) ? 1 : 0, reports: marketReports(S).filter(r => r.status === 'open').length,
    payouts: daysOf(M, S).filter(d => d.status === 'expected' && d.date < TODAY_ISO).length, held: M.payouts.filter(p => p.status === 'held').length,
    paused: !!O.marketOf(Of).paused, closed: M.store.hours[['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(TODAY_ISO + 'T00:00:00Z').getUTCDay()]] === null,
    blocked: demo ? basketsBlocked(M, demo, Of).length : 0, windowFull: M.windows.filter(w => w.active && windowLoadOf(S, w.id) >= w.capacity).length};
}
