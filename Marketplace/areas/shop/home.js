// Home (flow 65, states s65.home*, rebuilt 16 Nov 2026): the curated page. A brand hero (the address menu, the bell and the cart, five grocery categories as tiles, the offers
// map strip), a search field that opens Discover, then in order: Ready for pickup (if an order is ready), Your group order (if the customer is in a group), the Welcome offer
// (first order), Fire offers (the products and baskets with a timer), Big savings near their date, Baskets, Best promo code, Shop by theme, Supermarkets near you, the
// group buying note, and Browse all items (the one primary). The full list of items is Discover's. With no store in range, the screen shows the empty state and one
// primary button. The loading, offline and error views are chosen by the state's view (net), never by a timer.
import {
  mountShop, tileHtml, productCardHtml, promoBannersHtml, bannerHtml, netLoadingHtml, netOfflineHtml, netErrorHtml, addressMenuHtml, logoTileHtml, DISCOVER_ROUTE, savedCodesOf, hubHtml,
  noStoresHtml, fireLeftMs, collectionsHtml, marketsNearYouHtml, fireChipHtml,
} from '../../components/shop.js';
import {button, esc, notice} from '../../components/ui.js';
import {productPhotoHtml} from '../../components/shop.js';
import {money} from '../../components/shop-money.js';
import {distanceText} from '../../components/shop-distance.js';
import {listProducts, fireOfferOf, topSellersOf} from '../../components/shop-data.js';
import {orderCardHtml, sortedOrders} from '../../components/shop-orders.js';
import {myGroupEntries, myGroupCardsHtml} from '../../components/shop-group.js';
import {lineThumbHtml} from '../../components/shop-basket.js';
import {sourceOf} from '../../components/shop-data.js';
import {artSvg} from '../../components/shop-art.js';
import {fill} from '../../components/discount.js';
import {basketsShelfHtml, basketCardHtml} from '../../components/shop-basket.js';
import {shopIcon} from '../../components/icons.js';

const HOME = 's65.home';
// The hero's five grocery categories, in this order (each tile opens Discover with its category).
const HERO_CATEGORIES = ['dairy', 'fruit', 'icecream', 'sweets', 'bakery'];

// Owner, 17 Dec 2026: the popup opens every time the shopper goes to Home, so nothing is remembered; only a sample state can preset it away (promoSeen true).
function promoSeen(code, v) {
  return !!v.promoSeen;
}
function promoBannerHtml(s) {
  const c = s.copy.home, p = s.bannerPromo;
  const item = s.rangeItems.find(it => it.product === p.product);
  // A promo with its own ad picture (made in Google Flow, R39): the picture is the poster; the code and the button over its foot are real text, the close X sits above the card.
  const ad = c.posters && c.posters[p.code];
  if (ad) {
    return `<div class="promo-poster" data-promo="${esc(p.code)}" role="dialog" aria-modal="true" aria-labelledby="promo-h">` +
      `<div class="promo-card is-ad"><button class="icon-btn promo-close" type="button" data-close-promo aria-label="${esc(c.welcomePromoClose)}">${shopIcon('close')}</button>` +
      `<h2 class="sr-only" id="promo-h">${esc(s.copy.discover.bannerTitle)}</h2>` +
      `<img class="promo-ad" src="${esc(new URL('../../areas/shop/img/banners/' + ad.photo, import.meta.url).href)}" alt="${esc(ad.alt)}" decoding="async">` +
      `<p class="promo-ad-code">${esc(fill(c.welcomePromoCode, {code: p.code}))}</p>` +
      `<div class="shop-actions">${button({label: c.welcomePromoGrab, variant: 'primary', route: DISCOVER_ROUTE})}</div></div></div>`;
  }
  // The poster (Slides item 6, corrected against the picture: a poster over Home with its picture, a close X and one button): a card on a dim scrim.
  return `<div class="promo-poster" data-promo="${esc(p.code)}" role="dialog" aria-modal="true" aria-labelledby="promo-h">` +
    `<div class="promo-card">` +
    `<button class="icon-btn promo-close" type="button" data-close-promo aria-label="${esc(c.welcomePromoClose)}">${shopIcon('close')}</button>` +
    (item ? `<div class="promo-photo">${productPhotoHtml(item.photo, '', '', true)}<span class="photo-tag is-end"><span class="price-tag">${esc(fill(s.copy.price.off, {rate: p.rate}))}</span></span></div>` : '') +
    `<div class="promo-body"><p class="banner-label">${esc(s.copy.notifications.newLabel)}</p><h2 class="banner-title" id="promo-h">${esc(s.copy.discover.bannerTitle)}</h2>` +
    `<p class="banner-text">${esc(fill(s.copy.discover.bannerText, {code: p.code, rate: p.rate, item: p.product}))}</p>` +
    `<div class="shop-actions">${button({label: c.welcomePromoSee, variant: 'primary', route: DISCOVER_ROUTE})}</div></div></div></div>`;
}
// The poster sits over the whole phone frame, not inside the page that scrolls. Close (X, Escape or See offers) remembers it, takes it away and puts the focus on the title.
function wirePromo() {
  document.querySelectorAll('.device > .promo-poster').forEach(e => e.remove());
  const el = document.querySelector('.promo-poster');
  const device = document.querySelector('.device');
  if (!el || !device) return;
  device.appendChild(el);
  const close = () => {
    el.remove();
    document.removeEventListener('keydown', onKey);
    const h = document.getElementById('home-h'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({preventScroll: true}); }
  };
  const onKey = e => {
    if (e.key === 'Escape') { close(); return; }
    if (e.key !== 'Tab') return;
    const f = [...el.querySelectorAll('button, a[href]')];
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey);
  el.querySelector('[data-close-promo]').addEventListener('click', close);
   el.querySelector('[data-close-promo]').focus({preventScroll: true});
}

