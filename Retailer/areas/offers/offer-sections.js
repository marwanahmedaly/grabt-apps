// What moved into Offers from the old Groups, Promotions and Baskets tabs (plan 26 Nov 2026, step 5): on the offer page, its group price and its promo
// codes with every action they had; in the Offers list, the baskets as their own rows. The actions are still routes of flow 64 (areas/market).
import {esc, button} from '../../components/ui.js';
import {by, card, facts} from '../team/team-frame.js';
import {nameCell, part, wide} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, menuCell, factsPanel} from '../../components/list-parts.js';
import * as O from '../../components/offers-data.js';
import * as K from '../../components/market-store.js';
import {shopCodeOf, inventoryCodeOf} from '../../components/market-data.js';
import {endCodeAsk, photoOf} from '../market/market-more.js';
import * as X from '../../components/market-ops.js';
import {loadSales} from '../../components/sales-data.js';

const {money, showDate} = O;
const n1 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const text = t => `<p class="card-text">${esc(t)}</p>`;

// The offer that the item's group and codes are shown on: the open one on the batch, else the latest.
const ownerOf = (Of, batch) => O.openOfferOf(Of, batch) || Of.offers.find(o => o.batch === batch) || null;
const owns = (ctx, o) => { const x = ownerOf(ctx.O, o.batch); return !!x && x.id === o.id; };
// For the "Has group price" and "Has promo code" filters: asked for with a waiting request, or on the offer now (an expired group can still be extended).
export function offerHas(ctx, o, kind) {
  if (['pending', 'returned'].includes(o.status)) return !!o.extra && o.extra.type === kind;
  if (o.status !== 'approved' || !owns(ctx, o)) return false;
  const code = shopCodeOf(o.batch);
  return kind === 'group' ? K.groupPriceOf(ctx.M, code).length > 0 : K.currentPromosOf(ctx.M, code).length > 0;
}
// The codes an offer can be found by in the list search.
export const codesOf = (ctx, o) => [...(o.extra && o.extra.code ? [o.extra.code] : []), ...(o.status === 'approved' && owns(ctx, o) ? K.currentPromosOf(ctx.M, shopCodeOf(o.batch)).map(p => p.code) : [])];

// The offer's group price: the rates the branch's group adds to this offer when it has enough members. The group itself is run from the Groups tab.
function groupPart(ctx, o, code, live, can, dots) {
  const M = ctx.M, steps = K.groupPriceOf(M, code);
  if (o.status !== 'approved') return '';
  const rows = steps.map(s => [`From ${s.buyers} members`, `<strong>${s.rate}% off</strong> · ${esc(money(O.priceAt(o.original, s.rate)))}`, 'html']);
  const r = K.openRound(M), holders = r ? r.members.filter(m => m.lines.some(l => l.code === code)) : [];
  if (r) rows.push(['In the open group', holders.length ? `${n1(holders.length, 'member', 'members')} · ${n1(holders.reduce((n, m) => n + m.lines.filter(l => l.code === code).reduce((k, l) => k + l.qty, 0), 0), 'unit', 'units')} of this product` : 'No one has added this product']);
  const blocked = K.groupBlocked(M, code), room = K.noGroupRoom(o);
  let note = '', action = '';
  const act = (label, lead) => button({label, variant: 'ghost', compact: true, route: 'f64.group-rules', query: {code}, lead});
  if (can && live) {
    if (steps.length) { action = act('Edit group price', 'pencil'); dots.push({label: 'Remove group price', icon: 'trash', route: 'f64.group-price-remove', query: {code, run: '1'}}); }
    else if (blocked || room) note = blocked || room;
    else if (!o.listed) note = 'Show the offer to customers to set a group price.';
    else action = act('Set a group price', 'plus');
  }
  dots.push({label: 'View groups', icon: 'users', route: 'f64.listings', query: {tab: 'groups'}});
  // A group buys only what the shop shows now.
  const sold = live && o.listed;
  const lead = !sold ? `${steps.length ? 'The group price does not apply now' : 'No group price'}. A group can buy this product only while the offer is selling and shown to customers.` : steps.length ? 'In the branch’s group this product gets cheaper as members join. Below the first step they pay the offer price.' : `No group price. A group can still buy this product, at the offer price of ${o.rate}% off.`;
  return part('group-price', 'Group price', lead, (rows.length ? factsPanel(rows) : '') + (note ? text(note) : '') || text('No group price on this offer.'), action);
}

