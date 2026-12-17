// Item (flow 67, states s67.item*), redrawn 14 Dec 2026 to the owner's approved drawing: a clean photo (Back, the heart and the cart in the
// top bar); the name, size and rating; the price with one discount chip; the use-by date with the days left, and what is left; a fire offer's
// countdown; one card for pickup, delivery and the store; About; the other products in one sideways row. "Also sold by" shows only when
// another store is cheaper. The bar at the foot holds the quantity and Add to cart with the total. Sold out, out of range, all-in-cart and
// loading are the state's view, not a timer.
import {mountShop, ratingLinkHtml, ratingHtml, fireStripHtml, productCardHtml, favButtonHtml, DISCOVER_ROUTE, productPhotoHtml, buyFootHtml, skeletonListHtml, stockTagHtml, logoTileHtml, disclosureHtml, getCardHtml, datesCardHtml, sellerCardHtml} from '../../components/shop.js';
import {button, chip, emptyBlock, footerPrimary, notice, stepper, esc} from '../../components/ui.js';
import {money} from '../../components/shop-money.js';
import {fill} from '../../components/discount.js';
import {FROM_ROUTES, cartWithQty, saveVote, scopeOf, slotTextOf, offersOfProduct, bestOffers, productKeyOf, unitsOf, datesOf, daysLeftOf} from '../../components/shop-data.js';
import {icon, shopIcon} from '../../components/icons.js';

// Notify me of similar offers is kept for the browser, by product (the customer's own choice; a state's view presets it).
const SIMILAR_KEY = 'grabt-shop-similar';
const readSimilar = () => { try { return JSON.parse(localStorage.getItem(SIMILAR_KEY) || '[]'); } catch (e) { return []; } };
const writeSimilar = list => { try { localStorage.setItem(SIMILAR_KEY, JSON.stringify(list)); } catch (e) { /* this page only */ } };

const DEFAULT_CODE = 'YOG-018';
const ITEM_ROUTE = 's67.item';
const STORE_ROUTE = 's78.store';

// A rating comes from Send rating (vote = the stars, with the collected order it is for and the item's code); its comment is the draft typed in
// the box, kept in the tab so it survives choosing the stars and never travels in the URL. It is kept once, on every draw and before the shop
// loads the ratings (mountShop's beforeLoad). A state opened by its URL has no vote, so it writes nothing.
const draftKey = code => `grabt-shop-rate-draft:${code}`;
const draftOf = code => { try { return sessionStorage.getItem(draftKey(code)) || ''; } catch (e) { return ''; } };
function recordVote(params) {
  const code = params.get('code');
  if (params.get('vote') && params.get('voteOrder') && code) {
    saveVote(params.get('voteOrder'), code, params.get('vote'), draftOf(code));
    try { sessionStorage.removeItem(draftKey(code)); } catch (e) { /* storage is off */ }
  }
}
document.addEventListener('input', e => {
  if (e.target.id === 'rate-comment') try { sessionStorage.setItem(draftKey(e.target.dataset.code), e.target.value); } catch (err) { /* storage is off */ }
});

// The section tabs (data-scroll) and the scroll position are shared: see components/shop.js (sectionTabs).

// The item the screen shows: the code from the URL, the state's view, or the default item.
function itemFor(s, code) {
  return s.items.find(it => it.code === code) || s.items.find(it => it.code === DEFAULT_CODE);
}


// An item opened from a store (from=store) keeps that store's branch on its Back and on Add to cart. Without it the store opens its default branch.
// What this customer can still add of the item: the stock less what the cart takes of it (zero when sold out).
function leftOf(s, item, v, lines) {
  const stock = item.left;
  return Math.max(0, stock - unitsOf(s, lines, item.code));
}

