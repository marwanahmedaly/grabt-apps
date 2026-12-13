// Item (flow 67, states s67.item*): one approved item with its picture (the store-page layout of the reference video): the category's tile
// over the picture, the favourite toggle and a ⋮ menu over the picture, the name with an arrow to the category, the Pickup and Delivery
// choice (Delivery is off where the branch does not offer it; the choice is shared with the branch page), the price before and after, what is
// left to sell, what is in the cart, the pickup window (or the delivery time in delivery mode), the rating (counted from the votes of collected
// orders, or none yet) and the pickup fee (or the delivery fee). The sticky tabs jump to About, Promotion (when the
// item has an approved promotion) and Reviews. In Reviews a customer with a collected, unrated order of the item votes Liked it or Didn't like it.
// Then the other approved items of the same category, and a link to the pickup and price information. Once the picture has scrolled away
// the top bar shows the name. The bar at the foot holds the price and the one primary: Add to cart (group buying is chosen at checkout, not on this page) (its sheet
// offers buy individually, create a group and join a group). Add to cart returns to the screen the item came from, with a toast and the cart
// updated. The sold-out state,
// the "all left is in your cart" state and the loading state are the state's view, not a timer. The ⋮ menu is a native disclosure: the
// state s67.item-more opens it.
import {mountShop, datesHtml, fireStripHtml, priceBlockHtml, productCardHtml, favButtonHtml, logoTileHtml, ratingText, disclosureHtml, fulfilmentHtml, DISCOVER_ROUTE, productPhotoHtml, buyFootHtml, priceBarHtml} from '../../components/shop.js';
import {button, chip, emptyBlock, footerPrimary, notice, esc, skeletonCard} from '../../components/ui.js';
import {money} from '../../components/shop-money.js';
import {fill} from '../../components/discount.js';
import {FROM_ROUTES, cartWithQty, saveVote, scopeOf, slotTextOf, offersOfProduct, bestOffers, productKeyOf, unitsOf, datesOf} from '../../components/shop-data.js';
import {shopIcon} from '../../components/icons.js';
import {artSvg} from '../../components/shop-art.js';

const DEFAULT_CODE = 'YOG-018';
const ITEM_ROUTE = 's67.item';
const STORE_ROUTE = 's78.store';

// A vote comes from the Reviews buttons (vote=up or down, with the collected order it is for and the item's code). It is kept once, on every
// draw and before the shop loads the ratings (mountShop's beforeLoad). A state opened by its URL has no vote, so it writes nothing.
function recordVote(params) {
  if (params.get('vote') && params.get('voteOrder') && params.get('code')) {
    saveVote(params.get('voteOrder'), params.get('code'), params.get('vote'));
  }
}

// The section tabs (data-scroll) and the scroll position are shared: see components/shop.js (sectionTabs).

// The item the screen shows: the code from the URL, the state's view, or the default item.
function itemFor(s, code) {
  return s.items.find(it => it.code === code) || s.items.find(it => it.code === DEFAULT_CODE);
}

// The seller: the store that sells this offer, with its logo, its name and its distance from the address, under the product's name. The row
// opens that store's page with this offer's code, so the customer can see the store's other items; the store's Back returns to this offer.
// A store out of range still opens (its notice shows), as a direct link to its page does.
function sellerRowHtml(s, item, os, from) {
  const c = s.copy.item;
  // The name is the store's brand, as the store page's title shows it; the branch and the distance are on the meta line.
  const store = os.brand || os.branch;
  const query = new URLSearchParams({branch: item.branch, from: 'item', code: item.code, itemfrom: from}).toString();
  return `<a class="seller-row" href="#" data-route-to="${esc(STORE_ROUTE)}" data-query="${esc(query)}" aria-label="${esc(fill(c.sellerOpen, {store}))}">` +
    `<span class="seller-logo">${logoTileHtml(os.branchLogo)}</span>` +
    `<span class="seller-text"><span class="product-meta">${esc(c.sellerLabel)}</span>` +
    `<span class="product-name">${esc(store)}</span>` +
    // The branch is named on the meta line only when it differs from the brand (Carrefour's branch is called Carrefour).
    `<span class="product-meta">${esc(fill(os.branch === store ? c.sellerDistance : c.sellerMeta, {branch: os.branch, distance: os.branchDistance}))}</span></span>` +
    `<span class="seller-chev">${shopIcon('chevron')}</span></a>`;
}

// An item opened from a store (from=store) keeps that store's branch on its Back and on Add to cart. Without it the store opens its default branch.
// What this customer can still add of the item: the stock less what the cart takes of it (zero when sold out).
function leftOf(s, item, v, lines) {
  const stock = item.left;
  return Math.max(0, stock - unitsOf(s, lines, item.code));
}

