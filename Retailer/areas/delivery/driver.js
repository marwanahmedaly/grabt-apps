// The driver's screens, made for a phone (roles plan section 9, step 12; samples system/look/ driver, drop-assigned, drop, drop-done, drop-failed and
// driver-cash). A driver sees only their own deliveries: what is left in the order to do it, one delivery at a time, the code at the door, and the
// cash they still hold. Every step is checked again by components/delivery-ops.js when it is saved.
import {goTo} from '../../components/app.js';
import {esc, button, chip, emptyBlock, notice, formField} from '../../components/ui.js';
import {pageHead, moreMenu, nameCell, figures, panel, panelHead, facts, wide, workList, choiceCards, icon} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, missingPage} from '../../components/list-parts.js';
import {CURRENT_USER, showDate, loadDemo} from '../../components/demo-data.js';
import {orderOf, isDelivery, handoverLines, withOffers, lineAmountOf, deliveryFeeOf, serviceFeeOf, handoverTotal, deliveryDue, deliveryLate, marketPayText, orderStage, isMarketOrder, unitsOf, loadSales, DELIVERY_REASONS, MAX_ATTEMPTS, TODAY_ISO} from '../../components/sales-data.js';
import {stopsOf, finishedToday, startDelivery, deliverByDriver, deliverProblems, failByDriver, cashOrdersOf, owedBy, cashAtDoor, deliveryCodeOf, phoneOf, differenceText} from '../../components/delivery-ops.js';
import {money, n1, actor, sourceOf, areaOf, paidInShop, lastTry, tickLine, entryPart, entryForm, saveButton, say, radio, ticked, typed} from './bits.js';

const MINE = 'f68.mine';
const BACK = {label: 'My deliveries', route: MINE};
const unitsText = (demo, o) => n1(unitsOf(handoverLines(o)), 'item', 'items');
const payNote = (demo, o) => (paidInShop(o) ? 'paid in the shop' : `collect ${money(handoverTotal(demo, o))}`);
const dueText = o => (o.pickup === TODAY_ISO ? deliveryDue(o) || 'Today' : showDate(o.pickup));
const notMine = () => missingPage(BACK, 'This delivery is not yours', 'It is not on your list. The dispatcher gives deliveries to drivers.');
// The order of the address, only when it is on this driver's list or they finished it.
const ownOrder = (ctx, params) => { const o = orderOf(ctx.S, params.get('order') || ''); return o && isDelivery(o) && (o.delivery.driver === CURRENT_USER.name || o.delivery.attempts.some(a => a.driver === CURRENT_USER.name)) ? o : null; };

