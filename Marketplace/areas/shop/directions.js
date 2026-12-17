// Directions (flow 73, state s73.directions, slide 21): from a ready order, the way from the customer's address to the store on the same street map, with a
// line between them, the distance and the walking time, the pickup code and a Start button. Start (go=1) turns the card into the walk in progress, with the time
// left and a Stop button. Back goes to the order.
import {mountShop} from '../../components/shop.js';
import {shopIcon} from '../../components/icons.js';
import {button, emptyBlock, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {mapHtml, placeOf} from '../../components/shop-map.js';
import {distanceKm, distanceText} from '../../components/shop-distance.js';
import {sourceOf} from '../../components/shop-data.js';

const ORDER = 's73.order';
const ORDERS = 's72.orders';
const DIRECTIONS = 's73.directions';
const WALK_KMH = 5;

mountShop({
  defaultRoute: DIRECTIONS,
  build: ({s, params, view}) => {
    const c = s.copy.directions;
    const id = params.get('id') || view.id || '';
    const order = s.orders.find(o => o.id === id) || null;
    const item = order ? sourceOf(s, order.lines[0].code) : null;
    const store = item ? s.stores.get(item.branch) : null;
    if (!order || !store || !['ready'].includes(order.status) || order.mode === 'delivery') {
      return {tab: null, back: {route: ORDERS, label: s.copy.shell.back}, heading: c.title, main: emptyBlock({
        title: c.noneTitle, text: c.noneText,
        action: `<div class="shop-actions">${button({label: s.copy.orders.backToOrders, variant: 'primary', route: ORDERS})}</div>`})};
    }
    const go = (params.has('go') ? params.get('go') : view.go) === '1';
    const km = distanceKm(s.address, store);
    const minutes = Math.max(1, Math.round(km / WALK_KMH * 60));
    const from = placeOf(s, s.address.lat, s.address.lng), to = placeOf(s, store.lat, store.lng);
    const centre = {x: (from.x + to.x) / 2, y: (from.y + to.y) / 2};
    const f = n => n.toFixed(2);
    const route = `<svg class="route-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="${f(from.x)}" y1="${f(from.y)}" x2="${f(to.x)}" y2="${f(to.y)}"/></svg>`;
    const pin = `<span class="offer-pin is-static is-selected" style="--x:${f(to.x)};--y:${f(to.y)}" aria-hidden="true"><span class="offer-pin-body">${shopIcon('store')}</span></span>`;
    const where = [store.brand || store.name, store.address].filter(Boolean).join(' · ');
    const code = fill(s.copy.orders.cardCode, {code: order.pickupCode});
    const meta = fill(c.meta, {distance: distanceText(km), minutes});
    const card = `<article class="offers-card route-card"><p class="product-name">${esc(go ? fill(c.walking, {minutes}) : store.name)}</p>` +
      `<p class="product-meta">${esc(go ? c.walkingText : where)}</p><p class="product-meta">${esc(meta)}</p><p class="order-code">${esc(code)}</p>` +
      `<div class="shop-actions">${go ? button({label: c.stop, variant: 'secondary', route: DIRECTIONS, query: {id, go: '0'}})
        : button({label: c.start, variant: 'primary', route: DIRECTIONS, query: {id, go: '1'}})}</div></article>`;
    return {
      tab: null, cart: false, layout: 'list', mainClass: 'is-map',
      back: {route: ORDER, label: s.copy.shell.back, query: {id}},
      heading: c.title, main:
        `<div class="offers-screen"><section class="offers-map">` + mapHtml(s, {zoom: km <= 1.5 ? 3 : km <= 4 ? 2 : 1, centre, marks: route + pin, label: c.mapLabel, anchorY: '38%'}) +
        `<div class="offers-foot">${card}<span class="offers-credit">${esc(s.copy.offersMap.credit)}</span></div></section></div>`,
    };
  },
});
