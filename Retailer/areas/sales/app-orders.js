// Orders from delivery apps (owner, 12 Dec 2026, package 1): answer them within the time, pick them, hand them to the rider. They hold stock from the
// moment they arrive; a rejected or unanswered one gives it back. The apps are simulated.
import {mount, goTo} from '../../components/app.js';
import {esc, button, emptyBlock, notice} from '../../components/ui.js';
import {loadCtx, buildFrame, salesList, missingPage, productCell, setToast, showMain, ready} from './pos-frame.js';
import {pageHead, moreMenu, nameCell, wide} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, actCell, factsPanel, recordPage, formCard, choiceField, formShell, filterBar, optionsOf, shownRows, noMatch, textLink} from '../../components/list-parts.js';
import {money, appOrders, appStatus, appOrderOf, appTotal, minutesLeft, APP_STAGE, APP_WAIT, acceptApp, rejectApp, readyApp, cancelApp, handApp, CURRENT_USER, showDate} from '../../components/sales-data.js';
import * as C from '../../components/channels-data.js';
import {acts, mayOpen} from '../../components/access.js';

const HOME = 'f62.orders';
const TOASTS = {accepted: 'Order accepted', rejected: 'Order rejected. The app tells the customer', ready: 'Marked ready for the rider', handed: 'Handed to the rider and recorded as a sale', cancelled: 'Order cancelled and stock released', auto: 'Saved'};
const WHY = ['An item is out of stock', 'We are too busy right now', 'We are closing', 'The customer asked to cancel'];
const by = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});
const may = () => acts('sale.sell');
const units = o => o.lines.reduce((n, l) => n + l.qty, 0);
const clock = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

const noOrder = () => missingPage({back: {label: 'Orders', route: HOME}, title: 'Order not found', text: 'Open it from Orders.'});
function orderPage(ctx, params) {
  const S = ctx.S, o = appOrderOf(S, params.get('order'));
  if (!o) return noOrder();
  const st = appStatus(S, o), q = {order: o.id, run: '1'};
  const main = !may() ? '' : st === 'waiting' ? button({label: 'Accept', variant: 'primary', route: 'f74.accept-saving', query: q, lead: 'check'}) : st === 'picking' ? button({label: 'Mark ready', variant: 'primary', route: 'f74.ready-saving', query: q, lead: 'check'})
    : st === 'ready' ? button({label: 'Hand to the rider', variant: 'primary', route: 'f74.hand-saving', query: q, lead: 'scooter'}) : '';
  const menu = !may() ? '' : moreMenu('page-more', 'Order actions', [st === 'waiting' ? {label: 'Reject the order', icon: 'x', route: 'f74.reject', query: {order: o.id}, danger: true} : null,
    ['picking', 'ready'].includes(st) ? {label: 'Cancel the order', icon: 'x', route: 'f74.reject', query: {order: o.id}, danger: true} : null]);
  const problem = params.get('problem') ? notice({title: params.get('problem')}) : st === 'missed' ? notice({title: 'It was not answered in time. The app cancelled it and the units are free again.'}) : '';
  return recordPage(pageHead({back: {label: 'Orders', route: HOME}, title: `Order ${o.id}`, lead: `${APP_STAGE[st][1]} · ${C.appName(o.app)}${st === 'waiting' ? ` · ${minutesLeft(S, o)} minutes left` : ''}`, mainHtml: main, menuHtml: menu}),
    problem,
    factsPanel([['Source', C.appName(o.app)], ['Customer', `${o.who} (first name only)`], ['Arrived', `${showDate(o.date)}, ${clock(o.at)}`], ['Delivery', `By a ${C.appName(o.app)} rider`], ['Payment', `Paid in the app, ${money(appTotal(o))}`],
      ...(o.why ? [[st === 'rejected' ? 'Rejected because' : 'Cancelled because', o.why]] : []), ...(o.by ? [['Handled by', o.by]] : []), ...(o.sale ? [['Sale', textLink(o.sale, 'f42.sale-view', {sale: o.sale}), 'html']] : [])]),
    wide('items', 'Items', ['waiting', 'picking', 'ready'].includes(st) ? 'Held for this order.' : '', pagedTable({label: 'Items', cols: [['Product', 'minmax(0,2fr)'], ['Qty', 'minmax(0,0.6fr)'], ['Price', 'minmax(0,0.8fr)']],
      rows: o.lines.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, sub: l.product}), numCell(String(l.qty)), numCell(money(l.price * l.qty))]})), noun: ['product', 'products'], empty: {title: 'No item', text: ''}})));
}
function rejectPage(ctx, params) {
  const S = ctx.S, o = appOrderOf(S, params.get('order'));
  if (!o) return noOrder();
  const waiting = appStatus(S, o) === 'waiting', why = params.get('why') || '';
  return formShell({back: {label: o.id, route: 'f74.app-order', query: {order: o.id}}, title: `${waiting ? 'Reject' : 'Cancel'} order ${o.id}`, lead: 'The app tells the customer the reason. The units are free again.',
    cards: formCard('Why', `<div class="form-grid">${choiceField({id: 'why', label: 'Reason', value: why, placeholder: 'Choose a reason', options: WHY.map(w => ({value: w, label: w}))})}</div>`),
    main: button({label: waiting ? 'Reject the order' : 'Cancel the order', variant: 'primary', route: 'f74.reject-saving', query: {order: o.id, why, run: '1'}, disabled: !WHY.includes(why)})});
}

// ---------- the writes ----------
function act(ctx, params, saved, run) {
  const S = ctx.S, o = appOrderOf(S, params.get('order'));
  if (params.get('run') !== '1' || !may() || !o) { goTo(HOME); return; }
  const r = run(S, o);
  goTo('f74.app-order', {order: o.id, ...(r && r.error ? {problem: r.error} : r === false ? {problem: 'This order has changed. Look again.'} : {saved})});
}
const WRITES = {
  'f74.accept-saving': (ctx, params) => act(ctx, params, 'accepted', (S, o) => acceptApp(S, o, by())),
  'f74.ready-saving': (ctx, params) => act(ctx, params, 'ready', (S, o) => readyApp(S, o)),
  'f74.hand-saving': (ctx, params) => act(ctx, params, 'handed', (S, o) => handApp(S, ctx.demo, o, by())),
  'f74.reject-saving': (ctx, params) => { const why = params.get('why'), o = appOrderOf(ctx.S, params.get('order')); const waiting = o && appStatus(ctx.S, o) === 'waiting';
    act(ctx, params, waiting ? 'rejected' : 'cancelled', (S, x) => (!WHY.includes(why) ? false : waiting ? rejectApp(S, x, why, by()) : cancelApp(S, x, why))); },
  'f74.auto-saving': (ctx, params) => {
    const c = C.loadChannels();
    if (params.get('run') === '1' && may()) {
      c.auto = !c.auto; C.saveChannels(c);
      // Turning it on accepts what is waiting now.
      if (c.auto) for (const o of appOrders(ctx.S)) if (appStatus(ctx.S, o) === 'waiting') acceptApp(ctx.S, o, by());
    }
    goTo(HOME, {saved: 'auto'});
  },
};
const PAGES = {'f74.app-order': orderPage, 'f74.reject': rejectPage};
function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (WRITES[route]) { WRITES[route](ctx, params); return; }
    // The list of app orders is part of Orders now.
    if (!PAGES[route]) { goTo(HOME, {src: 'apps'}); return; }
    showMain(PAGES[route](ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}
mount({defaultRoute: 'f74.app-orders', render});
