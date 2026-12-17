// Store (flow 78, states s78.store*): a market's own page, redrawn 14 Dec 2026 to the owner's approved drawing. A short cover; the logo, name,
// rating and distance; pickup and delivery in one card; a search of this market; then this market's filter chips (All, Offers, Baskets,
// collections, categories) in Discover's chip design; the baskets as two small cards; then each product once in a two-column grid. the price note and Fees information come last. The top bar holds Back, the save heart and the cart; once something is in the cart a bar at
// the foot shows the count and total. The loading states are the state's view, not a timer. The save toggle is the sfav parameter.
import {mountShop, productCardHtml, logoTileHtml, pictureHtml, pickupHours, ratingHtml, savedCodesOf, toggledCodes, ratingLinkHtml, searchFieldHtml, quickFiltersHtml, fireFilterChipHtml, ITEM_ROUTE, skeletonListHtml} from '../../components/shop.js';
import {emptyBlock, esc, notice} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {money} from '../../components/shop-money.js';
import {shopIcon} from '../../components/icons.js';
import {storeTopSellersOf, FROM_ROUTES, scopeOf, pickupView, fireOfferOf, sourceOf, sortItems} from '../../components/shop-data.js';
import {basketCardHtml} from '../../components/shop-basket.js';
import {artSvg} from '../../components/shop-art.js';
import {currentParams, setParams} from '../../components/app.js';

const HOME_ROUTE = 's65.home';

// Back returns to the screen the store was opened from (from=groceries, from=home, ...); Home when none is named. A store opened from an item (its
// seller row, from=item) goes back to that item with its code, and with the screen the item was opened from (itemfrom, as the item's own Back needs).
// A store opened from the offers map (from=map) goes back to the map in the state it was left in: ret is the map's own query (filter, zoom, search, store).
function backOf(params, view) {
  const from = params.get('from') || view.from;
  if (from === 'map') return {route: FROM_ROUTES.map, query: Object.fromEntries(new URLSearchParams(params.get('ret') || ''))};
  if (from === 'basket') return {route: 's81.basket', query: Object.fromEntries(Object.entries({code: params.get('code'), from: params.get('itemfrom')}).filter(([, value]) => value))};
  if (from !== 'item') return {route: FROM_ROUTES[from] || HOME_ROUTE};
  const query = {code: params.get('code'), from: params.get('itemfrom')};
  return {route: ITEM_ROUTE, query: Object.fromEntries(Object.entries(query).filter(([, value]) => value))};
}

// The market's filters: All, Offers (a promo code or a countdown), Baskets, then this market's themed collections and, unless the market
// arranges itself by theme only, its categories. A filter with nothing behind it is not shown.
function filtersOf(s) {
  const c = s.copy.store;
  const promoCodes = new Set((s.promotions || []).map(p => p.item));
  const out = [{id: 'all', label: c.all, items: s.storeItems, baskets: s.storeBaskets}];
  const offers = s.storeItems.filter(it => promoCodes.has(it.code) || fireOfferOf(s, it.code) !== null);
  if (offers.length > 0) out.push({id: 'promotions', label: c.offers, icon: 'tag', items: offers, baskets: []});
  if (s.storeBaskets.length > 0) out.push({id: 'baskets', label: c.baskets, icon: 'bag', items: [], baskets: s.storeBaskets});
  (s.collections || []).forEach((col, i) => {
    const items = s.storeItems.filter(it => col.items.includes(it.code));
    if (items.length > 0) out.push({id: `col-${i}`, label: col.label, items, baskets: []});
  });
  for (const cat of (s.branchSections === 'themed' ? [] : s.categories)) {
    if (cat.value === 'all' || cat.value === 'promotions') continue;
    const items = s.storeItems.filter(it => it.category === cat.value);
    if (items.length > 0) out.push({id: cat.value, label: cat.label, items, baskets: []});
  }
  return out;
}

