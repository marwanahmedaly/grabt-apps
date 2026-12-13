// Customer orders: flow 62 (owner, 25 Nov 2026; design system 27 Nov, samples system/look/ sales and order). Store-driven journey: an order is
// taken for a customer (or a walk-in) with products and a pickup day; the units available now are reserved for it and are no longer sold to
// anyone else (Checkout cannot sell them); what is not available is shown as unavailable and is never promised. The units are picked, then
// handed over: the recipient and the evidence checked are recorded and the order is paid at an open register, which records a sale linked to
// the order and the customer. A cancelled order releases its units. A delivery is picked here; the driver, the result and a new time are in
// Delivery (areas/delivery/), which these pages link to for those who have it.
// A shop order is handled in one place, Marketplace (owner, 26 Nov 2026): Sales shows it with a link there. Its steps open from Marketplace
// (from=market) and keep Marketplace's menu and breadcrumb.

import {isWarehouse} from '../../components/place.js';
import {mount} from '../../components/app.js';
import {esc, button, dropdown, formField, emptyBlock, notice} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {pageHead, moreMenu, nameCell, part, wide, totals, facts, ask} from '../../components/retail-parts.js';
import {pushShopStatus} from '../../components/market-data.js';
import {loadMarket, windowOf} from '../../components/market-store.js';
import {QUEUE, codeOf, lateOf, queueStage, shortOf} from '../../components/market-ops.js';
import {loadCtx, buildFrame, salesList, missingPage, productCell, filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, actCell, menuCell, factsPanel, recordHead, recordPage, textLink, subOf, card, editable, setToast, showMain, ready, goTo} from './pos-frame.js';
import {lineAmountOf, taxLabelOf, withOffers, saveSales, CURRENT_USER, showDate, money, plain, MONEY, WHOLE, totalsOf, cents, saleableUnits, openSessions, payOf, orderOf, serviceFeeOf, orderStage, stockLabel, canHandOver, handoverLines, pointsOffOf,
  orderProblems, createOrder, setPicked, cancelOrder, handOver, handoverProblem, topUp, orderedOf, reservedOfOrder, pickedOf, ORDER_CHANNELS, EVIDENCE, PICKUP_DAYS, dayIso,
  DELIVERY_WINDOWS, MAX_ATTEMPTS, isDelivery, isMarketOrder, marketPayText, deliveryFeeText, deliveryDue, marketPayOf, deliveryLate, hasLeft} from '../../components/sales-data.js';
import {sees, addressText, mayOpen, roleIdOf, acts} from '../../components/access.js';
import {tabsFor} from '../../components/role-table.js';
import {appOrders, appStatus, appTotal, minutesLeft, APP_STAGE, APP_WAIT} from '../../components/sales-data.js';
import {orderSourceOf, buyerOf} from '../../components/market-data.js';
import {loadChannels, appName} from '../../components/channels-data.js';
import {marketMenu, TOASTS_MORE} from '../market/market-more.js';
import {WAREHOUSE, warehouseFree, setSources, branchOrders} from '../../components/sales-data.js';
import {choiceField} from '../../components/list-parts.js';
import {formCard} from '../../components/list-parts.js';
import {formShell} from '../../components/list-parts.js';

const HOME = 'f62.orders';
const BACK = {label: 'Orders', route: HOME};
const MARKET = BACK;
const TOASTS = {created: 'Order created and stock reserved', cancelled: 'Order cancelled and stock released', handed: 'Order handed over and paid', picked: 'Picking saved', topped: 'Stock reserved again'};
const noun = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const by = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});
const KEEP_OUT = ['state', 'run', 'v', 'prod', 'qty', 'check', 'saved'];
const keepOf = params => Object.fromEntries([...params].filter(([k]) => !KEEP_OUT.includes(k)));
const fromMarket = params => params.get('from') === 'market';
const fromOf = params => (fromMarket(params) ? {from: 'market'} : {});
// Where an open delivery is worked on in Delivery: waiting for a driver, or with one. null for a pickup, and for a role without Delivery.
export const inDeliveryOf = o => {
  if (o.status !== 'open' || !isDelivery(o)) return null;
  const to = {label: 'Open in Delivery', route: o.delivery.state === 'pending' ? 'f68.assign' : 'f68.road', query: {q: o.id}};
  return mayOpen(to.route, to.query) ? to : null;
};

// ---------- the list ----------
// What can be done with a store order from its row.
function rowActions(o) {
  const open = o.status === 'open', out = isDelivery(o) && o.delivery.state === 'out', delivery = inDeliveryOf(o);
  return [
    open && !isDelivery(o) && canHandOver(o) ? {label: 'Hand over', icon: 'checkCircle', route: 'f62.order-handover', query: {order: o.id}} : null,
    delivery ? {...delivery, icon: 'scooter'} : null,
    o.sale ? {label: 'View the sale', icon: 'receipt', route: 'f42.sale-view', query: {sale: o.sale}} : null,
    open && !out ? {label: 'Cancel order', icon: 'x', route: 'f62.order-cancel', query: {order: o.id}, danger: true} : null,
  ];
}

