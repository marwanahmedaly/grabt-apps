// Demo data store: the one place the Inventory prototype keeps what the user does (stock lines, putaway tasks, holds).
// Seeded from fixtures/inventory.json, kept in this browser tab (sessionStorage) so a record saved on one screen shows on the next.
// A fresh tab, or "Reset demo data", starts again from the seed. Example data only; the clock is fixed at 18 Oct 2026.
// The data is that of the place chosen in the branch menu (place.js): the pages see one place's stock, with the list the central warehouse holds
// and the transfers that concern that place.
import {alertDaysOf} from './alert-days.js';
import {loadJson} from './data.js';
import {skin, inPharmacy} from './workspace.js';
import {loadOrg, storageIn, placeName} from './org-data.js';
import {MAIN, SOURCE, HERE, isWarehouse, placeKey} from './place.js';
import {localData, PROFILES} from './place-seed.js';

const KEY = 'grabt.demo.inventory.v11';
export const TODAY = {day: 18, month: 'Oct', year: 2026, label: '18 Oct 2026'};
// The person using the prototype. By default the store manager; the shell's "Switch person" keeps another member in the tab (sessionStorage) so every
// module records and checks that person. Choosing the default person clears it.
export const DEFAULT_USER = {name: 'Layla Haddad', role: 'Store manager'};
const ACTOR_KEY = 'grabt.demo.actor';
const readActor = () => { try { const v = JSON.parse(sessionStorage.getItem(ACTOR_KEY) || 'null'); return v && v.name && v.role ? {name: v.name, role: v.role} : null; } catch (e) { return null; } };
export const actorActive = () => !!readActor();
export function setActor(a) { try { if (a && a.name !== DEFAULT_USER.name) sessionStorage.setItem(ACTOR_KEY, JSON.stringify({name: a.name, role: a.role})); else sessionStorage.removeItem(ACTOR_KEY); } catch (e) { /* no storage */ } }
export const CURRENT_USER = readActor() || {...DEFAULT_USER};
export const LOW_STOCK = 10;
// The storage places of the chosen place come from the Branches store (components/org-data.js), so a place added there can hold stock here.
export const SHELF_CAPACITY = 60;
const places = () => storageIn(loadOrg(), HERE);
export const isShelf = loc => { const s = places().find(x => x.name === loc); return s ? s.kind === 'Shelf' : /shelf/i.test(loc); };
export const shelfCapacity = loc => { const s = places().find(x => x.name === loc); return s && s.kind === 'Shelf' && s.capacity ? s.capacity : SHELF_CAPACITY; };
export const LOCATIONS = places().map(s => s.name);

let cache = null;

function read(key = KEY) {
  try { return JSON.parse(sessionStorage.getItem(key) || 'null'); } catch (e) { return null; }
}
function write(state, key = KEY) {
  try { sessionStorage.setItem(key, JSON.stringify(state)); } catch (e) { /* storage blocked: the state lives for this page only */ }
}

// Days from today for a day and month such as "21 Oct".
const MONTHS = {Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11};
export function daysUntil(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(TODAY.year, MONTHS[TODAY.month], TODAY.day)) / 86400000);
}
export function isoOf(day, mon, year = TODAY.year) {
  return `${year}-${String(MONTHS[mon] + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}
export function showDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${Object.keys(MONTHS)[m - 1]} ${y}`;
}
// Status, tone and expiry text worked out from the date, so a saved batch reads like the seeded ones.
export function expiryInfo(iso, category = '') {
  if (!iso) return {expiry: 'Not recorded', daysLeft: null, status: 'Missing expiry date', tone: 'neutral'};
  const n = daysUntil(iso);
  const [, m, d] = iso.split('-').map(Number);
  const short = `${d} ${Object.keys(MONTHS)[m - 1]}`;
  if (n < 0) return {expiry: `${short} · past date`, daysLeft: n, status: 'Expired', tone: 'danger'};
  const text = `${short} · ${n} ${n === 1 ? 'day' : 'days'}`;
  if (n <= alertDaysOf(category)) return {expiry: text, daysLeft: n, status: 'Expiring soon', tone: 'warning'};
  return {expiry: text, daysLeft: n, status: 'Healthy', tone: 'success'};
}

