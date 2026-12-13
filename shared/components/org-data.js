// Organisation store (owner, 25 Nov 2026): the one list of branches and warehouses, and the storage places inside each (rooms, shelves, bays, the
// hold area). Every other module reads its list of places from here. Kept in this browser tab (sessionStorage) so a branch added or changed on one
// screen is there on every other. This file imports no other module, so Team, Inventory, Sales and Purchasing can all read it.
import {skin} from './workspace.js';
const KEY = 'grabt.demo.org.v1';
export const TODAY_ISO = '2026-10-18';
export const KINDS = ['Branch', 'Warehouse'];
export const STORAGE_KINDS = ['Room', 'Shelf', 'Bay', 'Hold area'];
export const CITIES = ['Riyadh', 'Jeddah', 'Dammam', 'Khobar', 'Makkah', 'Madinah'];
export const RECEIVING = 'Receiving bay';
export const MANAGER_NOTE = 'The person who runs the place day to day.';
const PHONE = /^05\d{8}$/;
const HOURS = /^([01]\d|2[0-3]):[0-5]\d to ([01]\d|2[0-3]):[0-5]\d$/;
const CODE = /^[A-Z]{2,3}-\d{3}$/;

// The other branches are laid out like the main one: [code, kind, capacity] by name, numbered from first.
const LAYOUT = {'Receiving bay': ['RCV', 'Bay', 0], 'Cold room': ['COLD', 'Room', 0], Backroom: ['BACK', 'Room', 0], 'Bakery shelf': ['BAK', 'Shelf', 60], 'Shelf A-01': ['A-01', 'Shelf', 60], 'Shelf A-02': ['A-02', 'Shelf', 60], 'Shelf B-01': ['B-01', 'Shelf', 60]};
const sameAsMain = (branch, first, names) => names.map((name, i) => ({id: 'ST-' + String(first + i).padStart(3, '0'), branch, name, code: LAYOUT[name][0], kind: LAYOUT[name][1], parent: '', capacity: LAYOUT[name][2], status: 'active'}));
const seed = () => ({
  seq: {branch: 5, warehouse: 2, storage: 35},
  branches: [
    {id: 'BR-001', kind: 'Branch', code: 'BR-001', name: 'Al Olaya branch', logo: 'al-noor-logo.png', city: 'Riyadh', address: 'Olaya Street, Al Olaya district', phone: '0551230001', hours: '07:00 to 23:00', manager: 'Layla Haddad', status: 'active', openedOn: '2025-03-01', history: []},
    {id: 'BR-002', kind: 'Branch', code: 'BR-002', name: 'Al Malaz branch', city: 'Riyadh', address: 'Al Malaz, Salah Al Din Street', phone: '0551230002', hours: '08:00 to 22:00', manager: 'Omar Khaled', status: 'active', openedOn: '2025-09-15', history: []},
    {id: 'BR-003', kind: 'Branch', code: 'BR-003', name: 'Dammam branch', city: 'Dammam', address: 'King Saud Street, Dammam', phone: '0551230003', hours: '08:00 to 22:00', manager: '', status: 'active', openedOn: '2026-06-01', history: []},
    {id: 'WH-001', kind: 'Warehouse', code: 'WH-001', name: 'Central warehouse', city: 'Riyadh', address: 'Second Industrial City, Riyadh', phone: '0551230010', hours: '06:00 to 18:00', manager: 'Layla Haddad', status: 'active', openedOn: '2025-03-01', history: []},
    {id: 'BR-004', kind: 'Branch', code: 'BR-004', name: 'Khobar branch', city: 'Khobar', address: 'Prince Turki Street, Khobar', phone: '0551230004', hours: '08:00 to 22:00', manager: '', status: 'archived', openedOn: '2025-10-01', history: [{on: '2026-09-30', by: 'Sara Ali', what: 'Archived'}]},
    {id: 'WH-002', kind: 'Warehouse', code: 'WH-002', name: 'Dammam warehouse', city: 'Dammam', address: 'Dammam 2nd Industrial City', phone: '0551230011', hours: '06:00 to 18:00', manager: '', status: 'active', openedOn: '2026-07-01', history: []},
  ],
  storage: [
    {id: 'ST-001', branch: 'BR-001', name: 'Receiving bay', code: 'RCV', kind: 'Bay', parent: '', capacity: 0, status: 'active'},
    {id: 'ST-002', branch: 'BR-001', name: 'Cold room', code: 'COLD', kind: 'Room', parent: '', capacity: 0, status: 'active'},
    {id: 'ST-003', branch: 'BR-001', name: 'Backroom', code: 'BACK', kind: 'Room', parent: '', capacity: 0, status: 'active'},
    {id: 'ST-004', branch: 'BR-001', name: 'Bakery shelf', code: 'BAK', kind: 'Shelf', parent: '', capacity: 60, status: 'active'},
    {id: 'ST-005', branch: 'BR-001', name: 'Shelf A-01', code: 'A-01', kind: 'Shelf', parent: '', capacity: 60, status: 'active'},
    {id: 'ST-006', branch: 'BR-001', name: 'Shelf A-02', code: 'A-02', kind: 'Shelf', parent: '', capacity: 60, status: 'active'},
    {id: 'ST-007', branch: 'BR-001', name: 'Shelf B-01', code: 'B-01', kind: 'Shelf', parent: '', capacity: 60, status: 'active'},
    {id: 'ST-008', branch: 'WH-001', name: 'Receiving bay', code: 'RCV', kind: 'Bay', parent: '', capacity: 0, status: 'active'},
    {id: 'ST-009', branch: 'WH-001', name: 'Cold store', code: 'CS', kind: 'Room', parent: '', capacity: 0, status: 'active'},
    {id: 'ST-010', branch: 'WH-001', name: 'Inspection hold', code: 'HOLD', kind: 'Hold area', parent: '', capacity: 0, status: 'active'},
    {id: 'ST-012', branch: 'BR-001', name: 'Old display shelf', code: 'OLD', kind: 'Shelf', parent: '', capacity: 40, status: 'archived'},
    {id: 'ST-011', branch: 'BR-002', name: 'Backroom', code: 'BACK', kind: 'Room', parent: '', capacity: 0, status: 'active'},
    ...sameAsMain('BR-002', 13, ['Receiving bay', 'Cold room', 'Bakery shelf', 'Shelf A-01', 'Shelf A-02', 'Shelf B-01']),
    ...sameAsMain('BR-003', 19, ['Receiving bay', 'Cold room', 'Backroom', 'Bakery shelf', 'Shelf A-01', 'Shelf A-02', 'Shelf B-01']),
    // The picking shelves of the two warehouses, filled from their bulk stock.
    ...sameAsMain('WH-001', 32, ['Shelf A-01', 'Shelf B-01']),
    ...sameAsMain('WH-002', 34, ['Shelf A-01', 'Shelf B-01']),
    ...[['ST-026', 'WH-001', 'Aisle A', 'A', 'Room'], ['ST-027', 'WH-001', 'Aisle B', 'B', 'Room'], ['ST-028', 'WH-002', 'Receiving bay', 'RCV', 'Bay'], ['ST-029', 'WH-002', 'Cold store', 'CS', 'Room'],
      ['ST-030', 'WH-002', 'Aisle A', 'A', 'Room'], ['ST-031', 'WH-002', 'Aisle B', 'B', 'Room']].map(([id, branch, name, code, kind]) => ({id, branch, name, code, kind, parent: '', capacity: 0, status: 'active'})),
  ],
});

