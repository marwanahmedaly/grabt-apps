// What happens to a delivery after it has a driver, and the cash taken at the door (PLAN-roles-delivery-20261127.md, section 9). Every screen goes
// through these functions, so who may do a step and what it asks for are checked in one place. Each returns {error} or what it changed.
// by: {name, role} of the signed-in person.
import {saveSales, isDelivery, isMarketOrder, marketPayOf, sellAtDoor, failDelivery, rescheduleDelivery, cancelOrder, driverDay, driversOf, deliveryLate, onRoadOrders, openSessions, registerOf, timeNow, cents, MONEY, money, showDate, MAX_ATTEMPTS, DELIVERY_REASONS, TODAY_ISO} from './sales-data.js';
import {pushShopStatus, pickupCodeOf} from './market-data.js';
import {codeOf} from './market-ops.js';
import {may} from './role-table.js';
import {roleIdOf} from './access.js';
import {loadTeam} from './team-data.js';

const does = (by, action) => may(roleIdOf(by.name), action) === 'work';
const drives = (o, by) => does(by, 'delivery.drive') && o.delivery.driver === by.name;
const open = o => !!o && isDelivery(o) && o.status === 'open';
export const NOT_YOURS = 'This delivery is not yours.';

// The customer's 4-digit code. Staff never see it (Q5); a Sales delivery's customer is texted theirs.
export const deliveryCodeOf = o => (isMarketOrder(o) ? codeOf(o) : pickupCodeOf(o.id));
// Sales deliveries are paid at the door; a shop order only when the customer chose cash.
export const cashAtDoor = o => !isMarketOrder(o) || marketPayOf(o) === 'cash';
export const phoneOf = (S, o) => (isMarketOrder(o) ? (o.mk && o.mk.phone) || '' : ((S.customers.find(c => c.id === o.customer) || {}).phone || ''));

// ---------- the driver's day ----------
const rank = (S, o) => (o.delivery.state === 'out' ? 0 : deliveryLate(S, o) ? 1 : 2);
const due = o => `${o.pickup} ${(o.mk && o.mk.at) || ''}`;
// The driver's open deliveries, in the order to do them: the one on the way, then late ones, then by day and time promised.
export const stopsOf = (S, name) => onRoadOrders(S).filter(o => o.delivery.driver === name && o.delivery.state !== 'failed')
  .sort((a, b) => rank(S, a) - rank(S, b) || due(a).localeCompare(due(b)) || a.id.localeCompare(b.id));
