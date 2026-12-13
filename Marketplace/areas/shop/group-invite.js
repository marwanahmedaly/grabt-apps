// Group invite (flow 71, state s71.group-invite; 23 Nov 2026): the creator's group is started. The group link to share (an example address; the prototype sends
// nothing), Copy link (the one primary), the minimum and the time to fill, and Go to group. The system also tells the people in range by a notification, so there is no
// "invite neighbours" button. The customer's items stay in the group order (glines).
import {mountShop} from '../../components/shop.js';
import {button, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {saveMyGroup} from '../../components/shop-data.js';
import {marketGroupOf, groupCodeOfBranch, shortLinkOf, minBlockHtml, buyerAmountOf, clockOf} from '../../components/shop-group.js';
import {bridgeJoin} from '../../components/market-data.js';

const START = 's71.group-start';
const OPEN = 's71.group-open';

mountShop({
  defaultRoute: 's71.group-invite',
  build: ({params, s, view}) => {
    const c = s.copy.group;
    const glines = params.has('glines') ? params.get('glines') : (view.glines || '');
    const code = (params.get('group') || view.group || '').toUpperCase();
    const market = marketGroupOf(s, code, glines) || marketGroupOf(s, groupCodeOfBranch('OLY'), glines);
    const rest = params.get('cart') || view.cart || '';
    saveMyGroup(market.code, market.glines, 1);
    // Starting the retailer's own branch group records it on their side (only when this screen follows the start form, which gives the address).
    if (market.live && params.get('address')) bridgeJoin(market.glines, {address: params.get('address'), phone: params.get('phone') || '', token: params.get('join') || '', time: clockOf(s)});
    const own = market.lines.length > 0 ? buyerAmountOf(s, market, market.lines, 1).goods : 0;
    const link = shortLinkOf(market.code);
    return {
      tab: null,
      back: {route: START, label: s.copy.shell.back, query: {glines: market.glines, cart: rest}},
      heading: c.inviteTitle, main:
        `<p class="shop-intro">${esc(c.inviteText2)}</p>` +
        `<section class="shop-section" aria-labelledby="link-h"><h2 class="shop-h2" id="link-h">${esc(c.linkLabel)}</h2><p class="shop-link" id="group-link">${esc(link)}</p>` +
        `<p class="field-help" id="link-status" role="status" data-copied="${esc(c.linkCopied)}"></p></section>` +
        `<section class="shop-section" aria-labelledby="min-h"><h2 class="shop-h2" id="min-h">${esc(c.minTitle)}</h2>${minBlockHtml(s, market, own)}` +
        `<p class="field-help">${esc(fill(c.inviteFree2, {from: s.catalog.group.freeDeliveryFrom}))}</p></section>` +
        `<div class="shop-actions">${button({label: c.linkCopy, variant: 'primary', id: 'copy-link'})}` +
        `${button({label: c.goToGroup, variant: 'secondary', route: OPEN, query: {group: market.code, buyers: 1, glines: market.glines, cart: rest}})}</div>`,
    };
  },
  afterDraw: () => {
    const b = document.getElementById('copy-link');
    if (!b) return;
    b.addEventListener('click', () => {
      try { navigator.clipboard.writeText(document.getElementById('group-link').textContent).catch(() => {}); } catch (e) { /* the link is shown as text */ }
      const status = document.getElementById('link-status');
      status.textContent = status.dataset.copied;
    });
  },
});
