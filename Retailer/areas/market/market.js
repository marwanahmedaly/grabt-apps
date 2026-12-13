// Marketplace (owner, 25 Nov 2026): flow 64, the retailer's side of the customer shop. What the retailer does here and in Sales is what customers see:
// which approved offers are shown, how many units they can buy, whether they can buy together, whether the marketplace is open at all, and what happens to
// their order (a hand-over or a cancel in Sales reaches their Orders). Ratings and reports come back from the customer app (components/market-feedback.js).
// Everything is read from the stores: offers (components/offers-data.js), Inventory, Sales orders, and the customer app's own records.
import {rankIn, shareRank} from '../../components/rank.js';
import {businessOf} from '../../components/settings-data.js';
import {mount} from '../../components/app.js';
import {esc, button, formField, emptyBlock, notice} from '../../components/ui.js';
import {loadAll as loadStores, catalogOf, applyStored} from '../../components/pricing-data.js';
import {loadCtx, buildFrame, by, card, facts, editable, setToast, showMain, ready, goTo, bindDates} from '../team/team-frame.js';
import {pageHead, moreMenu, nameCell, figures, part, wide} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, textCell, numCell, statusCell, actCell, factsPanel, recordHead, recordPage} from '../../components/list-parts.js';
import * as More from './market-more.js';
import {AREA_TABS, marketTabs, marketHead} from '../../components/market-tabs.js';
import {loadMarket} from '../../components/market-store.js';
import {has, firstTab} from '../../components/access.js';
import * as K from '../../components/market-store.js';
import * as O from '../../components/offers-data.js';
import {loadSales} from '../../components/sales-data.js';
import {hiddenReason, marketOrders, shopCodeOf, shopOrderIdOf} from '../../components/market-data.js';
import {loadJson} from '../../components/data.js';
import * as S5 from '../offers/offer-sections.js';
import {ratingOfBatch, marketReports, handleReport, setExampleOrders} from '../../components/market-feedback.js';

const {money, showDate} = O;
const {BACK, blockedPage, missingPage, formPage, noRows, photoOf} = More;
const n1 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const TOASTS = {...More.TOASTS_MORE, shown: 'Shown to customers in the marketplace', hidden: 'Hidden from the marketplace', listing: 'Listing changed', paused: 'Marketplace paused: customers cannot order', opened: 'Marketplace is open again', handled: 'Report marked as handled'};
const TABS = AREA_TABS;
const offerIn = (ctx, params) => O.offerOf(ctx.O, params.get('offer') || '') || null;
const mayEdit = (ctx, o) => !!o && O.mayChangeOffer(ctx.T, by(), o);

function figures0(ctx) {
  const S = loadSales(), live = ctx.O.offers.filter(o => O.isLive(o, ctx.demo)), shown = live.filter(o => !hiddenReason(o, ctx.demo)), orders = marketOrders(S);
  const rates = shown.map(o => ratingOfBatch(o.batch, S)).filter(Boolean), votes = rates.reduce((n, r) => n + r.count, 0), up = rates.reduce((n, r) => n + r.up, 0);
  return {S, live, shown, orders, open: orders.filter(o => o.status === 'open'), reports: marketReports(S), rating: votes ? {percent: Math.round(up * 100 / votes), count: votes} : null};
}

