// Offers store (owner, 25 Nov 2026). An offer is a decision about one Inventory batch: sell it at a percentage off before it expires.
// It READS Inventory (the batch, its quantity, expiry and cost) and the catalog price; it keeps only what the decision itself needs:
// who asked and why, who approved at which rate, when it ended and what was left. The till (Sales) and the customer shop read the live rate from here
// (components/discount.js approvedOffersOf). Kept in this tab (sessionStorage) as grabt.demo.offers.v2. The clock is the fixed 18 Oct 2026.
import {peekDemo, expiryInfo, available} from './demo-data.js';
import {marginOf, belowCost} from './vat.js';
import {loadTeam, permOf, memberByName, can, TODAY_ISO, showDate, isIso} from './team-data.js';
import {placeStore} from './place.js';

const KEY = 'grabt.demo.offers.v2';
export const PRESETS = [10, 20, 30];
export const STATUS = {pending: ['warning', 'To approve'], approved: ['success', 'Active'], returned: ['neutral', 'Returned'], rejected: ['neutral', 'Rejected'], ended: ['neutral', 'Ended'], paused: ['warning', 'Paused'], over: ['warning', 'To close']};
export const OPEN = ['pending', 'approved', 'returned'];

// The seed holds an offer in every status, so no list opens empty: one waiting, one returned, one rejected, four active (milk with a group price, apples with a
// promo code and an end date, yogurt with neither because 30% leaves no deeper rate, chocolate hidden from the marketplace), two ended
// (one at a loss the approver accepted). They agree with the Inventory seed (same batches and costs) and with the Sales history (what they sold).
const offer = (id, batch, productCode, product, original, cost, rate, by, on, reason, status, more = {}, history = []) => ({id, batch, productCode, product, rate, reason, by, on, status, original, cost, history: [{on, by, what: `Asked for ${rate}% off`}, ...history], ...more});
const seed = () => ({
  seq: {offer: 19},
  offers: [
    offer('DSC-019', 'BAN-009', 'P-003', 'Bananas', 425, 250, 20, 'Omar Khaled', '2026-10-17', 'Two days left and half the bay is still full', 'pending'),
    offer('DSC-018', 'EGG-022', 'P-008', 'Eggs', 1400, 900, 50, 'Omar Khaled', '2026-10-16', 'Slow seller, a week left', 'returned', {decidedBy: 'Sara Ali', decidedOn: '2026-10-16', note: 'Fifty percent is too deep. Try twenty.'}, [{on: '2026-10-16', by: 'Sara Ali', what: 'Returned for changes: Fifty percent is too deep. Try twenty.'}]),
    offer('DSC-017', 'CHE-031', 'P-007', 'Cheddar cheese', 1800, 250, 60, 'Omar Khaled', '2026-10-15', 'Cheese is selling slowly', 'rejected', {decidedBy: 'Layla Haddad', decidedOn: '2026-10-15', note: 'There are still two weeks left. Not worth the loss.'}, [{on: '2026-10-15', by: 'Layla Haddad', what: 'Rejected: There are still two weeks left. Not worth the loss.'}]),
    offer('DSC-016', 'MIL-021', 'P-002', 'Fresh milk', 650, 250, 20, 'Layla Haddad', '2026-10-16', 'Seven days left and the fridge is full', 'approved', {requested: 20, decidedBy: 'Sara Ali', decidedOn: '2026-10-16', listed: true, to: '', sinceSales: 0, belowCost: false, startUnits: 30}, [{on: '2026-10-16', by: 'Sara Ali', what: 'Approved at 20%'}, {on: '2026-10-16', by: 'Layla Haddad', what: 'Showed the offer in the marketplace'}]),
    offer('DSC-015', 'YOG-018', 'P-001', 'Fresh yogurt', 500, 250, 30, 'Layla Haddad', '2026-10-16', 'Three days left, forty cups on hand', 'approved', {requested: 30, decidedBy: 'Sara Ali', decidedOn: '2026-10-16', listed: true, to: '', sinceSales: 0, belowCost: false, startUnits: 42, group: false}, [{on: '2026-10-16', by: 'Sara Ali', what: 'Approved at 30%'}, {on: '2026-10-16', by: 'Layla Haddad', what: 'Showed the offer in the marketplace'}]),
    offer('DSC-014', 'APP-025', 'P-006', 'Apples', 700, 250, 10, 'Layla Haddad', '2026-10-17', 'A small push before the weekend', 'approved', {requested: 15, decidedBy: 'Sara Ali', decidedOn: '2026-10-17', listed: true, to: '2026-10-20', sinceSales: 0, belowCost: false, startUnits: 42, group: false}, [{on: '2026-10-17', by: 'Sara Ali', what: 'Approved at 10% (asked for 10%)'}, {on: '2026-10-17', by: 'Layla Haddad', what: 'Showed the offer in the marketplace'}, {on: '2026-10-17', by: 'Layla Haddad', what: 'Added the promo code CRISP20: group buying turned off'}]),
    offer('DSC-013', 'BAN-012', 'P-003', 'Bananas', 425, 110, 25, 'Layla Haddad', '2026-10-13', 'Ripe by the weekend', 'ended', {requested: 25, decidedBy: 'Sara Ali', decidedOn: '2026-10-13', listed: false, to: '', sinceSales: 0, belowCost: false, startUnits: 40, endedBy: 'Layla Haddad', endedOn: '2026-10-14', left: 30, counted: 29, diff: -1, endNote: 'One bunch went soft on the shelf'}, [{on: '2026-10-13', by: 'Sara Ali', what: 'Approved at 25%'}, {on: '2026-10-14', by: 'Layla Haddad', what: 'Ended. 30 in the system, 29 counted'}]),
    offer('DSC-012', 'BRD-014', 'P-004', 'White bread', 350, 250, 70, 'Omar Khaled', '2026-10-14', 'Expires in three days, bakery order was too big', 'ended', {requested: 70, decidedBy: 'Sara Ali', decidedOn: '2026-10-14', listed: false, to: '', sinceSales: 0, belowCost: true, startUnits: 8, endedBy: 'Omar Khaled', endedOn: '2026-10-17', left: 8, counted: 8, diff: 0, endNote: ''}, [{on: '2026-10-14', by: 'Sara Ali', what: 'Approved at 70%, accepting the loss'}, {on: '2026-10-17', by: 'Omar Khaled', what: 'Ended. 8 in the system, 8 counted'}]),
    // one paused (its batch is on hold), one selling well (half of it is waiting to be collected) and one that sold out
    offer('DSC-010', 'CHE-035', 'P-007', 'Cheddar cheese', 1800, 250, 20, 'Omar Khaled', '2026-10-15', 'A second lot that should move first', 'approved', {requested: 20, decidedBy: 'Sara Ali', decidedOn: '2026-10-15', listed: true, to: '', sinceSales: 0, belowCost: false, startUnits: 4, group: false}, [{on: '2026-10-15', by: 'Sara Ali', what: 'Approved at 20%'}]),
    offer('DSC-009', 'PAS-020', 'P-009', 'Pasta', 850, 460, 20, 'Sara Ali', '2026-10-16', 'The last packs of an older lot', 'approved', {requested: 20, decidedBy: 'Layla Haddad', decidedOn: '2026-10-16', listed: true, to: '', sinceSales: 0, belowCost: false, startUnits: 2, group: false}, [{on: '2026-10-16', by: 'Layla Haddad', what: 'Approved at 20%'}]),
    offer('DSC-008', 'BAN-007', 'P-003', 'Bananas', 425, 110, 20, 'Layla Haddad', '2026-10-15', 'One last bunch, ripe', 'approved', {requested: 20, decidedBy: 'Sara Ali', decidedOn: '2026-10-15', listed: false, to: '', sinceSales: 0, belowCost: false, startUnits: 1, group: false}, [{on: '2026-10-15', by: 'Sara Ali', what: 'Approved at 20%'}]),
    offer('DSC-011', 'CHO-018', 'P-010', 'Chocolate', 900, 520, 10, 'Layla Haddad', '2026-10-17', 'Overstocked after the last delivery', 'approved', {requested: 10, decidedBy: 'Sara Ali', decidedOn: '2026-10-17', listed: false, to: '', sinceSales: 0, belowCost: false, startUnits: 75, where: 'both', till: true, group: false}, [{on: '2026-10-17', by: 'Sara Ali', what: 'Approved at 10%'}]),
  ],
});
let cache = null;
// Kept per place (place.js).
const store = placeStore(KEY, {store: 'offers', make: seed});
const {read} = store;
export function loadOffers() { if (!cache) cache = read() || store.seed(); return cache; }
export const peekOffers = () => cache || read();
export function saveOffers(o = cache) { cache = o; store.write(o); return o; }
export function resetOffers() { cache = store.seed(); saveOffers(cache); return cache; }

