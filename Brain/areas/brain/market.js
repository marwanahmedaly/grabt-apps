// Marketplace (listings, orders, offers, ratings, photo checks), Delivery (Grabt's drivers only) and Shoppers.
import {button, notice} from '../../components/ui.js';
import {nameCell, figures, part, panel, wide, moreMenu, totals} from '../../components/retail-parts.js';
import {textCell, numCell, statusCell, menuCell, actCell, factsPanel, historyTable, pagedTable, recordHead, recordPage, missingPage} from '../../components/list-parts.js';
import * as B from '../../components/brain-data.js';
import {head, section, tabRow, listOf, mainButton, textLink, confirmWindow, toForm, cannot} from './frame.js';
import {moneyFigure} from './home.js';
import {LISTING} from './stores.js';

const options = map => Object.entries(map).map(([k, v]) => [k, v[1]]);
const countryFilter = {id: 'c', label: 'Country', all: 'All countries', options: Object.entries(B.COUNTRIES).map(([k, v]) => [k, v.name])};
// Only the stores that have a row in this list, so no choice leads to nothing.
const storeFilter = rows => ({id: 's', label: 'Store', all: 'All stores', options: B.stores().filter(s => rows.some(r => r.store === s.id)).map(s => [s.id, s.name])});
const inScope = x => B.here(B.storeOf(x.store).country);
const TYPE = {pickup: 'Pickup', delivery: 'Delivery', group: 'Group delivery'};
const OFFER = {showing: ['success', 'Showing'], scheduled: ['neutral', 'Scheduled'], paused: ['warning', 'Paused'], ended: ['neutral', 'Ended']};
const orderStatus = o => (o.late && ['toassign', 'assigned', 'road'].includes(o.status) ? ['danger', 'Late'] : B.ORDER_STATUS[o.status]);
const MARKET_TABS = [['listings', 'Listings'], ['orders', 'Orders'], ['offers', 'Bundles and codes'], ['ratings', 'Ratings'], ['checks', 'Checks']];

