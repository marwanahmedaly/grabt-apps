// Settings home, business rules and activity history (owner, 25 Nov 2026): store-driven on components/settings-data.js and components/activity-data.js.
// The home shows live facts from every module. Business rules hold what the other modules read: the VAT rate (Sales, Purchasing), the return window (Sales),
// the receipt text, the VAT number and which areas raise alerts. Activity history is one read-only log over what the modules record.
import {mount} from '../../components/app.js';
import {button, formField, emptyBlock, notice, linkTabs} from '../../components/ui.js';
import {loadJson} from '../../components/data.js';
import {loadAll as loadStores, catalogOf, applyStored} from '../../components/pricing-data.js';
import {pageHead, nameCell, part, ask, wide} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, menuCell, dayText, factsPanel, recordPage, formCard, choiceField, formShell} from '../../components/list-parts.js';
import {loadCtx, buildFrame, by, editable, setToast, showMain, ready, goTo} from '../team/team-frame.js';
import * as ST from '../../components/settings-data.js';
import {READY} from '../../components/business-types.js';
import {eventsOf, MODULES} from '../../components/activity-data.js';
import {loadOrg, activeBranches} from '../../components/org-data.js';
import {activeMembers} from '../../components/team-data.js';
import {roleIdOf, acts} from '../../components/access.js';
import {areaAccess, tabAccess} from '../../components/role-table.js';

const HOME = 'f16.settings-home';
const STOCK = 'f16.stock-alerts', STOCK_SAVE = 'f16.stock-alerts-saving', SPIKE = 'f16.spike-alerts', SPIKE_SAVE = 'f16.spike-alerts-saving';
const RULES = 'f22.rules-edit';
const ACTIVITY = 'f27.activity-home';
const ALERTS = 'f22.alerts-edit';
const CATEGORIES = 'f22.categories', CATEGORY = 'f22.category-edit', CATEGORY_SAVE = 'f22.category-saving', CATEGORY_REMOVE = 'f22.category-removing';
const UNITS = 'f22.units', UNIT = 'f22.unit-edit', UNIT_SAVE = 'f22.unit-saving', UNIT_REMOVE = 'f22.unit-removing';
const TOASTS = {stock: 'Stock alerts saved', category: 'Category saved', unit: 'Unit saved', removed: 'Removed', rules: 'Rules saved', businessSaved: 'Business details saved', mine: 'Your notifications are saved'};
const BACK = {label: 'Settings', route: HOME};
// Everything a person can be told about, on one page (owner, 13 Dec 2026).
const ALERTS_HOME = 'f16.alerts', ALERTS_BACK = {label: 'Alerts', route: ALERTS_HOME};
const alertsOn = r => ST.ALERT_AREAS.filter(a => r.alerts[a]).join(', ') || 'No area';

// ---------- what is each person's own: their notifications and signing out ----------
const MINE = 'f16.my-alerts';
const ALERT_PLACE = {Inventory: 'inventory', Purchasing: 'purchasing', Team: 'team', Sales: 'sales', Marketplace: 'market', Delivery: 'delivery'};
// Only the areas the person's role has.
const myAreas = () => ST.ALERT_AREAS.filter(a => areaAccess(roleIdOf(), ALERT_PLACE[a]));
function ownParts() {
  const mine = ST.myAlertsOf(by().name), business = ST.rulesOf().alerts;
  return [
    part('mine', 'Your notifications', 'Which areas show in your bell.', factsPanel(myAreas().map(a => [a, business[a] === false ? 'Off for the whole business' : mine[a] === false ? 'Off' : 'On'])),
      button({label: 'Edit', variant: 'ghost', compact: true, route: MINE, lead: 'pencil', aria: 'Edit your notifications'})),
    part('out', 'Sign out', 'You sign in again with your phone number and password.', factsPanel([['Signed in as', by().name]]), button({label: 'Sign out', variant: 'ghost', compact: true, route: 'f19.sign-in'})),
  ];
}
function myState(params) {
  const mine = ST.myAlertsOf(by().name);
  return Object.fromEntries(myAreas().map(a => [a, params.has('al_' + a) ? params.get('al_' + a) === 'on' : mine[a] !== false]));
}
function myPage(ctx, params) {
  const v = myState(params), business = ST.rulesOf().alerts;
  const fields = myAreas().map(a => choiceField({id: 'al_' + a, label: `${a} notifications`, value: v[a] ? 'on' : 'off', options: [{value: 'on', label: 'On'}, {value: 'off', label: 'Off'}]})).join('');
  const off = myAreas().filter(a => business[a] === false);
  return formShell({back: BACK, title: 'Your notifications', lead: by().name,
    cards: formCard('Notifications', `<div class="form-grid">${fields}</div>`, off.length ? `${off.join(', ')}: off for the whole business, whatever you choose here.` : 'An area you turn off leaves your bell only.'),
    main: button({label: 'Save changes', variant: 'primary', route: 'f16.my-alerts-saving', query: {...Object.fromEntries(myAreas().map(a => ['al_' + a, v[a] ? 'on' : 'off'])), run: '1'}})});
}
function myWrites(params) {
  if (params.get('run') === '1') ST.saveMyAlerts(by().name, myState(params));
  goTo(HOME, {saved: 'mine'});
}