export const RATE_RE = /^\d{1,3}(\.\d{1,2})?$/;
export const validRate = v => RATE_RE.test(String(v)) && Number(v) > 0 && Number(v) <= 100;
export const priceAt = (original, rate) => Math.round(original * (1 - Number(rate) / 100));
export const costOf = batch => Math.round(parseFloat(batch.cost || '0') * 100);
export const money = c => 'SAR ' + (c / 100).toFixed(2);
const log = (o, by, what) => { o.history = [...(o.history || []), {on: TODAY_ISO, by: by.name, what}]; };
export const offerOf = (O, id) => O.offers.find(o => o.id === id) || null;
export const openOfferOf = (O, code) => O.offers.find(o => o.batch === code && OPEN.includes(o.status)) || null;
// A batch can be kept in more than one place, one stock line each. An offer is about the whole batch, so its lines are read as one: onHand is every
// unit, held is every unit that cannot be sold now (so available() is what can be sold), and the date, cost and location come from the first line
// that can be sold from. places names where the units are.
export function batchOf(demo, code) {
  const lines = demo ? demo.stock.filter(b => b.code === code) : [];
  if (lines.length < 2) return lines[0] || null;
  const open = lines.filter(sellableBatch), kept = lines.filter(b => b.onHand > 0), first = open[0] || kept[0] || lines[0];
  const onHand = lines.reduce((n, b) => n + b.onHand, 0);
  return {...first, onHand, held: onHand - open.reduce((n, b) => n + available(b), 0), places: placesOf(kept.length ? kept : [first])};
}
const placesOf = lines => (lines.length > 1 ? lines.map(b => `${b.location} ${b.onHand}`).join(', ') : lines[0].location);
// Can this batch be sold today: shelf stock whose date has not passed. A batch with no expiry date can be sold too (owner, 26 Nov 2026).
export const sellableBatch = b => !!b && b.location !== 'Receiving bay' && (!b.iso || b.iso >= TODAY_ISO) && available(b) > 0 && b.status !== 'Expired';
// Why a batch cannot have a new offer now, in a few words, or '' when it can. exceptId: an offer being changed does not count against itself.
export function whyNoOffer(O, demo, code, exceptId = '') {
  const open = openOfferOf(O, code);
  if (open && open.id !== exceptId) return `${open.id} already covers it`;
  const lines = demo.stock.filter(b => b.code === code && b.onHand > 0);
  if (!lines.length) return 'no units left';
  if (lines.every(b => b.location === 'Receiving bay')) return 'still in the receiving bay';
  const b = batchOf(demo, code);
  if (b.iso && b.iso < TODAY_ISO) return 'expired';
  return sellableBatch(b) ? '' : 'no free units, they are on hold';
}
export const daysLeftOf = b => { const e = expiryInfo(b.iso, b.category); return e.daysLeft; };

