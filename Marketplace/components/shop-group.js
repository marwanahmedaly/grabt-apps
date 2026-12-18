// Group buying pieces (flow 71; owner, 26 Nov 2026: a group buys any items from one branch). A group belongs to a market (a branch). At checkout
// they choose Group buying or Single order; the system puts them into their market's open group (or starts one). The group's code is GRP- and the branch
// code (GRP-OLY). Each buyer's order is their own items from that market (glines=CODE:qty,...); each item keeps its own price steps, applied at the number of
// buyers in the group; delivery is free from the catalogue's number of buyers. The system charges everyone when the group closes. The pieces: the market group
// (marketGroupOf), the rules, the customer's items and price levels, the group's progress, the buyer's confirmation form, and the customer's group orders.
// Screen text is in fixtures/shop-copy.json (copy.group).
import {serviceFeeRate, serviceFeeFor} from './grabt-link.js';
import {shopIcon} from './icons.js';
import {esc, button, chip, fact, checkRow} from './ui.js';
import {fill} from './discount.js';
import {money} from './shop-money.js';
import {groupStepFor, scopeOf, myGroupsOf, sourceOf, cartLinesOf} from './shop-data.js';

const CHECKOUT_ROUTE = 's69.pickup';
const CART_ROUTE = 's68.cart';

const round2 = n => Math.round(n * 100) / 100;

// The group of a market, by its code (GRP-OLY), with the customer's own order lines in it (glines). Null when the code names no market with items that
// have group steps. lines = [{source, qty}], the customer's items from this market; thresholds = the buyer counts at which a price drops, across the
// market's items and baskets; top = the last of them.
export const groupCodeOfBranch = branch => 'GRP-' + branch;
export function marketGroupOf(s, code, linesText = '') {
  const text = String(code || '').trim().toUpperCase();
  if (!text.startsWith('GRP-')) return null;
  const branch = text.slice(4);
  const store = s.stores.get(branch);
  if (!store) return null;
  const sources = [...s.items, ...(s.baskets || [])].filter(x => x.branch === branch && x.groupSteps.length > 0);
  // The retailer's own branch is shared with their screens (components/market-data.js): it has a group even when nothing can be added to it now.
  const live = (s.catalog.group.live || {})[text] || null;
  if (sources.length === 0 && !live) return null;
  const found = [...new Set(sources.flatMap(x => x.groupSteps.map(st => st.buyers)))].sort((a, b) => a - b);
  const thresholds = found.length ? found : [1];
  const os = scopeOf(s, branch);
  const all = cartLinesOf(s, linesText).lines.map(l => ({source: sourceOf(s, l.code), qty: l.qty})).filter(l => l.source && l.source.branch === branch);
  // Items that cannot be bought in this group stay out of it.
  const lines = all.filter(l => l.source.groupSteps.length > 0), left = all.filter(l => !l.source.groupSteps.length);
  return {
    code: text, branch, os, name: os.brand || os.branch, inRange: store.inRange, thresholds, top: thresholds[thresholds.length - 1], live,
    lines, left, glines: lines.map(l => `${l.source.code}:${l.qty}`).join(','),
  };
}
// Two lists of items (CODE:qty,...) as one, an item in both added together.
export function mergeLines(...texts) {
  const out = new Map();
  for (const part of texts.join(',').split(',')) { const [code, qty] = part.split(':'); if (code && Number(qty) > 0) out.set(code, (out.get(code) || 0) + Number(qty)); }
  return [...out].map(([code, qty]) => `${code}:${qty}`).join(',');
}
// The time on the customer's phone, as the retailer's record keeps it.
export const clockOf = s => String(s.copy.shell.statusTime).padStart(5, '0');
// When the market's group closes: the open group's time, or the time a group started now would have.
export function closesAtOf(s, market) {
  const live = market && market.live;
  if (!live) return s.catalog.group.closesAt;
  if (live.closes) return live.closes;
  const t = new Date(Date.parse(`${s.today} ${clockOf(s)} UTC`) + s.catalog.group.windowHours * 3600000);
  return `${t.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()]}, ${String(t.getUTCHours()).padStart(2, '0')}:${String(t.getUTCMinutes()).padStart(2, '0')}`;
}
// The line that names what stays out of the group, or ''.
export const leftOutHtml = (s, market) => (market.left.length ? `<p class="field-help">${esc(fill(s.copy.group.leftOut, {items: market.left.map(l => l.source.product || l.source.title).join(', ')}))}</p>` : '');