function codePart(ctx, o, code, live, can, dots, dialogs, params) {
  const M = ctx.M, list = M.promos.filter(p => p.item === code);
  if (!list.length && o.status !== 'approved') return '';
  const rows = list.map(p => {
    const ph = K.promoPhase(p), open = ['live', 'scheduled'].includes(ph), edit = can && live && !p.standing && open, end = can && (live || p.standing) && open;
    if (end) dialogs.push(endCodeAsk(p));
    return {cells: [nameCell({title: p.code, sub: ph === 'cancelled' && p.cancelledBy ? `${p.id} · ended by ${p.cancelledBy}${p.why ? `: ${p.why}` : ''}` : p.standing ? `${p.id} · standing code` : `${p.id} · by ${p.by}`, ...(edit ? {route: 'f64.promo-form', query: {p: p.id}} : {})}), statusCell(K.PROMO_LABEL[ph]),
      numCell(`${p.rate}% off`, money(O.priceAt(o.original, p.rate))), textCell(showDate(p.from), 'to ' + showDate(p.to)),
      menuCell(`code-${p.id}`, `Actions for ${p.code}`, [edit ? {label: 'Edit code', icon: 'pencil', route: 'f64.promo-form', query: {p: p.id}} : null, end ? {label: 'End code', icon: 'x', open: `end-${p.id}`, danger: true} : null])]};
  });
  const blocked = o.status === 'approved' ? K.codeBlocked(M, code) : '';
  if (can && live && !blocked && o.listed) dots.push({label: 'New promo code', icon: 'plus', route: 'f64.promo-form', query: {item: code}});
  // A current code needs no explanation; an open group does.
  const why = blocked || (o.listed ? '' : 'Show the offer to customers to make a promo code.');
  const note = can && live && why && !K.currentPromosOf(M, code).length ? why : '';
  const body = pagedTable({label: 'Promo codes of this offer', cols: [['Code', 'minmax(0,1.6fr)'], ['Status', 'minmax(0,1fr)'], ['With the code', 'minmax(0,1fr)'], ['Days', 'minmax(0,1.1fr)'], ['Actions', 'var(--rt-control)']],
    rows, page: params.get('cp'), param: 'cp', noun: ['code', 'codes'], empty: {title: 'No promo code', text: note || 'A promo code gives customers a further discount.', lead: 'percent'}});
  return wide('promo-codes', 'Promo code', list.length ? note : '', body);
}

// The group price and the codes of an offer: their parts, the actions that go behind the page's three dots, and their confirm windows.
export function extraParts(ctx, o, params) {
  const dots = [], dialogs = [];
  if (!owns(ctx, o)) return {html: '', dots, dialogs: ''};
  const code = shopCodeOf(o.batch), live = O.isLive(o, ctx.demo), can = K.mayRun(ctx.T, by());
  const html = groupPart(ctx, o, code, live, can, dots) + codePart(ctx, o, code, live, can, dots, dialogs, params);
  return {html, dots, dialogs: dialogs.join('')};
}

