// Collection (flow 69, states s69.pickup*): the first of two steps of one market's checkout (16 Nov 2026: a checkout is for one market, the store
// parameter; the cart has a Checkout button for each market). The market's items, then Pickup or Delivery. Pickup: the customer chooses one pickup window
// (a radio group; Continue waits for it and says why). Delivery: the address, then two cards: Group buying (free delivery, the groups buying, the rules and
// the fine; for the items of this market that can go in its group, with or without a group price; they leave the cart for the group order) and
// Single order (the market's delivery fee, free on the first order), which goes on to Pay. An empty cart shows the empty message with Discover items.
import {mountShop} from '../../components/shop.js';
import {shopIcon} from '../../components/icons.js';
import {button, emptyBlock, esc, footerPrimary} from '../../components/ui.js';
import {fill, round2} from '../../components/discount.js';
import {money} from '../../components/shop-money.js';
import {buyerAmountOf} from '../../components/shop-group.js';
import {removeMyGroup, cartAllTotals, chosenModesView, modesText, scopeOf, checkoutStoreOf, storeLinesOf, otherLinesOf, windowOf, sourceOf, cartText} from '../../components/shop-data.js';
import {addressOf, phoneOf, phoneOk, storeModeHtml, orderLinesHtml, mapPeekHtml} from '../../components/shop-checkout.js';
import {groupRuleListHtml, groupsAtText, freeFromOf, marketGroupOf, groupCodeOfBranch, buyersOf, closesInOf, minBlockHtml, mergeLines, leftOutHtml} from '../../components/shop-group.js';

const CART = 's68.cart';
const PAYMENT = 's69.payment';
const DISCOVER = 's65.discover';
const GROUP_CONFIRM = 's71.group-confirm';
const GROUP_START = 's71.group-start';

// The phone the driver calls, bound to the phone parameter: the signed-in customer's number until they change it. A number that is not a mobile says so.
function phoneHtml(c, phone) {
  const error = !phoneOk(phone);
  return `<div class="form-field${error ? ' has-error' : ''}"><label for="phone">${esc(c.phoneLabel)}</label>` +
    `<input class="input" id="phone" type="tel" data-param="phone" data-key="phone" value="${esc(phone)}" autocomplete="tel"` +
    `${error ? ' aria-invalid="true"' : ''} aria-describedby="phone-help">` +
    `<p class="${error ? 'field-error' : 'field-help'}" id="phone-help">${esc(error ? c.phoneRequired : c.phoneHelp)}</p></div>`;
}

// The delivery address field: a text input bound to the address parameter. The help line says it is an example; an empty field says so.
function addressHtml(s, c, address, phone) {
  const error = address.trim() === '';
  return `<section class="shop-section"><div class="form-field${error ? ' has-error' : ''}">` +
    `<label for="address">${esc(c.addressLabel)}</label>` +
    `<input class="input" id="address" type="text" data-param="address" data-key="address" value="${esc(address)}" autocomplete="street-address"` +
    `${error ? ' aria-invalid="true"' : ''} aria-describedby="address-help">` +
    `<p class="${error ? 'field-error' : 'field-help'}" id="address-help">${esc(error ? c.addressRequired : c.addressHelp)}</p></div>` +
    // The saved addresses, one tap each (the field still takes any address).
    `<div class="address-chips">${s.account.customer.addresses.slice(0, 2).map(a =>
      `<button class="shop-chip${a.text === address ? ' is-on' : ''}" type="button" data-set="address=${esc(a.text)}" aria-label="${esc(fill(c.useAddress, {label: a.label}))}">${esc(a.label)}</button>`).join('')}</div>${phoneHtml(c, phone)}</section>`;
}

