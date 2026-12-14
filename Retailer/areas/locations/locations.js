// Branches and warehouses (owner, 25 Nov 2026): flows 23 (the places) and 24 (the storage inside each), store-driven on components/org-data.js.
// A list with search and filters and live facts; a record with what belongs to the place (team, registers, stock, open work) and its history; add and
// edit; archive with the blockers worked out from the other modules, and restore; the storage locations (rooms, shelves, bays, hold area) with
// capacity and a parent. A place added here is the one every other module offers in its lists. Saving routes carry run=1 and change nothing on a replay.
import {billNow, priceText} from '../../components/settings-data.js';
import {checkinOf, METHODS} from '../../components/checkin.js';
import {setParams} from '../../components/app.js';
import {saveOrg} from '../../components/org-data.js';
import {mount} from '../../components/app.js';
import {esc, button, formField, emptyBlock, notice} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {pageHead, moreMenu, nameCell, part, wide, ask, upload as uploadPart} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, factsPanel, historyTable, recordHead, recordPage, missingPage, textLink,
  formCard, choiceField, formShell} from '../../components/list-parts.js';
import {batchLink, loadInventory, stockName} from '../../components/inventory-parts.js';
import {loadCtx, buildFrame, subOf, by, editable, setToast, showMain, ready, goTo} from '../team/team-frame.js';
import {can, saveTeam, activeMembers} from '../../components/team-data.js';
import {showDate, available} from '../../components/demo-data.js';
import {loadOrg, branchOf, storageOf, storageIn, pathOf, KINDS, STORAGE_KINDS, CITIES, branchProblems, nextBranchCode, addBranch, editBranch, setBranchStatus,
  storageProblems, addStorage, editStorage, storageBlockers, setStorageStatus} from '../../components/org-data.js';
import {branchFacts, archiveBlockers, stockUnitsIn, stockLinesIn} from '../../components/org-facts.js';
import {placeLogo, DRAFT_KEY} from '../../components/place-logo.js';
import {readPicture, keepPicture, keptPicture} from '../../components/picture.js';
import {HERE, SOURCE, placesFor} from '../../components/place.js';
import {roleIdOf} from '../../components/access.js';
import {tabAccess} from '../../components/role-table.js';

const HOME = 'f23.locations-home';
const REC = 'f23.branch-record';
const FORM = 'f23.branch-form';
const ARCH = 'f23.branch-archive';
const ST_HOME = 'f24.hierarchy-home';
const ST_FORM = 'f24.storage-form';
const ST_REC = 'f24.storage-record';
const TOASTS = {created: 'Place added', saved: 'Changes saved', archived: 'Place archived', restored: 'Place restored', 'st-created': 'Storage location added', 'st-saved': 'Storage location saved', 'st-archived': 'Storage location archived', 'st-restored': 'Storage location restored'};
const STATUS = {active: ['success', 'Active'], archived: ['neutral', 'Archived']};
const STATUS_OPTIONS = () => optionsOf('All statuses', Object.entries(STATUS).map(([value, x]) => ({value, label: x[1]})));
const BACK = {label: 'Branches and warehouses', route: HOME};
const mayManage = ctx => !!ctx.me && can(ctx.me.name, 'branches.manage', ctx.T);
const unitsText = n => `${n} ${n === 1 ? 'unit' : 'units'}`;
const roleLine = ctx => (mayManage(ctx) ? '' : `<div class="role-note">${notice({title: 'You can look, not change', text: `Your role cannot add, change or archive branches and warehouses. You are signed in as ${ctx.me ? ctx.me.name : 'a guest'}. Use Switch person to change.`, tone: 'info'})}</div>`);
const mainButton = a => (a ? button({label: a.label, variant: 'primary', route: a.route, query: a.query, lead: a.icon}) : '');
const noPlace = () => missingPage(BACK, 'Place not found', 'Open a branch or warehouse from the list.');
const placeLink = b => ({label: b.name, route: REC, query: {branch: b.id}});
// The sentences that say what still stands in the way of archiving.
const blockerTable = (blockers, params) => pagedTable({label: 'What is in the way', cols: [['What to clear first', 'minmax(0,1fr)']], rows: blockers.map(x => ({cells: [textCell(x)]})), page: params.get('bp'), param: 'bp', noun: ['thing', 'things']});

