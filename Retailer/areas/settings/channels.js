// Sales channels (owner, 12 Dec 2026, packages 1 and 8): connect a delivery app, choose what is listed and at what price, send failed records again,
// pause or disconnect it, and say where each product is sold. The link to the app is simulated.
import {mount, goTo} from '../../components/app.js';
import {esc, button, formField, emptyBlock, notice} from '../../components/ui.js';
import {pageHead, moreMenu, nameCell, part, wide, ask} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, menuCell, factsPanel, recordPage, formCard, choiceField, formShell, filterBar, optionsOf, shownRows, noMatch} from '../../components/list-parts.js';
import {loadCtx, buildFrame, editable, setToast, showMain, ready, liveProducts} from '../purchasing/frame.js';
import {acts} from '../../components/access.js';
import {saleableUnits, appOrders, TODAY_ISO} from '../../components/sales-data.js';
import * as C from '../../components/channels-data.js';
import {loadSales} from '../../components/sales-data.js';
import {money} from '../../components/purchasing-data.js';

const HOME = 'f75.channels', SETTINGS = {label: 'Connections', route: 'f60.integrations-home'};
const TOASTS = {connected: 'App connected', paused: 'Selling paused', resumed: 'Selling resumed', disconnected: 'App disconnected', sent: 'Sent again', hidden: 'Hidden from the app', shown: 'Shown on the app', price: 'Price on the app saved', sellas: 'Saved'};
const may = () => acts('product.change');
const grid = html => `<div class="form-grid">${html}</div>`;
const keep = params => Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'toast', 'saved'].includes(k)));
const val = (params, key, value) => (params.has(key) ? params.get(key) : String(value));
const text = (params, key, label, value, extra = {}) => editable(formField({id: `f-${key}`, label, value: val(params, key, value), ...extra}), `f-${key}`, key);
const products = ctx => liveProducts(ctx);
const listedOn = (ctx, c, id) => products(ctx).filter(p => C.listable(c, p));
const todayOn = id => appOrders(loadSales()).filter(o => o.app === id && o.date === TODAY_ISO).length;
const counts = (ctx, c, id) => {
  const app = c.apps[id], all = listedOn(ctx, c, id);
  return {listed: all.filter(p => !app.hidden.includes(p.code) && !app.failed.some(f => f.product === p.code)).length, failed: app.failed.length};
};

function channelsPage(ctx) {
  const c = C.loadChannels();
  const failing = C.APPS.filter(([id]) => c.apps[id].status === 'failed');
  const rows = C.APPS.map(([id, name]) => {
    const app = c.apps[id], off = app.status === 'off', n = off ? null : counts(ctx, c, id);
    return {text: name, cells: [
      nameCell({title: name, sub: app.failed.length ? `${app.failed.length} products not listed` : '', route: off ? 'f75.connect' : 'f75.channel', query: {app: id}}),
      statusCell(C.APP_STATUS[app.status]), textCell(app.last || '—'), numCell(off ? '—' : String(n.listed)), numCell(off ? '—' : String(todayOn(id))),
      menuCell(`ch-${id}`, `Actions for ${name}`, off ? [may() ? {label: 'Connect', icon: 'plus', route: 'f75.connect', query: {app: id}} : null]
        : [{label: 'What is listed', icon: 'box', route: 'f75.channel', query: {app: id}}, may() ? {label: app.status === 'paused' ? 'Resume selling' : 'Pause selling', icon: 'pause', route: 'f75.pause-saving', query: {app: id, run: '1'}} : null])]};
  });
  const warn = failing.length ? notice({title: `${C.appName(failing[0][0])} did not take ${c.apps[failing[0][0]].failed.length} products. Orders from the app still come in.`}) : '';
  return `<div class="list-page">${pageHead({back: SETTINGS, title: 'Sales channels', lead: 'Delivery apps that sell your products. Their orders come into Sales.'})}${warn}${wide('channels', 'Delivery apps', 'Open one to see what is listed.',
    pagedTable({label: 'Sales channels', cols: [['App', 'minmax(0,1.6fr)'], ['Status', 'minmax(0,1fr)'], ['Last sync', 'minmax(0,1.1fr)'], ['Products listed', 'minmax(0,0.8fr)'], ['Orders today', 'minmax(0,0.7fr)'], ['Action', 'var(--rt-control)']], rows, noun: ['app', 'apps'], empty: {title: 'No app', text: ''}}))}</div>`;
}