// ---------- low stock and spike alerts ----------
const WHO = [['receiver', 'Stock keepers'], ['manager', 'Branch managers'], ['owner', 'Owner']];
const YES = [{value: 'on', label: 'Yes'}, {value: 'off', label: 'No'}];
const pick = (id, label, value, options) => choiceField({id, label, value, options});
function stockState(params) {
  const r = ST.stockRules(), flag = k => (params.has(k) ? params.get(k) === 'on' : !!r[k]);
  return {when: params.get('when') || r.when, receiver: flag('receiver'), manager: flag('manager'), owner: flag('owner'), stopApps: flag('stopApps')};
}
const asQuery = v => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'boolean' ? (x ? 'on' : 'off') : String(x)]));
function stockPage(ctx, params) {
  const v = stockState(params), may = acts('settings.change'), none = !WHO.some(([k]) => v[k]);
  if (!may) return recordPage(pageHead({back: ALERTS_BACK, title: 'Low stock alerts', lead: 'The owner changes these.'}),
    part('when', 'When', '', factsPanel([['An alert when', v.when === 'out' ? 'A product is out of stock' : 'A product reaches its reorder point'], ['Told', WHO.filter(([k]) => v[k]).map(w => w[1]).join(', ')]])));
  return formShell({back: ALERTS_BACK, title: 'Low stock alerts', lead: 'Each product has its own reorder point, set in Purchasing.',
    cards: formCard('When', `<div class="form-grid">${pick('when', 'Send an alert', v.when, [{value: 'reorder', label: 'At the reorder point'}, {value: 'out', label: 'Only when out of stock'}])}</div>`) +
      formCard('Who is told', `<div class="form-grid">${WHO.map(([k, label]) => pick(k, label, v[k] ? 'on' : 'off', YES)).join('')}</div>`, none ? 'Choose at least one.' : 'In their bell.') +
      formCard('Delivery apps', `<div class="form-grid">${pick('stopApps', 'Stop selling a sold-out product', v.stopApps ? 'on' : 'off', YES)}</div>`),
    main: button({label: 'Save changes', variant: 'primary', route: STOCK_SAVE, query: {...asQuery(v), run: '1'}, disabled: none})});
}
function stockWrites(ctx, params) {
  if (params.get('run') === '1' && acts('settings.change')) ST.saveStockRules(stockState(params), by());
  goTo(HOME, {saved: 'stock'});
}
const FACTORS = [{value: '1.5', label: 'One and a half times the usual'}, {value: '2', label: 'Twice the usual'}, {value: '3', label: 'Three times the usual'}];
const DAYS = ['1', '2', '3', '5'].map(n => ({value: n, label: n === '1' ? '1 day' : `${n} days`}));
const USUAL = ['14', '28', '56'].map(n => ({value: n, label: `The ${n} days before`}));
function spikeState(params) {
  const r = ST.stockRules();
  return {factor: Number(params.get('factor') || r.factor), days: Number(params.get('days') || r.days), usual: Number(params.get('usual') || r.usual)};
}
function spikePage(ctx, params) {
  const v = spikeState(params), back = params.get('from') === 'insights' ? {label: 'Stock intelligence', route: 'f52.queues'} : ALERTS_BACK;
  if (!acts('settings.change')) return recordPage(pageHead({back, title: 'Spike alerts', lead: 'The owner changes these.'}),
    part('spike', 'What counts as a spike', '', factsPanel([['Selling', `${v.factor} times the usual`], ['For at least', `${v.days} days`], ['The usual is', `The ${v.usual} days before`]])));
  return formShell({back, title: 'Spike alerts', lead: 'A product selling much faster than usual shows in Stock intelligence.',
    cards: formCard('What counts as a spike', `<div class="form-grid">${pick('factor', 'Selling at least', String(v.factor), FACTORS)}${pick('days', 'For', String(v.days), DAYS)}${pick('usual', 'The usual is', String(v.usual), USUAL)}</div>`, 'One busy day is not always a spike.'),
    main: button({label: 'Save changes', variant: 'primary', route: SPIKE_SAVE, query: {...asQuery(v), run: '1'}})});
}
function spikeWrites(ctx, params) {
  if (params.get('run') === '1' && acts('settings.change')) ST.saveStockRules(spikeState(params), by());
  goTo(HOME, {saved: 'stock'});
}