import {applyInventorySeed} from './inventory-seed.js';
// What one unit costs where it is not the usual 2.50.
const COSTS = {'P-005': '2.20', 'P-008': '9.00', 'P-009': '4.60', 'P-010': '5.20'};
// When the stock already in the branch arrived, for the batches that no purchase order receipt names: [day of October, who, units].
const ARRIVED = {'YOG-018': [15, 'Omar Khaled', 40], 'YOG-024': [18, 'Omar Khaled', 24], 'MIL-021': [17, 'Omar Khaled', 60], 'BAN-012': [15, 'Omar Khaled', 36], 'BRD-014': [14, 'Layla Haddad', 20],
  'ORA-006': [12, 'Layla Haddad', 55], 'APP-025': [14, 'Layla Haddad', 48], 'CHE-031': [10, 'Omar Khaled', 20], 'PAS-014': [9, 'Layla Haddad', 60]};
function seed(inv) {
  const stock = inv.batches.map(b => {
    const day = String(b.expiry).split(' · ')[0];
    const m = /^(\d{1,2}) (\w{3})$/.exec(day);
    return {...b, iso: m ? isoOf(Number(m[1]), m[2]) : '', cost: COSTS[b.productCode] || '2.50', held: 0};
  });
  // One delivery is waiting in the receiving bay, with its putaway task.
  const waiting = {product: 'Fresh yogurt', productCode: 'P-001', category: 'Dairy', code: 'YOG-024', onHand: 24, held: 0, location: 'Receiving bay', iso: '2026-10-22', cost: '1.80', ...expiryInfo('2026-10-22', 'Dairy'), action: 'Review batch'};
  stock.splice(1, 0, waiting);
  // Bananas on the shelf are nearly out, and more are in the backroom: a refill is due.
  const shelfBananas = stock.find(b => b.code === 'BAN-009');
  shelfBananas.onHand = 6;
  const backBananas = {product: 'Bananas', productCode: 'P-003', category: 'Produce', code: 'BAN-012', onHand: 36, held: 0, location: 'Backroom', iso: '2026-10-21', cost: '1.10', ...expiryInfo('2026-10-21', 'Produce'), action: 'Review batch'};
  stock.splice(stock.indexOf(shelfBananas) + 1, 0, backBananas);
  for (const b of stock) { const a = ARRIVED[b.code]; if (a) b.added = {on: `${a[0]} Oct 2026`, by: a[1], qty: a[2]}; }
  const out = {stock, tasks: [{id: 'PUT-024', product: waiting.product, batch: waiting.code, qty: waiting.onHand, from: 'Receiving bay', status: 'open'},
    {id: 'PUT-023', product: 'Fresh milk', batch: 'MIL-021', qty: 30, from: 'Receiving bay', to: 'Cold room', when: '17 Oct 2026', by: 'Layla Haddad', status: 'done'}], holds: [], moves: [], warehouse: [
    {product: 'Fresh yogurt', productCode: 'P-001', category: 'Dairy', code: 'YOG-1023', onHand: 108, reserved: 0, iso: '2026-10-23', cost: '1.80'},
    {product: 'Fresh milk', productCode: 'P-002', category: 'Dairy', code: 'MIL-1030', onHand: 80, reserved: 0, iso: '2026-10-25', cost: '1.70'},
    {product: 'Bananas', productCode: 'P-003', category: 'Produce', code: 'BAN-1031', onHand: 90, reserved: 0, iso: '2026-10-22', cost: '1.10'},
    {product: 'Chocolate', productCode: 'P-010', category: 'Sweets', code: 'CHO-1010', onHand: 200, reserved: 0, iso: '2026-11-18', cost: '5.20'}],
  transfers: [
    {id: 'TR-011', product: 'Fresh milk', productCode: 'P-002', batch: 'MIL-1019', qty: 36, received: 36, reason: 'Shelf replenishment', neededBy: '2026-10-12', requestedBy: 'Layla Haddad', requestedOn: '10 Oct 2026', approvedBy: 'Rana Adel', approvedOn: '10 Oct 2026', dispatchedBy: 'Youssef Samir', dispatchedOn: '11 Oct 2026', receipts: [{no: 1, qty: 36, by: 'Layla Haddad', on: '12 Oct 2026'}], status: 'received', closedOn: '12 Oct 2026'},
    {id: 'TR-010', product: 'Bananas', productCode: 'P-003', batch: 'BAN-1001', qty: 24, received: 24, reason: 'Low stock', neededBy: '2026-10-09', requestedBy: 'Layla Haddad', requestedOn: '7 Oct 2026', approvedBy: 'Rana Adel', approvedOn: '7 Oct 2026', dispatchedBy: 'Youssef Samir', dispatchedOn: '8 Oct 2026', receipts: [{no: 1, qty: 24, by: 'Layla Haddad', on: '9 Oct 2026'}], status: 'received', closedOn: '9 Oct 2026'}],
  recalls: [],
  counts: [{id: 'CNT-023', type: 'Cycle count', where: 'Cold room', status: 'posted', createdBy: 'Layla Haddad', createdOn: '15 Oct 2026', postedBy: 'Layla Haddad', postedOn: '16 Oct 2026',
    lines: [{key: 'MIL-021@Cold room', product: 'Fresh milk', code: 'MIL-021', location: 'Cold room', expected: 60, counted: 60, cases: 5, loose: 0, cost: '1.70'}]}],
  writeoffs: [
    {id: 'WO-D023', product: 'Fresh milk', batch: 'MIL-1019', location: 'Backroom', qty: 2, unitCost: 2.5, value: 5, condition: 'Damaged', reason: 'Damaged return', evidence: 'Packaging split', requestedBy: 'Layla Haddad', requestedOn: '14 Oct 2026', approvedBy: 'Rana Adel', postedBy: 'Layla Haddad', postedOn: '15 Oct 2026', status: 'posted'},
    {id: 'WO-D022', product: 'Fresh yogurt', batch: 'YOG-1001', location: 'Cold room', qty: 12, unitCost: 2.5, value: 30, condition: 'Expired', reason: 'Expired stock', evidence: 'Past the printed date', requestedBy: 'Layla Haddad', requestedOn: '11 Oct 2026', approvedBy: 'Rana Adel', postedBy: 'Layla Haddad', postedOn: '12 Oct 2026', status: 'posted'}], refills: [{id: 'REF-022', product: 'White bread', productCode: 'P-004', shelf: 'Bakery shelf', status: 'skipped', qty: 0, lowUnits: 6, sreason: 'The bread delivery was due within the hour', when: '16 Oct 2026', by: 'Layla Haddad'}, {id: 'REF-023', product: 'Fresh milk', productCode: 'P-002', shelf: 'Shelf B-01', status: 'done', qty: 24, batch: 'MIL-021', from: 'Backroom', when: '17 Oct 2026', by: 'Layla Haddad'}], seq: {hold: 23, task: 24, move: 23, refill: 23, writeoff: 23, transfer: 11, count: 23, recall: 23}};
  applyInventorySeed(out);
  syncRefills(out);
  return out;
}
// The pharmacy workspace renames a finished seed, once. Expiry is worked out again from the pharmacy's own warning days.
function finish(s) {
  if (!inPharmacy()) return s;
  const made = skin(s);
  if (made.stock) made.stock = made.stock.map(b => (b.iso ? {...b, ...expiryInfo(b.iso, b.category)} : b));
  return made;
}

