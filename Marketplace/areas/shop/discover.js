// Discover (flow 65, states s65.discover*, trimmed 16 Nov 2026): the search and list page. The address menu with the bell and cart (Home's top row, 14 Dec 2026), the search field and the product categories (round
// icons), the chip row (Filter, the Pickup chip, Fire offers, a sort menu) which stick to the top, a Filter panel (savings, use-by date and pickup window), then the count and the
// items as cards. The browse sections (the welcome offer, the best promo code, the supermarkets, the baskets, the themes) are on Home: under 29 cards a customer never reached
// them here. Every choice is a URL parameter (q, category, collection, savings, pickup, ending, fire, sort, panel), so a state opened by its URL shows the same result as a
// click through. A category and a collection drop each other; Reset appears while a filter or a collection is on.
import {mountShop, revealScroll, productCardHtml, promoBannersHtml, chipLinkHtml, listReturnQuery, categoryRowHtml, searchFieldHtml, noStoresHtml, savedCodesOf, DISCOVER_ROUTE, skeletonListHtml, listFiltersHtml, addressMenuHtml, bannerHtml} from '../../components/shop.js';
import {button, emptyBlock, esc} from '../../components/ui.js';
import {shopIcon} from '../../components/icons.js';
import {fill} from '../../components/discount.js';
import {productPhotoHtml} from '../../components/shop.js';
import {listProducts, fireOfferOf, topSellersOf} from '../../components/shop-data.js';

const DISCOVER = 's65.discover';

// The view: the state's preset, overridden by the URL parameters. load is a preset only (the loading state).
function resolveView(found, params) {
  const preset = (found && found.state.view) || {};
  const pick = (key, fallback) => (params.has(key) ? params.get(key) : (preset[key] ?? fallback));
  return {
    q: pick('q', ''),
    category: pick('category', 'all'),
    collection: pick('collection', ''),
    savings: pick('savings', 'any'),
    pickup: pick('pickup', 'any'),
    ending: pick('ending', 'any'),
    fire: pick('fire', 'any'),
    popular: pick('popular', 'any'),
    sort: pick('sort', 'recommended'),
    panel: pick('panel', 'none'),
    load: preset.load || '',
    photo: preset.photo || '',
  };
}

// The Popular banner (Slides item 4/6: the reference is a picture-led brand banner with a "Grab Now" button): the most ordered items' photos, the title, the top
// saving and a button-looking label; the whole banner is one link to the Popular list.
function popularBannerHtml(s, c) {
  const seen = new Set();
  const top = topSellersOf(s).filter(it => it.left > 0 && !seen.has(it.product) && seen.add(it.product)).slice(0, 3);
  if (top.length === 0) return '';
  const rate = Math.max(...top.map(it => it.rate || 0));
  return `<a class="popular-banner" href="#" data-route-to="${DISCOVER_ROUTE}" data-query="popular=1" aria-labelledby="pop-h">` +
    `<span class="popular-text"><span class="popular-title" id="pop-h">${esc(c.popularBannerTitle)}</span>` +
    `<span class="popular-line">${esc(fill(c.popularBannerText, {rate}))}</span>` +
    `<span class="popular-cta">${esc(c.popularBannerCta)}${shopIcon('chevron')}</span></span>` +
    `<span class="popular-photos" aria-hidden="true">${top.map(it => productPhotoHtml(it.photo)).join('')}</span></a>`;
}