// An offer is live while it is approved, its batch can still be sold and its end date (if any) has not passed.
export const isLive = (o, demo) => o.status === 'approved' && sellableBatch(batchOf(demo, o.batch)) && (!o.to || o.to >= TODAY_ISO);
export function activeRates(demo = peekDemo(), O = peekOffers()) {
  const out = {};
  if (O) for (const o of O.offers) if (isLive(o, demo) && o.till !== false) out[o.batch] = Number(o.rate);
  return out;
}
// Why an approved offer is over for good, or '' while it can still sell, now or later. Every location of the batch counts. Units on hold or waiting
// in the receiving bay come back, so they end nothing.
export function endedForGood(o, demo) {
  if (!demo || o.status !== 'approved') return '';
  if (o.to && o.to < TODAY_ISO) return `The ${o.product} offer reached its end date`;
  const left = demo.stock.filter(b => b.code === o.batch && b.onHand > 0);
  if (!left.length) return `The ${o.product} batch has no units left`;
  return left.every(b => b.iso && b.iso < TODAY_ISO) ? `The ${o.product} batch expired` : '';
}
// What the offer is called now: approved offers whose batch sold out, expired or passed the end date are over.
// An approved offer that is not live is over when it can never sell again, and paused when its units can still come back.
export function stateOf(o, demo) {
  if (o.status !== 'approved' || isLive(o, demo)) return o.status;
  return !demo || endedForGood(o, demo) ? 'over' : 'paused';
}
// What keeps the units of a paused offer from selling now.
export function pausedWhy(o, demo) {
  const count = {expired: 0, bay: 0, held: 0};
  for (const b of demo.stock.filter(x => x.code === o.batch && x.onHand > 0)) {
    const k = b.iso && b.iso < TODAY_ISO ? 'expired' : b.location === 'Receiving bay' ? 'bay' : 'held';
    count[k] += b.onHand;
  }
  const say = {held: 'on hold', bay: 'in the receiving bay', expired: 'past their date'};
  const parts = ['held', 'bay', 'expired'].filter(k => count[k]).map(k => `${count[k]} ${count[k] === 1 ? 'unit is' : 'units are'} ${say[k]}`);
  return parts.length ? `${parts.join(', ').replace(/, ([^,]+)$/, ' and $1')}.` : '';
}