// The price of one unit at a number of buyers: the highest step reached, or the item's own price when none is.
export const unitAt = (source, buyers) => {
  const st = groupStepFor(source, buyers);
  return st ? st.price : source.price;
};
// The next buyer count at which a price drops, or null at the top.
export const nextLevelOf = (market, buyers) => market.thresholds.find(t => t > buyers) ?? null;
// The number of buyers from which a group's delivery is free (the catalogue's; below it each buyer pays the store's delivery fee).
export const freeFromOf = s => s.catalog.group.freeDeliveryFrom;
// Whether the market delivers (group buyers get free delivery from freeFromOf buyers, and arrive within the hour).
export const groupDelivers = (s, market) => scopeOf(s, market.branch).branchDelivery.offered;
// The groups-at-this-market line: none yet, one, or N.
// The groups at a market now: the customer's own and the started ones that are its (one group for each market, by its code).
export const groupsAtCount = (s, market) => (Object.keys(s.catalog.group.buyers || {}).includes(market.code) || (market.live && market.live.member) ? 1 : 0);
export const groupsAtText = (s, market) => {
  const c = s.copy.group;
  const count = groupsAtCount(s, market);
  return count === 0 ? c.groupsBuyingNone : count === 1 ? fill(c.groupsAtOne, {store: market.name}) : fill(c.groupsAt, {count, store: market.name});
};

// What one buyer pays for their lines at a number of buyers: each unit at its price at that number, plus the market's delivery fee until delivery is free.
export function buyerAmountOf(s, market, lines, buyers = 1) {
  const os = scopeOf(s, market.branch);
  const goods = round2(lines.reduce((n, l) => n + unitAt(l.source, buyers) * l.qty, 0));
  const fee = buyers >= freeFromOf(s) || !os.branchDelivery.offered ? 0 : os.branchDelivery.fee;
  const service = round2(serviceFeeFor(goods, 'SA'));
  return {goods, fee, service, total: round2(goods + fee + service)};
}

// Where a group's screens go back to: the market's checkout (with the customer's lines back in the cart), or the cart.
export function groupBackOf(s, market, restCart = '') {
  const merged = [market.glines, restCart].filter(Boolean).join(',');
  return market.glines
    ? {route: CHECKOUT_ROUTE, query: {store: market.branch, how: 'group', modes: `${market.branch}:delivery`, cart: merged}}
    : {route: CART_ROUTE, query: restCart ? {cart: restCart} : {}};
}
export const backToCheckoutText = (s, market) => (market.glines ? s.copy.group.backToCheckout : s.copy.group.backToCartGroup);

// The group's minimum order (23 Nov 2026): the buyers' goods add up to the catalogue's minimum (an example amount so far for each market's group, plus the
// customer's own goods). remaining is what is still to add; the group is complete when it is 0.
export function minOrderOf(s, market, ownGoods = 0) {
  const g = s.catalog.group;
  const soFar = (g.amounts || {})[market.code] || 0;
  const total = round2(soFar + ownGoods);
  const remaining = Math.max(0, round2(g.minOrder - total));
  return {min: g.minOrder, soFar, total, remaining, reached: remaining === 0};
}
// The minimum as a line with a bar: "Group minimum SAR 100.00 · SAR 20.00 to go", and the time the group has to fill.
export function minBlockHtml(s, market, ownGoods = 0) {
  const c = s.copy.group;
  const m = minOrderOf(s, market, ownGoods);
  const text = m.reached ? fill(c.minReached, {min: money(m.min)}) : fill(c.minLine, {min: money(m.min), left: money(m.remaining)});
  return `<div class="group-min"><progress class="group-progress" max="${m.min}" value="${Math.min(m.total, m.min)}" aria-label="${esc(text)}"></progress>` +
    `<p class="shop-intro">${m.reached ? esc(text) : esc(text).replace(esc(money(m.remaining)), `<strong>${esc(money(m.remaining))}</strong>`)}</p><p class="product-meta">${esc(fill(c.windowLine, {hours: s.catalog.group.windowHours}))}</p></div>`;
}
// The link a creator shares (an example address; the prototype sends nothing).
export const shortLinkOf = code => 'grabt.app/g/' + code;

