// Home (flow 65, states s65.home*, rebuilt 16 Nov 2026): the curated page. A brand hero (the address menu, the bell and the cart, five grocery categories as tiles, the offers
// map strip), a search field that opens Discover, then in order: Ready for pickup (if an order is ready), Your group order (if the customer is in a group), the Welcome offer
// (first order), Fire offers (the products and baskets with a timer), Big savings near their date, Baskets, Best promo code, Shop by theme, Supermarkets near you, the
// group buying note, and Browse all items (the one primary). The full list of items is Discover's. With no store in range, the screen shows the empty state and one
// primary button. The loading, offline and error views are chosen by the state's view (net), never by a timer.
import {
  mountShop, tileHtml, bannerHtml, netLoadingHtml, netOfflineHtml, netErrorHtml, addressMenuHtml, logoTileHtml, DISCOVER_ROUTE, savedCodesOf, hubHtml,
  noStoresHtml, fireLeftMs, collectionsHtml, marketsNearYouHtml,
} from '../../components/shop.js';
import {button, esc, notice} from '../../components/ui.js';
import {listProducts, fireOfferOf} from '../../components/shop-data.js';
import {orderCardHtml, sortedOrders} from '../../components/shop-orders.js';
import {myGroupEntries, myGroupCardsHtml} from '../../components/shop-group.js';
import {lineThumbHtml} from '../../components/shop-basket.js';
import {sourceOf} from '../../components/shop-data.js';
import {artSvg} from '../../components/shop-art.js';
import {fill} from '../../components/discount.js';
import {basketsShelfHtml, basketCardHtml} from '../../components/shop-basket.js';
import {shopIcon} from '../../components/icons.js';
import {homeMapHtml} from '../../components/shop-map.js';

const HOME = 's65.home';
// The hero's five grocery categories, in this order (each tile opens Discover with its category).
const HERO_CATEGORIES = ['dairy', 'fruit', 'icecream', 'sweets', 'bakery'];

// The welcome offer card: its tag, the free delivery of the first order (with the nearest store's top rate when it has one; a store with no
// approved rate reads the plain title), and the example picture (the offer card's layout).
function welcomeHtml(s) {
  const c = s.copy.welcome;
  return `<section class="shop-section" aria-labelledby="welcome-h"><article class="offer-card is-bare">` +
    `<div class="offer-text"><span class="price-tag">${esc(c.tag)}</span>` +
    `<h2 class="shop-h2 is-welcome" id="welcome-h">${esc(s.topRate > 0 ? fill(c.homeTitle, {rate: s.topRate}) : c.title)}</h2>` +
    `</div>` +
    `${artSvg('welcome-40.svg', 'offer-art', c.pictureAlt, 'meet')}</article></section>`;
}

// Ready for pickup (if): the example customer's newest order that is ready, as the Orders card, so the pickup code and window are one tap from Home.
function readyRowHtml(s) {
  const ready = sortedOrders(s.accountOrders || []).filter(o => o.status === 'ready' && o.mode !== 'delivery')[0];
  if (!ready) return '';
  return `<section class="shop-section" aria-labelledby="ready-h"><h2 class="shop-h2" id="ready-h">${esc(s.copy.home.readyTitle)}</h2>` +
    `<div class="order-list">${orderCardHtml(s, ready, {thumb: lineThumbHtml(sourceOf(s, ready.lines[0].code))})}</div></section>`;
}

// Your group order (if): the groups the customer is in, as the Orders cards (the market, its buyers, Open group).
function groupOrderRowHtml(s) {
  const groups = myGroupEntries(s);
  if (groups.length === 0) return '';
  return `<section class="shop-section" aria-labelledby="group-order-h"><h2 class="shop-h2" id="group-order-h">${esc(s.copy.home.groupOrderTitle)}</h2>${myGroupCardsHtml(s, groups)}</section>`;
}

// Fire offers: the products and baskets that have a timer (catalog.fireOffers), as tiles and basket cards in one sideways row. The line under the heading is the most they
// take off. The arrow opens the Map filtered to fire offers. No row when none is in range.
function fireRowHtml(s) {
  const c = s.copy.home;
  // The offer that ends first leads the row; a sold-out one is left out.
  const soonest = (a, b) => fireLeftMs(s, a.code) - fireLeftMs(s, b.code);
  const items = s.rangeItems.filter(it => it.left > 0 && fireOfferOf(s, it.code) !== null).sort(soonest);
  const baskets = s.browseBaskets.filter(b => fireOfferOf(s, b.code) !== null).sort(soonest);
  if (items.length + baskets.length === 0) return '';
  const rate = Math.max(...items.map(it => it.rate), ...baskets.map(b => b.rate));
  return `<section class="shop-section" aria-labelledby="fire-h"><div class="section-head"><div class="section-title"><h2 class="shop-h2 is-fire" id="fire-h">${shopIcon('fire')}<span>${esc(c.fireTitle)}</span></h2>` +
    `<p class="shop-status">${esc(fill(c.fireText, {rate}))}</p></div>` +
    `<a class="round-arrow" href="#" data-route-to="s80.offers-map" data-query="filter=fire" aria-label="${esc(c.seeFire)}">${shopIcon('chevron')}</a></div>` +
    `<div class="tile-row">${[...items, ...baskets].sort(soonest).map(x => x.items ? basketCardHtml(s, x, {variant: 'pick', from: 'home', section: c.fireTitle}) : tileHtml(s, x, 'home', c.fireTitle)).join('')}</div></section>`;
}

