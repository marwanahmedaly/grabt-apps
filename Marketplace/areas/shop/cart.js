// Cart (flow 68, states s68.cart*): the lines grouped by store (the nearest store first), each group with its name, its distance, its lines and its
// subtotal. A line has the item's picture (a basket: its collage), its name, its price now with the original struck out, the red rate tag (a promo
// names its code) and the saving, the quantity stepper and Remove. A basket's struck figure is the items' approved sum, as the basket page has it.
// Then the customer's groups (information only: a group is charged by its admin at the group's checkout, so it is not in the cart or its total),
// the promo code (a row that opens the field; the field's own state is the promoOpen parameter, or the promo parameter being there), the before,
// savings and total for every group, the count of orders (two stores or more), and the hold line. The sticky bar at the foot has the total and
// Checkout, the one primary (the empty cart has Discover items instead). Pickup or delivery is not chosen here: the cart shows every store at pickup,
// and checkout (step one) takes the choice, with no delivery fee yet. The cart has no bag button (it is the cart); the count is a line under the
// title. Back returns to the screen the cart was opened from (opener, openerq), else Discover. Every change is a URL state, so a cart opened by its
// URL shows the same groups as a click through. The lines of stores out of range of the address were removed when the address changed (a toast).
import {mountShop, priceBlockHtml, expiryChipHtml, logoTileHtml, stockTagHtml} from '../../components/shop.js';
import {button, emptyBlock, stepper, esc, fact} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {money} from '../../components/shop-money.js';
import {lineThumbHtml} from '../../components/shop-basket.js';
import {serviceLabel} from '../../components/shop-checkout.js';
import {checkCode} from '../../components/shop-promos.js';
import {readSaved} from '../../components/shop-promos.js';
import {shopLang} from '../../components/shop-lang.js';
import {cartAllTotals, cartWithQty, pickupView, scopeOf, promoFor, removeMyGroup, storeLinesOf, cartText} from '../../components/shop-data.js';
import {shopIcon} from '../../components/icons.js';
import {myGroupEntries, marketGroupOf, groupCodeOfBranch, buyersOf, groupSavingOf, closeTimeOf} from '../../components/shop-group.js';

const DISCOVER = 's65.discover';
const CHECKOUT = 's69.pickup';
const MY_GROUPS = 's71.my-groups';


// The figures of a line for the price block: its total, the struck figure and the saving against it. A product's struck figure is its original
// price; a basket's is its items' approved sum (the basket page's figure), and it has no rate tag.
function lineFigures(r) {
  const before = r.item.basket ? Math.round(r.item.itemsPrice * r.qty * 100) / 100 : r.lineBefore;
  return {rate: r.item.basket ? 1 : r.rate, price: r.lineTotal, original: before, saving: Math.round((before - r.lineTotal) * 100) / 100, lowest30: null};
}

// One cart line: the picture, the item, its price, the quantity stepper and Remove. The stepper stops at what is left. When another market in the
// cart sells a product of the same name, the buttons name the market too (store), so no two buttons read the same.
function lineHtml(s, lines, r, promo, store) {
  const c = s.copy.cart;
  const name = r.item.product;
  const spoken = store ? `${name} (${store})` : name;
  const atLimit = r.qty >= r.left;
  const tagText = r.promoOn && promo ? `${promo.code} ${fill(s.copy.price.tag, {rate: r.rate})}` : '';
  return `<article class="cart-line">` +
    `<div class="cart-line-head has-thumb">${lineThumbHtml(r.item)}<div class="cart-line-main"><h3 class="product-name">${esc(name)}</h3>` +
    `<p class="product-meta card-expiry"><span>${esc(fill(c.unit, {price: money(r.unit)}))}</span>${r.item.basket ? '' : expiryChipHtml(s.copy, s, r.item.expires)}${r.left <= 3 && r.left > 0 ? stockTagHtml(s.copy, r.left, '') : ''}</p>` +
    priceBlockHtml(s.copy, lineFigures(r), {tag: !r.item.basket, tagText}) + `</div></div>` +
    `<div class="cart-line-foot">` +
    stepper({
      label: fill(c.quantity, {item: spoken}),
      value: r.qty,
      minusSet: 'cart=' + cartWithQty(lines, r.item.code, r.qty - 1),
      plusSet: 'cart=' + cartWithQty(lines, r.item.code, r.qty + 1),
      minusLabel: fill(c.decrease, {item: spoken}),
      plusLabel: fill(c.increase, {item: spoken}),
      plusDisabled: atLimit,
    }) +
    button({label: c.remove, variant: 'ghost', compact: true, set: 'cart=' + cartWithQty(lines, r.item.code, 0) + '&removed=' + r.item.code + ':' + r.qty, aria: fill(c.removeItem, {item: spoken})}) +
    `</div>` + (atLimit ? `<p class="field-help">${esc(c.limit)}</p>` : '') + `</article>`;
}