// The carousel's dots follow the slide that is in view (a decoration; the slides are all links in reading order).
function wireDots() {
  const box = document.querySelector('.deal-carousel'), dots = [...document.querySelectorAll('.deal-dot')];
  if (!box || dots.length === 0) return;
  box.addEventListener('scroll', () => {
    const first = box.firstElementChild;
    const step = first.getBoundingClientRect().width + parseFloat(getComputedStyle(box).columnGap || 0);
    const i = Math.min(dots.length - 1, Math.max(0, Math.round(Math.abs(box.scrollLeft) / step)));
    dots.forEach((d, k) => d.classList.toggle('is-on', k === i));
  }, {passive: true});
}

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
// take off. The arrow opens Offers filtered to fire offers. No row when none is in range.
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
    `<a class="round-arrow" href="#" data-route-to="s65.discover" data-query="fire=1" aria-label="${esc(c.seeFire)}">${shopIcon('chevron')}</a></div>` +
    // Every offer is the same full tile (R50), products and baskets in one sideways row.
    `<div class="tile-row" role="group" aria-label="${esc(c.fireTitle)}">${items.map(it => productCardHtml(s, it, 'home', c.fireTitle)).join('')}` +
    `${baskets.map(b => basketCardHtml(s, b, {variant: 'pick', from: 'home', section: c.fireTitle})).join('')}</div>` + `</section>`;
}

// Nearest to you (Slides item 4/6, from the picture's "closest to you" row): the products sold nearest to the address, as tiles; the arrow opens Offers sorted by Nearest.
function nearestRowHtml(s) {
  const c = s.copy.home;
  const seen = new Set();
  const near = [...s.rangeItems].filter(it => it.left > 0).sort((a, b) => a.km - b.km).filter(it => !seen.has(it.product) && seen.add(it.product)).slice(0, 6);
  if (near.length === 0) return '';
  return `<section class="shop-section" aria-labelledby="nearest-h"><div class="section-head"><div class="section-title"><h2 class="shop-h2" id="nearest-h">${esc(c.nearestTitle)}</h2>` +
    `<p class="shop-status">${esc(c.nearestText)}</p></div>` +
    `<a class="round-arrow" href="#" data-route-to="s65.discover" data-query="sort=nearest" aria-label="${esc(c.seeNearest)}">${shopIcon('chevron')}</a></div>` +
    `<div class="tile-row">${near.map(it => productCardHtml(s, it, 'home', c.nearestTitle)).join('')}</div></section>`;
}

