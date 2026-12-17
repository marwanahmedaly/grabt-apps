// Leave a group (flow 71, state s71.group-leave): the buyer confirms. Leave group goes back to the market's checkout (the items return to the cart) with
// a notice; the group code is cleared from the URL, so the group is not carried to the next screen. Stay in group goes back to the group. A member
// (role=member) is told that leaving before the checkout costs the fee (SAR 10, the details are for the building stage); the admin is not.
import {mountShop} from '../../components/shop.js';
import {button, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {marketGroupOf, groupBackOf} from '../../components/shop-group.js';

const OPEN = 's71.group-open';

mountShop({
  defaultRoute: 's71.group-leave',
  build: ({params, s, view}) => {
    const c = s.copy.group;
    const groupCode = (params.get('group') || view.group || s.catalog.group.mine).toUpperCase();
    const buyers = params.get('buyers') || view.buyers || String(s.catalog.group.exampleBuyers.open);
    const glines = params.has('glines') ? params.get('glines') : (view.glines || '');
    const market = marketGroupOf(s, groupCode, glines) || marketGroupOf(s, s.catalog.group.mine, glines);
    const rest = params.get('cart') || view.cart || '';
    const page = groupBackOf(s, market, rest);
    const keep = {group: groupCode, buyers, glines: market.glines, cart: rest};
    return {
      tab: null,
      back: {route: OPEN, label: s.copy.shell.back, query: keep},
      heading: c.leaveTitle, main:
        `<p class="shop-intro">${esc(fill(c.leaveBody, {store: market.name}))}</p>` +
        `<p class="shop-intro">${esc(fill(c.leaveFineText, {fine: s.catalog.group.leaveFine}))}</p>` +
        `<div class="shop-actions">${button({label: c.leave, variant: 'primary', route: page.route,
          query: {...page.query, notice: 'groupLeft', leftgroup: groupCode, group: '', buyers: '', glines: ''}})}` +
        `${button({label: c.stay, variant: 'secondary', route: OPEN, query: keep})}</div>`,
    };
  },
});
