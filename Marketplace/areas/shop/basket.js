// Basket (flow 81, states s81.basket, s81.basket-sold-out, s81.basket-group and s81.basket-group-sheet), laid out as the product
// page is (areas/shop/item.js): the collage (the photo), the name, the offer's end, the market (the seller row), the price with what it saves
// against the items, the note on that saving, the range notice when the market is out of range, Pickup and Delivery (two read-only labels, with the pickup
// window and the delivery time and fee, or that the market does not deliver; the choice is made at checkout), the info row (Available), what is in
// the basket, and the pickup and price information link. The bar at the foot holds the price and the one primary: Add basket to cart, or Buy on a basket
// with group steps (its sheet offers buy individually, create a group and join a group). A basket is added one at a time, as an item is. The add
// carries no mode. Add returns to the screen the basket came from (from), with the cart and a toast. A basket
// of a market out of range, or one that has ended, is off the same way. Its Back goes to that screen, and a market page's Back keeps the
// market's branch.
import {mountShop, datesHtml, fireStripHtml, fulfilmentHtml, buyFootHtml, logoTileHtml} from '../../components/shop.js';
import {basketCollageHtml, basketItemsHtml, basketPriceHtml, basketSellerHtml, basketCardHtml} from '../../components/shop-basket.js';
import {button, esc, notice} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {FROM_ROUTES, cartWithQty, itemByCode, scopeOf, unitsOf, daysLeftOf} from '../../components/shop-data.js';
import {shopIcon} from '../../components/icons.js';

const DEFAULT_CODE = 'BSK-01';

// The basket the screen shows: the code from the URL, the state's view, or the first basket.
function basketFor(s, code) {
  return s.baskets.find(b => b.code === code) || s.baskets[0];
}

// What the basket can still give: the least its items have left, less what the cart takes of each (zero when sold out).
function leftOfBasket(s, b, v, lines) {
  const stock = b.left;
  return stock === 0 ? 0 : Math.max(0, Math.min(...b.itemCodes.map(code => itemByCode(s, code).left - unitsOf(s, lines, code))));
}

// The add of the basket: one more of it, and the branch when the page was opened from a store. Pickup or delivery is chosen at checkout.
function addOf(s, b, v, lines) {
  const inCart = (lines.find(l => l.code === b.code) || {qty: 0}).qty;
  return {
    route: FROM_ROUTES[v.from] || FROM_ROUTES.home,
    query: {cart: cartWithQty(lines, b.code, inCart + 1), added: b.code, ...(v.from === 'store' ? {branch: b.branch} : {})},
  };
}