let cache = null;
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
export function loadOrg() { if (!cache) { cache = read() || skin(seed()); } return cache; }
export const peekOrg = () => cache || read();
export function saveOrg(o) { cache = o; try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* storage blocked */ } }
export function resetOrg() { cache = skin(seed()); saveOrg(cache); return cache; }

// ---- reading ----
export const branchOf = (o, id) => o.branches.find(b => b.id === id) || null;
export const branchByName = (o, name) => o.branches.find(b => b.name === name) || null;
export const activeBranches = o => o.branches.filter(b => b.status === 'active');
export const branchNames = (o = loadOrg()) => activeBranches(o).map(b => b.name);
export const storageOf = (o, id) => o.storage.find(s => s.id === id) || null;
export const storageIn = (o, branchId, {all = false} = {}) => o.storage.filter(s => s.branch === branchId && (all || s.status === 'active'));
// The places a branch's stock can sit: the names Inventory uses on a stock line.
export const storageNames = (o, branchId) => storageIn(o, branchId).map(s => s.name);
export const pathOf = (o, s) => { const p = s.parent ? storageOf(o, s.parent) : null; return p ? `${pathOf(o, p)} / ${s.name}` : s.name; };
const children = (o, id) => o.storage.filter(s => s.parent === id && s.status === 'active');