// ---------- the page: every Marketplace tab except At risk and Offers ----------
// With no tab the page is Store, where Marketplace opens; for a role that only handles orders it is Orders. Insight and Results are now part of Store, so their old addresses open it.
// Listings moved into Offers (plan step 3): its old address, and any tab that no longer exists, opens Offers.
const RENAMED = {insights: 'store', results: 'store'};
const tabOf = params => { const raw = params.get('tab') || firstTab('market'), v = RENAMED[raw] || raw; return TABS.some(t => t.value === v && !['at-risk', 'offers'].includes(v)) ? v : ''; };
// Promotions and Baskets moved into Offers (plan step 5): their old addresses open Offers on the matching type. Groups has its own tab again.
const MOVED = {promos: 'code', baskets: 'baskets'};
function marketPage(ctx, params) {
  const tab = tabOf(params), f = figures0(ctx), M = O.marketOf(ctx.O);
  const pausedNote = M.paused ? notice({title: 'The marketplace is paused', text: `${M.note.replace(/[.!?]+$/, '')}. Customers cannot order until it opens again.`, tone: 'warning'}) : '';
  const body = More.TABS_MORE[tab] ? More.TABS_MORE[tab](ctx, params, f) : feedbackBody(ctx, params, f);
  return `<div class="list-page">` + marketHead(ctx, More.headerAction(ctx, tab, f)) + pausedNote + marketTabs(ctx.demo, ctx.O, tab) + body + `</div>`;
}
// Customers' reports wait for an answer, so they come first, one button on each; then how each product is rated.
function feedbackBody(ctx, params, f) {
  const q = params.get('q') || '', fst = params.get('fst') || 'all';
  const open = f.reports.filter(r => r.status === 'open');
  const rank = shareRank(rankIn(businessOf().type, businessOf().city || 'Riyadh', f.rating));
  const sum = figures('Feedback', [{name: 'Customer rating', value: f.rating ? f.rating.percent + '%' : '—', note: f.rating ? n1(f.rating.count, 'rating', 'ratings') : 'No ratings yet'},
    {name: 'Rank in your area', value: rank.text, note: rank.note}, {name: 'Reports to answer', value: String(open.length), note: 'From customers'}, {name: 'Reports handled', value: String(f.reports.length - open.length), note: 'Answered by the store'}]);
  const sorted = [...f.reports].sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1));
  const reportRows = sorted.map(r => { const so = f.orders.find(o => shopOrderIdOf(o) === r.order), waiting = r.status === 'open';
    return {text: [r.order, r.kind || '', r.text, r.note || '', so ? so.id : ''].join(' '), f: {fst: waiting ? 'open' : 'handled'},
      cells: [nameCell({title: r.order, sub: so ? so.id : '', route: 'f64.report-form', query: {report: r.id}}), textCell(r.kind || r.text, r.kind ? r.text : ''), textCell(showDate(r.on)), statusCell(waiting ? ['warning', 'To answer'] : ['success', 'Handled']),
        actCell(waiting ? {label: 'Answer', lead: 'send', route: 'f64.report-form', query: {report: r.id}, aria: `Answer the report on ${r.order}`} : null)]}; });
  const reports = wide('reports', 'Reports from customers', 'Problems customers reported on their orders.', pagedTable({label: 'Customer reports', cols: [['Order', 'minmax(0,1.1fr)'], ['What happened', 'minmax(0,2.2fr)'], ['Sent', 'minmax(0,0.8fr)'], ['Status', 'minmax(0,0.9fr)'], ['Action', 'var(--size-160)']],
    rows: shownRows(reportRows, {q, picked: {fst}}), page: params.get('page'), noun: ['report', 'reports'], empty: f.reports.length ? noRows('feedback') : {title: 'No report yet', text: 'When a customer reports a problem with an order, it appears here.', lead: 'inbox'}}));
  const rated = f.live.concat(ctx.O.offers.filter(o => o.listed && !O.isLive(o, ctx.demo))).filter((o, i, a) => a.findIndex(x => x.batch === o.batch) === i);
  const ratingRows = rated.map(o => { const r = ratingOfBatch(o.batch, f.S); return {text: `${o.product} ${o.batch}`, f: {},
    cells: [nameCell({title: o.product, sub: o.batch, image: photoOf(ctx, o.productCode), route: 'f12.view-product-details', query: {product: o.productCode}, sr: o.batch}), numCell(r ? r.percent + '%' : '—'), numCell(r ? `${r.up} up, ${r.down} down` : 'None yet')]}; });
  const ratings = wide('ratings', 'Ratings by product', '', pagedTable({label: 'Ratings by product', cols: [['Product', 'minmax(0,2.4fr)'], ['Liked', 'minmax(0,0.8fr)'], ['Ratings', 'minmax(0,1fr)']],
    rows: shownRows(ratingRows, {q}), page: params.get('rp'), param: 'rp', noun: ['product', 'products'], empty: rated.length ? noRows('feedback') : {title: 'No product to rate yet', text: 'Products on offer in the marketplace show here.', lead: 'box'}}));
  return sum + filterBar({q, search: 'Search product, order or report', filters: [{id: 'fst', label: 'Report status', value: fst, options: optionsOf('All reports', [{value: 'open', label: 'To answer'}, {value: 'handled', label: 'Handled'}])}]}) + reports + ratings;
}