// ---- one place at a time ----
// What the branches ask the central warehouse for is one list, kept with the main branch's data; t.to is the branch that asked (the main branch when
// it is not written). A branch sees its own requests, the central warehouse sees them all.
export const destOf = t => t.to || MAIN;
const concerns = (t, id) => id === SOURCE || destOf(t) === id;
const shelved = (stock, code) => stock.filter(b => b.code === code && b.location !== 'Receiving bay');
const lineOf = (b, location, onHand) => ({product: b.product, productCode: b.productCode, category: b.category || '', code: b.code, onHand, held: 0, location, iso: b.iso || '', cost: b.cost || '', ...expiryInfo(b.iso, b.category), action: 'Review batch'});
// The central warehouse's own stock and the list branches ask from are the same units: when read, the list gives the quantity; when saved, the stock does.
function fromList(own, list) {
  for (const w of list) {
    const lines = shelved(own.stock, w.code);
    if (!lines.length) { if (w.onHand > 0) own.stock.push(lineOf(w, w.category === 'Dairy' ? 'Cold store' : 'Aisle A', w.onHand)); continue; }
    let more = w.onHand - lines.reduce((n, b) => n + b.onHand, 0);
    for (const b of lines) { const step = Math.max(more, -b.onHand); b.onHand += step; more -= step; }
    own.stock = own.stock.filter(b => b.code !== w.code || b.onHand > 0 || b.held > 0);
  }
}
function toList(own, list) {
  for (const code of new Set([...list.map(w => w.code), ...own.stock.map(b => b.code)])) {
    const lines = shelved(own.stock, code), units = lines.reduce((n, b) => n + b.onHand, 0), w = list.find(x => x.code === code);
    if (w) { w.onHand = units; w.reserved = Math.min(w.reserved || 0, units); }
    else if (units) { const b = lines[0]; list.push({product: b.product, productCode: b.productCode, category: b.category || '', code, onHand: units, reserved: 0, iso: b.iso, cost: b.cost}); }
  }
}
function viewOf(id, base, own) {
  const transfers = base.transfers.filter(t => concerns(t, id));
  if (id === MAIN) return {...base, transfers};
  const v = {...own, warehouse: base.warehouse, transfers};
  if (id === SOURCE) fromList(v, base.warehouse);
  return v;
}
// The saved data of a place as it stands, without waiting for the seed. Null until a page has loaded the store, and for a place with nothing saved.
export function peekDemoAt(id) {
  const base = read(), own = id === MAIN ? base : read(placeKey(KEY, id));
  return base && own ? viewOf(id, base, own) : null;
}

