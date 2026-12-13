// Delivery, the dispatcher's area: flow 68 (roles plan section 9, step 11; samples system/look/ deliver-assign, deliver-road and deliver-drivers).
// To assign lists picked orders with no driver, from Marketplace and Sales alike; one or several are given to a driver. On the road lists what is
// assigned, on the way or failed (a finished one is found with the status filter); after a failed try the dispatcher confirms the goods came back.
// Drivers shows who can take deliveries today. The dispatcher's backup steps are in dispatch-steps.js, the driver's screens in driver.js and the
// cash from deliveries in cash.js. Every change is checked again when it is saved.
import {grabtDrives} from '../../components/grabt-link.js';
import {mount, goTo, setParam} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {button, dialog, emptyBlock, notice, toast} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {pageHead, moreMenu, nameCell, tickCell, choiceCards, icon} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell} from '../../components/list-parts.js';
import {sectionNav} from '../../components/section-nav.js';
import {loadJson} from '../../components/data.js';
import {loadDemo, CURRENT_USER, showDate} from '../../components/demo-data.js';
import {loadSales, orderOf, isDelivery, isMarketOrder, deliveryLate, orderStage, toAssignOrders, onRoadOrders, driverDay, DRIVER_TODAY, assignDeliveries, assignProblem, goodsBack, MAX_ATTEMPTS, openOrders, withGrabt, canDispatch} from '../../components/sales-data.js';
import {acts, mayOpen} from '../../components/access.js';
import {money, n1, actor, areaOf, collect, promised, dayNote, orderLink, say} from './bits.js';
import {DRIVER_PAGES, DRIVER_TOASTS, driverSave, driverStart} from './driver.js';
import {STEP_PAGES, STEP_TOASTS, stepSave, reassignWindow, reassignSave} from './dispatch-steps.js';
import {officeTab, handPage, handSave, backPage, backSave, officeToast} from './office.js';
import {cashParts, receivePage, followCount, cashSave, cashToast, blindCount} from './cash.js';

let built = '';
function frame(ctx, route) {
  if (built === CURRENT_USER.name && document.getElementById('content')) return;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + ctx.cat.branch, user: CURRENT_USER.role, who: CURRENT_USER.name, content: '<div id="content"></div><div id="toast-slot"></div>'});
  bindShell();
  built = CURRENT_USER.name;
}
const page = (ctx, tab, body, main = '') => `<div class="list-page">${pageHead({title: 'Delivery', lead: `${ctx.cat.branch} · 18 Oct 2026`, mainHtml: main,
  menuHtml: moreMenu('page-more', 'Delivery actions', [{label: 'Print this page', icon: 'printer', print: true}])})}<div id="sections">${sectionNav('delivery', tab)}</div>${body}</div>`;

// The order page, when the role may open it: a dispatcher works from this list and does not open the sales or marketplace order.
const link = o => (mayOpen('f62.order-view', {order: o.id}) ? orderLink(o) : {title: o.id, sub: orderLink(o).sub});
const cancelItem = o => (acts('delivery.record') && o.delivery.state !== 'out' ? {label: 'Cancel order', icon: 'x', route: 'f68.road-cancel', query: {order: o.id}, danger: true} : null);
// What the dispatcher may do with a delivery that has a driver, by where it stands.
function roadActions(o) {
  if (o.status !== 'open') return [];
  const state = o.delivery.state, record = acts('delivery.record'), assign = acts('delivery.assign'), failed = state === 'failed';
  return [
    record && failed && !o.delivery.goodsBack ? {label: 'Goods are back', icon: 'check', route: 'f68.road-back', query: {order: o.id, run: '1'}} : null,
    record && state === 'out' ? {label: 'Record the result', icon: 'pencil', route: 'f68.road-record', query: {order: o.id}} : null,
    assign && ['assigned', 'out'].includes(state) ? {label: 'Give to another driver', icon: 'move', set: `move=${o.id}`} : null,
    assign && failed && o.delivery.attempts.length < MAX_ATTEMPTS ? {label: 'New time', icon: 'calendar', route: 'f68.road-time', query: {order: o.id}} : null,
    cancelItem(o),
  ];
}

