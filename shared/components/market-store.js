// The retailer's marketplace store (owner, 26 Nov 2026; plan PLAN-marketplace-retailer-20261126.md). Everything the retailer decides about how the shop
// shows and runs Al Olaya: the store profile (hours, delivery terms, group rules), pickup windows with a capacity, the branch's group orders and each item's group price, the retailer's own
// baskets and promotion codes, and the marketplace payouts. It is kept in this tab (sessionStorage) and seeded with every status, so no screen opens empty.
// The customer shop reads it through components/market-data.js (overlay); orders, money, suggestions and insight are read in components/market-ops.js.
import {grabtDrives, grabtRates, setDriversBy, commissionOn} from './grabt-link.js';
import {feeRateOn, commissionNow, commissionTextNow, tiersNow} from './settings-data.js';
import {peekDemo} from './demo-data.js';
import {loadOffers, saveOffers, isLive, stateOf, endedForGood, batchOf, priceAt, can, useExtraCheck, useBasketCheck, TODAY_ISO} from './offers-data.js';
import {dayIso} from './sales-data.js';
import {loadTeam} from './team-data.js';
import {belowCost} from './vat.js';
import {mergeGroupSteps} from './shop-group-steps.js';
import {placeStore, MAIN, HERE} from './place.js';

const KEY = 'grabt.demo.marketstore.v5';
export const OWN_STORE = 'OLY';
export const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']];
export {commissionNow, commissionTextNow, tiersNow};
export const PRESETS = [10, 20, 30];
// The shop's item code for a batch kept in Inventory under another code (the shop catalog was drawn before Inventory).
export const ALIAS = {'MLK-021': 'MIL-021', 'APL-004': 'APP-025', 'ORA-007': 'ORA-006'};
export const inventoryCodeOf = shopCode => ALIAS[shopCode] || shopCode;
export const shopCodeOf = batchCode => Object.keys(ALIAS).find(k => ALIAS[k] === batchCode) || batchCode;
// The items Al Olaya has in the shop (catalog.json items of branch OLY).
export const SHOP_ITEMS = ['YOG-018', 'BAN-009', 'MLK-021', 'EGG-012', 'APL-004', 'ORA-007', 'PAS-016', 'CHO-013', 'BRD-006', 'ICE-003', 'LAB-105', 'HLT-031', 'PRC-032'];
// The group price steps the catalog suggests for each item (the retailer sets them per item).
export const BASE_STEPS = {'YOG-018': [[1, 10], [4, 20], [8, 30]], 'BAN-009': [[1, 20], [4, 30]], 'MLK-021': [[1, 10], [4, 20], [8, 30]], 'EGG-012': [[1, 10], [4, 20]], 'APL-004': [[1, 10], [4, 20], [8, 30]], 'ORA-007': [[1, 20], [4, 30]], 'PAS-016': [[1, 20], [4, 30]], 'BRD-006': [[1, 20], [4, 30]], 'ICE-003': [[1, 10], [4, 20], [8, 30]], 'LAB-105': [[1, 20], [4, 30]], 'HLT-031': [[1, 20], [4, 30]], 'PRC-032': [[1, 20], [4, 30]]};