// ---- what a place other than the main branch opens with ----
const noRecords = seq => ({stock: [], tasks: [], holds: [], moves: [], warehouse: [], transfers: [], recalls: [], counts: [], writeoffs: [], refills: [], seq});
// Transfer numbers do not repeat between branches: each counts from its own hundred.
const firstNumber = id => (Number(id.slice(3)) - 1) * 100;
function branchSeed(inv, id) {
  const p = PROFILES[id], s = localData(seed(inv), 'inventory', id, placeName(id), false);
  s.warehouse = []; s.transfers = []; s.refills = s.refills.filter(t => t.status !== 'open');
  s.seq.transfer += firstNumber(id);
  if (p) {
    for (const b of s.stock) if (b.onHand > 0) b.onHand = Math.max(b.held || 0, 1, Math.round(b.onHand * p.stock));
    const at = (code, location) => s.stock.find(b => b.code === code && b.location === location);
    for (const t of s.tasks) { const line = t.status === 'open' && at(t.batch, t.from); if (line) t.qty = line.onHand; }
    for (const c of s.counts) for (const l of c.lines) {
      const line = (c.status === 'open' || c.status === 'approval') && at(l.code, l.location);
      const short = l.counted === null ? null : l.expected - l.counted;
      l.expected = line ? line.onHand : Math.round(l.expected * p.stock);
      if (short !== null) l.counted = Math.max(0, l.expected - short);
    }
  }
  syncRefills(s);
  return s;
}
// A warehouse keeps its bulk stock in the cold store and the aisles and fills two picking shelves from it; a delivery waits in the bay.
function warehouseSeed(id) {
  const s = noRecords({hold: 4, task: 5, move: 4, refill: 3, writeoff: 4, transfer: 0, count: 4, recall: 0});
  const p = PROFILES[id];
  if (!p) return s;
  const who = id === SOURCE ? 'Youssef Samir' : 'Sara Ali', D = d => `${d} Oct 2026`;
  const put = (productCode, product, category, code, qty, iso, location, cost, held = 0) => {
    const line = {...lineOf({product, productCode, category, code, iso, cost}, location, Math.max(1, Math.round(qty * p.stock))), held};
    s.stock.push(line);
    return line;
  };
  const bay = put('P-005', 'Oranges', 'Produce', 'ORA-1017', 120, '2026-10-27', 'Receiving bay', '2.20');
  const eggs = put('P-008', 'Eggs', 'Dairy', 'EGG-1020', 240, '2026-10-30', 'Cold store', '9.00', 6);
  const cheese = put('P-007', 'Cheddar cheese', 'Dairy', 'CHE-1005', 60, '2026-11-12', 'Cold store', '2.50');
  const pasta = put('P-009', 'Pasta', 'Pantry', 'PAS-1001', 400, '2027-04-01', 'Aisle B', '4.60');
  put('P-006', 'Apples', 'Produce', 'APP-1012', 150, '2026-11-02', 'Aisle A', '2.50');
  if (id !== SOURCE) {
    put('P-002', 'Fresh milk', 'Dairy', 'MIL-1030', 80, '2026-10-25', 'Cold store', '1.70');
    put('P-003', 'Bananas', 'Produce', 'BAN-1031', 60, '2026-10-22', 'Aisle A', '1.10');
    put('P-010', 'Chocolate', 'Sweets', 'CHO-1010', 200, '2026-11-18', 'Aisle A', '5.20');
    put('P-001', 'Fresh yogurt', 'Dairy', 'YOG-1021', 90, '2026-10-21', 'Cold store', '1.80');
  }
  // The picking shelves: apples and pasta are low, so a refill is waiting for each.
  const pickFace = (b, shelf, onHand) => s.stock.push({...b, location: shelf, onHand, held: 0});
  pickFace(s.stock.find(b => b.code === 'APP-1012'), 'Shelf A-01', 4);
  pickFace(pasta, 'Shelf B-01', 6);
  pickFace(cheese, 'Shelf B-01', 8);
  s.refills = [{id: 'REF-003', product: cheese.product, productCode: 'P-007', shelf: 'Shelf B-01', status: 'skipped', qty: 0, lowUnits: 8, sreason: 'A new pallet is due this afternoon', when: D(17), by: who},
    {id: 'REF-002', product: pasta.product, productCode: 'P-009', shelf: 'Shelf B-01', status: 'done', qty: 30, batch: pasta.code, from: 'Aisle B', when: D(16), by: who},
    {id: 'REF-001', product: 'Apples', productCode: 'P-006', shelf: 'Shelf A-01', status: 'done', qty: 20, batch: 'APP-1012', from: 'Aisle A', when: D(15), by: who}];
  // One batch past its date, one with no date written, and one held back whole for inspection.
  put('P-006', 'Apples', 'Produce', 'APP-0915', 25, '2026-10-15', 'Aisle A', '2.50');
  put('P-009', 'Pasta', 'Pantry', 'PAS-0930', 40, '', 'Aisle B', '4.60');
  const checked = put('P-007', 'Cheddar cheese', 'Dairy', 'CHE-0928', 10, '2026-11-05', id === SOURCE ? 'Inspection hold' : 'Cold store', '2.50');
  checked.held = checked.onHand;
  if (id !== SOURCE) s.seq.transfer = 315;
  s.tasks = [{id: 'PUT-005', product: bay.product, batch: bay.code, qty: bay.onHand, from: 'Receiving bay', status: 'open'},
    {id: 'PUT-004', product: pasta.product, batch: pasta.code, qty: pasta.onHand, from: 'Receiving bay', to: 'Aisle B', when: D(14), by: who, status: 'done'}];
  s.holds = [{id: 'HOL-003', product: checked.product, batch: checked.code, location: checked.location, qty: checked.held, reason: 'Waiting for a temperature check', evidence: 'The delivery temperature log', by: who, date: D(16), status: 'active'}, {id: 'HOL-004', product: eggs.product, batch: eggs.code, location: eggs.location, qty: 6, reason: 'Two cartons arrived crushed', evidence: 'Photo taken at the pallet', by: who, date: D(17), status: 'active'}];
  s.moves = [{id: 'MOV-004', product: pasta.product, batch: pasta.code, from: 'Receiving bay', to: 'Aisle B', qty: pasta.onHand, when: D(14), by: who, fromAfter: 0, toAfter: pasta.onHand}];
  const line = (b, counted) => ({key: `${b.code}@${b.location}`, product: b.product, code: b.code, location: b.location, expected: b.onHand, counted, cost: b.cost});
  s.counts = [{id: 'CNT-004', type: 'Cycle count', where: 'Cold store', status: 'open', createdBy: who, createdOn: D(18), lines: [line(eggs, null), line(cheese, null)]},
    {id: 'CNT-003', type: 'Cycle count', where: 'Aisle B', status: 'posted', createdBy: who, createdOn: D(12), postedBy: 'Sara Ali', postedOn: D(13), lines: [line(pasta, pasta.onHand)]}];
  s.writeoffs = [{id: 'WO-D004', product: 'Apples', batch: 'APP-1012', location: 'Aisle A', qty: 3, unitCost: 2.5, value: 7.5, condition: 'Damaged', reason: 'Crushed in the crate', evidence: 'Photo of the crate', requestedBy: who, requestedOn: D(11), approvedBy: 'Rana Adel', postedBy: who, postedOn: D(12), status: 'posted'}];
  syncRefills(s);
  return s;
}
const placeSeed = (inv, id) => finish(isWarehouse(id) ? warehouseSeed(id) : branchSeed(inv, id));
// The first time the app opens, every place gets its data, so the Branches pages can say what each one holds. The other branches have asked the
// central warehouse for stock too.
function firstData(inv) {
  const base = seed(inv);
  for (const id of ['BR-002', 'BR-003']) {
    const asked = base.transfers.filter(t => !t.to && ['received', 'cancelled', 'awaiting'].includes(t.status))
      .map(t => ({...t, id: 'TR-' + String(Number(t.id.slice(3)) + firstNumber(id)).padStart(3, '0'), to: id}));
    base.transfers.push(...localData({transfers: asked}, 'inventory', id, placeName(id), false).transfers);
  }
  for (const id of Object.keys(PROFILES)) write(placeSeed(inv, id), placeKey(KEY, id));
  // The second warehouse asks the central one for stock as a branch does; its requests show every stage a transfer can be in.
  const own = base.transfers.filter(t => !t.to).map(t => {
    const {variance, variances, ...rest} = t;
    return {...structuredClone(rest), id: 'TR-' + String(Number(t.id.slice(3)) + 300).padStart(3, '0'), to: 'WH-002'};
  });
  base.transfers.push(...localData({transfers: own}, 'inventory', 'WH-002', placeName('WH-002'), false).transfers);
  const made = finish(base);
  write(made);
  return made;
}
function open(inv) {
  const base = read() || firstData(inv);
  if (HERE === MAIN) return viewOf(MAIN, base, base);
  let own = read(placeKey(KEY));
  if (!own) { own = placeSeed(inv, HERE); write(own, placeKey(KEY)); }
  return viewOf(HERE, base, own);
}
function persist(state) {
  const base = read();
  const others = ((base && base.transfers) || []).filter(t => !concerns(t, HERE));
  if (HERE === MAIN) { write({...state, transfers: [...state.transfers, ...others]}); return; }
  // At the central warehouse a line changed on the list (units picked and sent) changes its own stock first.
  if (HERE === SOURCE) {
    const was = code => ((base && base.warehouse) || []).find(w => w.code === code);
    fromList(state, state.warehouse.filter(w => was(w.code) && was(w.code).onHand !== w.onHand));
    toList(state, state.warehouse);
  }
  const {warehouse, transfers, ...own} = state;
  write(own, placeKey(KEY));
  if (base) write({...base, warehouse, transfers: [...transfers, ...others]});
}

