// The Marketplace screens that let the retailer run the shop (owner, 26 Nov 2026; plan PLAN-marketplace-retailer-20261126.md): the orders queue, groups, baskets,
// promotion codes, the Store tab (results and setup), the money. market.js draws the tabs and calls these; every action is a route in flow 64.
// Design system (samples system/look/ store, inventory, putaway, batch, product): tables at the full width with search and filters, the name
// opens the thing, other actions behind the three dots, records with their facts, forms in the approved form pattern.
import {grabtDrives, grabtRates} from '../../components/grabt-link.js';
import {mayOpen} from '../../components/access.js';
import {esc, button, chip, dropdown, formField, table as uiTable, emptyBlock, notice} from '../../components/ui.js';
import {by, card, facts, editable, goTo, dateInput} from '../team/team-frame.js';
import {pageHead, moreMenu, nameCell, figures, part, wide, workList, ask} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, textCell, numCell, statusCell, actCell, menuCell, factsPanel, recordHead, recordPage} from '../../components/list-parts.js';
import * as O from '../../components/offers-data.js';
import {loadSales, orderStage, dayIso, TODAY_ISO, saleableUnits, isMarketOrder, isDelivery, deliveryLate, deliveryDue, marketPayText, marketPayOf, handoverTotal, payOf} from '../../components/sales-data.js';
import {marketOrders, groupCodeOf, orderSourceOf, shopOrderIdOf, buyerOf, shopCodeOf, inventoryCodeOf, hiddenReason} from '../../components/market-data.js';
import * as K from '../../components/market-store.js';
import {belowCost} from '../../components/vat.js';
import * as X from '../../components/market-ops.js';
import {ratingOfBatch} from '../../components/market-feedback.js';
import {shopIcon} from '../../components/icons.js';
import {hereName} from '../../components/place.js';
import {sees, addressText, acts} from '../../components/access.js';
import {paidSince} from '../../components/settings-data.js';

const table = o => uiTable({...o, labelled: true});
const {money, showDate} = O;
const val = (params, key, d = '') => (params.has(key) ? params.get(key) : d);
const n1 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sub = t => `<div class="sub">${esc(t)}</div>`;
const may = ctx => K.mayRun(ctx.T, by());
// A group order the shop app does not show: a member other than the shop's own customer.
const silent = o => !!groupCodeOf(o) && !shopOrderIdOf(o);

/* ---------- the pages of this area ---------- */
// The one link back from a record or form page, named after the tab it came from.
export const BACK = {store: {label: 'Store', route: 'f64.listings', query: {tab: 'store'}}, offers: {label: 'Offers', route: 'f8.open-active'}, results: {label: 'Results', route: 'f8.open-active', query: {view: 'results'}}, baskets: {label: 'Offers', route: 'f8.open-active', query: {type: 'baskets'}},
  orders: {label: 'Orders', route: 'f62.orders'}, groups: {label: 'Groups', route: 'f64.listings', query: {tab: 'groups'}}, feedback: {label: 'Feedback', route: 'f64.listings', query: {tab: 'feedback'}}, risk: {label: 'At risk', route: 'f4.view-expiry-queue'}};
const backButton = (back, label = `Back to ${back.label}`) => button({label, variant: 'secondary', route: back.route, query: back.query});
// A record or step that is not there, or not for this role: say so, and where it is opened from.
export const blockedPage = ({back, title, head, text}) => recordPage(pageHead({back, title: head || title}), emptyBlock({title, text, action: backButton(back), lead: 'search'}));
export const missingPage = ({back, title, text = `Open it from ${back.label}.`}) => blockedPage({back, title, text});
const noRight = (back, title) => blockedPage({back, head: title, title: 'You cannot change this', text: 'Ask someone who runs the marketplace.'});
// A form: its title and the link back, one message, the parts, then Cancel and the main button.
export const formPage = ({back, title, lead = '', message = '', body, cancel, save}) => pageHead({back, title, lead}) + message + `<div class="stack">${body}</div><div class="form-footer">${cancel}${save}</div>`;
// Nothing matches the search and filters of a tab of this page.
export const noRows = (tab, route = 'f64.listings') => ({title: 'Nothing matches', text: 'Try another word, or clear the search and filters.', action: button({label: 'Clear search and filters', variant: 'secondary', route, query: tab ? {tab} : {}}), lead: 'search'});
export const photoOf = (ctx, code) => (ctx.products || []).find(p => p.code === code)?.image || '';

const dd = (id, label, param, value, options, extra = {}) => dropdown({id, label, param, value, options, fullWidth: true, ...extra});
const liveItems = ctx => ctx.O.offers.filter(o => O.isLive(o, ctx.demo)).map(offer => ({code: shopCodeOf(offer.batch), offer}));
const itemOptions = (ctx, placeholder) => [...(placeholder ? [{value: '', label: placeholder}] : []), ...liveItems(ctx).map(x => ({value: x.code, label: `${x.offer.product} · ${x.code}`}))];
const windowOptions = ctx => ctx.M.windows.filter(w => w.active).map(w => ({value: w.id, label: K.windowLabel(w)}));
const rateOptions = (min = 0) => K.PRESETS.filter(r => r > min).map(r => ({value: String(r), label: `${r}% off`}));
const meter = (n, cap, off) => `<div class="mk-meter ${off ? 'is-off' : n >= cap ? 'is-full' : n / cap >= 0.75 ? 'is-warm' : ''}" role="img" aria-label="${n} of ${cap} orders"><i style="width:${off ? 100 : Math.min(100, Math.round(n * 100 / Math.max(1, cap)))}%"></i></div>`;
// The windows an order can be collected in: name and hours, how full each is, and its menu.
const SEEDED = ['morning', 'midday', 'afternoon', 'evening'];
const winRows = (M, S, manage = false, list = M.windows) => `<ul class="store-windows">${list.map(w => { const n = X.windowLoadOf(S, w.id), full = w.active && n >= w.capacity, own = !SEEDED.includes(w.id);
  const count = !w.active ? chip('neutral', 'Off') : full ? chip('danger', 'Full') : `<span>${n} of ${w.capacity}</span>`;
  const menu = manage ? moreMenu(`win-${w.id}`, `Actions for ${w.label}`, [{label: 'Edit window', icon: 'pencil', route: 'f64.window-edit', query: {w: w.id}}, own ? {label: 'Remove window', icon: 'trash', open: `remove-${w.id}`, danger: true} : null]) : '';
  const confirm = manage && own ? ask({id: `remove-${w.id}`, title: `Remove ${w.label}?`, danger: true, text: 'Customers can no longer choose this pickup window.', yes: {label: 'Remove window', route: 'f64.window-remove', query: {w: w.id, run: '1'}}, no: 'Keep window'}) : '';
  return `<li class="mk-win${w.active ? '' : ' is-off'}"><div class="store-what"><span class="name">${esc(w.label)}</span>${sub(`${w.from} to ${w.to}`)}</div>${meter(n, w.capacity, !w.active)}<span class="store-count">${count}</span>${menu}${confirm}</li>`; }).join('')}</ul>`;
const itemName = (ctx, code, offer) => (offer && offer.product) || (O.batchOf(ctx.demo, inventoryCodeOf(code)) || {}).product || code;
// Groups and codes are worked on from their offer's page, baskets from the Offers list.
const offerFor = (ctx, code) => ctx.O.offers.find(o => o.batch === inventoryCodeOf(code) && ['approved', 'pending', 'returned'].includes(o.status)) || ctx.O.offers.find(o => o.batch === inventoryCodeOf(code)) || null;
const offerBack = (ctx, code) => { const o = offerFor(ctx, code); return o ? {label: `Offer ${o.id}`, route: 'f8.discount-detail', query: {offer: o.id}} : BACK.offers; };
const offerCancel = (ctx, code) => { const b = offerBack(ctx, code); return button({label: 'Cancel', variant: 'secondary', route: b.route, query: b.query}); };
const gone = (title, text = 'Open it from Offers.') => missingPage({back: BACK.offers, title, text});
const cancelTo = back => button({label: 'Cancel', variant: 'secondary', route: back.route, query: back.query});

// The one orange button of each tab, and the other actions behind the three dots.
export function headerAction(ctx, tab, f) {
  const can = may(ctx), serve = K.mayServe(ctx.T, by()), P = (label, route, lead, query = {}) => button({label, variant: 'primary', route, query, lead});
  if (tab === 'groups') return {dots: can ? [{label: 'Edit group rules', icon: 'pencil', route: 'f64.store-edit', query: {from: 'groups'}}] : []};
  if (tab === 'store') {
    if (!can) return {};
    // Pausing is rare, so it waits behind the three dots; opening again is the one thing to do while paused.
    return O.marketOf(ctx.O).paused ? {main: P('Open the marketplace', 'f64.resume-saving', 'checkCircle', {run: '1'})} : {dots: [{label: 'Pause the marketplace', icon: 'pause', route: 'f64.pause-form'}]};
  }
  if (tab === 'feedback') { const r = f.reports.find(x => x.status === 'open'); return {main: r ? P('Answer next report', 'f64.report-form', 'send', {report: r.id}) : ''}; }
  if (tab === 'money') return {dots: mayOpen('f58.settlements') ? [{label: 'Open Finance settlements', icon: 'wallet', route: 'f58.settlements'}] : []};
  return {};
}
export function orderFindPage(ctx, params) {
  if (!K.mayServe(ctx.T, by())) return noRight(BACK.orders, 'Hand over by code');
  const code = val(params, 'code').trim(), show = params.has('code') && code.length > 0, ok = /^\d{4}$/.test(code);
  const found = ok ? ctx.S.orders.find(o => isMarketOrder(o) && o.status === 'open' && X.codeOf(o) === code) : null;
  const toDoor = found && isDelivery(found);
  const err = show && !ok ? 'Enter the 4-digit code from the customer’s phone.' : show && !found ? 'No open order has this code. Ask the customer to check their phone.' : toDoor ? `${found.id} is a delivery. It is confirmed at the door, not collected here.` : '';
  const c = editable(formField({id: 'f-code', label: 'Pickup code (required)', value: code, error: err, helper: 'The 4-digit code the customer shows.'}), 'f-code', 'code');
  const match = found && !toDoor ? card('This order', facts([['Order', esc(found.id)], ['From', esc(orderSourceOf(found))], ['Customer', esc(buyerOf(found))], ['Items', esc(found.lines.map(l => `${l.ordered} × ${l.name}`).join(', '))], ['Status', esc(orderStage(found)[1])]])) : '';
  return formPage({back: BACK.orders, title: 'Hand over by code', lead: ctx.sub, body: card('Find the order', `<div class="form-grid">${c}</div>`) + match, cancel: cancelTo(BACK.orders),
    save: button({label: 'Continue to hand over', variant: 'primary', route: 'f64.order-handover', query: {order: found ? found.id : '', code}, disabled: !found || toDoor})});
}