const hours = (open = '08:00', close = '22:00') => [open, close];
const seed = () => ({
  store: {name: 'Al Olaya branch', address: 'Olaya Street, Al Olaya district', hours: {mon: hours(), tue: hours(), wed: hours(), thu: hours(), fri: hours('14:00'), sat: hours(), sun: hours()},
    delivery: true, groupBuying: true, fee: '5', singleMin: '20', fromMin: '25', toMin: '35', pickupFrom: '5', pickupTo: '15', rangeKm: '5', minOrder: '100', groupHours: '2', freeFrom: '3', leaveFine: '10', defaultAt3: '10', defaultAt5: '20', updatedBy: 'Layla Haddad', updatedOn: '2026-10-14'},
  windows: [
    {id: 'morning', label: 'Morning', from: '08:00', to: '11:00', capacity: 6, active: true},
    {id: 'midday', label: 'Midday', from: '11:00', to: '14:00', capacity: 6, active: true},
    {id: 'afternoon', label: 'Afternoon', from: '14:00', to: '17:00', capacity: 2, active: true},
    {id: 'evening', label: 'Evening', from: '17:00', to: '20:00', capacity: 6, active: true},
    {id: 'W-5', label: 'Late evening', from: '20:00', to: '21:30', capacity: 3, active: false}],
  // The group price of an item: the steps deeper than its offer, by the number of members in the branch's group.
  groupPrices: {'MLK-021': [{buyers: 4, rate: 30}]},
  // The branch's groups, one open at a time: open (collecting, or ready to close once the minimum order is reached), closed (each member's delivery order was
  // made), expired (the time ran out) and stopped. A member holds their own items, all from this branch. value: the goods in halalas when the group ended.
  rounds: [
    {id: 'GRP-OLY-4', state: 'open', opened: dayIso(0), closes: {date: dayIso(0), time: '21:00'}, members: [
      {key: 'shop', name: 'You (shop customer)', address: 'Flat 4, Building 12, Al Olaya Street, Riyadh', phone: '0555123456', pay: 'card', lines: [{code: 'YOG-018', qty: 2}, {code: 'APL-004', qty: 1}]},
      {key: 'm-mona', name: 'Mona H.', address: 'Villa 18, Olaya Street', phone: '0552104471', pay: 'card', lines: [{code: 'MLK-021', qty: 4}, {code: 'APL-004', qty: 3}]},
      {key: 'm-omar', name: 'Omar S.', address: 'Flat 9, Mousa Bin Nusair Street, Olaya', phone: '0556630912', pay: 'wallet', lines: [{code: 'YOG-018', qty: 4}]}]},
    {id: 'GRP-OLY-3', state: 'stopped', opened: dayIso(-1), closes: {date: dayIso(-1), time: '20:00'}, value: 5600, stoppedBy: 'Layla Haddad', stoppedOn: dayIso(-1), why: 'No driver was free for the afternoon', members: [
      {key: 'm-huda', name: 'Huda K.', address: 'Flat 2, Al Ahsa Street, Al Wurud', phone: '0554419027', pay: 'card', lines: [{code: 'YOG-018', qty: 6}]},
      {key: 'm-samir', name: 'Samir N.', address: 'Villa 40, Al Sulimaniyah', phone: '0502276638', pay: 'card', lines: [{code: 'MLK-021', qty: 7}]}]},
    {id: 'GRP-OLY-2', state: 'closed', opened: dayIso(-2), closes: {date: dayIso(-2), time: '18:00'}, closedOn: dayIso(-2), closedBy: 'Layla Haddad', value: 11830, orders: [], members: [
      {key: 'm-rana', name: 'Rana A.', address: 'Flat 6, Prince Sultan Road', phone: '0553381200', pay: 'card', lines: [{code: 'APL-004', qty: 7}, {code: 'YOG-018', qty: 4}]},
      {key: 'm-faisal', name: 'Faisal M.', address: 'Villa 7, Al Malaz', phone: '0507742218', pay: 'card', lines: [{code: 'MLK-021', qty: 5}, {code: 'ORA-007', qty: 4}]},
      {key: 'm-noura', name: 'Noura T.', address: 'Flat 11, Olaya Street', phone: '0551190044', pay: 'wallet', lines: [{code: 'APL-004', qty: 4}]}]},
    {id: 'GRP-OLY-1', state: 'expired', opened: dayIso(-3), closes: {date: dayIso(-3), time: '18:00'}, value: 3150, members: [
      {key: 'm-mona', name: 'Mona H.', address: 'Villa 18, Olaya Street', phone: '0552104471', pay: 'card', lines: [{code: 'YOG-018', qty: 5}, {code: 'ORA-007', qty: 2}]}]}],
  // The retailer's own baskets: live, scheduled, ended and withdrawn.
  baskets: [
    {id: 'BSK-R1', title: 'Breakfast saver', items: ['YOG-018', 'MLK-021', 'APL-004'], rate: 20, pickup: 'morning', steps: [{buyers: 1, rate: 20}, {buyers: 4, rate: 30}], from: dayIso(-1), to: dayIso(3), by: 'Layla Haddad', withdrawn: false},
    {id: 'BSK-R2', title: 'Weekend fruit and dairy', items: ['YOG-018', 'MLK-021', 'APL-004', 'ORA-007'], rate: 10, pickup: 'midday', steps: [], from: dayIso(1), to: dayIso(5), by: 'Omar Khaled', withdrawn: false},
    {id: 'BSK-R3', title: 'Early week pantry', items: ['MLK-021', 'EGG-012', 'PAS-016'], rate: 10, pickup: 'evening', steps: [], from: dayIso(-6), to: dayIso(-2), by: 'Layla Haddad', withdrawn: false},
    {id: 'BSK-R4', title: 'Lunch snacks', items: ['YOG-018', 'APL-004', 'ORA-007'], rate: 20, pickup: 'midday', steps: [], from: dayIso(-3), to: dayIso(4), by: 'Omar Khaled', withdrawn: true, withdrawnBy: 'Sara Ali', withdrawnOn: dayIso(-1)},
    // live but not showing: the oranges have no active discount
    {id: 'BSK-R5', title: 'Fruit and yogurt', items: ['YOG-018', 'APL-004', 'ORA-007'], rate: 20, pickup: 'morning', steps: [], from: dayIso(-1), to: dayIso(3), by: 'Omar Khaled', withdrawn: false}],
  // The retailer's promotion codes: live, ended and cancelled. An offer carries one extra, so the milk code was cancelled when its group opened.
  promos: [
    {id: 'PRM-1', code: 'CRISP20', item: 'APL-004', rate: 20, from: dayIso(-1), to: dayIso(2), by: 'Layla Haddad', cancelled: false},
    {id: 'PRM-2', code: 'MILK30', item: 'MLK-021', rate: 30, from: dayIso(-2), to: dayIso(4), by: 'Layla Haddad', cancelled: true, cancelledBy: 'Layla Haddad', cancelledOn: dayIso(-2), why: 'A group price was opened instead'},
    {id: 'PRM-3', code: 'APPLE20', item: 'APL-004', rate: 20, from: dayIso(-8), to: dayIso(-3), by: 'Omar Khaled', cancelled: false},
    {id: 'PRM-4', code: 'ORANGE30', item: 'ORA-007', rate: 30, from: dayIso(-2), to: dayIso(3), by: 'Omar Khaled', cancelled: true, cancelledBy: 'Sara Ali', cancelledOn: dayIso(-1)},
    // The shop's standing codes on the market's items (listed since 26 Nov 2026, so the store can stop them). They run beside an offer, outside its one extra.
    {id: 'PRM-S1', code: 'BANANA30', item: 'BAN-009', name: 'Bananas', branch: 'Al Olaya branch', rate: 30, from: dayIso(-30), to: dayIso(60), by: 'Layla Haddad', cancelled: false, standing: true},
    {id: 'PRM-S2', code: 'MILK20', item: 'MLK-021', name: 'Fresh milk', branch: 'Al Olaya branch', rate: 20, from: dayIso(-30), to: dayIso(60), by: 'Layla Haddad', cancelled: false, standing: true},
    {id: 'PRM-S3', code: 'APPLE30', item: 'APL-004', name: 'Apples', branch: 'Al Olaya branch', rate: 30, from: dayIso(-30), to: dayIso(60), by: 'Omar Khaled', cancelled: false, standing: true},
    {id: 'PRM-S4', code: 'CHEESE20', item: 'CHE-002', name: 'Cheddar cheese', branch: 'Malaz branch', rate: 20, from: dayIso(-30), to: dayIso(60), by: 'Omar Khaled', cancelled: false, standing: true},
    // a sample scheduled code: it starts in two days
    {id: 'PRM-S5', code: 'EGGS10', item: 'EGG-012', name: 'Eggs', branch: 'Al Olaya branch', rate: 10, from: dayIso(2), to: dayIso(9), by: 'Layla Haddad', cancelled: false, standing: true}],
  // Payouts of marketplace sales, one per day: paid, or held (a dispute). Days after these are worked out from Sales and are expected until confirmed.
  payouts: [
    {date: dayIso(-5), orders: 5, sales: 4430, rows: [900, 600, 1000, 530, 400], delivery: 1000, cash: 1250, status: 'paid', paidOn: dayIso(-4), ref: 'MK-0014'},
    {date: dayIso(-4), orders: 3, sales: 2575, rows: [500, 300, 800, 475, 0], delivery: 500, status: 'paid', paidOn: dayIso(-3), ref: 'MK-0015'},
    {date: dayIso(-3), orders: 4, sales: 3190, rows: [600, 400, 700, 490, 500], delivery: 500, cash: 860, status: 'held', hold: {order: 'EX-1003', reason: 'The customer disputed one order, so the bank holds the day'}},
    {date: dayIso(-2), orders: 2, sales: 2940, rows: [800, 0, 640, 0, 1000], delivery: 500, cash: 340, status: 'paid', paidOn: dayIso(-1), ref: 'MK-0016'},
    // A day paid all in cash: the store holds the money, so it owes Grabt the fee.
    {date: dayIso(-6), orders: 2, sales: 1200, delivery: 0, cash: 1200, status: 'expected'}],
  log: [], seq: {basket: 5, promo: 4, window: 5, payout: 16, order: 14, group: 4, shopOrder: 2000}
});