export function loadDemo() {
  if (cache) return Promise.resolve(cache);
  const saved = peekDemoAt(HERE);
  if (saved) { cache = saved; return Promise.resolve(cache); }
  return loadJson('inventory.json', {raw: true}).then(inv => { cache = open(inv); return cache; });
}
export function saveDemo(state = cache) { syncRefills(state); cache = state; persist(state); return state; }
export function resetDemo() {
  cache = null;
  try { for (const k of Object.keys(sessionStorage)) if (k === KEY || k.startsWith(KEY + '@')) sessionStorage.removeItem(k); } catch (e) { /* nothing to clear */ }
  return loadDemo();
}

// Units that can be sold or moved: on hand less what is held.
export const available = b => b.onHand - (b.held || 0);

// Adds a received batch and the putaway task that goes with it. Returns {batch, task}.
export function addBatch(state, {product, productCode, category, ref, qty, iso, location, cost, note = ''}) {
  const info = expiryInfo(iso, category);
  const batch = {product, productCode, category: category || '', code: ref, onHand: qty, iso: iso || '', cost: cost || '', held: 0, location,
    added: {on: TODAY.label, by: CURRENT_USER.name, qty}, ...info, action: info.status === 'Missing expiry date' ? 'Record expiry date' : (info.status === 'Healthy' ? 'View product' : 'Review batch'), ...(note ? {note} : {})};
  state.stock = [batch, ...state.stock.filter(b => b.code !== ref)];
  let task = null;
  if (location === 'Receiving bay') {
    state.seq.task += 1;
    task = {id: 'PUT-' + String(state.seq.task).padStart(3, '0'), product, batch: ref, qty, from: location, status: 'open'};
    state.tasks = [task, ...state.tasks];
  }
  saveDemo(state);
  return {batch, task};
}