// What the driver finished today: delivered, and tries that failed.
export function finishedToday(S, name) {
  const done = S.orders.filter(o => isDelivery(o) && o.status === 'handed' && o.delivery.driver === name && o.delivery.deliveredOn === TODAY_ISO)
    .map(o => ({order: o, ok: true, at: o.delivery.deliveredAt || ''}));
  const failed = S.orders.filter(isDelivery).flatMap(o => o.delivery.attempts.filter(a => a.driver === name && a.on === TODAY_ISO).map(a => ({order: o, ok: false, at: a.at, why: a.reason})));
  return [...done, ...failed].sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

// ---------- start, deliver, fail ----------
export function startDelivery(S, o, by) {
  if (!open(o) || o.delivery.state !== 'assigned') return {error: open(o) && o.delivery.state === 'out' ? 'This delivery has already started.' : 'This delivery is not waiting to start.'};
  if (!drives(o, by)) return {error: NOT_YOURS};
  Object.assign(o.delivery, {state: 'out', outOn: TODAY_ISO, outAt: timeNow(S), outBy: by.name});
  saveSales(S);
  pushShopStatus(o, 'out');
  return {order: o};
}
export function deliverProblems(o, {code, collected}) {
  const e = {};
  if (!/^\d{4}$/.test(String(code || '').trim())) e.code = 'Enter the 4 digits.';
  else if (String(code).trim() !== deliveryCodeOf(o)) e.code = 'That code does not match. Ask the customer again.';
  if (cashAtDoor(o) && !collected) e.cash = 'Tick once you have the cash.';
  return e;
}
function finish(S, demo, o, evidence) {
  const r = sellAtDoor(S, demo, o, {method: cashAtDoor(o) ? 'cod' : 'card', recipient: isMarketOrder(o) ? 'Marketplace customer' : o.who, evidence});
  if (!r.error) pushShopStatus(o, 'collected');
  return r;
}
export function deliverByDriver(S, demo, o, {code, collected}, by) {
  if (!open(o) || o.delivery.state !== 'out') return {error: 'Only a delivery on the way can be delivered.'};
  if (!drives(o, by)) return {error: NOT_YOURS};
  const e = deliverProblems(o, {code, collected});
  if (Object.keys(e).length) return {error: e.code || e.cash, problems: e};
  return finish(S, demo, o, 'Code given by the customer');
}
const failedMessage = o => `${o.delivery.attempts.slice(-1)[0].reason}. ${o.delivery.attempts.length >= MAX_ATTEMPTS ? 'This was the third try, so the store will cancel the order.' : 'The store will arrange a new time or cancel the order.'}`;
export function failByDriver(S, o, {reason, note}, by) {
  if (!open(o)) return {error: 'Only a delivery on the way can fail.'};
  if (!drives(o, by)) return {error: NOT_YOURS};
  const r = failDelivery(S, o, {reason, note}, by);
  if (r.order) pushShopStatus(o, 'failed', failedMessage(o));
  return r;
}

// ---------- the dispatcher, standing in for a driver ----------
export const PROOFS = {code: 'The customer’s code', call: 'The customer confirmed by phone'};
export function recordProblems(o, {result, proof, got, reason, why}) {
  const e = {};
  if (!['delivered', 'failed'].includes(result)) e.result = 'Choose what happened.';
  if (result === 'delivered') {
    if (!PROOFS[proof]) e.proof = 'Choose how you know.';
    if (cashAtDoor(o) && !got) e.got = 'Tick once the driver has the cash.';
  }
  if (result === 'failed' && !DELIVERY_REASONS.includes(reason)) e.reason = 'Choose the reason.';
  if (String(why || '').trim().length < 3) e.why = 'Say why you are recording it.';
  return e;
}
export function recordResult(S, demo, o, values, by) {
  if (!open(o) || o.delivery.state !== 'out') return {error: 'Only a delivery on the way has a result to record.'};
  if (!does(by, 'delivery.record')) return {error: 'Your role cannot record a delivery for a driver.'};
  const e = recordProblems(o, values);
  if (Object.keys(e).length) return {error: Object.values(e)[0], problems: e};
  const record = {by: by.name, why: String(values.why).trim(), ...(values.result === 'delivered' ? {proof: PROOFS[values.proof]} : {})};
  if (values.result === 'failed') {
    const note = values.reason === 'Vehicle or road problem' ? record.why : '';
    const r = failDelivery(S, o, {reason: values.reason, note}, by);
    if (r.error) return r;
    o.delivery.recordedBy = record;
    saveSales(S);
    pushShopStatus(o, 'failed', failedMessage(o));
    return r;
  }
  o.delivery.recordedBy = record;
  const r = finish(S, demo, o, values.proof === 'code' ? 'Code given by the customer' : 'Confirmed by phone');
  if (r.error) delete o.delivery.recordedBy;
  return r;
}
export function reassignProblem(S, o, driver, T = loadTeam()) {
  if (!open(o) || !['assigned', 'out'].includes(o.delivery.state)) return 'This delivery has no driver to change now. Look at its status.';
  if (!driver) return 'Choose a driver.';
  if (driver === o.delivery.driver) return `${driver} has this delivery now.`;
  const d = driverDay(S, T).find(x => x.name === driver);
  if (!d) return 'Choose a driver.';
  return d.today === 'leave' ? `${driver} is on leave today and cannot take deliveries.` : '';
}
export function reassign(S, o, driver, by) {
  if (!does(by, 'delivery.assign')) return {error: 'Your role cannot give deliveries to drivers.'};
  const p = reassignProblem(S, o, driver);
  if (p) return {error: p};
  const from = o.delivery.driver, wasOut = o.delivery.state === 'out';
  Object.assign(o.delivery, {state: 'assigned', driver, assignedBy: by.name, assignedOn: TODAY_ISO, assignedAt: timeNow(S), movedFrom: from});
  saveSales(S);
  // The customer was told it was on the way: until the new driver starts, the store is preparing it again.
  if (wasOut) pushShopStatus(o, 'preparing', 'Another driver will bring your order.');
  return {order: o, from};
}
export function newTime(S, o, {day, window}, by) {
  if (!does(by, 'delivery.assign')) return {error: 'Your role cannot set a new time.'};
  const r = rescheduleDelivery(S, o, {day, window}, by);
  if (r.order) pushShopStatus(o, 'preparing', `The store will try again on ${showDate(o.pickup)}, ${o.delivery.window}.`);
  return r;
}
export function cancelDeliveryProblem(o, reason) {
  if (!open(o)) return 'This order is no longer open.';
  if (o.delivery.state === 'out') return 'The order is on the way. Record it as delivered or failed first.';
  return String(reason || '').trim().length < 5 ? 'Say why: the customer reads it.' : '';
}
export function cancelDeliveryOrder(S, o, reason, by) {
  if (!does(by, 'delivery.record')) return {error: 'Your role cannot cancel a delivery.'};
  const p = cancelDeliveryProblem(o, reason);
  if (p) return {error: p};
  cancelOrder(S, o, String(reason).trim());
  pushShopStatus(o, 'cancelled', `The store cancelled your order: ${String(reason).trim()}`);
  return {order: o};
}

// ---------- cash from drivers ----------
// The orders whose cash a driver still holds, oldest delivery first.
export const cashOrdersOf = (S, driver) => S.orders.filter(o => isDelivery(o) && o.delivery.cash && !o.delivery.cash.handedIn && o.delivery.driver === driver)
  .sort((a, b) => `${a.delivery.deliveredOn} ${a.delivery.deliveredAt}`.localeCompare(`${b.delivery.deliveredOn} ${b.delivery.deliveredAt}`));
export const owedBy = (S, driver) => cashOrdersOf(S, driver).reduce((n, o) => n + o.delivery.cash.amount, 0);
// The drivers holding cash now.
export const holders = S => [...new Set([...driversOf(), ...S.orders.filter(o => isDelivery(o) && o.delivery.cash && !o.delivery.cash.handedIn).map(o => o.delivery.driver)])]
  .filter(name => cashOrdersOf(S, name).length);
export const ownSessionOf = (S, name) => openSessions(S).find(x => x.openedBy === name) || null;
export function receiveProblem(S, driver, by) {
  if (!does(by, 'delivery.cashin')) return 'Your role cannot receive driver cash.';
  if (driver === by.name) return 'Nobody receives their own cash.';
  if (!ownSessionOf(S, by.name)) return 'Open a register to receive cash.';
  return cashOrdersOf(S, driver).length ? '' : `${driver} holds no cash.`;
}
// The cash is counted blind: the first count is kept, and only then is it compared with what the driver owes. If the driver delivers more before it
// is saved, the count no longer counts and the cash is counted again.
export function countOf(S, driver, by) {
  const c = (S.handinCounts || {})[driver];
  return c && c.owed === owedBy(S, driver) && c.by === by.name ? c : null;
}
// Returns {waiting: true, count} when the count differs and still needs a note, or {handin} when the cash is received.
export function receiveCash(S, driver, {counted, note}, by) {
  const p = receiveProblem(S, driver, by);
  if (p) return {error: p};
  let count = countOf(S, driver, by);
  if (!count) {
    if (!MONEY.test(String(counted || ''))) return {error: 'Enter the cash you counted.', field: 'counted'};
    count = {counted: cents(counted), owed: owedBy(S, driver), by: by.name};
    S.handinCounts = {...(S.handinCounts || {}), [driver]: count};
    saveSales(S);
  }
  const difference = count.counted - count.owed, why = String(note || '').trim();
  if (difference && why.length < 3) return {waiting: true, count, error: 'Say why the count differs.', field: 'why'};
  const session = ownSessionOf(S, by.name), orders = cashOrdersOf(S, driver);
  S.seq.handin = (S.seq.handin || 0) + 1;
  const handin = {id: 'HND-' + String(S.seq.handin).padStart(3, '0'), driver, session: session.id, register: session.register, orders: orders.map(o => o.id), owed: count.owed, counted: count.counted, difference, note: difference ? why : '', by: by.name, on: TODAY_ISO, at: timeNow(S)};
  S.handins = [handin, ...(S.handins || [])];
  for (const o of orders) o.delivery.cash.handedIn = {id: handin.id, by: by.name, on: TODAY_ISO, at: handin.at};
  delete S.handinCounts[driver];
  saveSales(S);
  return {handin, register: registerOf(S, session.register)};
}
export const differenceText = n => (n ? `${money(Math.abs(n))} ${n < 0 ? 'short' : 'over'}` : 'None');