// The group's rules, as a checklist (the checkout card) and with the lines about the fee (the start and join screens).
function ruleTexts(s, market) {
  const c = s.copy.group;
  // The three that matter before choosing come first (the card shows them); the minimum and the time to fill are also shown with their bar above.
  return [c.ruleStore, fill(c.ruleRange, {km: s.catalog.group.rangeKm}), fill(c.ruleFine, {fine: s.catalog.group.leaveFine}), ...(groupDelivers(s, market) ? [c.ruleHour] : []),
    fill(c.ruleMin, {min: money(s.catalog.group.minOrder)}), fill(c.ruleWindow, {hours: s.catalog.group.windowHours})];  // the retailer's Store tab sets these for their own branch
}
// The checklist on the checkout card: the first three rules show, the rest sit behind "More rules" (a native disclosure), so the card is shorter (23 Nov 2026).
export function groupRuleListHtml(s, market, {show = 3, compact = false} = {}) {
  // compact: the minimum and the time to fill are shown with their bar, so the checklist leaves them out.
  const rows = ruleTexts(s, market).filter((r, i, all) => !compact || i < all.length - 2).map(r => `<li>${shopIcon('check')}<span>${esc(r)}</span></li>`);
  const list = items => `<ul class="choice-rules">${items.join('')}</ul>`;
  if (rows.length <= show) return list(rows);
  return list(rows.slice(0, show)) + `<details class="choice-more"><summary>${esc(s.copy.group.moreRules)}</summary>${list(rows.slice(show))}</details>`;
}
export function groupRulesHtml(s, market) {
  const c = s.copy.group;
  return `<div class="group-rules"><ul class="group-rule-list">${ruleTexts(s, market).map(r => `<li>${shopIcon('check')}<span>${esc(r)}</span></li>`).join('')}</ul>` +
    `<p class="product-meta">${esc(c.ruleExempt)}</p><p class="product-meta">${esc(c.ruleLone)}</p></div>`;
}

// The customer's items in the group, each with its price now (at the buyers so far) and the price at the next level.
export function groupItemsHtml(s, market, lines, buyers) {
  const c = s.copy.group;
  const next = nextLevelOf(market, buyers);
  return `<ul class="group-lines">` + lines.map(l => {
    const name = l.source.product || l.source.title;
    const now = unitAt(l.source, buyers);
    const later = next === null ? null : groupStepFor(l.source, next);
    return `<li class="group-line"><p class="product-name">${esc(fill(c.itemLine, {qty: l.qty, item: name}))}</p>` +
      `<p class="product-meta">${esc(fill(c.priceNowLine, {price: money(now)}))}</p>` +
      (later && later.price < now ? `<p class="product-meta">${esc(fill(c.priceNextLine, {price: money(later.price), buyers: next}))}</p>` : '') + `</li>`;
  }).join('') + `</ul>`;
}