// What the chosen filter and the search leave: the baskets as two small cards, then each product once, the top sellers first and the
// sold-out ones last. The chips look and stick as Discover's do; the chosen one is orange with an X that goes back to All.
function productsHtml(s, v) {
  const c = s.copy.store;
  const filters = filtersOf(s);
  const on = filters.find(f => f.id === v.category) || filters[0];
  const words = v.q.trim().toLowerCase();
  const found = name => !words || name.toLowerCase().includes(words);
  const top = storeTopSellersOf(s).map(it => it.code);
  const rank = it => (it.left > 0 ? 0 : 1000) + (top.includes(it.code) ? top.indexOf(it.code) : 500);
  const fire = it => v.fire !== '1' || fireOfferOf(s, it.code) !== null;
  const items = sortItems(on.items.filter(it => found(it.product) && fire(it)).sort((a, b) => rank(a) - rank(b)), v.qsort, s.today);
  const baskets = on.baskets.filter(b => found(b.product) && fire(b));
  const loading = v.cards === 'loading';
  const chip = f => {
    const isOn = f === on, clears = isOn && f.id !== 'all';
    return `<button class="shop-chip${isOn ? ' is-on' : ''}" type="button" data-set="category=${esc(clears ? 'all' : f.id)}" aria-pressed="${isOn}">` +
      `${f.icon ? shopIcon(f.icon) : ''}<span>${esc(f.label)}</span>${clears ? shopIcon('close') : ''}</button>`;
  };
  // The store's section chips (All, Offers, Baskets, Breakfast, ...) are gone (owner, 17 Dec 2026, R57): the page shows the baskets, then every product, under one chip row.
  const controls = '';
  const basketSection = baskets.length > 0
    ? `<section class="shop-section" aria-labelledby="sec-baskets-h"><h2 class="shop-h2" id="sec-baskets-h">${esc(c.baskets)}</h2><div class="market-baskets">` +
      baskets.map(b => basketCardHtml(s, b, {variant: 'pick', from: 'store', branch: s.branchCode, section: c.baskets})).join('') + `</div></section>`
    : '';
  const title = on.id !== 'all' && on.id !== 'baskets' ? on.label : c.allProducts;
  const itemSection = items.length > 0
    ? `<section class="shop-section" aria-labelledby="sec-items-h"><h2 class="shop-h2" id="sec-items-h">${esc(title)}</h2><div class="product-grid">` +
      items.map(it => productCardHtml(s, it, 'store', '', {loading, arriving: v.arriving})).join('') + `</div></section>`
    : '';
  const none = !basketSection && !itemSection
    ? (s.storeItems.length === 0 ? emptyBlock({title: s.copy.home.emptyTitle, text: s.copy.home.emptyText}) : emptyBlock({title: c.noMatch, text: c.noMatchText}))
    : '';
  return {controls: controls + (items.length > 0 || baskets.length > 0 || v.qsort !== 'recommended' || v.fire === '1' ? quickFiltersHtml(s.copy.discover, {param: 'qsort', value: v.qsort, nearest: false, extra: fireFilterChipHtml(s.copy.discover, v.fire)}) : ''), body: basketSection + itemSection + none};
}

// The bar at the foot, once something is in the cart: how many and the total, as a way into the cart.
function cartBarHtml(s) {
  const c = s.copy.store;
  // This market's lines only: each market has its own cart and checkout.
  const lines = s.lines.filter(l => sourceOf(s, l.code)?.branch === s.branchCode);
  const count = lines.reduce((n, l) => n + l.qty, 0);
  if (count === 0) return '';
  const total = lines.reduce((n, l) => n + l.qty * sourceOf(s, l.code).price, 0);
  const query = new URLSearchParams({opener: 's78.store', openerq: `branch=${s.branchCode}`}).toString();
  return `<div class="shop-actions buy-foot"><a class="btn btn-primary cart-bar" href="#" data-route-to="s68.cart" data-query="${esc(query)}">` +
    `<span>${esc(count === 1 ? c.viewCartOne : fill(c.viewCartMany, {count}))}</span><span>${esc(money(total))}</span></a></div>`;
}

