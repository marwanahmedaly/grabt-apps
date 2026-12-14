// Your group order (flow 71, states s71.group-open, s71.group-reached, s71.group-expired and s71.group-joined): the market's group the customer is in. The system runs it:
// the customer sees the market, the buyers against the top level, how many more buyers lower the prices, when it closes, their items at their prices now, and the price
// levels. The customer is charged from their saved payment when the group closes. When they have just confirmed (joined=1) the group is saved in this tab and the screen
// says so. A closed group has no group price, so the items are at the approved price. The primary is Back to cart while other markets are in the cart, otherwise Back to
// Discover; Leave group (secondary, with the fee warning) is there while the group is open.
import {mountShop, splitActionsHtml} from '../../components/shop.js';
import {button, esc, notice, emptyBlock} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {saveMyGroup, saveSessionEvent} from '../../components/shop-data.js';
import {progressHtml, levelsListHtml, marketGroupOf, groupItemsHtml, buyersOf, buyerAmountOf, minBlockHtml, clockOf} from '../../components/shop-group.js';
import {bridgeJoin} from '../../components/market-data.js';

const LEAVE = 's71.group-leave';
const CART = 's68.cart';
const DISCOVER = 's65.discover';

mountShop({
  defaultRoute: 's71.group-open',
  build: ({params, s, view}) => {
    const c = s.copy.group;
    const groupCode = (params.get('group') || view.group || s.catalog.group.mine).toUpperCase();
    const joined = (params.get('joined') || view.joined) === '1';
    const rest = params.get('cart') || view.cart || '';
    // The retailer's own branch: the open group is the shared record, so what it holds now is shown (the example states "reached" and "closed" stay examples).
    const shared = (s.catalog.group.live || {})[groupCode];
    const live = shared && !joined && !['reached', 'expired'].includes(view.status) ? shared : null;
    const glines = live ? live.lines : params.has('glines') ? params.get('glines') : (view.glines || '');
    const market = marketGroupOf(s, groupCode, glines) || marketGroupOf(s, s.catalog.group.mine, glines);
    if (live && !live.member) {
      return {tab: null, back: {route: DISCOVER, label: s.copy.shell.back}, heading: c.joinedTitle,
        main: emptyBlock({title: c.notInTitle, text: c.notInText, action: `<div class="shop-actions">${button({label: s.copy.checkout.backToDiscover, variant: 'primary', route: DISCOVER})}</div>`})};
    }
    const buyers = live ? buyersOf(s, market) + 1 : Number(params.get('buyers') || view.buyers) || buyersOf(s, market) || s.catalog.group.exampleBuyers.open;
    // Joining is kept once: the group is in the cart's list, the retailer sees the member and their items, and the join is a notification.
    if (joined) {
      const token = params.get('join') || '';
      saveMyGroup(market.code, market.glines, buyers);
      if (shared) bridgeJoin(market.glines, {address: params.get('address') || s.address.text, phone: params.get('phone') || s.account.customer.phone || '', token, time: clockOf(s)});
      saveSessionEvent({id: `grp:${market.code}:joined${token ? `:${token}` : ''}`, kind: 'group-joined', group: market.code, buyers, glines: market.glines});
    }
    // Reaching the top level makes the group reached, whatever the state said; a closed group stays closed.
    const status = view.status === 'expired' ? 'expired' : buyers >= market.top ? 'reached' : 'open';
    const mine = {group: market.code, buyers, glines: market.glines, cart: rest};
    // The orange button is a real next step only: the other markets' cart, or finding items once the group has closed. The arrow at the top goes back.
    const primary = rest ? button({label: c.backToCartGroup, variant: 'primary', route: CART, query: {cart: rest}}) : '';
    const actions = status === 'expired' ? (primary || button({label: s.copy.checkout.backToDiscover, variant: 'primary', route: DISCOVER}))
      : primary + button({label: c.leave, variant: 'secondary', route: LEAVE, query: mine});
    const items = market.lines.length > 0
      ? `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(c.yourItems)}</h2>${groupItemsHtml(s, market, market.lines, status === 'expired' ? 1 : buyers)}</section>` : '';
    return {
      tab: null,
      back: {route: rest ? CART : DISCOVER, label: s.copy.shell.back, query: rest ? {cart: rest} : {}},
      heading: c.joinedTitle, main:
        `<h2 class="shop-h2">${esc(market.name)}</h2>` +
        (joined ? notice({title: c.groupJoinedConfirm, text: fill(buyers - 1 === 0 ? c.joinedNew : c.joinedText, {store: market.name}), tone: 'success'}) : '') +
        `<div class="summary-card">` + progressHtml(s, market, buyers, status) + (status === 'expired' ? '' : minBlockHtml(s, market, market.lines.length > 0 ? buyerAmountOf(s, market, market.lines, buyers).goods : 0)) + `</div>` +
        items +
        `<section class="shop-section" aria-labelledby="steps-h"><h2 class="shop-h2" id="steps-h">${esc(c.levelsTitle)}</h2>` +
        levelsListHtml(s, market, buyers, {closed: status === 'expired'}) + `</section>` +
        splitActionsHtml(actions, status === 'expired' ? '' : `<p class="field-help">${esc(fill(c.memberNote, {fine: s.catalog.group.leaveFine}))}</p>`),
    };
  },
});