// Ending soon: the offers that expire in two days or less, soonest first, as tiles; the arrow opens Discover with that filter and sort. No row when none ends that soon.
function endingRowHtml(s) {
  const c = s.copy.home;
  const ending = listProducts(s.rangeItems, {q: '', category: 'all', savings: 'any', pickup: 'any', ending: '2', sort: 'ending', today: s.today}).slice(0, 6);
  if (ending.length === 0) return '';
  return `<section class="shop-section" aria-labelledby="ending-h"><div class="section-head"><div class="section-title"><h2 class="shop-h2" id="ending-h">${esc(c.endingTitle)}</h2>` +
    `<p class="shop-status">${esc(fill(c.endingText, {rate: Math.max(...ending.map(it => it.rate))}))}</p></div>` +
    `<a class="round-arrow" href="#" data-route-to="s65.discover" data-query="ending=2&amp;sort=ending" aria-label="${esc(c.seeEnding)}">${shopIcon('chevron')}</a></div>` +
    `<div class="tile-row">${ending.map(it => productCardHtml(s, it, 'home', c.endingTitle)).join('')}</div></section>`;
}

// Popular (Slides item 4): the products customers near you order the most, as tiles; the arrow opens Offers filtered to Popular. No row when nothing is ranked.
function popularRowHtml(s) {
  const c = s.copy.home;
  const seen = new Set();
  const top = topSellersOf(s).filter(it => it.left > 0 && !seen.has(it.product) && seen.add(it.product)).slice(0, 6);
  if (top.length === 0) return '';
  return `<section class="shop-section" aria-labelledby="popular-h"><div class="section-head"><div class="section-title"><h2 class="shop-h2" id="popular-h">${esc(c.popularTitle)}</h2>` +
    `<p class="shop-status">${esc(c.popularText)}</p></div>` +
    `<a class="round-arrow" href="#" data-route-to="s65.discover" data-query="popular=1" aria-label="${esc(c.seePopular)}">${shopIcon('chevron')}</a></div>` +
    `<div class="tile-row">${top.map(it => productCardHtml(s, it, 'home', c.popularTitle)).join('')}</div></section>`;
}

// One home for each kind of offer (17 Dec 2026 review, finding 10): Home only points. Its rows are teasers that open Offers (the list, with filters); the map lives in the Stores Map tab
// alone, so Home no longer carries a map strip.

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
    hubHtml(s, {label: c.categories, fit: true, categories: heroCategories}) + `</section>`;

  if (none) {
    return hero + `<div class="shop-body"><section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(c.items)}</h2>${noStoresHtml(s)}</section></div>`;
  }

  // The market baskets (a shelf, one card for each basket of a branch in range that has all its items in stock). Shown with the sections, not while they load or fail.
  const baskets = showRows ? basketsShelfHtml(s, s.browseBaskets, {id: 'baskets-h', from: 'home'}) : '';
  // The first-open promo (Slides item 6, 17 Dec 2026): the best live promo code, at the top of Home, with See offers and a Close. It opens every time
  // the shopper goes to Home (nothing is remembered); a sample state can preset it away with promoSeen.
  const promo = showRows && s.bannerPromo && !promoSeen(s.bannerPromo.code, v) ? promoBannerHtml(s) : '';
  const theme = showRows && s.browseCollections.length > 0 ? collectionsHtml(s) : '';
  const group = bannerHtml({icon: 'group', titleId: 'group-h', title: c.groupTitle, text: c.groupText});
  // The welcome offer (the reference's "Welcome offer" card), for a customer with no delivery yet, at the nearest store that delivers.
  const welcome = s.welcome && showRows ? welcomeHtml(s) : '';
  const state = loading ? netLoadingHtml(c.loading) : error ? netErrorHtml(s.copy.net, HOME) : (v.net === 'offline' ? netOfflineHtml(s.copy.net) : '');
  const sections = showRows
    ? promo + promoBannersHtml(s) + readyRowHtml(s) + marketsNearYouHtml(s) + fireRowHtml(s) + nearestRowHtml(s) + popularRowHtml(s) + endingRowHtml(s) + groupOrderRowHtml(s) + welcome + baskets + theme + group
    : '';
  const closedNote = s.marketNotice ? `<section class="shop-section">${notice({title: 'Orders are not open right now', text: s.marketNotice, tone: 'warning'})}</section>` : '';
  return hero + `<div class="shop-body">` + closedNote + state + sections +
    `<div class="shop-actions">${button({label: c.discoverAll, variant: 'secondary', route: DISCOVER_ROUTE}).replace('</button>', shopIcon('chevron') + '</button>')}</div>` +
    `</div>`;
}

mountShop({
  defaultRoute: HOME,
  build: ({found, params, s, topActions}) => {
    const view = (found && found.state.view) || {};
    return {tab: 'home', layout: 'hero', cart: false, main: homeMain(s, view, savedCodesOf(params, view, s.branchCode), topActions)};
  },
  afterDraw: () => { wirePromo(); wireDots(); },
});
