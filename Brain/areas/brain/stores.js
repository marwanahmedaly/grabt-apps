// Stores: the list (sample system/look/?s=sales: tabs, figures, search and filters, table) and one store's page (sample ?s=batch&b=YOG-018:
// one back link, the status line, one orange button, the three dots, then the parts one under the other).
import {esc, button, notice} from '../../components/ui.js';
import {nameCell, figures, part, panel, wide, moreMenu, photo} from '../../components/retail-parts.js';
import {textCell, numCell, statusCell, menuCell, factsPanel, historyTable, pagedTable, recordHead, recordPage, missingPage} from '../../components/list-parts.js';
import * as B from '../../components/brain-data.js';
import {READY} from '../../components/business-types.js';
import {pageHead} from '../../components/retail-parts.js';
import {grabtMoves, grabtRank} from '../../components/grabt-link.js';
import {rankIn, MIN_VOTES} from '../../components/rank.js';
import {head, section, tabRow, listOf, mainButton, textLink, confirmWindow, toForm, cannot} from './frame.js';

// The same place the store sees. For a store whose app has not worked it out, the ratings Grabt holds are used.
const rankText = s => {
  if (s.id === B.ERP_STORE && grabtRank()) return `${grabtRank().pos} of ${grabtRank().of} in ${grabtRank().city}`;
  const scores = B.ratingsOf(s.id), stars = scores.reduce((n, r) => n + r.stars, 0);
  const r = rankIn(s.type, s.city, {average: scores.length ? (stars / scores.length).toFixed(1) : 0, count: scores.length});
  return r.pos ? `${r.text} in ${s.city}` : `${r.text}, ${scores.length} of ${MIN_VOTES} ratings`;
};
const TABS = {all: () => true, trial: s => B.statusOf(s) === 'trial', paying: s => ['active', 'owes', 'failed'].includes(B.statusOf(s)), owes: s => B.owedBy(s) > 0, closed: s => ['closed', 'suspended'].includes(B.statusOf(s))};
export const balanceText = s => { const n = B.balanceOf(s.id); return n > 0 ? `We owe ${B.money(n, s.country)}` : n < 0 || s.plan.due ? `Owes ${B.money(B.owedBy(s), s.country)}` : 'Nothing owed'; };