// ---------- the home: one part for each thing that can be set ----------
function homePage(ctx) {
  sessionStorage.removeItem(PRODUCT_DRAFT);
  // For every role but the Owner and the Store manager, Settings is their own notifications and signing out.
  if (tabAccess(roleIdOf(), 'settings', 'general') === 'M') return recordPage(pageHead({title: 'Settings', lead: `${by().name} · 18 Oct 2026`}), ...ownParts());
  const b = ST.businessOf(), r = ST.rulesOf(), ev = eventsOf(), places = activeBranches(loadOrg());
  const links = ctx.links.connections, troubled = links.filter(c => c.failed || c.conflicts).length;
  const item = (id, name, text, list, {label = 'View', route, lead = ''}) => part(id, name, text, factsPanel(list), button({label, variant: 'ghost', compact: true, route, lead, aria: `${label} ${name.toLowerCase()}`}));
  const parts = [
    item('business', 'Business details', 'The name, money and time zone.', [['Trading name', b.name], ['Business type', b.type], ['Currency', b.currency], ['Time zone', b.tz], ['Contact email', b.email]], {label: 'Edit', route: 'f22.business-edit', lead: 'pencil'}),
    item('rules', 'Business rules', 'Tax, returns and receipts.', [['VAT rate', `${r.vat}%`], ['Return window', `${r.returnDays} days`], ['VAT number', b.vatNo || 'Not registered']],
      ST.mayChangeRules(ctx.T, by()) ? {label: 'Edit', route: RULES, lead: 'pencil'} : {route: RULES}),
    item('lists', 'Categories, units and expiry', `Your business type, ${b.type}, gave you a starting list. Change it any time.`, [['Categories', `${ST.listsOf().categories.length}`], ['Units', `${ST.listsOf().units.length}`], ['Expiry warnings', 'Set for each category']], {label: 'Edit lists', route: CATEGORIES, lead: 'pencil'}),
    item('alerts', 'Alerts', 'What you are told about, and when.', [['In the bell', alertsOn(r)], ['Low stock', ST.stockRules().when === 'out' ? 'When out of stock' : 'At the reorder point'], ['A spike', `${ST.stockRules().factor} times the usual`]], {route: ALERTS_HOME}),
    item('branches', 'Branches and warehouses', 'The places you operate.', [['Active branches', String(places.filter(x => x.kind === 'Branch').length)], ['Active warehouses', String(places.filter(x => x.kind === 'Warehouse').length)]], {route: 'f23.locations-home'}),
    item('activity', 'Activity history', 'What every module recorded.', [['Events', String(ev.length)], ['Latest', ev.length ? `${dayText(ev[0].on)}, ${ev[0].by}` : 'None yet']], {route: ACTIVITY}),
    item('integrations', 'Connections', 'Other programs, apps and devices.', [['Connections', String(links.length)], ['Need a look', String(troubled)]], {route: 'f60.integrations-home'}),
    item('move', 'Move from another program', 'Bring your products, stock, prices, suppliers and customers.', [['Brings', 'CSV files from your old program']], {label: 'Open', route: 'f60.move'})];
  return recordPage(pageHead({title: 'Settings', lead: `${b.name} · 18 Oct 2026`}), ...parts, ...ownParts());
}