export function marketPage(params) {
  const tab = MARKET_TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'listings';
  const D = B.load(), may = B.may('market.moderate');
  const listings = B.listings().filter(inScope), checks = listings.filter(l => l.flag), orders = B.marketOrders().filter(inScope).sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id));
  const sum = figures('Marketplace in short', [
    {name: 'Showing now', value: String(listings.filter(l => l.status === 'showing').length)},
    {name: 'Orders today', value: String(orders.filter(o => o.on === B.TODAY_ISO).length)},
    moneyFigure('Sold today', c => orders.filter(o => o.on === B.TODAY_ISO && B.storeOf(o.store).country === c).reduce((n, o) => n + o.subtotal, 0)),
    {name: 'Photos to check', value: String(checks.length), route: 'b.market', query: {tab: 'checks'}},
  ]);
  const base = {params, route: 'b.market', query: {tab}};
  const listingRow = l => { const s = B.storeOf(l.store); return {text: `${l.product} ${s.name}`, f: {st: l.status, c: s.country, s: s.id}, cells: [nameCell({title: l.product, sub: l.branch, image: l.image, route: 'b.listing', query: {id: l.id}}), textCell(s.name), numCell(B.money(l.price, s.country), `was ${B.money(l.was, s.country)}`), numCell(l.qty), statusCell(LISTING[l.status])]}; };
  const listingCols = [['Product', 'minmax(0,1.8fr)'], ['Store', 'minmax(0,1.3fr)'], ['Price', 'minmax(0,1.1fr)'], ['Left', 'minmax(0,0.6fr)'], ['Status', 'minmax(0,0.9fr)']];
  let body = '';
  if (tab === 'listings') {
    body = listOf({...base, label: 'Listings', search: 'Search product or store', noun: ['listing', 'listings'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(LISTING)}, storeFilter(listings), countryFilter], cols: listingCols, rows: listings.map(listingRow), empty: {title: 'No listing yet', text: 'What stores put on sale shows here.', lead: 'store'}});
  } else if (tab === 'orders') {
    body = listOf({...base, label: 'Orders', search: 'Search order, store or shopper', noun: ['order', 'orders'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(B.ORDER_STATUS)}, {id: 'k', label: 'Type', all: 'All types', options: Object.entries(TYPE)}, {id: 'by', label: 'Delivered by', all: 'Everyone', options: [['grabt', 'Grabt'], ['store', 'The store']]}, storeFilter(orders)],
      cols: [['Order', 'minmax(0,1fr)'], ['Store', 'minmax(0,1.5fr)'], ['Type', 'minmax(0,1fr)'], ['Total', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)']],
      rows: orders.map(o => { const s = B.storeOf(o.store), c = B.buyerName(o); return {text: `${o.id} ${s.name} ${c}`, f: {st: o.status, k: o.type, s: s.id, by: o.type === 'pickup' ? '' : o.by}, cells: [nameCell({title: o.id, sub: B.day(o.on), route: 'b.order', query: {id: o.id}}), textCell(s.name, c), textCell(TYPE[o.type]), numCell(B.money(o.total, s.country)), statusCell(orderStatus(o))]}; }),
      empty: {title: 'No order yet', text: 'Shoppers’ orders show here.', lead: 'bag'}});
  } else if (tab === 'offers') {
    const offers = B.offers().filter(inScope);
    body = listOf({...base, label: 'Bundles and codes', search: 'Search offer or store', noun: ['offer', 'offers'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(OFFER)}, {id: 'k', label: 'Kind', all: 'All kinds', options: ['Fire offer', 'Bundle', 'Group order', 'Promotion code']}, storeFilter(offers)],
      cols: [['Offer', 'minmax(0,1.8fr)'], ['Store', 'minmax(0,1.3fr)'], ['Price', 'minmax(0,1fr)'], ['Sold', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']],
      rows: offers.map(o => { const s = B.storeOf(o.store); return {text: `${o.title} ${s.name}`, f: {st: o.status, k: o.kind, s: s.id}, cells: [textCell(o.title, `${o.kind} · ${o.status === 'ended' ? 'ended' : 'ends'} ${B.day(o.ends)}`), textCell(s.name, o.why || ''), numCell(o.off ? `${o.off}% off` : o.price === null ? 'Not priced' : B.money(o.price, s.country)), numCell(o.qty ? `${o.sold} of ${o.qty}` : o.sold || '—'), statusCell(OFFER[o.status]),
        menuCell(`offer-${o.id}`, `Actions for ${o.title}`, !may || o.status === 'ended' ? [] : o.own ? [o.mayStop && {label: 'Pause', icon: 'pause', route: 'b.market', query: {tab, do: 'offer', id: o.id, to: 'paused'}}, o.mayShow && {label: 'Show again', icon: 'check', route: 'b.market', query: {tab, do: 'offer', id: o.id, to: 'showing'}}].filter(Boolean) : [{label: o.status === 'paused' ? 'Show again' : 'Pause', icon: o.status === 'paused' ? 'check' : 'pause', route: 'b.market', query: {tab, do: 'offer', id: o.id, to: o.status === 'paused' ? 'showing' : 'paused'}}, {label: 'End offer', icon: 'x', route: 'b.market', query: {tab, do: 'offer', id: o.id, to: 'ended'}, danger: true}])]}; }),
      empty: {title: 'No offer yet', text: 'Fire offers, bundles and group orders show here.', lead: 'percent'}});
  } else if (tab === 'ratings') {
    const ratings = B.ratings().filter(inScope);
    body = listOf({...base, label: 'Ratings', search: 'Search product or store', noun: ['rating', 'ratings'], filters: [{id: 'v', label: 'Rating', all: 'All ratings', options: [['5', '5 stars'], ['4', '4 stars'], ['3', '3 stars'], ['2', '2 stars'], ['1', '1 star']]}, {id: 'st', label: 'Status', all: 'All statuses', options: [['showing', 'Showing'], ['hidden', 'Hidden']]}, storeFilter(ratings)],
      cols: [['Product', 'minmax(0,1.8fr)'], ['Store', 'minmax(0,1.3fr)'], ['Rating', 'minmax(0,0.8fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: ratings.map(r => ({text: `${r.product} ${B.nameOfStore(r.store)}`, f: {st: r.status, s: r.store, v: String(r.stars)}, cells: [textCell(r.product, `${B.shopperOf(r.shopper).name} · ${B.day(r.on)}`), textCell(B.nameOfStore(r.store)), textCell(`${r.stars} of 5`), statusCell(r.status === 'showing' ? ['success', 'Showing'] : ['warning', 'Hidden']),
        menuCell(`rating-${r.id}`, `Actions for rating ${r.id}`, may ? [{label: r.status === 'showing' ? 'Hide rating' : 'Show rating', icon: r.status === 'showing' ? 'x' : 'check', route: 'b.market', query: {tab, do: 'rating', id: r.id, to: r.status === 'showing' ? 'hidden' : 'showing'}}] : [])]})),
      empty: {title: 'No rating yet', text: 'What shoppers rated shows here.', lead: 'checkCircle'}});
  } else {
    body = listOf({...base, label: 'Photos to check', search: 'Search product or store', noun: ['photo', 'photos'], filters: [{id: 'r', label: 'Risk', all: 'All', options: ['High', 'Medium']}],
      cols: [['Product', 'minmax(0,1.8fr)'], ['Store', 'minmax(0,1.3fr)'], ['Why', 'minmax(0,2.2fr)'], ['Risk', 'minmax(0,0.9fr)']],
      rows: checks.map(l => ({text: `${l.product} ${B.nameOfStore(l.store)}`, f: {r: l.flag.score}, cells: [nameCell({title: l.product, sub: l.branch, image: l.image, route: 'b.listing', query: {id: l.id}}), textCell(B.nameOfStore(l.store)), textCell(l.flag.reason), statusCell(l.flag.score === 'High' ? ['danger', 'High risk'] : ['warning', 'Some risk'])]})),
      empty: {title: 'No photo to check', text: 'An expiry photo that may be false shows here.', lead: 'checkCircle'}});
  }
  return section(head('Marketplace') + tabRow('Marketplace sections', 'b.market', MARKET_TABS.map(([k, l]) => [k, l, k === 'checks' ? checks.length : 0]), tab) + (may ? '' : cannot('market.moderate')) + sum + body);
}