// ---------- the orders queue ----------
// What can be done with a marketplace order from its row on Orders: picking, handing over, replacing an item, cancelling, and the way to Delivery.
// `keep` is what the Orders list is filtered to, so a step taken from a row comes back to the same list.
export function marketMenu(o, can, keep = {}) {
  const stage = X.queueStage(o), short = X.shortOf(o), late = X.lateOf(o);
  const to = (label, icon, route, query = {}, more = {}) => ({label, icon, route, query: {order: o.id, from: 'market', ...query}, ...more});
  const list = [{label: 'View order', icon: 'receipt', route: 'f62.order-view', query: {order: o.id, from: 'market'}}];
  if (can && o.status === 'open') {
    if (stage === 'ready') list.push(to('Hand over', 'checkCircle', 'f64.order-handover'));
    else if (!short && ['waiting', 'picking'].includes(stage)) list.push(to('Mark picked', 'check', 'f64.order-picked', {run: '1', ...keep}));
    if (short) list.push(to('Replace item', 'move', 'f64.order-substitute'));
    if (late) list.push(to('Not collected', 'x', 'f64.order-missed', {run: '1', ...keep}));
    if (stage !== 'out') list.push(to('Cancel order', 'x', 'f64.order-cancel', {}, {danger: true}));
  }
  // A picked delivery gets its driver, and its result, in Delivery.
  if (isDelivery(o) && ['send', 'assigned', 'out', 'failed'].includes(stage)) {
    const delivery = {label: 'Open in Delivery', icon: 'scooter', route: stage === 'send' ? 'f68.assign' : 'f68.road', query: {q: o.id}};
    if (mayOpen(delivery.route, delivery.query)) list.splice(1, 0, delivery);
  }
  return list;
}
function orderIn(ctx, params) { return ctx.S.orders.find(o => o.id === params.get('order')) || null; }
export function handoverPage(ctx, params) {
  const o = orderIn(ctx, params);
  if (!isMarketOrder(o)) return missingPage({back: BACK.orders, title: 'Order not found'});
  if (isDelivery(o)) return blockedPage({back: BACK.orders, title: 'Not a pickup', text: 'This order is a delivery. It is confirmed at the door.'});
  const code = val(params, 'code'), who = val(params, 'who', silent(o) ? buyerOf(o) : 'Marketplace customer'), show = params.get('check') === '1' || params.has('code');
  const p = show ? X.handoverProblem(o, {code, recipient: who}) : '';
  const c = editable(formField({id: 'f-code', label: 'Pickup code from the phone (required)', value: code, error: show && /code|Enter the 4/.test(p) ? p : '', helper: silent(o) ? 'The code of this group order.' : 'The 4 digits in the shop app.'}), 'f-code', 'code');
  const w = editable(formField({id: 'f-who', label: 'Who collects (required)', value: who, error: show && /who collects/.test(p) ? p : ''}), 'f-who', 'who');
  // What is paid, the way the customer chose in the shop: cash is taken now, a card or wallet payment was made there.
  const cash = marketPayOf(o) === 'cash', total = handoverTotal(ctx.demo, o), tend = val(params, 'tend'), paid = cash && total > 0 ? payOf(total, {method: 'cash', tendered: tend}) : {ok: true};
  const money1 = cash ? editable(formField({id: 'f-tend', label: 'Cash handed over (SAR) (required)', value: tend, error: tend !== '' && !paid.ok ? paid.error || '' : '', helper: tend !== '' && paid.ok ? `Change due: ${money(paid.change)}.` : `Collect ${money(total)} in cash.`}), 'f-tend', 'tend') : '';
  const ok = !X.handoverProblem(o, {code, recipient: who}) && paid.ok && K.mayServe(ctx.T, by());
  return formPage({back: BACK.orders, title: `Hand over ${o.id}`, lead: orderSourceOf(o), message: p && show && !/code|Enter the 4|who collects/.test(p) ? notice({title: 'Not yet', text: p, tone: 'warning'}) : '',
    body: card('The order', facts([['Items', esc(o.lines.map(l => `${l.picked} × ${l.name}`).join(', '))], ['Pickup', esc(showDate(o.pickup))], ['Status', esc(orderStage(o)[1])]])) +
      card('Check the customer', `<p class="card-text">${silent(o) ? 'Handing it over records the sale at the open register.' : `${esc(marketPayText(o))}: ${money(total)}. Handing it over records the sale at the open register${cash ? ' as cash' : ''} and tells the customer it was collected.`}</p><div class="form-grid">${c}${w}${money1}</div>`),
    cancel: cancelTo(BACK.orders), save: button({label: 'Hand over', variant: 'primary', route: 'f64.order-handing', query: {order: o.id, code, who, tend, run: '1'}, disabled: !ok, title: ok ? '' : cash ? 'Enter the code, who collects and the cash' : 'Enter the code and who collects'})});
}
export function cancelPage(ctx, params) {
  const o = orderIn(ctx, params);
  if (!isMarketOrder(o)) return missingPage({back: BACK.orders, title: 'Order not found'});
  const why = val(params, 'why'), show = params.has('why') || params.get('check') === '1', short = why.trim().length < 5;
  const f = editable(formField({id: 'f-why', label: 'Why (required)', value: why, error: show && short ? (silent(o) ? 'Say why, in a few words.' : 'Say why: the customer reads it.') : '', helper: 'For example: the item did not arrive.'}), 'f-why', 'why');
  return formPage({back: BACK.orders, title: `Cancel ${o.id}`, lead: orderSourceOf(o),
    body: card('What happens', `<p class="card-text">${silent(o) ? 'The units go back on the shelf. The shop app does not show this member’s order, so tell them yourself.' : 'The units go back on the shelf and the customer sees the order as cancelled with your reason.'}</p>`) + card('The reason', `<div class="form-grid">${f}</div>`),
    cancel: button({label: 'Keep order', variant: 'secondary', route: BACK.orders.route, query: BACK.orders.query}), save: button({label: 'Cancel order', variant: 'primary', route: 'f64.order-cancelling', query: {order: o.id, why, run: '1'}, disabled: short})});
}
export function substitutePage(ctx, params) {
  const o = orderIn(ctx, params);
  if (!isMarketOrder(o)) return missingPage({back: BACK.orders, title: 'Order not found'});
  if (o.status !== 'open') return blockedPage({back: BACK.orders, title: 'This order cannot change', text: 'Only an open order can have an item replaced.'});
  const lines = o.lines.filter(l => l.picked < l.ordered), from = val(params, 'from', (lines[0] || {}).product || ''), to = val(params, 'to'), why = val(params, 'why'), show = params.get('check') === '1' || params.has('to');
  const p = X.substituteProblem(ctx.S, ctx.demo, ctx.O, o, {from, to, reason: why});
  const fromDd = dd('from', 'Item to replace', 'from', from, lines.map(l => ({value: l.product, label: `${l.name} · ${l.ordered - l.picked} to fill at ${money(l.price)}`})));
  const toDd = dd('to', 'Replacement', 'to', to, ctx.O.offers.filter(x => x.listed && O.isLive(x, ctx.demo) && !hiddenReason(x, ctx.demo) && x.productCode !== from).map(x => ({value: x.productCode, label: `${x.product} · ${money(O.priceAt(x.original, x.rate))}`})), {placeholder: 'Choose an item'});
  const w = editable(formField({id: 'f-why', label: 'Why (required)', value: why, error: show && /why/i.test(p) ? p : '', helper: silent(o) ? 'Kept on the order.' : 'The customer reads this.'}), 'f-why', 'why');
  return formPage({back: BACK.orders, title: `Replace an item on ${o.id}`, lead: orderSourceOf(o), message: show && p && !/why/i.test(p) ? notice({title: 'Not yet', text: p, tone: 'warning'}) : '',
    body: card('The replacement', `<p class="card-text">The replacement must cost the same or less. The customer never pays more.</p><div class="form-grid"><div class="form-field"><p class="field-label">Item to replace</p>${fromDd}</div><div class="form-field"><p class="field-label">Replacement</p>${toDd}</div>${w}</div>`),
    cancel: cancelTo(BACK.orders), save: button({label: 'Replace item', variant: 'primary', route: 'f64.order-substituting', query: {order: o.id, from, to, why, run: '1'}, disabled: !!p})});
}