function storeMain(s, v) {
  const c = s.copy.store;
  // The store's first two steps, as the reference's (timed on the video): the grey picture band with the back chevron only (enter, 10.25 s),
  // then the same band darker with the header icons (loading, 10.5 s). No text, card or button is drawn; the status is read by screen readers.
  if (v.net === 'enter' || v.net === 'loading') {
    const band = (v.net === 'enter' ? 'is-light' : 'is-dark') + (v.playing ? ' is-playing' : '');
    return `<div class="item-hero"><div class="item-photo skeleton-photo ${band}" aria-hidden="true"></div></div>` +
      `<div class="item-body is-empty"><h1 class="sr-only">${esc(c.loading)}</h1><p class="sr-only" role="status" aria-busy="true">${esc(c.loading)}</p>${skeletonListHtml(2)}</div>`;
  }
  // The content step (the reference's, 10.70 to 11.05 s) plays with a grey backdrop behind the loaded layer; without play, the loaded layer in full.
  const playing = v.playing && v.cards === 'loading';
  const backdrop = playing
    ? `<div class="store-backdrop" aria-hidden="true"><div class="item-hero"><div class="item-photo skeleton-photo is-deep"></div></div>` +
      `<div class="item-body is-empty"></div></div>`
    : '';
  const hero = `<div class="item-hero store-hero is-page${playing ? ' is-playing' : ''}"><div class="item-photo">${pictureHtml(s.branchHero)}</div></div>`;

  // The market: its logo, name, what shoppers said and how far it is (the distance opens the map).
  const rating = s.branchRating ? ratingHtml(s.copy, {rating: s.branchRating}) : '';
  const distance = s.branchDistance ? `<a class="map-link" href="#" data-route-to="s80.offers-map" data-query="branch=${esc(s.branchCode)}" aria-label="${esc(c.showMap)}">${esc(s.branchDistance)}</a>` : '';
  const head = `<div class="market-head">${logoTileHtml(s.branchLogo)}<div><h1 class="shop-title">${esc(s.brand || s.branch)}</h1>` +
    `<p class="item-meta">${[rating ? ratingLinkHtml(s.copy, 'market', s.branchCode, `<span>${rating}</span>`) : '', distance].filter(Boolean).join(' · ')}</p></div></div>`;

  // Pickup and delivery in one card, as on the product page. The customer chooses at checkout.
  const d = s.branchDelivery;
  const row = (icon, text, value, off = false) => `<li class="get-row${off ? ' is-off' : ''}">${shopIcon(icon)}<span class="get-text">${esc(text)}</span><span class="get-value">${esc(value)}</span></li>`;
  const getCard = `<section class="get-card" aria-label="${esc(s.copy.item.modeLabel)}"><ul>` +
    row('walk', `${s.copy.item.modePickup} ${s.branchPickupMinutes || pickupHours(s) || ''}`, c.free) +
    (d.offered ? row('bike', `${s.copy.item.modeDelivery} ${d.minutes}`, s.firstOrder ? s.copy.item.freeFirst : money(d.fee)) : row('bike', s.copy.item.deliveryOff, '', true)) +
    `</ul></section>`;

  const search = searchFieldHtml({value: v.q, placeholder: fill(c.searchIn, {store: s.brand || s.branch}), label: fill(c.searchIn, {store: s.brand || s.branch}), clearLabel: s.copy.discover.clearSearch});
  const products = productsHtml(s, v);

  // A store out of range of the address still opens (a direct link): its notice shows, and its add buttons are off (productCardHtml).
  const rangeNote = s.stores.get(s.branchCode).inRange ? '' :
    notice({title: s.copy.shop.outOfRangeTitle, text: fill(s.copy.shop.outOfRangeText, {radius: s.radiusKm})});

  return backdrop + hero +
    `<div class="item-body${playing ? ' is-playing' : ''}">` + head + rangeNote + getCard + search + products.controls + products.body +
    (s.storeItems.some(it => it.rate > 0) ? `<p class="price-note">${esc(s.lowestShown ? s.copy.price.note30 : s.copy.price.note)}</p>` : '') +
    `<a class="footer-link" href="#" data-route-to="s76.help">${esc(s.copy.item.footerInfoDelivery)}</a>` +
    cartBarHtml(s) +
    `</div>`;
}