// ---------- alerts: every setting that decides what a person is told ----------
function alertsPage(ctx) {
  const r = ST.rulesOf(), sr = ST.stockRules();
  const item = (id, name, text, list, route, query) => part(id, name, text, factsPanel(list), button({label: acts('settings.change') ? 'Edit' : 'View', variant: 'ghost', compact: true, route, query, lead: acts('settings.change') ? 'pencil' : '', aria: `Edit ${name.toLowerCase()}`}));
  return recordPage(pageHead({back: BACK, title: 'Alerts', lead: acts('settings.change') ? 'For the whole business.' : 'The owner changes these.'}),
    item('bell', 'In the bell', 'An area that is off raises no notification.', ST.ALERT_AREAS.map(a => [a, r.alerts[a] ? 'On' : 'Off']), RULES, {only: 'alerts'}),
    item('stock', 'Low stock', 'Who is told when a product is running out.', [['An alert', sr.when === 'out' ? 'When out of stock' : 'At the reorder point'], ['Told', WHO.filter(([k]) => sr[k]).map(w => w[1]).join(', ')]], STOCK),
    item('spikes', 'Spikes', 'A product selling much faster than usual.', [['A spike is', `${sr.factor} times the usual for ${sr.days} ${sr.days === 1 ? 'day' : 'days'}`]], SPIKE));
}
// ---------- business rules (flow 22) ----------
function rulesState(ctx, params) {
  const cur = ST.rulesOf(), b = ST.businessOf();
  const v = {vat: params.has('vat') ? params.get('vat').trim() : String(cur.vat), returnDays: params.has('days') ? params.get('days').trim() : String(cur.returnDays), footer: params.has('footer') ? params.get('footer') : cur.footer, vatNo: params.has('vatno') ? params.get('vatno').trim() : b.vatNo, alerts: {}};
  for (const a of ST.ALERT_AREAS) v.alerts[a] = params.has('al_' + a) ? params.get('al_' + a) === 'on' : cur.alerts[a];
  return {v, e: ST.rulesProblems(v), cur};
}
// Someone who cannot change the rules reads them.
function rulesView(ctx) {
  const r = ST.rulesOf(), b = ST.businessOf();
  return recordPage(pageHead({back: BACK, title: 'Business rules', lead: ctx.sub}),
    notice({title: 'Only the owner changes the rules', text: 'You can see them here. Sales, Purchasing and the receipt read them.', tone: 'info'}),
    part('tax', 'Tax and receipts', '', factsPanel([['VAT rate', `${r.vat}%`], ['VAT registration number', b.vatNo || 'Not registered'], ['Text at the bottom of the receipt', r.footer || 'None']])),
    part('returns', 'Returns', '', factsPanel([['Return window', `${r.returnDays} days`]])));
}
function rulesPage(ctx, params) {
  if (!ST.mayChangeRules(ctx.T, by())) return rulesView(ctx);
  const only = params.get('only') === 'alerts';
  const st = rulesState(ctx, params), show = params.get('check') === '1' || params.has('vat') || params.has('days');
  const f = (id, label, val, param, err, help) => editable(formField({id, label, value: val, error: show && err ? err : '', helper: help || ''}), id, param);
  const alerts = ST.ALERT_AREAS.map(a => choiceField({id: 'al_' + a, label: `${a} alerts`, value: st.v.alerts[a] ? 'on' : 'off', options: [{value: 'on', label: 'On'}, {value: 'off', label: 'Off'}]})).join('');
  const q = {vat: st.v.vat, days: st.v.returnDays, footer: st.v.footer, vatno: st.v.vatNo, ...Object.fromEntries(ST.ALERT_AREAS.map(a => ['al_' + a, st.v.alerts[a] ? 'on' : 'off'])), n: String((ST.loadSettings().history || []).length), run: '1'};
  const ok = !Object.keys(st.e).length;
  const cards = formCard('Tax and receipts', `<div class="form-grid">${f('f-vat', 'VAT rate (%)', st.v.vat, 'vat', st.e.vat, 'At the till and on purchase orders.')}${f('f-vatno', 'VAT registration number (optional)', st.v.vatNo, 'vatno', st.e.vatNo, 'Printed on the receipt.')}${f('f-footer', 'Text at the bottom of the receipt', st.v.footer, 'footer', st.e.footer)}</div>`) +
    formCard('Returns', `<div class="form-grid">${f('f-days', 'Return window (days)', st.v.returnDays, 'days', st.e.returnDays, 'How long a customer can return a sale.')}</div>`);
  const bell = formCard('In the bell', `<div class="form-grid">${alerts}</div>`, 'Areas set to Off raise no bell notification.');
  return formShell({back: only ? ALERTS_BACK : BACK, title: only ? 'Alerts in the bell' : 'Business rules', lead: ctx.sub, cards: only ? bell : cards,
    main: button({label: 'Save changes', variant: 'primary', route: 'f22.rules-saving', query: {...q, ...(only ? {only: 'alerts'} : {})}, disabled: !ok, title: ok ? '' : 'Fix the fields first'})});
}
function rulesWrites(ctx, params) {
  const st = rulesState(ctx, params);
  if (params.get('run') !== '1' || params.get('n') !== String((ST.loadSettings().history || []).length)) { goTo(RULES, {}); return; }
  const r = ST.saveRules({vat: st.v.vat, returnDays: st.v.returnDays, footer: st.v.footer, vatNo: st.v.vatNo, alerts: st.v.alerts}, by(), ctx.T);
  const only = params.get('only') === 'alerts' ? {only: 'alerts'} : {};
  goTo(r.error ? RULES : only.only ? ALERTS_HOME : HOME, r.error ? {...only, check: '1', vat: st.v.vat, days: st.v.returnDays, footer: st.v.footer, vatno: st.v.vatNo} : {saved: 'rules'});
}

