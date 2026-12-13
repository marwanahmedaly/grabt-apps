// Create a group (flow 71, states s71.group-start and s71.group-start-agreed; restored 23 Nov 2026, the advisor's feedback: a customer can also start a group and
// share its link, next to the automatic group). A group belongs to a market. It starts from the customer's items in that market's checkout (glines=CODE:qty,...;
// the lines leave the cart): the rules (same store, 5 km, the minimum order, the time to fill, the fee for leaving), the customer's items with their prices now and at
// the next level, the minimum and the time left, the price levels and the buyer's part (address, fee, agreement). Create group is the one primary and is off until the
// buyer agrees. Back returns to the market's checkout with the lines back in the cart.
import {mountShop} from '../../components/shop.js';
import {button, esc, footerPrimary} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {sourceOf} from '../../components/shop-data.js';
import {groupDelivers, marketGroupOf, groupCodeOfBranch, buyerOf, buyerFormHtml, groupRulesHtml, groupItemsHtml, levelsListHtml, groupBackOf, backToCheckoutText, buyerAmountOf, minBlockHtml, closesAtOf, leftOutHtml} from '../../components/shop-group.js';

const INVITE = 's71.group-invite';

mountShop({
  defaultRoute: 's71.group-start',
  build: ({params, s, view}) => {
    const c = s.copy.group;
    const glines = params.has('glines') ? params.get('glines') : (view.glines || '');
    const first = glines.split(',')[0].split(':')[0];
    const branch = (sourceOf(s, first) || {}).branch || (params.get('branch') || view.branch || 'OLY');
    const market = marketGroupOf(s, groupCodeOfBranch(branch), glines);
    const b = buyerOf(params, view);
    const rest = params.get('cart') || view.cart || '';
    const back = groupBackOf(s, market, rest);
    const own = market.lines.length > 0 ? buyerAmountOf(s, market, market.lines, 1).goods : 0;
    return {
      tab: null,
      back: {route: back.route, label: s.copy.shell.back, query: back.query},
      heading: c.startTitle, main:
        `<p class="product-meta">${esc(fill(c.groupAtStore, {store: market.name}))}</p>` +
        `<p class="shop-intro">${esc(c.startText)}</p>` +
        `<section class="shop-section" aria-labelledby="rules-h"><h2 class="shop-h2" id="rules-h">${esc(c.rulesTitle)}</h2>${groupRulesHtml(s, market)}</section>` +
        `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(c.yourItems)}</h2>${groupItemsHtml(s, market, market.lines, 1)}${leftOutHtml(s, market)}</section>` +
        `<section class="shop-section" aria-labelledby="min-h"><h2 class="shop-h2" id="min-h">${esc(c.minTitle)}</h2>${minBlockHtml(s, market, own)}</section>` +
        `<section class="shop-section" aria-labelledby="steps-h"><h2 class="shop-h2" id="steps-h">${esc(c.levelsTitle)}</h2>${levelsListHtml(s, market, 1)}</section>` +
        `<p class="product-meta">${esc(fill(c.closes, {closes: closesAtOf(s, market)}))}</p>` + buyerFormHtml(s, b) +
        `<div class="shop-actions">${b.agreed && market.lines.length > 0 && groupDelivers(s, market)
          ? button({label: c.start, variant: 'primary', route: INVITE, query: {group: market.code, buyers: 1, glines: market.glines, cart: rest, join: market.live ? market.live.token : '', address: b.address || s.address.text, phone: params.get('phone') || s.account.customer.phone || ''}})
          : footerPrimary(button({label: c.start, variant: 'primary', disabled: true}), !groupDelivers(s, market) ? fill(c.noDelivery, {store: market.name}) : market.lines.length === 0 ? fill(c.noItemsToGroup, {store: market.name}) : c.agreeReason)}` +
        `${button({label: backToCheckoutText(s, market), variant: 'secondary', route: back.route, query: back.query})}</div>`,
    };
  },
});