export function storesPage(params) {
  const tab = TABS[params.get('tab')] ? params.get('tab') : 'all', all = B.stores(), mine = all.filter(TABS[tab]);
  const rows = mine.map(s => ({
    text: `${s.name} ${s.city} ${s.owner} ${s.id}`,
    f: {st: B.statusOf(s), pays: s.plan.model || 'none', kind: s.type},
    cells: [nameCell({title: s.name, sub: `${s.type} · ${s.city}`, route: 'b.store', query: {id: s.id}}), textCell(B.paysText(s)), textCell(balanceText(s)),
      textCell(B.lastOrderOf(s.id) ? B.day(B.lastOrderOf(s.id)) : 'No order yet'), statusCell(B.STORE_STATUS[B.statusOf(s)])],
  }));
  const owing = all.filter(s => B.owedBy(s) > 0);
  const sum = figures('Stores in short', [
    {name: 'Stores', value: String(all.length), note: B.plural(all.reduce((n, s) => n + s.branches.length, 0), 'branch', 'branches')},
    {name: 'In a trial', value: String(all.filter(TABS.trial).length), route: 'b.stores', query: {tab: 'trial'}},
    {name: 'Paying', value: String(all.filter(TABS.paying).length), route: 'b.stores', query: {tab: 'paying'}},
    {name: 'Owe Grabt', value: String(owing.length), route: 'b.stores', query: {tab: 'owes'}},
  ]);
  const main = B.may('store.edit') ? mainButton('Add store', 'b.form', {f: 'store'}, 'plus') : '';
  return section(head('Stores', {main, menu: [{label: 'Business types', icon: 'store', route: 'b.types'}]}) +
    tabRow('Store sections', 'b.stores', [['all', 'All', 0], ['trial', 'Trial', 0], ['paying', 'Paying', 0], ['owes', 'Owes', owing.length], ['closed', 'Closed', 0]], tab) + sum +
    listOf({params, route: 'b.stores', query: {tab}, label: 'Stores', search: 'Search store, city or owner', noun: ['store', 'stores'],
      filters: [{id: 'kind', label: 'Type', all: 'All types', options: B.TYPES}, ...(tab === 'all' ? [{id: 'st', label: 'Status', all: 'All statuses', options: Object.entries(B.STORE_STATUS).map(([k, v]) => [k, v[1]])}] : []), {id: 'pays', label: 'Pays by', all: 'All ways of paying', options: [['year', 'Yearly fee and commission'], ['none', 'Not paid yet']]}],
      cols: [['Store', 'minmax(0,1.6fr)'], ['Pays by', 'minmax(0,1.4fr)'], ['Balance', 'minmax(0,1.3fr)'], ['Last order', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows, empty: {title: 'No store here', text: 'Stores show here as they sign up.', lead: 'store'}}) + movingPart(all, params));
}
// Stores moving fully to Grabt from another program, and where each one is stuck (owner, 13 Dec 2026).
const MOVE_STAGE = {started: ['info', 'Bringing files'], stuck: ['warning', 'Rows to fix'], finished: ['success', 'Moved'], undone: ['neutral', 'Undone']};
function movingPart(all, params) {
  const seeded = [['started', 'Titan', 2, 0], ['stuck', 'B-Connect', 4, 37], ['finished', 'Titan', 5, 0], ['undone', 'Another program', 1, 0]];
  const list = seeded.map(([status, source, files, problems], i) => ({s: all[i + 1], status, source, files, problems})).filter(x => x.s);
  const live = grabtMoves()[0];
  if (live && live.status !== 'none' && all[0]) list.unshift({s: all[0], ...live, status: live.status === 'started' && live.problems ? 'stuck' : live.status});
  return wide('moving', 'Moving from another program', 'Where each store is, so we can help.', pagedTable({label: 'Moves', page: params.get('mp'), param: 'mp', noun: ['store', 'stores'],
    cols: [['Store', 'minmax(0,1.6fr)'], ['From', 'minmax(0,1fr)'], ['Files', 'minmax(0,0.6fr)'], ['Rows to fix', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,0.9fr)']],
    rows: list.map(x => ({cells: [nameCell({title: x.s.name, sub: x.s.city, route: 'b.store', query: {id: x.s.id}}), textCell(x.source), numCell(String(x.files)), numCell(String(x.problems)), statusCell(MOVE_STAGE[x.status])]})), empty: {title: 'Nobody is moving', text: ''}}));
}

// What must be known about this store, the most urgent first. One notice on a page.
function storeNotice(s) {
  const st = B.statusOf(s), go = (label, route, query) => button({label, route, query});
  if (st === 'suspended') return notice({tone: 'danger', title: `Suspended on ${B.day(s.suspended.on)} by ${s.suspended.by}`, text: s.suspended.reason});
  if (st === 'closed') return notice({tone: 'warning', title: s.plan.status === 'closed' ? 'Closed: the yearly fee was not paid' : 'Closed: the trial ended unpaid', text: s.plan.status === 'closed' ? 'It opens again as soon as the payment arrives.' : 'It opens again when the yearly fee is paid, or if the trial is extended.', action: s.plan.due && B.may('money.pay') ? go('Record payment', 'b.form', {f: 'payment', id: s.id}) : ''});
  if (st === 'failed') return notice({tone: 'danger', title: 'The yearly fee was not paid', text: `Grabt closes this store on ${B.day(B.addDays(s.plan.due.on, B.load().settings[s.country].grace))} if it is not paid.`, action: B.may('money.pay') ? go('Record payment', 'b.form', {f: 'payment', id: s.id}) : ''});
  if (st === 'owes') return notice({tone: 'warning', title: `Owes ${B.money(B.owedBy(s), s.country)}`, text: 'Commission on cash orders is not paid yet.', action: B.may('money.pay') ? go('Record payment', 'b.form', {f: 'payment', id: s.id}) : ''});
  if (st === 'trial') return notice({title: `Trial ends on ${B.day(s.plan.trialEnds)}`, text: 'The yearly fee is due when the trial ends.'});
  return '';
}

export function storePage(params) {
  const s = B.storeOf(params.get('id'));
  if (!s) return missingPage({label: 'Stores', route: 'b.stores'}, 'Store not found', 'Open it from Stores.');
  const st = B.statusOf(s), here = s.id === B.ERP_STORE, owed = B.owedBy(s), edit = B.may('store.edit'), money = B.may('money.pay');
  const menu = [
    here && {label: 'See it as a shopper', icon: 'store', route: 'b.store', query: {id: s.id, do: 'shopper'}},
    edit && {label: 'Edit details', icon: 'pencil', ...toForm('details', {id: s.id})},
    edit && {label: 'Change business type', icon: 'store', ...toForm('type', {id: s.id})},
    edit && {label: 'Add branch or warehouse', icon: 'plus', ...toForm('branch', {id: s.id})},
    edit && {label: 'Invite person', icon: 'send', ...toForm('person', {id: s.id})},
    B.may('settings.edit') && {label: 'Set commission', icon: 'percent', ...toForm('commission', {id: s.id})},
    edit && ['trial', 'closed'].includes(st) && !s.plan.model && {label: 'Extend the trial', icon: 'calendar', ...toForm('trial', {id: s.id})},
    money && owed > 0 && {label: 'Record payment', icon: 'cash', ...toForm('payment', {id: s.id})},
    money && owed > 0 && {label: 'Send a reminder', icon: 'send', route: 'b.store', query: {id: s.id, do: 'remind'}},
    money && !here && {label: 'Correct the balance', icon: 'pencil', ...toForm('balance', {id: s.id})},
    edit && {label: 'Add note', icon: 'file', ...toForm('note', {id: s.id})},
    B.may('store.suspend') && !s.suspended && {label: 'Suspend store', icon: 'pause', ...toForm('suspend', {id: s.id}), danger: true},
  ];
  const mayEnter = B.may('store.enter');
  const main = s.suspended ? (B.may('store.suspend') ? button({label: 'Reopen store', variant: 'primary', route: 'b.store', query: {id: s.id, do: 'reopen'}}) : '')
    : !mayEnter ? '' : here ? mainButton('Open their store', 'b.form', {f: 'enter', id: s.id}, 'store')
      : `<button type="button" class="btn btn-primary" data-dialog-open="only-sample">Open their store</button>`;
  const top = recordHead({back: {label: 'Stores', route: 'b.stores'}, title: s.name, state: B.STORE_STATUS[st], line: `${s.type} · ${s.city}, ${B.COUNTRIES[s.country].name} · ${s.id}`, mainHtml: main, menuHtml: moreMenu('page-more', 'Store actions', menu)});

  const withUs = B.grabtOrders().filter(o => o.store === s.id && ['toassign', 'assigned', 'road', 'failed'].includes(o.status)).length;
  const about = part('about', 'About', 'Who runs it and how it delivers.', factsPanel([['Owner', s.owner], ['Email', s.email], ['Joined', B.day(s.joined)], ['Rank in its area', rankText(s)], ['Delivery by', `${s.drivers === 'own' ? 'The store’s own drivers' : 'Grabt delivery'}${s.drivers === 'own' && withUs ? ` · ${B.plural(withUs, 'order')} still with Grabt` : ''}`], ['Products', s.products.toLocaleString('en-US')], ['Country', B.COUNTRIES[s.country].name]]));
  const lists = B.listsFor(s);
  const theirs = part('lists', 'Categories and units', lists.done ? 'What this store works with. The type only gave the start.' : 'Their setup is not finished, so they use the Market lists.', factsPanel([
    ['Business type', s.type],
    ['Categories', `${lists.categories.length} · ${lists.categories.slice(0, 3).map(c => c[0]).join(', ')}${lists.categories.length > 3 ? ` and ${lists.categories.length - 3} more` : ''}`],
    ['Units', `${lists.units.length} · ${lists.units.slice(0, 3).join(', ')}${lists.units.length > 3 ? ` and ${lists.units.length - 3} more` : ''}`],
    ['Warns before', lists.categories.slice(0, 3).map(([n, e, u]) => `${n}: ${e} and ${u} ${u === 1 ? 'day' : 'days'}`).join(' · ')],
  ]));
  const pays = part('pays', 'Plan and balance', 'One plan and one balance for the whole business.', factsPanel([
    ['Pays by', B.paysText(s)],
    ['Yearly fee', `${B.money(B.billOf(s).total, s.country)} a year`],
    ['Branches and warehouses', `${B.billOf(s).places} × ${B.money(B.billOf(s).perPlace, s.country)}`],
    ['Users', `${B.billOf(s).users} · ${B.billOf(s).included} included`],
    ['Extra users', `${B.billOf(s).extra} × ${B.money(B.billOf(s).perUser, s.country)}`],
    ['Commission', `${B.rateOf(s.id)} of marketplace sales${s.commission ? ' · custom deal' : ', by how much each product is discounted'}`],
    s.plan.model === 'year' ? ['Renews', B.day(s.plan.renews)] : ['Trial ends', B.day(s.plan.trialEnds)],
    ['Balance', balanceText(s)],
    B.heldOf(s.id) > 0 ? ['Held by the bank', `${B.money(B.heldOf(s.id), s.country)} of it`] : null,
    ['Payout account', s.account ? `${s.account.method} ending ${s.account.last4}` : 'Not added yet'],
    s.account ? ['Account changed', B.accountChanged(s) ? `${B.day(s.account.changedOn)} · recently` : B.day(s.account.changedOn)] : null,
  ]));
  const apps = B.appsOf(s.id);
  const tools = part('tools', 'Delivery apps and messages', 'The other apps it sells on, and the credits it buys from Grabt.', factsPanel([...(apps.length ? apps.map(([name, st_]) => [name, B.APP_STATE[st_][1]]) : [['Delivery apps', 'None connected']]), ['Message credits left', B.creditsOf(s.id).toLocaleString('en-US')]]));
  const moves = B.ledgerOf(s.id);
  const movements = moves.length ? wide('movements', 'Money movements', 'Above zero Grabt owes the store; below zero the store owes Grabt.', pagedTable({label: 'Money movements', page: params.get('mp'), param: 'mp', noun: ['movement', 'movements'],
    cols: [['What', 'minmax(0,2.4fr)'], ['Day', 'minmax(0,1fr)'], ['Amount', 'minmax(0,1fr)']], rows: moves.map(l => ({cells: [textCell(l.what, l.ref), textCell(B.day(l.on)), numCell(B.money(l.amount, s.country))]}))})) : '';
  const branches = wide('branches', 'Branches and warehouses', '', pagedTable({label: 'Branches', page: params.get('bp'), param: 'bp', noun: ['place', 'places'],
    cols: [['Name', 'minmax(0,2fr)'], ['City', 'minmax(0,1fr)'], ['Kind', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
    rows: s.branches.map((b, i) => ({cells: [textCell(b.name), textCell(b.city), textCell(b.kind), statusCell(b.status === 'open' ? ['success', 'Open'] : ['neutral', 'Closed']),
      menuCell(`branch-${i}`, `Actions for ${b.name}`, edit && !here ? [{label: b.status === 'open' ? 'Close branch' : 'Open branch', icon: b.status === 'open' ? 'pause' : 'check', route: 'b.store', query: {id: s.id, do: 'branch', name: b.name, to: b.status === 'open' ? 'closed' : 'open'}}] : [])]}))}));
  const team = wide('team', 'People', 'Passwords are never shown to Grabt.', pagedTable({label: 'People', page: params.get('tp'), param: 'tp', noun: ['person', 'people'],
    cols: [['Name', 'minmax(0,2fr)'], ['Role', 'minmax(0,1.4fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
    rows: s.team.map((p, i) => ({cells: [textCell(p.name), textCell(p.role), statusCell(p.status === 'active' ? ['success', 'Active'] : p.status === 'invited' ? ['neutral', 'Invited'] : ['neutral', 'Inactive']),
      menuCell(`person-${i}`, `Actions for ${p.name}`, !edit || here || p.role === 'Owner' && p.status === 'active' ? [] : p.status === 'invited' ? [{label: 'Send invitation again', icon: 'send', route: 'b.store', query: {id: s.id, do: 'person', name: p.name, to: 'again'}}]
        : [{label: p.status === 'active' ? 'Remove access' : 'Give access back', icon: p.status === 'active' ? 'x' : 'undo', route: 'b.store', query: {id: s.id, do: 'person', name: p.name, to: p.status === 'active' ? 'inactive' : 'active'}}])]}))}));
  const listings = B.listings().filter(l => l.store === s.id);
  const market = listings.length && B.areas().includes('market') ? wide('listings', 'On the Marketplace', '', pagedTable({label: 'Listings', page: params.get('lp'), param: 'lp', noun: ['listing', 'listings'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Price', 'minmax(0,1fr)'], ['Left', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,0.9fr)']],
    rows: listings.map(l => ({cells: [nameCell({title: l.product, sub: l.branch, image: l.image, route: 'b.listing', query: {id: l.id}}), textCell(B.money(l.price, s.country)), numCell(l.qty), statusCell(LISTING[l.status])]}))})) : '';
  const notes = s.notes.length ? wide('notes', 'Notes', 'Only Grabt sees these.', pagedTable({label: 'Notes', page: params.get('np'), param: 'np', noun: ['note', 'notes'], cols: [['Note', 'minmax(0,3fr)'], ['Day', 'minmax(0,1fr)'], ['By', 'minmax(0,1fr)']], rows: s.notes.map(n => ({cells: [textCell(n.text), textCell(B.day(n.on)), textCell(n.by)]}))})) : '';
  const history = historyTable(B.activityOf(s.id).map(a => ({what: a.what, note: a.reason, when: a.on, by: a.by})), {title: 'What Grabt did', text: 'Every change, with who made it and why.', page: params.get('hp'), units: false});
  const only = confirmWindow('only-sample', `Open ${s.name}?`, 'In this prototype, only Al Noor Markets has its own store screens.', ['View Al Noor Markets', 'b.store', {id: B.ERP_STORE}]);
  return recordPage(top, edit ? '' : cannot('store.edit'), storeNotice(s), about, theirs, pays, tools, movements, branches, team, market, notes, history) + only;
}
export const LISTING = {showing: ['success', 'Showing'], paused: ['warning', 'Paused'], soldout: ['success', 'Sold out'], removed: ['neutral', 'Withdrawn']};

/* ---------- business types (12 Dec 2026): what each gives a new store, and what Custom businesses chose ---------- */
const warns = (early, urgent) => `${early} and ${urgent} ${urgent === 1 ? 'day' : 'days'}`;

export function typesPage(params) {
  const all = B.stores(), count = t => all.filter(s => s.type === t).length;
  const rows = B.TYPES.map(t => { const ready = READY[t];
    return {text: t, f: {}, cells: [nameCell({title: t, route: t === 'Custom' ? 'b.types-custom' : 'b.type', query: t === 'Custom' ? {} : {t}}),
      textCell(ready ? `${ready.categories.length} ready` : 'Their own'), textCell(ready ? `${ready.units.length} ready` : 'Their own'), textCell(ready ? warns(ready.categories[0][1], ready.categories[0][2]) : 'Their own'), numCell(String(count(t)))]}; });
  return section(pageHead({back: {label: 'Stores', route: 'b.stores'}, title: 'Business types', lead: 'What each type gives a new store'}) +
    pagedTable({label: 'Types', page: params.get('page'), noun: ['type', 'types'], rows, cols: [['Type', 'minmax(0,1.4fr)'], ['Categories', 'minmax(0,1fr)'], ['Units', 'minmax(0,1fr)'], ['Warns before', 'minmax(0,1.2fr)'], ['Stores', 'minmax(0,0.7fr)']], empty: {title: 'No type', text: '', lead: 'store'}}));
}
export function typePage(params) {
  const t = READY[params.get('t')] ? params.get('t') : 'Market', ready = READY[t];
  return section(pageHead({back: {label: 'Business types', route: 'b.types'}, title: t, lead: 'A ready list. A new store starts with a copy and can change its own.'}) +
    wide('cats', 'Categories', 'With the two expiry warnings of each.', pagedTable({label: 'Categories', page: params.get('page'), noun: ['category', 'categories'], cols: [['Category', 'minmax(0,1.6fr)'], ['Warns before', 'minmax(0,1fr)']],
      rows: ready.categories.map(([n, e, u]) => ({text: n, f: {}, cells: [nameCell({title: n}), textCell(warns(e, u))]})), empty: {title: 'No category', text: '', lead: 'store'}})) +
    part('units', 'Units', 'How products are sold and counted.', factsPanel([['Units', ready.units.join(', ')]])));
}
export function customTypesPage(params) {
  const custom = B.stores().filter(s => s.type === 'Custom').map(s => ({s, l: B.listsFor(s)}));
  const done = custom.filter(x => x.l.done), used = new Map();
  done.forEach(({s, l}) => l.categories.forEach(([name]) => used.set(name, [...(used.get(name) || []), s])));
  const rows = [...used].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).map(([name, who]) => ({text: name, f: {}, cells: [nameCell({title: name}), textCell(who.map(s => s.name).join(', ')), numCell(String(who.length))]}));
  return section(pageHead({back: {label: 'Business types', route: 'b.types'}, title: 'Custom businesses', lead: 'What they chose at setup'}) +
    figures('Custom businesses', [{name: 'Custom businesses', value: String(custom.length), note: `of ${B.stores().length} stores`}, {name: 'Setup finished', value: String(done.length), note: `${custom.length - done.length} skipped it`}, {name: 'Sell by weight', value: String(done.filter(x => x.l.units.includes('Kilogram')).length), note: `of ${custom.length}`}]) +
    wide('added', 'Categories they use', 'A category that many businesses share is a sign for the next ready type.',
      pagedTable({label: 'Categories they use', page: params.get('page'), noun: ['category', 'categories'], rows, cols: [['Category', 'minmax(0,1fr)'], ['Businesses', 'minmax(0,2fr)'], ['How many', 'minmax(0,0.6fr)']], empty: {title: 'No category yet', text: '', lead: 'store'}})));
}