// Add to cart: the screen the item came from, with the cart (one more of the item), the branch and the list it came from.
function addOf(s, item, v, lines, qty = 1) {
  const inCart = (lines.find(l => l.code === item.code) || {qty: 0}).qty;
  return {
    route: FROM_ROUTES[v.from] || DISCOVER_ROUTE,
    query: {cart: cartWithQty(lines, item.code, inCart + qty), added: item.code, ...storeBranchQuery(v, item), ...listQueryOf(v)},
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
    const stars = Math.min(5, Math.max(0, Math.round(Number(v.stars) || 0)));
    const rated = item.rating ? `<p class="shop-intro">${ratingLinkHtml(s.copy, 'item', item.code, `<span>${ratingHtml(s.copy, item)}</span>`)}</p>` : '';
    const pick = [1, 2, 3, 4, 5].map(n => `<button class="star-btn${n <= stars ? ' is-on' : ''}" type="button" data-set="stars=${n}" aria-pressed="${n === stars}" ` +
      `aria-label="${esc(n === 1 ? c.rateStarOne : fill(c.rateStarMany, {count: n}))}">${shopIcon('star')}</button>`).join('');
    const send = stars > 0
      ? button({label: c.rateSend, variant: 'secondary', route: ITEM_ROUTE, query: {code: item.code, from: v.from, vote: stars, voteOrder: item.rateOrder, notice: 'rated', stars: 0}})
      : button({label: c.rateSend, variant: 'secondary', disabled: true}) + `<p class="field-help">${esc(c.rateNeed)}</p>`;
    return rated + `<div class="rate-block"><p class="shop-intro">${esc(c.rateAsk)}</p><div class="star-pick">${pick}</div>` +
      `<label class="field-help" for="rate-comment">${esc(c.rateComment)}</label><textarea id="rate-comment" class="rate-comment" rows="2" maxlength="200" data-code="${esc(item.code)}">${esc(draftOf(item.code))}</textarea>` +
      `${send}</div>`;
  }
  return '';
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
      `<div class="item-body"><h1 class="sr-only">${esc(c.loading)}</h1><p class="shop-status" role="status" aria-busy="true">${esc(c.loading)}</p>${skeletonListHtml(2)}<div class="shop-actions item-actions">${footerPrimary(button({label: c.addToCart, variant: 'primary', disabled: true}), '')}</div></div>`;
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

  // The bar at the foot: how many, and the one primary with the total. When nothing can be added the primary is off and says why.
  const qty = Math.min(Math.max(1, Number(v.qty) || 1), Math.max(1, left));
  let primary;
  let reason = '';
  let count = '';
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
    const a = addOf(s, item, v, lines, qty);
    primary = button({label: fill(c.addFor, {label: c.addToCart, price: money(item.price * qty)}), variant: 'primary', route: a.route, query: a.query});
    count = stepper({label: c.quantity, value: String(qty), minusSet: `qty=${qty - 1}`, plusSet: `qty=${qty + 1}`,
      minusLabel: c.fewer, plusLabel: c.moreOne, minusDisabled: qty <= 1, plusDisabled: qty >= left});
  }
  const foot = buyFootHtml({priceHtml: count, buttonHtml: primary, reason});

  // Report an issue shows only for an item the customer has ordered (the report is about an order); it and Help are links at the foot.
  const orderId = (s.orders.find(o => o.lines.some(l => l.code === item.code)) || {}).id || '';
  const reportLink = orderId
    ? `<a class="footer-link" href="#" data-route-to="s74.report" data-query="${esc(new URLSearchParams({id: orderId}).toString())}">${esc(c.moreReport)}</a>`
    : '';

  // The picture, clean: Back, the heart and the cart are in the top bar; the store is in the card under the price.
  const hero = `<div class="item-hero is-product"><div class="item-photo">${productPhotoHtml(item.photo, item.photoAlt, '', true)}</div></div>`;

  // The name, then its size and what shoppers said, in words.
  const name = item.size ? item.product.replace(` (${item.size})`, '') : item.product;
  const titleRow = `<h1 class="shop-title">${esc(name)}</h1>` +
    `<p class="item-meta">${[esc(item.size), item.rating ? ratingLinkHtml(s.copy, 'item', item.code, `<span>${ratingHtml(s.copy, item)}</span>`) : ''].filter(Boolean).join(' · ')}</p>`;
  const reduced = item.rate > 0;
  const price = `<p class="item-price"><span class="price-now is-large"><span class="sr-only">${esc(s.copy.price.now)} </span>${esc(money(item.price))}</span>` +
    (reduced ? `<s class="price-was"><span class="sr-only">${esc(s.copy.price.before)} </span>${esc(money(item.original))}</s>` +
      `<span class="price-tag">${esc(fill(c.saveRate, {rate: item.rate}))}</span>` : '') + `</p>` +
    (item.lowest30 && item.lowest30 !== item.original ? `<p class="item-meta">${esc(fill(s.copy.card.lowest30, {price: money(item.lowest30)}))}</p>` : '');
  // The use-by date is what matters most for these offers: it sits under the price, with the days left, and beside it what is still to be had.
  const days = daysLeftOf(s, item.expires);
  const useBy = days === 0 ? c.useByToday : fill(days === 1 ? c.useByOne : c.useByMany, {date: item.expires, count: days});
  const info = `<div class="item-flags"><span class="use-chip${days <= 7 ? ' is-soon' : ''}">${icon('calendar')}${esc(useBy)}</span>` +
    `${stock <= 0 || left > 0 ? stockTagHtml(s.copy, stock <= 0 ? 0 : left, fill(c.left, {count: left})) : ''}${inCart > 0 ? `<span class="item-meta">${esc(fill(c.inCart, {count: inCart}))}</span>` : ''}</div>`;

  // Pickup, delivery and the store in one card. The customer chooses pickup or delivery at checkout.
  const storeQuery = new URLSearchParams({branch: item.branch, from: 'item', code: item.code, itemfrom: v.from}).toString();
  const delivery = os.branchDelivery;
  const getCard = getCardHtml(s, {os, pickupLabel: item.pickupLabel});
  // The dates card (Slides items 10 to 12: production date, expiry date and the shelf life as a bar) and the fixed store block under every offer: the store with its
  // logo and View store, Notify me of similar offers, and the Return policy (a disclosure).
  const datesCard = datesCardHtml(s, item);
  const storeCard = sellerCardHtml(s, {os, logo: item.branchLogo, storeQuery, similarOn: v.similar === '1'});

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
  const grid = list => `<div class="product-row is-more">${list.map(it => productCardHtml(s, it, v.from, '', {ret: v.ret})).join('')}</div>`;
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

  const about = `<section class="shop-section" aria-labelledby="about-h"><h2 class="shop-h2 item-target" id="about-h">${esc(c.about)}</h2>` +
    `<p class="shop-intro">${esc(item.description)}</p></section>`;
  // What it is, what it costs and how long it lasts; then how to get it and from whom; then the details.
  return hero +
    `<div class="item-body">` +
    `<div class="item-head">` + titleRow + price + info + (stock > 0 ? fireStripHtml(s, item.code) : '') + `</div>` +
    rangeNotice + nextSteps + (cheaperElsewhere ? alsoSoldHtml(s, item, v) : '') +
    getCard + datesCard + storeCard + about +
    promoSection +
    // The rating is in the line under the price; a section shows only to someone who can rate the item.
    (item.rateOrder ? `<section class="shop-section" aria-labelledby="rev-h"><h2 class="shop-h2 item-target" id="rev-h">${esc(c.reviews)}</h2>` +
    reviewsHtml(s, item, v) + `</section>` : '') +
    moreSection +
    reportLink +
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
      qty: params.get('qty') || view.qty || '',
      stars: params.get('stars') || view.stars || '',
      ret: params.get('ret') || view.ret || '',
      notify: params.get('notify') || view.notify || '',
      similar: params.get('similar') || view.similar || '',
    };
    const item = itemFor(s, v.code);
    {
      const key = productKeyOf(item), kept = readSimilar();
      if (params.has('similar')) writeSimilar(params.get('similar') === '1' ? [...new Set([...kept, key])] : kept.filter(k => k !== key));
      else if (!view.similar) v.similar = kept.includes(key) ? '1' : '0';
    }
    // The top bar: the item's name (shown once the picture has scrolled away) and the heart.
    const topTitle = v.net === 'loading' ? '' : esc(item.product);
    const topExtra = v.net === 'loading' ? '' : favButtonHtml(s, item, {cls: 'icon-btn', label: s.copy.item.saveFav});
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