// ---- who may do what (Team roles) ----
export const runsMarket = (T, by) => permOf(T, by.name, 'market.manage') === 'allowed';
export const mayRequest = (T, by) => runsMarket(T, by);
// Approving a request is the second person's part: a role that may give discounts, the store manager or the owner.
export const mayDecide = (T, by) => permOf(T, by.name, 'sales.discount') === 'allowed';

// ---- the request ----
export function requestProblems(O, demo, {batch, rate, reason}, by, original, excludeId = '') {
  const e = {};
  const b = batchOf(demo, batch);
  if (!b) { e.batch = 'Choose a batch.'; return e; }
  if (!sellableBatch(b)) e.batch = 'This batch cannot be sold: it is expired, is in the receiving bay or has no free units.';
  const open = openOfferOf(O, batch);
  if (open && open.id !== excludeId) e.batch = `${open.id} already covers this batch.`;
  if (!validRate(rate)) e.rate = 'Enter a percentage above 0 and up to 100, with at most two decimals.';
  else if (belowCost(priceAt(original, rate), costOf(b)) && String(reason || '').trim().length < 5) e.reason = `This price is below the cost of ${money(costOf(b))}. Say why.`;
  if (reason && String(reason).length > 300) e.reason = 'Keep the reason under 300 characters.';
  return e;
}
// where and extra come from the Make an offer form (components/offer-extras.js checks them).
export function createRequest(O, demo, {batch, rate, reason, where, extra}, by, original) {
  const e = requestProblems(O, demo, {batch, rate, reason}, by, original);
  if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const b = batchOf(demo, batch);
  O.seq.offer += 1;
  const o = {id: 'DSC-' + String(O.seq.offer).padStart(3, '0'), batch, productCode: b.productCode, product: b.product, rate: Number(rate), reason: String(reason || '').trim(), by: by.name, on: TODAY_ISO, status: 'pending', original, cost: costOf(b), history: [], ...(where ? {where, extra: extra || null} : {})};
  log(o, by, `Asked for ${o.rate}% off`);
  O.offers.unshift(o);
  saveOffers(O);
  return {offer: o};
}
// The requester changes a returned request and sends it again.
export function resubmit(O, demo, o, {rate, reason, where, extra}, by) {
  if (o.status !== 'returned') return {error: 'Only a returned request can be sent again.'};
  if (o.by !== by.name) return {error: 'Only the person who asked can change it.'};
  const e = requestProblems(O, demo, {batch: o.batch, rate, reason}, by, o.original, o.id);
  if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  Object.assign(o, {rate: Number(rate), reason: String(reason || '').trim(), status: 'pending', note: '', ...(where ? {where, extra: extra || null} : {})});
  log(o, by, `Sent again at ${o.rate}%`);
  saveOffers(O);
  return {offer: o};
}
export function withdraw(O, o, by) {
  if (!['pending', 'returned'].includes(o.status) || o.by !== by.name) return {error: 'Only the person who asked can withdraw a request that has not been decided.'};
  O.offers = O.offers.filter(x => x.id !== o.id);
  saveOffers(O);
  return {ok: true};
}