// ---------- show or hide, listing settings, pause ----------
function listingWrites(ctx, params) {
  const o = offerIn(ctx, params); if (!o || params.get('run') !== '1') { goTo('f8.open-active', {}); return; }
  const on = params.get('on') === 'yes', from = params.get('from') || '', tab = params.get('tab') || '';
  const kept = {...(from ? {from} : {}), ...(tab ? {tab} : {})};   // the list tab it came from, to return to
  const had = !on && o.status === 'approved' && o.listed && K.hasDependants(K.dependantsOf(ctx.M, o));
  // Hiding an offer that something depends on asks first, naming each one.
  if (had && params.get('confirm') !== '1' && !O.stopProblem(ctx.T, by(), o)) { goTo('f64.listing-hide', {offer: o.id, ...kept}); return; }
  const r = O.setListed(ctx.O, o, on, by(), ctx.T);
  if (!r.error && had) K.stopDependants(ctx.M, ctx.O, o, by(), 'The offer was hidden from the marketplace');
  const saved = r.error ? {} : {saved: on ? 'shown' : had ? 'hiddenStop' : 'hidden'};
  goTo(from === 'list' ? 'f8.open-active' : 'f8.discount-detail', from === 'list' ? {...(tab ? {tab} : {}), ...saved} : {offer: o.id, ...saved});
}
const offerPageBack = o => ({label: `Offer ${o.id}`, route: 'f8.discount-detail', query: {offer: o.id}});
function hidePage(ctx, params) {
  const o = offerIn(ctx, params), from = params.get('from') || '', tab = params.get('tab') || '';
  if (!o || o.status !== 'approved' || !o.listed) return blockedPage({back: BACK.offers, title: 'Nothing to hide', text: 'Customers do not see this offer.'});
  const why = O.stopProblem(ctx.T, by(), o);
  if (why) return blockedPage({back: offerPageBack(o), head: `Hide ${o.id} from customers`, title: 'You cannot hide this offer', text: why});
  const what = `Customers stop seeing ${o.product} in the marketplace. ${o.till === false ? 'It is not sold at the till, so it stops selling until it is shown again.' : 'The till price does not change.'}`;
  const back = from === 'list' ? {...BACK.offers, query: {...BACK.offers.query, ...(tab ? {tab} : {})}} : offerPageBack(o);
  return formPage({back, title: `Hide ${o.id} from customers`, lead: `${o.product} · ${o.batch}`, body: card('What happens', `<p class="card-text">${esc(what)}</p>`) + S5.stopsCard(ctx, o, 'Hiding the offer also ends these. Showing it again does not bring them back.'),
    cancel: button({label: 'Cancel', variant: 'secondary', route: back.route, query: back.query}), save: button({label: 'Hide from customers', variant: 'primary', route: 'f64.listing-saving', query: {offer: o.id, on: 'no', confirm: '1', run: '1', ...(from ? {from} : {}), ...(tab ? {tab} : {})}})});
}
function settingsState(ctx, params, o) {
  const units = params.has('units') ? params.get('units') : (o.shopUnits ? String(o.shopUnits) : '');
  return {units, group: o.group !== false, e: O.listingProblems(ctx.demo, o, {units})};
}
function settingsPage(ctx, params) {
  const o = offerIn(ctx, params);
  if (!o) return missingPage({back: BACK.offers, title: 'Offer not found'});
  if (o.status !== 'approved') return blockedPage({back: offerPageBack(o), title: 'This offer is not active', text: 'Only an active offer has a marketplace listing.'});
  if (!mayEdit(ctx, o)) return blockedPage({back: offerPageBack(o), head: 'Marketplace settings', title: 'You cannot change these settings', text: o.by === by().name ? O.changeProblem(ctx.T, by(), o) : 'Ask someone who runs the marketplace, or the person who asked for the discount.'});
  const st = settingsState(ctx, params, o), show = params.has('units') || params.get('check') === '1', b = O.batchOf(ctx.demo, o.batch), cap = b ? Math.max(0, b.onHand) : 0;
  const u = editable(formField({id: 'f-units', label: 'Units for customers (optional)', value: st.units, error: show && st.e.units ? st.e.units : '', helper: `Empty offers all ${O.shopUnitsOf({...o, shopUnits: null}, ctx.demo)} that can be sold.`}), 'f-units', 'units');
  return formPage({back: offerPageBack(o), title: 'Marketplace settings', lead: `${o.product} · ${o.batch}`,
    body: card('What customers see', facts([['Price', `${money(O.priceAt(o.original, o.rate))} (${o.rate}% off ${money(o.original)})`], ['Units in the batch', String(cap)]])) + card('Units for customers', `<p class="card-text">Keep some back for the shelf by entering fewer. The group price and promo code are set on the offer’s page.</p><div class="form-grid">${u}</div>`),
    cancel: button({label: 'Cancel', variant: 'secondary', route: 'f8.discount-detail', query: {offer: o.id}}), save: button({label: 'Save changes', variant: 'primary', route: 'f64.listing-settings-saving', query: {offer: o.id, units: st.units, run: '1'}, disabled: Object.keys(st.e).length > 0})});
}
function settingsWrites(ctx, params) {
  const o = offerIn(ctx, params); if (!o || params.get('run') !== '1') { goTo(o ? 'f64.listing-settings' : 'f8.open-active', o ? {offer: o.id} : {}); return; }
  const st = settingsState(ctx, params, o), r = O.setListing(ctx.O, ctx.demo, o, {units: st.units, group: st.group}, by(), ctx.T);
  goTo(r.error ? 'f64.listing-settings' : 'f8.discount-detail', r.error ? {offer: o.id, units: st.units, check: '1'} : {offer: o.id, saved: 'listing'});
}
function pausePage(ctx, params) {
  const note = params.get('note') || '', show = params.has('note') || params.get('check') === '1';
  if (!O.mayRunMarket(ctx.T, by())) return blockedPage({back: BACK.store, head: 'Pause the marketplace', title: 'You cannot pause the marketplace', text: 'Ask someone who runs the marketplace.'});
  const short = note.trim().length < 3, f = editable(formField({id: 'f-note', label: 'Why is it paused? (required)', value: note, error: show && short ? 'Say why: customers see the reason.' : '', helper: 'Customers read this reason.'}), 'f-note', 'note');
  return formPage({back: BACK.store, title: 'Pause the marketplace', lead: ctx.sub,
    body: card('While it is paused', '<p class="card-text">Customers cannot order. Orders already placed stay in Sales and still need to be prepared. Till prices do not change. Nothing is hidden or deleted, and you can open the marketplace again at any time.</p>') + card('The reason', `<div class="form-grid">${f}</div>`),
    cancel: button({label: 'Cancel', variant: 'secondary', route: 'f64.listings', query: {tab: 'store'}}), save: button({label: 'Pause the marketplace', variant: 'primary', route: 'f64.pause-saving', query: {note, run: '1'}, disabled: short})});
}
function pauseWrites(ctx, route, params) {
  if (params.get('run') !== '1') { goTo('f64.listings', {tab: 'store'}); return; }
  const paused = route === 'f64.pause-saving', r = O.setMarketPaused(ctx.O, paused, params.get('note') || '', by(), ctx.T);
  goTo(r.error && paused ? 'f64.pause-form' : 'f64.listings', r.error ? (paused ? {note: params.get('note') || '', check: '1'} : {tab: 'store'}) : {tab: 'store', saved: paused ? 'paused' : 'opened'});
}
// ---------- a customer's report ----------
function reportPage(ctx, params) {
  const f = figures0(ctx), r = f.reports.find(x => x.id === params.get('report')) || null;
  if (!r) return missingPage({back: BACK.feedback, title: 'Report not found', text: 'Open it from Feedback.'});
  const note = params.get('note') || '', so = f.orders.find(o => shopOrderIdOf(o) === r.order), waiting = r.status === 'open';
  const dots = moreMenu('page-more', 'Report actions', so ? [{label: 'View order', icon: 'receipt', route: 'f62.order-view', query: {order: so.id, from: 'market'}}] : []);
  const wrote = [['Order', so ? `${so.id} (shop ${r.order})` : r.order], r.kind ? ['About', r.kind] : null, ['Sent', showDate(r.on)], ['Message', r.text]];
  if (!waiting) return recordPage(recordHead({back: BACK.feedback, title: `Report on order ${r.order}`, state: ['success', 'Handled'], line: ctx.sub, menuHtml: dots}),
    part('wrote', 'What the customer wrote', '', factsPanel(wrote)), part('handled', 'Handled', '', factsPanel([['By', r.handledBy || ''], ['On', showDate(r.handledOn || r.on)], r.note ? ['What was done', r.note] : null,
      r.refund ? ['Refunded', `${money(Math.round(r.refund * 100))}, ${r.paidBy === 'store' ? 'taken from your next payout' : 'paid by Grabt'}`] : null,
      r.storeBy ? ['The store had answered', `${r.storeBy}${r.storeNote ? `: ${r.storeNote}` : ''}`] : null].filter(Boolean))));
  const n = editable(formField({id: 'f-note', label: 'What you did (optional)', value: note, helper: 'Kept with the report.'}), 'f-note', 'note');
  return pageHead({back: BACK.feedback, title: `Report on order ${r.order}`, leadHtml: '<span class="mk-state is-warning"><i aria-hidden="true"></i>To answer</span>', menuHtml: dots}) +
    `<div class="stack">${card('What the customer wrote', facts(wrote.filter(Boolean).map(([k, v]) => [k, esc(v)])))}${card('Mark it as handled', `<div class="form-grid">${n}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f64.listings', query: {tab: 'feedback'}})}${button({label: 'Mark as handled', variant: 'primary', route: 'f64.report-saving', query: {report: r.id, note, run: '1'}})}</div>`;
}
function reportWrites(ctx, params) {
  const r = marketReports(loadSales()).find(x => x.id === params.get('report'));
  if (r && r.status === 'open' && params.get('run') === '1') handleReport(r.id, by().name, params.get('note') || '');
  goTo('f64.listings', {tab: 'feedback', ...(r && params.get('run') === '1' ? {saved: 'handled'} : {})});
}