// The price levels of the group: each buyer count at which prices drop, with whether the group has reached it or it is next. A closed group has no next level.
export function levelsListHtml(s, market, buyers, {closed = false} = {}) {
  const c = s.copy.group;
  const next = closed ? null : nextLevelOf(market, buyers);
  return `<p class="product-meta">${esc(c.levelNote)}</p><ol class="group-steps">` + market.thresholds.map(n => {
    const reached = n <= buyers;
    return `<li class="group-step"><div class="group-step-text"><p class="group-step-label">${esc(fill(c.levelLabel, {buyers: n}))}</p></div>` +
      `${reached ? chip('success', c.stepReached) : n === next ? chip('neutral', c.stepNext) : ''}</li>`;
  }).join('') + `</ol>`;
}

// The buyers of a market's group now: the catalogue's count for it (the example's started groups), or none.
export function buyersOf(s, market) {
  return (s.catalog.group.buyers || {})[market.code] ?? 0;
}

// The buyer's own part in a group, from the URL (or the state's view): the delivery address and whether they agreed to the fee and the charge (agree=1).
export function buyerOf(params, view = {}) {
  const address = params.has('address') ? params.get('address') : (view.address || '');
  const agreed = (params.has('agree') ? params.get('agree') : (view.agree || '')) === '1';
  return {address, agreed};
}

// The buyer's form (the start screen and the join details screen): the delivery address (a group is for delivery only), when delivery is free, the fee for
// leaving, and the agreement to the fee and to the charge from the saved payment. Every control writes its parameter, so the screen is a URL state.
export function buyerFormHtml(s, b) {
  const c = s.copy.group;
  return `<section class="shop-section" aria-labelledby="form-h"><h2 class="shop-h2" id="form-h">${esc(c.formTitle)}</h2>` +
    `<dl class="shop-facts">${fact(c.deliverTo, b.address || s.address.text)}</dl><p class="field-help">${esc(fill(c.deliveryFreeHelp, {from: freeFromOf(s)}))}</p>` +
    `<h3 class="shop-h3">${esc(c.termsTitle)}</h3>` +
    `<ul class="group-terms"><li>${esc(c.termsCharge)}</li><li>${esc(fill(c.fineText, {fine: s.catalog.group.leaveFine}))}</li></ul>` +
    checkRow({label: c.agreeLabel, checked: b.agreed, set: b.agreed ? 'agree=' : 'agree=1', key: 'agree'}) + `</section>`;
}

// The customer's group orders: the one at the retailer's own branch (while they are in its open group) and the other groups joined in this tab, each with its
// market. A group order is not a cart line (the system charges every buyer when the group closes), so the cart only links here.
export function myGroupEntries(s) {
  const live = s.catalog.group.live || {};
  return [{group: s.catalog.group.mine, glines: s.catalog.group.mineLines, buyers: (s.catalog.group.buyers || {})[s.catalog.group.mine]}, ...myGroupsOf()]
    .filter((m, i, all) => all.findIndex(x => x.group === m.group) === i)
    .filter(m => !live[m.group] || live[m.group].member)
    .map(m => (live[m.group] ? {...m, glines: live[m.group].lines, buyers: ((s.catalog.group.buyers || {})[m.group] || 0) + 1} : m))
    .map(m => ({...m, market: marketGroupOf(s, m.group, m.glines)}))
    .filter(m => m.market);
}

// One card for each group order: its market, buyers against the top level, when it is charged, and a link to the order.
export function myGroupCardsHtml(s, entries) {
  const c = s.copy.cart;
  const g = s.copy.group;
  return `<div class="group-list">` + entries.map(m => {
    const buyers = m.buyers || buyersOf(s, m.market);
    return `<article class="group-card"><div class="group-card-text">` +
      `<h3 class="product-name">${esc(m.market.name)}</h3>` +
      `<p class="product-meta">${esc(fill(g.progressLabel, {count: buyers, top: m.market.top}))}</p>` +
      `<p class="product-meta">${esc(c.groupMember)}</p></div>` +
      button({label: c.groupOpenLabel, variant: 'secondary', route: 's71.group-open', query: {group: m.group, buyers, glines: m.glines}, aria: fill(c.groupOpen, {group: m.group})}) +
      `</article>`;
  }).join('') + `</div>`;
}