let cache = null;
// Kept per place (place.js). The customer shop sells from the main branch only.
const store = placeStore(KEY, {store: 'market', make: seed});
const {read} = store;
// Reading the store first stops what depended on an offer that has ended on its own since the last read.
// A store kept from before groups belonged to the branch is replaced by the new seed.
export const loadMarket = () => { if (!cache) { cache = read(); if (!cache || !cache.rounds) cache = store.seed(); } if (cache.store.singleMin === undefined) cache.store.singleMin = '20'; settleEnded(cache); settleRounds(cache); return cache; };
export const peekMarket = () => cache || read();
export function saveMarket(m = cache) { cache = m; store.write(m); return m; }
export function resetMarket() { cache = store.seed(); saveMarket(cache); return cache; }
const note = (M, by, what) => { M.log = [...(M.log || []), {on: TODAY_ISO, by: by.name, what}]; };
// Running the marketplace and working its orders are two rights (Team roles): who runs it may also work the orders.
export const mayRun = (T, by) => can(by.name, 'market.manage', T);
export const mayServe = (T, by) => can(by.name, 'market.orders', T) || mayRun(T, by);
const T0 = () => loadTeam();
const refuse = (T, by) => (mayRun(T, by) ? '' : 'Only a person who runs the marketplace can change it.');
const WHOLE = /^\d{1,4}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const dayOf = iso => DAYS[(new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7];
export const showTime = t => t;

// ---------- the store profile ----------
export const closedToday = (M = loadMarket(), iso = TODAY_ISO) => !M.store.hours[dayOf(iso)[0]];
export const hoursText = (M, key) => { const h = M.store.hours[key]; return h ? `${h[0]} to ${h[1]}` : 'Closed'; };
// The delivery fee and the smallest delivery order, in SAR: the store's own with its drivers, Grabt's when Grabt delivers.
export const feeSar = M => (grabtDrives() ? grabtRates().fee : Number(M.store.fee));
export const singleMinSar = M => (grabtDrives() ? grabtRates().minOrder : Number(M.store.singleMin));
export const deliveryText = M => (M.store.delivery ? `Delivery SAR ${feeSar(M).toFixed(2)} · ${M.store.fromMin}-${M.store.toMin} min` : 'Pickup only');
export function storeProblems(v) {
  const e = {};
  if (!String(v.name || '').trim() || String(v.name).trim().length > 40) e.name = 'Enter the store name customers see, up to 40 characters.';
  for (const [k] of DAYS) {
    const o = v['o_' + k], c = v['c_' + k];
    if (o === '' && c === '') continue;
    if (!TIME.test(o || '') || !TIME.test(c || '')) e['h_' + k] = 'Enter the opening and closing time as hours and minutes, for example 08:00, or leave both empty for a closed day.';
    else if (toMin(c) - toMin(o) < 60) e['h_' + k] = 'The store must be open for at least an hour.';
  }
  if (DAYS.every(([k]) => v['o_' + k] === '' && v['c_' + k] === '')) e.hours = 'The store must be open on at least one day.';
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(String(v.fee || '')) || Number(v.fee) > 50) e.fee = 'Enter the delivery fee, 0 to 50, with at most two decimals.';
  if (!/^\d{1,3}$/.test(String(v.singleMin ?? '')) || Number(v.singleMin) > 500) e.singleMin = 'Enter the minimum order for a single delivery in whole SAR, 0 to 500.';
  const fm = Number(v.fromMin), tm = Number(v.toMin);
  if (!WHOLE.test(String(v.fromMin || '')) || !WHOLE.test(String(v.toMin || '')) || fm < 10 || tm > 60 || tm < fm) e.minutes = 'Enter the delivery time in whole minutes: from at least 10 to at most 60, and the second number not below the first.';
  const pf = Number(v.pickupFrom), pt = Number(v.pickupTo);
  if (!WHOLE.test(String(v.pickupFrom || '')) || !WHOLE.test(String(v.pickupTo || '')) || pf < 1 || pt > 60 || pt < pf) e.pickup = 'Enter the pickup time in whole minutes: 1 to 60, and the second number not below the first.';
  if (!/^\d{1,2}(\.\d)?$/.test(String(v.rangeKm || '')) || Number(v.rangeKm) < 1 || Number(v.rangeKm) > 20) e.rangeKm = 'Enter the range in kilometres, 1 to 20.';
  if (!/^\d{1,4}$/.test(String(v.minOrder || '')) || Number(v.minOrder) < 20 || Number(v.minOrder) > 1000) e.minOrder = 'Enter the minimum group order in SAR, 20 to 1000.';
  if (!/^\d{1,2}$/.test(String(v.groupHours || '')) || Number(v.groupHours) < 1 || Number(v.groupHours) > 24) e.groupHours = 'Enter the group window in hours, 1 to 24.';
  if (!/^\d{1,2}$/.test(String(v.freeFrom || '')) || Number(v.freeFrom) < 2 || Number(v.freeFrom) > 20) e.freeFrom = 'Enter the number of buyers for free delivery, 2 to 20.';
  if (!/^\d{1,3}$/.test(String(v.leaveFine || '')) || Number(v.leaveFine) > 100) e.leaveFine = 'Enter the fine for leaving a group in SAR, 0 to 100.';
  for (const [k, at] of [['defaultAt3', 3], ['defaultAt5', 5]]) if (v[k] !== undefined && !(['0', ...PRESETS.map(String)].includes(String(v[k])))) e[k] = `Enter the discount for ${at} buyers: 0 for none, or an approved rate (${PRESETS.join(', ')}).`;
  if (v.defaultAt3 !== undefined && v.defaultAt5 !== undefined && Number(v.defaultAt5) < Number(v.defaultAt3)) e.defaultAt5 = 'The discount for 5 buyers cannot be less than the one for 3 buyers.';
  return e;
}
export function saveStore(M, v, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  const e = storeProblems(v); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const h = {}; for (const [k] of DAYS) h[k] = v['o_' + k] === '' ? null : [v['o_' + k], v['c_' + k]];
  if (v.drivers !== undefined) setDriversBy(v.drivers);
  Object.assign(M.store, {name: String(v.name).trim(), hours: h, delivery: v.delivery === true || v.delivery === 'yes', fee: String(v.fee), singleMin: String(v.singleMin), fromMin: String(v.fromMin), toMin: String(v.toMin), pickupFrom: String(v.pickupFrom), pickupTo: String(v.pickupTo),
    ...(v.groupBuying === undefined ? {} : {groupBuying: v.groupBuying === true || v.groupBuying === 'yes'}), rangeKm: String(v.rangeKm), minOrder: String(v.minOrder), groupHours: String(v.groupHours), freeFrom: String(v.freeFrom), leaveFine: String(v.leaveFine), ...(v.defaultAt3 === undefined ? {} : {defaultAt3: String(v.defaultAt3), defaultAt5: String(v.defaultAt5)}), updatedBy: by.name, updatedOn: TODAY_ISO});
  note(M, by, 'Changed the store profile'); saveMarket(M); return {ok: true};
}