// ---------- what stops with an offer ----------
// Named before the offer is ended or hidden (plan section 6). '' when nothing depends on it.
export function stopsCard(ctx, o, intro) {
  const d = K.dependantsOf(ctx.M, o); if (!K.hasDependants(d)) return '';
  const rows = [];
  if (d.step) rows.push(['Group price', 'Removed.']);
  if (d.group) rows.push([`Open group ${d.group.round.id}`, `${n1(d.group.members.length, 'member has', 'members have')} this product in their items. It is taken out of their order; their other items stay. The shop customer is told.`]);
  for (const p of d.codes) rows.push([`Promo code ${p.code}`, 'Ended. This code cannot be used again.']);
  for (const b of d.baskets) rows.push([`Basket ${b.id}`, esc(`${b.title} leaves the shop. It can be put back until ${showDate(b.to)}, and shows only while each of its products is on offer.`)]);
  const orders = d.group && K.mayRun(ctx.T, by()) && !X.closeRoundProblem(ctx.M, loadSales(), ctx.demo, ctx.O, d.group.round);
  return card('What ends with it', text(intro) + facts(rows) + (orders ? text('To give the members their orders with this product, close the group first.') + `<div class="btn-row">${button({label: 'Close group and make orders', variant: 'secondary', route: 'f64.group-close', query: {id: d.group.round.id}})}</div>` : ''));
}

// ---------- baskets in the list ----------
export const basketItems = (ctx, b) => b.items.map(c => { const x = ctx.O.offers.find(o => o.batch === inventoryCodeOf(c) && o.status === 'approved'); return (x && x.product) || (O.batchOf(ctx.demo, inventoryCodeOf(c)) || {}).product || c; });
// Which status a basket is listed under: a live basket customers cannot see needs action.
export function basketBucket(ctx, b) {
  const ph = K.basketPhase(b);
  if (ph === 'ended' || ph === 'withdrawn') return 'ended';
  return ph === 'live' && K.basketBlock(ctx.M, b, ctx.demo, ctx.O) ? 'action' : 'live';
}
export const basketShowing = (ctx, b) => K.basketPhase(b) === 'live' && !K.basketBlock(ctx.M, b, ctx.demo, ctx.O) && !O.marketOf(ctx.O).paused;
// A basket's row in the list. pickup: the list of baskets alone shows the pickup window where offers show what sold.
export function basketRow(ctx, b, {pickup = false} = {}) {
  const M = ctx.M, can = K.mayRun(ctx.T, by()), ph = K.basketPhase(b), fg = K.basketFigures(M, b.items, b.rate, ctx.demo, ctx.O), block = K.basketBlock(M, b, ctx.demo, ctx.O), w = K.windowOf(M, b.pickup);
  const editable = can && ['live', 'scheduled'].includes(ph);
  const acts = [];
  if (editable) acts.push({label: 'Edit basket', icon: 'pencil', route: 'f64.basket-form', query: {b: b.id}}, {label: 'Withdraw basket', icon: 'pause', route: 'f64.basket-withdraw', query: {b: b.id, run: '1'}});
  if (can && ph === 'withdrawn' && b.to >= O.TODAY_ISO) acts.push({label: 'Put basket back', icon: 'undo', route: 'f64.basket-restore', query: {b: b.id, run: '1'}});
  const status = block ? ['danger', 'Not showing'] : ph === 'live' && O.marketOf(ctx.O).paused ? ['warning', 'Hidden'] : K.PHASE_LABEL[ph];
  const item = inventoryCodeOf(b.items[0] || ''), first = (ctx.O.offers.find(o => o.batch === item) || {}).productCode || (O.batchOf(ctx.demo, item) || {}).productCode;
  const name = nameCell({title: b.title, sub: `${b.id} · ${block || n1(b.items.length, 'item', 'items')}${ph === 'withdrawn' ?` · withdrawn by ${b.withdrawnBy}${b.why ? `: ${b.why}` : ''}` : ''}`, image: photoOf(ctx, first),
    ...(editable ? {route: 'f64.basket-form', query: {b: b.id}, sr: b.id} : {})});
  const price = numCell(fg.missing.length ? 'Not priced' : money(fg.price), `${b.rate}% off${(b.steps || [])[1] ? ' + group price' : ''}`);
  return {cells: [name, price, pickup ? textCell(w ? w.label : 'Not set') : numCell('—'), textCell(showDate(b.to), ph === 'scheduled' ? 'from ' + showDate(b.from) : ''), statusCell(status), menuCell(`bsk-${b.id}`, `Actions for ${b.title}`, acts)]};
}