// How long until the group closes, from the example clock (the example's today and the status row's time): "1 day 8 h", or "5 h 20 min" in the last day.
// A deterministic text, not a timer: it changes with the state, not with time. Empty when the closing time does not read.
export function closesInOf(s, market = null) {
  const closes = String(closesAtOf(s, market)).match(/^(\d{1,2} \w{3}), (\d{2}):(\d{2})$/);
  const now = String(s.copy.shell.statusTime).match(/^(\d{1,2}):(\d{2})$/);
  if (!closes || !now) return '';
  const end = Date.parse(`${closes[1]} ${String(s.today).slice(-4)}`) + (Number(closes[2]) * 60 + Number(closes[3])) * 60000;
  const from = Date.parse(s.today) + (Number(now[1]) * 60 + Number(now[2])) * 60000;
  const minutes = Math.round((end - from) / 60000);
  if (minutes <= 0) return '';
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  return days > 0 ? `${days} ${days === 1 ? 'day' : 'days'} ${hours} h` : `${hours} h ${minutes % 60} min`;
}

export function progressHtml(s, market, buyers, status) {
  const c = s.copy.group;
  const top = market.top;
  const next = nextLevelOf(market, buyers);
  const statusChip = status === 'expired' ? chip('warning', c.statusClosed)
    : status === 'reached' ? chip('success', c.statusReached) : chip('neutral', c.statusOpen);
  let line;
  if (status === 'expired') line = fill(c.closedTextMarket, {closes: closesAtOf(s, market)});
  else if (next !== null) line = next - buyers === 1 ? c.moreToReachMarketOne : fill(c.moreToReachMarket, {count: next - buyers});
  else line = c.topReachedMarket;
  const closesIn = status === 'expired' ? '' : closesInOf(s, market);
  return `<div class="group-status">${statusChip}</div>` +
    `<p class="shop-intro"><strong>${esc(buyers === 1 ? c.buyerOne : fill(c.buyerMany, {count: buyers}))}</strong>. ${esc(line)}</p>` +
    (closesIn ? `<p class="product-meta">${esc(fill(c.closesIn, {time: closesIn, closes: closesAtOf(s, market)}))}</p>` : '');
}

// ---- The simpler flow (owner, 17 Dec 2026, R55): one closing time, one number of neighbours, one saving figure.
// The closing time as shown on every group screen: the retailer's window from the first buyer, or earlier when the group is full.
export const closeTimeOf = (s, market) => closesAtOf(s, market);
// What one buyer saves at a number of buyers: the items against their own price, and the delivery fee when delivery is free.
export function groupSavingOf(s, market, lines, buyers) {
  const os = scopeOf(s, market.branch);
  const items = round2(lines.reduce((n, l) => n + Math.max(0, l.source.price - unitAt(l.source, buyers)) * l.qty, 0));
  const fee = buyers >= freeFromOf(s) && os.branchDelivery.offered && !s.firstOrder ? os.branchDelivery.fee : 0;
  return {items, fee, total: round2(items + fee), free: buyers >= freeFromOf(s)};
}
// The one bar: neighbours in against the next goal (the next price level, or the top once reached), with one line on what the next neighbour does.
export function groupBarHtml(s, market, buyers) {
  const c = s.copy.group;
  const next = nextLevelOf(market, buyers);
  const goal = next ?? Math.max(buyers, market.top);
  const text = fill(c.gjBar, {count: buyers, goal});
  const more = next === null ? c.gjFull : next - buyers === 1 ? (buyers + 1 === freeFromOf(s) ? c.gjMoreFreeOne : c.gjMoreOne) : fill(c.gjMoreMany, {n: next - buyers});
  return `<progress class="group-progress" max="${goal}" value="${Math.min(buyers, goal)}" aria-label="${esc(text)}"></progress>` +
    `<p class="choice-meta">${esc(text)} · ${esc(more)}</p>`;
}
