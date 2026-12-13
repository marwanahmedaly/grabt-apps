// Group order (flow 71, states s71.group-confirm, s71.group-confirm-new and s71.group-confirm-agreed): the second step of a market's checkout when the customer chose
// Group buying (the system adds the customer to the market's open group, or starts one; a customer already in it adds these items to theirs). Nothing is paid
// now: the customer sees their items at their prices with the group's buyers once they are in and at the next level, whether delivery is free or each buyer pays the
// fee, the rules, the delivery address, the fee for leaving and the agreement to be charged from their saved payment when the group closes. Confirm group order
// (the one primary) is off until they agree. Back returns to the market's checkout with the items back in the cart.
import {mountShop} from '../../components/shop.js';
import {button, esc, footerPrimary, fact} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {money} from '../../components/shop-money.js';
import {sourceOf} from '../../components/shop-data.js';
import {marketGroupOf, groupCodeOfBranch, buyerOf, buyerFormHtml, groupRulesHtml, groupItemsHtml, levelsListHtml, groupBackOf, backToCheckoutText, buyersOf, freeFromOf, groupDelivers, buyerAmountOf, minBlockHtml, mergeLines, closesAtOf, leftOutHtml} from '../../components/shop-group.js';

const OPEN = 's71.group-open';

mountShop({
  defaultRoute: 's71.group-confirm',
  build: ({params, s, view}) => {
    const c = s.copy.group;
    const glines = params.has('glines') ? params.get('glines') : (view.glines || '');
    const first = glines.split(',')[0].split(':')[0];
    const branch = (sourceOf(s, first) || {}).branch || (params.get('branch') || view.branch || 'OLY');
    const market = marketGroupOf(s, groupCodeOfBranch(branch), glines);
    // A customer already in the group keeps what they had: the group order is that and what they add now.
    const had = market.live && market.live.member ? market.live.lines : '';
    const whole = had ? marketGroupOf(s, market.code, mergeLines(had, market.glines)) : market;
    const phone = params.get('phone') || s.account.customer.phone || '';
    const b = buyerOf(params, view);
    const rest = params.get('cart') || view.cart || '';
    const back = groupBackOf(s, market, rest);
    // The group the customer joins: the market's open group (its buyers so far) or a new one (none yet); with them in it there is one more buyer.
    const so_far = buyersOf(s, market);
    const buyers = so_far + 1;
    const free = buyers >= freeFromOf(s);
    const deliveryLine = groupDelivers(s, market) ? (free ? fill(c.deliveryFreeNow, {from: freeFromOf(s)}) : fill(c.deliveryFeeNow, {from: freeFromOf(s)})) : '';
    const noItems = market.lines.length === 0;
    // What the customer pays at today's level (nothing is charged now): their items at the group price, plus the market's fee until delivery is free.
    const amount = buyerAmountOf(s, market, whole.lines, buyers);
    const totalHtml = noItems ? '' : `<dl class="shop-facts">${fact(c.totalNow, money(amount.total))}</dl>${amount.fee > 0 ? `<p class="field-help">${esc(fill(c.totalNowFee, {goods: money(amount.goods), fee: money(amount.fee)}))}</p>` : ''}${amount.service > 0 ? `<p class="field-help">Includes the ${esc(money(amount.service))} service fee.</p>` : ''}`;
    const confirm = b.agreed && !noItems
      ? button({label: c.confirm, variant: 'primary', route: OPEN, query: {group: market.code, buyers, glines: whole.glines, joined: 1, join: market.live ? market.live.token : '', cart: rest, address: b.address || s.address.text, phone}})
      : footerPrimary(button({label: c.confirm, variant: 'primary', disabled: true}), noItems ? fill(c.noItemsToGroup, {store: market.name}) : c.agreeReason);
    return {
      tab: null,
      back: {route: back.route, label: s.copy.shell.back, query: back.query},
      heading: c.confirmTitle, main:
        `<p class="product-meta">${esc(fill(s.copy.checkout.stepOf, {n: 2, total: 2}))}</p>` +
        `<p class="shop-intro">${esc(fill(so_far === 0 ? c.confirmNew : c.confirmIntro, {store: market.name}))}</p>` +
        (had ? `<section class="shop-section" aria-labelledby="had-h"><h2 class="shop-h2" id="had-h">${esc(c.alreadyIn)}</h2>${groupItemsHtml(s, market, marketGroupOf(s, market.code, had).lines, buyers)}</section>` : '') +
        `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(had ? c.addingNow : c.yourItems)}</h2>${groupItemsHtml(s, market, market.lines, buyers)}` + leftOutHtml(s, market) +
        (deliveryLine ? `<p class="field-help">${esc(deliveryLine)}</p>` : '') + totalHtml + `</section>` +
        `<section class="shop-section" aria-labelledby="steps-h"><h2 class="shop-h2" id="steps-h">${esc(c.levelsTitle)}</h2>${levelsListHtml(s, market, buyers)}</section>` +
        `<p class="product-meta">${esc(fill(c.closes, {closes: closesAtOf(s, market)}))}</p>` + minBlockHtml(s, market, amount.goods) +
        `<section class="shop-section" aria-labelledby="rules-h"><h2 class="shop-h2" id="rules-h">${esc(c.rulesTitle)}</h2>${groupRulesHtml(s, market)}</section>` +
        buyerFormHtml(s, b) +
        `<div class="shop-actions">${confirm}</div>`,
    };
  },
});