// What can be done with a place, the next step first.
function placeActions(ctx, b) {
  if (!mayManage(ctx)) return [];
  const query = {branch: b.id};
  if (b.status === 'archived') return [{label: 'Restore this place', icon: 'undo', route: 'f23.branch-restoring', query: {...query, run: '1'}}, {label: 'Storage locations', icon: 'box', route: ST_HOME, query}];
  return [{label: 'Edit details', icon: 'pencil', route: FORM, query}, {label: 'Storage locations', icon: 'box', route: ST_HOME, query}, {label: 'Archive', icon: 'trash', route: ARCH, query, danger: true}];
}

// ---- the list ----
function listPage(ctx, params) {
  const O = ctx.O, q = params.get('q') || '', kd = params.get('kd') || 'all', st = params.get('st') || 'all';
  const active = O.branches.filter(b => b.status === 'active');
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const rows = [...O.branches].sort((a, b) => Number(a.status !== 'active') - Number(b.status !== 'active')).map(b => ({
    text: `${b.name} ${b.code} ${b.city} ${b.manager} ${b.address}`, f: {kd: b.kind, st: b.status},
    cells: [nameCell({title: b.name, sub: b.code, image: placeLogo(b), route: REC, query: {branch: b.id}}), textCell(b.kind), textCell(b.city), textCell(b.manager || 'No manager yet'),
      numCell(branchFacts(O, b).team.length), statusCell(STATUS[b.status]), menuCell(`place-${b.id}`, `Actions for ${b.name}`, placeActions(ctx, b))],
  }));
  const filters = filterBar({q, search: 'Search name, code, city or manager', filters: [
    {id: 'kd', label: 'Type', value: kd, options: optionsOf('All types', KINDS.map(k => ({value: k, label: k === 'Branch' ? 'Branches' : 'Warehouses'})))},
    {id: 'st', label: 'Status', value: st, options: STATUS_OPTIONS()}]});
  const list = pagedTable({label: 'Branches and warehouses', cols: [['Place', 'minmax(0,1.8fr)'], ['Type', 'minmax(0,0.9fr)'], ['City', 'minmax(0,0.9fr)'], ['Manager', 'minmax(0,1.3fr)'], ['Team', 'minmax(0,0.5fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {kd, st}}), page: params.get('page'), noun: ['place', 'places'], empty: O.branches.length ? noMatch(HOME) : {title: 'No branch or warehouse yet', text: 'Add the first one.'}});
  const head = pageHead({title: 'Branches and warehouses', lead: `${subOf()} · ${count(active.filter(b => b.kind === 'Branch').length, 'branch', 'branches')}, ${count(active.filter(b => b.kind === 'Warehouse').length, 'warehouse', 'warehouses')} active`,
    mainHtml: mainButton(mayManage(ctx) ? {label: 'Add branch or warehouse', icon: 'plus', route: FORM, query: {}} : null), menuHtml: moreMenu('page-more', 'Branch actions', [{label: 'Print this page', icon: 'printer', print: true}])});
  return `<div class="list-page">${head}${roleLine(ctx)}${filters}${list}</div>`;
}

// ---- a place ----
function placePage(ctx, params) {
  const O = ctx.O, b = branchOf(O, params.get('branch') || '');
  if (!b) return noPlace();
  const f = branchFacts(O, b), live = storageIn(O, b.id, {all: true}).filter(s => s.status === 'active');
  const sells = b.kind === 'Branch', [next, ...rest] = placeActions(ctx, b);
  const head = recordHead({back: BACK, title: b.name, state: STATUS[b.status], line: `${b.kind} · ${b.code} · ${b.city}`, mainHtml: mainButton(next), menuHtml: moreMenu('page-more', `Actions for ${b.name}`, rest)});
  const archived = b.status === 'archived' ? notice({title: 'This place is archived', text: 'It is hidden from the lists other modules offer. Its history stays. Restore it to use it again.', tone: 'warning'}) : '';
  const details = part('details', 'Details', 'Where it is and who runs it.', factsPanel([['City', b.city], ['Address', b.address], ['Phone', b.phone], ['Opening hours', b.hours], ['Manager', b.manager || 'No manager yet'], ['Open since', showDate(b.openedOn)]]));
  const now = part('now', 'Right now', 'What belongs to this place today.', factsPanel([
    ['Team', `${f.team.length} ${f.team.length === 1 ? 'person' : 'people'}`], ['Who', f.team.length ? f.team.map(m => m.name).join(', ') : 'Nobody is assigned yet'], ['Storage locations', String(live.length)],
    ['Stock', unitsText(f.stockUnits)],
    ...(sells ? [['Registers', `${f.registers.length} active · ${f.openSessions.length} open ${f.openSessions.length === 1 ? 'session' : 'sessions'}`], ['Customer orders open', String(f.openOrders.length)], ['Transfers on the way in', String(f.inbound.length)]] : []),
    ...(b.id === SOURCE ? [['Transfers on the way out', String(f.outbound.length)]] : [])]));
  const storage = wide('storage', 'Storage', 'Rooms, shelves, bays and hold areas.', pagedTable({label: 'Storage', cols: [['Name', 'minmax(0,1.8fr)'], ['Kind', 'minmax(0,1fr)'], ['Capacity', 'minmax(0,0.9fr)'], ['Stock', 'minmax(0,0.6fr)']],
    rows: live.map(s => ({cells: [nameCell({title: s.name, sub: s.parent ? `${s.code} · in ${storageOf(O, s.parent).name}` : s.code, route: ST_REC, query: {branch: b.id, place: s.id}}), textCell(s.kind), numCell(s.kind === 'Shelf' ? unitsText(s.capacity) : '—'), numCell(stockUnitsIn(s.name, b.id))]})),
    page: params.get('sp'), param: 'sp', noun: ['storage location', 'storage locations'], empty: {title: 'No storage location yet', text: 'Add rooms and shelves so stock can be put away here.'}}) + `<p>${textLink('View all storage locations', ST_HOME, {branch: b.id})}</p>`);
  const history = historyTable([...(b.history || [])].reverse().map(h => ({what: h.what, when: h.on, by: h.by})), {text: 'Changes to this place.', units: false, page: params.get('hp')});
  return recordPage(head, archived, roleLine(ctx), details, now, storage, history);
}

// ---- add and edit ----
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-here]');
  if (!b) return;
  if (!navigator.geolocation) { b.textContent = 'This browser has no location'; return; }
  b.textContent = 'Reading…';
  navigator.geolocation.getCurrentPosition(p => setParams({lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6)}, {replace: true}), () => { b.textContent = 'Location not allowed. Type it instead.'; }, {timeout: 10000});
});
const LABELS = {kind: 'Type', name: 'Name', code: 'Code', city: 'City', address: 'Address', phone: 'Phone', hours: 'Opening hours'};
function formState(ctx, params) {
  const O = ctx.O, b = branchOf(O, params.get('branch') || '');
  const kind = b ? b.kind : params.get('kind') || '';
  const cin = checkinOf(b || {});
  const logo = params.get('logo') === '-' ? '' : params.get('logo') || (b && b.logo) || '';
  const d = {logo, cin: params.get('cin') || cin.method, lat: params.has('lat') ? params.get('lat') : String(cin.lat), lng: params.has('lng') ? params.get('lng') : String(cin.lng), dist: params.get('dist') || String(cin.metres), kind, name: params.has('name') ? params.get('name') : b ? b.name : '', city: params.has('city') ? params.get('city') : b ? b.city : '',
    address: params.has('address') ? params.get('address') : b ? b.address : '', phone: params.has('phone') ? params.get('phone') : b ? b.phone : '',
    hours: params.has('hours') ? params.get('hours') : b ? b.hours : '', manager: params.has('manager') ? params.get('manager') : b ? b.manager : '',
    code: b ? b.code : params.has('code') ? params.get('code') : (kind ? nextBranchCode(O, kind) : '')};
  const e = branchProblems(O, d, b ? b.id : '');
  return {b, d, e, ok: !Object.keys(e).length};
}
// The chosen file is kept in the address until Save; only its name is stored.
function setLogo(name) {
  const u = new URL(location.href); u.searchParams.set('logo', name);
  history.replaceState(null, '', u); window.dispatchEvent(new Event('grabt:state'));
}
// A value that is set when the record is made and never changes.
const fixedField = (label, value) => `<div class="form-field"><p class="field-label">${esc(label)}</p><p class="card-text">${esc(value)} (cannot change)</p></div>`;
function formPage(ctx, params) {
  const O = ctx.O, st = formState(ctx, params), b = st.b, d = st.d, show = params.get('check') === '1';
  if (!mayManage(ctx)) return recordPage(pageHead({back: BACK, title: 'Your role cannot change branches'}), roleLine(ctx));
  if (params.get('branch') && !b) return noPlace();
  const err = k => (show || String(d[k] || '') !== '') && st.e[k] ? st.e[k] : '';
  const fld = (k, label, helper = '', placeholder = '') => editable(formField({id: 'f-' + k, label, value: d[k], helper, placeholder, error: err(k)}), 'f-' + k, k);
  const kind = b ? fixedField('Type', b.kind) : choiceField({id: 'kind', label: 'Type (required)', value: d.kind, placeholder: 'Choose branch or warehouse', options: KINDS.map(k => ({value: k, label: k})), error: show && st.e.kind ? st.e.kind : ''});
  const code = b ? fixedField('Code', b.code) : fld('code', 'Code (required)', 'Suggested from the type, such as BR-004.');
  const city = choiceField({id: 'city', label: 'City (required)', value: d.city, placeholder: 'Choose the city', search: true, searchLabel: 'Search cities', options: CITIES.map(c => ({value: c, label: c})), error: show && st.e.city ? st.e.city : ''});
  const people = activeMembers(ctx.T).filter(m => m.role !== 'cashier');
  const manager = choiceField({id: 'manager', label: 'Manager (optional)', value: d.manager, placeholder: 'No manager yet', search: true, searchLabel: 'Search people', options: [{value: '', label: 'No manager yet'}, ...people.map(m => ({value: m.name, label: m.name}))]});
  const missing = Object.keys(st.e).map(k => LABELS[k]).filter(Boolean);
  const title = b ? `Edit ${b.name}` : d.kind ? `New ${d.kind.toLowerCase()}` : 'New branch or warehouse';
  const save = button({label: b ? 'Save changes' : 'Add place', variant: 'primary', route: 'f23.branch-saving', query: {branch: b ? b.id : '', logo: d.logo || (b && b.logo ? '-' : ''), cin: d.cin, dist: d.dist, lat: d.lat, lng: d.lng, kind: d.kind, code: d.code, name: d.name, city: d.city, address: d.address, phone: d.phone, hours: d.hours, manager: d.manager, run: '1'}, disabled: !st.ok, title: st.ok ? '' : `To continue, complete: ${missing.join(', ')}`});
  return formShell({back: b ? placeLink(b) : BACK, title, lead: subOf(),
    cards: (b ? formCard('Check in', `<div class="form-grid">${choiceField({id: 'cin', label: 'How people check in', value: d.cin, options: METHODS})}${['phone', 'both'].includes(d.cin) ? `${choiceField({id: 'dist', label: 'Phone check-in works within', value: d.dist, options: ['30', '50', '100', '200', '500'].map(v => ({value: v, label: v + ' metres'}))})}${fld('lat', 'Branch position: latitude')}${fld('lng', 'Branch position: longitude')}<div class="form-field"><button type="button" class="btn btn-secondary" data-here>Use this phone’s position</button><p class="field-help">Press it while you stand at the branch.</p></div>` : ''}</div>`) : '') + (b ? formCard('Logo', `<div class="form-grid"><div class="form-field is-wide">${uploadPart({id: 'pl-logo', label: 'Logo of the place', types: ['png', 'jpg', 'jpeg', 'svg'], typesText: 'PNG, JPG or SVG', max: 1, files: d.logo ? [{name: d.logo}] : [], onAdd: ([file]) => readPicture(file).then(src => { keepPicture(DRAFT_KEY, src); setLogo(file.name); }).catch(() => setToast('That file is not a picture. Choose a PNG, JPG or SVG.')), onRemove: () => setLogo('-')})}<p class="field-help">Without one, the business logo is used.</p></div></div>`) : '') + formCard('Details', `<div class="form-grid">${kind}${code}${fld('name', 'Name (required)', '', 'For example Al Nakheel branch')}${city}${b ? '' : `<p class="field-help is-wide">Yearly fee: adds ${priceText(billNow().perPlace)} a year from the next renewal, with ${billNow().included / (billNow().places || 1)} user included.</p>`}${fld('address', 'Address (required)', 'Street and district.')}${fld('phone', 'Phone (required)', 'Ten digits, starting with 05.')}${fld('hours', 'Opening hours (required)', 'Like 07:00 to 23:00.')}${manager}</div>`), main: save});
}
function renameEverywhere(ctx, from, to) {
  // Team keeps places as names on members, shifts and tasks; carry the new name so nothing points at a name that no longer exists.
  const T = ctx.T;
  for (const m of T.members) m.locations = (m.locations || []).map(l => (l === from ? to : l));
  for (const s of T.shifts || []) if (s.location === from) s.location = to;
  for (const t of T.tasks || []) if (t.location === from) t.location = to;
  saveTeam(T);
}
function saveBranch(ctx, params) {
  const O = ctx.O, st = formState(ctx, params);
  if (!mayManage(ctx) || !st.ok || params.get('run') !== '1') { goTo(FORM, {branch: params.get('branch') || '', kind: params.get('kind') || '', code: params.get('code') || '', name: params.get('name') || '', city: params.get('city') || '', address: params.get('address') || '', phone: params.get('phone') || '', hours: params.get('hours') || '', manager: params.get('manager') || '', check: '1'}); return; }
  if (st.b) {
    const r = editBranch(O, st.b, st.d, by());
    if (!st.d.logo) st.b.logoPicture = ''; else if (st.d.logo !== st.b.logo) st.b.logoPicture = keptPicture(DRAFT_KEY) || '';
    st.b.logo = st.d.logo; const at = checkinOf({id: st.b.id}); st.b.checkin = {method: st.d.cin, required: st.d.cin !== 'none', metres: Number(st.d.dist) || 100, lat: Number(st.d.lat) || at.lat, lng: Number(st.d.lng) || at.lng}; saveOrg(O);
    if (r.renamedFrom) renameEverywhere(ctx, r.renamedFrom, st.b.name);
    goTo(REC, {branch: st.b.id, saved: 'saved'}); return;
  }
  // A replay finds the place already added and opens it.
  const have = O.branches.find(x => x.code === st.d.code.toUpperCase());
  if (have) { goTo(REC, {branch: have.id, saved: 'created'}); return; }
  const r = addBranch(O, st.d, by());
  goTo(r.branch ? REC : FORM, r.branch ? {branch: r.branch.id, saved: 'created'} : {kind: st.d.kind, code: st.d.code, name: st.d.name, check: '1'});
}