function channelPage(ctx, params) {
  const c = C.loadChannels(), id = params.get('app'), app = c.apps[id];
  if (!app || app.status === 'off') return channelsPage(ctx);
  const name = C.appName(id), st = params.get('st') || 'all';
  const rows = listedOn(ctx, c, id).map(p => {
    const failed = app.failed.find(f => f.product === p.code), hidden = app.hidden.includes(p.code), stock = saleableUnits(ctx.demo, p.code);
    const word = failed ? 'Not taken' : hidden ? 'Hidden' : !stock ? 'No stock' : 'Showing';
    const tone = {'Not taken': 'danger', Hidden: 'neutral', 'No stock': 'warning', Showing: 'success'}[word];
    return {text: p.name, f: {st: word}, cells: [
      nameCell({title: p.name, sub: failed ? failed.why : p.code, image: p.image || '', route: 'f75.sell-as', query: {product: p.code, app: id}}),
      numCell(money(p.price)), numCell(money(C.appPrice(app, p.price))), numCell(String(stock)), statusCell([tone, word]),
      menuCell(`l-${p.code}`, `Actions for ${p.name}`, [may() ? {label: hidden ? 'Show on the app' : 'Hide from the app', icon: 'pause', route: 'f75.hide-saving', query: {app: id, product: p.code, run: '1'}} : null,
        {label: 'Where it is sold', icon: 'store', route: 'f75.sell-as', query: {product: p.code, app: id}}])]};
  });
  const bar = filterBar({q: params.get('q') || '', search: 'Search product', filters: [{id: 'st', label: 'On the app', value: st, options: optionsOf('All', ['Showing', 'Hidden', 'No stock', 'Not taken'].map(w => ({value: w, label: w})))}]});
  const actions = !may() ? '' : app.failed.length ? button({label: 'Send them again', variant: 'primary', route: 'f75.send-saving', query: {app: id, run: '1'}})
    : app.status === 'paused' ? button({label: 'Resume selling', variant: 'primary', route: 'f75.pause-saving', query: {app: id, run: '1'}}) : '';
  const menu = may() ? moreMenu('page-more', 'App actions', [{label: 'Price on this app', icon: 'pencil', route: 'f75.price', query: {app: id}},
    {label: app.status === 'paused' ? 'Resume selling' : 'Pause selling', icon: 'pause', route: 'f75.pause-saving', query: {app: id, run: '1'}},
    {label: 'Disconnect', icon: 'trash', open: 'disconnect', danger: true}]) : '';
  const prescription = products(ctx).some(p => C.prescription(p)) ? ' Prescription medicines are never sent to apps.' : '';
  return recordPage(pageHead({back: {label: 'Sales channels', route: HOME}, title: name, lead: `${C.APP_STATUS[app.status][1]} · ${app.markup ? `${app.markup}% higher than the shop` : 'same price as the shop'} · stock last sent ${app.last}`, mainHtml: actions, menuHtml: menu}),
    wide('listed', 'What is listed', `What customers of the app see.${prescription}`, bar + pagedTable({label: 'Products on the app', cols: [['Product', 'minmax(0,1.8fr)'], ['Shop price', 'minmax(0,0.8fr)'], ['App price', 'minmax(0,0.8fr)'], ['Stock sent', 'minmax(0,0.7fr)'], ['On the app', 'minmax(0,0.9fr)'], ['Action', 'var(--rt-control)']],
      rows: shownRows(rows, {q: params.get('q') || '', picked: {st}}), page: params.get('page'), noun: ['product', 'products'], empty: noMatch('f75.channel')})),
    ask({id: 'disconnect', title: `Disconnect ${name}?`, text: 'Its products are taken off the app and no new orders come in. Old orders stay in Sales.', danger: true, yes: {label: 'Disconnect', route: 'f75.disconnect-saving', query: {app: id, run: '1'}}}));
}

function connectState(params) {
  const id = params.get('app') || 'careem';
  const s = {id, storeId: val(params, 'sid', ''), link: val(params, 'link', ''), markup: val(params, 'pct', '0')};
  s.ok = s.storeId.trim().length >= 4 && s.link.trim().length >= 6 && /^\d{1,2}$/.test(s.markup);
  return s;
}
function connectPage(ctx, params) {
  const s = connectState(params), name = C.appName(s.id);
  return formShell({back: {label: 'Sales channels', route: HOME}, title: `Connect ${name}`, lead: 'A test order is sent once it is connected. It is not a sale and uses no stock.',
    cards: formCard(`Your ${name} account`, grid(text(params, 'sid', `${name} store ID`, '', {helper: 'Shown in the app’s partner page.'}) + text(params, 'link', 'Link code', '', {helper: 'The code the app gave you. It is not shown again.'}))) +
      formCard('Price on the app', grid(text(params, 'pct', 'Percentage higher than the shop', '0', {helper: 'For apps that charge a commission. 0 keeps the shop price.'}))),
    main: button({label: 'Connect', variant: 'primary', route: 'f75.connect-saving', query: {...keep(params), app: s.id, run: '1'}, disabled: !s.ok})});
}
function pricePage(ctx, params) {
  const c = C.loadChannels(), id = params.get('app'), app = c.apps[id];
  if (!app) return channelsPage(ctx);
  const pct = val(params, 'pct', app.markup);
  return formShell({back: {label: C.appName(id), route: 'f75.channel', query: {app: id}}, title: `Price on ${C.appName(id)}`, lead: 'Prices are rounded to the nearest 0.50.',
    cards: formCard('Price on the app', grid(text(params, 'pct', 'Percentage higher than the shop', app.markup, {error: /^\d{1,2}$/.test(pct) ? '' : 'Enter 0 to 99.'}))),
    main: button({label: 'Save changes', variant: 'primary', route: 'f75.price-saving', query: {app: id, pct, run: '1'}, disabled: !/^\d{1,2}$/.test(pct)})});
}

