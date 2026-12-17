// Join the group (R55, 17 Dec 2026): ONE screen for joining an open group and for starting one (the system starts a group when none is open). The items at
// today's price, the total, the payment method chosen here, three rules (when you pay, what leaving costs, what happens when it is not full) and one button.
// Used by group-confirm.js (s71.group-confirm, s71.group-confirm-new) and group-start.js (s71.group-start), which now show the same screen.
import {button, esc, fact, footerPrimary} from './ui.js';
import {fill} from './discount.js';
import {money} from './shop-money.js';
import {sourceOf} from './shop-data.js';
import {methodOf, methodFor, methodOptionsHtml} from './shop-checkout.js';
import {marketGroupOf, groupCodeOfBranch, buyerOf, groupBackOf, buyersOf, buyerAmountOf, mergeLines, closeTimeOf, leftOutHtml, unitAt, groupBarHtml} from './shop-group.js';

const OPEN = 's71.group-open';

export function buildJoin({params, s, view}) {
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
  const soFar = buyersOf(s, market);
  const buyers = soFar + 1;
  const noItems = market.lines.length === 0;
  const amount = buyerAmountOf(s, market, whole.lines, buyers);
  const method = methodOf(s, params.get('method') || view.method || '', 'delivery');
  const closes = closeTimeOf(s, market);
  const address = b.address || s.address.text;
  const rows = whole.lines.map(l => fact(fill(c.itemLine, {qty: l.qty, item: l.source.product || l.source.title}), money(unitAt(l.source, buyers) * l.qty))).join('');
  const go = noItems ? footerPrimary(button({label: c.joinBtn, variant: 'primary', disabled: true}), fill(c.noItemsToGroup, {store: market.name}))
    : button({label: c.joinBtn, variant: 'primary', route: OPEN, query: {group: market.code, buyers, glines: whole.glines, joined: 1, join: market.live ? market.live.token : '', cart: rest, address, phone, method: method.id}});
  return {
    tab: null,
    back: {route: back.route, label: s.copy.shell.back, query: back.query},
    heading: c.confirmHead, main:
      `<p class="shop-intro">${esc(fill(c.confirmStore, {store: market.name, closes}))}</p>` +
      `<section class="shop-section" aria-labelledby="items-h"><h2 class="shop-h2" id="items-h">${esc(c.yourItems)}</h2><dl class="shop-facts">${rows}` +
      `${fact(c.totalToday, money(amount.total))}${fact(c.deliverTo, address)}</dl>${leftOutHtml(s, market)}</section>` +
      (soFar > 0 ? `<section class="shop-section">${groupBarHtml(s, market, soFar)}</section>` : '') +
      `<section class="shop-section" aria-labelledby="pay-h"><h2 class="shop-h2" id="pay-h">${esc(c.payWith)}</h2>` +
      methodOptionsHtml(s.copy, s.account.methods.map(m => methodFor(m, 'delivery')), method.id) + `</section>` +
      `<ul class="group-terms"><li>${esc(c.ruleCharge)}</li><li>${esc(fill(c.ruleLeaveOne, {fine: money(s.catalog.group.leaveFine)}))}</li><li>${esc(fill(c.ruleNotFull, {closes}))}</li></ul>` +
      `<div class="shop-actions is-foot">${go}</div>`,
  };
}