// ---- archive and restore ----
// A place with nothing in the way is asked about in a window over its page; otherwise a page lists what has to be cleared first.
function archivePage(ctx, params) {
  const O = ctx.O, b = branchOf(O, params.get('branch') || '');
  if (!b) return noPlace();
  if (b.status !== 'active' || !mayManage(ctx)) return placePage(ctx, params);
  const blockers = archiveBlockers(O, b);
  if (blockers.length) {
    return recordPage(pageHead({back: placeLink(b), title: `Archive ${b.name}`}), notice({title: `${b.name} cannot be archived yet`, text: 'Clear these first, then come back.', tone: 'warning'}),
      wide('blockers', 'What is in the way', '', blockerTable(blockers, params)));
  }
  return placePage(ctx, params) + ask({id: 'archive', title: `Archive ${b.name}?`, text: 'It disappears from the lists other modules offer. Its history stays and you can restore it later.',
    yes: {label: 'Archive', route: 'f23.branch-archiving', query: {branch: b.id, run: '1'}}, no: {label: 'Cancel', route: REC, query: {branch: b.id}}});
}
function archiving(ctx, params, to) {
  const O = ctx.O, b = branchOf(O, params.get('branch') || '');
  if (!b || !mayManage(ctx) || params.get('run') !== '1') { goTo(b ? REC : HOME, b ? {branch: b.id} : {}); return; }
  if (to === 'archived') {
    if (b.status === 'active' && !archiveBlockers(O, b).length) setBranchStatus(O, b, 'archived', by());
    goTo(b.status === 'archived' ? REC : ARCH, {branch: b.id, ...(b.status === 'archived' ? {saved: 'archived'} : {})});
  } else {
    if (b.status === 'archived') setBranchStatus(O, b, 'active', by());
    goTo(REC, {branch: b.id, saved: 'restored'});
  }
}