function render({route, found, params}) {
  return Promise.all([loadCtx(), loadStores(), loadJson('shop-orders.json'), loadJson('catalog.json')]).then(([ctx, [pricing, demo], shopOrders, cat]) => {
    ctx.products = catalogOf(pricing, cat.products).map(p => applyStored(pricing, p));
    setExampleOrders(shopOrders.orders);
    ctx.demo = demo; ctx.O = O.loadOffers(); ctx.M = loadMarket(); ctx.S = loadSales(); ctx.sub = `${ctx.branch} · 18 Oct 2026`; bindDates();
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const W = {'f64.listing-saving': () => listingWrites(ctx, params), 'f64.listing-settings-saving': () => settingsWrites(ctx, params), 'f64.pause-saving': () => pauseWrites(ctx, route, params), 'f64.resume-saving': () => pauseWrites(ctx, route, params), 'f64.report-saving': () => reportWrites(ctx, params)};
    if (W[route]) return W[route]();
    // Decision outcomes are part of Store.
    if (route === 'f54.outcomes') { goTo('f8.open-active', {view: 'results', ...(params.get('q') ? {q: params.get('q')} : {})}); return; }
    // Marketplace orders are on Orders now; an old address of the tab opens it there.
    if (route === 'f64.listings' && params.get('tab') === 'orders') { goTo('f62.orders', {src: 'market', ...Object.fromEntries(['q', 'st', 'saved'].filter(k => params.get(k)).map(k => [k, params.get(k)]))}); return; }
    if (route === 'f64.listings' && !tabOf(params)) { const saved = params.get('saved'), type = MOVED[params.get('tab')]; goTo('f8.open-active', {...(type ? {type} : {}), ...(saved ? {saved} : {})}); return; }
    if (route.startsWith('f64.') && More.writes(ctx, route, params)) return;
    const pages = {...More.pages, 'f64.listings': marketPage, 'f64.listing-settings': settingsPage, 'f64.listing-hide': hidePage, 'f64.pause-form': pausePage, 'f64.report-form': reportPage};
    showMain((pages[route] || marketPage)(ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}

mount({defaultRoute: 'f64.listings', render});