// The day of an order, with the delivery time or the pickup window a marketplace customer chose.
const whenOf = (o, market) => {
  const w = market && !isDelivery(o) && o.mk && o.mk.window ? windowOf(loadMarket(), o.mk.window) : null;
  return [showDate(o.pickup), isDelivery(o) ? (market ? deliveryDue(o) : '') : w ? w.label : ''].filter(Boolean).join(' · ');
};
// ---------- Orders: every order in one place (sample system/look/?s=nv-orders) ----------
// A role sees the sources its row of the table gives it (components/role-table.js): store, marketplace, delivery apps.
const SOURCES = [['store', 'Store'], ['market', 'Marketplace'], ['apps', 'Delivery apps']];
const clock = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
function listPage(ctx, params) {
  const S = ctx.S, mine = tabsFor(roleIdOf(), 'orders').map(t => t.key), serve = !isWarehouse() && acts('market.pickup'), sell = acts('sale.sell');
  const channels = loadChannels(), apps = isWarehouse() || !mine.includes('apps') ? [] : appOrders(S);
  const sources = SOURCES.filter(([k]) => mine.includes(k) && (!isWarehouse() || k === 'store'));
  const view = {q: params.get('q') || '', src: params.get('src') || 'all', how: params.get('how') || 'all', st: params.get('st') || 'all'};

  const waiting = apps.filter(o => appStatus(S, o) === 'waiting').sort((a, b) => a.at - b.at);
  const top = waiting.length ? wide('waiting', 'Waiting for your answer', `App orders are cancelled if nobody answers in ${APP_WAIT} minutes.`, pagedTable({label: 'Orders waiting',
    cols: [['Order', 'minmax(0,1.6fr)'], ['Total', 'minmax(0,1fr)'], ['Time left', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']], noun: ['order', 'orders'], empty: {title: 'Nothing waits', text: ''},
    rows: waiting.map(o => ({cells: [nameCell({title: o.id, sub: `${appName(o.app)} · ${noun(o.lines.length, 'item', 'items')}`, route: 'f74.app-order', query: {order: o.id}}), numCell(money(appTotal(o))),
      statusCell([minutesLeft(S, o) <= 2 ? 'danger' : 'warning', `${minutesLeft(S, o)} min`]), actCell(sell ? {label: 'Accept', lead: 'check', route: 'f74.accept-saving', query: {order: o.id, run: '1'}, aria: `Accept ${o.id}`} : null)]}))})) : '';

  const rows = [];
  for (const o of S.orders) {
    const market = isMarketOrder(o), src = market ? 'market' : 'store';
    if (!sources.some(([k]) => k === src)) continue;
    const open = o.status === 'open', late = market && open && (!!lateOf(o) || !!deliveryLate(S, o)), short = market && open && !!shortOf(o);
    const [tone, word] = late ? ['danger', 'Late'] : orderStage(o);
    const st = [word, ...(open ? ['open'] : []), ...(market ? [queueStage(o), ...(open && lateOf(o) ? ['late'] : []), ...(open && deliveryLate(S, o) ? ['latedel'] : []), ...(short ? ['short'] : [])] : [])];
    const who = market ? buyerOf(o) : o.who;
    const contact = market && sees('customerContact') ? [(o.mk && o.mk.phone) || '', isDelivery(o) ? o.delivery.address : ''].join(' ') : '';
    const find = market ? `${contact} ${isDelivery(o) ? '' : codeOf(o)}` : '';
    rows.push({rank: open ? (late || short ? 0 : 1) : 2, on: o.pickup || o.createdOn, text: [o.id, o.who, who, find, market ? orderSourceOf(o) : '', o.channel, ...o.lines.map(l => l.name)].join(' '), f: {src, how: isDelivery(o) ? 'delivery' : 'pickup', st}, cells: [
      nameCell({title: o.id, sub: `${who} · ${noun(o.lines.length, 'product', 'products')}`, route: 'f62.order-view', query: {order: o.id, ...(market ? {from: 'market'} : {})}}),
      textCell(market ? 'Marketplace' : o.channel, market ? orderSourceOf(o) : ''), textCell(isDelivery(o) ? 'Delivery' : 'Pickup', whenOf(o, market)), statusCell([tone, word]),
      menuCell(`order-${o.id}`, `Actions for ${o.id}`, market ? marketMenu(o, serve, Object.fromEntries(Object.entries(view).filter(([, v]) => v && v !== 'all'))) : rowActions(o))]});
  }
  for (const o of apps) {
    const stage = appStatus(S, o);
    if (stage === 'waiting') continue;
    const open = ['picking', 'ready'].includes(stage);
    rows.push({rank: open ? 1 : 2, on: o.date, text: [o.id, o.who, appName(o.app), ...o.lines.map(l => l.name)].join(' '), f: {src: 'apps', how: 'delivery', st: [APP_STAGE[stage][1], ...(open ? ['open'] : [])]}, cells: [
      nameCell({title: o.id, sub: `${o.who} · ${noun(o.lines.length, 'item', 'items')}`, route: 'f74.app-order', query: {order: o.id}}), textCell(appName(o.app)), textCell('App rider', `${showDate(o.date)} · ${clock(o.at)}`), statusCell(APP_STAGE[stage]),
      menuCell(`order-${o.id}`, `Actions for ${o.id}`, [{label: 'View order', icon: 'receipt', route: 'f74.app-order', query: {order: o.id}}])]});
  }
  // The most urgent first: late or short, then the other open ones by their day, then what is finished, the latest first.
  rows.sort((a, b) => a.rank - b.rank || String(a.rank === 2 ? b.on : a.on).localeCompare(String(a.rank === 2 ? a.on : b.on)));

  const words = [...new Set(rows.map(r => r.f.st[0]))];
  const hand = serve && mine.includes('market');
  const dots = [hand && sell ? {label: 'New customer order', icon: 'plus', route: 'f62.order-form'} : null,
    sell && !isWarehouse() ? {label: channels.auto ? 'Answer app orders by hand' : 'Accept app orders by themselves', icon: 'check', route: 'f74.auto-saving', query: {run: '1'}} : null,
    mayOpen('f75.channels', '') ? {label: 'Sales channels', icon: 'store', route: 'f75.channels'} : null];
  const main = hand ? button({label: 'Hand over by code', variant: 'primary', route: 'f64.order-find', lead: 'checkCircle'}) : sell ? button({label: 'New customer order', variant: 'primary', route: 'f62.order-form', lead: 'plus'}) : '';
  const extra = mine.includes('market') && !isWarehouse() ? [{value: 'late', label: 'Late pickup'}, {value: 'latedel', label: 'Late delivery'}, {value: 'short', label: 'Short of stock'}] : [];
  const statuses = [{value: 'all', label: 'All statuses'}, {value: 'open', label: 'To fulfil'}, ...extra, ...words.map(w => ({value: w, label: w}))];
  // A link from Home or a notification asks for a queue step: it takes the place of the status with the same name.
  if (!statuses.some(o => o.value === view.st) && QUEUE[view.st]) {
    const label = QUEUE[view.st][1], at = statuses.findIndex(o => o.value === label);
    statuses.splice(at < 0 ? statuses.length : at, at < 0 ? 0 : 1, {value: view.st, label});
  }
  const bar = filterBar({q: view.q, search: 'Search order, customer, code or item', filters: [
    ...(sources.length > 1 ? [{id: 'src', label: 'Source', value: view.src, options: optionsOf('All sources', sources.map(([value, label]) => ({value, label})))}] : []),
    {id: 'how', label: 'Pickup or delivery', value: view.how, options: optionsOf('Pickup and delivery', [{value: 'pickup', label: 'Pickup'}, {value: 'delivery', label: 'Delivery'}])},
    {id: 'st', label: 'Status', value: view.st, options: statuses},
  ]});
  const table = pagedTable({label: 'Orders', page: params.get('page'), noun: ['order', 'orders'],
    empty: rows.length ? noMatch(HOME) : {title: 'No order yet', text: 'Orders from the store, the marketplace and delivery apps appear here.', lead: 'cart'},
    cols: [['Order', 'minmax(0,1.6fr)'], ['Source', 'minmax(0,1.1fr)'], ['Pickup or delivery', 'minmax(0,1.2fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q: view.q, picked: {src: view.src, how: view.how, st: view.st}})});
  const lead = isWarehouse() ? ctx.branch : `Phone, counter${mine.includes('market') ? ', marketplace' : ''}${mine.includes('apps') ? ' and delivery apps' : ''}`;
  return `<div class="list-page">${pageHead({title: 'Orders', lead, mainHtml: main, menuHtml: moreMenu('page-more', 'Order actions', dots)})}${top}` +
    wide('all', 'All orders', 'The most urgent first.', bar + table) + (isWarehouse() ? toPick(ctx, params) : '') + '</div>';
}

// ---------- a new order: the header is typed in the address, the products are kept in the draft in the store ----------
const draftOf = S => (S.draft = S.draft || {lines: [], ops: 0});
function formState(ctx, params) {
  const S = ctx.S, d = draftOf(S);
  const cust = params.get('cust') || '';
  const walkin = params.get('walkin') || '';
  const pickup = params.get('pickup') || '';
  const channel = ORDER_CHANNELS.includes(params.get('channel')) ? params.get('channel') : 'Phone';
  const note = params.get('note') || '';
  const method = params.get('fm') === 'delivery' && !isWarehouse() ? 'delivery' : 'pickup';
  const address = params.get('addr') || '';
  const win = DELIVERY_WINDOWS.includes(params.get('win')) ? params.get('win') : '';
  const prod = params.get('prod') || '';
  const qty = params.has('qty') ? params.get('qty') : prod ? '1' : '';
  const p = prod ? ctx.products.find(x => x.code === prod) : null;
  const addErr = p ? (!WHOLE.test(qty.trim()) ? 'Enter a whole number of units, at least 1.' : '') : '';
  const e = orderProblems(S, {customer: cust === 'walkin' ? '' : cust, walkin, lines: d.lines, pickup, method, address, window: win});
  if (!cust) e.who = 'Choose a customer, or Walk-in.';
  return {cust, walkin, pickup, channel, note, method, address, win, prod, qty, p, addErr, addOk: !!p && !addErr, e, d, ok: !Object.keys(e).length, touched: params.get('check') === '1'};
}
function formPage(ctx, params) {
  const S = ctx.S;
  const st = formState(ctx, params);
  const show = st.touched;
  const err = key => (show && st.e[key] ? `<p class="field-error">${esc(st.e[key])}</p>` : '');
  const box = (key, label, dd) => `<div class="form-field${show && st.e[key] ? ' has-error' : ''}"><p class="field-label">${esc(label)}</p>${dd}${err(key)}</div>`;
  const options = ctx.products.filter(p => !p.archived).map(p => ({value: p.code, label: `${p.name} · ${money(cents(p.price))} · ${saleableUnits(ctx.demo, p.code)} available`}));
  const prodField = `<div class="form-field"><p class="field-label">Product</p>${dropdown({id: 'prod', label: 'Product', options, value: st.prod, param: 'prod', placeholder: 'Choose a product', search: true, searchLabel: 'Search product', searchPlaceholder: 'Search name or code', fullWidth: true})}</div>`;
  const free = st.p ? saleableUnits(ctx.demo, st.p.code) : 0;
  const qtyField = editable(formField({id: 'f-qty', label: 'Quantity (units)', value: st.qty, error: st.p ? st.addErr : '', helper: st.p && !st.addErr ? (Number(st.qty) > free ? `Only ${free} can be reserved now` : `${free} available to reserve`) : ''}), 'f-qty', 'qty');
  const add = `<div class="stack">${card('Add a product', `<div class="form-grid">${prodField}${qtyField}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Add to order', variant: 'secondary', route: 'f62.order-adding', query: {...keepOf(params), prod: st.prod, qty: st.qty, v: String(st.d.ops), run: '1'}, disabled: !st.addOk, title: st.addOk ? '' : st.p ? 'Fix the quantity' : 'Choose a product'})}</div>`;
  const t = totalsOf(st.d.lines.map(l => ({qty: l.qty, price: l.price})));
  const table = st.d.lines.length ? pagedTable({label: 'Order lines', totalled: true, page: params.get('lp'), param: 'lp', noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Ordered', 'minmax(0,0.7fr)'], ['Available now', 'minmax(0,0.9fr)'], ['Price', 'minmax(0,0.9fr)'], ['Action', 'var(--size-160)']],
    rows: st.d.lines.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, sub: l.product}), numCell(String(l.qty)), numCell(String(saleableUnits(ctx.demo, l.product))), numCell(money(l.price)),
      actCell({label: 'Remove', route: 'f62.order-removing', query: {...keepOf(params), prod: l.product}, aria: `Remove ${l.name}`})]}))}) + totals([['Total at today\'s prices', money(t.total), 'total']])
    : emptyBlock({title: 'Add a product first', text: 'No product has been added yet.', lead: 'cart'}) + err('lines');
  const lines = `<div class="form-stop">${wide('lines', 'In this order', '', table + (st.d.lines.length ? err('lines') : ''))}</div>`;
  const cOpts = [{value: 'walkin', label: 'Walk-in: no customer record'}, ...S.customers.map(c => ({value: c.id, label: `${c.name} · ${c.id}`}))];
  const who = box('who', 'Customer (required)', dropdown({id: 'cust', label: 'Customer', param: 'cust', value: st.cust, options: cOpts, placeholder: 'Choose a customer', search: true, searchLabel: 'Search customer', searchPlaceholder: 'Search name or number', fullWidth: true}));
  const walk = st.cust === 'walkin' ? editable(formField({id: 'f-walk', label: 'Name for the order (required)', value: st.walkin, error: show && st.e.who && st.walkin.trim().length < 2 ? 'Enter the name for a walk-in.' : ''}), 'f-walk', 'walkin') : '';
  const ch = `<div class="form-field"><p class="field-label">Channel</p>${dropdown({id: 'channel', label: 'Channel', param: 'channel', value: st.channel, options: ORDER_CHANNELS.map(c => ({value: c, label: c})), fullWidth: true})}</div>`;
  const dayName = st.method === 'delivery' ? 'Delivery day' : 'Pickup day';
  const pick = box('pickup', `${dayName} (required)`, dropdown({id: 'pickup', label: dayName, param: 'pickup', value: st.pickup, placeholder: `Choose the ${dayName.toLowerCase()}`, fullWidth: true, options: PICKUP_DAYS.map(n => ({value: dayIso(n), label: `${showDate(dayIso(n))}${n === 0 ? ' · today' : ''}`}))}));
  const fm = `<div class="form-field"><p class="field-label">How the customer gets it</p>${dropdown({id: 'fm', label: 'How the customer gets it', param: 'fm', value: st.method, fullWidth: true, options: isWarehouse() ? [{value: 'pickup', label: 'Pickup at the warehouse'}] : [{value: 'pickup', label: 'Pickup at the branch'}, {value: 'delivery', label: 'Delivery to an address'}]})}</div>`;
  const addr = st.method === 'delivery' ? editable(formField({id: 'f-addr', label: 'Delivery address (required)', value: st.address, helper: 'Street, district and city', error: show ? st.e.address || '' : ''}), 'f-addr', 'addr') +
    box('window', 'Delivery window (required)', dropdown({id: 'win', label: 'Delivery window', param: 'win', value: st.win, placeholder: 'Choose the window', fullWidth: true, options: DELIVERY_WINDOWS.map(w => ({value: w, label: w}))})) : '';
  const note = `<div class="span-all">${editable(formField({id: 'f-note', label: 'Note for the picker (optional)', value: st.note}), 'f-note', 'note')}</div>`;
  const keep = {...keepOf(params), cust: st.cust, walkin: st.walkin, pickup: st.pickup, channel: st.channel, note: st.note, fm: st.method, addr: st.address, win: st.win};
  return pageHead({back: BACK, title: 'New customer order', lead: subOf(ctx)}) + add + lines +
    `<div class="stack">${card('Order', `<div class="form-grid">${who}${walk}${fm}${ch}${pick}${addr}${note}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f62.order-discard'})}${button({label: 'Create order', variant: 'primary', route: 'f62.order-creating', query: {...keep, run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.d.lines.length ? 'Complete the highlighted fields' : 'Add a product first'})}</div>`;
}