export function listingPage(params) {
  const l = B.listingOf(params.get('id')), back = {label: 'Marketplace', route: 'b.market'};
  if (!l) return missingPage(back, 'Listing not found', 'Open it from Marketplace.');
  const s = B.storeOf(l.store), may = B.may('market.moderate'), gone = l.status === 'removed';
  const main = !may || gone ? '' : l.flag ? mainButton('Photo is fine', 'b.listing', {id: l.id, do: 'clear'}, 'check') : l.status === 'paused' && !s.suspended && !l.byStore ? mainButton('Show again', 'b.listing', {id: l.id, do: 'listing', to: 'showing'}) : '';
  const top = recordHead({back, title: l.product, image: l.image, state: LISTING[l.status], line: `${s.name} · ${l.branch}`, mainHtml: main,
    menuHtml: moreMenu('page-more', 'Listing actions', [{label: 'Open the store', icon: 'store', route: 'b.store', query: {id: s.id}}, may && l.status === 'showing' && {label: 'Pause listing', icon: 'pause', ...toForm('pause', {id: l.id})}, may && !gone && {label: 'Remove listing', icon: 'trash', ...toForm('remove', {id: l.id}), danger: true}])});
  const warn = l.flag ? notice({tone: l.flag.score === 'High' ? 'danger' : 'warning', title: 'This photo may be false', text: l.flag.reason}) : '';
  const about = part('about', 'Listing', 'What shoppers see.', factsPanel([['Price', B.money(l.price, s.country)], ['Before', B.money(l.was, s.country)], ['Left', String(l.qty)], ['Use by', B.day(l.useBy)], ['Branch', l.branch], ['Number', l.id], ...(l.why && l.status !== 'showing' ? [[l.status === 'removed' ? 'Removed because' : 'Paused because', l.why]] : [])]));
  return recordPage(top, may ? '' : cannot('market.moderate'), warn, about);
}

export function orderPage(params) {
  const o = B.orderOf(params.get('id')), area = B.areas().includes('delivery') ? 'delivery' : 'market';
  const back = area === 'delivery' ? {label: 'Delivery', route: 'b.delivery'} : {label: 'Marketplace', route: 'b.market', query: {tab: 'orders'}};
  if (!o) return missingPage(back, 'Order not found', 'Open it from Marketplace.');
  const s = B.storeOf(o.store), c = B.shopperOf(o.shopper), may = B.may('delivery.manage'), grabt = o.by === 'grabt' && o.type !== 'pickup', driver = B.driverOf(o.driver);
  const free = grabt ? B.driversFor(o) : [], block = grabt ? B.resendBlock(o) : '';
  const main = !may || !grabt ? '' : o.status === 'toassign' ? mainButton('Assign driver', 'b.form', {f: 'assign', id: o.id}, 'scooter') : o.status === 'failed' && !block ? mainButton('Send again', 'b.form', {f: 'assign', id: o.id}, 'send') : o.status === 'road' ? mainButton('Mark as delivered', 'b.order', {id: o.id, do: 'delivered'}) : '';
  const top = recordHead({back, title: o.id, state: orderStatus(o), line: `${s.name} · ${TYPE[o.type]} · ${B.day(o.on)}`, mainHtml: main,
    menuHtml: moreMenu('page-more', 'Order actions', [may && grabt && (o.status === 'assigned' || (o.status === 'road' && !o.own)) && {label: 'Give to another driver', icon: 'move', ...toForm('assign', {id: o.id})}, may && grabt && o.status === 'road' && {label: 'Delivery failed', icon: 'alert', ...toForm('undelivered', {id: o.id})},
      {label: 'Open the store', icon: 'store', route: 'b.store', query: {id: s.id}}, B.areas().includes('shoppers') && !o.own && {label: 'Open the shopper', icon: 'user', route: 'b.shopper', query: {id: c.id}}, may && grabt && !o.own && ['toassign', 'failed'].includes(o.status) && {label: 'Cancel order', icon: 'x', ...toForm('cancel', {id: o.id}), danger: true}])});
  const warn = o.reason ? notice({tone: o.status === 'failed' ? 'danger' : 'info', title: o.status === 'failed' ? 'Delivery failed' : 'Cancelled', text: [o.reason, block].filter(Boolean).join('. ').replace('..', '.')}) : o.late ? notice({tone: 'danger', title: 'This order is late', text: o.driver ? `It is with ${driver ? driver.name : 'the store’s driver'}.` : 'No driver has it yet.'}) : o.status === 'assigned' ? notice({title: 'Waiting at the store', text: `${driver.name} collects it. The store checks the driver’s code and hands it over.`}) : !grabt && o.type !== 'pickup' ? notice({title: 'The store delivers this order', text: 'Its own drivers carry it. Open the store to follow it.'}) : '';
  const who = part('who', 'Order', 'Who ordered and who carries it.', factsPanel([['Shopper', B.buyerName(o)], ['City', c.city], ...(o.address ? [['Address', o.address]] : []), ['Store', textLink(s.name, 'b.store', {id: s.id}), 'html'], ['Pays by', o.pay === 'card' ? 'Card, already paid' : 'Cash'], o.type === 'pickup' ? ['Pickup', 'At the store'] : ['Driver', grabt ? (driver ? driver.name : free.length ? 'Not assigned' : 'No driver is working there') : o.storeDriver ? `${o.storeDriver}, the store’s own` : 'The store’s own driver']]));
  const at = o.own && grabt && (o.handover || o.goodsBack) ? part('at', 'At the store', 'The driver pays for the goods of a cash order when they collect it.', factsPanel([...(o.handover ? [['Handed over', `${B.day(o.handover.on)}, ${o.handover.at}`], ['By', o.handover.by], ['The driver paid', o.handover.paid ? B.money(o.handover.paid / 100, s.country) : 'Nothing, paid by card']] : []), ...(o.status === 'failed' ? [['Goods', o.goodsBack ? `Back in the store, ${o.goodsBack.at}` : 'Still with the driver']] : [])])) : '';
  const sum = part('sum', 'Amounts', 'The shopper pays the items, the delivery and the service fee.', panel(totals([['Items', B.money(o.subtotal, s.country)], ['Delivery', B.money(o.delivery, s.country)], ...(o.service ? [['Service fee', B.money(o.service, s.country)]] : []), ['Total', B.money(o.total, s.country), 'total']])));
  return recordPage(top, warn, who, at, sum);
}

