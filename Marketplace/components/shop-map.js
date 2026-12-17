// The offers map (flow 80: s80.offers-map and its named states) and the strip under the Home hero's categories. Both draw one real street map:
// OpenStreetMap tiles stitched once into areas/shop/img/map/offers-map.webp (credits in CREDITS.md there), placed by the grid in
// fixtures/shop-catalog.json (offersMap). A pin is a store in range with offers under the chosen filter; its number is those offers, and it sits
// at the store's coordinates. The filter, the zoom, the search (q) and the chosen store (branch) are URL parameters, so a state opened by its URL and
// a click give the same map. The screen follows the reference's map: the header (title, Live pill, search), the map card down to the tab bar, the
// filter chips over its top edge, round pins, and a row of store cards along its foot (the chosen store first).
import {esc, button} from './ui.js';
import {chipLinkHtml, noStoresHtml, searchFieldHtml, productPhotoHtml} from './shop.js';
import {shopIcon} from './icons.js';
import {fill} from './discount.js';
import {TAB_ROUTES, fireOfferOf} from './shop-data.js';

export const OFFERS_ROUTE = TAB_ROUTES.map;
const STORE_ROUTE = 's78.store';
const MAP_IMAGE_DIR = new URL('../areas/shop/img/map/', import.meta.url);
export const OFFER_FILTERS = ['all', 'fire', 'group'];
export const ZOOMS = [1, 2, 3];
// A fire offer is an approved rate of this much or more (the top approved presets).
const FIRE_RATE = 30;
const TILE = 256;

const rad = d => d * Math.PI / 180;
const n = v => Math.round(v * 100) / 100;

// The filter and the zoom: the URL parameter, else the state's view, else the default. An unknown value is the default.
export function filterOf(params, view) {
  const f = params.get('filter') || view.filter || 'all';
  return OFFER_FILTERS.includes(f) ? f : 'all';
}
export function zoomOf(params, view) {
  const z = Number(params.get('zoom') || view.zoom || 1);
  return ZOOMS.includes(z) ? z : 1;
}

// The offers under a filter: an item at a store in range, on sale (a rate above 0) and in stock.
export function offersOf(s, filter = 'all') {
  return s.items.filter(it => it.inRange && it.rate > 0 && it.left > 0 && (
    filter === 'fire' ? (it.rate >= FIRE_RATE || fireOfferOf(s, it.code) !== null) : filter === 'group' ? it.groupSteps.length > 0 : true));
}

// The pins: the stores in range with offers under the filter, nearest first. The search keeps the stores whose name, brand or address match.
// Each pin's items are sorted by rate, so the first is the store's best offer.
export function pinsOf(s, filter = 'all', q = '') {
  const offers = offersOf(s, filter);
  const needle = q.trim().toLowerCase();
  return s.nearby.map(store => {
    const items = offers.filter(it => it.branch === store.code).sort((a, b) => b.rate - a.rate);
    return {store, items, count: items.length};
  }).filter(p => p.count > 0 && (!needle || `${p.store.name} ${p.store.brand} ${p.store.address}`.toLowerCase().includes(needle)));
}

// A point's place on the picture, in percent of its width and height (Web Mercator, 256 px tiles at the picture's zoom).
export function placeOf(s, lat, lng) {
  const m = s.offersMap;
  const scale = 2 ** m.zoom * TILE;
  const r = rad(lat);
  const x = (lng + 180) / 360 * scale;
  const y = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * scale;
  return {x: (x - m.x0 * TILE) / (m.tilesX * TILE) * 100, y: (y - m.y0 * TILE) / (m.tilesY * TILE) * 100};
}

