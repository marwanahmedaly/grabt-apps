// Your groups (flow 71, state s71.my-groups): the groups the customer started or joined (the example's own group, and those of this tab), each with its
// buyers, the price now, who charges and a link to the group. A group is not a cart line, so the cart only links here (from=cart) and the profile
// does too. Back returns to the cart when it was opened from there, else to the profile. Discover items is the one primary.
import {mountShop} from '../../components/shop.js';
import {button, esc} from '../../components/ui.js';
import {myGroupEntries, myGroupCardsHtml} from '../../components/shop-group.js';

const CART = 's68.cart';
const PROFILE = 's70.profile';
const DISCOVER = 's65.discover';

mountShop({
  defaultRoute: 's71.my-groups',
  build: ({params, s}) => {
    const c = s.copy.cart;
    const entries = myGroupEntries(s);
    const back = {route: params.get('from') === 'cart' ? CART : PROFILE, label: s.copy.shell.back};
    return {
      tab: null,
      back,
      heading: c.myGroupsTitle,
      main: `<p class="shop-intro">${esc(c.myGroupsText)}</p><h2 class="sr-only">${esc(c.myGroupsTitle)}</h2>` + myGroupCardsHtml(s, entries) +
        `<div class="shop-actions">${button({label: s.copy.checkout.discoverItems, variant: 'primary', route: DISCOVER})}</div>`,
    };
  },
});