function discoverMain(s, v, savedCodes, actions) {
  const c = s.copy.discover;
  const loading = v.load === 'loading';
  // No store in range of the address: the shared empty state only (no search, no filters, no cards).
  const none = s.nearby.length === 0;

  // The top row is Home's: the address menu, the bell and the cart. The tab bar says this is Discover, so no title is drawn.
  const top = `<h1 class="sr-only">${esc(s.copy.discover.title)}</h1><div class="hub-top list-top"><div class="hub-address">${addressMenuHtml(s)}</div>${actions}</div>`;
  if (none) return top + `<div class="shop-body">${noStoresHtml(s)}</div>`;

  // The collection on show, by its tile's value. A value that is not a collection shows none.
  const collection = s.discoverCollections.find(col => col.value === v.collection) || null;
  // The search and the filters run over the offers of the stores in range; each product then shows once, with its best offer (lowest price, then nearest).
  // Fire offers keeps the items that have a timer (the Map's Fire offers filter).
  let pool = v.fire === '1' ? s.rangeItems.filter(it => fireOfferOf(s, it.code) !== null) : s.rangeItems;
  // Popular keeps the products customers order the most, most ordered first (topSellersOf); each product then shows once, with its best offer.
  const topKeys = v.popular === '1' ? topSellersOf(s).map(it => it.product.toLowerCase()) : null;
  if (topKeys) pool = pool.filter(it => topKeys.includes(it.product.toLowerCase()));
  let shown = loading ? [] : listProducts(pool, {...v, today: s.today, keys: collection ? collection.keys : null});
  if (topKeys && v.sort === 'recommended') shown = [...shown].sort((a, b) => topKeys.indexOf(a.product.toLowerCase()) - topKeys.indexOf(b.product.toLowerCase()));
  const filtersOn = v.savings !== 'any' || v.pickup !== 'any' || v.ending !== 'any' || v.fire === '1' || v.popular === '1' || collection !== null;
  // The search field is bound to the q parameter (typing updates the URL in place). Clear search shows only when there is text.
  const search = searchFieldHtml({value: v.q, placeholder: c.searchPlaceholder, label: c.searchLabel, clearLabel: c.clear});

  // The category row scrolls sideways (the reference's sub-category row); on Home it spreads across the hero.
  const categories = categoryRowHtml({categories: s.categories, current: v.category, route: DISCOVER_ROUTE, label: s.copy.home.categories});

  // The list as it is now (its non-default choices), so an item opened from it returns here as it was (see listReturnQuery).
  const ret = listReturnQuery({q: [String(v.q).trim(), ''], category: [v.category, 'all'], collection: [v.collection, ''], savings: [v.savings, 'any'],
    pickup: [v.pickup, 'any'], ending: [v.ending, 'any'], fire: [v.fire, 'any'], popular: [v.popular, 'any'], sort: [v.sort, 'recommended']});
  let results;
  if (loading) {
    results = `<p class="shop-status" role="status" aria-busy="true">${esc(c.loading)}</p>` + skeletonListHtml(2);
  } else if (shown.length === 0) {
    const emptyCategory = v.category !== 'all' && !v.q;
    results = emptyBlock(emptyCategory
      ? {title: fill(c.emptyCategoryTitle, {category: (s.categories.find(cat => cat.value === v.category) || {}).label || ''}), text: c.emptyCategoryText}
      : {title: c.emptyTitle, text: c.emptyText});
    // Nothing found: a way on. The categories to try (the Filter button stays the screen's one primary).
    if (!emptyCategory) {
      results += `<section class="shop-section" aria-labelledby="try-h"><h2 class="shop-h2" id="try-h">${esc(c.emptySuggest)}</h2><div class="shop-chip-row">${
        s.categories.filter(cat => cat.value !== 'all' && cat.value !== 'promotions').slice(0, 4).map(cat =>
          chipLinkHtml({label: cat.label, route: DISCOVER, query: {category: cat.value}, section: c.emptySuggest})).join('')}</div></section>`;
    }
  } else {
    // The photo view 'first' loads the first card's picture only: its heart and add button float over the grey placeholder.
    results = `<div class="product-list">${shown.map((it, i) => productCardHtml(s, it, 'discover', '', {loading: v.photo === 'first' && i === 0, ret})).join('')}</div>`;
  }
  const count = loading ? '' : (shown.length === 1 ? c.countOne : fill(c.count, {count: shown.length}));
  // Reset clears the filters and the collection. It is not shown while the panel is open (the panel has its own Reset).
  const reset = filtersOn && v.panel !== 'filter' ? button({label: c.reset, variant: 'secondary', route: DISCOVER}) : '';

  // The condensed header: the search field stays at the top while the list scrolls (the title and the branch scroll away). The chip row sticks under it.
  // Discover is a tab, so it has no Back.
  const head = `<div class="sticky-band is-top list-head">${search}</div>`;

  // A chosen collection names its list above the count.
  const heading = collection ? `<h2 class="shop-h2 is-spaced">${esc(collection.label)}</h2>` : '';

  // The tab's dot says there is a promotion to see (tabDotsOf), so the promotion is here, labelled New, above the list (17 Dec 2026 review, finding 11). It shows on the plain list only.
  const promoBanner = !loading && s.bannerPromo && !filtersOn && !String(v.q).trim() && v.category === 'all'
    ? `<div class="shop-section">${bannerHtml({icon: 'tag', titleId: 'promo-h', label: s.copy.notifications.newLabel, compact: true, title: c.bannerTitle,
      text: fill(c.bannerText, {code: s.bannerPromo.code, rate: s.bannerPromo.rate, item: s.bannerPromo.product})})}</div>`
    : '';

  // The Popular banner (Slides item 4): a clear way in to the most ordered items; it shows on the plain list and opens the list filtered to Popular.
  const popularBanner = !loading && !filtersOn && !String(v.q).trim() && v.category === 'all' ? `<div class="shop-section">${popularBannerHtml(s, c)}</div>` : '';
  return top + head + categories +
    listFiltersHtml(s, v, {count: shown.length, reset: {route: DISCOVER}}) +
    (!filtersOn && !String(v.q).trim() && v.category === 'all' ? promoBannersHtml(s) : '') + popularBanner + promoBanner + heading + `<h2 class="sr-only">${esc(c.title)}</h2><div class="count-row"><p class="shop-count">${esc(count)}</p>${reset}</div>` + results;
}

mountShop({
  defaultRoute: DISCOVER,
  build: ({found, params, s, topActions}) => {
    const view = (found && found.state.view) || {};
    return {tab: 'discover', top: false, cart: false, main: discoverMain(s, resolveView(found, params), savedCodesOf(params, view, s.branchCode), topActions)};
  },
  // The Filter panel sits under the chip row, below the fold. When it is open (by its URL or by the Filter button), the screen reveals it
  // 24 px under the pinned chip row (--space-24 below the row's pinned bottom), so the gap holds when the top row above the chips changes height.
  afterDraw: ({params, view}) => (params.has('panel') ? params.get('panel') : view.panel) === 'filter' && revealScroll('filter-panel', {under: '.sticky-band.is-chips'}),
});