/* ---------- Delivery ---------- */
export const DRIVER = {on: ['success', 'Active'], off: ['neutral', 'Off'], invited: ['neutral', 'Invited'], suspended: ['danger', 'Suspended']};
const DELIVERY_TABS = [['assign', 'To assign'], ['road', 'On the road'], ['offices', 'Delivery offices'], ['closing', 'Closing and collection'], ['drivers', 'Drivers'], ['points', 'Start points']];

export function deliveryPage(params) {
  const tab = DELIVERY_TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'assign';
  const D = B.load(), may = B.may('delivery.manage'), orders = B.grabtOrders();
  const waiting = orders.filter(o => o.status === 'toassign' || o.status === 'failed'), road = orders.filter(o => ['assigned', 'road'].includes(o.status)), drivers = D.drivers.filter(d => B.here(d.country));
  const due = B.closings().filter(x => B.closingState(x) !== 'paid');
  const sum = figures('Delivery in short', [
    {name: 'To assign', value: String(waiting.length), route: 'b.delivery', query: {tab: 'assign'}},
    {name: 'On the road', value: String(road.length), note: `${road.filter(o => o.late).length} late`, route: 'b.delivery', query: {tab: 'road'}},
    {name: 'Drivers working', value: String(drivers.filter(d => d.status === 'on').length), note: `of ${drivers.length}`},
    moneyFigure('Offices owe us', c => due.filter(x => B.officeOf(x.office).country === c).reduce((n, x) => n + Math.max(0, B.netOfClosing(x)), 0), {route: 'b.delivery', query: {tab: 'closing'}}),
  ]);
  const base = {params, route: 'b.delivery', query: {tab}};
  let body = '';
  if (tab === 'assign' || tab === 'road') {
    const list = tab === 'assign' ? waiting : road;
    body = listOf({...base, label: tab === 'assign' ? 'Orders to assign' : 'Orders on the road', search: 'Search order or store', noun: ['order', 'orders'], filters: [countryFilter],
      cols: [['Order', 'minmax(0,1fr)'], ['From', 'minmax(0,1.4fr)'], ['To', 'minmax(0,1.2fr)'], [tab === 'road' ? 'Driver' : 'Total', 'minmax(0,1.2fr)'], ['Status', 'minmax(0,1fr)'], ['', 'minmax(0,0.8fr)']],
      rows: list.map(o => { const s = B.storeOf(o.store), c = B.shopperOf(o.shopper), d = B.driverOf(o.driver); return {text: `${o.id} ${s.name}`, f: {c: s.country}, cells: [nameCell({title: o.id, sub: TYPE[o.type], route: 'b.order', query: {id: o.id}}), textCell(s.name), textCell(B.buyerName(o), o.address || c.city), tab === 'road' ? textCell(d.name, d.phone) : numCell(B.money(o.total, s.country)), statusCell(orderStatus(o)),
        actCell(may ? (tab === 'assign' ? (B.resendBlock(o) ? null : {label: 'Assign', route: 'b.form', query: {f: 'assign', id: o.id}, aria: `Assign ${o.id}`}) : o.status === 'assigned' ? null : {label: 'Delivered', route: 'b.delivery', query: {tab, do: 'delivered', id: o.id}, aria: `Delivered, ${o.id}`}) : null)]}; }),
      empty: tab === 'assign' ? {title: 'Nothing to assign', text: 'New delivery orders show here.', lead: 'checkCircle'} : {title: 'Nothing on the road', text: 'Orders with a driver show here.', lead: 'scooter'}});
  } else if (tab === 'offices') {
    body = listOf({...base, label: 'Delivery offices', search: 'Search office or city', noun: ['office', 'offices'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: [['active', 'Active'], ['suspended', 'Suspended']]}, countryFilter],
      cols: [['Office', 'minmax(0,1.8fr)'], ['Contact', 'minmax(0,1.3fr)'], ['Drivers', 'minmax(0,0.7fr)'], ['Grabt’s share', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows: B.offices().map(o => ({text: `${o.name} ${o.city}`, f: {st: o.status, c: o.country}, cells: [nameCell({title: o.name, sub: o.city, route: 'b.office', query: {id: o.id}}), textCell(o.contact, o.phone), numCell(B.driversOf(o.id).length), numCell(`${B.shareRateOf(o.id)}%`), statusCell(o.status === 'active' ? ['success', 'Active'] : ['danger', 'Suspended'])]})),
      empty: {title: 'No delivery office yet', text: 'Offices that deliver for Grabt show here.', lead: 'scooter'}});
  } else if (tab === 'closing') {
    const list = B.closings().filter(x => B.here(B.officeOf(x.office).country));
    body = listOf({...base, label: 'Closing and collection', search: 'Search office', noun: ['week', 'weeks'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(B.CLOSING_STATUS)}, countryFilter],
      cols: [['Office', 'minmax(0,1.7fr)'], ['Deliveries', 'minmax(0,0.7fr)'], ['Delivery fees', 'minmax(0,0.9fr)'], ['Grabt’s share', 'minmax(0,0.9fr)'], ['To collect', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows: list.map(x => { const o = B.officeOf(x.office), net = B.netOfClosing(x); return {text: o.name, f: {st: B.closingState(x), c: o.country}, cells: [nameCell({title: o.name, sub: `${B.day(x.from)} – ${B.day(x.to)}`, route: 'b.closing', query: {id: x.id}}), numCell(x.deliveries), numCell(B.money(x.fees, o.country)), numCell(B.money(B.shareOf(x), o.country)), numCell(`${net >= 0 ? '' : 'Grabt pays '}${B.money(Math.abs(net), o.country)}`), statusCell(B.CLOSING_STATUS[B.closingState(x)])]}; }),
      empty: {title: 'Nothing to close', text: 'A week shows here when an office has delivered.', lead: 'wallet'}});
  } else if (tab === 'drivers') {
    body = listOf({...base, label: 'Drivers', search: 'Search driver or city', noun: ['driver', 'drivers'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(DRIVER)}, countryFilter],
      cols: [['Driver', 'minmax(0,1.8fr)'], ['Office', 'minmax(0,1.4fr)'], ['Orders now', 'minmax(0,0.9fr)'], ['Phone', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows: drivers.map(d => ({text: `${d.name} ${d.city}`, f: {st: d.status, c: d.country}, cells: [nameCell({title: d.name, sub: d.city, route: 'b.driver', query: {id: d.id}}), textCell(B.officeOf(d.office)?.name || '—'), numCell(B.ordersNow(d.id)), textCell(d.phone), statusCell(DRIVER[d.status])]})),
      empty: {title: 'No driver yet', text: 'Add the first driver of an office.', lead: 'scooter'}});
  } else {
    body = listOf({...base, label: 'Start points', search: 'Search point or city', noun: ['point', 'points'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: [['on', 'Active'], ['off', 'Off']]}, countryFilter],
      cols: [['Start point', 'minmax(0,2fr)'], ['City', 'minmax(0,1fr)'], ['Drivers', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: D.starts.filter(p => B.here(p.country)).map(p => ({text: `${p.name} ${p.city}`, f: {st: p.active ? 'on' : 'off', c: p.country}, cells: [textCell(p.name), textCell(p.city), numCell(D.drivers.filter(d => d.start === p.id).length), statusCell(p.active ? ['success', 'Active'] : ['neutral', 'Off']),
        menuCell(`point-${p.id}`, `Actions for ${p.name}`, may ? [{label: p.active ? 'Turn off' : 'Turn on', icon: p.active ? 'pause' : 'check', route: 'b.delivery', query: {tab, do: 'point', id: p.id, to: p.active ? 'off' : 'on'}}] : [])]})),
      empty: {title: 'No start point', text: 'Add where drivers begin their day.', lead: 'pin'}});
  }
  return section(head('Delivery', {main: !may ? '' : tab === 'offices' ? mainButton('Add office', 'b.form', {f: 'office'}, 'plus') : mainButton('Add driver', 'b.form', {f: 'driver'}, 'plus'), menu: may ? [{label: 'Add start point', icon: 'pin', ...toForm('point')}] : []}) +
    tabRow('Delivery sections', 'b.delivery', DELIVERY_TABS.map(([k, l]) => [k, l, k === 'assign' ? waiting.length : k === 'road' ? road.length : k === 'closing' ? B.closings().filter(x => B.here(B.officeOf(x.office).country) && ['late', 'toclose'].includes(B.closingState(x))).length : 0]), tab) + (may ? '' : cannot('delivery.manage')) + sum + body);
}

export function driverPage(params) {
  const d = B.driverOf(params.get('id')), back = {label: 'Delivery', route: 'b.delivery', query: {tab: 'drivers'}};
  if (!d) return missingPage(back, 'Driver not found', 'Open it from Delivery.');
  const may = B.may('delivery.manage'), D = B.load();
  const top = recordHead({back, title: d.name, state: DRIVER[d.status], line: `${d.city}, ${B.COUNTRIES[d.country].name}`,
    menuHtml: moreMenu('page-more', 'Driver actions', !may ? [] : [d.status === 'suspended' ? {label: 'Let back', icon: 'undo', route: 'b.driver', query: {id: d.id, do: 'driver', to: 'off'}} : {label: 'Suspend driver', icon: 'pause', route: 'b.driver', query: {id: d.id, do: 'driver', to: 'suspended'}, danger: true}])});
  const about = part('about', 'Driver', 'On a cash order the driver pays the store, then keeps the delivery fee.', factsPanel([['Phone', d.phone], ['Delivery office', textLink(B.officeOf(d.office).name, 'b.office', {id: d.office}), 'html'], ['Starts from', D.starts.find(p => p.id === d.start).name], ['Orders now', String(B.ordersNow(d.id))], ['Delivery fees kept this week', B.money(B.feesKept(d.id), d.country)]]));
  const orders = B.marketOrders().filter(o => o.driver === d.id).sort((a, b) => b.on.localeCompare(a.on));
  const list = orders.length ? wide('orders', 'Their orders', '', pagedTable({label: 'Orders of the driver', page: params.get('page'), noun: ['order', 'orders'], cols: [['Order', 'minmax(0,1fr)'], ['Store', 'minmax(0,1.6fr)'], ['Total', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)']],
    rows: orders.map(o => ({cells: [nameCell({title: o.id, sub: B.day(o.on), route: 'b.order', query: {id: o.id}}), textCell(B.nameOfStore(o.store)), numCell(B.money(o.total, d.country)), statusCell(orderStatus(o))]}))})) : '';
  return recordPage(top, may ? '' : cannot('delivery.manage'), about, list);
}

/* ---------- Shoppers ---------- */
export const COMPLAINT = {new: ['warning', 'To answer'], answered: ['success', 'Handled'], refunded: ['neutral', 'Refunded'], refused: ['neutral', 'Rejected']};
const SHOPPER = {active: ['success', 'Active'], blocked: ['danger', 'Suspended']};

export function shoppersPage(params) {
  const tab = params.get('tab') === 'complaints' ? 'complaints' : 'shoppers', D = B.load();
  const shoppers = D.shoppers.filter(c => B.here(c.country)), complaints = B.complaints().filter(c => B.here(B.storeOf(c.storeId).country));
  const open = complaints.filter(c => c.status === 'new').length;
  const sum = figures('Shoppers in short', [{name: 'Shoppers', value: String(shoppers.length)}, {name: 'Blocked', value: String(shoppers.filter(c => c.status === 'blocked').length)}, {name: 'Complaints to answer', value: String(open), route: 'b.shoppers', query: {tab: 'complaints'}}, {name: 'Refunded', value: String(complaints.filter(c => c.status === 'refunded').length)}]);
  const body = tab === 'shoppers'
    ? listOf({params, route: 'b.shoppers', query: {tab}, label: 'Shoppers', search: 'Search name or city', noun: ['shopper', 'shoppers'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(SHOPPER)}, countryFilter],
      cols: [['Shopper', 'minmax(0,1.8fr)'], ['Joined', 'minmax(0,1fr)'], ['Orders', 'minmax(0,0.7fr)'], ['Spent', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.9fr)']],
      rows: shoppers.map(c => ({text: `${c.name} ${c.city}`, f: {st: c.status, c: c.country}, cells: [nameCell({title: c.name, sub: c.city, route: 'b.shopper', query: {id: c.id}}), textCell(B.day(c.joined)), numCell(c.orders), numCell(B.money(c.spent, c.country)), statusCell(SHOPPER[c.status])]})),
      empty: {title: 'No shopper yet', text: 'People who sign up in the shop show here.', lead: 'users'}})
    : listOf({params, route: 'b.shoppers', query: {tab}, label: 'Complaints and refunds', search: 'Search name, order or words', noun: ['complaint', 'complaints'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(COMPLAINT)}],
      cols: [['Shopper', 'minmax(0,1.3fr)'], ['Complaint', 'minmax(0,2.4fr)'], ['Order', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)']],
      rows: complaints.map(c => ({text: `${c.who} ${c.order} ${c.text}`, f: {st: c.status}, cells: [nameCell({title: c.who, sub: B.day(c.on), route: 'b.complaint', query: {id: c.id}}), textCell(c.text), textCell(c.order), statusCell(COMPLAINT[c.status])]})),
      empty: {title: 'No complaint', text: 'What shoppers report shows here.', lead: 'checkCircle'}});
  return section(head('Shoppers') + tabRow('Shopper sections', 'b.shoppers', [['shoppers', 'Shoppers', 0], ['complaints', 'Complaints and refunds', open]], tab) + sum + body);
}

export function shopperPage(params) {
  const c = B.shopperOf(params.get('id')), back = {label: 'Shoppers', route: 'b.shoppers'};
  if (!c) return missingPage(back, 'Shopper not found', 'Open them from Shoppers.');
  const may = B.may('shopper.manage'), D = B.load();
  const top = recordHead({back, title: c.name, state: SHOPPER[c.status], line: `${c.city} · joined ${B.day(c.joined)}`,
    mainHtml: may && c.status === 'blocked' ? mainButton('Unblock', 'b.shopper', {id: c.id, do: 'unblock'}) : '',
    menuHtml: moreMenu('page-more', 'Shopper actions', may && c.status === 'active' ? [{label: 'Block shopper', icon: 'pause', ...toForm('block', {id: c.id}), danger: true}] : [])});
  const orders = B.marketOrders().filter(o => c.id && o.shopper === c.id).sort((a, b) => b.on.localeCompare(a.on)), complaints = B.complaints().filter(x => x.shopper === c.id);
  const about = part('about', 'Account', 'Passwords and phone numbers are not shown here.', factsPanel([['Orders', String(c.orders)], ['Spent', B.money(c.spent, c.country)], ['Country', B.COUNTRIES[c.country].name]]));
  const list = wide('orders', 'Recent orders', '', pagedTable({label: 'Orders of the shopper', page: params.get('page'), noun: ['order', 'orders'], cols: [['Order', 'minmax(0,1fr)'], ['Store', 'minmax(0,1.6fr)'], ['Total', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)']],
    rows: orders.map(o => ({cells: [nameCell({title: o.id, sub: B.day(o.on), route: 'b.order', query: {id: o.id}}), textCell(B.nameOfStore(o.store)), numCell(B.money(o.total, B.storeOf(o.store).country)), statusCell(orderStatus(o))]}))}));
  const said = complaints.length ? wide('complaints', 'Complaints', '', pagedTable({label: 'Complaints of the shopper', page: params.get('cp'), param: 'cp', noun: ['complaint', 'complaints'], cols: [['Complaint', 'minmax(0,3fr)'], ['Day', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.9fr)']],
    rows: complaints.map(x => ({cells: [nameCell({title: x.text, route: 'b.complaint', query: {id: x.id}}), textCell(B.day(x.on)), statusCell(COMPLAINT[x.status])]}))})) : '';
  return recordPage(top, may ? '' : cannot('shopper.manage'), c.status === 'blocked' ? notice({tone: 'danger', title: 'Blocked from ordering', text: c.blocked}) : '', about, list, said);
}

export function complaintPage(params) {
  const x = B.complaintOf(params.get('id')), back = {label: 'Shoppers', route: 'b.shoppers', query: {tab: 'complaints'}};
  if (!x) return missingPage(back, 'Complaint not found', 'Open it from Shoppers.');
  const s = B.storeOf(x.storeId), may = B.may('shopper.manage'), open = x.open;
  const top = recordHead({back, title: `Complaint from ${x.who}`, state: COMPLAINT[x.status], line: `${B.day(x.on)} · order ${x.order}`,
    mainHtml: may && open ? mainButton('Refund', 'b.form', {f: 'refund', id: x.id}, 'cash') : '',
    menuHtml: moreMenu('page-more', 'Complaint actions', [may && open && {label: 'Answer without refund', icon: 'send', ...toForm('answer', {id: x.id})}, may && open && {label: 'Refuse refund', icon: 'x', ...toForm('norefund', {id: x.id}), danger: true},
      !x.own && {label: 'Open the order', icon: 'file', route: 'b.order', query: {id: x.order}}, {label: 'Open the store', icon: 'store', route: 'b.store', query: {id: s.id}}])});
  const said = part('said', 'What happened', x.own && x.status === 'new' ? 'The store answers first. You may answer at any time.' : '', factsPanel([['The shopper wrote', x.text], ['Store', textLink(s.name, 'b.store', {id: s.id}), 'html'], ['Order total', B.money(x.total, s.country)], ['Paid by', x.pay === 'card' ? 'Card' : 'Cash']]));
  const paid = x.amount ? `${B.money(x.amount, s.country)}${x.paidBy ? (x.paidBy === 'store' ? ', from the store’s next payout' : ', paid by Grabt') : ''}` : 'Nothing';
  const answer = x.status !== 'new' ? part('answer', 'Answer', '', factsPanel([['Told the shopper', x.answer || 'Marked as handled'], ['Refunded', paid], ['By', x.by]])) : '';
  return recordPage(top, may ? '' : cannot('shopper.manage'), said, answer);
}

export function officePage(params) {
  const o = B.officeOf(params.get('id')), back = {label: 'Delivery', route: 'b.delivery', query: {tab: 'offices'}};
  if (!o) return missingPage(back, 'Office not found', 'Open it from Delivery.');
  const may = B.may('delivery.manage'), on = o.status === 'active';
  const top = recordHead({back, title: o.name, state: on ? ['success', 'Active'] : ['danger', 'Suspended'], line: `${o.city}, ${B.COUNTRIES[o.country].name} · ${o.id}`, mainHtml: '',
    menuHtml: moreMenu('page-more', 'Office actions', [B.may('settings.edit') && {label: 'Set share', icon: 'percent', ...toForm('officeshare', {id: o.id})}, may && {label: on ? 'Suspend office' : 'Let back', icon: on ? 'pause' : 'check', route: 'b.office', query: {id: o.id, do: 'office', to: on ? 'suspended' : 'active'}, danger: on}])});
  const about = part('about', 'About', 'A contracted office. Its drivers deliver marketplace orders for Grabt.', factsPanel([['Contact', o.contact], ['Phone', o.phone], ['Grabt’s share', `${B.shareRateOf(o.id)}% of every delivery${o.share === null ? '' : ' · custom deal'}`], ['Drivers', String(B.driversOf(o.id).length)]]));
  const weeks = B.closings().filter(x => x.office === o.id);
  const list = weeks.length ? wide('weeks', 'Weeks', '', pagedTable({label: 'Weeks of the office', page: params.get('page'), noun: ['week', 'weeks'], cols: [['Week', 'minmax(0,1.6fr)'], ['Deliveries', 'minmax(0,0.8fr)'], ['Grabt’s share', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)']],
    rows: weeks.map(x => ({cells: [nameCell({title: `${B.day(x.from)} – ${B.day(x.to)}`, route: 'b.closing', query: {id: x.id}}), numCell(x.deliveries), numCell(B.money(B.shareOf(x), o.country)), statusCell(B.CLOSING_STATUS[B.closingState(x)])]}))})) : '';
  return recordPage(top, about, list);
}

export function closingPage(params) {
  const x = B.closingOf(params.get('id')), back = {label: 'Delivery', route: 'b.delivery', query: {tab: 'closing'}};
  if (!x) return missingPage(back, 'Week not found', 'Open it from Closing and collection.');
  const o = B.officeOf(x.office), c = o.country, st = B.closingState(x), may = B.may('money.pay'), net = B.netOfClosing(x), money = v => B.money(v, c);
  const main = !may ? '' : x.status === 'toclose' ? `<button type="button" class="btn btn-primary" data-dialog-open="closeweek">Close week</button>` : x.status === 'topay' ? mainButton('Mark as paid', 'b.form', {f: 'settle', id: x.id}) : '';
  const top = recordHead({back, title: o.name, state: B.CLOSING_STATUS[st], line: `${B.day(x.from)} – ${B.day(x.to)} · ${B.plural(x.deliveries, 'delivery', 'deliveries')}`, mainHtml: main, menuHtml: moreMenu('page-more', 'Week actions', [{label: 'Open the office', icon: 'scooter', route: 'b.office', query: {id: o.id}}])});
  const warn = st === 'late' ? notice({tone: 'danger', title: `The money was due on ${B.day(x.due)}`, text: `${o.name} has not paid yet. Call ${o.contact}.`}) : x.status === 'paid' ? notice({tone: 'success', title: `Paid on ${B.day(x.paidOn)}`, text: `Reference ${x.ref}.`}) : '';
  const sum = part('sum', 'The week', 'Grabt takes its share of every delivery fee. The office keeps the rest.', panel(totals([['Delivery fees from cash orders', money(x.cash)], ['Delivery fees', money(x.fees)], [`Grabt’s share (${x.share}%)`, money(B.shareOf(x))], ['The office keeps', money(x.fees - B.shareOf(x))], [net >= 0 ? 'The office pays Grabt' : 'Grabt pays the office', money(Math.abs(net)), 'total']])));
  const ok = confirmWindow('closeweek', `Close this week for ${o.name}?`, 'The figures are fixed and the money is due in 3 days.', ['Close week', 'b.closing', {id: x.id, do: 'closeweek'}]);
  return recordPage(top, may ? '' : cannot('money.pay'), warn, sum) + ok;
}
