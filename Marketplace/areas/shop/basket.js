// Basket (flow 81, states s81.basket*): one market basket, laid out as the product page is (areas/shop/item.js), redrawn 14 Dec 2026 to the
// owner's approved drawing. A basket is priced like an item; Add returns to the screen it came from (from) with the cart and a toast.
import {mountShop, fireStripHtml, buyFootHtml, ratingHtml, ratingLinkHtml, stockTagHtml, getCardHtml, sellerCardHtml} from '../../components/shop.js';
import {basketCollageHtml, basketItemsHtml, basketCardHtml} from '../../components/shop-basket.js';
import {button, esc, notice, stepper} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {FROM_ROUTES, cartWithQty, itemByCode, scopeOf, unitsOf, daysLeftOf} from '../../components/shop-data.js';
import {money} from '../../components/shop-money.js';
import {icon} from '../../components/icons.js';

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
function addOf(s, b, v, lines, qty) {
  const inCart = (lines.find(l => l.code === b.code) || {qty: 0}).qty;
  return {
    route: FROM_ROUTES[v.from] || FROM_ROUTES.home,
    query: {cart: cartWithQty(lines, b.code, inCart + qty), added: b.code, ...(v.from === 'store' ? {branch: b.branch} : {})},
  };
}

// The screen, laid out as the product page is: the collage, the name with the rating, the price and saving, the countdown, the items, one
// card for pickup, delivery and the market, the other baskets, and the bar with the quantity and Add to cart. The stock is what the basket's
// items still give; what can still be added is that, less what the cart takes. The basket is off when it has ended, its market is out of
// range, an item is sold out, or the cart holds all there is. The market's own figures come from its branch (scopeOf).
function basketMain(s, v, lines) {
  const c = s.copy.basket, ci = s.copy.item;
  const b = basketFor(s, v.code);
  const store = s.stores.get(b.branch);
  const os = scopeOf(s, b.branch);
  const outOfRange = !store.inRange;
  const inCart = (lines.find(l => l.code === b.code) || {qty: 0}).qty;
  const left = leftOfBasket(s, b, v, lines);
  const qty = Math.min(Math.max(1, Number(v.qty) || 1), Math.max(1, left));

  const reason = b.ended ? c.endedReason : outOfRange ? c.outOfRangeReason : b.left === 0 ? c.soldOutReason : left === 0 ? c.allInCart : '';
  let primary, count = '';
  if (reason) {
    primary = button({label: b.left === 0 && !b.ended && !outOfRange ? c.soldOut : c.add, variant: 'primary', disabled: true});
  } else {
    const a = addOf(s, b, v, lines, qty);
    primary = button({label: fill(ci.addFor, {label: ci.addToCart, price: money(b.price * qty)}), variant: 'primary', route: a.route, query: a.query});
    count = stepper({label: ci.quantity, value: String(qty), minusSet: `qty=${qty - 1}`, plusSet: `qty=${qty + 1}`,
      minusLabel: ci.fewer, plusLabel: ci.moreOne, minusDisabled: qty <= 1, plusDisabled: qty >= left});
  }
  const foot = buyFootHtml({priceHtml: count, buttonHtml: primary, reason});

  const meta = esc(fill(c.itemCount, {count: b.items.length})) + (b.rating ? ' · ' + ratingLinkHtml(s.copy, 'basket', b.code, `<span>${ratingHtml(s.copy, b)}</span>`) : '');
  const price = `<p class="item-price"><span class="price-now is-large"><span class="sr-only">${esc(s.copy.price.now)} </span>${esc(money(b.price))}</span>` +
    `<s class="price-was"><span class="sr-only">${esc(s.copy.price.before)} </span>${esc(money(b.itemsPrice))}</s>` +
    `<span class="price-tag">${esc(fill(s.copy.card.basketSave, {amount: money(b.youSave)}))}</span></p>`;
  // The use-by chip and the stock, as the product page has them: the date is the item of the basket that expires first.
  const first = b.items.reduce((best, it) => (daysLeftOf(s, it.expires) < daysLeftOf(s, best.expires) ? it : best), b.items[0]);
  const days = daysLeftOf(s, first.expires);
  const useBy = days === 0 ? ci.useByToday : fill(days === 1 ? ci.useByOne : ci.useByMany, {date: first.expires, count: days});
  const stock = `<div class="item-flags"><span class="use-chip${days <= 7 ? ' is-soon' : ''}">${icon('calendar')}${esc(useBy)}</span>` +
    `${b.left > 0 && left > 0 ? stockTagHtml(s.copy, left, fill(c.left, {count: left})) : (b.left === 0 ? stockTagHtml(s.copy, 0, fill(c.left, {count: 0})) : '')}` +
    `${inCart > 0 ? `<span class="item-meta">${esc(fill(ci.inCart, {count: inCart}))}</span>` : ''}</div>`;

  // Pickup, delivery and the store: the product page's cards, built once (components/shop.js). A basket has no dates card: each item shows its own use-by date.
  const storeQuery = new URLSearchParams({branch: b.branch, from: 'basket', code: b.code, itemfrom: v.from}).toString();
  const cards = getCardHtml(s, {os, pickupLabel: b.pickupLabel}) +
    sellerCardHtml(s, {os, logo: b.branchLogo, storeQuery, similarOn: v.similar === '1'});

  const rangeNotice = outOfRange ? notice({title: s.copy.shop.outOfRangeTitle, text: fill(s.copy.shop.outOfRangeText, {radius: s.radiusKm})}) : '';
  const others = s.browseBaskets.filter(x => x.code !== b.code);
  const moreHtml = others.length > 0
    ? `<section class="shop-section" aria-labelledby="more-baskets-h"><h2 class="shop-h2" id="more-baskets-h">${esc(c.moreBaskets)}</h2>` +
      `<div class="more-baskets">${others.map(x => basketCardHtml(s, x, {variant: 'pick', from: 'basket'})).join('')}</div></section>`
    : '';

  return `<div class="item-hero is-product is-collage"><div class="item-photo">${basketCollageHtml(b)}</div></div>` +
    `<div class="item-body">` +
    `<div class="item-head"><h1 class="shop-title">${esc(b.product)}</h1><p class="item-meta">${meta}</p>` + price + stock + fireStripHtml(s, b.code) + `</div>` +
    `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(c.itemsTitle)}</h2>${basketItemsHtml(s, b)}</section>` +
    rangeNotice + cards + moreHtml +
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
      qty: params.get('qty') || view.qty || '',
      similar: params.get('similar') || view.similar || '',
    };
    const b = basketFor(s, v.code);
    // The top bar is the product page's: Back, the name once the picture has scrolled away, and the cart.
    const topTitle = esc(b.product);
    return {
      tab: null,
      layout: 'photo',
      back: {route: FROM_ROUTES[v.from] || FROM_ROUTES.home, query: v.from === 'store' ? {branch: b.branch} : {}, label: s.copy.shell.back},
      topTitle,
      main: basketMain(s, v, lines),
    };
  },
});