// ---------- activity history (flow 27) ----------
function activityPage(ctx, params) {
  const all = eventsOf(), m = params.get('m') || 'all', p = params.get('p') || 'all', q = params.get('q') || '';
  const people = [...new Set(all.map(e => e.by))].sort();
  // eventsOf gives them newest first.
  const rows = all.map(e => ({
    text: `${e.what} ${e.ref} ${e.by} ${e.module}`, f: {m: e.module, p: e.by},
    cells: [nameCell({title: e.what, sub: e.ref, route: e.route, query: e.query, sr: e.ref}), textCell(e.module), textCell(e.by), textCell(`${dayText(e.on)}${e.at ? `, ${e.at}` : ''}`)]}));
  const filters = filterBar({q, search: 'Search what, person or reference', filters: [
    {id: 'm', label: 'Module', value: m, options: optionsOf('All modules', MODULES)},
    {id: 'p', label: 'Person', value: p, options: optionsOf('Everyone', people)}]});
  const list = pagedTable({label: 'Activity history', cols: [['What happened', 'minmax(0,2.6fr)'], ['Module', 'minmax(0,1fr)'], ['By', 'minmax(0,1.2fr)'], ['When', 'minmax(0,1fr)']],
    rows: shownRows(rows, {q, picked: {m, p}}), page: params.get('page'), noun: ['event', 'events'], empty: all.length ? noMatch(ACTIVITY) : {title: 'Nothing recorded yet', text: 'What each module records shows here.'}});
  return `<div class="list-page">${pageHead({back: BACK, title: 'Activity history', lead: `${all.length} events from every module · read only`})}${filters}${list}</div>`;
}

