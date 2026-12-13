// Orders Grabt delivery carries for this store (owner, 13 Dec 2026). Grabt gives each order to the nearest or free driver, so there is no
// one office. The store sees the driver, hands the goods over against the driver's code and, on a cash order, takes the goods money from the driver,
// who keeps the delivery fee he collects at the door. What Grabt and the office settle between them is not the store's business.
import {goTo} from '../../components/app.js';
import {button, formField, notice, emptyBlock} from '../../components/ui.js';
import {pageHead, part} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, factsPanel, recordPage, missingPage} from '../../components/list-parts.js';
import {qr} from '../../components/qr.js';
import {driverCodeUrl, handoverCode} from '../../components/receipt-link.js';
import {loadSales, orderOf, openOrders, registerOf, handToOffice, officeGoodsBack, isDelivery, handoverTotal, deliveryFeeOf, officeDue} from '../../components/sales-data.js';
import {ownSessionOf} from '../../components/delivery-ops.js';
import {loadDemo} from '../../components/demo-data.js';
import {driverOf} from '../../components/brain-data.js';
import {businessOf} from '../../components/settings-data.js';
import {acts} from '../../components/access.js';
import {money, actor, say} from './bits.js';

const mayHand = () => acts('delivery.record') || acts('delivery.cashin');
// The orders with an office: waiting, with a driver, on the way, failed and delivered.
const officeOrders = S => (S.orders || []).filter(o => isDelivery(o) && o.delivery.byGrabt && o.status !== 'cancelled');
const stageOf = o => (o.status === 'handed' ? ['success', 'Delivered'] : o.delivery.state === 'failed' ? ['danger', 'Delivery failed'] : o.delivery.state === 'out' ? ['neutral', 'On the way']
  : o.delivery.state === 'assigned' ? ['warning', 'To hand over'] : ['neutral', 'Waiting for a driver']);
// The store sees the driver and their number, not which office they work for (owner, 13 Dec 2026).
const driverWords = o => { const d = driverOf(o.delivery.driverId); return d ? {name: d.name, phone: d.phone} : {name: '—', phone: ''}; };
const cashOrder = o => !!o.mk && o.mk.pay === 'cash';
// What the driver gives the store when taking a cash order: the customer's total less the delivery fee.
const dueOf = (demo, o) => (o.delivery.handover ? o.delivery.handover.paid : officeDue(demo, o));
const payWords = (demo, o) => (cashOrder(o) ? money(dueOf(demo, o)) : 'Paid online');

