// The Marketplace tab bar (plan reports/offers-in-marketplace-plan-20261126.md, step 2). The area spans two pages: At risk and Offers are drawn by
// areas/offers, the other tabs by areas/market. A tab of the page now showing changes the address in place (data-set); a tab of the other page opens its route.
import {esc, notice} from './ui.js';
import {grabtSuspended} from './grabt-link.js';
import {pageHead, moreMenu} from './retail-parts.js';
import * as O from './offers-data.js';
import * as X from './market-ops.js';
import {loadMarket, basketPhase, basketBlock, openRound, dayOf} from './market-store.js';
import {loadSales} from './sales-data.js';
import {marketReports} from './market-feedback.js';
import {mayOpen} from './access.js';

const OWN = {'at-risk': 'f4.view-expiry-queue', offers: 'f8.open-active'};
// Store comes first and is where Marketplace opens: the results and the store's setup (owner, 26 Nov 2026).
export const AREA_TABS = [{value: 'store', label: 'Store'}, {value: 'at-risk', label: 'At risk'}, {value: 'offers', label: 'Offers'}, {value: 'groups', label: 'Groups'}, {value: 'feedback', label: 'Feedback'}, {value: 'money', label: 'Money'}];

// Each count is the work waiting on that tab. The caller has already given market-feedback the shop's example orders.
function countsOf(demo, offers) {
  const M = loadMarket(), S = loadSales(), wk = X.workOf(M, S, demo, offers);
  // A live basket customers cannot see waits on Offers with the offers that need someone.
  const blocked = M.baskets.filter(b => basketPhase(b) === 'live' && basketBlock(M, b, demo, offers)).length;
  return {
    'at-risk': O.expiryRows(demo, offers).filter(r => ['expired', 'soon', 'missing'].includes(r.group) && !r.offer).length,
    offers: offers.offers.filter(o => ['pending', 'returned', 'paused', 'over'].includes(O.stateOf(o, demo))).length + blocked,
    groups: openRound(M) ? 1 : 0,
    store: X.healthOf(M, S, demo, offers).length,
    feedback: marketReports(S).filter(r => r.status === 'open').length,
  };
}

// Shown while Grabt has suspended the business: only Grabt lifts it, so there is no button.
export function grabtNotice() {
  const s = grabtSuspended();
  return s ? notice({title: 'Grabt suspended your store', text: `${s.reason.replace(/[.!?]+$/, '')}. Customers cannot order. Finish the orders already placed. To ask for your store to be opened again, contact Grabt support.`, tone: 'danger'}) : '';
}

// The title every Marketplace tab shares, with whether customers can order now under it (the approved Store sample): at most one orange
// button (main) and the three dots (dots: the other actions of the tab).
export function marketHead(ctx, {main = '', dots = []} = {}) {
  const closes = loadMarket().store.hours[dayOf(O.TODAY_ISO)[0]];
  const held = grabtSuspended();
  const [tone, text] = held ? ['warning', 'Suspended by Grabt: customers cannot order'] : O.marketOf(ctx.O).paused ? ['warning', 'Paused: customers cannot order'] : closes ? ['success', `Open until ${closes[1]} at ${ctx.branch}`] : ['neutral', `Closed today at ${ctx.branch}`];
  return pageHead({title: 'Marketplace', leadHtml: `<span class="mk-state is-${tone}"><i aria-hidden="true"></i>${esc(text)}</span>`, mainHtml: main, menuHtml: moreMenu('page-more', 'Marketplace actions', dots)}) + grabtNotice();
}

export function marketTabs(demo, offers, active) {
  const counts = countsOf(demo, offers), here = OWN[active] ? Object.keys(OWN) : AREA_TABS.map(t => t.value).filter(v => !OWN[v]);
  const go = t => {
    if (t.value === active) return `data-set="page=&q="`;
    if (OWN[t.value]) return `data-route-to="${OWN[t.value]}"`;
    return here.includes(t.value) ? `data-set="tab=${t.value}&page=&q="` : `data-route-to="f64.listings" data-query="tab=${t.value}"`;
  };
  // Only the tabs the signed-in role may open.
  const mine = AREA_TABS.filter(t => mayOpen(OWN[t.value] || 'f64.listings', {tab: t.value}));
  return `<div id="sections"><div class="tablist" role="tablist" aria-label="Marketplace">${mine.map(t => `<button class="tab${t.value === active ? ' is-active' : ''}" type="button" role="tab" aria-selected="${t.value === active}" data-tab="${t.value}" ${go(t)}>${esc(t.label)}${counts[t.value] ? `<span class="tab-count" aria-hidden="true">${counts[t.value]}</span><span class="sr-only"> (${counts[t.value]})</span>` : ''}</button>`).join('')}</div></div>`;
}