// ---------- the branch's group (owner, 26 Nov 2026) ----------
const groupBack = r => ({label: `Group ${r.id}`, route: 'f64.group-view', query: {id: r.id}});
const noGroup = (title, text = 'Open it from Groups.') => blockedPage({back: BACK.groups, title, text});
const roundState = (ctx, r) => K.ROUND_LABEL[K.roundPhase(ctx.M, r, ctx.demo, ctx.O)];
const bar = (value, max, label) => `<div class="mk-meter ${value >= max ? '' : 'is-warm'}" role="img" aria-label="${esc(label)}"><i style="width:${Math.min(100, Math.round(value * 100 / Math.max(1, max)))}%"></i></div>`;
const ruleRows = ctx => { const st = ctx.M.store; return [['Group buying', st.delivery && st.groupBuying !== false ? 'Offered' : 'Off'], ['Minimum group order', money(K.minOf(ctx.M))], ['Time to fill a group', `${esc(st.groupHours)} hours`], ['Free delivery from', `${esc(st.freeFrom)} members`], ['Fee for leaving', money(Number(st.leaveFine) * 100)], ['Group range', `${esc(st.rangeKm)} km`], ['Group discount, any item', `${esc(st.defaultAt3 ?? 10)}% at 3 members, ${esc(st.defaultAt5 ?? 20)}% at 5`]]; };
const ONE_GROUP = 'A branch has one open group at a time. Each member buys any items from this branch, never from another.';
const roundActions = (ctx, r) => {
  if (!may(ctx)) return [];
  const q = {id: r.id};
  if (r.state === 'open') return [{label: 'Close and make orders', icon: 'checkCircle', route: 'f64.group-close', query: q}, {label: 'Extend group', icon: 'calendar', route: 'f64.group-extend', query: q}, {label: 'End group', icon: 'x', route: 'f64.group-stop', query: q, danger: true}];
  return r.state === 'expired' && !K.extendProblem(ctx.M, r) ? [{label: 'Extend group', icon: 'calendar', route: 'f64.group-extend', query: q}] : [];
};
export function groupsTab(ctx, params, f) {
  const M = ctx.M, q = val(params, 'q'), gst = val(params, 'gst', 'all');
  const all = K.roundsOf(M).map(r => ({r, fig: K.roundFigures(M, r, ctx.demo, ctx.O), phase: K.roundPhase(M, r, ctx.demo, ctx.O), value: K.roundValue(M, r, ctx.demo, ctx.O)}));
  const count = p => all.filter(x => x.phase === p).length;
  const sum = figures('Groups', [{name: 'Collecting', value: String(count('collecting')), note: 'Below the minimum order'}, {name: 'To close', value: String(count('ready')), note: 'The minimum is reached'},
    {name: 'Closed', value: String(count('closed')), note: 'Delivery orders made'}, {name: 'Expired', value: String(count('expired')), note: 'Ran out of time'}]);
  const min = K.minOf(M);
  const rows = all.map(x => {
    const r = x.r, units = K.unitsIn(r);
    const ended = r.state === 'closed' ? `Closed ${showDate(r.closedOn)}` : r.state === 'stopped' ? `Ended ${showDate(r.stoppedOn)}` : r.state === 'expired' ? 'Ran out of time' : r.closes.time;
    return {text: [r.id, ...r.members.map(m => m.name), ...x.fig.members.flatMap(m => m.rows.map(row => row.name))].join(' '), f: {gst: x.phase},
      cells: [nameCell({title: r.id, sub: `Opened ${showDate(r.opened)}`, route: 'f64.group-view', query: {id: r.id}}), statusCell(K.ROUND_LABEL[x.phase]), numCell(r.members.length), numCell(units),
        numCell(money(x.value), x.value >= min ? 'Minimum reached' : `${money(min - x.value)} short`), textCell(showDate(r.closes.date), ended),
        menuCell(`grp-${r.id}`, `Actions for ${r.id}`, [{label: 'View group', icon: 'users', route: 'f64.group-view', query: {id: r.id}}, ...roundActions(ctx, r)])]};
  });
  const list = pagedTable({label: 'Groups', cols: [['Group', 'minmax(0,1.4fr)'], ['Status', 'minmax(0,1fr)'], ['Members', 'minmax(0,0.7fr)'], ['Units', 'minmax(0,0.6fr)'], ['Total', 'minmax(0,1fr)'], ['Closes', 'minmax(0,1.1fr)'], ['Actions', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {gst}}), page: params.get('page'), noun: ['group', 'groups'], empty: all.length ? noRows('groups') : {title: 'No group yet', text: 'A group starts when the first shop customer chooses Group buying at checkout.', lead: 'users'}});
  const off = K.groupingOff(M);
  const rules = part('rules', 'Group rules', ONE_GROUP, factsPanel(ruleRows(ctx).map(([name, value]) => [name, value, 'html'])), may(ctx) ? button({label: 'Edit', variant: 'ghost', compact: true, route: 'f64.store-edit', query: {from: 'groups'}, aria: 'Edit group rules', lead: 'pencil'}) : '');
  return (off && !O.marketOf(ctx.O).paused ? notice({title: 'No new group can start', text: off, tone: 'warning'}) : '') + sum +
    filterBar({q, search: 'Search group, member or item', filters: [{id: 'gst', label: 'Status', value: gst, options: optionsOf('All statuses', Object.entries(K.ROUND_LABEL).map(([value, [, label]]) => ({value, label})))}]}) + list + rules;
}
export function groupViewPage(ctx, params) {
  const r = K.roundOf(ctx.M, params.get('id') || '');
  if (!r) return noGroup('Group not found');
  const M = ctx.M, fig = K.roundFigures(M, r, ctx.demo, ctx.O), value = K.roundValue(M, r, ctx.demo, ctx.O), min = K.minOf(M), phase = K.roundPhase(M, r, ctx.demo, ctx.O), open = r.state === 'open';
  const problem = open ? X.closeRoundProblem(M, ctx.S, ctx.demo, ctx.O, r) : '';
  const fee = X.groupFeeOf(M, r), next = open ? K.nextStepOf(M, r, ctx.demo, ctx.O) : null;
  const stands = [['Members', String(r.members.length)], ['Units', String(K.unitsIn(r))], [open ? 'Goods now' : 'Goods', `<strong>${esc(money(value))}</strong>${open ? bar(value, min, `${money(value)} of ${money(min)}`) : ''}`, 'html'],
    ['Minimum order', value >= min ? `${money(min)}, reached` : `${money(min)}, ${money(min - value)} short`],
    open ? ['Delivery', fee ? `${money(fee)} for each member. Free from ${M.store.freeFrom} members.` : `Free for every member: ${M.store.freeFrom} or more have joined.`] : null,
    next ? ['Next lower price', `At ${next} members`] : null,
    ['Opened', showDate(r.opened)],
    open ? ['Closes', `${showDate(r.closes.date)}, ${r.closes.time}`] : r.state === 'closed' ? ['Closed', `${showDate(r.closedOn)} by ${r.closedBy}`] : r.state === 'stopped' ? ['Ended', `${showDate(r.stoppedOn)} by ${r.stoppedBy}`] : ['Ran out of time', `${showDate(r.closes.date)}, ${r.closes.time}`],
    r.state === 'stopped' ? ['Why', r.why] : null];
  const memberRows = fig.members.map(({member: m, rows, goods}, i) => {
    const items = rows.map(row => `<div>${row.qty} × ${esc(row.name)}${open ? sub(row.why || `${row.parts[0].rate}% off · ${money(row.total)}`) : ''}</div>`).join('');
    const order = r.state === 'closed' ? ctx.S.orders.find(o => o.id === (r.orders || [])[i]) : null;
    const last = open ? numCell(money(goods)) : order ? nameCell({title: order.id, route: 'f62.order-view', query: {order: order.id, from: 'market'}}) : r.state === 'closed' ? textCell('Delivered before this record') : numCell(rows.reduce((n, row) => n + row.qty, 0));
    return {cells: [nameCell({title: m.name, sub: [m.address ? addressText(m.address) : 'No address', sees('customerContact') ? m.phone : ''].filter(Boolean).join(' · ')}), `<div>${items}</div>`, last]};
  });
  const members = wide('members', 'Members and their items', '', pagedTable({label: 'Members', cols: [['Member', 'minmax(0,1.6fr)'], ['Items', 'minmax(0,1.8fr)'], [open ? 'Goods now' : r.state === 'closed' ? 'Order' : 'Items in it', 'minmax(0,0.9fr)']],
    rows: memberRows, page: params.get('mp'), param: 'mp', noun: ['member', 'members'], empty: {title: 'No member yet', text: 'Members show here as they join.', lead: 'users'}}));
  const need = new Map();
  for (const m of fig.members) for (const row of m.rows) for (const x of (row.parts.length ? row.parts : [{name: row.name, qty: row.qty, product: row.code}])) need.set(x.product, {name: x.name, qty: (need.get(x.product)?.qty || 0) + x.qty});
  const prepare = open ? wide('prepare', 'To prepare', '', pagedTable({label: 'Units to prepare', cols: [['Product', 'minmax(0,2.2fr)'], ['Units wanted', 'minmax(0,1fr)'], ['Can be sold now', 'minmax(0,1fr)']],
    rows: [...need].map(([product, x]) => ({cells: [nameCell({title: x.name, image: photoOf(ctx, product)}), numCell(x.qty), numCell(saleableUnits(ctx.demo, product))]})), page: params.get('pp'), param: 'pp', noun: ['product', 'products'], empty: {title: 'Nothing to prepare yet', text: 'Products show here as members add them.'}})) : '';
  const can = may(ctx), actions = roundActions(ctx, r);
  const main = !can ? '' : open ? button({label: 'Close and make orders', variant: 'primary', route: 'f64.group-close', query: {id: r.id}, disabled: !!problem, title: problem, lead: 'checkCircle'})
    : actions.length ? button({label: 'Extend group', variant: 'primary', route: 'f64.group-extend', query: {id: r.id}, lead: 'calendar'}) : '';
  const message = open && problem ? notice({title: phase === 'ready' ? 'It cannot close yet' : 'Still collecting', text: problem, tone: phase === 'ready' ? 'warning' : 'info'}) : r.state === 'expired' ? notice({title: 'This group expired', text: 'No order was made and nothing was charged.', tone: 'warning'}) : '';
  return recordPage(recordHead({back: BACK.groups, title: `Group ${r.id}`, state: K.ROUND_LABEL[phase], line: `${n1(r.members.length, 'member', 'members')} · ${ctx.sub}`, mainHtml: main, menuHtml: moreMenu('page-more', 'Group actions', open ? actions.slice(1) : [])}),
    message, part('stands', 'Where it stands', '', factsPanel(stands)), members, prepare);
}
export function groupClosePage(ctx, params) {
  const r = K.roundOf(ctx.M, params.get('id') || '');
  if (!may(ctx)) return noRight(BACK.groups, 'Close the group');
  if (!r) return noGroup('Group not found');
  if (r.state !== 'open') return noGroup('This group is not open');
  const M = ctx.M, p = X.closeRoundProblem(M, ctx.S, ctx.demo, ctx.O, r), fig = K.roundFigures(M, r, ctx.demo, ctx.O), fee = X.groupFeeOf(M, r);
  const delivery = fee ? `${money(fee)} for each member. It is free from ${M.store.freeFrom} members.` : `Free for every member: the group has ${r.members.length}.`;
  return formPage({back: groupBack(r), title: `Close ${r.id}`, lead: ctx.sub, message: p ? notice({title: 'It cannot close yet', text: p, tone: 'warning'}) : '',
    body: card('What happens', '<p class="card-text">Each member gets one delivery order in Orders with all their items, reserved on the shelf. Pick it; Delivery then gives it to a driver, who confirms it with the member’s 4-digit code. The shop customer sees their order in the app; the other members get their code by text message.</p>' + facts([['Delivery orders', String(r.members.length)], ['Units', String(K.unitsIn(r))], ['Goods', `<strong>${esc(money(fig.goods))}</strong>`], ['Minimum order', esc(money(K.minOf(M)))], ['Delivery', esc(delivery)], ['Promised', `${esc(M.store.fromMin)}-${esc(M.store.toMin)} min after closing`]])) +
      card('Members', table({label: 'Members', head: ['Member and address', 'Items', 'Goods'], className: 'wide cols-3', rows: fig.members.map(({member: m, rows, goods}) => [`<div><div class="name">${esc(m.name)}</div>${sub(m.address ? addressText(m.address) : 'No address')}</div>`, `<div>${esc(rows.map(x => `${x.qty} × ${x.name}`).join(', '))}</div>`, `<div class="qty">${esc(money(goods))}</div>`])})),
    cancel: cancelTo(groupBack(r)), save: button({label: 'Close and make orders', variant: 'primary', route: 'f64.group-closing', query: {id: r.id, run: '1'}, disabled: !!p})});
}
export function groupExtendPage(ctx, params) {
  const r = K.roundOf(ctx.M, params.get('id') || ''), h = val(params, 'h', '24');
  if (!may(ctx)) return noRight(BACK.groups, 'Extend the group');
  if (!r) return noGroup('Group not found');
  if (!['open', 'expired'].includes(r.state)) return noGroup('This group cannot be extended');
  const why = K.extendProblem(ctx.M, r);
  if (why) return noGroup('This group cannot be extended', why);
  return formPage({back: groupBack(r), title: `Extend ${r.id}`, lead: ctx.sub,
    body: card('How long', `<p class="card-text">${r.state === 'expired' ? 'The group opens again, counted from today at noon, with the same members and items.' : `It now closes on ${esc(showDate(r.closes.date))} at ${esc(r.closes.time)}.`}</p><div class="form-grid"><div class="form-field"><p class="field-label">Extend by</p>${dd('h', 'Extend by', 'h', h, [{value: '2', label: '2 hours'}, {value: '6', label: '6 hours'}, {value: '24', label: '1 day'}, {value: '48', label: '2 days'}])}</div></div>`),
    cancel: cancelTo(groupBack(r)), save: button({label: 'Extend group', variant: 'primary', route: 'f64.group-extending', query: {id: r.id, h, run: '1'}})});
}
export function groupStopPage(ctx, params) {
  const r = K.roundOf(ctx.M, params.get('id') || '');
  if (!may(ctx)) return noRight(BACK.groups, 'End the group');
  if (!r) return noGroup('Group not found');
  if (r.state !== 'open') return noGroup('This group is not open');
  const why = val(params, 'why'), show = params.has('why') || params.get('check') === '1', p = K.stopProblemOf(r, why);
  const f = editable(formField({id: 'f-why', label: 'Why (required)', value: why, error: show && p ? p : '', helper: 'The shop customer reads this.'}), 'f-why', 'why');
  return formPage({back: groupBack(r), title: `End group ${r.id}`, lead: ctx.sub,
    body: card('What happens', `<p class="card-text">The group ends for its ${n1(r.members.length, 'member', 'members')}. No order is made and nothing is charged. The next customer who chooses Group buying starts a new group.</p>`) + card('The reason', `<div class="form-grid">${f}</div>`),
    cancel: button({label: 'Keep group', variant: 'secondary', route: 'f64.group-view', query: {id: r.id}}), save: button({label: 'End group', variant: 'primary', route: 'f64.group-stopping', query: {id: r.id, why, run: '1'}, disabled: !!p})});
}
// The group price of an offer: up to three steps, each a number of members and a deeper rate.
export function groupRulesPage(ctx, params) {
  const code = params.get('code') || '', o = ctx.O.offers.find(x => x.batch === inventoryCodeOf(code) && x.status === 'approved') || null;
  if (!may(ctx)) return noRight(BACK.offers, 'Group price');
  if (!o) return gone('Offer not found', 'Only an active offer can have a group price.');
  const saved = K.groupPriceOf(ctx.M, code), start = saved.length ? saved : K.defaultSteps(code, o).slice(0, 1);
  const slots = [1, 2, 3].map(i => ({i, b: val(params, 'b' + i, start[i - 1] ? String(start[i - 1].buyers) : ''), r: val(params, 'r' + i, start[i - 1] ? String(start[i - 1].rate) : '')}));
  const steps = slots.filter(s => s.b.trim() || s.r).map(s => ({buyers: Number(s.b), rate: Number(s.r)}));
  const err = steps.some(s => !Number.isInteger(s.buyers) || !s.buyers || !s.rate) ? 'Give each step both a number of members and a rate.' : K.groupPriceProblem(ctx.M, o, code, steps) || (saved.length ? '' : K.groupBlocked(ctx.M, code));
  const rates = K.PRESETS.filter(r => r > o.rate && !belowCost(O.priceAt(o.original, r), o.cost));
  const row = s => `<div class="form-grid">${editable(formField({id: 'f-b' + s.i, label: `Step ${s.i}: members${s.i === 1 ? ' (required)' : ''}`, value: s.b, placeholder: s.i === 1 ? '' : 'None'}), 'f-b' + s.i, 'b' + s.i)}<div class="form-field"><p class="field-label">Step ${s.i}: rate</p>${dd('r' + s.i, `Step ${s.i} rate`, 'r' + s.i, s.r, [{value: '', label: s.i === 1 ? 'Choose a rate' : 'None'}, ...rates.map(r => ({value: String(r), label: `${r}% off · ${money(O.priceAt(o.original, r))}`}))], {placeholder: s.i === 1 ? 'Choose a rate' : 'None'})}</div></div>`;
  const q = {code, ...Object.fromEntries(slots.flatMap(s => [['b' + s.i, s.b], ['r' + s.i, s.r]])), run: '1'};
  return formPage({back: offerBack(ctx, code), title: `Group price for ${o.product}`, lead: `${o.id} · ${o.batch}`, message: err ? notice({title: 'Check the steps', text: err, tone: 'warning'}) : '',
    body: card('Steps', `<p class="card-text">The offer is ${o.rate}% off, ${money(O.priceAt(o.original, o.rate))}. In the branch’s group the price drops further once enough members have joined. Each step needs more members and a higher rate.</p>${slots.map(row).join('')}`),
    cancel: offerCancel(ctx, code), save: button({label: saved.length ? 'Save changes' : 'Set group price', variant: 'primary', route: 'f64.group-rules-saving', query: q, disabled: !!err, title: err})});
}