function minePage(ctx) {
  const S = ctx.S, me = CURRENT_USER.name, stops = stopsOf(S, me), done = finishedToday(S, me), delivered = done.filter(d => d.ok).length;
  const rows = stops.map(o => {
    const late = deliveryLate(S, o), out = o.delivery.state === 'out';
    return {tone: late ? 'danger' : out ? 'warning' : 'info', title: o.id, line: o.delivery.address, text: `${o.id} · ${unitsText(ctx.demo, o)} · ${payNote(ctx.demo, o)}`,
      when: late ? 'Late' : out ? 'On the way' : dueText(o), action: 'View', route: 'f68.drop', query: {order: o.id}};
  });
  const first = stops[0];
  const main = first ? button({label: first.delivery.state === 'out' ? 'Continue delivery' : 'Start next delivery', variant: 'primary', route: 'f68.drop', query: {order: first.id}, lead: 'scooter'}) : '';
  const list = rows.length ? panel(panelHead('In order', 'The most urgent first') + workList(rows))
    : emptyBlock({title: 'No delivery for you now', text: 'A delivery shows here when the dispatcher gives it to you.', lead: 'scooter'});
  const table = done.length ? wide('done', 'Done today', '', pagedTable({label: 'Done today', noun: ['delivery', 'deliveries'],
    cols: [['Order', 'minmax(0,1.6fr)'], ['At', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,1.4fr)']],
    rows: done.map(d => ({cells: [nameCell({title: d.order.id, sub: areaOf(d.order.delivery.address), route: 'f68.drop', query: {order: d.order.id}}), textCell(d.at || '—'),
      statusCell(d.ok ? ['success', 'Delivered'] : ['danger', 'Delivery failed'], d.ok ? '' : d.why)]}))})) : '';
  return `<div class="list-page">${pageHead({title: 'My deliveries', lead: `Sunday, 18 October · ${stops.length} left, ${delivered} delivered`, mainHtml: main})}<div class="stack">${list}${table}</div></div>`;
}

const bagPanel = (demo, o) => {
  const lines = withOffers(demo, handoverLines(o)), fee = deliveryFeeOf(o), service = serviceFeeOf(demo, o);
  return panel(panelHead('In the bag', unitsText(demo, o)) + `<ul class="home-rank">${[...lines.map(l => [`${l.qty} × ${l.name}`, money(lineAmountOf(l))]), ...(fee ? [['Delivery fee', money(fee)]] : []), ...(service ? [['Service fee', money(service)]] : [])]
    .map(([a, b]) => `<li><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join('')}</ul>`);
};
const stopFacts = (ctx, o) => facts([['Customer phone', esc(phoneOf(ctx.S, o) || '—')], ['Address', esc(o.delivery.address)], ['Promised', esc(dueText(o))], ['Payment', esc(paidInShop(o) ? marketPayText(o) : 'Cash at the door')],
  ['To collect', `<strong>${esc(paidInShop(o) ? 'Nothing' : money(handoverTotal(ctx.demo, o)))}</strong>`], ['Order', `${esc(o.id)} · ${esc(sourceOf(o))}`],
  ...(o.lines.some(l => l.from) ? [['Also collect from the warehouse', esc(o.lines.filter(l => l.from).map(l => `${l.name} × ${l.picked || l.reserved}`).join(', '))]] : [])]);
const back = BACK;

function dropPage(ctx, params) {
  const o = ownOrder(ctx, params);
  if (!o) return notMine();
  const d = o.delivery, mine = d.driver === CURRENT_USER.name && o.status === 'open';
  const menu = mine && ['assigned', 'out'].includes(d.state) ? moreMenu('page-more', 'More for this delivery', [{label: 'Call the customer', icon: 'send', set: 'call=1'}, {label: 'View on a map', icon: 'pin', set: 'map=1'}]) : '';
  if (mine && d.state === 'assigned') {
    return pageHead({back, title: d.address, leadHtml: `${chip('neutral', 'Assigned')}<span>by ${esc(d.assignedBy || '—')} at ${esc(d.assignedAt || '—')}</span>`,
      mainHtml: `<button class="btn btn-primary" type="button" data-start="${esc(o.id)}">${icon('scooter')}<span>Start delivery</span></button>`, menuHtml: menu}) +
      `<div class="stack">${notice({title: 'Check the bag, then start', text: 'Starting takes the goods out of the store and tells the customer they are on the way.'})}${panel(stopFacts(ctx, o))}${bagPanel(ctx.demo, o)}</div>`;
  }
  if (mine && d.state === 'out') {
    return pageHead({back, title: d.address, leadHtml: `${chip('neutral', 'Delivering')}<span>since ${esc(d.outAt || '—')}</span>`,
      mainHtml: button({label: 'Delivered', variant: 'primary', route: 'f68.drop-done', query: {order: o.id}, lead: 'check'}), menuHtml: menu}) +
      `<div class="stack">${panel(stopFacts(ctx, o))}${bagPanel(ctx.demo, o)}<div class="rt-drop-foot">${button({label: 'Delivery failed', variant: 'secondary', route: 'f68.drop-failed', query: {order: o.id}})}</div></div>`;
  }
  // A finished delivery, a failed try or one given to someone else is only read.
  const stage = orderStage(o), tryOfMine = o.delivery.attempts.filter(a => a.driver === CURRENT_USER.name).pop();
  const cash = d.cash && d.driver === CURRENT_USER.name ? [['Cash collected', `${esc(money(d.cash.amount))} · ${esc(d.cash.handedIn ? `handed in to ${d.cash.handedIn.by} at ${d.cash.handedIn.at}` : 'with you')}`]] : [];
  const how = o.status === 'handed' && d.recordedBy ? [['Recorded by', `${esc(d.recordedBy.by)}: ${esc(d.recordedBy.why)}`]] : [];
  return pageHead({back, title: d.address, leadHtml: chip(o.status === 'handed' ? 'success' : stage[0], o.status === 'handed' ? 'Delivered' : stage[1])}) +
    `<div class="stack">${panel(facts([['Order', `${esc(o.id)} · ${esc(sourceOf(o))}`], ...(o.status === 'handed' ? [['Delivered', `${esc(showDate(d.deliveredOn))} at ${esc(d.deliveredAt || '—')}`]] : []),
      ...(tryOfMine ? [['Your failed try', `${esc(tryOfMine.reason)} at ${esc(tryOfMine.at)}`]] : []), ...cash, ...how]))}</div>`;
}

const openStep = (ctx, params) => { const o = ownOrder(ctx, params); return o && o.status === 'open' && o.delivery.driver === CURRENT_USER.name && o.delivery.state === 'out' ? o : null; };
const notOut = params => missingPage({label: 'The delivery', route: 'f68.drop', query: {order: params.get('order') || ''}}, 'Nothing to record', 'This delivery is not on the way. Open it to see its status.');

function donePage(ctx, params) {
  const o = openStep(ctx, params);
  if (!o) return notOut(params);
  const to = {label: 'The delivery', route: 'f68.drop', query: {order: o.id}};
  const code = formField({id: 'code', label: 'Customer’s 4-digit code', placeholder: 'Ask the customer'}).replace('<input class="input"', '<input class="input" inputmode="numeric" maxlength="4" autocomplete="off" aria-describedby="code-error"').replace(/<\/div>$/, '<p class="field-error" id="code-error" role="alert"></p></div>');
  const cash = cashAtDoor(o) ? `<div class="form-field">${tickLine('cash', `I collected ${money(handoverTotal(ctx.demo, o))} in cash`)}</div>` : `<p class="card-text">Paid in the shop. Nothing to collect.</p>`;
  // Prototype help (Q6): a Sales customer gets the code by text message, which the prototype cannot send.
  const help = params.get('texted') === '1' ? `<p class="field-help">Texted to the customer: ${esc(deliveryCodeOf(o))} (prototype)</p>`
    : `<div>${button({label: 'Show the code the customer got (prototype)', variant: 'secondary', compact: true, set: 'texted=1'})}</div>`;
  return pageHead({back: to, title: 'Confirm delivery', lead: o.delivery.address}) +
    entryForm('code-form', entryPart('At the door', code + (isMarketOrder(o) && !(o.mk && o.mk.group) ? '' : help) + cash),
      button({label: 'Cancel', variant: 'secondary', route: to.route, query: to.query}) + saveButton('done', 'Confirm delivered'));
}
function failedPage(ctx, params) {
  const o = openStep(ctx, params);
  if (!o) return notOut(params);
  const to = {label: 'The delivery', route: 'f68.drop', query: {order: o.id}};
  const reasons = `<div class="form-field">${choiceCards('reason', 'Reason', DELIVERY_REASONS.map(r => ({value: r, title: r})))}<p class="field-error" id="reason-error" role="alert"></p></div>`;
  const note = formField({id: 'fnote', label: 'Note (optional)'}).replace(/<\/div>$/, '<p class="field-error" id="fnote-error" role="alert"></p></div>');
  return pageHead({back: to, title: 'Delivery failed', lead: `${o.delivery.address} · attempt ${o.delivery.attempts.length + 1} of ${MAX_ATTEMPTS}`}) +
    entryForm('fail-form', entryPart('What happened', reasons + note), button({label: 'Cancel', variant: 'secondary', route: to.route, query: to.query}) + saveButton('fail', 'Save as failed'));
}

function myCashPage(ctx) {
  const S = ctx.S, me = CURRENT_USER.name, held = cashOrdersOf(S, me), today = (S.handins || []).filter(h => h.driver === me && h.on === TODAY_ISO);
  const handed = today.reduce((n, h) => n + h.counted, 0), handedOrders = today.reduce((n, h) => n + h.orders.length, 0);
  const figs = figures('My cash', [{name: 'To hand in', value: money(owedBy(S, me)), note: held.length ? n1(held.length, 'delivery', 'deliveries') : 'nothing held'},
    {name: 'Handed in today', value: money(handed), note: today.length ? n1(handedOrders, 'delivery', 'deliveries') : 'nothing yet'}]);
  const rows = [...held.map(o => ({cells: [nameCell({title: o.id, sub: areaOf(o.delivery.address), route: 'f68.drop', query: {order: o.id}}),
      textCell(o.delivery.deliveredOn === TODAY_ISO ? o.delivery.deliveredAt : `${showDate(o.delivery.deliveredOn)}, ${o.delivery.deliveredAt}`), numCell(money(o.delivery.cash.amount)), statusCell(['warning', 'With driver'])]})),
    ...today.map(h => ({cells: [nameCell({title: h.orders.join(', '), sub: `Received by ${h.by}`}), textCell(h.at), numCell(money(h.counted)), statusCell(['success', 'Handed in'], h.difference ? differenceText(h.difference) : '')]}))];
  const body = rows.length ? pagedTable({label: 'Cash I hold', noun: ['delivery', 'deliveries'], cols: [['Order', 'minmax(0,1.6fr)'], ['Delivered', 'minmax(0,0.9fr)'], ['Amount', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1fr)']], rows})
    : emptyBlock({title: 'You hold no cash', text: 'Cash you collect at the door shows here until a cashier counts it in.', lead: 'wallet'});
  return `<div class="list-page">${pageHead({title: 'My cash', lead: 'Hand it to a cashier at the register'})}<div class="stack">${figs}${body}</div></div>`;
}

export const DRIVER_PAGES = {'f68.mine': minePage, 'f68.drop': dropPage, 'f68.drop-done': donePage, 'f68.drop-failed': failedPage, 'f68.mycash': myCashPage};
export const DRIVER_TOASTS = {started: 'Delivery started. The customer is told you are on the way', delivered: 'Delivered', failed: 'Saved as failed. The dispatcher chooses what happens next'};

// The saves of the driver's screens. Each reads the form, saves through the rules, and shows what is wrong without losing what was typed.
export async function driverSave(what, params) {
  const S = loadSales(), o = orderOf(S, params.get('order') || '');
  if (what === 'done') {
    const demo = await loadDemo(), values = {code: typed('code'), collected: ticked('cash')};
    const early = o && o.delivery ? deliverProblems(o, values) : {};
    say('code', early.code || ''); say('cash', early.cash || '');
    if (early.code || early.cash) { document.getElementById(early.code ? 'code' : 'code-form').focus(); return; }
    const cashed = o && cashAtDoor(o);
    const r = deliverByDriver(S, demo, o, values, actor());
    if (r.error) { say('code', r.error); return; }
    goTo('f68.drop', {order: o.id, did: 'delivered', cash: cashed ? '1' : ''});
    return;
  }
  if (what === 'fail') {
    const reason = radio('reason'), note = typed('fnote');
    say('reason', reason ? '' : 'Choose what happened.'); say('fnote', reason === 'Vehicle or road problem' && note.length < 3 ? 'Add a note for this reason.' : '');
    if (!reason || (reason === 'Vehicle or road problem' && note.length < 3)) return;
    const r = failByDriver(S, o, {reason, note}, actor());
    if (r.error) { say('reason', r.error); return; }
    goTo('f68.drop', {order: o.id, did: 'failed'});
  }
}
export function driverStart(id) {
  const S = loadSales(), r = startDelivery(S, orderOf(S, id), actor());
  goTo('f68.drop', r.error ? {order: id, problem: r.error} : {order: id, did: 'started'});
}