// The URL parameters that keep the map's state. A value at its default is left out, so the links stay short. A branch of '' is written as an
// empty value: the shop's links carry the screen's branch (carryParams) unless the link names it, so the empty value is what drops the chosen
// store (as the search's clear does with q=).
export function offersQuery({filter = 'all', zoom = 1, q = '', branch}) {
  const query = new URLSearchParams();
  if (filter !== 'all') query.set('filter', filter);
  if (zoom !== 1) query.set('zoom', String(zoom));
  if (q) query.set('q', q);
  if (branch !== undefined) query.set('branch', branch);
  return query.toString();
}

// The map: the picture in a stage. The stylesheet zooms the stage about the centre and keeps it inside the viewport, and the address and the pins
// sit inside the stage in percent of the picture, so they keep their place and their size at each zoom.
export function mapHtml(s, {zoom, centre, marks = '', label = '', anchorY = ''}) {
  const home = placeOf(s, s.address.lat, s.address.lng);
  const picture = new URL(s.offersMap.image, MAP_IMAGE_DIR).href;
  const aspect = (s.offersMap.tilesX / s.offersMap.tilesY).toFixed(4);
  const role = label ? ` role="region" aria-label="${esc(label)}"` : '';
  const anchor = anchorY ? `;--anchor-y:${anchorY}` : '';
  return `<div class="offers-viewport"${role} style="--aspect:${aspect};--map-zoom:${zoom};--cx:${n(centre.x)};--cy:${n(centre.y)}${anchor}">` +
    `<div class="offers-stage"><img class="offers-image" src="${esc(picture)}" alt="" decoding="async" data-await>` +
    `<span class="offers-you" style="${placeStyle(home)}" aria-hidden="true"></span>` + marks + `</div></div>`;
}

// A pin's mark follows the filter: under the Group bundles filter it is the group bundle's box in green; under the other filters it is the store's own
// storefront in white. The count of the offers sits on its top right, and a chosen pin (is-selected) is ink. The mark is keyed to the filter, not to
// the stores' offers: every store in range carries group bundles in the example data, so a mark keyed to them would be green everywhere.
const markClass = (group, selected) => `offer-pin${group ? ' is-group' : ''}${selected ? ' is-selected' : ''}`;
const markInnerHtml = (p, group) => `<span class="offer-pin-body">${shopIcon(group ? 'bundle' : 'store')}</span>` +
  `<span class="offer-pin-count" aria-hidden="true">${p.count}</span>`;
const placeStyle = place => `--x:${n(place.x)};--y:${n(place.y)}`;

// A pin on the map: a link to the map with this store chosen (branch), and the filter, zoom and search kept.
function pinLinkHtml(s, p, {zoom, filter, q, selected}) {
  const c = s.copy.offersMap;
  const place = placeOf(s, p.store.lat, p.store.lng);
  const label = fill(p.count === 1 ? c.pinLabelOne : c.pinLabel, {name: p.store.name, count: p.count, distance: p.store.distance});
  const query = offersQuery({filter, zoom, q, branch: p.store.code});
  const group = filter === 'group';
  return `<a class="${markClass(group, selected)}" href="#" data-route-to="${esc(OFFERS_ROUTE)}" data-query="${esc(query)}" style="${placeStyle(place)}"` +
    `${selected ? ' aria-current="true"' : ''} aria-label="${esc(label)}">${markInnerHtml(p, group)}</a>`;
}

// A pin on the Home strip: the storefront mark, not a link (the strip's button opens the map).
function staticPinHtml(s, p) {
  const place = placeOf(s, p.store.lat, p.store.lng);
  return `<span class="${markClass(false, false)} is-static" style="${placeStyle(place)}" aria-hidden="true">${markInnerHtml(p, false)}</span>`;
}

// The filter chips: each one a link to the map with that filter, its mark, and the number of offers under the filter at the stores in range.
function filterChipsHtml(s, {filter, zoom, q, branch}) {
  const c = s.copy.offersMap;
  const labels = {all: c.all, fire: c.fire, group: c.group};
  const icons = {all: '', fire: 'fire', group: 'bundle'};
  return `<nav class="offers-filters shop-controls" aria-label="${esc(c.filters)}">` + OFFER_FILTERS.map(f => chipLinkHtml({
    label: `${labels[f]} ${offersOf(s, f).length}`,
    icon: icons[f],
    route: OFFERS_ROUTE,
    query: offersQuery({filter: f, zoom, q, branch: f === filter ? branch : ''}),
    on: f === filter,
  })).join('') + `</nav>`;
}