// ---------- categories, units and the two warnings (the lists the business type started) ----------
const TABS = [['categories', 'Categories', CATEGORIES], ['units', 'Units', UNITS], ['warnings', 'Expiry warnings', ALERTS]];
const listTabs = active => `<div id="sections">${linkTabs({label: 'Your lists', active, items: TABS.map(([key, label, route]) => ({key, label, route}))})}</div>`;
const typeName = () => ST.businessOf().type;
const listLead = () => `${ST.companyName()} · ${typeName()}`;
const days = (early, urgent) => `${early} and ${urgent} ${urgent === 1 ? 'day' : 'days'}`;
const usedBy = (ctx, field, name) => ctx.products.filter(p => p[field] === name);
const fromType = name => (READY[typeName()]?.categories || []).some(c => c[0] === name);
const mayLists = ctx => ST.mayChangeRules(ctx.T, by());

// Reached from the Category box of a product: the back link returns to the product with what was typed.
const PRODUCT_DRAFT = 'grabt.demo.product-draft';
function listBack(params) {
  if (params.get('from') === 'product') sessionStorage.setItem(PRODUCT_DRAFT, JSON.stringify(Object.fromEntries([...params].filter(([k]) => !['state', 'from'].includes(k)))));
  const draft = sessionStorage.getItem(PRODUCT_DRAFT);
  return draft ? {label: 'Add product', route: 'f13.add-a-product', query: JSON.parse(draft)} : BACK;
}
function categoriesPage(ctx, params) {
  const all = ST.listsOf().categories, own = typeName() === 'Custom';
  const rows = all.map(c => {
    const count = usedBy(ctx, 'category', c.name).length, key = c.name.replace(/\W+/g, '-');
    const items = mayLists(ctx) ? [{label: 'Edit', icon: 'pencil', route: CATEGORY, query: {edit: c.name}}, count ? {label: 'Show its products', icon: 'box', route: 'f12.browse-products', query: {category: c.name}} : {label: 'Remove', icon: 'trash', open: `rm-${key}`, danger: true}] : [];
    return {text: c.name, f: {}, cells: [nameCell({title: c.name, ...(mayLists(ctx) ? {route: CATEGORY, query: {edit: c.name}} : {})}),
      ...(own ? [] : [textCell(fromType(c.name) ? typeName() : 'Added by you')]), numCell(String(count)), textCell(days(c.early, c.urgent)), menuCell(`cat-${key}`, `Actions for ${c.name}`, items)]};
  });
  const asks = all.map(c => ask({id: `rm-${c.name.replace(/\W+/g, '-')}`, title: `Remove ${c.name}?`, text: 'No product uses it. You can add it again later.', danger: true,
    yes: {label: 'Remove', route: CATEGORY_REMOVE, query: {name: c.name, run: '1'}}})).join('');
  return `<div class="list-page">${pageHead({back: listBack(params), title: 'Categories', lead: listLead(), mainHtml: mayLists(ctx) ? button({label: 'Add category', variant: 'primary', route: CATEGORY, query: {edit: ''}, lead: 'plus'}) : ''})}${listTabs('categories')}` +
    wide('categories', 'All categories', 'What your products are sorted into.', pagedTable({label: 'Categories', page: params.get('page'), noun: ['category', 'categories'], rows,
      cols: [['Category', 'minmax(0,1.8fr)'], ...(own ? [] : [['Where from', 'minmax(0,1.2fr)']]), ['Products', 'minmax(0,0.7fr)'], ['Warns before', 'minmax(0,1.2fr)'], ['Action', 'var(--rt-control)']]})) + asks + '</div>';
}
function categoryState(params) {
  const old = params.get('edit') || '', row = ST.listsOf().categories.find(c => c.name === old);
  const v = Object.fromEntries([['name', row?.name || ''], ['early', String(row?.early ?? 5)], ['urgent', String(row?.urgent ?? 2)]].map(([k, was]) => [k, params.has('c_' + k) ? params.get('c_' + k) : was]));
  return {old: row ? old : '', row, v, e: ST.categoryProblems(v, row ? old : '')};
}
const textField = (id, param, label, value, error, more = {}) => editable(formField({id, label, value, error, ...more}), id, param);
function categoryPage(ctx, params) {
  if (!mayLists(ctx)) return categoriesPage(ctx, params);
  const st = categoryState(params), used = st.old ? usedBy(ctx, 'category', st.old).length : 0, typed = params.has('c_name');
  const name = used ? formField({id: 'f-c_name', label: 'Name', value: st.v.name, readonly: true, helper: `${used} ${used === 1 ? 'product uses' : 'products use'} this name, so it stays.`})
    : textField('f-c_name', 'c_name', 'Name', st.v.name, typed ? st.e.name || '' : '', {helper: 'Staff and customers see this name.'});
  const cards = formCard('The category', `<div class="form-grid">${name}</div>`) +
    formCard('Expiry warnings', `<div class="form-grid">${textField('f-c_early', 'c_early', 'Early warning, days before', st.v.early, st.e.early || '', {helper: 'The batch shows Expiring.'})}${textField('f-c_urgent', 'c_urgent', 'Urgent warning, days before', st.v.urgent, st.e.urgent || '', {helper: 'The batch shows Urgent.'})}</div>`, 'Two warnings before a batch reaches its date.');
  return formShell({back: {label: 'Categories', route: CATEGORIES}, title: st.old ? 'Edit category' : 'Add category', lead: st.old || `It is added to your ${typeName() === 'Custom' ? 'own' : typeName()} list.`, cards,
    main: button({label: 'Save category', variant: 'primary', route: CATEGORY_SAVE, query: {edit: st.old, c_name: st.v.name, c_early: st.v.early, c_urgent: st.v.urgent, run: '1'}, disabled: !!Object.keys(st.e).length})});
}
function categoryWrites(ctx, params) {
  const st = categoryState(params);
  if (params.get('run') !== '1') return goTo(CATEGORIES, {});
  const r = ST.saveCategory(st.old, st.v, by(), ctx.T);
  goTo(CATEGORIES, r.error ? {} : {saved: 'category'});
}
function categoryRemove(ctx, params) {
  const name = params.get('name');
  if (params.get('run') !== '1' || usedBy(ctx, 'category', name).length) return goTo(CATEGORIES, {});
  const r = ST.removeCategory(name, by(), ctx.T);
  goTo(CATEGORIES, r.error ? {} : {saved: 'removed'});
}