// ---------- the order ----------
// Where a delivery goes and when: Sales plans a window, the shop promises minutes (a window only after a failed try).
const whereFacts = o => [['Deliver to', addressText(o.delivery.address)], ...(deliveryDue(o) ? [[o.delivery.window ? 'Delivery window' : 'Promised', deliveryDue(o)]] : [])];
// What a marketplace customer chose: the pickup window, or the phone and fee of a delivery, and how they pay.
function marketFacts(o) {
  if (!isMarketOrder(o)) return [];
  const w = o.mk && o.mk.window ? windowOf(loadMarket(), o.mk.window) : null;
  return [['Collection', isDelivery(o) ? 'Delivery' : 'Pickup'], ...(isDelivery(o) ? whereFacts(o) : []), ...(w ? [['Pickup window', `${w.label} · ${w.from} to ${w.to}`]] : []),
    ...(isDelivery(o) ? [...(sees('customerContact') ? [['Customer phone', (o.mk && o.mk.phone) || '—']] : []), ['Delivery fee', deliveryFeeText(o)]] : o.mk && o.mk.group ? [] : [['Pickup code', codeOf(o)]]), ['Payment', marketPayText(o)],
    ...((o.mk && o.mk.subs) || []).map(x => ['Item replaced', `${x.from} replaced: ${x.reason} · ${x.by}`])];
}
// The next step of an order that can be worked on, as the one orange button; the other steps go behind the three dots.
function steps(o, params) {
  const shop = isMarketOrder(o), from = fromOf(params), q = {order: o.id, ...from};
  const locked = hasLeft(o);
  const unpicked = !locked && pickedOf(o) < reservedOfOrder(o), short = !locked && o.lines.some(l => l.reserved < l.ordered);
  const pickAll = {label: 'Mark all picked', route: 'f62.order-picking', query: {...q, to: 'all'}, lead: 'check'};
  const check = {label: 'Check stock again', route: 'f62.order-topping', query: q, lead: 'undo'};
  const handRoute = shop ? 'f64.order-handover' : 'f62.order-handover';
  const cancel = {label: 'Cancel order', icon: 'x', route: shop ? 'f64.order-cancel' : 'f62.order-cancel', query: {order: o.id}, danger: true};
  let main = null;
  const dots = [];
  // Once a delivery has left, or has a driver, its next step is in Delivery. Picking and cancelling stay here.
  const delivery = inDeliveryOf(o), toDelivery = delivery && {...delivery, lead: 'scooter'};
  if (isDelivery(o) && o.delivery.state === 'out') main = toDelivery;
  else if (isDelivery(o) && o.delivery.state === 'failed') { main = toDelivery; dots.push(cancel); }
  else {
    if (!isDelivery(o) && canHandOver(o)) main = {label: 'Hand over', route: handRoute, query: {order: o.id}, lead: 'checkCircle'};
    else if (unpicked) main = pickAll;
    else if (short) main = check;
    else main = toDelivery;
    if (short && main !== check) dots.push({label: check.label, icon: 'undo', route: check.route, query: check.query});
    if (short && shop) dots.push({label: 'Replace item', icon: 'move', route: 'f64.order-substitute', query: {order: o.id}});
    if (shop && lateOf(o)) dots.push({label: 'Not collected', icon: 'x', route: 'f64.order-missed', query: {order: o.id, run: '1'}});
    if (delivery && main !== toDelivery) dots.push({...delivery, icon: 'scooter'});
    dots.push(cancel);
  }
  if (canSource(o)) dots.push({label: 'Where to pick from', icon: 'layers', route: 'f62.order-source', query: {order: o.id}});
  return {main, dots, locked};
}
// Where each line of a delivery is picked from: this branch, or the central warehouse. Any branch, shop orders too (owner, 13 Dec 2026).
const canSource = o => o.status === 'open' && isDelivery(o) && !hasLeft(o) && !isWarehouse();
// At the warehouse: what open deliveries collect from it.
function toPick(ctx, params) {
  const rows = branchOrders(ctx.S).filter(({o}) => o.status === 'open' && isDelivery(o) && !hasLeft(o)).flatMap(({o, branch}) => o.lines.filter(l => l.from === WAREHOUSE).map(l => ({cells: [
    nameCell({title: l.name, sub: o.who}), textCell(o.id, branch.name), numCell(String(l.ordered)), numCell(String(l.picked)), textCell((o.delivery && o.delivery.driver) || 'Not assigned'),
    statusCell(l.reserved < l.ordered ? ['danger', 'Not enough'] : l.picked < l.reserved ? ['warning', 'To pick'] : ['success', 'Picked'])]})));
  return wide('collect', 'To pick for delivery drivers', 'Deliveries that collect from this warehouse.', pagedTable({label: 'To pick for delivery drivers', page: params.get('wp'), param: 'wp', noun: ['line', 'lines'],
    cols: [['Product', 'minmax(0,1.6fr)'], ['Order', 'minmax(0,1.1fr)'], ['Ordered', 'minmax(0,0.6fr)'], ['Picked', 'minmax(0,0.6fr)'], ['Driver', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.9fr)']],
    rows, empty: {title: 'Nothing to pick', text: 'No delivery collects from the warehouse now.'}}));
}
function sourcePage(ctx, params) {
  const S = ctx.S, o = orderOf(S, params.get('order') || '');
  if (!o || !canSource(o)) return viewPage(ctx, params);
  const fields = o.lines.map(l => {
    const value = params.has(`src_${l.product}`) ? params.get(`src_${l.product}`) : l.from || 'branch';
    const here = saleableUnits(ctx.demo, l.product) + (l.from ? 0 : l.reserved);
    return choiceField({id: `src_${l.product}`, label: `${l.name} · ${noun(l.ordered, 'unit', 'units')}`, value,
      options: [{value: 'branch', label: `This branch · ${here} free`}, {value: WAREHOUSE, label: `Central warehouse · ${warehouseFree(S, ctx.demo, o, l.product)} free`}]});
  }).join('');
  return formShell({back: {label: o.id, route: 'f62.order-view', query: {order: o.id, ...fromOf(params)}}, title: 'Where to pick from', lead: 'A line from the warehouse is picked there. The driver takes it straight to the customer.',
    cards: formCard('Pick from', `<div class="form-grid">${fields}</div>`),
    main: button({label: 'Save changes', variant: 'primary', route: 'f62.order-source-saving', query: {...keepOf(params), run: '1'}})});
}

function viewPage(ctx, params) {
  const S = ctx.S;
  const o = orderOf(S, params.get('order') || '');
  if (!o) return missingPage({back: BACK, title: 'Order not found', text: 'Open it from Orders.'});
  const open = o.status === 'open';
  const late = open && isMarketOrder(o) && (lateOf(o) || !!deliveryLate(ctx.S, o));
  const [tone, word, detail] = late ? ['danger', 'Late', orderStage(o)[1]] : orderStage(o);
  // A shop order opened from Sales is shown only; opened from Marketplace it can be worked on. Picking is locked once a delivery has left.
  const shop = isMarketOrder(o), market = shop && fromMarket(params), act = open && (!shop || market), from = fromOf(params);
  const s = act ? steps(o, params) : {main: null, dots: [], locked: true};
  const head = recordHead({back: market ? MARKET : BACK, title: `Order ${o.id}`, state: [tone, word], line: [o.who, detail].filter(Boolean).join(' · '),
    mainHtml: s.main ? button({...s.main, variant: 'primary'}) : '', menuHtml: moreMenu('page-more', 'Order actions', s.dots)});
  const short = open ? o.lines.reduce((n, l) => n + l.ordered - l.reserved, 0) : 0;
  // One message, the most important. A delivery with a driver, or one that failed, is only followed here.
  const state = open && isDelivery(o) ? o.delivery.state : '', tries = state === 'failed' ? o.delivery.attempts.length : 0;
  const message = shop && !market ? notice({title: 'Shop order', text: 'Your role can look at it, not change it. A delivery is followed in Delivery.', tone: 'info'})
    : state === 'failed' ? notice({title: `Attempt ${tries} failed: ${o.delivery.attempts.slice(-1)[0].reason}`, text: tries >= MAX_ATTEMPTS ? 'Three attempts have failed, so the order can only be cancelled. Its units go back on sale.' : o.delivery.goodsBack ? 'The goods are back at the store. A new time is set in Delivery, or cancel the order to put the units back on sale.' : 'The goods must be confirmed back in Delivery before a new try. Cancelling puts the units back on sale.', tone: 'warning'})
    : late ? notice({title: lateOf(o) ? 'The pickup day has passed' : 'The promised time has passed', text: lateOf(o) ? 'Hand it over if the customer is here, or mark it as not collected to put the units back on the shelf.' : state === 'assigned' ? `${o.delivery.driver} has not started it yet.` : state === 'out' ? `${o.delivery.driver} is delivering it. The result is recorded in Delivery.` : 'It has no driver yet. Drivers are chosen in Delivery.', tone: 'warning'})
    : state === 'assigned' ? notice({title: `Assigned to ${o.delivery.driver}`, text: 'The driver has not started it yet. Taking back a picked unit removes the driver.', tone: 'info'})
    : state === 'out' ? notice({title: `${o.delivery.driver} is delivering it`, text: 'The driver records the result at the door. The order changes here when they do.', tone: 'info'})
    : short ? notice({title: `${noun(short, 'unit is', 'units are')} unavailable`, text: 'Those units are not promised and cannot be handed over. Check the stock again when a delivery arrives.', tone: 'warning'}) : '';
  const details = factsPanel([
    ['Customer', o.customer ? textLink(o.who, 'f61.customer-detail', {cust: o.customer}) : esc(`${o.who}${shop ? '' : ' · walk-in'}`), 'html'], ['Channel', o.channel], [isDelivery(o) ? 'Delivery day' : 'Pickup day', showDate(o.pickup)], ...marketFacts(o),
    ...(isDelivery(o) ? [...(shop ? [] : whereFacts(o)), ...(o.delivery.driver && ['assigned', 'out'].includes(o.delivery.state) ? [['Driver', o.delivery.state === 'out' ? `${o.delivery.driver} · out at ${o.delivery.outAt}` : `${o.delivery.driver} · assigned at ${o.delivery.assignedAt}`]] : [])] : []),
    ['Created', `${showDate(o.createdOn)} · ${o.by}`], ['Note', o.note || ''],
    ...(o.status === 'handed' ? [[isDelivery(o) ? 'Delivered' : shop ? 'Collected' : 'Handed over', `${showDate(o.handedOn)} · ${o.handedBy}`], [isDelivery(o) ? 'Received by' : 'Collected by', o.recipient], ['Evidence checked', o.evidence], ['Sale', textLink(o.sale, 'f42.sale-view', {sale: o.sale}), 'html']] : []),
    ...(o.status === 'cancelled' ? [['Cancelled', showDate(o.cancelledOn)], ['Because', o.cancelReason || '']] : [])]);
  const attempts = isDelivery(o) && o.delivery.attempts.length ? wide('attempts', 'Delivery attempts', '', pagedTable({label: 'Delivery attempts', page: params.get('ap'), param: 'ap', noun: ['attempt', 'attempts'],
    cols: [['Attempt', 'minmax(0,0.8fr)'], ['When', 'minmax(0,1fr)'], ['Driver', 'minmax(0,1fr)'], ['Why it failed', 'minmax(0,2fr)']],
    rows: o.delivery.attempts.map(a => ({cells: [textCell(`Attempt ${a.n} failed`), textCell(`${showDate(a.on)}, ${a.at}`), textCell(a.driver), textCell(a.reason, a.note || '')]}))})) : '';
  const picking = act && !s.locked;
  const lines = wide('lines', 'Lines', '', pagedTable({label: 'Order lines', page: params.get('lp'), param: 'lp', noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Ordered', 'minmax(0,0.7fr)'], ['Reserved', 'minmax(0,0.8fr)'], ['Picked', 'minmax(0,0.6fr)'], ['Unavailable', 'minmax(0,0.9fr)'], ...(picking ? [['Action', 'var(--size-160)']] : [])],
    rows: o.lines.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, sub: `${l.product} · ${money(l.price)}${l.from ? ' · from the warehouse' : ''}`}), numCell(String(l.ordered)), numCell(open ? String(l.reserved) : '—'), numCell(String(l.picked)), numCell(String(l.ordered - l.reserved)),
      ...(picking ? [actCell(l.reserved === 0 ? null : l.picked < l.reserved ? {label: 'Mark picked', route: 'f62.order-picking', query: {order: o.id, prod: l.product, to: 'all', ...from}, aria: `Mark ${l.name} picked`} : {label: 'Undo picked', route: 'f62.order-picking', query: {order: o.id, prod: l.product, to: 'none', ...from}, aria: `Undo picked ${l.name}`})] : [])]}))}));
  return recordPage(head, message, part('order', 'Order', 'Who it is for and how they get it.', details), attempts, lines);
}
const cancelDialog = o => ask({id: 'cancel', title: `Cancel order ${o.id}?`, danger: true,
  text: `${o.id} for ${o.who} has ${noun(reservedOfOrder(o), 'unit', 'units')} reserved. Cancelling releases them, so they can be sold again. Nothing is charged.${isDelivery(o) && o.delivery.attempts.length ? ' The failed delivery attempts stay on the record.' : ''}`,
  no: {label: 'Keep order', route: 'f62.order-view', query: {order: o.id}}, yes: {label: 'Cancel order', route: 'f62.order-cancelled', query: {order: o.id}}});