export function officeTab(ctx, params) {
  const S = ctx.S, q = params.get('q') || '', st = params.get('st') || 'all';
  const orders = officeOrders(S).sort((a, b) => b.id.localeCompare(a.id));
  const rows = orders.map(o => {
    const d = driverWords(o), stage = stageOf(o), state = o.delivery.state, open = o.status === 'open';
    return {text: `${o.id} ${d.name} ${d.phone}`, f: {st: stage[1]}, cells: [
      textCell(o.id, o.who), textCell(d.name, d.phone), numCell(payWords(ctx.demo, o), cashOrder(o) ? (o.delivery.handover ? 'Received' : 'Cash order') : ''), statusCell(stage),
      menuCell(`x-${o.id}`, `Actions for ${o.id}`, [
        open && state === 'assigned' && mayHand() ? {label: 'Hand to driver', icon: 'check', route: 'f68.office-hand', query: {order: o.id}} : null,
        open && state === 'failed' && !o.delivery.goodsBack && mayHand() ? {label: 'Goods are back', icon: 'check', route: 'f68.office-back', query: {order: o.id}} : null])]};
  });
  return orders.length ? filterBar({q, search: 'Search order or driver', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', ['Waiting for a driver', 'To hand over', 'On the way', 'Delivery failed', 'Delivered'])}]}) +
    pagedTable({label: 'Orders with Grabt delivery', page: params.get('page'), noun: ['order', 'orders'], empty: noMatch('f68.office'),
      cols: [['Order', 'minmax(0,1.3fr)'], ['Driver', 'minmax(0,1.9fr)'], ['Driver pays you', 'minmax(0,1fr)'], ['Status', 'minmax(0,1.1fr)'], ['Action', 'var(--rt-control)']], rows: shownRows(rows, {q, picked: {st}})})
    : emptyBlock({title: 'No order is with Grabt delivery', text: 'An order shows here when Grabt gives it to a driver.', lead: 'scooter'});
}

const BACK = {label: 'Grabt delivery', route: 'f68.office'};
export function handPage(ctx, params) {
  const S = ctx.S, o = orderOf(S, params.get('order'));
  if (!o || !o.delivery || o.delivery.state !== 'assigned' || o.status !== 'open' || !mayHand()) return missingPage(BACK, 'Nothing to hand over', 'This order is not waiting for its driver.');
  const d = driverWords(o), pay = cashOrder(o) ? officeDue(ctx.demo, o) : 0, session = ownSessionOf(S, actor().name), blocked = pay && !session;
  const code = handoverCode(o.id, o.delivery.driverId);
  const link = driverCodeUrl({s: businessOf().name, o: o.id, d: d.name, pay: pay ? money(pay) : '', take: pay ? money(handoverTotal(ctx.demo, o)) : '', keep: pay ? money(deliveryFeeOf(o)) : '', c: code});
  const facts = [['Driver', d.name], ['Driver phone', d.phone], ['Customer pays at the door', pay ? money(handoverTotal(ctx.demo, o)) : 'Nothing: paid online'], ...(pay ? [['Driver keeps (delivery fee)', money(deliveryFeeOf(o))], ['Driver pays you now', money(pay)]] : [])];
  const scan = part('scan', 'Driver confirms', 'The driver scans this, takes the order and gets a code.', qr(link, `Code for the driver of ${o.id}`), `<a class="btn btn-ghost btn-compact" href="${link}" target="_blank" rel="noopener">Open the driver’s page</a>`);
  const cash = !pay ? '' : blocked ? notice({title: 'Open a register first', text: 'The driver’s cash goes into the register you have open.', tone: 'warning', action: button({label: 'Open a register', variant: 'secondary', route: 'f43.registers-home'})})
    : notice({title: `Take ${money(pay)} from the driver`, text: `It goes into ${registerOf(S, session.register).name}.`, tone: 'info'});
  const field = formField({id: 'code', label: 'Code from the driver', placeholder: '6 digits'}).replace('<input ', '<input inputmode="numeric" autocomplete="off" ').replace(/<\/div>$/, '<p class="field-error" id="code-error" role="alert"></p></div>');
  const form = part('confirm', 'Hand over', '', `<form class="panel" novalidate>${field}<div class="btn-row">${blocked ? '' : `<button class="btn btn-primary" type="submit" data-save="hand">${pay ? 'Money received, hand over' : 'Hand over'}</button>`}</div></form>`);
  return recordPage(pageHead({back: BACK, title: `Hand over ${o.id}`, lead: `${o.who} · ${d.name}`}), part('order', 'The order', 'Check the driver is the one named.', factsPanel(facts)), cash, scan, form);
}
export function handSave(params) {
  const S = loadSales(), o = orderOf(S, params.get('order')), typed = (document.getElementById('code') || {}).value || '';
  say('code', '');
  if (!o || typed.trim() !== handoverCode(o.id, o.delivery.driverId)) { say('code', 'This is not the code of this order and driver.'); return; }
  loadDemo().then(demo => {
    const r = handToOffice(S, o, demo, actor());
    if (r.error) { say('code', r.error); return; }
    goTo('f68.office', {did: 'handed', order: o.id});
  });
}
export function backPage(ctx, params) {
  const S = ctx.S, o = orderOf(S, params.get('order'));
  if (!o || !o.delivery || o.delivery.state !== 'failed' || o.delivery.goodsBack || !mayHand()) return missingPage(BACK, 'No goods to take back', 'This order has no goods waiting to come back.');
  const d = driverWords(o), paid = (o.delivery.handover || {}).paid || 0, blocked = paid && !ownSessionOf(S, actor().name);
  const why = (o.delivery.attempts.at(-1) || {}).reason || '';
  return recordPage(pageHead({back: BACK, title: `Take back ${o.id}`, lead: `${o.who} · ${d.name}`}),
    part('order', 'The failed delivery', '', factsPanel([['Why it failed', why], ['Driver', d.name], ['Driver phone', d.phone], ...(paid ? [['Give back to the driver', money(paid)]] : [])])),
    blocked ? notice({title: 'Open a register first', text: 'The money is given back from your register.', tone: 'warning'}) : '',
    part('confirm', 'Confirm', paid ? 'Count the goods, then give the driver the money back.' : 'Count the goods first.', `<div class="panel"><div class="btn-row">${blocked ? '' : button({label: paid ? 'Goods back, money returned' : 'Goods are back', variant: 'primary', route: 'f68.office-back-save', query: {order: o.id, run: '1'}})}</div></div>`));
}
export function backSave(params) {
  const S = loadSales(), o = orderOf(S, params.get('order'));
  const r = params.get('run') === '1' && mayHand() ? officeGoodsBack(S, o, actor()) : {error: 'Nothing was saved.'};
  goTo('f68.office', r.error ? {problem: r.error} : {did: 'back', order: o.id});
}
export const officeToast = (did, id) => (did === 'handed' ? `${id} handed to the driver` : did === 'back' ? `The goods of ${id} are back at the store` : '');