// The stored state without waiting for the seed: for small counts (tab badges). Null until a page has loaded the store.
export function peekDemo() { return cache || peekDemoAt(HERE); }
// Putaway tasks still open.
export const openTasks = state => (state ? state.tasks.filter(t => t.status === 'open') : []);

// A stock line is one batch in one location. A batch split over two locations has two lines; the key tells them apart.
export const keyOf = (state, b) => (state.stock.filter(x => x.code === b.code).length > 1 ? `${b.code}@${b.location}` : b.code);
export const findLine = (state, key) => {
  const [code, loc] = String(key).split('@');
  return state.stock.find(b => keyOf(state, b) === key) || state.stock.find(b => b.code === code && (!loc || b.location === loc)) || null;
};
export const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
// The code on a storage location's label. The main branch's labels have carried WH-001 since before there was a choice of place.
const codePrefix = HERE === MAIN ? 'WH-001' : HERE;
export const locationCode = name => codePrefix + '/' + slug(name);
export const receivingCode = codePrefix + '/receiving';

// Moves units of a stock line to another location, keeping the batch (the same product, code, expiry and cost). The whole line moves
// its record; part of a line splits it. Returns the line that now holds the moved units.
export function moveUnits(state, line, to, qty) {
  const free = line.onHand - (line.held || 0);
  if (qty < 1 || qty > free) return null;
  let target = state.stock.find(b => b !== line && b.code === line.code && b.location === to);
  if (qty === line.onHand) {
    if (target) { target.onHand += qty; state.stock = state.stock.filter(b => b !== line); return target; }
    line.location = to;
    return line;
  }
  line.onHand -= qty;
  if (target) { target.onHand += qty; return target; }
  target = {...line, onHand: qty, held: 0, location: to};
  state.stock.splice(state.stock.indexOf(line) + 1, 0, target);
  return target;
}