function unitsPage(ctx, params) {
  const all = ST.listsOf().units;
  const rows = all.map(u => {
    const used = usedBy(ctx, 'unit', u), key = u.replace(/\W+/g, '-');
    const items = !mayLists(ctx) ? [] : used.length ? [{label: 'Show its products', icon: 'box', route: 'f12.browse-products', query: {q: ''}}] : [{label: 'Rename', icon: 'pencil', route: UNIT, query: {edit: u}}, {label: 'Remove', icon: 'trash', open: `rmu-${key}`, danger: true}];
    return {text: u, f: {}, cells: [nameCell({title: u}), textCell(used.length ? used.slice(0, 2).map(p => p.name).join(', ') + (used.length > 2 ? ` and ${used.length - 2} more` : '') : 'No product yet'), numCell(String(used.length)), menuCell(`unit-${key}`, `Actions for ${u}`, items)]};
  });
  const asks = all.map(u => ask({id: `rmu-${u.replace(/\W+/g, '-')}`, title: `Remove ${u}?`, text: 'No product uses it. You can add it again later.', danger: true,
    yes: {label: 'Remove', route: UNIT_REMOVE, query: {name: u, run: '1'}}})).join('');
  return `<div class="list-page">${pageHead({back: BACK, title: 'Units', lead: listLead(), mainHtml: mayLists(ctx) ? button({label: 'Add unit', variant: 'primary', route: UNIT, query: {edit: ''}, lead: 'plus'}) : ''})}${listTabs('units')}` +
    wide('units', 'All units', 'What a product is counted and sold in.', pagedTable({label: 'Units', page: params.get('page'), noun: ['unit', 'units'], rows, cols: [['Unit', 'minmax(0,1fr)'], ['Used by', 'minmax(0,2fr)'], ['Products', 'minmax(0,0.7fr)'], ['Action', 'var(--rt-control)']]})) + asks + '</div>';
}
function unitState(params) {
  const old = ST.listsOf().units.includes(params.get('edit')) ? params.get('edit') : '';
  const name = params.has('u_name') ? params.get('u_name') : old;
  return {old, name, error: ST.unitProblems(name, old)};
}
function unitPage(ctx, params) {
  if (!mayLists(ctx)) return unitsPage(ctx, params);
  const st = unitState(params);
  const cards = formCard('The unit', `<div class="form-grid">${textField('f-u_name', 'u_name', 'Name', st.name, params.has('u_name') ? st.error : '', {helper: 'Shown after the number, as in “Sachet of 10”.'})}</div>`, 'How a product is sold.');
  return formShell({back: {label: 'Units', route: UNITS}, title: st.old ? 'Rename unit' : 'Add unit', lead: st.old || `It is added to your ${typeName() === 'Custom' ? 'own' : typeName()} list.`, cards,
    main: button({label: 'Save unit', variant: 'primary', route: UNIT_SAVE, query: {edit: st.old, u_name: st.name, run: '1'}, disabled: !!st.error})});
}
function unitWrites(ctx, params) {
  const st = unitState(params);
  if (params.get('run') !== '1') return goTo(UNITS, {});
  const r = ST.saveUnit(st.old, st.name, by(), ctx.T);
  goTo(UNITS, r.error ? {} : {saved: 'unit'});
}
function unitRemove(ctx, params) {
  const name = params.get('name');
  if (params.get('run') !== '1' || usedBy(ctx, 'unit', name).length) return goTo(UNITS, {});
  const r = ST.removeUnit(name, by(), ctx.T);
  goTo(UNITS, r.error ? {} : {saved: 'removed'});
}