// A choice card of a radio group: the title with its radio mark, an optional badge and meta line, the body, and the chosen one is marked and sets its parameter.
function choiceHtml({key, value, on, title, badge = '', meta = '', bodyHtml = ''}) {
  return `<div class="choice-card${on ? ' is-selected' : ''}" role="radio" tabindex="${on ? 0 : -1}" aria-checked="${on}" data-set="${esc(key)}=${esc(value)}" data-key="${esc(key)}-${esc(value)}">` +
    `<div class="choice-head"><p class="choice-title">${esc(title)}</p><span class="choice-mark" aria-hidden="true">${on ? shopIcon('check') : ''}</span></div>` +
    (badge ? `<p class="choice-badge">${esc(badge)}</p>` : '') + (meta ? `<p class="choice-meta">${esc(meta)}</p>` : '') + bodyHtml + `</div>`;
}

// The pickup windows of the shop, one to choose (none chosen until the customer picks).
function windowsHtml(s, c, chosen) {
  return `<section class="shop-section" aria-labelledby="window-h"><h2 class="shop-h2" id="window-h">${esc(c.windowTitle)}</h2>` +
    `<div class="choice-list" role="radiogroup" aria-labelledby="window-h">` +
    s.windows.map(w => choiceHtml({key: 'window', value: w.value, on: w.value === chosen, title: w.label})).join('') + `</div></section>`;
}

// The green strip of the Group buying card: the neighbours ordering now and when the group closes (from the example clock, so it does not tick).
// Nothing when nobody is buying yet.
function liveStripHtml(s, c, source) {
  const buyers = buyersOf(s, source);
  if (buyers === 0) return '';
  const closes = closesInOf(s, source);
  const text = buyers === 1 ? c.howGroupLiveOne : fill(c.howGroupLive, {count: buyers});
  return `<p class="choice-live"><span class="choice-live-dot" aria-hidden="true"></span><span>${esc(text)}${closes ? ` · ${esc(fill(c.howGroupCloses, {time: closes}))}` : ''}</span></p>`;
}

// The customer's items in the group once these are added to the ones already in it.
const withMine = (s, source) => (source.live && source.live.member ? marketGroupOf(s, source.code, mergeLines(source.live.lines, source.glines)) : source);

// The Delivery cards (Group buying, when the market's cart allows it; Single order). Group buying: the free-delivery badge, how many groups are buying,
// what a group is, the four rules as a checklist, and the small print (when the fee does not apply). Single order: its delivery fee as the badge.
function howHtml(s, c, os, source, how) {
  const g = s.copy.group;
  const free = s.firstOrder;
  const group = source
    ? choiceHtml({key: 'how', value: 'group', on: how === 'group', title: c.howGroup, badge: fill(c.howGroupBadge, {from: freeFromOf(s)}),
      meta: groupsAtText(s, source), bodyHtml:
      `<p class="choice-body">${esc(c.howGroupNote)}</p>` + leftOutHtml(s, source) + liveStripHtml(s, c, source) + minBlockHtml(s, source, buyerAmountOf(s, source, withMine(s, source).lines, buyersOf(s, source) + 1).goods) + groupRuleListHtml(s, source) + `<p class="choice-small">${esc(c.howGroupSmall)}</p>`})
    : '';
  const min = os.branchDelivery.minOrder;
  const single = choiceHtml({key: 'how', value: 'single', on: how !== 'group' || !source, title: c.howSingle,
    badge: free ? c.howSingleBadgeFree : fill(c.howSingleBadge, {fee: money(os.branchDelivery.fee)}), meta: c.howSinglePrivate,
    bodyHtml: min > 0 ? `<p class="choice-small">${esc(fill(c.singleMin, {min: money(min)}))}</p>` : ''});
  return `<section class="shop-section" aria-labelledby="how-h"><h2 class="shop-h2" id="how-h">${esc(c.howTitle)}</h2>` +
    `<div class="choice-list" role="radiogroup" aria-labelledby="how-h">${group}${single}</div>` +
    (source ? '' : `<p class="field-help">${esc(c.howGroupOnly)}</p>`) + `</section>`;
}