// The screen. The stock is what the basket's items still give (zero when sold out); what can still be added is that, less what the cart takes of
// each item. The basket is off when it has ended, when its market is out of range, when an item is sold out, or when the cart holds all there is.
// The market's own figures (mode, fees, delivery time) come from its branch, as the product page reads them (scopeOf).
function basketMain(s, v, lines) {
  const c = s.copy.basket;
  const ci = s.copy.item;
  const b = basketFor(s, v.code);
  const store = s.stores.get(b.branch);
  const os = scopeOf(s, b.branch);
  const outOfRange = !store.inRange;
  const stock = b.left;
  const inCart = (lines.find(l => l.code === b.code) || {qty: 0}).qty;
  const left = leftOfBasket(s, b, v, lines);

  // The bar's one primary, and the reason it is off (shown above the bar): Add basket to cart, or Buy on a group basket (its sheet).
  let primary;
  let reason = '';
  if (b.ended) {
    primary = button({label: c.add, variant: 'primary', disabled: true});
    reason = c.endedReason;
  } else if (outOfRange) {
    primary = button({label: c.add, variant: 'primary', disabled: true});
    reason = c.outOfRangeReason;
  } else if (stock === 0) {
    primary = button({label: c.soldOut, variant: 'primary', disabled: true});
    reason = c.soldOutReason;
  } else if (left === 0) {
    primary = button({label: c.add, variant: 'primary', disabled: true});
    reason = c.allInCart;
  } else {
    const a = addOf(s, b, v, lines);
    primary = button({label: c.add, variant: 'primary', route: a.route, query: a.query});
  }
  const foot = buyFootHtml({priceHtml: basketPriceHtml(s, b, {variant: 'bar'}), buttonHtml: primary, reason});

  const rangeNotice = outOfRange ? notice({title: s.copy.shop.outOfRangeTitle, text: fill(s.copy.shop.outOfRangeText, {radius: s.radiusKm})}) : '';

  // The info row as the product page's: what is left and this cart's count. A basket has no rating, so the rating cell is left out; the
  // pickup window and the delivery time are in the labels above.
  const info = `<div class="info-row">` +
    `<div class="info-cell"><p class="info-label">${esc(ci.infoAvailable)}</p>` +
    `<div class="shop-stock"><p>${esc(fill(c.left, {count: left}))}</p>` +
    (inCart > 0 ? `<p>${esc(fill(ci.inCart, {count: inCart}))}</p>` : '') + `</div></div>` +
    `</div>`;

  // The item that expires first sets the basket's dates (its production date, expiry date and shelf life), and the basket ends with it.
  const first = b.items.reduce((best, it) => (best === null || daysLeftOf(s, it.expires) < daysLeftOf(s, best.expires) ? it : best), null);
  // More baskets (if): the other baskets in range, as the product page's More from this market.
  const more = s.browseBaskets.filter(x => x.code !== b.code);
  const moreHtml = more.length > 0
    ? `<section class="shop-section is-baskets" aria-labelledby="more-baskets-h"><h2 class="shop-h2" id="more-baskets-h">${esc(c.moreBaskets)}</h2>` +
      `<div class="basket-row">${more.map(x => basketCardHtml(s, x, {variant: 'row', from: 'basket'})).join('')}</div></section>`
    : '';

  // The order of the product page (16 Nov 2026): the photo, the name and the item count, the price, the fire offer, what is in the basket, the notice,
  // the dates, what is available, pickup and delivery, the market, more baskets, help.
  return `<div class="item-hero basket-hero"><div class="item-photo">${basketCollageHtml(b)}</div><a class="logo-link" href="#" data-route-to="s78.store" data-query="${esc(new URLSearchParams({branch: b.branch, from: 'basket', code: b.code, itemfrom: v.from}).toString())}" aria-label="${esc(fill(ci.logoOpen, {store: b.brand || b.branchName}))}">${logoTileHtml(b.branchLogo, true)}</a></div>` +
    `<div class="item-body">` +
    `<div class="item-title-row"><h1 class="shop-title">${esc(b.product)}</h1><span class="item-unit">${esc(fill(c.itemCount, {count: b.items.length}))}</span></div>` +
    basketPriceHtml(s, b) + fireStripHtml(s, b.code) +
    `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(c.itemsTitle)}</h2>${basketItemsHtml(s, b)}` +
    `<p class="price-note">${esc(c.youSaveNote)}</p></section>` +
    rangeNotice + datesHtml(s, first, {note: c.datesNote}) + info + fulfilmentHtml(os, {pickup: b.pickupLabel}) +
    basketSellerHtml(s, b, store.distance) + moreHtml +
    `<a class="footer-link" href="#" data-route-to="s76.help">${esc(ci.footerInfo)}</a>` +
    foot +
    `</div>`;
}

mountShop({
  defaultRoute: 's81.basket',
  build: ({params, s, lines, view}) => {
    const v = {
      code: params.get('code') || view.code || DEFAULT_CODE,
      from: params.get('from') || view.from || 'home',
    };
    const b = basketFor(s, v.code);
    // The top bar: the basket's name (shown once the picture has scrolled away), and a search button to Discover, as the item's.
    const topTitle = esc(b.product);
    const topExtra = `<button class="icon-btn" type="button" data-route-to="s65.discover" aria-label="${esc(s.copy.discover.searchLabel)}">${shopIcon('discover')}</button>`;
    return {
      tab: null,
      layout: 'photo',
      back: {route: FROM_ROUTES[v.from] || FROM_ROUTES.home, query: v.from === 'store' ? {branch: b.branch} : {}, label: s.copy.shell.back},
      topTitle,
      topExtra,
      main: basketMain(s, v, lines),
    };
  },
});