// ---- branches and warehouses ----
export function branchProblems(o, d, except) {
  const e = {};
  const name = String(d.name || '').trim(), code = String(d.code || '').trim().toUpperCase();
  if (!KINDS.includes(d.kind)) e.kind = 'Choose Branch or Warehouse.';
  if (!name) e.name = 'Enter the name.';
  else if (o.branches.some(b => b.id !== except && b.name.toLowerCase() === name.toLowerCase())) e.name = 'Another place already has this name.';
  if (!code) e.code = 'Enter the code, such as BR-004.';
  else if (!CODE.test(code)) e.code = 'Use two or three letters, a dash and three digits, such as BR-004.';
  else if (o.branches.some(b => b.id !== except && b.code === code)) e.code = 'This code is used by another place.';
  if (!CITIES.includes(d.city)) e.city = 'Choose the city.';
  if (!String(d.address || '').trim()) e.address = 'Enter the street or district.';
  if (!PHONE.test(String(d.phone || '').trim())) e.phone = 'Enter a mobile number of ten digits starting with 05.';
  if (!HOURS.test(String(d.hours || '').trim())) e.hours = 'Enter the hours as 07:00 to 23:00.';
  return e;
}
export const nextBranchCode = (o, kind) => { const pre = kind === 'Warehouse' ? 'WH' : 'BR'; const n = o.branches.filter(b => b.id.startsWith(pre)).length + 1; return `${pre}-${String(n).padStart(3, '0')}`; };
const log = (rec, by, what) => { rec.history = [...(rec.history || []), {on: TODAY_ISO, by: by.name, what}]; };
export function addBranch(o, d, by) {
  if (Object.keys(branchProblems(o, d, '')).length) return {error: 'The place cannot be saved yet.'};
  const code = d.code.trim().toUpperCase();
  const b = {id: code, kind: d.kind, code, name: d.name.trim(), city: d.city, address: d.address.trim(), phone: d.phone.trim(), hours: d.hours.trim(), manager: d.manager || '', status: 'active', openedOn: TODAY_ISO, history: []};
  o.branches.push(b); log(b, by, `Created ${b.kind.toLowerCase()} ${b.name}`);
  saveOrg(o); return {branch: b};
}
export function editBranch(o, b, d, by) {
  if (Object.keys(branchProblems(o, {...d, kind: b.kind, code: b.code}, b.id)).length) return {error: 'The place cannot be saved yet.'};
  const was = {...b};
  Object.assign(b, {name: d.name.trim(), city: d.city, address: d.address.trim(), phone: d.phone.trim(), hours: d.hours.trim(), manager: d.manager || ''});
  const changed = ['name', 'city', 'address', 'phone', 'hours', 'manager'].filter(k => was[k] !== b[k]);
  if (changed.length) log(b, by, `Changed ${changed.join(', ')}`);
  saveOrg(o); return {branch: b, changed, renamedFrom: was.name !== b.name ? was.name : ''};
}
export function setBranchStatus(o, b, status, by) {
  b.status = status; log(b, by, status === 'archived' ? 'Archived' : 'Restored');
  saveOrg(o); return b;
}