// ---------- to assign ----------
function assignPage(ctx, params) {
  const S = ctx.S, can = acts('delivery.assign'), q = params.get('q') || '', from = params.get('from') || 'all';
  const orders = toAssignOrders(S).sort((a, b) => (deliveryLate(S, b) ? 1 : 0) - (deliveryLate(S, a) ? 1 : 0) || a.id.localeCompare(b.id));
  const rows = orders.map(o => {
    const late = deliveryLate(S, o), back = o.delivery.unassigned;
    return {text: `${o.id} ${areaOf(o.delivery.address)} ${o.who}`, f: {from: isMarketOrder(o) ? 'Marketplace' : 'Sales'}, cells: [
      ...(can ? [tickCell(o.id, `Choose ${o.id}`)] : []), nameCell(link(o)),
      textCell(areaOf(o.delivery.address), back ? `Back from ${back.driver}: ${back.why.toLowerCase()}` : ''), textCell(promised(o), dayNote(o)), numCell(collect(ctx.demo, o)),
      statusCell(late ? ['danger', 'Late'] : orderStage(o).slice(0, 2)),
      menuCell(`o-${o.id}`, `Actions for ${o.id}`, [can ? {label: 'Assign driver', icon: 'scooter', set: `one=${o.id}`} : null, cancelItem(o)])]};
  });
  const bar = filterBar({q, search: 'Search order or area', filters: [{id: 'from', label: 'Source', value: from, options: optionsOf('All sources', ['Marketplace', 'Sales'])}]});
  const body = orders.length ? bar + pagedTable({label: 'Orders to assign', page: params.get('page'), noun: ['order', 'orders'], empty: noMatch('f68.assign'),
    cols: [...(can ? [['Choose', 'var(--rt-control-s)']] : []), ['Order', 'minmax(0,1.5fr)'], ['Area', 'minmax(0,1.4fr)'], ['Promised', 'minmax(0,1.1fr)'], ['To collect', 'minmax(0,0.8fr)'], ['Status', 'minmax(0,0.8fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {from}})})
    : emptyBlock({title: 'Nothing to assign', text: 'An order shows here when every unit is picked and it has no driver.', lead: 'scooter'});
  return page(ctx, 'assign', grabtPart(S) + body + (can && orders.length ? driverWindow(ctx) : ''), can && orders.length ? `<button class="btn btn-primary" type="button" data-assign-open>${icon('scooter')}<span>Assign driver</span></button>` : '');
}
// While Grabt delivers marketplace orders: what it has of this store's, with each one's status.
function grabtPart(S) {
  const theirs = openOrders(S).filter(withGrabt);
  if (!grabtDrives() && !theirs.length) return '';
  return notice({title: 'Grabt delivery brings your marketplace orders', text: `${theirs.length ? `${n1(theirs.length, 'order is', 'orders are')} with Grabt delivery.` : 'None is open now.'} See Grabt delivery.`, tone: 'info'});
}
// The window that asks who takes the chosen orders. A driver on leave is shown with the reason and cannot be chosen.
function driverWindow(ctx) {
  const why = d => (d.today === 'leave' ? 'On leave today, so cannot be chosen.' : `${d.today === 'in' ? 'Checked in' : 'Not checked in yet. Can still be chosen.'}${d.today === 'in' ? ` · ${n1(d.left, 'stop', 'stops')} left` : ''}`);
  return dialog({id: 'drivers', title: 'Assign a driver', body: `<p id="drivers-what"></p>${choiceCards('driver', 'Driver', driverDay(ctx.S).map(d => ({value: d.name, title: d.name, note: why(d), off: d.today === 'leave'})))}<p class="field-error" id="drivers-error" role="alert"></p>`,
    actions: '<button class="btn btn-secondary" type="button" data-dialog-close data-initial data-assign-no>Cancel</button><button class="btn btn-primary" type="button" data-assign-yes>Assign</button>'});
}

// ---------- on the road ----------
const since = o => (o.delivery.state === 'out' ? o.delivery.outAt || '—' : o.delivery.state === 'failed' ? (o.delivery.attempts.slice(-1)[0] || {}).at || '—' : o.delivery.assignedAt || '—');
function roadPage(ctx, params) {
  const S = ctx.S, can = acts('delivery.record'), q = params.get('q') || '', st = params.get('st') || 'all';
  const done = S.orders.filter(o => isDelivery(o) && o.status === 'handed');
  const road = onRoadOrders(S).sort((a, b) => (b.delivery.state === 'failed') - (a.delivery.state === 'failed') || a.id.localeCompare(b.id));
  const orders = st === 'Delivered' ? done : road;
  const rows = orders.map(o => {
    const failed = o.delivery.state === 'failed' && o.status === 'open', last = failed ? o.delivery.attempts.slice(-1)[0] : null, stage = orderStage(o);
    return {text: `${o.id} ${o.delivery.driver} ${areaOf(o.delivery.address)}`, f: {st: stage[1]}, cells: [
      nameCell(link(o)), textCell(areaOf(o.delivery.address)), textCell(o.delivery.driver || '—'), textCell(o.status === 'handed' ? showDate(o.delivery.deliveredOn) : since(o)),
      numCell(collect(ctx.demo, o)), statusCell(stage.slice(0, 2), failed ? `${last.reason}${o.delivery.goodsBack ? ' · goods back' : ''}` : ''),
      menuCell(`r-${o.id}`, `Actions for ${o.id}`, roadActions(o))]};
  });
  const out = road.filter(o => o.delivery.state === 'failed' && !o.delivery.goodsBack);
  const warn = can && out.length ? notice({title: out.length === 1 ? `${out[0].id} failed` : `${out.length} deliveries failed`, tone: 'danger',
    text: `${out.length === 1 ? `${(out[0].delivery.attempts.slice(-1)[0] || {}).reason}. ` : `First: ${out[0].id}. `}The goods must come back before a new try.`,
    action: button({label: out.length === 1 ? 'Goods are back' : `Goods of ${out[0].id} are back`, variant: 'secondary', route: 'f68.road-back', query: {order: out[0].id, run: '1'}})}) : '';
  const bar = filterBar({q, search: 'Search order or driver', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All on the road', ['Assigned', 'Delivering', 'Delivery failed', 'Delivered'])}]});
  const body = warn + bar + (orders.length ? pagedTable({label: 'Deliveries on the road', page: params.get('page'), noun: ['delivery', 'deliveries'], empty: noMatch('f68.road'),
    cols: [['Order', 'minmax(0,1.4fr)'], ['Area', 'minmax(0,1.4fr)'], ['Driver', 'minmax(0,1.1fr)'], ['Since', 'minmax(0,0.7fr)'], ['To collect', 'minmax(0,0.8fr)'], ['Status', 'minmax(0,1.2fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {st}})}) : emptyBlock({title: st === 'Delivered' ? 'Nothing delivered yet' : 'No delivery is on the road', text: 'A delivery shows here once it has a driver.', lead: 'scooter'}));
  const moving = orderOf(S, params.get('move') || '');
  return page(ctx, 'road', body + (moving && moving.status === 'open' && isDelivery(moving) && ['assigned', 'out'].includes(moving.delivery.state) && acts('delivery.assign') ? reassignWindow(ctx, moving) : ''));
}

// ---------- drivers, and cash ----------
function driversPage(ctx, params) {
  const q = params.get('q') || '';
  const rows = driverDay(ctx.S).map(d => ({text: `${d.name} ${d.phone}`, f: {}, cells: [
    nameCell({title: d.name}), textCell(d.phone), numCell(String(d.left)), numCell(String(d.done)), numCell(blindCount() && d.cash ? 'Count first' : money(d.cash)), statusCell(DRIVER_TODAY[d.today]),
    menuCell(`d-${d.phone}`, `Actions for ${d.name}`, [d.left ? {label: 'View their deliveries', icon: 'scooter', route: 'f68.road', query: {q: d.name}} : null])]}));
  const body = rows.length ? filterBar({q, search: 'Search driver', filters: []}) + pagedTable({label: 'Drivers', page: params.get('page'), noun: ['driver', 'drivers'], empty: noMatch('f68.drivers'),
    cols: [['Driver', 'minmax(0,1.6fr)'], ['Phone', 'minmax(0,1.2fr)'], ['Stops left', 'minmax(0,0.7fr)'], ['Delivered today', 'minmax(0,0.9fr)'], ['Cash held', 'minmax(0,0.8fr)'], ['Today', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {}})}) : emptyBlock({title: 'No driver at this branch', text: 'Add a person with the Delivery driver role in Team.', lead: 'scooter'});
  return page(ctx, 'drivers', body);
}
const cashPage = (ctx, params) => page(ctx, 'cash', cashParts(ctx, params));

// ---------- the clicks of the driver window ----------
let bound = false;
function bind() {
  if (bound) return;
  bound = true;
  const chosen = () => [...document.querySelectorAll('#content [data-pick]:checked')].map(x => x.dataset.pick);
  const ask = ids => {
    const box = document.getElementById('drivers'); if (!box) return;
    box.dataset.orders = ids.join(',');
    document.getElementById('drivers-what').textContent = ids.length === 1 ? ids[0] : `${ids.length} orders: ${ids.join(', ')}`;
    document.getElementById('drivers-error').textContent = '';
    openDialogById('drivers');
  };
  window.__askDriver = ask;
  // The forms of the driver, of the dispatcher's backup steps and of the cash count are saved here.
  document.addEventListener('submit', async e => {
    const what = e.submitter && e.submitter.dataset.save;
    if (!what) return;
    e.preventDefault();
    const params = new URL(location.href).searchParams;
    if (what === 'hand') handSave(params);
    else if (what === 'cash') cashSave(params);
    else if (what === 'done' || what === 'fail') await driverSave(what, params);
    else stepSave(what, params, await loadDemo());
  });
  document.addEventListener('change', e => {
    if (e.target.name !== 'result') return;
    document.querySelectorAll('#content [data-when]').forEach(b => { b.hidden = b.dataset.when !== e.target.value; });
  });
  document.addEventListener('input', e => { if (e.target.id === 'counted') followCount(e.target); });
  // What is wrong under a field goes away as soon as the person changes it.
  const settle = e => { const el = e.target; if (el.closest && el.closest('#content .entry, #reassign')) say(el.dataset.check || (['radio', 'checkbox'].includes(el.type) ? el.name : el.id), ''); };
  document.addEventListener('change', settle);
  document.addEventListener('input', settle);
  document.addEventListener('click', e => {
    const start = e.target.closest('[data-start]');
    if (start) driverStart(start.dataset.start);
    if (e.target.closest('[data-move-yes]')) reassignSave(new URL(location.href).searchParams.get('move'));
    if (e.target.closest('[data-move-no]')) setParam('move', '', {replace: true});
    if (e.target.closest('[data-assign-open]')) {
      const ids = chosen();
      if (ids.length) ask(ids); else document.getElementById('toast-slot').innerHTML = toast('Tick the orders first, then choose Assign driver');
    }
    if (e.target.closest('[data-assign-no]') && new URL(location.href).searchParams.get('one')) setParam('one', '', {replace: true});
    if (e.target.closest('[data-assign-yes]')) {
      const box = document.getElementById('drivers'), driver = (box.querySelector('input[name="driver"]:checked') || {}).value || '', ids = (box.dataset.orders || '').split(',').filter(Boolean);
      const S = loadSales(), problem = assignProblem(ids.map(id => orderOf(S, id)), driver, S);
      if (problem) { document.getElementById('drivers-error').textContent = problem; return; }
      box.hidden = true;
      goTo('f68.assign-saving', {orders: ids.join(','), driver, run: '1'});
    }
  });
}

const officePage = (ctx, params) => page(ctx, 'office', officeTab(ctx, params));
const TABS = {'f68.office': officePage, 'f68.office-hand': handPage, 'f68.office-back': backPage, 'f68.road': roadPage, 'f68.drivers': driversPage, 'f68.cash': cashPage, 'f68.assign': assignPage, 'f68.cash-receive': receivePage, ...STEP_PAGES, ...DRIVER_PAGES};
// The line shown after something was saved.
function saidOf(ctx, params) {
  const did = params.get('did') || '', id = params.get('order') || params.get('id') || '';
  if (params.get('saved')) return `${n1(Number(params.get('saved')), 'order', 'orders')} given to ${params.get('to')}`;
  if (params.get('back')) return `The goods of ${params.get('back')} are back at the store`;
  if (params.get('call')) return `Calling ${(ctx.S.customers.find(c => c.id === (orderOf(ctx.S, id) || {}).customer) || (orderOf(ctx.S, id) || {}).mk || {}).phone || 'the customer'} (prototype)`;
  if (params.get('map')) return `The phone’s map opens at ${((orderOf(ctx.S, id) || {}).delivery || {}).address || 'the address'} (prototype)`;
  if (officeToast(did, id)) return officeToast(did, id);
  if (did === 'cash') return cashToast(ctx.S, id);
  if (DRIVER_TOASTS[did]) return did === 'delivered' && params.get('cash') ? 'Delivered. The cash is now with you' : DRIVER_TOASTS[did];
  return STEP_TOASTS[did] ? STEP_TOASTS[did](id, params.get('to')) : '';
}
function render({route, found, params}) {
  return Promise.all([loadJson('catalog.json'), loadDemo()]).then(([cat, demo]) => {
    const ctx = {cat, demo, S: loadSales()};
    frame(ctx, route);
    bind();
    const el = document.getElementById('content');
    if (!found) { el.innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route}); document.body.dataset.ready = 'true'; return; }
    if (route === 'f68.assign-saving') {
      const ids = (params.get('orders') || '').split(',').filter(Boolean), driver = params.get('driver') || '';
      const r = params.get('run') === '1' ? assignDeliveries(ctx.S, ids.map(id => orderOf(ctx.S, id)), driver, actor()) : {error: 'Nothing was saved.'};
      goTo('f68.assign', r.error ? {problem: r.error} : {saved: String(ids.length), to: driver});
      return;
    }
    if (route === 'f68.office-back-save') { backSave(params); return; }
    if (route === 'f68.road-back') {
      const r = params.get('run') === '1' ? goodsBack(ctx.S, orderOf(ctx.S, params.get('order')), actor()) : {error: 'Nothing was saved.'};
      if (!r.error && params.get('to') === 'time') goTo('f68.road-time', {order: params.get('order')});
      else goTo('f68.road', r.error ? {problem: r.error} : {back: params.get('order')});
      return;
    }
    el.innerHTML = (params.get('problem') ? notice({title: 'Not saved', text: params.get('problem'), tone: 'warning'}) : '') + (TABS[route] || assignPage)(ctx, params);
    const said = saidOf(ctx, params);
    document.getElementById('toast-slot').innerHTML = said ? toast(said) : '';
    if (params.get('one') && document.getElementById('drivers')) window.__askDriver([params.get('one')]);
    if (params.get('move') && document.getElementById('reassign')) openDialogById('reassign');
    document.body.dataset.ready = 'true';
  });
}
mount({defaultRoute: 'f68.assign', render});
