// Market baskets (flow 81, and the shelves that show them): a basket is published by one market, with 3 to 5 of its approved items and a price at
// an approved rate of their original prices (shop-data.js, sourceOf). One component for every place a basket shows: the row on Home and Discover
// (variant 'row'), the market page's Baskets section (variant 'tile'), and the basket page's parts (its seller row, its price, and its item list),
// which follow the product page's layout. A card is a link to the basket page (s81.basket) with its code, the screen it came from (from) and, on a
// market page, its branch. A basket's saving is against what its items cost bought one by one at their own prices (b.youSave), the figure the
// customer can check. Screen text is in fixtures/shop-copy.json (copy.basket).
import {esc} from './ui.js';
import {fill} from './discount.js';
import {money} from './shop-money.js';
import {productPhotoHtml, logoTileHtml, fireChipHtml, shelfNameHtml, ratingHtml, ratingLinkHtml, priceBlockHtml, stockTagHtml, expiryChipHtml} from './shop.js';
import {shopIcon} from './icons.js';
import {distanceText} from './shop-distance.js';

export const BASKET_ROUTE = 's81.basket';

// A market with one branch is named the same as its branch (Alcampo's branch is "Alcampo"), so its name is shown once, not as "Alcampo · Alcampo".
const oneBranch = b => String(b.branchName).trim().toLowerCase() === String(b.brand).trim().toLowerCase();

// The collage: up to four of the basket's item photos, two by two (each box is cut to cover). The photos are decorative: the card's name names it.
export function basketCollageHtml(b) {
  // A basket of three items fills its two-by-two grid with its third photo across both columns (no empty box).
  return `<div class="basket-collage${b.items.length === 3 ? ' is-three' : ''}" aria-hidden="true">` +
    b.items.slice(0, 4).map(it => productPhotoHtml(it.photo, '', 'basket-photo')).join('') + `</div>`;
}

// The picture of a line or an order in a list: a product's thumbnail, or a basket's collage, in a small round-cornered square.
export const lineThumbHtml = item => `<span class="cart-thumb">${item.basket ? basketCollageHtml(item) : productPhotoHtml(item.photo, '', 'cart-photo')}</span>`;

// One basket card: the collage, the market and its branch, the title, the number of items and the end date, and the basket price with what the
// items cost one by one, and what the basket saves against them. The whole card is the link.
export function basketCardHtml(s, b, {variant = 'row', from = 'home', branch = '', section = ''} = {}) {
  const c = s.copy.basket;
  const query = new URLSearchParams({code: b.code, from, ...(branch ? {branch} : {})}).toString();
  // The same full tile as a product (R50): the collage as the photo, then the name, the count and the date, the stock, the price, the store with its logo and distance, the rating.
  const photo = `<div class="product-photo is-basket">${basketCollageHtml(b)}<span class="photo-tag"><span class="price-tag">${esc(fill(s.copy.card.basketSave, {amount: money(b.youSave)}))}</span></span>${fireChipHtml(s, b.code)}</div>`;
  const store = oneBranch(b) ? b.brand : fill(c.market, {brand: b.brand, branch: b.branchName});
  const where = section ? ` (${section})` : '';
  const stock = b.left > 0 ? stockTagHtml(s.copy, b.left, fill(s.copy.item.left, {count: b.left})) : '';
  const rating = b.rating ? ratingLinkHtml(s.copy, 'basket', b.code, `<span class="product-meta">${ratingHtml(s.copy, b)}</span>`) : '';
  const linkOpen = label => `<a class="product-link" href="#" data-route-to="${esc(BASKET_ROUTE)}" data-query="${esc(query)}"${label ? ` aria-label="${esc(label)}"` : ''}>`;
  return `<article class="product-card is-basket is-${esc(variant)}">` +
    linkOpen('') + photo +
    `<div class="product-body is-name"><h3 class="product-name">${esc(b.product)}</h3>` +
    `<p class="product-meta card-expiry"><span>${esc(fill(c.itemCount, {count: b.items.length}))}</span>${expiryChipHtml(s.copy, s, b.ends)}</p></div></a>` +
    (stock || rating ? `<div class="card-row">${stock}${rating}</div>` : '') +
    linkOpen(b.product + where) + `<div class="product-body is-price">` +
    priceBlockHtml(s.copy, {price: b.price, original: b.itemsPrice, rate: 1, lowest30: null}, {card: true}) +
    (from === 'store' ? '' : `<p class="product-meta card-walk">${logoTileHtml(b.branchLogo, false, true)}<span class="card-walk-text"><span>${esc(store)}</span></span></p>`) +
    `${shelfNameHtml(section)}</div></a>` +
    `<a class="add-btn" href="#" data-route-to="${esc(BASKET_ROUTE)}" data-query="${esc(query)}" aria-label="${esc(b.product + where)}">${shopIcon('plus')}</a></article>`;
}