// ---- the decision ----
export function decideProblems(O, demo, o, {rate, ack, to}, by, T = loadTeam()) {
  const e = {};
  if (o.status !== 'pending') { e.general = 'This request has already been decided.'; return e; }
  if (!mayDecide(T, by)) e.general = 'Your role cannot decide discounts. The owner or a store manager does.';
  else if (o.by === by.name) e.general = 'You asked for this discount, so another person must decide it.';
  const b = batchOf(demo, o.batch);
  if (!sellableBatch(b)) e.general = 'The batch can no longer be sold, so the discount makes no sense. Reject the request.';
  if (!validRate(rate)) e.rate = 'Enter a percentage above 0 and up to 100, with at most two decimals.';
  else if (b && belowCost(priceAt(o.original, rate), costOf(b)) && !ack) e.ack = `The price is below the cost of ${money(costOf(b))}. Tick that you accept selling at a loss.`;
  if (to && (!isIso(to) || to < TODAY_ISO)) e.to = 'Enter an end date that is today or later.';
  return e;
}
export function approve(O, demo, o, {rate, ack, listed, to, where, extra}, by, salesNow = 0) {
  const e = decideProblems(O, demo, o, {rate, ack, to}, by);
  if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const b = batchOf(demo, o.batch);
  const changed = Number(rate) !== Number(o.rate);
  Object.assign(o, {requested: o.rate, rate: Number(rate), status: 'approved', decidedBy: by.name, decidedOn: TODAY_ISO, listed: !!listed, to: to || '', sinceSales: salesNow, belowCost: belowCost(priceAt(o.original, rate), costOf(b)), startUnits: available(b)});
  // With "where" (the Make an offer form): it decides the till and the marketplace, and the offer carries at most one extra. Group buying is on only for a group price.
  if (where) {
    const asked = o.extra;
    Object.assign(o, {where, listed: where !== 'till', till: where !== 'market', extra: extra || null, group: !!extra && extra.type === 'group'});
    if (asked && !extra) log(o, by, 'Removed the extra before approving');
  }
  log(o, by, changed ? `Approved at ${o.rate}% (asked for ${o.requested}%)` : `Approved at ${o.rate}%`);
  saveOffers(O);
  return {offer: o};
}
export function reasonProblem(text, what) { return String(text || '').trim().length < 5 ? `Say why you ${what} (at least 5 characters).` : ''; }
export function reject(O, o, reason, by, T = loadTeam()) {
  if (o.status !== 'pending') return {error: 'This request has already been decided.'};
  if (!mayDecide(T, by)) return {error: 'Your role cannot decide discounts.'};
  if (o.by === by.name) return {error: 'You asked for this discount, so another person must decide it.'};
  const p = reasonProblem(reason, 'reject it'); if (p) return {error: p};
  Object.assign(o, {status: 'rejected', decidedBy: by.name, decidedOn: TODAY_ISO, note: String(reason).trim()});
  log(o, by, 'Rejected: ' + o.note);
  saveOffers(O);
  return {offer: o};
}
export function returnForChanges(O, o, reason, by, T = loadTeam()) {
  if (o.status !== 'pending') return {error: 'This request has already been decided.'};
  if (!mayDecide(T, by)) return {error: 'Your role cannot decide discounts.'};
  if (o.by === by.name) return {error: 'You asked for this discount, so another person must decide it.'};
  const p = reasonProblem(reason, 'return it'); if (p) return {error: p};
  Object.assign(o, {status: 'returned', decidedBy: by.name, decidedOn: TODAY_ISO, note: String(reason).trim()});
  log(o, by, 'Returned for changes: ' + o.note);
  saveOffers(O);
  return {offer: o};
}