// The store's opening, as the reference's timed steps: the enter step (the grey band and the chevron, 0.45 s), the loading step (the darker band
// and the header icons, 0.25 s) and the content step (the grey backdrop under the loaded layer, 0.35 s), then the store. Each step is a CSS
// animation (shop.css), and its end hands on to the next named state. A click plays the steps (play=1); a state opened by its URL (no play)
// stays where it is. The product photos fade in after the content step (arrive=1), and that parameter goes when the last photo has faded in.
const OPENING = {
  'store-band-enter': {route: 's78.store-enter', next: 's78.store-loading', play: '1', arrive: null},
  'store-band-loading': {route: 's78.store-loading', next: 's78.store-cards-loading', play: '1', arrive: null},
  'store-layer-in': {route: 's78.store-cards-loading', next: 's78.store', play: null, arrive: '1'},
};
document.addEventListener('animationend', e => {
  const params = currentParams();
  const step = OPENING[e.animationName];
  if (step && params.get('play') === '1' && params.get('state') === step.route) {
    setParams({state: step.next, play: step.play, arrive: step.arrive}, {replace: true});
  } else if (e.animationName === 'store-photo-in' && params.get('arrive') === '1' &&
    !document.getAnimations().some(a => a.animationName === 'store-photo-in' && a.playState !== 'finished')) {
    setParams({arrive: null}, {replace: true});
  }
});

mountShop({
  defaultRoute: 's78.store',
  build: ({params, s: loaded, view}) => {
    // The store page shows pickup: Pickup and Delivery are labels, and the customer chooses at checkout (15 Nov 2026), so the store is read at pickup.
    const s = loaded.branchCode ? scopeOf(pickupView(loaded), loaded.branchCode) : loaded;
    // A store with no items has no photos to fade in, so no animation ends: the arrive parameter is dropped here.
    if (params.get('arrive') === '1' && s.storeItems.length === 0) queueMicrotask(() => setParams({arrive: null}, {replace: true}));
    // The choices are URL parameters, as on Discover; a sample state presets them.
    const pick = (key, fallback) => (params.has(key) ? params.get(key) : (view[key] ?? fallback));
    const v = {
      q: pick('q', ''), category: pick('category', 'all'), qsort: pick('qsort', 'recommended'), fire: pick('fire', 'any'),
      net: view.net || '',
      cards: view.cards || '',
      // A click plays the opening (play=1), and the loaded store fades its picture in after it (arrive=1).
      playing: params.get('play') === '1',
      arriving: params.get('arrive') === '1',
    };
    const savedCodes = savedCodesOf(params, view, s.branchCode);
    const saved = savedCodes.includes(s.branchCode);
    // The save toggle (the branch's code in the sfav list). The top bar is the reference's: search, save and ⋮ (Help), with no cart button.
    const save = `<button class="icon-btn" type="button" data-set="sfav=${esc(toggledCodes(savedCodes, s.branchCode))}" aria-pressed="${saved}" ` +
      `aria-label="${esc(fill(s.copy.store.saveStore, {branch: s.branch}))}">${shopIcon('heart')}</button>`;
    // The compact header's line: the minutes, then the fee. A pickup store's "Free" carries the walk icon, as the reference's header does.
    const meta = s.mode === 'delivery'
      ? (s.deliveryFee > 0
        // With a fee the line is "Fee SAR 5.00": the word "Delivery" with the price is 2 to 4 px too wide for the compact header on a phone.
        ? esc(fill(s.copy.store.metaDeliveryFee, {times: s.branchDelivery.minutes, fee: money(s.deliveryFee)}))
        : esc(fill(s.copy.store.metaDelivery, {times: s.branchDelivery.minutes, fee: s.copy.store.free})))
      : `${esc(s.branchPickupMinutes || pickupHours(s) || s.copy.card.noRating)} · <span class="top-walk">${shopIcon('walk')}</span>${esc(s.copy.store.free)}`;
    return {
      tab: null,
      layout: 'photo',
      back: {...backOf(params, view), label: s.copy.shell.back},
      topTitle: v.net === 'loading' || v.net === 'enter' ? '' : `<span class="top-name">${esc(s.branch)}</span><span class="top-meta">${meta}</span>`,
      // The status row floats over the picture, as the reference's store page does.
      statusOver: true,
      topExtra: v.net === 'enter' ? '' : save,
      main: storeMain(s, v),
    };
  },
  // The chosen filter stays in sight: the row scrolls sideways to it after each draw.
  afterDraw: () => {
    const row = document.querySelector('.store-hero+.item-body .shop-controls'), on = row?.querySelector('.is-on');
    if (on) row.scrollLeft += on.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - on.offsetWidth) / 2;
  },
});