function sellAsPage(ctx, params) {
  const c = C.loadChannels(), code = params.get('product'), p = products(ctx).find(x => x.code === code);
  if (!p) return channelsPage(ctx);
  const app = params.get('app'), back = app ? {label: C.appName(app), route: 'f75.channel', query: {app}} : {label: p.name, route: 'f12.view-product-details', query: {product: code}};
  const rx = C.prescription(p), as = val(params, 'as', C.soldAs(c, code));
  return formShell({back, title: 'Where it is sold', lead: p.name, note: rx ? notice({title: 'A prescription medicine is sold in the store only. It is never sent to an app.'}) : '',
    cards: formCard('Sell as', grid(choiceField({id: 'as', label: 'Sold', value: rx ? 'store' : as, options: (rx ? ['store'] : Object.keys(C.SOLD_AS)).map(v => ({value: v, label: C.SOLD_AS[v]}))}))),
    main: button({label: 'Save changes', variant: 'primary', route: 'f75.sell-as-saving', query: {product: code, ...(app ? {app} : {}), as: rx ? 'store' : as, run: '1'}, disabled: !may()})});
}

// ---------- the writes ----------
function write(params, back, saved, change) {
  const c = C.loadChannels();
  if (params.get('run') !== '1' || !may()) { goTo(HOME); return; }
  const to = change(c, c.apps[params.get('app')]);
  C.saveChannels(c);
  goTo(back, {...(params.get('app') ? {app: params.get('app')} : {}), saved: to || saved});
}
const WRITES = {
  'f75.connect-saving': (ctx, params) => { const s = connectState(params); if (!s.ok) { goTo('f75.connect', keep(params)); return; }
    write(params, 'f75.channel', 'connected', (c, a) => { Object.assign(a, {status: 'connected', storeId: s.storeId.trim(), markup: Number(s.markup), last: '18 Oct, just now', hidden: [], failed: []}); }); },
  'f75.pause-saving': (ctx, params) => write(params, 'f75.channel', 'paused', (c, a) => { const on = a.status === 'paused'; a.status = on ? (a.failed.length ? 'failed' : 'connected') : 'paused'; return on ? 'resumed' : 'paused'; }),
  'f75.disconnect-saving': (ctx, params) => write(params, HOME, 'disconnected', (c, a) => { Object.assign(a, {status: 'off', storeId: '', last: '', hidden: [], failed: []}); }),
  'f75.send-saving': (ctx, params) => write(params, 'f75.channel', 'sent', (c, a) => { Object.assign(a, {status: 'connected', failed: [], last: '18 Oct, just now'}); }),
  'f75.hide-saving': (ctx, params) => write(params, 'f75.channel', 'hidden', (c, a) => { const code = params.get('product'), was = a.hidden.includes(code); a.hidden = was ? a.hidden.filter(x => x !== code) : [...a.hidden, code]; return was ? 'shown' : 'hidden'; }),
  'f75.price-saving': (ctx, params) => write(params, 'f75.channel', 'price', (c, a) => { if (/^\d{1,2}$/.test(params.get('pct'))) a.markup = Number(params.get('pct')); }),
  'f75.sell-as-saving': (ctx, params) => {
    const c = C.loadChannels(), code = params.get('product'), as = params.get('as');
    if (params.get('run') === '1' && may() && C.SOLD_AS[as]) { c.soldAs[code] = as; C.saveChannels(c); }
    goTo('f75.sell-as', {product: code, ...(params.get('app') ? {app: params.get('app')} : {}), saved: 'sellas'});
  },
};
const PAGES = {'f75.channels': channelsPage, 'f75.channel': channelPage, 'f75.connect': connectPage, 'f75.price': pricePage, 'f75.sell-as': sellAsPage};

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (WRITES[route]) { WRITES[route](ctx, params); return; }
    showMain((PAGES[route] || channelsPage)(ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}
mount({defaultRoute: HOME, render});