// The stock that can refill a shelf for a product: backroom or cold room lines that are not held out, not expired, earliest expiry first.
export function refillSources(state, productCode) {
  return state.stock.filter(b => b.productCode === productCode && !isShelf(b.location) && b.location !== 'Receiving bay' && available(b) > 0 && (!b.iso || daysUntil(b.iso) >= 0))
    .sort((a, b) => (a.iso || '9999').localeCompare(b.iso || '9999'));
}
// Units of a product on a shelf, over all its lines.
export const shelfUnits = (state, shelf, productCode) => state.stock.filter(b => b.location === shelf && b.productCode === productCode).reduce((n, b) => n + b.onHand, 0);
// A refill task is open for each shelf and product that is low (at most LOW_STOCK units) while eligible stock waits elsewhere.
export function syncRefills(state) {
  const need = new Map();
  for (const b of state.stock) {
    if (!isShelf(b.location)) continue;
    const key = b.location + '|' + b.productCode;
    if (need.has(key)) continue;
    // A skipped task holds off a new one until the shelf quantity changes.
    if (state.refills.some(t => t.status === 'skipped' && t.shelf + '|' + t.productCode === key && t.lowUnits === shelfUnits(state, b.location, b.productCode))) continue;
    if (shelfUnits(state, b.location, b.productCode) <= LOW_STOCK && refillSources(state, b.productCode).length) need.set(key, {shelf: b.location, productCode: b.productCode, product: b.product});
  }
  state.refills = state.refills.filter(t => t.status !== 'open' || need.has(t.shelf + '|' + t.productCode));
  for (const [key, n] of need) {
    if (state.refills.some(t => t.status === 'open' && t.shelf + '|' + t.productCode === key)) continue;
    state.seq.refill += 1;
    state.refills.unshift({id: 'REF-' + String(state.seq.refill).padStart(3, '0'), ...n, status: 'open'});
  }
}
export const openRefills = state => (state ? state.refills.filter(t => t.status === 'open') : []);