// ---------- pickup windows ----------
export const windowOf = (M, id) => M.windows.find(w => w.id === id) || null;
export const windowLabel = w => `${w.label} · ${w.from}-${w.to}`;
export function windowProblems(M, v, id = '') {
  const e = {};
  if (!String(v.label || '').trim() || String(v.label).trim().length > 24) e.label = 'Enter a name for the window, up to 24 characters.';
  else if (M.windows.some(w => w.id !== id && w.label.toLowerCase() === String(v.label).trim().toLowerCase())) e.label = 'Another window has this name.';
  if (!TIME.test(v.from || '') || !TIME.test(v.to || '')) e.time = 'Enter the start and end as hours and minutes, for example 14:00.';
  else if (toMin(v.to) - toMin(v.from) < 30) e.time = 'A window lasts at least 30 minutes.';
  else if (M.windows.some(w => w.id !== id && w.active && toMin(v.from) < toMin(w.to) && toMin(w.from) < toMin(v.to)) && v.active !== false && v.active !== 'no') e.time = 'This window overlaps another active window.';
  if (!/^\d{1,3}$/.test(String(v.capacity || '')) || Number(v.capacity) < 1) e.capacity = 'Enter how many orders the window takes, a whole number from 1.';
  return e;
}
export function saveWindow(M, v, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  const id = v.id || '', e = windowProblems(M, v, id); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const active = !(v.active === false || v.active === 'no');
  if (!active && id && M.windows.filter(w => w.active && w.id !== id).length === 0) return {error: 'At least one window must stay on, or customers cannot pick up.'};
  let w = id ? windowOf(M, id) : null;
  if (id && !w) return {error: 'This window does not exist.'};
  if (!w) { M.seq.window += 1; w = {id: 'W-' + M.seq.window}; M.windows.push(w); }
  Object.assign(w, {label: String(v.label).trim(), from: v.from, to: v.to, capacity: Number(v.capacity), active});
  M.windows.sort((a, b) => toMin(a.from) - toMin(b.from));
  note(M, by, `${id ? 'Changed' : 'Added'} the pickup window ${w.label}`); saveMarket(M); return {window: w};
}
export function windowUse(M, id) { return (M.baskets || []).filter(b => !b.withdrawn && b.pickup === id && basketPhase(b) !== 'ended').length; }
export function removeWindow(M, id, by, openOrders = 0, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  const w = windowOf(M, id);
  if (!w) return {error: 'This window does not exist.'};
  if (['morning', 'midday', 'afternoon', 'evening'].includes(id)) return {error: 'The four standard windows stay; turn one off instead.'};
  if (openOrders > 0) return {error: `${openOrders} open ${openOrders === 1 ? 'order uses' : 'orders use'} this window.`};
  if (windowUse(M, id)) return {error: 'A basket uses this window.'};
  M.windows = M.windows.filter(x => x.id !== id); note(M, by, `Removed the pickup window ${w.label}`); saveMarket(M); return {ok: true};
}

// ---------- group buying: one group for the branch (owner, 26 Nov 2026) ----------
// The branch has at most one open group. A member buys any items they like from this branch, never from another. An item with a group price gets cheaper
// when the group has enough members; every other item stays at its offer price and still counts. The minimum order, the time to fill, free delivery and
// the fee for leaving belong to the whole group (the Store tab's rules). Closing it makes one delivery order for each member (components/market-ops.js).
export const ROUND_LABEL = {collecting: ['neutral', 'Collecting'], ready: ['warning', 'To close'], closed: ['neutral', 'Closed'], expired: ['danger', 'Expired'], stopped: ['neutral', 'Ended early']};
export const roundsOf = M => M.rounds || [];
export const openRound = M => roundsOf(M).find(r => r.state === 'open') || null;
export const roundOf = (M, id) => roundsOf(M).find(r => r.id === id) || null;
export const membersOf = r => (r ? r.members.length : 0);
export const unitsIn = r => (r ? r.members.reduce((n, m) => n + m.lines.reduce((k, l) => k + l.qty, 0), 0) : 0);
export const closesText = r => `${r.closes.date} ${r.closes.time}`;
export const minOf = M => Math.round(Number(M.store.minOrder) * 100);
// Why the shop cannot offer group buying now, or ''.
export const groupingOff = M => (!M.store.delivery ? 'Delivery is off in the Store tab. A group is delivered, so no new group can start.' : M.store.groupBuying === false ? 'Group buying is off in the Store tab.' : '');
// The live offer on the item that customers can see.
export const shownOffer = (code, demo = peekDemo(), O = loadOffers()) => O.offers.find(o => o.batch === inventoryCodeOf(code) && o.listed && isLive(o, demo)) || null;

// ---------- an item's group price ----------
export const stepReached = (steps, members) => steps.filter(s => s.buyers <= members).reduce((b, s) => (!b || s.buyers > b.buyers ? s : b), null);
// The approved rates a group may add on top of an offer: deeper than its rate and not below cost.
const deeperThan = offer => PRESETS.filter(r => r > Number(offer.rate) && !belowCost(priceAt(offer.original, r), offer.cost));
// Why the offer can carry no group price at all, or ''.
export const noGroupRoom = offer => (deeperThan(offer).length ? '' : `No approved rate deeper than ${offer.rate}% stays at or above cost, so a group price would give customers nothing more.`);
// The item's group price steps, beyond its offer's own rate ([] = no group price).
export const groupPriceOf = (M, code) => ((M.groupPrices || {})[code] || []).map(s => ({...s}));
// The steps customers get: one member at the offer's rate, then the item's steps that are still deeper than it and not below cost.
// The market's default group ladder (Store tab): the discount at 3 buyers and at 5 buyers for any item; 0 leaves a step out. An item gets the better of its own group price and this ladder.
export const ladderOf = M => [{buyers: 3, rate: Number(M.store.defaultAt3 ?? 10)}, {buyers: 5, rate: Number(M.store.defaultAt5 ?? 20)}].filter(s => s.rate > 0);
export const stepsFor = (M, code, offer) => {
  const deeper = deeperThan(offer);
  return mergeGroupSteps({first: Number(offer.rate), own: groupPriceOf(M, code).filter(s => deeper.includes(s.rate)), defaults: ladderOf(M), ok: r => deeper.includes(r)});
};
// A basket's steps: its own and the default ladder, the better of the two, where every item stays at or above cost.
export function basketStepsOf(M, basket, demo = peekDemo(), O = loadOffers()) {
  const own = basket.steps && basket.steps.length ? basket.steps : [{buyers: 1, rate: basket.rate}];
  const offers = basket.items.map(c => shownOffer(c, demo, O));
  const ok = r => PRESETS.includes(r) && offers.every(o => o && !belowCost(priceAt(o.original, r), o.cost) && priceAt(o.original, r) < priceAt(o.original, basket.rate));
  return mergeGroupSteps({first: Number(basket.rate), own: own.filter(s => s.buyers > 1), defaults: ladderOf(M), ok});
}
// A suggestion for a new group price: the catalog's usual steps that are deeper than the offer.
export function defaultSteps(code, offer) {
  const ok = deeperThan(offer);
  const later = (BASE_STEPS[code] || []).filter(([buyers, rate]) => buyers > 1 && ok.includes(rate)).map(([buyers, rate]) => ({buyers, rate}));
  return later.length || !ok.length ? later : [{buyers: 4, rate: ok[0]}];
}
export function parseSteps(text) {
  const out = [];
  for (const part of String(text || '').split(';').map(x => x.trim()).filter(Boolean)) { const [b, r] = part.split(':'); if (!/^\d{1,2}$/.test(b || '') || !/^\d{1,3}$/.test(r || '')) return null; out.push({buyers: Number(b), rate: Number(r)}); }
  return out;
}
export const stepsText = steps => steps.map(s => `${s.buyers}:${s.rate}`).join('; ');
// steps: the later steps, as text or a list.
export function groupPriceProblem(M, offer, code, steps) {
  if (!offer || offer.status !== 'approved') return 'Only an active offer can have a group price.';
  const st = typeof steps === 'string' ? parseSteps(steps) : steps;
  if (!st) return 'Write each step as members:rate, separated by semicolons, for example 4:30.';
  if (!st.length) return 'Write at least one step, for example 4:30.';
  if (st[0].buyers < 2) return 'A group price starts at 2 members or more.';
  for (let i = 0; i < st.length; i++) {
    const x = st[i], before = i ? st[i - 1] : {buyers: 1, rate: Number(offer.rate)};
    if (!PRESETS.includes(x.rate)) return `${x.rate}% is not an approved rate: use ${PRESETS.join(', ')}.`;
    if (x.buyers <= before.buyers || x.rate <= before.rate) return `Each step needs more members and a higher rate than the one before. The offer itself is ${offer.rate}%.`;
    if (belowCost(priceAt(offer.original, x.rate), offer.cost)) return `${x.rate}% would sell below cost.`;
  }
  return '';
}
export function setGroupPrice(M, Of, offer, steps, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  const code = offer ? shopCodeOf(offer.batch) : '', p = groupPriceProblem(M, offer, code, steps) || codeInTheWay(M, code); if (p) return {error: p};
  const st = typeof steps === 'string' ? parseSteps(steps) : steps;
  M.groupPrices = {...(M.groupPrices || {}), [code]: st};
  offer.history = [...(offer.history || []), {on: TODAY_ISO, by: by.name, what: `Set the group price: ${st.map(x => `${x.rate}% from ${x.buyers} members`).join(', ')}`}];
  saveOffers(Of); note(M, by, `Set the group price of ${code}`); saveMarket(M); return {steps: st};
}
export function removeGroupPrice(M, Of, offer, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  const code = offer ? shopCodeOf(offer.batch) : '';
  if (!groupPriceOf(M, code).length) return {error: 'This item has no group price.'};
  delete M.groupPrices[code];
  offer.history = [...(offer.history || []), {on: TODAY_ISO, by: by.name, what: 'Removed the group price'}];
  saveOffers(Of); note(M, by, `Removed the group price of ${code}`); saveMarket(M); return {ok: true};
}