// ---- storage places ----
export function storageProblems(o, branchId, d, except) {
  const e = {};
  const name = String(d.name || '').trim(), code = String(d.code || '').trim().toUpperCase();
  if (!name) e.name = 'Enter the name.';
  else if (o.storage.some(s => s.id !== except && s.branch === branchId && s.status === 'active' && s.name.toLowerCase() === name.toLowerCase())) e.name = 'This place already has a storage location with this name.';
  if (!code) e.code = 'Enter a short code, such as A-03.';
  else if (!/^[A-Z0-9-]{1,8}$/.test(code)) e.code = 'Use up to eight letters, digits or dashes.';
  else if (o.storage.some(s => s.id !== except && s.branch === branchId && s.status === 'active' && s.code === code)) e.code = 'Another storage location here uses this code.';
  if (!STORAGE_KINDS.includes(d.kind)) e.kind = 'Choose the kind.';
  const cur = except ? storageOf(o, except) : null;
  if (cur && cur.name === RECEIVING && name !== RECEIVING) e.name = 'The receiving bay is where delivered stock lands. Its name cannot change.';
  if (d.kind === 'Shelf') {
    if (!/^\d{1,4}$/.test(String(d.capacity || '')) || Number(d.capacity) < 1) e.capacity = 'Enter the units the shelf holds, a whole number of 1 or more.';
  }
  if (d.parent) {
    const p = storageOf(o, d.parent);
    if (!p || p.branch !== branchId || p.status !== 'active') e.parent = 'Choose a storage location of this place.';
    else if (p.kind === 'Shelf') e.parent = 'A shelf cannot hold other places. Choose a room or bay.';
    else if (except) { let c = p; while (c) { if (c.id === except) { e.parent = 'A place cannot sit inside itself.'; break; } c = c.parent ? storageOf(o, c.parent) : null; } }
  }
  return e;
}
export function addStorage(o, branchId, d, by) {
  if (Object.keys(storageProblems(o, branchId, d, '')).length) return {error: 'The storage location cannot be saved yet.'};
  o.seq.storage += 1;
  const s = {id: 'ST-' + String(o.seq.storage).padStart(3, '0'), branch: branchId, name: d.name.trim(), code: d.code.trim().toUpperCase(), kind: d.kind, parent: d.parent || '', capacity: d.kind === 'Shelf' ? Number(d.capacity) : 0, status: 'active'};
  o.storage.push(s); const b = branchOf(o, branchId); if (b) log(b, by, `Added storage location ${s.name}`);
  saveOrg(o); return {storage: s};
}
export function editStorage(o, s, d, by) {
  if (Object.keys(storageProblems(o, s.branch, d, s.id)).length) return {error: 'The storage location cannot be saved yet.'};
  const was = s.name;
  Object.assign(s, {name: d.name.trim(), code: d.code.trim().toUpperCase(), kind: d.kind, parent: d.parent || '', capacity: d.kind === 'Shelf' ? Number(d.capacity) : 0});
  const b = branchOf(o, s.branch); if (b) log(b, by, was === s.name ? `Changed storage location ${s.name}` : `Renamed storage location ${was} to ${s.name}`);
  saveOrg(o); return {storage: s, renamedFrom: was !== s.name ? was : ''};
}
// What stops a storage location being archived, given the units of stock that sit in it (the caller counts them from Inventory).
export function storageBlockers(o, s, unitsIn) {
  const out = [];
  if (s.name === RECEIVING) out.push('The receiving bay is where delivered stock lands. It cannot be archived.');
  if (unitsIn > 0) out.push(`${unitsIn} ${unitsIn === 1 ? 'unit of stock is' : 'units of stock are'} still in it. Move or count them out first.`);
  const kids = children(o, s.id);
  if (kids.length) out.push(`${kids.length} storage ${kids.length === 1 ? 'location sits' : 'locations sit'} inside it (${kids.map(k => k.name).join(', ')}).`);
  return out;
}
export function setStorageStatus(o, s, status, by) {
  s.status = status; const b = branchOf(o, s.branch); if (b) log(b, by, `${status === 'archived' ? 'Archived' : 'Restored'} storage location ${s.name}`);
  saveOrg(o); return s;
}
export const placeName = id => { const b = branchOf(loadOrg(), id); return b ? b.name : id; };
