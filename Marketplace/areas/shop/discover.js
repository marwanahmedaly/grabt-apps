// Discover (flow 65, states s65.discover*, trimmed 16 Nov 2026): the search and list page. The title and the range pill, the search field and the product categories (round
// icons), the chip row (Filter, the Pickup chip, Fire offers, a sort menu) which stick to the top, a Filter panel (savings, use-by date and pickup window), then the count and the
// items as cards. The browse sections (the welcome offer, the best promo code, the supermarkets, the baskets, the themes) are on Home: under 29 cards a customer never reached
// them here. Every choice is a URL parameter (q, category, collection, savings, pickup, ending, fire, sort, panel), so a state opened by its URL shows the same result as a
// click through. A category and a collection drop each other; Reset appears while a filter or a collection is on.
import {mountShop, revealScroll, productCardHtml, chipLinkHtml, listReturnQuery, categoryRowHtml, searchFieldHtml, noStoresHtml, savedCodesOf, DISCOVER_ROUTE} from '../../components/shop.js';
import {button, dropdown, emptyBlock, skeletonCard, esc} from '../../components/ui.js';
import {shopIcon} from '../../components/icons.js';
import {fill} from '../../components/discount.js';
import {listProducts, fireOfferOf} from '../../components/shop-data.js';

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
    sort: pick('sort', 'recommended'),
    panel: pick('panel', 'none'),
    load: preset.load || '',
    photo: preset.photo || '',
  };
}