// ---------- what a member pays ----------
// One item or basket as a member of a group of n members pays it: its sales lines (prices in halalas), or why it cannot be bought now.
export function priceLine(M, code, qty, n, demo = peekDemo(), Of = loadOffers()) {
  const basket = (M.baskets || []).find(b => b.id === code);
  if (basket && basketPhase(basket) !== 'live') return {code, qty, name: basket.title, parts: [], total: 0, why: `The basket ${basket.title} is not on sale.`};
  const parts = [];
  for (const c of basket ? basket.items : [code]) {
    const o = shownOffer(c, demo, Of), b = demo && batchOf(demo, inventoryCodeOf(c));
    if (!o || !b) return {code, qty, name: basket ? basket.title : (b ? b.product : c), parts: [], total: 0, why: `${b ? b.product : c} is not on offer now.`};
    const rate = basket ? (stepReached(basketStepsOf(M, basket, demo, Of), n) || {rate: basket.rate}).rate : stepReached(stepsFor(M, c, o), Math.max(n, 1)).rate;
    parts.push({code: c, product: o.productCode, name: o.product, unit: 'Unit', price: priceAt(o.original, rate), was: o.original, qty, rate});
  }
  return {code, qty, name: basket ? basket.title : parts[0].name, parts, total: parts.reduce((t, x) => t + x.price * x.qty, 0), why: ''};
}
// A group as it stands at n members: each member's items and goods, the goods of the whole group and the lines that cannot be bought now.
export function roundFigures(M, r, demo = peekDemo(), Of = loadOffers(), n = membersOf(r)) {
  const members = r.members.map(m => { const rows = m.lines.map(l => priceLine(M, l.code, l.qty, n, demo, Of)); return {member: m, rows, goods: rows.reduce((t, x) => t + x.total, 0)}; });
  return {members, goods: members.reduce((t, m) => t + m.goods, 0), missing: members.flatMap(m => m.rows.filter(x => x.why).map(x => ({member: m.member, why: x.why, code: x.code})))};
}
// The goods of a group: today's while it is open, what they were when it ended.
export const roundValue = (M, r, demo = peekDemo(), Of = loadOffers()) => (r.state === 'open' ? roundFigures(M, r, demo, Of).goods : r.value || 0);
export const roundPhase = (M, r, demo = peekDemo(), Of = loadOffers()) => (r.state !== 'open' ? r.state : roundValue(M, r, demo, Of) >= minOf(M) ? 'ready' : 'collecting');
// The next number of members at which a price in the group drops, or null.
export function nextStepOf(M, r, demo = peekDemo(), Of = loadOffers()) {
  const codes = [...new Set(r.members.flatMap(m => m.lines.map(l => l.code)))];
  const next = codes.flatMap(c => { const b = (M.baskets || []).find(x => x.id === c); if (b) return basketStepsOf(M, b, demo, Of); const o = shownOffer(c, demo, Of); return o ? stepsFor(M, c, o) : []; }).map(x => x.buyers).filter(x => x > membersOf(r));
  return next.length ? Math.min(...next) : null;
}