// The map's tools: zoom in and out (a link to the next zoom, disabled at the ends), and centre on the address (the same map with no store chosen).
function toolsHtml(s, {filter, zoom, q, branch}) {
  const c = s.copy.offersMap;
  const i = ZOOMS.indexOf(zoom);
  const tool = (label, icon, to, keepBranch) => to === null
    ? `<button class="icon-btn offers-tool" type="button" disabled aria-label="${esc(label)}">${shopIcon(icon)}</button>`
    : `<button class="icon-btn offers-tool" type="button" data-route-to="${esc(OFFERS_ROUTE)}" ` +
      `data-query="${esc(offersQuery({filter, zoom: to, q, branch: keepBranch ? branch : ''}))}" aria-label="${esc(label)}">${shopIcon(icon)}</button>`;
  return `<div class="offers-tools">` +
    tool(c.zoomIn, 'plus', ZOOMS[i + 1] ?? null, true) +
    tool(c.zoomOut, 'minus', ZOOMS[i - 1] ?? null, true) +
    tool(c.locate, 'locate', zoom, false) +
    `</div>`;
}

// The store cards along the foot of the map: one card for each store with offers under the filter, the chosen store first and then the others
// nearest first. Every card has the same layout: a link to its store (from=map, and ret, the map's own query, so the store's Back returns here in
// the same state), then one button that opens the same store. The chosen card's button is the primary; the others' is a secondary, named by their
// store so no two controls share a name.
function cardsHtml(s, pins, selected, {filter, zoom, q, branch}) {
  const c = s.copy.offersMap;
  const ret = offersQuery({filter, zoom, q, branch});
  const ordered = [selected, ...pins.filter(p => p !== selected)];
  return `<div class="offers-cards">` + ordered.map(p => {
    const chosen = p === selected;
    const best = p.items[0];
    const meta = fill(p.count === 1 ? c.cardCountOne : c.cardCount, {count: p.count, distance: p.store.distance});
    const deal = fill(c.upTo, {rate: best.rate});
    const query = {branch: p.store.code, from: 'map', ret};
    return `<article class="offers-card${chosen ? ' is-chosen' : ''}">` +
      `<a class="offers-card-link" href="#" data-route-to="${esc(STORE_ROUTE)}" data-query="${esc(new URLSearchParams(query).toString())}">` +
      `<span class="offers-card-photo">${productPhotoHtml(best.photo)}</span>` +
      `<span class="offers-card-text"><span class="offers-card-name">${esc(p.store.name)}</span>` +
      `<span class="offers-card-meta">${esc(meta)}</span><span class="offers-card-deal">${esc(deal)}</span></span></a>` +
      `<div class="shop-actions">${chosen
        ? button({label: c.primary, variant: 'primary', route: STORE_ROUTE, query})
        : button({label: c.view, variant: 'secondary', route: STORE_ROUTE, query, aria: `${p.store.name}: ${c.view}`})}</div>` +
      `</article>`;
  }).join('') + `</div>`;
}

// No pin under the filter or the search: the empty text and the one primary button (which shows all offers), in the foot of the map.
function noOffersHtml(s, zoom) {
  const c = s.copy.offersMap;
  return `<section class="offers-card offers-none" aria-labelledby="offers-none-h"><h2 class="shop-h2" id="offers-none-h">${esc(c.emptyTitle)}</h2>` +
    `<p class="shop-status">${esc(c.emptyText)}</p>` +
    `<div class="shop-actions">${button({label: c.showAll, variant: 'primary', route: OFFERS_ROUTE, query: offersQuery({zoom, branch: ''})})}</div></section>`;
}