function basketState(ctx, params, b) {
  const items = [1, 2, 3, 4, 5].map(i => val(params, 'i' + i, b ? b.items[i - 1] || '' : '')).filter(Boolean);
  const steps = val(params, 'g', b ? String((b.steps || [])[1] ? b.steps[1].rate : 0) : '0');
  const rate = val(params, 'rate', b ? String(b.rate) : '20');
  const v = {id: b ? b.id : '', title: val(params, 'title', b ? b.title : ''), items, rate: Number(rate), pickup: val(params, 'win', b ? b.pickup : (ctx.M.windows.find(w => w.active) || {}).id), from: val(params, 'from', b ? b.from : TODAY_ISO), to: val(params, 'to', b ? b.to : dayIso(3)),
    steps: Number(steps) > Number(rate) ? [{buyers: 1, rate: Number(rate)}, {buyers: 4, rate: Number(steps)}] : []};
  return {v, rate, g: steps, e: K.basketProblems(ctx.M, v, v.id, ctx.demo, ctx.O)};
}
export function basketFormPage(ctx, params) {
  if (!may(ctx)) return noRight(BACK.baskets, 'New basket');
  const b = params.get('b') ? ctx.M.baskets.find(x => x.id === params.get('b')) : null;
  if (params.get('b') && !b) return gone('Basket not found');
  if (b && ['ended', 'withdrawn'].includes(K.basketPhase(b))) return gone('This basket cannot be changed', 'It has ended or was withdrawn.');
  const st = basketState(ctx, params, b), show = params.get('check') === '1' || params.has('title') || params.has('i1'), e = show ? st.e : {};
  const slots = [1, 2, 3, 4, 5].map(i => `<div class="form-field"><p class="field-label">Item ${i}${i <= 3 ? ' (required)' : ' (optional)'}</p>${dd('i' + i, 'Item ' + i, 'i' + i, st.v.items[i - 1] || '', itemOptions(ctx, i <= 3 ? 'Choose an item' : 'None'), {placeholder: i <= 3 ? 'Choose an item' : 'None'})}</div>`).join('');
  const fg = st.v.items.length >= 3 && !st.e.items ? K.basketFigures(ctx.M, st.v.items, st.v.rate, ctx.demo, ctx.O) : null;
  const t = editable(formField({id: 'f-title', label: 'Name customers see (required)', value: st.v.title, error: e.title || ''}), 'f-title', 'title');
  const preview = fg && !fg.missing.length ? facts([['Items bought one by one', money(fg.one)], ['Original price', money(fg.original)], ['Basket price', money(fg.price)], ['Customers save', money(fg.original - fg.price)], ['Cost of the items', money(fg.cost)]]) : '<p class="card-text">Choose 3 to 5 items with an active discount to see the price.</p>';
  // A live basket customers cannot see says why, so it can be put right here.
  const block = b && K.basketPhase(b) === 'live' ? K.basketBlock(ctx.M, b, ctx.demo, ctx.O) : '';
  return formPage({back: BACK.baskets, title: b ? `Edit ${b.id}` : 'New basket', lead: ctx.sub,
    message: e.items ? notice({title: 'Check the items', text: e.items, tone: 'warning'}) : block ? notice({title: 'Customers do not see this basket', text: block, tone: 'warning'}) : '',
    body: card('The basket', `<div class="form-grid">${t}${slots}</div>`) + card('Price and pickup', `<div class="form-grid"><div class="form-field"><p class="field-label">Basket rate</p>${dd('rate', 'Basket rate', 'rate', st.rate, rateOptions())}${e.rate ? `<p class="field-error">${esc(e.rate)}</p>` : ''}</div><div class="form-field"><p class="field-label">Pickup window</p>${dd('win', 'Pickup window', 'win', st.v.pickup || '', windowOptions(ctx))}${e.pickup ? `<p class="field-error">${esc(e.pickup)}</p>` : ''}</div><div class="form-field"><p class="field-label">Group price at 4 members</p>${dd('g', 'Group price', 'g', st.g, [{value: '0', label: 'No group price'}, ...rateOptions(st.v.rate).map(o => ({value: o.value, label: `${o.label} at 4 members`}))])}${e.steps ? `<p class="field-error">${esc(e.steps)}</p>` : ''}</div>${dateInput('from', {label: 'First day', value: st.v.from, error: e.dates || '', helper: 'Today is 18 Oct 2026.'})}${dateInput('to', {label: 'Last day', value: st.v.to})}</div>${preview}`),
    cancel: cancelTo(BACK.baskets), save: button({label: b ? 'Save changes' : 'Add basket', variant: 'primary', route: 'f64.basket-saving', query: {b: b ? b.id : '', title: st.v.title, ...Object.fromEntries(st.v.items.map((c, i) => ['i' + (i + 1), c])), rate: st.rate, win: st.v.pickup, g: st.g, from: st.v.from, to: st.v.to, run: '1'}, disabled: !!Object.keys(st.e).length, title: Object.keys(st.e).length ? Object.values(st.e)[0] : ''})});
}