// Add to cart: the screen the item came from, with the cart (one more of the item), the branch and the list it came from.
function addOf(s, item, v, lines) {
  const inCart = (lines.find(l => l.code === item.code) || {qty: 0}).qty;
  return {
    route: FROM_ROUTES[v.from] || DISCOVER_ROUTE,
    query: {cart: cartWithQty(lines, item.code, inCart + 1), added: item.code, ...storeBranchQuery(v, item), ...listQueryOf(v)},
  };
}

function storeBranchQuery(v, item) {
  return v.from === 'store' ? {branch: item.branch} : undefined;
}

// The list the item was opened from (the card's ret, see listReturnQuery in components/shop.js): its Back and Add to cart return to that list as it was.
function listQueryOf(v) {
  return Object.fromEntries(new URLSearchParams(v.ret));
}

// Also sold by: the other offers of this product in range of the address, cheapest first, each with its store, its distance and its terms.
// Each row opens that offer's page (the same screen, with the offer's code). No list when no other store in range sells the product.
function alsoSoldHtml(s, item, v) {
  const c = s.copy.item;
  const others = offersOfProduct(s, item).filter(it => it.code !== item.code);
  if (others.length === 0) return '';
  const rows = others.map(it => {
    const os = scopeOf(s, it.branch);
    // ret keeps the list this item came from, so the other offer's Back and Add to cart return to it too.
    const query = new URLSearchParams({code: it.code, from: v.from, ...(v.ret ? {ret: v.ret} : {})}).toString();
    return `<li><a class="also-row" href="#" data-route-to="${esc(ITEM_ROUTE)}" data-query="${esc(query)}">` +
      `<span class="also-store"><span class="product-name">${esc(it.branchName)}</span>` +
      `<span class="product-meta">${esc(os.branchDistance)} · ${esc(slotTextOf(os, it))}</span></span>` +
      `<span class="price-now">${esc(money(it.price))}</span></a></li>`;
  }).join('');
  return `<section class="shop-section" aria-labelledby="also-h"><h2 class="shop-h2 item-target" id="also-h">${esc(c.alsoSold)}</h2>` +
    `<ul class="also-list">${rows}</ul></section>`;
}

// The Reviews section. The rating (NN% and the count) shows once a vote counts. When this customer has a collected order of the item that is
// not rated yet, the question and the two buttons show (both secondary: the primary is Add to cart). A button sends the vote back to this
// item with its notice. With no rating and no such order, the empty state shows.
function reviewsHtml(s, item, v) {
  const c = s.copy.item;
  if (item.rateOrder) {
    const query = vote => ({code: item.code, from: v.from, vote, voteOrder: item.rateOrder, notice: 'rated'});
    const rated = item.rating ? `<p class="shop-intro">${esc(ratingText(s.copy, item))}</p>` : '';
    return rated + `<div class="rate-block"><p class="shop-intro">${esc(c.rateAsk)}</p>` +
      button({label: c.rateUp, variant: 'secondary', route: ITEM_ROUTE, query: query('up')}) +
      button({label: c.rateDown, variant: 'secondary', route: ITEM_ROUTE, query: query('down')}) + `</div>`;
  }
  if (item.rating) return `<p class="shop-intro">${esc(ratingText(s.copy, item))}</p>`;
  return emptyBlock({title: c.noReviews, text: c.noReviewsText});
}

