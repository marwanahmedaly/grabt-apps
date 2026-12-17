// Retailers (flow 65, states s65.retailers*; Slides items 7 and 9, 17 Dec 2026): every store in range of the address as a white retailer card, the same card as Home's
// Retailers row (logo, name, branch and distance, rating, its top offer, a chevron), stacked. The search and the quick filters (Nearest, Top rated, Biggest discount) work on the list; the
// choices are URL parameters (q, sort). A row opens the store page; its Back returns here (from=retailers).
import {mountShop, searchFieldHtml, quickFiltersHtml, logoTileHtml, ratingHtml, noStoresHtml} from '../../components/shop.js';
import {esc, emptyBlock, button} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {shopIcon} from '../../components/icons.js';

const HOME = 's65.home';
const SELF = 's65.retailers';

// The stores the search leaves, in the order the quick filter asks: Nearest (the default), Top rated (average, then count) or Biggest discount (the store's top rate).
function listOf(s, q, sort) {
  const words = q.trim().toLowerCase();
  const rows = s.branches.filter(b => b.inRange && (!words || [b.brand, b.name].some(t => (t || '').toLowerCase().includes(words))));
  const order = {
    'top-rated': (a, b) => ((b.rating && b.rating.average) || 0) - ((a.rating && a.rating.average) || 0) || ((b.rating && b.rating.count) || 0) - ((a.rating && a.rating.count) || 0) || a.km - b.km,
    discount: (a, b) => (b.topRate || 0) - (a.topRate || 0) || a.km - b.km,
  }[sort] || ((a, b) => a.km - b.km);
  return rows.sort(order);
}

function rowHtml(s, b, c) {
  const query = new URLSearchParams({branch: b.code, from: 'retailers', play: '1'}).toString();
  return `<a class="retailer-row" href="#" data-route-to="s78.store-enter" data-query="${esc(query)}">${logoTileHtml(b.logo)}` +
    `<span class="retailer-text"><span class="product-name">${esc(b.brand || b.name)}</span>` +
    `<span class="product-meta">${esc(fill(c.branchLine, {branch: b.name, distance: b.distance}))}</span>` +
    (b.rating ? `<span class="product-meta">${ratingHtml(s.copy, b)}</span>` : '') +
    `<span class="retailer-tags">${b.topRate > 0 ? `<span class="offer-chip">${esc(fill(c.off, {rate: b.topRate}))}</span>` : `<span class="product-meta">${esc(c.noOffers)}</span>`}</span></span>` +
    `<span class="retailer-go" aria-hidden="true">${shopIcon('chevron')}</span></a>`;
}

mountShop({
  defaultRoute: SELF,
  build: ({found, params, s}) => {
    const view = (found && found.state.view) || {};
    const pick = (key, fallback) => (params.has(key) ? params.get(key) : (view[key] ?? fallback));
    const q = pick('q', ''), sort = pick('sort', 'recommended');
    const c = s.copy.retailers;
    const rows = listOf(s, q, sort);
    const none = s.nearby.length === 0;
    const count = rows.length === 1 ? c.countOne : fill(c.count, {count: rows.length});
    const main = none ? noStoresHtml(s)
      : `<div class="sticky-band is-top list-head">${searchFieldHtml({value: q, placeholder: c.searchPlaceholder, label: c.searchLabel, clearLabel: c.clear})}</div>` +
        quickFiltersHtml(s.copy.discover, {param: 'sort', value: sort}) +
        `<h2 class="sr-only">${esc(c.title)}</h2><p class="shop-count">${esc(count)}</p>` +
        (rows.length === 0 ? emptyBlock({title: c.emptyTitle, text: c.emptyText}) + `<div class="shop-actions">${button({label: s.copy.discover.reset, variant: 'secondary', route: SELF})}</div>`
          : `<div class="retailer-list">${rows.map(b => rowHtml(s, b, c)).join('')}</div>`);
    return {tab: null, back: {route: HOME, label: s.copy.shell.back}, heading: c.title, main};
  },
});