function warningsPage(ctx) {
  const rows = ST.listsOf().categories.map(c => [c.name, `${c.early} and ${c.urgent} ${c.urgent === 1 ? 'day' : 'days'} before`]);
  return recordPage(pageHead({back: BACK, title: 'Expiry warnings', lead: listLead()}), listTabs('warnings'),
    part('days', 'Two warnings', 'A batch shows Expiring from the early day, then Urgent from the urgent day, in Inventory, Home and notifications.', factsPanel(rows),
      button({label: 'Edit in Categories', variant: 'ghost', compact: true, route: CATEGORIES, lead: 'pencil'})));
}

function render({route, found, params}) {
  return Promise.all([loadCtx(), loadStores(), loadJson('catalog.json'), loadJson('integrations.json')]).then(([ctx, [pricing, demo], cat, links]) => {
    Object.assign(ctx, {demo, links, sub: `${ctx.branch} · 18 Oct 2026`});
    ctx.products = catalogOf(pricing, cat.products).map(x => applyStored(pricing, x));
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (route === 'f22.rules-saving') return rulesWrites(ctx, params);
    const writes = {[CATEGORY_SAVE]: categoryWrites, [CATEGORY_REMOVE]: categoryRemove, [UNIT_SAVE]: unitWrites, [UNIT_REMOVE]: unitRemove, [STOCK_SAVE]: stockWrites, [SPIKE_SAVE]: spikeWrites};
    if (writes[route]) return writes[route](ctx, params);
    if (route === 'f16.my-alerts-saving') return myWrites(params);
    const pages = {[HOME]: homePage, [ALERTS_HOME]: alertsPage, [MINE]: myPage, [RULES]: rulesPage, [ALERTS]: warningsPage, [CATEGORIES]: categoriesPage, [CATEGORY]: categoryPage, [UNITS]: unitsPage, [UNIT]: unitPage, [ACTIVITY]: activityPage, [STOCK]: stockPage, [SPIKE]: spikePage};
    showMain((pages[route] || homePage)(ctx, params));
    setToast(TOASTS[params.get('saved')] || TOASTS[found.state.view.toast] || '');
    ready();
  });
}
mount({defaultRoute: HOME, render});