function discoverMain(s, v, savedCodes) {
  const c = s.copy.discover;
  const loading = v.load === 'loading';
  // No store in range of the address: the shared empty state only (no search, no filters, no cards).
  const none = s.nearby.length === 0;

  const range = `<p class="branch-pill">${esc(fill(c.rangeLine, {radius: s.radiusKm, address: s.address.text}))}</p>`;
  if (none) return range + `<div class="shop-body">${noStoresHtml(s)}</div>`;

  // The collection on show, by its tile's value. A value that is not a collection shows none.
  const collection = s.discoverCollections.find(col => col.value === v.collection) || null;
  // The search and the filters run over the offers of the stores in range; each product then shows once, with its best offer (lowest price, then nearest).
  // Fire offers keeps the items that have a timer (the Map's Fire offers filter).
  const pool = v.fire === '1' ? s.rangeItems.filter(it => fireOfferOf(s, it.code) !== null) : s.rangeItems;
  const shown = loading ? [] : listProducts(pool, {...v, today: s.today, keys: collection ? collection.keys : null});
  const filtersOn = v.savings !== 'any' || v.pickup !== 'any' || v.ending !== 'any' || v.fire === '1' || collection !== null;
  // The search field is bound to the q parameter (typing updates the URL in place). Clear search shows only when there is text.
  const search = searchFieldHtml({value: v.q, placeholder: c.searchPlaceholder, label: c.searchLabel, clearLabel: c.clear});

  // The category row scrolls sideways (the reference's sub-category row); on Home it spreads across the hero.
  const categories = categoryRowHtml({categories: s.categories, current: v.category, route: DISCOVER_ROUTE, label: s.copy.home.categories});

  // Filter is the primary action of the list; while the panel is open its Show button is the primary one.
  const filterButton = button({label: c.filter, variant: v.panel === 'filter' ? 'secondary' : 'primary', set: 'panel=filter'});
  // The Pickup chip, as in the reference: outlined while no window is chosen (it opens the Filter panel, where the window is picked);
  // filled with an X once one is chosen (the X clears it).
  const picked = s.windows.find(w => w.value === v.pickup);
  const pickupChip = picked
    ? `<button class="shop-chip is-on" type="button" data-set="pickup=any" aria-label="${esc(fill(c.pickupClear, {window: picked.label}))}">` +
      `<span>${esc(picked.label.split(' · ')[0])}</span>${shopIcon('close')}</button>`
    : `<button class="shop-chip" type="button" data-set="panel=filter" aria-label="${esc(c.pickupChip)}">` +
      `${shopIcon('walk')}<span>${esc(c.pickupChip)}</span></button>`;
  // The Fire offers chip: outlined while off, filled with an X while on (the X clears it), as the Pickup chip.
  const fireChip = v.fire === '1'
    ? `<button class="shop-chip is-on" type="button" data-set="fire=any" aria-label="${esc(c.fireClear)}">${shopIcon('fire')}<span>${esc(c.fireChip)}</span>${shopIcon('close')}</button>`
    : `<button class="shop-chip" type="button" data-set="fire=1" aria-label="${esc(c.fireChip)}">${shopIcon('fire')}<span>${esc(c.fireChip)}</span></button>`;
  const sortMenu = dropdown({id: 'sort', label: c.sortTitle, value: v.sort, param: 'sort', defaultShowsLabel: true, options: [
    {value: 'recommended', label: c.sortRecommended},
    {value: 'ending', label: c.sortEnding},
    {value: 'savings', label: c.sortSavings},
    {value: 'price-low', label: c.sortPriceLow},
    {value: 'price-high', label: c.sortPriceHigh},
  ]});

  const panel = v.panel !== 'filter' ? '' :
    `<section class="shop-panel" id="filter-panel" aria-labelledby="filter-h"><h2 class="shop-h2" id="filter-h">${esc(c.filterTitle)}</h2>` +
    dropdown({id: 'savings', label: c.filterSavings, value: v.savings, param: 'savings', defaultShowsLabel: true, options: [
      {value: 'any', label: c.savingsAny},
      {value: '20', label: c.savings20},
    ]}) +
    dropdown({id: 'ending', label: c.filterEnding, value: v.ending, param: 'ending', defaultShowsLabel: true, options: [
      {value: 'any', label: c.endingAny},
      {value: '2', label: c.ending2},
    ]}) +
    dropdown({id: 'pickup', label: c.filterPickup, value: v.pickup, param: 'pickup', defaultShowsLabel: true, options: [
      {value: 'any', label: c.pickupAny},
      ...s.windows,
    ]}) +
    `<div class="shop-actions">` +
    button({label: fill(shown.length === 1 ? c.showOne : c.show, {count: shown.length}), variant: 'primary', set: 'panel=none'}) +
    button({label: c.reset, variant: 'secondary', route: DISCOVER}) +
    `</div></section>`;

  // The list as it is now (its non-default choices), so an item opened from it returns here as it was (see listReturnQuery).
  const ret = listReturnQuery({q: [String(v.q).trim(), ''], category: [v.category, 'all'], collection: [v.collection, ''], savings: [v.savings, 'any'],
    pickup: [v.pickup, 'any'], ending: [v.ending, 'any'], fire: [v.fire, 'any'], sort: [v.sort, 'recommended']});
  let results;
  if (loading) {
    results = `<p class="shop-status" role="status" aria-busy="true">${esc(c.loading)}</p>` + skeletonCard(2);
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

  return range + head + categories +
    `<div class="sticky-band is-chips"><div class="shop-controls">${filterButton}${pickupChip}${fireChip}${sortMenu}</div></div>` + panel +
    heading + `<div class="count-row"><p class="shop-count">${esc(count)}</p>${reset}</div>` + results;
}

mountShop({
  defaultRoute: DISCOVER,
  build: ({found, params, s}) => {
    const view = (found && found.state.view) || {};
    return {tab: 'discover', heading: s.copy.discover.title, main: discoverMain(s, resolveView(found, params), savedCodesOf(params, view, s.branchCode))};
  },
  // The Filter panel sits under the chip row, below the fold. When it is open (by its URL or by the Filter button), the screen reveals it
  // 24 px under the pinned chip row (--space-24 below the row's pinned bottom), so the gap holds when the top row above the chips changes height.
  afterDraw: ({params, view}) => (params.has('panel') ? params.get('panel') : view.panel) === 'filter' && revealScroll('filter-panel', {under: '.sticky-band.is-chips'}),
});