// ---------- joining, leaving, ending ----------
// What the customer's app is told about a group (components/shop-notifications.js reads these events).
export function tellShop(id, title, text) {
  if (HERE !== MAIN) return;
  try {
    const list = JSON.parse(sessionStorage.getItem('grabt-shop-events') || '[]');
    if (!list.some(e => e.id === id)) sessionStorage.setItem('grabt-shop-events', JSON.stringify([...list, {id, kind: 'group-news', group: 'GRP-' + OWN_STORE, title, text}]));
  } catch (e) { /* storage blocked */ }
}
const memberIn = r => r.members.find(m => m.key === 'shop');
const addHours = (date, time, hours) => { const t = new Date(new Date(`${date}T${time}:00Z`).getTime() + hours * 3600000).toISOString(); return {date: t.slice(0, 10), time: t.slice(11, 16)}; };
export function joinProblem(M, member) {
  if (groupingOff(M)) return groupingOff(M);
  if (!String(member.address || '').trim()) return 'A delivery address is needed.';
  if (!(member.lines || []).length || member.lines.some(l => !Number.isInteger(l.qty) || l.qty < 1)) return 'Add at least one item.';
  return '';
}
// A customer joins the branch's open group, or starts one. Joining again replaces their items. now: {date, time}.
export function joinRound(M, member, now = {date: TODAY_ISO, time: '12:00'}) {
  const p = joinProblem(M, member); if (p) return {error: p};
  let r = openRound(M);
  if (!r) { M.seq.group = (M.seq.group || 0) + 1; r = {id: `GRP-${OWN_STORE}-${M.seq.group}`, state: 'open', opened: now.date, closes: addHours(now.date, now.time, Number(M.store.groupHours)), members: []}; M.rounds = [r, ...roundsOf(M)]; }
  const at = r.members.findIndex(m => m.key === member.key);
  if (at < 0) r.members.push(member); else r.members[at] = {...r.members[at], ...member};
  saveMarket(M); return {round: r};
}
// A member leaves the open group. A group nobody is left in is removed.
export function leaveRound(M, key) {
  const r = openRound(M); if (!r || !r.members.some(m => m.key === key)) return false;
  r.members = r.members.filter(m => m.key !== key);
  if (!r.members.length) M.rounds = roundsOf(M).filter(x => x !== r);
  saveMarket(M); return true;
}
const endRound = (M, r, state, more, demo, Of) => Object.assign(r, {value: roundFigures(M, r, demo, Of).goods, state, ...more});
// An open group whose closing day has passed has expired. Its members are told; nothing is charged.
export function settleRounds(M, demo = peekDemo(), Of = loadOffers()) {
  const r = openRound(M); if (!r || !demo || r.closes.date >= TODAY_ISO) return false;
  endRound(M, r, 'expired', {}, demo, Of);
  if (memberIn(r)) tellShop(`${r.id}:expired`, 'Your group order closed', `The group at ${M.store.name} did not close in time. Nothing was charged.`);
  saveMarket(M); return true;
}
export function extendProblem(M, r) {
  if (!r || !['open', 'expired'].includes(r.state)) return 'Only an open or expired group can be extended.';
  if (r.state === 'expired' && openRound(M)) return `${openRound(M).id} is open. A branch has one open group at a time.`;
  return r.state === 'expired' ? groupingOff(M) : '';
}
export function extendRound(M, id, hours, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  const r = roundOf(M, id), p = extendProblem(M, r); if (p) return {error: p};
  const h = Number(hours); if (!Number.isInteger(h) || h < 1 || h > 48) return {error: 'Extend by 1 to 48 hours.'};
  const was = r.state;
  r.closes = was === 'expired' ? addHours(TODAY_ISO, '12:00', h) : addHours(r.closes.date, r.closes.time, h);
  r.state = 'open'; delete r.value;
  if (memberIn(r)) tellShop(`${r.id}:extended:${r.closes.date}:${r.closes.time}`, 'Your group order has more time', `The group at ${M.store.name} now closes on ${r.closes.date} at ${r.closes.time}.`);
  note(M, by, `Extended ${r.id} by ${h} hours`); saveMarket(M); return {round: r};
}
export const stopProblemOf = (r, why) => (!r || r.state !== 'open' ? 'Only an open group can be ended.' : String(why || '').trim().length < 5 ? 'Say why you end it (at least 5 characters). Members read this.' : '');
export function stopRound(M, id, why, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  const r = roundOf(M, id), p = stopProblemOf(r, why); if (p) return {error: p};
  endRound(M, r, 'stopped', {stoppedBy: by.name, stoppedOn: TODAY_ISO, why: String(why).trim()}, peekDemo(), loadOffers());
  if (memberIn(r)) tellShop(`${r.id}:stopped`, 'Your group order was stopped', `${M.store.name}: ${r.why}. Nothing was charged.`);
  note(M, by, `Ended ${r.id}: ${r.why}`); saveMarket(M); return {round: r};
}

// ---------- one extra per offer (plan D3) ----------
// The extra an item carries now: a group price, or a promo code that is live or scheduled. Past codes are history.
export const currentPromosOf = (M, code) => M.promos.filter(p => !p.standing && p.item === code && ['live', 'scheduled'].includes(promoPhase(p)));
export const extrasOf = (M, code) => [...(groupPriceOf(M, code).length ? ['group'] : []), ...(currentPromosOf(M, code).length ? ['code'] : [])];
useExtraCheck(o => extrasOf(loadMarket(), shopCodeOf(o.batch)).length > 0);
const codeInTheWay = (M, code) => { const p = currentPromosOf(M, code)[0]; return p ? `This offer already has the promo code ${p.code}. Cancel it first: an offer carries one extra.` : ''; };
// Why a group price cannot be added to the item, or '' (the same for a new code below).
export const groupBlocked = (M, code) => (!M.store.delivery ? 'Delivery is off in the Store tab. A group is delivered, so no group price can be added.' : codeInTheWay(M, code));
export const codeBlocked = (M, code, id = '') => {
  if (groupPriceOf(M, code).length) return 'This offer has a group price. Remove it first: an offer carries one extra.';
  const p = currentPromosOf(M, code).find(x => x.id !== id);
  return p ? `This offer already has the promo code ${p.code}. Cancel it first: an offer carries one extra.` : '';
};

// ---------- what depends on an offer (plan section 6) ----------
// Ending or hiding an offer removes its group price, takes the product out of the open group, and stops its current promo codes and every live or
// scheduled basket that holds it.
export function dependantsOf(M, offer) {
  const code = shopCodeOf(offer.batch), baskets = M.baskets.filter(b => ['live', 'scheduled'].includes(basketPhase(b)) && b.items.includes(code));
  const gone = [code, ...baskets.map(b => b.id)], r = openRound(M), holders = r ? r.members.filter(m => m.lines.some(l => gone.includes(l.code))) : [];
  return {code, step: groupPriceOf(M, code).length > 0, group: holders.length ? {round: r, members: holders, gone} : null, codes: currentPromosOf(M, code), baskets};
}
export const hasDependants = d => !!(d.step || d.group || d.codes.length || d.baskets.length);
useBasketCheck(o => dependantsOf(loadMarket(), o).baskets.length > 0);
// Called once the offer has been ended or hidden, or has ended on its own. Each one keeps why it stopped, and the offer's history names them.
// Called once the offer has been ended or hidden, or has ended on its own. Each one keeps why it stopped, and the offer's history names them.
export function stopDependants(M, Of, offer, by, why) {
  const d = dependantsOf(M, offer); if (!hasDependants(d)) return d;
  if (d.step) delete M.groupPrices[d.code];
  if (d.group) {
    const {round: r, members, gone} = d.group;
    for (const m of members) {
      m.lines = m.lines.filter(l => !gone.includes(l.code));
      if (m.key === 'shop') tellShop(`${r.id}:${d.code}:out`, 'An item left your group order', `${offer.product} is no longer on offer at ${M.store.name}. It was taken out of your group order.`);
    }
    r.members = r.members.filter(m => m.lines.length);
    if (!r.members.length) M.rounds = roundsOf(M).filter(x => x !== r);
  }
  for (const p of d.codes) Object.assign(p, {cancelled: true, cancelledBy: by.name, cancelledOn: TODAY_ISO, why});
  for (const b of d.baskets) Object.assign(b, {withdrawn: true, withdrawnBy: by.name, withdrawnOn: TODAY_ISO, why});
  const n = d.group ? d.group.members.length : 0;
  const named = [...(d.step ? ['the group price'] : []), ...(d.group ? [`the product in ${d.group.round.id} (${n} ${n === 1 ? 'member' : 'members'})`] : []), ...d.codes.map(p => `the promo code ${p.code}`), ...d.baskets.map(b => `the basket ${b.title}`)];
  offer.history = [...(offer.history || []), {on: TODAY_ISO, by: by.name, what: `Ended with it: ${named.join(', ')}`}];
  saveOffers(Of); note(M, by, `Ended ${named.join(', ')}: ${why}`); saveMarket(M); return {...d, named};
}
// An offer also ends on its own: its end date passes, its batch expires or no unit is left. What depends on it stops then, the same way. Each ending
// is handled once, so a basket that someone puts back stays back (it shows as not showing). If the offer can sell again, a later ending counts anew.
export function settleEnded(M, demo = peekDemo(), Of = loadOffers()) {
  let changed = false;
  for (const o of Of.offers) {
    if (o.status !== 'approved') continue;
    const why = endedForGood(o, demo);
    if (!why) { if (demo && o.endedAlone) { delete o.endedAlone; changed = true; } continue; }
    if (o.endedAlone) continue;
    o.endedAlone = {on: TODAY_ISO, why}; changed = true;
    const d = stopDependants(M, Of, o, {name: 'the system'}, why);
    if (d.named) o.endedAlone.stopped = d.named;
  }
  if (changed) saveOffers(Of);
}

