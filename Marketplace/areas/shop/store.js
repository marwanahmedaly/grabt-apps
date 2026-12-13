// Store (flow 78, states s78.store*): a branch's own page, laid out as the reference video's store page. The branch is the branch parameter
// (or the state's branch): its picture, its tile and its name, with a round arrow to Discover; the Pickup and Delivery choice (the mode
// parameter; Delivery is off where the branch does not offer it); four facts (rating, then the pickup hours and fee, or the delivery time and
// fee, and the distance); the promotion pill; and sticky tabs that jump
// to the sections. The sections are Baskets (the market's own, first, when one is on offer), Promotions (when an approved promotion exists, as a row), Top sellers (the items the example orders hold,
// most first; no figure is shown), and one section for each category (a grid). Every card has its own add button. The top bar holds the
// search (to Discover), the save toggle and the ⋮ menu, with no cart button (the reference's header has none); once the picture has scrolled away the top bar shows the branch's name and its pickup line. The loading
// states are the state's view, not a timer. The save toggle is the sfav parameter (the saved branch codes).
import {mountShop, revealScroll, productCardHtml, disclosureHtml, logoTileHtml, pictureHtml, pickupHours, ratingText, savedCodesOf, toggledCodes, fulfilmentHtml, deliveryFeeValueHtml, ITEM_ROUTE} from '../../components/shop.js';
import {emptyBlock, esc, notice} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {money} from '../../components/shop-money.js';
import {shopIcon} from '../../components/icons.js';
import {storeTopSellersOf, FROM_ROUTES, scopeOf, pickupView} from '../../components/shop-data.js';
import {basketCardHtml, basketsHeadHtml} from '../../components/shop-basket.js';
import {artSvg} from '../../components/shop-art.js';
import {currentParams, setParams} from '../../components/app.js';
import {myRequest, ask} from '../../components/offer-requests.js';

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

// The sections: the market's Baskets first (its own shelf, when a basket of this branch is on offer), then Promotions, Top sellers, and one for
// each category that has an item (the reference's order).
function sectionsOf(s) {
  const c = s.copy.store;
  const out = [];
  if (s.storeBaskets.length > 0) out.push({id: 'sec-baskets', label: c.baskets, baskets: s.storeBaskets});
  const promoItems = s.storeItems.filter(it => (s.promotions || []).some(p => p.item === it.code));
  if (promoItems.length > 0) out.push({id: 'sec-promo', label: c.promotions, items: promoItems, row: true, arrow: true});
  const top = storeTopSellersOf(s);
  if (top.length > 0) out.push({id: 'sec-top', label: c.topSellers, items: top, row: true});
  // The themed collections: one grid section each, with the items of this branch that the collection names.
  (s.collections || []).forEach((col, i) => {
    const items = s.storeItems.filter(it => col.items.includes(it.code));
    if (items.length > 0) out.push({id: `sec-col-${i}`, label: col.label, items});
  });
  for (const cat of (s.branchSections === 'themed' ? [] : s.categories)) {
    // The Promotions category is the Promotions row above, so it is not a second section here.
    if (cat.value === 'all' || cat.value === 'promotions') continue;
    const items = s.storeItems.filter(it => it.category === cat.value);
    if (items.length > 0) out.push({id: `sec-${cat.value}`, label: cat.label, items});
  }
  return out;
}

// One section: its heading (the tab jumps to it), an arrow for Promotions (to the savings filter), and its cards. A Baskets section holds the
// market's basket cards (a list, one card to a row), the other sections the product cards.
function sectionHtml(s, sec, loading, arriving) {
  const arrow = sec.arrow
    ? `<a class="round-arrow" href="#" data-route-to="s65.discover" data-query="savings=20" aria-label="${esc(s.copy.home.seeSavings)}">${shopIcon('chevron')}</a>`
    : '';
  const cards = sec.baskets
    ? sec.baskets.map(b => basketCardHtml(s, b, {variant: 'tile', from: 'store', branch: s.branchCode, section: sec.label})).join('')
    : sec.items.map(it => productCardHtml(s, it, 'store', sec.label, {loading, arriving})).join('');
  const shelf = sec.baskets ? 'basket-list' : (sec.row ? 'product-row' : 'product-grid');
  // The Baskets section's heading says what they are (the shared basket heading); its tab keeps the short label.
  const head = sec.baskets
    ? basketsHeadHtml(s, sec.baskets, {id: `${sec.id}-h`, headingClass: 'shop-h2 item-target'})
    : `<div class="section-head"><h2 class="shop-h2 item-target" id="${esc(sec.id)}-h">${esc(sec.label)}</h2>${arrow}</div>`;
  return `<section class="shop-section store-section" id="${esc(sec.id)}" aria-labelledby="${esc(sec.id)}-h">` + head +
    `<div class="${shelf}">${cards}</div></section>`;
}