// One market's cart: its logo and name, its distance, the items with their quantities, the market's own promo row and total, and its own Checkout.
// Every market's block is the same and every button is primary: each checkout is for that market only (one order, one payment).
function groupHtml(s, lines, g, t, promo, code, promoOpen, shared) {
  const c = s.copy.cart;
  const os = scopeOf(s, g.code);
  const name = os.brand || os.branch;
  return `<section class="cart-group" aria-labelledby="cart-${esc(g.code)}-h">` +
    `<div class="cart-group-head"><span class="seller-logo">${logoTileHtml(os.branchLogo)}</span><div><h2 class="shop-h2" id="cart-${esc(g.code)}-h">${esc(name)}</h2>` +
    `<p class="product-meta">${esc(os.branch === name ? os.branchDistance : `${os.branch} · ${os.branchDistance}`)}</p></div></div>` +
    `<div class="cart-lines">${t.rows.map(r => lineHtml(s, lines, r, promo, shared.has(r.item.product) ? name : '')).join('')}</div>` +
    promoHtml(s, g, t, code, promoOpen) + groupLineHtml(s, lines, g) +
    `<dl class="shop-facts">${t.service ? fact(c.itemsTotal, money(t.total)) + fact(serviceLabel(s.copy, t), money(t.service)) : ''}${t.savings > 0 ? fact(c.youSave, money(t.savings)) : ''}${t.codeOff ? fact(fill(c.promoLine, {code: t.codeName}), `−${money(t.codeOff)}`) : ''}${fact(c.groupSubtotal, money(Math.round((t.total + t.service - t.codeOff) * 100) / 100))}</dl>` +
    `<div class="shop-actions">${button({label: fill(c.checkoutAt, {store: name}), variant: 'primary', route: CHECKOUT, query: {store: g.code, window: '', how: ''}})}</div>` +
    `</section>`;
}

// The one line about group buying (R55): what the customer would save by joining the neighbours' group at this market; nothing when it saves nothing.
function groupLineHtml(s, lines, g) {
  const os = scopeOf(s, g.code);
  const market = marketGroupOf(s, groupCodeOfBranch(g.code), cartText(storeLinesOf(s, lines, g.code)));
  if (!market || market.lines.length === 0 || !os.branchDelivery.offered) return '';
  const save = groupSavingOf(s, market, market.lines, buyersOf(s, market) + 1);
  const c = s.copy.group;
  return `<div class="shop-actions">${button({label: save.total > 0 ? fill(c.cartSave, {saved: money(save.total)}) : c.cartJoin, variant: 'secondary', route: CHECKOUT, query: {store: g.code, window: '', how: 'group', modes: `${g.code}:delivery`}})}</div>` +
    `<p class="field-help">${esc(save.total <= 0 ? c.cartJoinSub + ' ' : save.free ? c.gjFree + ' · ' : '')}${esc(fill(c.cartSaveSub, {closes: closeTimeOf(s, market)}))}</p>`;
}

// The promo code: a row that opens the field. The field is open when the row was tapped (promoOpen), when the promo parameter is in the URL (typed
// into the field, even if now empty, so clearing the last character never closes it) or when the state carries a code. The message says whether the
// code applies to this cart.
function promoHtml(s, g, t, code, open) {
  const c = s.copy.cart;
  const id = `promo-${g.code}`;
  if (!open) {
    return `<div class="shop-actions">${button({label: c.promoToggle, variant: 'ghost', set: 'promoOpen=1', aria: fill(c.promoToggleFor, {store: scopeOf(s, g.code).branch})})}</div>`;
  }
  let message = c.promoHelp;
  let error = false;
  if (code) {
    const found = promoFor(s, code);
    // Not an item promotion: it may be one of the customer's account codes (Account, Promo codes).
    const account = found ? null : checkCode(s, code);
    if (!found && account.kind === 'ok') {
      message = fill(c.promoAccountApplied, {code: account.code.code, percent: account.code.percent, amount: money(t.codeOff)});
    } else if (!found && ['expired', 'used', 'firstOnly'].includes(account.kind)) {
      message = fill(c[{expired: 'promoExpired', used: 'promoUsed', firstOnly: 'promoFirstOnly'}[account.kind]], {code: account.code.code});
      error = true;
    } else if (!found) {
      message = c.promoInvalid;
      error = true;
    } else if (!t.promoApplied) {
      message = c.promoNotHere;
      error = true;
    } else {
      const item = s.items.find(it => it.code === found.item);
      message = fill(c.promoApplied, {code: found.code, rate: found.rate, item: item ? item.product : ''});
    }
  }
  return `<div class="form-field${error ? ' has-error' : ''}"><label for="${esc(id)}">${esc(fill(c.promoLabelFor, {store: scopeOf(s, g.code).branch}))}</label>` +
    `<input class="input" id="${esc(id)}" type="text" data-param="promo" data-key="${esc(id)}" value="${esc(code)}" autocomplete="off"` +
    `${error ? ' aria-invalid="true"' : ''} aria-describedby="${esc(id)}-help">` +
    `<p class="${error ? 'field-error' : 'field-help'}" id="${esc(id)}-help">${esc(message)}</p></div>` + savedCodesHtml(s, code);
}