// Who may change a live offer: a person who decides discounts, or the person who asked. Once the offer carries an extra (a group price or a promo
// code), only a person who decides discounts can change anything that affects it (owner, 26 Nov 2026, plan D5). The marketplace store knows the
// extras; it registers the check here (offers-data cannot import it).
let extraCheck = () => false;
export const useExtraCheck = fn => { extraCheck = fn; };
export const hasExtra = o => !!o && o.status === 'approved' && !!extraCheck(o);
export const changeProblem = (T, by, o) => (mayDecide(T, by) || runsMarket(T, by) ? '' : o.by !== by.name ? 'Only the person who asked, or a person who runs the marketplace, can change this.'
  : hasExtra(o) ? 'This offer has a group price or a promo code, so only a person who runs the marketplace can change it.' : '');
export const mayChangeOffer = (T, by, o) => !changeProblem(T, by, o);
// Ending or hiding also withdraws any basket that holds the product, and only a person who runs the marketplace runs baskets (plan D6).
let basketCheck = () => false;
export const useBasketCheck = fn => { basketCheck = fn; };
export const stopProblem = (T, by, o) => changeProblem(T, by, o)
  || (!runsMarket(T, by) && o.status === 'approved' && basketCheck(o) ? 'This offer is in a basket, so only a person who runs the marketplace can end or hide it.' : '');

export function setListed(O, o, listed, by, T = loadTeam()) {
  if (o.status !== 'approved') return {error: 'Only an active offer can be shown to customers.'};
  const no = listed ? changeProblem(T, by, o) : stopProblem(T, by, o);
  if (no) return {error: no};
  if (!!o.listed === !!listed) return {ok: true};
  o.listed = !!listed;
  log(o, by, listed ? 'Showed the offer in the marketplace' : 'Hid the offer from the marketplace');
  saveOffers(O);
  return {offer: o};
}

// ---- ending an offer: count what is left ----
export function endProblems(O, demo, o, {counted, reason}, by, T = loadTeam()) {
  const e = {};
  if (o.status !== 'approved') { e.general = 'Only an active offer can be ended.'; return e; }
  if (stopProblem(T, by, o)) e.general = stopProblem(T, by, o);
  const b = batchOf(demo, o.batch), sys = b ? b.onHand : 0;
  if (!/^\d{1,5}$/.test(String(counted))) e.counted = 'Enter the units left, a whole number (zero or more).';
  else if (Number(counted) !== sys && String(reason || '').trim().length < 5) e.reason = `The system shows ${sys}. Say why the count is different.`;
  return e;
}
export function endOffer(O, demo, o, {counted, reason}, by, salesNow = null) {
  const e = endProblems(O, demo, o, {counted, reason}, by);
  if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const b = batchOf(demo, o.batch), sys = b ? b.onHand : 0;
  Object.assign(o, {status: 'ended', endedBy: by.name, endedOn: TODAY_ISO, left: sys, counted: Number(counted), diff: Number(counted) - sys, endNote: String(reason || '').trim(), untilSales: salesNow});
  log(o, by, `Ended. ${sys} in the system, ${counted} counted`);
  saveOffers(O);
  return {offer: o};
}

// What the offer asks of the page: the price now, per unit, and the margin against cost.
export const figures = (o, rate = o.rate) => { const price = priceAt(o.original, rate); return {price, cost: o.cost, margin: Math.round(marginOf(price, o.cost)), below: belowCost(price, o.cost)}; };