// ---------- the pages of one step ----------
// A step belongs to its order: the link above the title goes back to it, and the button beside the main one to where the step was started.
const stepHead = (o, params, title, lead) => pageHead({back: {label: o.id, route: 'f62.order-view', query: {order: o.id, ...fromOf(params)}}, title, lead});
const backTo = (o, params) => (fromMarket(params) ? button({label: 'Back to Orders', variant: 'secondary', route: MARKET.route, query: MARKET.query}) : button({label: 'Cancel', variant: 'secondary', route: 'f62.order-view', query: {order: o.id}}));

// ---------- the handover of a pickup ----------
function handState(ctx, params) {
  const S = ctx.S;
  const o = orderOf(S, params.get('order') || '');
  if (!o || o.status !== 'open' || isDelivery(o)) return {o: null};
  const lines = withOffers(ctx.demo, handoverLines(o));
  const t = totalsOf(lines);
  // A marketplace customer pays the way they chose in the shop.
  const market = isMarketOrder(o), chosen = market ? (marketPayOf(o) === 'cash' ? 'cash' : 'card') : '';
  const v = {recipient: params.get('recip') || '', evidence: params.get('ev') || '', method: chosen || (['cash', 'card', 'split'].includes(params.get('method')) ? params.get('method') : 'cash'), tendered: params.get('tendered') || '', card: params.get('card') || ''};
  const service = serviceFeeOf(ctx.demo, o);
  const off = Math.min(pointsOffOf(o), t.total + service), due = t.total + service - off;
  const pay = due > 0 ? payOf(due, v) : {ok: true, change: 0, payments: []};
  const problem = handoverProblem(o, v);
  const live = openSessions(S);
  const err = problem || (!live.length ? 'Open a register first: the handover is paid at a register.' : !pay.ok ? pay.error : '');
  return {o, lines, t, service, off, due, market, v, pay, problem, live, err, ok: !err};
}
function handPage(ctx, params) {
  const st = handState(ctx, params);
  if (!st.o) return viewPage(ctx, params);
  const {o, v, t, pay, off, due} = st;
  const touched = params.get('check') === '1';
  const lines = wide('units', 'Units to hand over', '', pagedTable({label: 'Units to hand over', totalled: true, page: params.get('lp'), param: 'lp', noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.6fr)'], ['Line total', 'minmax(0,1fr)']],
    rows: st.lines.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, open: false}), numCell(String(l.qty)), numCell(money(lineAmountOf(l)), l.off ? `Offer −${money(l.off)}` : '')]}))}) +
    totals([['Subtotal before tax', money(t.subtotal)], [taxLabelOf(st.lines), money(t.tax)], ...(st.service ? [['Service fee', money(st.service)]] : []), ...(off ? [['Loyalty points', `−${money(off)}`]] : []), ['Customer total', money(due), 'total']]));
  const evidence = EVIDENCE;
  const recipient = editable(formField({id: 'f-recip', label: 'Collected by (required)', value: v.recipient, error: touched && v.recipient.trim().length < 2 ? 'Enter who collects the order.' : ''}), 'f-recip', 'recip');
  const ev = `<div class="form-field${touched && !evidence.includes(v.evidence) ? ' has-error' : ''}"><p class="field-label">Evidence checked (required)</p>${dropdown({id: 'ev', label: 'Evidence', param: 'ev', value: v.evidence, placeholder: 'Choose the evidence', fullWidth: true, options: evidence.map(e => ({value: e, label: e}))})}${touched && !evidence.includes(v.evidence) ? '<p class="field-error">Choose the evidence you checked.</p>' : ''}</div>`;
  const method = `<div class="form-field"><p class="field-label">Payment method</p>${dropdown({id: 'method', label: 'Payment method', param: 'method', value: v.method, fullWidth: true, options: [{value: 'cash', label: 'Cash'}, {value: 'card', label: 'Card terminal'}, {value: 'split', label: 'Card and cash'}]})}</div>`;
  const cashDue = v.method === 'split' && MONEY.test(v.card) && cents(v.card) > 0 && cents(v.card) < due ? due - cents(v.card) : due;
  const tendered = editable(formField({id: 'f-tend', label: `Cash handed over (SAR${v.method === 'split' ? `, for ${plain(cashDue)}` : ''})`, value: v.tendered, error: v.method !== 'card' && v.tendered !== '' && !pay.ok && !(v.method === 'split' && pay.error && /card/i.test(pay.error)) ? pay.error || '' : ''}), 'f-tend', 'tendered');
  const cardAmt = editable(formField({id: 'f-card', label: 'Paid by card (SAR)', value: v.card, error: v.card !== '' && pay.error && /card/i.test(pay.error) ? pay.error : ''}), 'f-card', 'card');
  const fields = v.method === 'card' ? `<p class="card-text span-all">The customer pays ${money(due)} on the card terminal.</p>` : v.method === 'split' ? cardAmt + tendered : tendered;
  const exact = v.method === 'cash' ? `<div class="btn-row">${button({label: 'Exact amount', variant: 'secondary', set: `tendered=${plain(due)}`})}</div>` : '';
  const reg = st.live.length ? '' : notice({title: 'No register is open', text: 'The handover is paid at a register.', tone: 'warning', action: button({label: 'Open a register', variant: 'secondary', route: 'f44.pos-home'})});
  const q = {order: o.id, recip: v.recipient, ev: v.evidence, method: v.method, tendered: v.tendered, card: v.card, ...fromOf(params)};
  const how = st.market ? (v.method === 'cash' ? `<p class="card-text span-all">${esc(marketPayText(o))}: collect ${money(due)}.</p>${tendered}` : `<p class="card-text span-all">${esc(marketPayText(o))}. Nothing is collected at the counter; the sale is recorded as paid by card.</p>`) : method + fields;
  const summary = facts([['Customer total', `<strong>${money(due)}</strong>`], ...(v.method !== 'card' ? [['Change due', pay.ok ? `<strong>${money(pay.change)}</strong>` : 'Not calculated']] : [])]);
  return stepHead(o, params, `Hand over ${o.id}`, `${o.who} · ${st.live.length ? `register ${st.live[0].register}` : 'no register open'}`) +
    `<div class="form-stop">${reg}${lines}</div>` +
    `<div class="stack">${card('Collection', `<div class="form-grid">${recipient}${ev}</div>`)}${card('Payment', `<div class="form-grid">${how}</div>`, exact)}${card('Summary', summary)}</div>` +
    `<div class="form-footer">${backTo(o, params)}${button({label: 'Confirm handover', variant: 'primary', route: 'f62.order-handing', query: {...q, run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.err})}</div>`;
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    const S = ctx.S;
    const o = orderOf(S, params.get('order') || '');
    if (isMarketOrder(o)) {
      // A shop order is cancelled and, at the counter, handed over by its code in Marketplace; every other step of it is a Marketplace step.
      if (route === 'f62.order-cancel' || route === 'f62.order-cancelled') { goTo('f64.order-cancel', {order: o.id}); return; }
      if (route === 'f62.order-handover' && !isDelivery(o) && o.status === 'open') { goTo('f64.order-handover', {order: o.id}); return; }
      // A person who works marketplace orders can act on one wherever they opened it from.
      if (route !== 'f62.order-view' || acts('market.pickup')) params.set('from', 'market');
    }
    // The driver confirms a delivery at the door, in Delivery: there is nothing to hand over here.
    if (route === 'f62.order-handover' && o && isDelivery(o)) { goTo('f62.order-view', {order: o.id, ...fromOf(params)}); return; }
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    let html = '', toastText = '', dialogId = '';
    switch (route) {
      case 'f62.order-source': { html = sourcePage(ctx, params); break; }
      case 'f62.order-source-saving': {
        if (o && canSource(o) && params.get('run') === '1') setSources(S, ctx.demo, o, Object.fromEntries(o.lines.map(l => [l.product, params.get(`src_${l.product}`) === WAREHOUSE ? WAREHOUSE : params.has(`src_${l.product}`) ? '' : l.from || ''])));
        goTo('f62.order-view', {order: params.get('order'), ...fromOf(params)});
        return;
      }
      case 'f62.order-adding': {
        const st = formState(ctx, params), d = st.d;
        // The address carries the draft's edit count, so the same address opened again (Back) adds nothing twice.
        if (st.addOk && params.get('run') === '1' && params.get('v') === String(d.ops)) {
          d.ops += 1;
          const line = d.lines.find(l => l.product === st.p.code);
          if (line) line.qty += Number(st.qty); else d.lines.push({product: st.p.code, name: st.p.name, unit: st.p.unit, price: cents(st.p.price), qty: Number(st.qty)});
          saveSales(S);
        }
        goTo('f62.order-form', keepOf(params));
        return;
      }
      case 'f62.order-removing': {
        const d = draftOf(S);
        d.lines = d.lines.filter(l => l.product !== params.get('prod')); d.ops += 1; saveSales(S);
        goTo('f62.order-form', keepOf(params));
        return;
      }
      case 'f62.order-discard': { S.draft = {lines: [], ops: draftOf(S).ops + 1}; saveSales(S); goTo(HOME, {}); return; }
      case 'f62.order-creating': {
        const st = formState(ctx, params);
        if (!st.ok || params.get('run') !== '1') { goTo('f62.order-form', {...keepOf(params), check: '1'}); return; }
        // The draft is emptied by the first run, so the same address opened again creates nothing.
        const r = createOrder(S, ctx.demo, {customer: st.cust === 'walkin' ? '' : st.cust, walkin: st.walkin, channel: st.channel, pickup: st.pickup, note: st.note, lines: st.d.lines, method: st.method, address: st.address, window: st.win}, by());
        if (r.order) { S.draft = {lines: [], ops: st.d.ops + 1}; saveSales(S); goTo('f62.order-view', {order: r.order.id, saved: 'created'}); } else goTo('f62.order-form', {...keepOf(params), check: '1'});
        return;
      }
      case 'f62.order-picking': {
        if (o) { const prods = params.get('prod') ? [params.get('prod')] : o.lines.map(l => l.product); for (const p of prods) { const l = o.lines.find(x => x.product === p); if (l) setPicked(S, o, p, params.get('to') === 'all' ? l.reserved : 0); } }
        goTo('f62.order-view', {order: params.get('order') || '', saved: 'picked', ...fromOf(params)});
        return;
      }
      case 'f62.order-topping': { const n = o ? topUp(S, ctx.demo, o) : 0; goTo('f62.order-view', {order: params.get('order') || '', saved: n ? 'topped' : '', ...fromOf(params)}); return; }
      case 'f62.order-cancelled': if (o && cancelOrder(S, o, isDelivery(o) && o.delivery.state === 'failed' ? `Delivery failed ${o.delivery.attempts.length} ${o.delivery.attempts.length === 1 ? 'time' : 'times'}` : '')) pushShopStatus(o, 'cancelled'); goTo(o ? 'f62.order-view' : HOME, o ? {order: o.id, saved: 'cancelled'} : {}); return;
      case 'f62.order-handing': {
        const st = handState(ctx, params);
        if (!st.o || !st.ok || params.get('run') !== '1') { goTo(st.o ? 'f62.order-handover' : HOME, st.o ? {order: st.o.id, recip: params.get('recip') || '', ev: params.get('ev') || '', method: params.get('method') || '', tendered: params.get('tendered') || '', card: params.get('card') || '', ...fromOf(params), check: '1'} : {}); return; }
        const r = handOver(S, ctx.demo, st.o, {recipient: st.v.recipient, evidence: st.v.evidence, pay: st.v}, by());
        if (r.sale) pushShopStatus(st.o, 'collected');
        if (r.sale && fromMarket(params)) goTo('f62.orders', {saved: 'handed'});
        else goTo(r.sale ? 'f62.order-view' : 'f62.order-handover', r.sale ? {order: st.o.id, saved: 'handed'} : {order: st.o.id, ...fromOf(params), check: '1'});
        return;
      }
      case 'f62.order-form': html = formPage(ctx, params); break;
      case 'f62.order-view': html = viewPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; break;
      case 'f62.order-cancel': html = viewPage(ctx, params); dialogId = o && o.status === 'open' ? 'cancel' : ''; if (dialogId) html += cancelDialog(o); break;
      case 'f62.order-handover': html = handPage(ctx, params); break;
      default: html = listPage(ctx, params); toastText = TOASTS[params.get('saved')] || TOASTS_MORE[params.get('saved')] || (params.get('saved') === 'auto' ? 'Saved' : '');
    }
    showMain(html);
    setToast(toastText);
    if (dialogId) openDialogById(dialogId);
    ready();
  });
}

mount({defaultRoute: HOME, render});