// Ending soon: the offers that expire in two days or less, soonest first, as tiles; the arrow opens Discover with that filter and sort. No row when none ends that soon.
function endingRowHtml(s) {
  const c = s.copy.home;
  const ending = listProducts(s.rangeItems, {q: '', category: 'all', savings: 'any', pickup: 'any', ending: '2', sort: 'ending', today: s.today}).slice(0, 6);
  if (ending.length === 0) return '';
  return `<section class="shop-section" aria-labelledby="ending-h"><div class="section-head"><div class="section-title"><h2 class="shop-h2" id="ending-h">${esc(c.endingTitle)}</h2>` +
    `<p class="shop-status">${esc(fill(c.endingText, {rate: Math.max(...ending.map(it => it.rate))}))}</p></div>` +
    `<a class="round-arrow" href="#" data-route-to="s65.discover" data-query="ending=2&amp;sort=ending" aria-label="${esc(c.seeEnding)}">${shopIcon('chevron')}</a></div>` +
    `<div class="tile-row">${ending.map(it => tileHtml(s, it, 'home', c.endingTitle)).join('')}</div></section>`;
}

// A search field under the hero: it looks like the search field and opens Discover, where the search lives.
function searchLinkHtml(s) {
  return `<a class="search-pill is-link" href="#" data-route-to="${esc(DISCOVER_ROUTE)}" aria-label="${esc(s.copy.home.searchLabel)}">` +
    `<span class="search-icon" aria-hidden="true">${shopIcon('discover')}</span><span class="search-hint">${esc(s.copy.home.searchLabel)}</span></a>`;
}

function homeMain(s, v, savedCodes, actions) {
  const c = s.copy.home;
  const error = v.net === 'error';
  const loading = v.net === 'loading';
  // The rows of items show when the list has loaded (offline shows the last list, with a notice above the cards).
  const showRows = !loading && !error;
  // No store is in range of the address: the screen shows the shared empty state, whose one primary button opens the address menu.
  const none = s.nearby.length === 0;

  // The address pill: a menu under it (a disclosure, opened by the state s65.home-address). The menu lists the example addresses; choosing one
  // sets the address and keeps the store when it is still in range (lines of stores out of range leave the cart, with a toast).
  const address = addressMenuHtml(s, {open: v.addressMenu === 'open'});

  // The hero: a solid orange band with the branch pill and the five grocery categories as tiles in one row (hubHtml's fit and categories), and
  // under them the offers map strip (homeMapHtml), which opens the offers map. The strip shows only when a store in range has offers.
  const heroCategories = HERO_CATEGORIES.map(value => s.categories.find(cat => cat.value === value)).filter(Boolean);
  const hero = `<section class="home-hub" aria-labelledby="home-h">` +
    `<h1 class="sr-only" id="home-h">${esc(c.title)}</h1>` +
    `<div class="hub-top"><div class="hub-address">${address}</div>${actions}</div>` + searchLinkHtml(s) +
    hubHtml(s, {label: c.categories, fit: true, categories: heroCategories}) + homeMapHtml(s) + `</section>`;

  if (none) {
    return hero + `<div class="shop-body"><section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(c.items)}</h2>${noStoresHtml(s)}</section></div>`;
  }

  // The market baskets (a shelf, one card for each basket of a branch in range that has all its items in stock). Shown with the sections, not while they load or fail.
  const baskets = showRows ? basketsShelfHtml(s, s.browseBaskets, {id: 'baskets-h', from: 'home'}) : '';
  const promo = showRows && s.bannerPromo
    ? bannerHtml({icon: 'tag', titleId: 'promo-h', title: s.copy.discover.bannerTitle,
      text: fill(s.copy.discover.bannerText, {code: s.bannerPromo.code, rate: s.bannerPromo.rate, item: s.bannerPromo.product})})
    : '';
  const theme = showRows && s.browseCollections.length > 0 ? collectionsHtml(s) : '';
  const group = bannerHtml({icon: 'group', titleId: 'group-h', title: c.groupTitle, text: c.groupText});
  // The welcome offer (the reference's "Welcome offer" card), for a customer with no delivery yet, at the nearest store that delivers.
  const welcome = s.welcome && showRows ? welcomeHtml(s) : '';
  const state = loading ? netLoadingHtml(c.loading) : error ? netErrorHtml(s.copy.net, HOME) : (v.net === 'offline' ? netOfflineHtml(s.copy.net) : '');
  const sections = showRows
    ? readyRowHtml(s) + fireRowHtml(s) + endingRowHtml(s) + groupOrderRowHtml(s) + welcome + baskets + promo + theme + marketsNearYouHtml(s) + group
    : '';
  const closedNote = s.marketNotice ? `<section class="shop-section">${notice({title: 'Orders are not open right now', text: s.marketNotice, tone: 'warning'})}</section>` : '';
  return hero + `<div class="shop-body">` + closedNote + state + sections +
    `<div class="shop-actions">${button({label: c.discoverAll, variant: 'secondary', route: DISCOVER_ROUTE})}</div>` +
    `</div>`;
}

mountShop({
  defaultRoute: HOME,
  build: ({found, params, s, topActions}) => {
    const view = (found && found.state.view) || {};
    return {tab: 'home', layout: 'hero', cart: false, main: homeMain(s, view, savedCodesOf(params, view, s.branchCode), topActions)};
  },
});