// The heading of the baskets on show: what they are (a title that says it) and what they give (a note with the best saving of these baskets,
// against their items bought one by one). The same heading goes on Home, on Discover and on a market page, so it is built once here.
export function basketsHeadHtml(s, baskets, {id, headingClass = 'shop-h2'}) {
  const c = s.copy.basket;
  const top = Math.max(...baskets.map(b => b.youSave));
  return `<div class="section-title"><h2 class="${esc(headingClass)}" id="${esc(id)}">${esc(c.shelfTitle)}</h2>` +
    `<p class="shop-status">${esc(fill(c.shelfNote, {amount: money(top)}))}</p></div>`;
}

// A shelf of baskets on Home or Discover: the heading and one row of cards that scrolls sideways. No baskets, no shelf.
export function basketsShelfHtml(s, baskets, {id, from}) {
  if (baskets.length === 0) return '';
  return `<section class="shop-section is-baskets" aria-labelledby="${esc(id)}">` + basketsHeadHtml(s, baskets, {id}) +
    `<div class="basket-row">${baskets.map(b => basketCardHtml(s, b, {variant: 'row', from, section: s.copy.basket.shelfTitle})).join('')}</div></section>`;
}

// The basket's price, as the product page shows an item's: the basket price now, the items' prices crossed out, and what the basket saves against
// them. No percentage tag: the basket's saving is against the items bought one by one, not against a shelf price.
// The bar variant (the foot of the screen, beside Add to cart) uses the regular price size, so the price fits beside the button.
export function basketPriceHtml(s, b, {variant = 'page'} = {}) {
  const c = s.copy;
  const bar = variant === 'bar';
  return `<div class="price-block${bar ? ' is-bar' : ''}"><p class="price-row"><span class="price-now${bar ? '' : ' is-large'}"><span class="price-label">${esc(c.price.now)}</span>${esc(money(b.price))}</span>` +
    ` <s class="price-was"><span class="sr-only">${esc(c.price.before)} </span>${esc(money(b.itemsPrice))}</s></p>` +
    `<p class="price-save"><span class="price-saved">${esc(fill(c.price.save, {amount: money(b.youSave)}))}</span></p></div>`;
}

// The basket's items: each with its picture, its name, its size and use-by date, and its price at the item's approved rate, in one card;
// under it, that the items cannot be swapped and what the saving is compared with.
export function basketItemsHtml(s, b) {
  const c = s.copy.basket;
  return `<ul class="basket-lines">` + b.items.map(it =>
    `<li class="basket-line">${productPhotoHtml(it.photo, '', 'basket-line-photo')}<span class="basket-line-text"><span class="product-name">${esc(it.product)}</span>` +
    `<span class="product-meta">${esc([it.size, fill(s.copy.card.expires, {date: it.expires})].filter(Boolean).join(' · '))}</span></span>` +
    `<span class="product-meta">${esc(money(it.price))}</span></li>`).join('') + `</ul>` +
    `<p class="price-note">${esc(c.howSwap)} ${esc(c.youSaveNote)}</p>`;
}