export function promoFormPage(ctx, params) {
  if (!may(ctx)) return noRight(BACK.offers, 'New promo code');
  const p = params.get('p') ? ctx.M.promos.find(x => x.id === params.get('p')) : null;
  if (params.get('p') && !p) return gone('Promo code not found');
  if (p && ['ended', 'cancelled'].includes(K.promoPhase(p))) return gone('This promo code cannot be changed', 'It has ended.');
  if (!p && !params.get('item')) return gone('Choose an offer first', 'A promo code is made on an offer.');
  const v = {id: p ? p.id : '', code: val(params, 'code', p ? p.code : ''), item: val(params, 'item', p ? p.item : ''), rate: val(params, 'rate', p ? String(p.rate) : '30'), from: val(params, 'from', p ? p.from : TODAY_ISO), to: val(params, 'to', p ? p.to : dayIso(3))};
  const e = K.promoProblems(ctx.M, v, v.id, ctx.demo, ctx.O), show = params.get('check') === '1' || params.has('code') || params.has('item'), er = show ? e : {};
  const c = editable(formField({id: 'f-code', label: 'Code customers type (required)', value: v.code, error: er.code || '', helper: '4 to 12 letters and numbers.'}), 'f-code', 'code');
  const o = ctx.O.offers.find(x => x.batch === inventoryCodeOf(v.item) && O.isLive(x, ctx.demo));
  const item = `<div class="form-field"><p class="field-label">Offer</p><p class="item-name">${esc(o ? `${o.product} · ${o.id}` : itemName(ctx, v.item))}</p>${er.item || e.extra ? `<p class="field-error">${esc(er.item || e.extra)}</p>` : ''}</div>`;
  return formPage({back: offerBack(ctx, v.item), title: p ? `Edit ${p.code}` : 'New promo code', lead: ctx.sub,
    body: card('The code', `<div class="form-grid">${item}${c}<div class="form-field"><p class="field-label">Rate</p>${dd('rate', 'Rate', 'rate', v.rate, rateOptions())}${er.rate ? `<p class="field-error">${esc(er.rate)}</p>` : ''}</div>${dateInput('from', {label: 'First day', value: v.from, error: er.dates || '', helper: 'Today is 18 Oct 2026.'})}${dateInput('to', {label: 'Last day', value: v.to})}</div>${o ? `<p class="card-text">The discount is ${o.rate}% (${money(O.priceAt(o.original, o.rate))}). With the code the price is ${money(O.priceAt(o.original, Number(v.rate)))}${O.priceAt(o.original, Number(v.rate)) < o.cost ? ', below cost.' : '.'}</p>` : ''}`),
    cancel: offerCancel(ctx, v.item), save: button({label: p ? 'Save changes' : 'Add code', variant: 'primary', route: 'f64.promo-saving', query: {p: p ? p.id : '', code: v.code, item: v.item, rate: v.rate, from: v.from, to: v.to, run: '1'}, disabled: !!Object.keys(e).length, title: Object.keys(e).length ? Object.values(e)[0] : ''})});
}

// Ending a code cannot be undone, so it asks first. back: 'codes' returns to the list of codes.
export const endCodeAsk = (p, back = '') => ask({id: `end-${p.id}`, title: `End code ${p.code}?`, danger: true, text: 'Customers can no longer use it. A new code can be added later.',
  yes: {label: 'End code', route: 'f64.promo-cancel', query: {p: p.id, run: '1', ...(back ? {back} : {})}}, no: 'Keep code'});