// The offers map's screen (s80.offers-map and its states): the header (the title, the Live pill and the search) on the page, then the map card down
// to the tab bar, with the filter chips over its top edge, the tools and the store cards over its foot, and the credit under the cards. No store in
// range: the shared empty state, on the list layout (see offers-map.js).
export function offersMainHtml(s, {filter = 'all', zoom = 1, q = '', branch = '', actions = ''}) {
  const c = s.copy.offersMap;
  if (s.nearby.length === 0) return `<h1 class="shop-title is-list">${esc(c.title)}</h1>` + noStoresHtml(s);
  const pins = pinsOf(s, filter, q);
  // The chosen pin is the branch parameter when it is on the map. Without one, the nearest pin is highlighted and leads the cards, and the map
  // centres on the address (the centre tool drops the chosen store, so the view returns to the address).
  const chosen = pins.find(p => p.store.code === branch) || null;
  const selected = chosen || pins[0] || null;
  const at = chosen ? chosen.store : s.address;
  const centre = placeOf(s, at.lat, at.lng);
  const marks = pins.map(p => pinLinkHtml(s, p, {zoom, filter, q, selected: p === selected})).join('');
  const foot = selected ? cardsHtml(s, pins, selected, {filter, zoom, q, branch}) : noOffersHtml(s, zoom);
  return `<div class="offers-screen">` +
    `<div class="offers-head"><h1 class="shop-title is-list">${esc(c.title)}</h1>${actions}</div>` +
    searchFieldHtml({value: q, placeholder: c.searchPlaceholder, label: c.searchLabel, clearLabel: c.clearSearch}) +
    `<section class="offers-map">` + mapHtml(s, {zoom, centre, marks, label: c.mapLabel}) +
    filterChipsHtml(s, {filter, zoom, q, branch}) +
    `<div class="offers-foot">` + toolsHtml(s, {filter, zoom, q, branch}) + foot +
    `<span class="offers-credit">${esc(c.credit)}</span></div>` +
    `</section></div>`;
}

// Centres the chosen pin (the address, with none chosen) in the band of the map between the filter chips and the foot. The band's middle is set on
// the map (--anchor-y), and the stage reads it. Called after each draw and on resize.
export function placeOffersBand(root = document) {
  const map = root.querySelector('.offers-map');
  if (!map) return;
  const box = map.getBoundingClientRect();
  const chips = map.querySelector('.offers-filters');
  const foot = map.querySelector('.offers-foot');
  const topY = chips ? chips.getBoundingClientRect().bottom - box.top : 0;
  const bottomY = foot ? foot.getBoundingClientRect().top - box.top : box.height;
  map.style.setProperty('--anchor-y', `${(topY + bottomY) / 2}px`);
}

// The strip under the Home hero's five categories: the same map, at zoom 1 and centred on the address, with the offers count and a secondary
// button that opens the offers map. Nothing shows when no store in range has offers.
export function homeMapHtml(s) {
  const c = s.copy.offersMap;
  const pins = pinsOf(s, 'all');
  if (pins.length === 0) return '';
  const total = pins.reduce((sum, p) => sum + p.count, 0);
  const count = total === 1 ? c.homeCountOne : fill(c.homeCount, {count: total, stores: pins.length});
  // The address sits a little above the strip's middle, so the pins to its south clear the button at the foot.
  return `<section class="hub-map" aria-label="${esc(c.homeTitle)}">` +
    mapHtml(s, {zoom: 1, centre: placeOf(s, s.address.lat, s.address.lng), marks: pins.map(p => staticPinHtml(s, p)).join(''), anchorY: '42%'}) +
    `<span class="offers-count">${esc(count)}</span>` +
    `<div class="hub-map-cta">${button({label: c.homeCta, variant: 'secondary', route: OFFERS_ROUTE})}</div></section>`;
}