// The batches the Expiry page lists, from Inventory: every batch with units outside the receiving bay, grouped by how long is left. A batch kept in
// two places with the same date is one row.
export function expiryRows(demo, O = loadOffers()) {
  const same = new Map();
  for (const b of (demo ? demo.stock : []).filter(x => (x.onHand || 0) > 0 && x.location !== 'Receiving bay')) same.set(`${b.code}|${b.iso}`, [...(same.get(`${b.code}|${b.iso}`) || []), b]);
  return [...same.values()].map(lines => (lines.length > 1 ? {...lines[0], onHand: lines.reduce((n, b) => n + b.onHand, 0), places: placesOf(lines)} : lines[0])).map(b => {
    const info = expiryInfo(b.iso, b.category), open = openOfferOf(O, b.code);
    return {batch: b, info, offer: open, group: info.status === 'Expired' ? 'expired' : info.status === 'Missing expiry date' ? 'missing' : info.status === 'Expiring soon' ? 'soon' : 'later'};
  }).sort((a, c) => (a.info.daysLeft === null) - (c.info.daysLeft === null) || (a.info.daysLeft - c.info.daysLeft));
}
export { memberByName, can, showDate, TODAY_ISO };

// ---- the marketplace, as the retailer runs it (owner, 25 Nov 2026) ----
// Two things are decided here, not in the customer app: whether the marketplace is open at all (pause it when the shop cannot serve orders),
// and for each listed offer how many units customers may buy and whether they can buy together for a better price. Orders, ratings and reports
// come back from the shop (market-data.js, market-feedback.js); nothing about them is copied here.
export const marketOf = O => (O.market = O.market || {paused: false, note: '', log: []});
export const mayRunMarket = (T, by) => runsMarket(T, by);
export function setMarketPaused(O, paused, note, by, T = loadTeam()) {
  if (!mayRunMarket(T, by)) return {error: 'Only a person who runs the marketplace can open or pause it.'};
  const m = marketOf(O);
  if (!!m.paused === !!paused) return {ok: true};
  if (paused && String(note || '').trim().length < 3) return {error: 'Say why the marketplace is paused: customers see the reason.'};
  Object.assign(m, {paused: !!paused, note: paused ? String(note).trim() : '', by: by.name, on: TODAY_ISO});
  m.log = [...(m.log || []), {on: TODAY_ISO, by: by.name, what: paused ? `Paused the marketplace: ${m.note}` : 'Opened the marketplace again'}];
  saveOffers(O);
  return {ok: true};
}
// How many units of a listed offer's batch customers can buy: what Inventory can sell, or less when the retailer keeps some back for the shelf.
export const shopUnitsOf = (o, demo) => { const b = batchOf(demo, o.batch), cap = b ? Math.max(0, available(b)) : 0; return o.shopUnits ? Math.min(Number(o.shopUnits), cap) : cap; };
export function listingProblems(demo, o, {units}) {
  const e = {}, b = batchOf(demo, o.batch), cap = b ? Math.max(0, available(b)) : 0, t = String(units ?? '').trim();
  if (t !== '' && (!/^\d+$/.test(t) || Number(t) < 1)) e.units = 'Enter a whole number of units, or leave it empty to offer all of them.';
  else if (t !== '' && Number(t) > cap) e.units = `Only ${cap} ${cap === 1 ? 'unit' : 'units'} can be sold from this batch.`;
  return e;
}
export function setListing(O, demo, o, {units, group}, by, T = loadTeam()) {
  if (o.status !== 'approved') return {error: 'Only an active offer can be changed here.'};
  if (changeProblem(T, by, o)) return {error: changeProblem(T, by, o)};
  const e = listingProblems(demo, o, {units});
  if (Object.keys(e).length) return {error: Object.values(e)[0], e};
  const next = {shopUnits: String(units ?? '').trim() === '' ? null : Number(units), group: !!group};
  if ((o.shopUnits || null) === next.shopUnits && (o.group !== false) === next.group) return {ok: true, offer: o};
  Object.assign(o, next);
  log(o, by, `Changed the marketplace listing: ${next.shopUnits ? next.shopUnits + ' units for customers' : 'all available units'}, group buying ${next.group ? 'on' : 'off'}`);
  saveOffers(O);
  return {offer: o};
}