// Ask for offers: one open request for each store. The answer comes back as a notification.
function askHtml(s) {
  const c = s.copy.store, p = currentParams(), last = myRequest(s.branchCode);
  if (p.get('ask') === '1' && !(last && last.status === 'waiting')) {
    return `<div class="shop-field"><label for="ask-note">${esc(c.askNote)}</label><textarea class="input" id="ask-note" data-param="anote" data-key="anote" rows="3" maxlength="160">${esc(p.get('anote') || '')}</textarea></div>` +
      `<div class="shop-actions"><button type="button" class="btn btn-primary" data-ask-send="${esc(s.branchCode)}" data-store-name="${esc(s.branch)}">${esc(c.askSend)}</button>` +
      `<button type="button" class="btn btn-ghost" data-set="ask=">${esc(c.askCancel)}</button></div>`;
  }
  const state = !last ? '' : last.status === 'waiting' ? c.askWaiting : last.status === 'answered' ? fill(c.askAnswered, {item: last.offer.name, rate: last.offer.rate}) : last.status === 'none' ? c.askNone : c.askExpired;
  const see = last && last.status === 'answered' ? `<a class="btn btn-secondary" href="#" data-route-to="${ITEM_ROUTE}" data-query="code=${esc(last.offer.code)}&from=discover">${esc(c.askSee)}</a>` : '';
  const again = !last || last.status !== 'waiting' ? `<button type="button" class="btn btn-secondary" data-set="ask=1">${esc(c.askButton)}</button>` : '';
  return (state ? `<p class="shop-intro" role="status">${esc(state)}</p>` : '') + `<div class="shop-actions">${see}${again}</div>`;
}
document.addEventListener('click', e => {
  const b = e.target.closest?.('[data-ask-send]');
  if (!b) return;
  ask(b.dataset.askSend, b.dataset.storeName, document.getElementById('ask-note')?.value);
  setParams({ask: null, anote: null}, {replace: true});
});