// ---------- baskets ----------
export const basketPhase = (b, today = TODAY_ISO) => (b.withdrawn ? 'withdrawn' : b.to < today ? 'ended' : b.from > today ? 'scheduled' : 'live');
export const PHASE_LABEL = {live: ['success', 'Active'], scheduled: ['neutral', 'Scheduled'], ended: ['neutral', 'Ended'], withdrawn: ['neutral', 'Withdrawn']};
// What a basket needs from the offers: each item has a live approved offer (listed or not). Returns {prices, original, cost, one, items, problems}.
export function basketFigures(M, items, rate, demo = peekDemo(), O = loadOffers()) {
  const rows = items.map(code => { const o = O.offers.find(x => x.batch === inventoryCodeOf(code) && isLive(x, demo)); return {code, offer: o || null}; });
  const missing = rows.filter(r => !r.offer).map(r => r.code);
  const original = rows.reduce((n, r) => n + (r.offer ? r.offer.original : 0), 0), cost = rows.reduce((n, r) => n + (r.offer ? r.offer.cost : 0), 0);
  const one = rows.reduce((n, r) => n + (r.offer ? priceAt(r.offer.original, r.offer.rate) : 0), 0);
  return {rows, missing, original, cost, one, price: priceAt(original, rate)};
}
// A basket's own group steps: the first is the basket's rate for one buyer, each later one an approved rate for more buyers, none below cost.
function stepsProblems(steps, rate, original, cost) {
  const e = [];
  if (steps[0].buyers !== 1 || steps[0].rate !== rate) e.push(`The first step is one buyer at the basket's own rate, ${rate}%.`);
  steps.forEach((s, i) => {
    if (i === 0) return;
    if (!PRESETS.includes(s.rate)) e.push(`${s.rate}% is not an approved rate: use ${PRESETS.join(', ')}.`);
    if (s.buyers <= steps[i - 1].buyers || s.rate <= steps[i - 1].rate) e.push('Each step needs more buyers and a higher rate than the one before.');
    if (belowCost(priceAt(original, s.rate), cost)) e.push(`${s.rate}% would sell below cost.`);
  });
  return e;
}
export function basketProblems(M, v, id = '', demo = peekDemo(), O = loadOffers()) {
  const e = {}, items = v.items || [];
  if (!String(v.title || '').trim() || String(v.title).trim().length > 40) e.title = 'Enter a name for the basket, up to 40 characters.';
  if (items.length < 3 || items.length > 5 || new Set(items).size !== items.length) e.items = 'Choose 3 to 5 different items.';
  if (!PRESETS.includes(Number(v.rate))) e.rate = `Choose an approved rate: ${PRESETS.join(', ')}%.`;
  const w = windowOf(M, v.pickup);
  if (!w || !w.active) e.pickup = 'Choose a pickup window that is on.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(v.to || '')) e.dates = 'Choose the first and last day.';
  else if (v.to < v.from) e.dates = 'The last day is before the first day.';
  else if (v.to < TODAY_ISO) e.dates = 'The last day is in the past.';
  if (!e.items && !e.rate) {
    const f = basketFigures(M, items, Number(v.rate), demo, O);
    if (f.missing.length) e.items = `${f.missing.join(', ')} ${f.missing.length === 1 ? 'has' : 'have'} no active discount. Approve a discount on the batch first.`;
    else if (belowCost(f.price, f.cost)) e.rate = 'This rate sells the basket below the cost of its items.';
    else if (f.price >= f.one) e.rate = 'This basket is not cheaper than buying its items one by one. Choose a higher rate.';
    else if ((v.steps || []).length) { const pe = stepsProblems(v.steps, Number(v.rate), f.original, f.cost); if (pe.length) e.steps = pe[0]; else if ((v.steps || []).some(s => priceAt(f.original, s.rate) >= f.one)) e.steps = 'A group step must stay below the items bought one by one.'; }
  }
  return e;
}
export function saveBasket(M, v, by, T = T0(), demo = peekDemo(), O = loadOffers()) {
  const no = refuse(T, by); if (no) return {error: no};
  const id = v.id || '', e = basketProblems(M, v, id, demo, O); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  let b = id ? M.baskets.find(x => x.id === id) : null;
  if (id && !b) return {error: 'This basket does not exist.'};
  if (b && basketPhase(b) === 'ended') return {error: 'An ended basket cannot be changed.'};
  if (!b) { M.seq.basket += 1; b = {id: 'BSK-R' + M.seq.basket, by: by.name, withdrawn: false}; M.baskets.unshift(b); }
  Object.assign(b, {title: String(v.title).trim(), items: [...v.items], rate: Number(v.rate), pickup: v.pickup, steps: (v.steps || []).map(s => ({...s})), from: v.from, to: v.to});
  note(M, by, `${id ? 'Changed' : 'Made'} the basket ${b.id}`); saveMarket(M); return {basket: b};
}
export function withdrawBasket(M, b, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  if (!b || ['ended', 'withdrawn'].includes(basketPhase(b))) return {error: 'Only a live or scheduled basket can be withdrawn.'};
  Object.assign(b, {withdrawn: true, withdrawnBy: by.name, withdrawnOn: TODAY_ISO}); note(M, by, `Withdrew the basket ${b.id}`); saveMarket(M); return {basket: b};
}
export function restoreBasket(M, b, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  if (!b || !b.withdrawn) return {error: 'Only a withdrawn basket can be put back.'};
  if (b.byGrabt) return {error: 'Grabt withdrew this basket. Only Grabt can put it back.'};
  if (b.to < TODAY_ISO) return {error: 'Its last day has passed.'};
  b.withdrawn = false; delete b.withdrawnBy; delete b.withdrawnOn; delete b.why; note(M, by, `Put the basket ${b.id} back`); saveMarket(M); return {basket: b};
}
// Why a live basket is not showing to customers, or ''.
export function basketBlock(M, b, demo = peekDemo(), O = loadOffers()) {
  if (basketPhase(b) !== 'live') return '';
  const f = basketFigures(M, b.items, b.rate, demo, O);
  const paused = f.missing.filter(c => O.offers.some(o => o.batch === inventoryCodeOf(c) && stateOf(o, demo) === 'paused'));
  if (f.missing.length) return paused.length === f.missing.length ? `${paused.join(', ')}: the ${paused.length === 1 ? 'offer is' : 'offers are'} paused` : `${f.missing.join(', ')} ${f.missing.length === 1 ? 'has' : 'have'} no active discount`;
  const hidden = f.rows.filter(r => !r.offer.listed).map(r => r.code);
  if (hidden.length) return `${hidden.join(', ')} ${hidden.length === 1 ? 'is' : 'are'} hidden from the marketplace`;
  const w = windowOf(M, b.pickup); if (!w || !w.active) return 'Its pickup window is off';
  if (belowCost(f.price, f.cost) || f.price >= f.one) return 'It is no longer cheaper than its items';
  return '';
}

