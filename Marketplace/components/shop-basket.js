// Market baskets (flow 81, and the shelves that show them): a basket is published by one market, with 3 to 5 of its approved items and a price at
// an approved rate of their original prices (shop-data.js, sourceOf). One component for every place a basket shows: the row on Home and Discover
// (variant 'row'), the market page's Baskets section (variant 'tile'), and the basket page's parts (its seller row, its price, and its item list),
// which follow the product page's layout. A card is a link to the basket page (s81.basket) with its code, the screen it came from (from) and, on a
// market page, its branch. A basket's saving is against what its items cost bought one by one at their own prices (b.youSave), the figure the
// customer can check. Screen text is in fixtures/shop-copy.json (copy.basket).
import {esc} from './ui.js';
import {fill} from './discount.js';
import {money} from './shop-money.js';
import {productPhotoHtml, logoTileHtml, fireChipHtml, shelfNameHtml} from './shop.js';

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
  return `<a class="basket-card is-${variant}" href="#" data-route-to="${esc(BASKET_ROUTE)}" data-query="${esc(query)}">` +
    basketCollageHtml(b).replace(/<\/div>$/, `<span class="photo-tag"><span class="price-tag">${esc(fill(s.copy.card.basketSave, {amount: money(b.youSave)}))}</span></span>${logoTileHtml(b.branchLogo)}${fireChipHtml(s, b.code)}</div>`) +
    `<div class="basket-text">` +
    `<p class="product-meta">${esc(oneBranch(b) ? b.brand : fill(c.market, {brand: b.brand, branch: b.branchName}))}</p>` +
    `<h3 class="product-name">${esc(b.product)}</h3>` +
    `<p class="product-meta">${esc(fill(c.itemCount, {count: b.items.length}))}</p>` +
    `<p class="price-row"><span class="price-now">${esc(money(b.price))}</span> <s class="price-was">${esc(money(b.itemsPrice))}</s></p>` +
    `${shelfNameHtml(section)}</div></a>`;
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

// The seller row of the basket page, as the product page's "Sold by" row: the market's logo, its name, and its branch with the distance (the branch
// is left out when it is named as the market). Not a link: a basket's market has no page that keeps this basket on screen.
export function basketSellerHtml(s, b, distance) {
  const c = s.copy.item;
  return `<div class="seller-row"><span class="seller-logo">${logoTileHtml(b.branchLogo)}</span>` +
    `<span class="seller-text"><span class="product-meta">${esc(c.sellerLabel)}</span>` +
    `<span class="product-name">${esc(b.brand)}</span>` +
    `<span class="product-meta">${oneBranch(b) ? '' : esc(b.branchName) + ' · '}${esc(distance)}</span></span></div>`;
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

// The basket's items, by name, each with its price at the item's approved rate, under a line that says the items cannot be swapped. No photos (the
// collage shows them) and no item codes (a customer reads the names).
export function basketItemsHtml(s, b) {
  const c = s.copy.basket;
  return `<p class="shop-intro">${esc(c.howSwap)}</p><div class="basket-items">` + b.items.map(it =>
    `<article class="basket-item"><div class="basket-item-text"><h3 class="product-name">${esc(it.product)}</h3>` +
    `<p class="product-meta">${esc(fill(c.itemLine, {count: 1, price: money(it.price)}))}</p></div></article>`).join('') + `</div>`;
}