function itemMain(s, v, lines) {
  const c = s.copy.item;
  const item = itemFor(s, v.code);
  // The offer's own store: its mode, fees and minutes (the item may be another store's offer than the active store's). An offer at a store
  // out of range of the address still opens: its notice shows, and its add button is off.
  const os = scopeOf(s, item.branch);
  const outOfRange = !item.inRange;
  // While the item loads: a grey picture and the status line, no price and no actions yet.
  if (v.net === 'loading') {
    return `<div class="item-hero"><div class="item-photo skeleton-photo" aria-hidden="true"></div></div>` +
      `<div class="item-body"><p class="shop-status" role="status" aria-busy="true">${esc(c.loading)}</p>${skeletonCard(2)}<div class="shop-actions item-actions">${footerPrimary(button({label: c.addToCart, variant: 'primary', disabled: true}), '')}</div></div>`;
  }
  const inCart = (lines.find(l => l.code === item.code) || {qty: 0}).qty;
  // Quantity left is what this customer can still add: the stock less what is in this cart, so adding or removing a line changes it.
  // An order takes the stock down; a cancel puts it back. Sold out is a stock of 0.
  const stock = item.left;
  // What this customer can still add: the stock less what the cart takes of this item, its own lines and the baskets that hold it.
  const left = Math.max(0, stock - unitsOf(s, lines, item.code));
  const category = s.categories.find(cat => cat.value === item.category);
  // An approved promotion for this item (from the catalogue): it gets its own tab and section.
  const promo = (s.promotions || []).find(p => p.item === item.code);

  // The bar at the foot: the price and the one primary. On sale with group steps the primary is Buy, and it opens the sheet (buy individually,
  // create a group, join a group). Otherwise it is Add to cart, off with its reason when the item cannot be added.
  let primary;
  let reason = '';
  if (outOfRange) {
    primary = button({label: c.addToCart, variant: 'primary', disabled: true});
    reason = c.outOfRangeReason;
  } else if (stock === 0) {
    primary = button({label: c.soldOut, variant: 'primary', disabled: true});
    reason = c.soldOutReason;
  } else if (left === 0) {
    primary = button({label: c.addToCart, variant: 'primary', disabled: true});
    reason = c.allInCart;
  } else {
    const a = addOf(s, item, v, lines);
    primary = button({label: c.addToCart, variant: 'primary', route: a.route, query: a.query});
  }
  const foot = buyFootHtml({priceHtml: priceBarHtml(s.copy, item), buttonHtml: primary, reason});

  // The ⋮ menu: Report an issue (only for an item the customer has ordered: the report is about an order) and Help.
  const orderId = (s.orders.find(o => o.lines.some(l => l.code === item.code)) || {}).id || '';
  const reportLink = orderId
    ? `<a class="menu-item" href="#" data-route-to="s74.report" data-query="${esc(new URLSearchParams({id: orderId}).toString())}">${esc(c.moreReport)}</a>`
    : '';
  const more = disclosureHtml({
    className: 'more-menu', summaryClass: 'icon-btn', label: c.more, summary: shopIcon('more'), open: v.more === 'open',
    items: `${reportLink}<a class="menu-item" href="#" data-route-to="s76.help">${esc(c.moreHelp)}</a>`,
  });

  // The picture, with the category's tile over its bottom edge (the reference's store logo), and the favourite toggle and the ⋮ menu over
  // the picture's top right.
  const storeQuery = new URLSearchParams({branch: item.branch, from: 'item', code: item.code, itemfrom: v.from}).toString();
  const hero = `<div class="item-hero"><div class="item-photo">${productPhotoHtml(item.photo, item.photoAlt, '', true)}</div>` +
    `<a class="logo-link" href="#" data-route-to="${esc(STORE_ROUTE)}" data-query="${esc(storeQuery)}" aria-label="${esc(fill(c.logoOpen, {store: os.brand || os.branch}))}">${logoTileHtml(os.branchLogo, true)}</a>` +
    `<div class="hero-actions">${favButtonHtml(s, item, {cls: 'icon-btn', label: c.saveFav})}${more}</div></div>`;

  // The name, with its unit beside it (no arrow: the market's logo over the picture and the Sold by row say where it is from).
  const titleRow = `<div class="item-title-row"><h1 class="shop-title">${esc(item.product)}</h1>${item.size ? `<span class="item-unit">${esc(item.size)}</span>` : ''}</div>`;

  // Pickup and Delivery: what the store offers, as labels (components/shop.js). The customer chooses at checkout.
  const options = fulfilmentHtml(os, {pickup: item.pickupLabel});
  // A way on when the item cannot be bought here: sold out (Notify me, and the same product at another store that has it) or out of range (Change address).
  const elsewhere = stock === 0 ? offersOfProduct(s, item).filter(it => it.code !== item.code && it.left > 0)[0] : null;
  const nextSteps = outOfRange
    ? `<div class="shop-actions">${button({label: c.changeAddress, variant: 'secondary', route: 's65.home-address'})}</div>`
    : stock === 0
      ? `<div class="shop-actions">${v.notify === '1' ? chip('success', c.notifyOn) : button({label: c.notifyMe, variant: 'secondary', set: 'notify=1'})}` +
        (elsewhere ? button({label: fill(c.seeAt, {store: elsewhere.branchName, distance: scopeOf(s, elsewhere.branch).branchDistance}), variant: 'secondary', route: ITEM_ROUTE,
          query: {code: elsewhere.code, from: v.from}}) : '') + `</div>`
      : '';
  // Another store sells it for less: that comes right under the price; otherwise it stays lower on the page.
  const cheaperElsewhere = offersOfProduct(s, item).some(it => it.code !== item.code && it.price < item.price);
  const rangeNotice = outOfRange ? notice({title: s.copy.shop.outOfRangeTitle, text: fill(s.copy.shop.outOfRangeText, {radius: s.radiusKm})}) : '';

  // The two facts: what is available, and the rating (none yet). The pickup window and the delivery time are in the labels above.
  const info = `<div class="info-row">` +
    `<div class="info-cell"><p class="info-label">${esc(c.infoAvailable)}</p>` +
    `<div class="shop-stock"><p>${esc(fill(c.left, {count: left}))}</p>` +
    (inCart > 0 ? `<p>${esc(fill(c.inCart, {count: inCart}))}</p>` : '') + `</div></div>` +
    (item.rating ? `<div class="info-cell"><p class="info-label">${esc(c.infoRating)}</p><p class="info-value">${esc(ratingText(s.copy, item))}</p></div>` : '') +
    `</div>`;

  const tabs = `<nav class="item-tabs" aria-label="${esc(c.about)}">` +
    `<a class="item-tab" href="#about-h" data-scroll="about-h" aria-current="true">${esc(c.about)}</a>` +
    (promo ? `<a class="item-tab" href="#promo-h" data-scroll="promo-h">${esc(c.promoTitle)}</a>` : '') +
    `<a class="item-tab" href="#rev-h" data-scroll="rev-h">${esc(c.reviews)}</a></nav>`;

  const promoSection = promo
    ? `<section class="shop-section" aria-labelledby="promo-h"><h2 class="shop-h2 item-target" id="promo-h">${esc(c.promoTitle)}</h2>` +
      `<p class="shop-intro">${esc(fill(c.promoText, {code: promo.code, rate: promo.rate}))}</p></section>`
    : '';

  // The other approved items as cards (two to a row). The items of this category come first. When this category has no other item, the
  // other approved items follow under their own heading, with the line that the category has none. The empty state shows only when the
  // shop has no other item at all.
  // The other products in range (one card each, its best offer): the same category first; no card of this product.
  const others = bestOffers(s.rangeItems.filter(it => productKeyOf(it) !== productKeyOf(item)));
  const sameCategory = category ? others.filter(it => it.category === item.category) : [];
  const otherItems = others;
  const grid = list => `<div class="product-grid">${list.map(it => productCardHtml(s, it, v.from, '', {ret: v.ret})).join('')}</div>`;
  let moreSection;
  if (sameCategory.length > 0) {
    moreSection = `<section class="shop-section" aria-labelledby="more-h"><h2 class="shop-h2" id="more-h">${esc(fill(c.moreFrom, {category: category.label}))}</h2>` +
      grid(sameCategory) + `</section>`;
  } else if (otherItems.length > 0) {
    moreSection = `<section class="shop-section" aria-labelledby="more-h"><h2 class="shop-h2" id="more-h">${esc(c.moreOther)}</h2>` +
      `<p class="shop-status">${esc(c.noMore)}</p>` + grid(otherItems) + `</section>`;
  } else {
    moreSection = `<section class="shop-section" aria-labelledby="more-h"><h2 class="shop-h2" id="more-h">${esc(c.moreOther)}</h2>` +
      emptyBlock({title: c.noMore, text: c.noMoreText}) + `</section>`;
  }

  return hero +
    `<div class="item-body">` +
    titleRow +
    priceBlockHtml(s.copy, item, {large: true}) + fireStripHtml(s, item.code) +
    rangeNotice + datesHtml(s, item) + info + options + nextSteps + sellerRowHtml(s, item, os, v.from) +
    (cheaperElsewhere ? alsoSoldHtml(s, item, v) : '') + tabs +
    `<section class="shop-section" aria-labelledby="about-h"><h2 class="shop-h2 item-target" id="about-h">${esc(c.about)}</h2>` +
    `<p class="shop-intro">${esc(item.description)}</p></section>` +
    (cheaperElsewhere ? '' : alsoSoldHtml(s, item, v)) +
    promoSection +
    `<section class="shop-section" aria-labelledby="rev-h"><h2 class="shop-h2 item-target" id="rev-h">${esc(c.reviews)}</h2>` +
    reviewsHtml(s, item, v) + `</section>` +
    moreSection +
    `<a class="footer-link" href="#" data-route-to="s76.help">${esc(c.footerInfo)}</a>` +
    foot +
    `</div>`;
}

mountShop({
  defaultRoute: 's67.item',
  beforeLoad: recordVote,
  build: ({params, s, lines, view}) => {
    const v = {
      code: params.get('code') || view.code || DEFAULT_CODE,
      from: params.get('from') || view.from || 'discover',
      net: view.net || '',
      more: view.more || '',
      ret: params.get('ret') || view.ret || '',
      notify: params.get('notify') || view.notify || '',
    };
    const item = itemFor(s, v.code);
    // The top bar: the item's name (shown once the picture has scrolled away), and a search button to Discover.
    const topTitle = v.net === 'loading' ? '' : esc(item.product);
    const topExtra = `<button class="icon-btn" type="button" data-route-to="s65.discover" aria-label="${esc(s.copy.discover.searchLabel)}">${shopIcon('discover')}</button>`;
    return {
      tab: null,
      layout: 'photo',
      back: {route: FROM_ROUTES[v.from] || FROM_ROUTES.discover, query: {...listQueryOf(v), ...storeBranchQuery(v, item)}, label: s.copy.shell.back},
      topTitle,
      topExtra,
      main: itemMain(s, v, lines),
    };
  },
});