function storeMain(s, v) {
  const c = s.copy.store;
  // The store's first two steps, as the reference's (timed on the video): the grey picture band with the back chevron only (enter, 10.25 s),
  // then the same band darker with the header icons (loading, 10.5 s). No text, card or button is drawn; the status is read by screen readers.
  if (v.net === 'enter' || v.net === 'loading') {
    const band = (v.net === 'enter' ? 'is-light' : 'is-dark') + (v.playing ? ' is-playing' : '');
    return `<div class="item-hero"><div class="item-photo skeleton-photo ${band}" aria-hidden="true"></div></div>` +
      `<div class="item-body is-empty"><p class="sr-only" role="status" aria-busy="true">${esc(c.loading)}</p></div>`;
  }
  const sections = sectionsOf(s);
  const hours = pickupHours(s);

  // The hero: the branch's picture, and its tile at the bottom left. The top bar holds the search, the save toggle and the ⋮ menu.
  // The content step (the reference's, 10.70 to 11.05 s) plays with a grey backdrop behind the loaded layer (the hero and the body), which fades in
  // over it while the backdrop shows: the same grey band and white sheet as the loading step. Without play, the state is the loaded layer in full.
  const playing = v.playing && v.cards === 'loading';
  const backdrop = playing
    ? `<div class="store-backdrop" aria-hidden="true"><div class="item-hero"><div class="item-photo skeleton-photo is-deep"></div></div>` +
      `<div class="item-body is-empty"></div></div>`
    : '';
  const hero = `<div class="item-hero store-hero${playing ? ' is-playing' : ''}">` +
    `<div class="item-photo">${pictureHtml(s.branchHero)}</div>` + logoTileHtml(s.branchLogo, true) + `</div>`;

  // The name, and a round arrow to Discover (the branch's items).
  const titleRow = `<div class="item-title-row"><h1 class="shop-title">${esc(s.brand || s.branch)}</h1>` +
    `<a class="round-arrow is-small" href="#" data-route-to="s65.discover" aria-label="${esc(c.seeAll)}">${shopIcon('chevron')}</a></div>`;

  // Pickup and Delivery: what the store offers, as labels (components/shop.js). The customer chooses at checkout. Delivery is off where the branch does not offer it.
  const modes = fulfilmentHtml(s, {pickup: s.branchPickupMinutes || pickupHours(s) || ''});

  // The four facts: the rating (NN% and the count, counted from the votes on the branch's items, else the dash), then for pickup the pickup hours
  // and the pickup fee (the walking mark and Free), or for delivery the delivery time and the fee (struck out and Free on the first order), and the
  // distance from the branch (the example value).
  // Each fact is an icon above its value, the label read by screen readers only (the reference's row of four icon facts).
  const delivery = s.mode === 'delivery';
  // The fact's glyph: the clock has the store's larger face (clockFact); the rest are the shared glyphs.
  const factGlyph = icon => shopIcon(icon === 'clock' ? 'clockFact' : icon);
  const fact = (icon, label, value) => `<div class="info-cell is-${icon}"><span class="info-icon">${factGlyph(icon)}</span><p class="info-label sr-only">${esc(label)}</p><p class="info-value">${value}</p></div>`;
  const rating = fact('thumb', s.copy.item.infoRating, esc(ratingText(s.copy, {rating: s.branchRating})));
  const time = delivery
    ? fact('clock', c.deliveryTimes, esc(s.branchDelivery.minutes))
    : fact('clock', c.times, esc(s.branchPickupMinutes || hours || s.copy.card.noRating));
  const fee = delivery
    ? fact('bike', c.deliveryFee, deliveryFeeValueHtml(s))
    : fact('walk', s.copy.item.feeLabel, `<span class="fee-free">${esc(c.free)}</span>`);
  const distance = delivery ? '' : fact('pin', c.distance, esc(s.branchDistance || s.copy.card.noRating) +
    (s.branchDistance ? `<a class="map-link" href="#" data-route-to="s80.offers-map" data-query="branch=${esc(s.branchCode)}" aria-label="${esc(c.showMap)}">${shopIcon('chevron')}</a>` : ''));
  const info = `<div class="info-row is-icons${delivery ? ' is-three' : ''}">${rating}${time}${fee}${distance}</div>`;

  // The promotion pill: the branch's top approved rate (its items and its promotions, from the catalogue).
  const promo = s.topRate > 0
    ? `<p class="store-promo"><span class="price-tag is-with-icon">${shopIcon('tag')}${esc(fill(c.promoPill, {rate: s.topRate}))}</span></p>` : '';

  // The sticky tabs, one for each section; the first is current until the scroll says otherwise.
  const tabs = sections.length === 0 ? '' :
    `<nav class="item-tabs store-tabs" aria-label="${esc(c.sections)}">` + sections.map((sec, i) =>
      `<a class="item-tab" href="#${esc(sec.id)}-h" data-scroll="${esc(sec.id)}-h"${i === 0 ? ' aria-current="true"' : ''}>${esc(sec.label)}</a>`
    ).join('') + `</nav>`;

  // A store out of range of the address still opens (a direct link): its notice shows, and its add buttons are off (productCardHtml).
  const rangeNote = s.stores.get(s.branchCode).inRange ? '' :
    notice({title: s.copy.shop.outOfRangeTitle, text: fill(s.copy.shop.outOfRangeText, {radius: s.radiusKm})});

  return backdrop + hero +
    `<div class="item-body${playing ? ' is-playing' : ''}">` + titleRow + rangeNote + modes + info + promo + askHtml(s) +
    (s.storeItems.some(it => it.rate > 0) ? `<p class="price-note">${esc(s.lowestShown ? s.copy.price.note30 : s.copy.price.note)}</p>` : '') +
    tabs + sections.map(sec => sectionHtml(s, sec, v.cards === 'loading', v.arriving)).join('') +
    // A branch with no approved items has no sections: the empty note says so (the home copy: nothing listed).
    (sections.length === 0 ? emptyBlock({title: s.copy.home.emptyTitle, text: s.copy.home.emptyText}) : '') +
    // The store's fees line ("Fees information") stays at the screen's foot while the list scrolls, in pickup and delivery alike (the reference's store bar, 25 to 31 s).
    `<a class="footer-link is-fees" href="#" data-route-to="s76.help">${esc(s.copy.item.footerInfoDelivery)}${shopIcon('info')}</a>` +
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
    if (params.get('arrive') === '1' && sectionsOf(s).length === 0) queueMicrotask(() => setParams({arrive: null}, {replace: true}));
    const v = {
      more: view.more || '',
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
    const more = disclosureHtml({
      className: 'more-menu', summaryClass: 'icon-btn', label: s.copy.item.more, summary: shopIcon('more'), open: v.more === 'open',
      items: `<a class="menu-item" href="#" data-route-to="s76.help">${esc(s.copy.item.moreHelp)}</a>`,
    });
    // The compact header: the branch's name, and its pickup hours and the fee under it (shown once the picture has scrolled away).
    const search = `<button class="icon-btn" type="button" data-route-to="s65.discover" aria-label="${esc(s.copy.discover.searchLabel)}">${shopIcon('discover')}</button>`;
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
      cart: false,
      // The status row floats over the picture, as the reference's store page does.
      statusOver: true,
      topExtra: v.net === 'enter' ? '' : `<span class="top-actions">${search}${save}${more}</span>`,
      main: storeMain(s, v),
    };
  },
  // A section's named scroll state: view.scroll names the section (its heading is `${id}-h`); view.reveal names the token for its height.
  afterDraw: ({view}) => view.scroll && revealScroll(`${view.scroll}-h`, {token: view.reveal, tabs: view.align === 'tabs' ? '.store-tabs' : ''}),
});