export const APPROVER = {name: 'Rana Adel', role: 'Inventory approver'};
export const openWriteoffs = state => (state ? state.writeoffs.filter(w => w.status === 'pending' || w.status === 'approved') : []);

export const REASONS = ['Shelf replenishment', 'Low stock', 'New product', 'Event or promotion'];
export const whAvailable = b => b.onHand - (b.reserved || 0);
export const openTransfers = state => (state ? state.transfers.filter(t => !['received', 'cancelled', 'rejected'].includes(t.status)) : []);
// What waits for this person's decision: a transfer someone else asked for, or a shortfall someone else reported.
export const transfersToDecide = (state, me) => (state ? state.transfers.filter(t => (t.status === 'awaiting' && t.requestedBy !== me) || (t.variance?.status === 'pending' && t.variance.by !== me)) : []);

// Puts received units in the receiving bay and makes sure a putaway task waits for them. Returns the task.
export function receiveIntoBay(state, {product, productCode, category, code, qty, iso, cost}) {
  const info = expiryInfo(iso, category);
  let line = state.stock.find(b => b.code === code && b.location === 'Receiving bay');
  if (line) line.onHand += qty;
  else {
    line = {product, productCode, category: category || '', code, onHand: qty, iso: iso || '', cost: cost || '', held: 0, location: 'Receiving bay', ...info, action: 'Review batch'};
    state.stock = [line, ...state.stock];
  }
  let task = state.tasks.find(t => t.status === 'open' && t.batch === code && t.from === 'Receiving bay');
  if (task) task.qty += qty;
  else {
    state.seq.task += 1;
    task = {id: 'PUT-' + String(state.seq.task).padStart(3, '0'), product, batch: code, qty, from: 'Receiving bay', status: 'open'};
    state.tasks = [task, ...state.tasks];
  }
  return task;
}
export const UNITS_PER_CASE = 12;
export const openCounts = state => (state ? state.counts.filter(c => c.status === 'open') : []);