// The customer's saved codes that can be used now, one tap each (they fill the field).
function savedCodesHtml(s, code) {
  const c = s.copy.cart, lang = shopLang();
  const mine = (s.account.promoCodes || []).filter(k => (k.saved || readSaved().includes(k.code)) && checkCode(s, k.code).kind === 'ok');
  if (mine.length === 0) return '';
  return `<div class="address-chips" role="group" aria-label="${esc(c.promoSaved)}">` + mine.map(k =>
    `<button class="shop-chip${k.code === String(code).trim().toUpperCase() ? ' is-on' : ''}" type="button" data-set="promo=${esc(k.code)}" aria-label="${esc(fill(c.promoUse, {code: k.code, text: k.text[lang] || k.text.en}))}">${esc(k.code)} · ${k.percent}%</button>`).join('') + `</div>`;
}

// The customer's groups: one row that opens the Your groups screen (a group is not a cart line and is not in the total: the admin charges every buyer
// at the group's checkout).
function groupsRowHtml(s) {
  const c = s.copy.cart;
  const count = myGroupEntries(s).length;
  if (count === 0) return '';
  return `<a class="group-row" href="#" data-route-to="${esc(MY_GROUPS)}" data-query="from=cart"><span><span class="product-name">${esc(c.groupsTitle)}</span>` +
    `<span class="product-meta">${esc(count === 1 ? c.groupsRowOne : fill(c.groupsRowMany, {count}))}</span></span>${shopIcon('chevron')}</a>`;
}

function cartMain(s, lines, code, promoOpen) {
  const c = s.copy.cart;
  if (lines.length === 0) {
    return {main: emptyBlock({
      title: c.emptyTitle,
      text: c.emptyText,
      action: `<div class="shop-actions">${button({label: c.emptyAction, variant: 'primary', route: DISCOVER})}</div>`,
    }) + groupsRowHtml(s), foot: ''};
  }
  const t = cartAllTotals(s, lines, code);
  const names = t.groups.flatMap(g => g.t.rows.map(r => r.item.product));
  const shared = new Set(names.filter((n, i) => names.indexOf(n) !== i));
  const groups = t.groups.map(g => groupHtml(s, lines, g, g.t, t.promo, code, promoOpen, shared)).join('');
  const count = lines.reduce((n, l) => n + l.qty, 0);
  return {
    main: `<p class="shop-intro">${esc(count === 1 ? c.countOne : fill(c.countMany, {count}))}</p>` +
      (t.groups.length > 1 ? `<p class="shop-intro">${esc(c.marketsNote)}</p>` : '') +
      `<div class="cart-groups">${groups}</div>` + groupsRowHtml(s) +
      `<p class="field-help">${esc(c.holdNote)}</p>`,
    foot: '',
  };
}

mountShop({
  defaultRoute: 's68.cart',
  build: ({params, s, lines, view}) => {
    // A group the customer just left (Leave group) is dropped from their group orders.
    if (params.get('leftgroup')) removeMyGroup(params.get('leftgroup'));
    const code = params.has('promo') ? params.get('promo') : (view.promo || '');
    const promoOpen = (params.get('promoOpen') || view.promoOpen || '') === '1' || params.has('promo') || code !== '';
    const opener = params.get('opener') || '';
    const {main, foot} = cartMain(pickupView(s), lines, code, promoOpen);
    return {
      tab: null,
      back: {route: opener || DISCOVER, label: s.copy.shell.back, query: opener ? params.get('openerq') || '' : ''},
      heading: s.copy.cart.title,
      cart: false,
      main: main + foot,
    };
  },
});