mountShop({
  defaultRoute: 's69.pickup',
  // A group the customer just left (Leave group returns here with the items back in the cart) is dropped from their group orders.
  beforeLoad: params => { if (params.get('leftgroup')) removeMyGroup(params.get('leftgroup')); },
  build: ({s: loaded, lines: cartLines, params, view}) => {
    // The market's own checkout: its lines, at the mode the customer chose here (pickup until chosen).
    const s = chosenModesView(loaded);
    const c = s.copy.checkout;
    const back = {route: CART, label: s.copy.shell.back};
    const store = checkoutStoreOf(s, cartLines, params.get('store') || view.store || '');
    const lines = storeLinesOf(s, cartLines, store);
    if (lines.length === 0) {
      return {tab: null, back, heading: c.pickupTitle, main: emptyBlock({
        title: c.emptyTitle,
        text: c.emptyText,
        action: `<div class="shop-actions">${button({label: c.discoverItems, variant: 'primary', route: DISCOVER})}</div>`,
      })};
    }
    const g = cartAllTotals(s, lines, '').groups[0];
    const os = scopeOf(s, store);
    const delivery = os.mode === 'delivery';
    const address = addressOf(s, params, view);
    const phone = phoneOf(s, params, view);
    const windowValue = params.has('window') ? params.get('window') : (view.window || '');
    const chosen = windowOf(s, windowValue);
    const how = params.get('how') || view.how || '';
    // A group belongs to the market: it is offered when the market delivers and something in this market's cart can go in its group.
    const marketGroup = marketGroupOf(s, groupCodeOfBranch(store), cartText(lines));
    const groupSource = marketGroup && marketGroup.lines.length > 0 && os.branchDelivery.offered && !(marketGroup.live && marketGroup.live.off) ? marketGroup : null;
    const wantsGroup = delivery && groupSource && how === 'group';
    const intro = delivery ? fill(c.deliveryText, {branch: os.branch, minutes: os.branchDelivery.minutes}) : fill(c.pickupText, {branch: os.branch});
    const itemsHtml = `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(c.yourItems)}</h2>${orderLinesHtml(os, g.t.rows)}</section>`;
    // What stays in the cart: the other markets' items, and any item of this market that cannot go in its group.
    const rest = cartText(otherLinesOf(s, cartLines, store));
    const restOfGroup = groupSource ? cartText([...groupSource.left.map(l => ({code: l.source.code, qty: l.qty})), ...otherLinesOf(s, cartLines, store)]) : rest;
    let action;
    if (wantsGroup) {
      // Group buying goes on to the group order (the system adds the customer to the market's group); the market's items go with it (glines) and leave the cart.
      const query = {glines: groupSource.glines, address, phone, cart: restOfGroup, store: ''};
      // A branch has one open group at a time: a new one can be started only when none is open.
      action = button({label: c.continueGroup, variant: 'primary', route: GROUP_CONFIRM, query}) +
        (groupSource.live && groupSource.live.closes ? '' : button({label: c.createGroup, variant: 'secondary', route: GROUP_START, query}));
    } else {
      // A single delivery waits for the store's minimum in goods, then for the address and phone.
      const min = os.branchDelivery.minOrder;
      const under = delivery && g.t.total < min;
      const blocked = delivery ? under || address.trim() === '' || !phoneOk(phone) : !chosen;
      const go = button({label: c.continuePayment, variant: 'primary', route: PAYMENT, query: {store, window: delivery ? '' : windowValue, modes: modesText(s, lines), how: delivery ? 'single' : '', phone: delivery ? phone : ''}, disabled: blocked});
      action = !delivery && !chosen ? footerPrimary(go, c.windowReason)
        : under ? footerPrimary(go, fill(c.singleShort, {left: money(round2(min - g.t.total)), min: money(min)})) : go;
    }
    return {
      tab: null,
      back,
      heading: delivery ? c.deliveryTitle : c.pickupTitle, main:
        `<p class="shop-intro">${esc(fill(c.stepOf, {n: 1, total: 2}))} · ${esc(intro)}</p>` +
        storeModeHtml(s, lines, os, store) +
        (delivery ? howHtml(s, c, os, groupSource, how) + addressHtml(s, c, address, phone) + mapPeekHtml(s, os) + itemsHtml : itemsHtml + windowsHtml(s, c, chosen ? chosen.value : '')) +
        `<div class="shop-actions is-foot">${action}</div>`,
    };
  },
});