// ---- storage locations ----
const stockIn = (s, b) => stockLinesIn(s.name, b.id);
const unitsIn = (s, b) => stockIn(s, b).reduce((n, x) => n + x.onHand, 0);
// What can be done with a storage location, the next step first. Archive shows only when nothing stands in the way.
function storageActions(ctx, b, s) {
  if (!mayManage(ctx) || b.status !== 'active') return [];
  const query = {branch: b.id, place: s.id};
  if (s.status === 'archived') return [{label: 'Restore', icon: 'undo', route: 'f24.storage-restoring', query: {...query, run: '1'}}];
  return [{label: 'Edit', icon: 'pencil', route: ST_FORM, query}, !storageBlockers(ctx.O, s, unitsIn(s, b)).length && {label: 'Archive', icon: 'trash', route: 'f24.storage-archiving', query: {...query, run: '1'}, danger: true}].filter(Boolean);
}
const noStorage = () => missingPage(BACK, 'Storage location not found', 'Open a branch or warehouse, then its storage locations.');
function storageHome(ctx, params) {
  const O = ctx.O, b = branchOf(O, params.get('branch') || '');
  if (!b) return noPlace();
  const st = params.get('st') || 'all', q = params.get('q') || '';
  const all = storageIn(O, b.id, {all: true});
  // The tree, in order: each location followed by what is inside it.
  const order = [], walk = pid => all.filter(s => s.parent === pid).forEach(s => { order.push(s); walk(s.id); });
  walk('');
  const rows = order.map(s => ({text: `${s.name} ${s.code} ${s.kind}`, f: {st: s.status},
    cells: [nameCell({title: s.name, sub: s.parent ? `${s.code} · in ${storageOf(O, s.parent).name}` : s.code, route: ST_REC, query: {branch: b.id, place: s.id}}), textCell(s.kind), numCell(s.kind === 'Shelf' ? unitsText(s.capacity) : '—'),
      numCell(unitsIn(s, b)), statusCell(STATUS[s.status]), menuCell(`storage-${s.id}`, `Actions for ${s.name}`, storageActions(ctx, b, s))]}));
  const add = mayManage(ctx) && b.status === 'active' ? {label: 'Add storage location', icon: 'plus', route: ST_FORM, query: {branch: b.id}} : null;
  const head = recordHead({back: params.get('from') === 'inventory' ? {label: 'Inventory', route: 'f2.view-inventory'} : placeLink(b), title: 'Storage locations', line: b.name, mainHtml: mainButton(add)});
  const filters = filterBar({q, search: 'Search name, code or kind', filters: [{id: 'st', label: 'Status', value: st, options: STATUS_OPTIONS()}]});
  const list = pagedTable({label: 'Storage locations', cols: [['Name', 'minmax(0,2fr)'], ['Kind', 'minmax(0,0.9fr)'], ['Capacity', 'minmax(0,0.9fr)'], ['Stock', 'minmax(0,0.6fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {st}}), page: params.get('page'), noun: ['storage location', 'storage locations'],
    empty: all.length ? noMatch(ST_HOME, {branch: b.id}) : {title: 'No storage location yet', text: 'Add a room, bay or shelf so stock can be put away here.'}});
  return `<div class="list-page">${head}${roleLine(ctx)}${filters}${list}</div>`;
}
function stFormState(ctx, params) {
  const O = ctx.O, b = branchOf(O, params.get('branch') || ''), s = storageOf(O, params.get('place') || '');
  const g = (k, def) => (params.has(k) ? params.get(k) : def);
  const d = {name: g('name', s ? s.name : ''), code: g('code', s ? s.code : ''), kind: g('kind', s ? s.kind : ''), parent: g('parent', s ? s.parent : ''), capacity: g('capacity', s && s.capacity ? String(s.capacity) : '')};
  const e = b ? storageProblems(O, b.id, d, s ? s.id : '') : {name: 'No place chosen.'};
  if (s && s.name !== d.name && b && stockIn(s, b).length && !e.name) e.name = 'A storage location that holds stock cannot be renamed. Move the stock out first.';
  return {b, s, d, e, ok: !Object.keys(e).length};
}
function stFormPage(ctx, params) {
  const O = ctx.O, st = stFormState(ctx, params), b = st.b, s = st.s, d = st.d, show = params.get('check') === '1';
  if (!b) return noPlace();
  const home = {label: 'Storage locations', route: ST_HOME, query: {branch: b.id, ...(params.get('from') ? {from: params.get('from')} : {})}};
  if (!mayManage(ctx)) return recordPage(pageHead({back: home, title: 'Your role cannot change storage'}), roleLine(ctx));
  const err = k => (show || String(d[k] || '') !== '') && st.e[k] ? st.e[k] : '';
  const fld = (k, label, helper = '', placeholder = '') => editable(formField({id: 'f-' + k, label, value: d[k], helper, placeholder, error: err(k)}), 'f-' + k, k);
  const kind = choiceField({id: 'kind', label: 'Kind (required)', value: d.kind, placeholder: 'Choose the kind', options: STORAGE_KINDS.map(k => ({value: k, label: k})), error: show && st.e.kind ? st.e.kind : ''});
  const parents = storageIn(O, b.id).filter(x => x.kind !== 'Shelf' && (!s || x.id !== s.id));
  const parent = choiceField({id: 'parent', label: 'Inside (optional)', value: d.parent, placeholder: 'Top level', options: [{value: '', label: 'Top level'}, ...parents.map(x => ({value: x.id, label: pathOf(O, x)}))], error: err('parent')});
  const cap = d.kind === 'Shelf' ? fld('capacity', 'Capacity in units (required)', 'Refill tasks never go above it.') : '';
  const missing = Object.keys(st.e).map(k => ({name: 'Name', code: 'Code', kind: 'Kind', capacity: 'Capacity', parent: 'Inside'}[k])).filter(Boolean);
  const save = button({label: s ? 'Save changes' : 'Add storage location', variant: 'primary', route: 'f24.storage-saving', query: {branch: b.id, place: s ? s.id : '', name: d.name, code: d.code, kind: d.kind, parent: d.parent, capacity: d.capacity, run: '1', v: String(O.seq.storage)}, disabled: !st.ok, title: st.ok ? '' : `To continue, complete: ${missing.join(', ')}`});
  return formShell({back: s ? {label: s.name, route: ST_REC, query: {branch: b.id, place: s.id}} : home, title: s ? `Edit ${s.name}` : 'New storage location', lead: b.name,
    cards: formCard('Details', `<div class="form-grid">${fld('name', 'Name (required)', '', 'For example Shelf C-01')}${fld('code', 'Code (required)', 'Up to eight letters, digits or dashes.')}${kind}${parent}${cap}</div>`), main: save});
}
function saveStorage(ctx, params) {
  const O = ctx.O, st = stFormState(ctx, params), back = {branch: params.get('branch') || '', place: params.get('place') || '', name: params.get('name') || '', code: params.get('code') || '', kind: params.get('kind') || '', parent: params.get('parent') || '', capacity: params.get('capacity') || '', check: '1'};
  if (!st.b || !mayManage(ctx) || !st.ok || params.get('run') !== '1') { goTo(ST_FORM, back); return; }
  if (st.s) { editStorage(O, st.s, st.d, by()); goTo(ST_REC, {branch: st.b.id, place: st.s.id, saved: 'st-saved'}); return; }
  // The page carries the storage count it was opened at; opened again after the place was added it adds nothing twice.
  if (params.get('v') !== String(O.seq.storage)) { const have = O.storage.find(x => x.branch === st.b.id && x.status === 'active' && x.name.toLowerCase() === st.d.name.trim().toLowerCase()); goTo(have ? ST_REC : ST_HOME, have ? {branch: st.b.id, place: have.id, saved: 'st-created'} : {branch: st.b.id}); return; }
  const r = addStorage(O, st.b.id, st.d, by());
  goTo(r.storage ? ST_REC : ST_FORM, r.storage ? {branch: st.b.id, place: r.storage.id, saved: 'st-created'} : back);
}
function stRecordPage(ctx, params) {
  const O = ctx.O, b = branchOf(O, params.get('branch') || ''), s = storageOf(O, params.get('place') || '');
  if (!b || !s || s.branch !== b.id) return noStorage();
  const lines = stockIn(s, b), units = unitsIn(s, b);
  const kids = O.storage.filter(x => x.parent === s.id && x.status === 'active');
  const blockers = storageBlockers(O, s, units), [next, ...rest] = storageActions(ctx, b, s);
  const head = recordHead({back: {label: 'Storage locations', route: ST_HOME, query: {branch: b.id, ...(params.get('from') ? {from: params.get('from')} : {})}}, title: s.name, state: STATUS[s.status], line: `${s.kind} · ${s.code} · ${b.name}`,
    mainHtml: mainButton(next), menuHtml: moreMenu('page-more', `Actions for ${s.name}`, rest)});
  const archived = s.status === 'archived' ? notice({title: 'This storage location is archived', text: 'It is not offered for putaway, moves or counts. Restore it to use it again.', tone: 'warning'}) : '';
  const details = part('details', 'Details', 'Where it is and how much it holds.', factsPanel([['Place', b.name], ['Inside', s.parent ? pathOf(O, storageOf(O, s.parent)) : 'Top level'],
    ...(s.kind === 'Shelf' ? [['Capacity', unitsText(s.capacity)], ['Free places', unitsText(Math.max(0, s.capacity - units))]] : []), ['Holds', kids.map(k => k.name).join(', ')]]));
  const stock = wide('stock', 'Stock here', 'The batches stored here now.', pagedTable({label: 'Stock here', cols: [['Product', 'minmax(0,1.8fr)'], ['Batch', 'minmax(0,1fr)'], ['On hand', 'minmax(0,0.7fr)'], ['Available', 'minmax(0,0.7fr)']],
    // A batch of another place has no page here: choose that place in the branch menu to open it.
    rows: lines.map(x => ({cells: [stockName(ctx.I, {product: x.product, ...(b.id === HERE ? batchLink(x.code, x.location) : {}), sr: `batch ${x.code}`}), textCell(x.code), numCell(x.onHand), numCell(available(x))]})), page: params.get('page'), noun: ['batch', 'batches'],
    empty: {title: 'No stock here', text: 'Stock put away or moved here shows in this list.'}}));
  const why = s.status === 'active' && blockers.length ? wide('blockers', 'Why it cannot be archived', '', blockerTable(blockers, params)) : '';
  return recordPage(head, archived, roleLine(ctx), details, stock, why);
}
function stStatus(ctx, params, to) {
  const O = ctx.O, b = branchOf(O, params.get('branch') || ''), s = storageOf(O, params.get('place') || '');
  if (!b || !s || !mayManage(ctx) || params.get('run') !== '1') { goTo(b ? ST_HOME : HOME, b ? {branch: b.id} : {}); return; }
  if (to === 'archived' && s.status === 'active' && !storageBlockers(O, s, unitsIn(s, b)).length) setStorageStatus(O, s, 'archived', by());
  if (to === 'active' && s.status === 'archived') setStorageStatus(O, s, 'active', by());
  goTo(ST_REC, {branch: b.id, place: s.id, saved: to === 'archived' ? (s.status === 'archived' ? 'st-archived' : '') : 'st-restored'});
}

function render({route, found, params}) {
  return loadInventory().then(I => loadCtx().then(ctx => {
    ctx.I = I;
    ctx.O = loadOrg();
    // A role that only reads Branches (the warehouse receiver) sees the places they work at.
    if (tabAccess(roleIdOf(), 'branches', 'places') === 'R') {
      const mine = new Set(placesFor(ctx.me).map(b => b.id));
      ctx.O = {...ctx.O, branches: ctx.O.branches.filter(b => mine.has(b.id))};
    }
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    switch (route) {
      case 'f23.branch-saving': return saveBranch(ctx, params);
      case 'f23.branch-archiving': return archiving(ctx, params, 'archived');
      case 'f23.branch-restoring': return archiving(ctx, params, 'active');
      case 'f24.storage-saving': return saveStorage(ctx, params);
      case 'f24.storage-archiving': return stStatus(ctx, params, 'archived');
      case 'f24.storage-restoring': return stStatus(ctx, params, 'active');
      default: break;
    }
    const page = {[HOME]: listPage, [REC]: placePage, [FORM]: formPage, [ARCH]: archivePage, [ST_HOME]: storageHome, [ST_FORM]: stFormPage, [ST_REC]: stRecordPage}[route] || listPage;
    showMain(page(ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    if (route === ARCH && document.getElementById('archive')) openDialogById('archive');
    ready();
  }));
}

mount({defaultRoute: HOME, render});