// Every code customers can type on the market's items: the ones made on an offer and the shop's standing ones. A live or scheduled code can be ended.
export function promoCodesPage(ctx, params) {
  const M = ctx.M, q = val(params, 'q'), pst = val(params, 'pst', 'all'), can = may(ctx);
  const nameOf = p => p.name || itemName(ctx, p.item);
  const order = {live: 0, scheduled: 1, ended: 2, cancelled: 3};
  const all = M.promos.map(p => ({p, ph: K.promoPhase(p)})).sort((a, b) => order[a.ph] - order[b.ph] || a.p.code.localeCompare(b.p.code));
  const dialogs = [];
  const rows = all.map(({p, ph}) => {
    const open = ['live', 'scheduled'].includes(ph), editable1 = can && open && !p.standing && ctx.O.offers.some(o => o.batch === inventoryCodeOf(p.item) && O.isLive(o, ctx.demo));
    if (can && open) dialogs.push(endCodeAsk(p, 'codes'));
    return {text: [p.code, p.id, nameOf(p), p.item, p.branch || ''].join(' '), f: {pst: ph},
      cells: [nameCell({title: p.code, sub: ph === 'cancelled' && p.cancelledBy ? `Ended by ${p.cancelledBy}${p.why ? `: ${p.why}` : ''}` : p.standing ? 'Standing code of the shop' : `By ${p.by}`, ...(editable1 ? {route: 'f64.promo-form', query: {p: p.id}} : {})}), textCell(nameOf(p), `${p.item} · ${p.branch || hereName()}`), numCell(`${p.rate}%`),
        textCell(showDate(p.from), 'to ' + showDate(p.to)), statusCell(K.PROMO_LABEL[ph]),
        menuCell(`code-${p.id}`, `Actions for ${p.code}`, [editable1 ? {label: 'Edit code', icon: 'pencil', route: 'f64.promo-form', query: {p: p.id}} : null, can && open ? {label: 'End code', icon: 'x', open: `end-${p.id}`, danger: true} : null])]};
  });
  const list = pagedTable({label: 'Promo codes', cols: [['Code', 'minmax(0,1.4fr)'], ['Item', 'minmax(0,1.6fr)'], ['Off', 'minmax(0,0.5fr)'], ['Days', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)'], ['Actions', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {pst}}), page: params.get('page'), noun: ['code', 'codes'], empty: all.length ? noRows('', 'f64.promo-codes') : {title: 'No promo code yet', text: 'A code is made on an offer.', action: button({label: 'View offers', variant: 'secondary', route: 'f8.open-active'}), lead: 'percent'}});
  const note = can ? '' : notice({title: 'You can look, not change', text: 'The owner or a manager ends a code.', tone: 'info'});
  return `<div class="list-page">` + pageHead({back: BACK.offers, title: 'Promo codes', lead: ctx.sub}) + note +
    filterBar({q, search: 'Search code or item', filters: [{id: 'pst', label: 'Status', value: pst, options: optionsOf('All statuses', Object.entries(K.PROMO_LABEL).map(([value, [, label]]) => ({value, label})))}]}) + list + dialogs.join('') + '</div>';
}

// ---------- the store and its pickup windows ----------
// Opening hours with the days that share them on one line ("Saturday to Thursday").
function hourGroups(hours) {
  const out = [];
  for (const [k, l] of K.DAYS) {
    const h = hours[k], text = h ? `${h[0]} to ${h[1]}` : 'Closed', last = out[out.length - 1];
    if (last && last.text === text) { last.to = l; last.keys.push(k); } else out.push({from: l, to: l, text, keys: [k]});
  }
  return out;
}
const block = (title, text, body, action = '') => `<section class="form-card store-block"><div class="store-intro"><h2 class="card-title">${esc(title)}</h2><p class="card-text">${esc(text)}</p>${action}</div><div class="store-body">${body}</div></section>`;
const terms = rows => `<dl class="store-terms">${rows.map(([term, what]) => `<div><dt>${esc(term)}</dt><dd>${what}</dd></div>`).join('')}</dl>`;
function storeSetup(ctx, params, f) {
  const M = ctx.M, st = M.store, can = may(ctx), paused = !!O.marketOf(ctx.O).paused;
  const q = val(params, 'wq'), wst = val(params, 'wst', 'all');
  const windowRows = M.windows.map(w => { const n = X.windowLoadOf(f.S, w.id); return {w, text: `${w.label} ${w.from} ${w.to}`, f: {wst: !w.active ? 'off' : n >= w.capacity ? 'full' : 'on'}}; });
  const wl = shownRows(windowRows, {q, picked: {wst}}).map(r => r.w);
  // A search is offered only when there are more windows than can be read at a glance.
  const wbar = M.windows.length > 6 || q || wst !== 'all' ? filterBar({q, term: 'wq', search: 'Search pickup window', filters: [{id: 'wst', label: 'Status', value: wst, options: optionsOf('All windows', [{value: 'on', label: 'Open'}, {value: 'full', label: 'Full'}, {value: 'off', label: 'Off'}])}]}) : '';
  const today = K.dayOf(TODAY_ISO)[0], now = st.hours[today];
  const open = paused ? ['warning', 'Paused'] : now ? ['success', `Open until ${now[1]}`] : ['neutral', 'Closed today'];
  const groups = st.delivery && st.groupBuying !== false;
  const fact3 = (big, small) => `<p><strong>${big}</strong><span>${small}</span></p>`;
  const preview = `<div class="store-panel store-shop"><div class="store-shop-top"><span class="store-mark" aria-hidden="true">${shopIcon('store')}</span><div class="store-what"><span class="name">${esc(st.name)}</span><span>${esc(st.address)}</span></div><span class="mk-state is-${open[0]}"><i aria-hidden="true"></i>${esc(open[1])}</span></div>` +
    `<div class="store-shop-facts">${st.delivery ? fact3(esc(money(K.feeSar(M) * 100)), `Delivery, ${esc(st.fromMin)} to ${esc(st.toMin)} minutes`) : fact3('Pickup only', 'No delivery')}${fact3(`${esc(st.pickupFrom)} to ${esc(st.pickupTo)} minutes`, 'Ready for pickup')}${groups ? fact3(esc(money(K.minOf(M))), 'Buy together from') : fact3('Off', 'Buying together')}</div></div>` +
    `<p class="card-text">Updated ${esc(showDate(st.updatedOn))} by ${esc(st.updatedBy)}</p>`;
  const edit = aria => (can ? button({label: 'Edit', variant: 'ghost', compact: true, route: 'f64.store-edit', aria, lead: 'pencil'}) : '');
  const perDay = M.windows.filter(w => w.active).length;
  const delivery = `<div class="store-panel">${terms([...(st.delivery ? [['Who delivers', grabtDrives() ? 'Grabt delivery' : 'Your own drivers'], ['Delivery fee', esc(money(K.feeSar(M) * 100))], ['Delivery time', `${esc(st.fromMin)} to ${esc(st.toMin)} minutes`], ['Smallest delivery order', K.singleMinSar(M) ? esc(money(K.singleMinSar(M) * 100)) : 'No minimum']] : [['Delivery', 'Pickup only']]),
    ['Ready for pickup in', `${esc(st.pickupFrom)} to ${esc(st.pickupTo)} minutes`], ['Pickup address', esc(st.address)], ['Pickup windows', perDay ? `${perDay} a day` : 'None open']])}</div>`;
  const hours = `<div class="store-panel"><ul class="store-hours">${hourGroups(st.hours).map(g => `<li><span>${esc(g.from === g.to ? g.from : `${g.from} to ${g.to}`)}${g.keys.includes(today) ? ' <small>Today</small>' : ''}</span><strong>${esc(g.text)}</strong></li>`).join('')}</ul></div>`;
  return `<div class="store-setup">${block('In the shop', 'What customers see before they order.', preview)}` +
    block('Delivery and pickup', grabtDrives() ? 'Grabt sets the fee and the smallest order.' : 'Your fee, times and smallest order.', delivery, edit('Edit delivery and pickup')) +
    block('Opening hours', 'Offers are hidden while you are closed.', hours, edit('Edit opening hours')) +
    block('Pickup windows', 'Orders taken in each window.', wbar + (wl.length ? `<div class="store-panel">${winRows(M, f.S, can, wl)}</div>` : emptyBlock(noRows('store'))), can ? button({label: 'Add a window', variant: 'ghost', compact: true, route: 'f64.window-edit', lead: 'plus'}) : '') + '</div>';
}
const STORE_KEYS = ['name', 'fee', 'singleMin', 'fromMin', 'toMin', 'pickupFrom', 'pickupTo', 'rangeKm', 'minOrder', 'groupHours', 'freeFrom', 'leaveFine', 'defaultAt3', 'defaultAt5'];
function storeState(ctx, params) {
  const st = ctx.M.store, v = {};
  for (const k of STORE_KEYS) v[k] = val(params, k, String(st[k] ?? ({defaultAt3: '10', defaultAt5: '20'})[k]));
  v.delivery = val(params, 'delivery', st.delivery ? 'yes' : 'no');
  v.drivers = val(params, 'drivers', grabtDrives() ? 'grabt' : 'own');
  v.groupBuying = val(params, 'groupBuying', st.groupBuying === false ? 'no' : 'yes');
  for (const [d] of K.DAYS) { const h = st.hours[d]; v['o_' + d] = val(params, 'o_' + d, h ? h[0] : ''); v['c_' + d] = val(params, 'c_' + d, h ? h[1] : ''); }
  return {v, e: K.storeProblems(v)};
}
export function storeEditPage(ctx, params) {
  if (!may(ctx)) return noRight(BACK.store, 'Edit store');
  const {v, e} = storeState(ctx, params), show = params.get('check') === '1' || STORE_KEYS.some(k => params.has(k)) || K.DAYS.some(([d]) => params.has('o_' + d)), er = show ? e : {};
  const f = (id, label, param, error, helper) => editable(formField({id, label, value: v[param], error: error || '', helper: helper || ''}), id, param);
  const hrs = K.DAYS.map(([d, l]) => `<div class="form-field"><p class="field-label">${esc(l)}</p><div class="form-grid">${editable(formField({id: 'f-o-' + d, label: `${l} opens`, value: v['o_' + d], placeholder: 'Closed'}), 'f-o-' + d, 'o_' + d)}${editable(formField({id: 'f-c-' + d, label: `${l} closes`, value: v['c_' + d], placeholder: 'Closed', error: er['h_' + d] || ''}), 'f-c-' + d, 'c_' + d)}</div></div>`).join('');
  const from = params.get('from') === 'groups' ? 'groups' : '', back = from ? BACK.groups : BACK.store;
  const q = {...v, ...(from ? {from} : {}), run: '1'};
  return formPage({back, title: 'Edit store', lead: 'What customers see and the rules of group buying', message: er.hours ? notice({title: 'Check the hours', text: er.hours, tone: 'warning'}) : '',
    body: card('The store', `<div class="form-grid">${f('f-name', 'Name customers see (required)', 'name', er.name)}</div>`) + card('Opening hours', `<p class="card-text">Leave both times empty for a closed day. While the store is closed, customers do not see its offers.</p><div class="form-grid">${hrs}</div>`) +
      card('Delivery and pickup', (v.drivers === 'grabt' ? `<p class="card-text">Grabt sets these for Grabt delivery:</p>${facts([['Delivery fee', esc(money(grabtRates().fee * 100))], ['Smallest delivery order', esc(money(grabtRates().minOrder * 100))]])}` : '') + `<div class="form-grid"><div class="form-field"><p class="field-label">Delivery</p>${dd('delivery', 'Delivery', 'delivery', v.delivery, [{value: 'yes', label: 'Offered'}, {value: 'no', label: 'Pickup only'}])}</div><div class="form-field"><p class="field-label">Who delivers</p>${dd('drivers', 'Who delivers', 'drivers', v.drivers, [{value: 'own', label: 'Your own drivers'}, {value: 'grabt', label: 'A Grabt delivery office'}])}</div>${v.drivers === 'grabt' ? '' : f('f-fee', 'Delivery fee (SAR)', 'fee', er.fee) + f('f-single', 'Minimum order for delivery (SAR)', 'singleMin', er.singleMin, 'Goods only. 0 means no minimum.')}${f('f-from', 'Delivery time from (min)', 'fromMin', er.minutes)}${f('f-to', 'Delivery time to (min)', 'toMin', '')}${f('f-pf', 'Pickup time from (min)', 'pickupFrom', er.pickup)}${f('f-pt', 'Pickup time to (min)', 'pickupTo', '')}</div>`) +
      card('Group buying', `<div class="form-grid"><div class="form-field"><p class="field-label">Group buying</p>${dd('groupBuying', 'Group buying', 'groupBuying', v.groupBuying, [{value: 'yes', label: 'Offered'}, {value: 'no', label: 'Off'}])}</div>${f('f-km', 'Range (km)', 'rangeKm', er.rangeKm)}${f('f-min', 'Minimum group order (SAR)', 'minOrder', er.minOrder)}${f('f-gh', 'Group window (hours)', 'groupHours', er.groupHours)}${f('f-free', 'Free delivery from (members)', 'freeFrom', er.freeFrom)}${f('f-fine', 'Fine for leaving (SAR)', 'leaveFine', er.leaveFine)}${f('f-d3', 'Group discount at 3 members (%, 0 for none)', 'defaultAt3', er.defaultAt3, 'Every item can join a group. An item without its own group price gets this.')}${f('f-d5', 'Group discount at 5 members (%, 0 for none)', 'defaultAt5', er.defaultAt5, 'An item with its own group price gets the better of the two.')}</div>`),
    cancel: cancelTo(back), save: button({label: 'Save changes', variant: 'primary', route: 'f64.store-saving', query: q, disabled: !!Object.keys(e).length, title: Object.keys(e).length ? Object.values(e)[0] : ''})});
}
export function windowEditPage(ctx, params) {
  if (!may(ctx)) return noRight(BACK.store, 'Pickup window');
  const w = params.get('w') ? K.windowOf(ctx.M, params.get('w')) : null;
  if (params.get('w') && !w) return missingPage({back: BACK.store, title: 'Window not found'});
  const v = {id: w ? w.id : '', label: val(params, 'label', w ? w.label : ''), from: val(params, 'from', w ? w.from : ''), to: val(params, 'to', w ? w.to : ''), capacity: val(params, 'cap', w ? String(w.capacity) : ''), active: val(params, 'on', w ? (w.active ? 'yes' : 'no') : 'yes')};
  const e = K.windowProblems(ctx.M, v, v.id);
  // An error shows under a field the user has filled (the times once both are in), never under one not reached yet.
  const reached = {label: params.has('label'), time: params.has('to') || (!!w && params.has('from')), capacity: params.has('cap')}, er = Object.fromEntries(Object.entries(e).filter(([k]) => params.get('check') === '1' || reached[k]));
  const f = (id, label, param, value, error, helper) => editable(formField({id, label, value, error: error || '', helper: helper || ''}), id, param);
  return formPage({back: BACK.store, title: w ? `Edit ${w.label}` : 'Add a window', lead: ctx.sub,
    body: card('The window', `<div class="form-grid">${f('f-label', 'Name (required)', 'label', v.label, er.label)}${f('f-from', 'Starts (hh:mm)', 'from', v.from, er.time)}${f('f-to', 'Ends (hh:mm)', 'to', v.to, '')}${f('f-cap', 'Orders it can take', 'cap', v.capacity, er.capacity, 'A full window cannot be chosen.')}<div class="form-field"><p class="field-label">In the shop</p>${dd('on', 'In the shop', 'on', v.active, [{value: 'yes', label: 'On: customers can choose it'}, {value: 'no', label: 'Off: customers cannot choose it'}])}</div></div>`),
    cancel: cancelTo(BACK.store), save: button({label: w ? 'Save changes' : 'Add window', variant: 'primary', route: 'f64.window-saving', query: {w: w ? w.id : '', label: v.label, from: v.from, to: v.to, cap: v.capacity, on: v.active, run: '1'}, disabled: !!Object.keys(e).length, title: Object.keys(e).length ? Object.values(e)[0] : ''})});
}

// ---------- money ----------
export function moneyTab(ctx, params, f) {
  const M = ctx.M, days = X.daysOf(M, f.S);
  // What is not settled yet between the store and Grabt: above 0 Grabt owes the store, below 0 the store owes Grabt.
  const open = days.filter(d => d.status !== 'paid'), t = X.totalsOfDays(open), net = t.bank, settled = open.reduce((n, d) => n + d.settled, 0);
  const fees = !!paidSince() || days.some(d => d.fee), who = !net ? 'All settled' : net < 0 ? 'You owe Grabt' : 'Grabt owes you';
  const owner = acts('settings.change');
  const line = (name, value) => `<div><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`;
  const body = `<aside class="entry-summary"><p class="entry-total"><strong>${esc(money(Math.abs(net)))}</strong><span>${open.length ? `Not settled yet · ${open.length} ${open.length === 1 ? 'day' : 'days'}` : 'Nothing is open'}</span></p><dl>` +
    line('Paid online, held by Grabt', money(t.sales - t.cash)) +
    (t.fee || paidSince() ? line(`Commission: ${K.commissionNow()}%, ${K.lowNow().rate}% under ${K.lowNow().under}% off (${money(open.filter(d => d.fee).reduce((n, d) => n + d.sales - d.delivery, 0))})`, `− ${money(t.fee)}`) : line('Commission', 'None during the trial')) +
    (t.refunds ? line('Refunds Grabt gave your shoppers', `− ${money(t.refunds)}`) : '') +
    (t.serviceBack ? line('Service fees you gave back on returns', money(t.serviceBack)) : '') +
    (settled ? line('Already paid to Grabt', money(settled)) : '') + line(who, money(Math.abs(net))) + '</dl></aside>';
  const sum = part('balance', who, !net ? 'Nothing is waiting.' : net > 0 ? 'Paid to your bank after each day ends, once Grabt approves it.' : owner ? 'Pay it now, or it is taken from your next payout.' : 'The owner can pay it now, or it is taken from the next payout.', body,
    net < 0 && owner ? button({label: 'Pay now', variant: 'primary', route: 'f65.pay', query: {due: 1}}) : '');
  const q = val(params, 'q'), mst = val(params, 'mst', 'all');
  const rows = days.map(d => {
    const lab = K.payoutLabel[d.status], balance = d.bank - d.settled; // what the day itself came to
    const note = d.status === 'held' && d.hold ? d.hold.reason : d.releaseNote ? 'Hold released: ' + d.releaseNote : d.date >= TODAY_ISO && d.status === 'expected' ? 'After the day ends' : d.paidOn ? 'Received ' + showDate(d.paidOn) : '';
    const back = [d.refunds ? `Grabt refunded ${money(d.refunds)}` : '', d.serviceBack ? `Service fee you gave back ${money(d.serviceBack)}` : ''].filter(Boolean).join(' · ');
    return {text: [showDate(d.date), d.date, d.ref || '', lab[1]].join(' '), f: {mst: d.status},
      cells: [textCell(showDate(d.date), [`${d.orders} ${d.orders === 1 ? 'order' : 'orders'}`, d.ref, note, back].filter(Boolean).join(' · ')), numCell(money(d.sales), d.delivery ? `Delivery ${money(d.delivery)}` : ''), numCell(money(d.cash)),
        ...(fees ? [numCell(money(d.fee))] : []), numCell(balance ? `${balance < 0 ? 'To Grabt' : 'To you'} ${money(Math.abs(balance))}` : '—'), statusCell(lab)]};
  });
  const list = pagedTable({label: 'Balance by day', cols: [['Day', 'minmax(0,1.5fr)'], ['Online sales', 'minmax(0,1fr)'], ['Cash you took', 'minmax(0,1fr)'], ...(fees ? [['Commission', 'minmax(0,0.8fr)']] : []), ['Balance', 'minmax(0,1.2fr)'], ['Status', 'minmax(0,1fr)']],
    rows: shownRows(rows, {q, picked: {mst}}), page: params.get('page'), noun: ['day', 'days'], empty: days.length ? noRows('money') : {title: 'No marketplace sales yet', text: 'A collected order adds to its day here.', lead: 'wallet'}});
  const all = X.totalsOfDays(days);
  const byDay = wide('days', 'By day', `Marketplace sales ${money(all.sales)} in ${all.orders} ${all.orders === 1 ? 'order' : 'orders'}. ` + (fees ? `Cash your drivers or counter took is yours already; only the commission and service fee on it are counted.` : 'Cash your drivers or counter took is yours already.'),
    filterBar({q, search: 'Search day or reference', filters: [{id: 'mst', label: 'Status', value: mst, options: optionsOf('All statuses', Object.entries(K.payoutLabel).map(([value, l]) => ({value, label: l[1]})))}]}) + list);
  const where = O.marketOf(ctx.O).paused || (net < 0 && owner) ? '' : `<div class="role-note">${notice({title: 'View only', text: 'The money is confirmed in Finance, by the owner or the Finance role. A confirmed day shows here as paid.', tone: 'info'})}</div>`;
  return where + sum + byDay;
}

// ---------- the Store tab (owner, 26 and 27 Nov 2026): the store's setup as in the approved sample, then the results (what sold, what it earned, what to do next) ----------
// Under a sold count: one place is named alone.
const soldWhere = out => (out.till && out.market ? where(out) : out.till ? 'All at the till' : out.market ? 'All in the marketplace' : '');
const where = out => `${out.till} at the till · ${out.market} in the marketplace`;
const lowRating = rt => !!rt && rt.count >= 2 && Number(rt.average) < 3;
const resultState = r => (r.offer.status === 'ended' ? ['neutral', 'Ended'] : X.VERDICT[r.verdict]);
const VERDICTS = [['soldout', 'Sold out'], ['well', 'Selling well'], ['slow', 'Slow'], ['paused', 'Paused'], ['over', 'To close']];
export function storeTab(ctx, params, f) {
  const q = val(params, 'q'), ist = val(params, 'ist', 'all');
  const all = X.resultsOf(ctx.M, f.S, ctx.demo, ctx.O), t = X.resultTotals(all);
  const sum = figures('Results', [{name: 'Units sold on offer', value: String(t.units), note: where(t)}, {name: 'Revenue before tax', value: money(t.revenue), note: n1(t.offers, 'offer took effect', 'offers took effect')},
    {name: 'Given up', value: money(t.given), note: 'Against the full price'}, {name: 'Margin made', value: money(t.margin), note: 'Revenue less batch cost'}]);
  const notes = X.healthOf(ctx.M, f.S, ctx.demo, ctx.O);
  const LAB = {orders: 'View orders', group: 'View offers', baskets: 'View baskets'};
  const attention = wide('attention', 'Needs attention', 'The most urgent first.', notes.length
    ? `<div class="panel">${workList(notes.map(n => ({tone: n.tone === 'danger' ? 'danger' : n.tone === 'warning' ? 'warning' : 'info', title: n.title, text: n.text, action: n.action || LAB[(n.query || {}).tab || (n.query || {}).type] || 'View', route: n.route, query: n.query})))}</div>`
    : '<div class="panel"><p class="card-text">Nothing needs attention: the shop and Inventory agree.</p></div>');
  // The store as customers see it first, as in the approved sample; then how the offers are doing as a whole. Each offer's result is on Offers.
  return storeSetup(ctx, params, f) + `<section class="store-results" aria-labelledby="results-title"><h2 class="store-results-title" id="results-title">Results</h2>${sum}${attention}</section>`;
}
// Every offer that took effect and what came of it: the Results view of Offers (owner, 13 Dec 2026).
export function resultsList(ctx, params, viewPick) {
  const q = val(params, 'q'), ist = val(params, 'ist', 'all'), S = ctx.S || loadSales();
  const all = X.resultsOf(ctx.M, S, ctx.demo, ctx.O);
  const rows = all.map(r => {
    const o = r.offer, rt = ratingOfBatch(o.batch, S);
    return {text: `${o.product} ${o.id} ${o.batch}`, f: {ist: r.verdict === 'slow-soon' ? 'slow' : r.verdict},
      cells: [nameCell({title: o.product, sub: `${o.id} · ${o.rate}% off${lowRating(rt) ? ' · low rating' : ''}`, image: photoOf(ctx, o.productCode), route: 'f54.outcome-detail', query: {offer: o.id}, sr: o.id}),
        numCell(r.out.units, soldWhere(r.out)), numCell(r.left, o.status === 'ended' ? 'at the end' : r.days !== null ? n1(r.days, 'day left', 'days left') : ''), numCell(money(r.out.revenue)), numCell(money(r.out.margin)), statusCell(resultState(r)),
        menuCell(`res-${o.id}`, `Actions for ${o.id}`, [{label: 'View result', icon: 'chart', route: 'f54.outcome-detail', query: {offer: o.id}}, {label: 'View offer', icon: 'percent', route: 'f8.discount-detail', query: {offer: o.id}}])]};
  });
  return filterBar({q, search: 'Search offer, product or batch', filters: [viewPick, {id: 'ist', label: 'Status', value: ist, options: optionsOf('All statuses', VERDICTS.map(([value, label]) => ({value, label})))}]}) +
    pagedTable({label: 'Results by offer', cols: [['Offer', 'minmax(0,1.8fr)'], ['Sold', 'minmax(0,1.2fr)'], ['Left', 'minmax(0,0.8fr)'], ['Revenue', 'minmax(0,1fr)'], ['Margin', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)'], ['Actions', 'var(--rt-control)']],
      rows: shownRows(rows, {q, picked: {ist}}), page: params.get('page'), noun: ['offer', 'offers'], empty: all.length ? {title: 'Nothing matches', text: 'Try another word, or clear the search and filters.', action: button({label: 'Clear search and filters', variant: 'secondary', route: 'f8.open-active', query: {view: 'results'}}), lead: 'search'} : {title: 'No result yet', text: 'A result appears when a discount is approved.', lead: 'percent'}});
}
export function resultPage(ctx, params) {
  const r = X.resultsOf(ctx.M, ctx.S, ctx.demo, ctx.O).find(x => x.offer.id === params.get('offer'));
  if (!r) return missingPage({back: BACK.results, title: 'Result not found', text: 'Only approved offers have a result. Open it from Offers.'});
  const o = r.offer, out = r.out, rt = ratingOfBatch(o.batch, ctx.S);
  const read = out.units === 0 ? 'Nothing has sold at the offer price yet.' : `${n1(out.units, 'unit', 'units')} sold at the offer price. ${out.units === 1 ? 'Its' : 'Their'} cost, ${money(out.cost)}, came back as ${money(out.revenue)} of revenue. ${money(out.given)} was given up against the full price.`;
  const now = r.open ? [['Waiting to be collected', String(r.reserved)], ['Not collected', String(r.missed)], ['Units left now', String(r.left)], r.days !== null ? ['Days left', String(r.days)] : null, ['Sold through', `${r.through}%`]] : [['Ended', o.endedOn ? showDate(o.endedOn) : 'The batch sold out or expired'], ['Units left at the end', String(r.left)], ['Sold through', `${r.through}%`]];
  return recordPage(recordHead({back: BACK.results, title: `Result of ${o.id}`, image: photoOf(ctx, o.productCode), state: resultState(r), line: `${o.product} · ${o.batch}`, menuHtml: moreMenu('page-more', 'Result actions', [{label: 'View offer', icon: 'percent', route: 'f8.discount-detail', query: {offer: o.id}}])}),
    notice({title: 'What it means', text: read, tone: out.units ? 'info' : 'warning'}),
    part('decision', 'The decision', '', factsPanel([['Discount', `${o.rate}% off, ${money(O.priceAt(o.original, o.rate))} instead of ${money(o.original)}`], ['Asked by', o.by], ['Approved by', o.decidedBy || ''], ['Approved on', showDate(o.decidedOn)], o.startUnits != null ? ['Units when approved', String(o.startUnits)] : null])),
    part('sold', 'What sold', '', factsPanel([['Units sold on offer', String(out.units)], ['At the till', String(out.till)], ['In the marketplace', String(out.market)], ['Sales', String(out.sales)], ['Revenue before tax', money(out.revenue)], ['Same units at full price', money(out.fullPrice)], ['Given up', money(out.given)], ['Cost of those units', money(out.cost)], ['Margin made', `<strong>${money(out.margin)}</strong>`, 'html']])),
    part('stands', r.open ? 'Where it stands' : 'How it finished', '', factsPanel([...now, rt ? ['Customer rating', `${rt.average} of 5, ${n1(rt.count, 'rating', 'ratings')}`] : null])));
}

// ---------- writes (url routes that change data, then go back to a list) ----------
const listFilters = () => Object.fromEntries([...new URLSearchParams(location.search)].filter(([k, v]) => ['src', 'st', 'q'].includes(k) && v));
const R = (ctx, ok, tab, saved, failRoute, failQuery) => (ok && tab === 'orders' ? goTo('f62.orders', {saved, ...listFilters()}) : goTo(ok ? 'f64.listings' : failRoute, ok ? {tab, saved} : failQuery));
const toOffer = (ctx, code, saved) => { const o = offerFor(ctx, code); goTo(o ? 'f8.discount-detail' : 'f8.open-active', {...(o ? {offer: o.id} : {}), ...(saved ? {saved} : {})}); };
const toBaskets = (ctx, id, saved) => { const b = ctx.M.baskets.find(x => x.id === id), ph = b ? K.basketPhase(b) : 'live';
  const tab = ph === 'ended' || ph === 'withdrawn' ? 'ended' : b && ph === 'live' && K.basketBlock(ctx.M, b, ctx.demo, ctx.O) ? 'action' : 'live';
  goTo('f8.open-active', {type: 'baskets', tab, ...(saved ? {saved} : {})}); };
export function writes(ctx, route, params) {
  const run = params.get('run') === '1', M = ctx.M, S = ctx.S, b = by(), T = ctx.T;
  const ord = orderIn(ctx, params);
  const map = {
    'f64.store-saving': () => { const q = {}; for (const [k, v] of params) q[k] = v; const r = K.saveStore(M, {...q, delivery: q.delivery === 'yes'}, b, T); R(ctx, !r.error, q.from === 'groups' ? 'groups' : 'store', 'store', 'f64.store-edit', {...q, check: '1'}); },
    'f64.window-saving': () => { const r = K.saveWindow(M, {id: params.get('w') || '', label: params.get('label') || '', from: params.get('from') || '', to: params.get('to') || '', capacity: params.get('cap') || '', active: params.get('on') !== 'no'}, b, T); R(ctx, !r.error, 'store', 'window', 'f64.window-edit', {w: params.get('w') || '', label: params.get('label') || '', from: params.get('from') || '', to: params.get('to') || '', cap: params.get('cap') || '', on: params.get('on') || 'yes', check: '1'}); },
    'f64.window-remove': () => { const r = K.removeWindow(M, params.get('w') || '', b, X.windowLoadOf(S, params.get('w') || ''), T); R(ctx, !r.error, 'store', 'windowRemoved', 'f64.listings', {tab: 'store'}); },
    'f64.order-picked': () => { const r = ord ? X.pickAll(S, ord, b, T) : {error: 'x'}; R(ctx, !r.error, 'orders', 'picked', 'f62.orders', {}); },
    'f64.order-handing': () => { const r = ord ? X.handOverByCode(S, ctx.demo, ord, {code: params.get('code') || '', recipient: params.get('who') || '', tendered: params.get('tend') || ''}, b, T) : {error: 'x'}; R(ctx, !r.error, 'orders', ord && silent(ord) ? 'handedGroup' : 'handed', 'f64.order-handover', {order: params.get('order') || '', code: params.get('code') || '', who: params.get('who') || '', check: '1'}); },
    'f64.order-missed': () => { const r = ord ? X.markMissed(S, ord, b, T) : {error: 'x'}; R(ctx, !r.error, 'orders', 'missed', 'f62.orders', {}); },
    'f64.order-cancelling': () => { const r = ord ? X.cancelWithReason(S, ord, params.get('why') || '', b, T) : {error: 'x'}; R(ctx, !r.error, 'orders', ord && silent(ord) ? 'cancelledGroup' : 'cancelled', 'f64.order-cancel', {order: params.get('order') || '', why: params.get('why') || '', check: '1'}); },
    'f64.order-substituting': () => { const r = ord ? X.substituteLine(S, ctx.demo, ctx.O, ord, {from: params.get('from') || '', to: params.get('to') || '', reason: params.get('why') || ''}, b, T) : {error: 'x'}; R(ctx, !r.error, 'orders', ord && silent(ord) ? 'replacedGroup' : 'replaced', 'f64.order-substitute', {order: params.get('order') || '', from: params.get('from') || '', to: params.get('to') || '', why: params.get('why') || '', check: '1'}); },
    'f64.group-rules-saving': () => { const code = params.get('code') || '', o = ctx.O.offers.find(x => x.batch === inventoryCodeOf(code) && x.status === 'approved') || null; const steps = [1, 2, 3].map(i => ({buyers: Number(params.get('b' + i)), rate: Number(params.get('r' + i))})).filter(s => s.buyers || s.rate); const r = K.setGroupPrice(M, ctx.O, o, steps, b, T); if (r.error) { const back = {}; for (const [k, v] of params) back[k] = v; goTo('f64.group-rules', back); } else toOffer(ctx, code, 'groupPrice'); },
    'f64.group-price-remove': () => { const code = params.get('code') || '', o = ctx.O.offers.find(x => x.batch === inventoryCodeOf(code) && x.status === 'approved') || null; const r = K.removeGroupPrice(M, ctx.O, o, b, T); toOffer(ctx, code, r.error ? '' : 'groupPriceRemoved'); },
    'f64.group-extending': () => { const id = params.get('id') || ''; const r = K.extendRound(M, id, params.get('h') || '', b, T); goTo('f64.group-view', {id, ...(r.error ? {} : {saved: 'groupExtended'})}); },
    'f64.group-stopping': () => { const id = params.get('id') || ''; const r = K.stopRound(M, id, params.get('why') || '', b, T); if (r.error) goTo('f64.group-stop', {id, why: params.get('why') || '', check: '1'}); else goTo('f64.group-view', {id, saved: 'groupStopped'}); },
    'f64.group-closing': () => { const id = params.get('id') || ''; const r = X.closeRound(M, S, ctx.demo, ctx.O, id, b, T); if (r.error) goTo('f64.group-close', {id}); else goTo('f64.group-view', {id, saved: 'groupClosed'}); },
    'f64.basket-saving': () => { const q = basketState(ctx, params, params.get('b') ? M.baskets.find(x => x.id === params.get('b')) : null); const r = K.saveBasket(M, q.v, b, T, ctx.demo, ctx.O); const back = {}; for (const [k, v] of params) back[k] = v; if (r.error) goTo('f64.basket-form', {...back, check: '1'}); else toBaskets(ctx, r.basket.id, 'basket'); },
    'f64.basket-withdraw': () => { const id = params.get('b') || ''; const r = K.withdrawBasket(M, M.baskets.find(x => x.id === id), b, T); toBaskets(ctx, id, r.error ? '' : 'basketWithdrawn'); },
    'f64.basket-restore': () => { const id = params.get('b') || ''; const r = K.restoreBasket(M, M.baskets.find(x => x.id === id), b, T); toBaskets(ctx, id, r.error ? '' : 'basketRestored'); },
    'f64.promo-saving': () => { const r = K.savePromo(M, {id: params.get('p') || '', code: params.get('code') || '', item: params.get('item') || '', rate: params.get('rate') || '', from: params.get('from') || '', to: params.get('to') || ''}, b, T, ctx.demo, ctx.O); const back = {}; for (const [k, v] of params) back[k] = v; if (r.error) goTo('f64.promo-form', {...back, check: '1'}); else toOffer(ctx, r.promo.item, 'promo'); },
    'f64.promo-cancel': () => { const p = M.promos.find(x => x.id === params.get('p')); const r = K.cancelPromo(M, p, b, T); if (params.get('back') === 'codes') goTo('f64.promo-codes', r.error ? {} : {saved: 'promoCancelled'}); else toOffer(ctx, p ? p.item : '', r.error ? '' : 'promoCancelled'); }};
  if (!map[route]) return false;
  if (!run) { goTo('f64.listings', {}); return true; }
  map[route](); return true;
}
export const pages = {'f64.order-handover': handoverPage, 'f64.order-cancel': cancelPage, 'f64.order-substitute': substitutePage, 'f64.group-rules': groupRulesPage, 'f64.group-view': groupViewPage, 'f64.group-close': groupClosePage, 'f64.group-extend': groupExtendPage, 'f64.group-stop': groupStopPage, 'f64.basket-form': basketFormPage, 'f64.promo-form': promoFormPage, 'f64.promo-codes': promoCodesPage, 'f64.store-edit': storeEditPage, 'f64.window-edit': windowEditPage, 'f64.order-find': orderFindPage, 'f54.outcome-detail': resultPage};
export const TABS_MORE = {store: storeTab, groups: groupsTab, money: moneyTab};
export const TOASTS_MORE = {feepaid: 'Paid: nothing is owed to Grabt', sent: 'Out for delivery with the driver', delivered: 'Delivered: the sale is recorded and the customer is told', failed: 'Failed delivery recorded: choose a new time or cancel', resched: 'New delivery time saved', replacedGroup: 'Item replaced', store: 'Store saved: customers see it now', window: 'Pickup window saved', windowRemoved: 'Pickup window removed', picked: 'Order marked as picked', handed: 'Handed over: the customer sees it as collected', handedGroup: 'Handed over: the sale is recorded', missed: 'Marked as not collected: the units are back on the shelf', cancelled: 'Order cancelled: the customer sees your reason', cancelledGroup: 'Order cancelled: the units are back on the shelf', replaced: 'Item replaced: the customer sees why', groupPrice: 'Group price saved: members see it in the shop', groupPriceRemoved: 'Group price removed: members pay the offer price', groupExtended: 'Group extended', groupStopped: 'Group ended: nothing is charged', groupClosed: 'Group closed: a delivery order for each member is in Orders', deliveredGroup: 'Delivered: the sale is recorded', basket: 'Basket saved', basketWithdrawn: 'Basket withdrawn from the shop', basketRestored: 'Basket is back', hiddenStop: 'Hidden from customers. What needed the offer ended too', endedStop: 'Offer ended. What needed it ended too', promo: 'Promotion saved', promoCancelled: 'Promo code ended'};