// ---------- promotion codes ----------
export const promoPhase = (p, today = TODAY_ISO) => (p.cancelled ? 'cancelled' : p.to < today ? 'ended' : p.from > today ? 'scheduled' : 'live');
export const PROMO_LABEL = {live: ['success', 'Active'], scheduled: ['neutral', 'Scheduled'], ended: ['neutral', 'Ended'], cancelled: ['neutral', 'Ended early']};
export function promoProblems(M, v, id = '', demo = peekDemo(), O = loadOffers()) {
  const e = {}, code = String(v.code || '').trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9]{3,11}$/.test(code)) e.code = 'Enter a code of 4 to 12 letters and numbers, starting with a letter.';
  else if (M.promos.some(p => p.id !== id && p.standing && p.code === code)) e.code = 'This code belongs to a standing promotion of the shop.';
  else if (M.promos.some(p => p.id !== id && p.code === code)) e.code = 'This code is already used.';
  if (!v.item) e.item = 'Choose an item of the store.';
  else {
    const o = O.offers.find(x => x.batch === inventoryCodeOf(v.item) && isLive(x, demo));
    if (!o) e.item = 'This item has no active discount. A promotion goes on top of an approved discount.';
    else if (!o.listed) e.item = 'Show the offer to customers first: a promo code works in the marketplace only.';
    else if (!PRESETS.includes(Number(v.rate))) e.rate = `Choose an approved rate: ${PRESETS.join(', ')}%.`;
    else if (Number(v.rate) <= Number(o.rate)) e.rate = `The promotion must be deeper than the discount (${o.rate}%).`;
    else if (belowCost(priceAt(o.original, Number(v.rate)), o.cost)) e.rate = 'This rate sells below cost.';
  }
  if (!PRESETS.includes(Number(v.rate)) && !e.rate) e.rate = `Choose an approved rate: ${PRESETS.join(', ')}%.`;
  // A new code (or a code moved to another item) must not give the offer a second extra.
  const before = id ? M.promos.find(p => p.id === id) : null;
  if ((!before || before.item !== v.item) && !e.item && codeBlocked(M, v.item, id)) e.extra = codeBlocked(M, v.item, id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.from || '') || !/^\d{4}-\d{2}-\d{2}$/.test(v.to || '')) e.dates = 'Choose the first and last day.';
  else if (v.to < v.from) e.dates = 'The last day is before the first day.';
  else if (v.to < TODAY_ISO) e.dates = 'The last day is in the past.';
  return e;
}
export function savePromo(M, v, by, T = T0(), demo = peekDemo(), O = loadOffers()) {
  const no = refuse(T, by); if (no) return {error: no};
  const id = v.id || '', e = promoProblems(M, v, id, demo, O); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  let p = id ? M.promos.find(x => x.id === id) : null;
  if (id && !p) return {error: 'This promotion does not exist.'};
  if (p && ['ended', 'cancelled'].includes(promoPhase(p))) return {error: 'An ended or cancelled promotion cannot be changed.'};
  if (!p) { M.seq.promo += 1; p = {id: 'PRM-' + M.seq.promo, by: by.name, cancelled: false}; M.promos.unshift(p); }
  Object.assign(p, {code: String(v.code).trim().toUpperCase(), item: v.item, rate: Number(v.rate), from: v.from, to: v.to});
  // The code is the offer's extra, so customers can no longer start a group on it.
  const offer = O.offers.find(x => x.batch === inventoryCodeOf(v.item) && x.status === 'approved' && x.group !== false);
  if (offer) { offer.group = false; offer.history = [...(offer.history || []), {on: TODAY_ISO, by: by.name, what: `Added the promo code ${p.code}: group buying turned off`}]; saveOffers(O); }
  note(M, by, `${id ? 'Changed' : 'Made'} the promotion ${p.code}`); saveMarket(M); return {promo: p};
}
export function cancelPromo(M, p, by, T = T0()) {
  const no = refuse(T, by); if (no) return {error: no};
  if (!p || ['ended', 'cancelled'].includes(promoPhase(p))) return {error: 'Only a live or scheduled code can be ended.'};
  Object.assign(p, {cancelled: true, cancelledBy: by.name, cancelledOn: TODAY_ISO}); note(M, by, `Ended the code ${p.code}`); saveMarket(M); return {promo: p};
}

// ---------- payouts ----------
export const payoutLabel = {expected: ['neutral', 'Expected'], topay: ['warning', 'To pay'], paid: ['success', 'Paid'], held: ['danger', 'Held']};
// Nothing before the paid time began. `by`: the goods sold in each discount row, each at its own rate; goods with no row count at the standard row.
export const feeOf = (sales, date, by = []) => (feeRateOn(date) ? commissionOn(sales, by, date) : 0);
// The store pays Grabt what it owes: the open days are netted off and count as settled.
export function payOwed(M, days) {
  M.settled = M.settled || {};
  for (const d of days) M.settled[d.date] = (M.settled[d.date] || 0) - d.bank;
  saveMarket(M);
}
// The money is confirmed in Finance, by a person who moves money (owner, 26 Nov 2026). Marketplace shows the same days, view only.
const noMoney = (T, by) => (can(by.name, 'finance.pay', T) ? '' : 'Only the owner or the Finance role confirms the shop money.');
export function confirmPayout(M, day, by, T = T0()) {
  const no = noMoney(T, by); if (no) return {error: no};
  if (day.status === 'paid') return {error: 'This day is already paid.'};
  if (day.status === 'held') return {error: 'Release the hold first.'};
  if (day.date >= TODAY_ISO) return {error: 'A day can be confirmed after it has ended.'};
  M.seq.payout += 1;
  M.payouts.push({date: day.date, orders: day.orders, sales: day.sales, rows: day.rows || [], delivery: day.delivery || 0, cash: day.cash || 0, status: 'paid', paidOn: TODAY_ISO, ref: 'MK-' + String(M.seq.payout).padStart(4, '0'), by: by.name});
  note(M, by, `Confirmed the payout of ${day.date}`); saveMarket(M); return {ok: true};
}
export function releaseHold(M, date, reasonText, by, T = T0()) {
  const no = noMoney(T, by); if (no) return {error: no};
  const p = M.payouts.find(x => x.date === date && x.status === 'held');
  if (!p) return {error: 'This day is not held.'};
  if (String(reasonText || '').trim().length < 5) return {error: 'Say what was settled with the customer or the bank.'};
  Object.assign(p, {status: 'paid', paidOn: TODAY_ISO, ref: 'MK-' + String(++M.seq.payout).padStart(4, '0'), releasedBy: by.name, releaseNote: String(reasonText).trim()});
  note(M, by, `Released the hold on ${date}`); saveMarket(M); return {ok: true};
}
