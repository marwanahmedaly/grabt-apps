// Sales history: flow 42 (owner, 25 Nov 2026; design system 27 Nov, sample system/look/?s=sales). Today's figures against the same day last
// week, then every paid sale, newest first, with search and filters. A receipt number opens the sale: its lines with the batches the units
// came from, the tax, the payments with the cash handed over and the change, the text printed on it and what was returned.
import {isWarehouse} from '../../components/place.js';
import {mount} from '../../components/app.js';
import {button} from '../../components/ui.js';
import {nameCell, figures, moreMenu, part, wide, totals, panel} from '../../components/retail-parts.js';
import {loadCtx, buildFrame, salesList, missingPage, saleState, productCell, filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, factsPanel, recordHead, recordPage, textLink, setToast, showMain, ready} from './pos-frame.js';
import {businessOf, rulesOf as settingsRulesOf} from '../../components/settings-data.js';
import {moved, addDays, dayName, salesBetween, returnsBetween, netBetween, sum} from '../../components/analytics-facts.js';
import {lineAmountOf, taxLabelOf, showDate, money, saleOf, methodOf, METHOD_LABEL, registerOf, registerNameOf, customerOf, openSessionOf, unitsOf, returnsOfSale, unitsLeftToReturn, withinWindow, refundedOf, SALE_SOURCE, saleSource, orderOfSale, saleStatus, allSales, TODAY_ISO} from '../../components/sales-data.js';
import {sees} from '../../components/access.js';
import {CURRENT_USER} from '../../components/demo-data.js';
import {qr} from '../../components/qr.js';
import {receiptUrl} from '../../components/receipt-link.js';
import {formField} from '../../components/ui.js';
import {editable} from './pos-frame.js';
import {formCard, formFooter} from '../../components/list-parts.js';
import {pageHead} from '../../components/retail-parts.js';
import {RETURN_DAYS} from '../../components/sales-data.js';

const HOME = 'f42.sales-list';
const when = x => `${x.date === TODAY_ISO ? 'Today' : showDate(x.date)}, ${x.time}`;

// What can be done from a sale's row or page.
function saleActions(S, x, {print = true} = {}) {
  const back = unitsLeftToReturn(S, x) > 0 && withinWindow(x);
  return [
    print ? {label: 'Print the receipt', icon: 'printer', route: 'f42.sale-view', query: {sale: x.id, print: '1'}} : null,
    back ? {label: 'Start a return', icon: 'undo', route: 'f45.ret-form', query: {sale: x.id}} : null,
    back ? {label: 'Start an exchange', icon: 'move', route: 'f45.exch-form', query: {sale: x.id}} : null,
  ];
}

// Today against the same day last week, up to the same time.
function todayFigures(shop) {
  // The shop's totals are for the roles the table names; anyone else sees the figures of their own sales.
  const whole = sees('shopTotals'), mine = whole ? null : allSales(shop).filter(x => x.cashier === CURRENT_USER.name), ids = new Set((mine || []).map(x => x.id));
  const S = whole ? shop : {...shop, sales: mine, past: [], returns: (shop.returns || []).filter(r => ids.has(r.sale))};
  const day = TODAY_ISO, was = addDays(TODAY_ISO, -7);
  const clock = `${String(Math.floor(S.clock / 60)).padStart(2, '0')}:${String(S.clock % 60).padStart(2, '0')}`;
  const now = salesBetween(S, day, day), before = salesBetween(S, was, was, clock);
  const net = netBetween(S, day, day), netWas = netBetween(S, was, was, clock);
  const average = list => (list.length ? Math.round(sum(list, x => x.total) / list.length) : 0);
  const back = sum(returnsBetween(S, day, day), r => r.amount), backWas = sum(returnsBetween(S, was, was, clock), r => r.amount);
  const than = `than last ${dayName(day)} by now`, count = now.length - before.length;
  // With nothing to compare with, the line says so.
  const against = (value, earlier, options) => (earlier > 0 ? {move: moved(value, earlier, options), note: than} : {note: `None last ${dayName(day)} by now`});
  return figures(whole ? 'Sales today' : 'Your sales today', [
    {name: whole ? 'Sales today' : 'Your sales today', value: money(net), ...against(net, netWas)},
    {name: 'Receipts', value: String(now.length), move: moved(now.length, before.length, {unit: ''}), note: count ? `${count > 0 ? 'more' : 'fewer'} ${than}` : `as last ${dayName(day)} by now`},
    {name: 'Average receipt', value: money(average(now)), ...against(average(now), average(before))},
    {name: 'Returns', value: money(back), ...against(back, backWas, {better: 'down'}), route: 'f45.ret-home'},
  ]);
}

function listPage(ctx, params) {
  const S = ctx.S;
  const view = {q: params.get('q') || '', pay: params.get('pay') || 'all', st: params.get('st') || 'all', src: params.get('src') || 'all', reg: params.get('reg') || 'all'};
  const all = allSales(S);
  const rows = all.map(x => {
    const source = saleSource(S, x), o = orderOfSale(S, x), register = registerNameOf(S, x.register);
    return {text: [x.id, x.receipt, x.cashier, register, (customerOf(S, x.customer) || {}).name || '', o ? o.id : '', ...x.lines.map(l => l.name)].join(' '),
      f: {pay: methodOf(x), st: saleStatus(S, x), src: source, reg: x.register},
      cells: [nameCell({title: x.receipt, sub: `${when(x)}${source === 'till' ? '' : ` · ${SALE_SOURCE[source]}${o ? ` ${o.id}` : ''}`}`, route: 'f42.sale-view', query: {sale: x.id}}),
        textCell(register), textCell(x.cashier), numCell(money(x.total)), textCell(METHOD_LABEL[methodOf(x)]), statusCell(saleState(S, x)),
        menuCell(`sale-${x.id}`, `Actions for receipt ${x.receipt}`, saleActions(S, x))]};
  });
  if (!all.length) return salesList(ctx, 'history', pagedTable({label: 'Sales', cols: [], rows: [], empty: {title: 'No sale yet', text: 'A paid sale from Checkout shows here.', action: button({label: 'View Checkout', variant: 'primary', route: 'f44.pos-home'}), lead: 'till'}}), {main: false});
  const bar = filterBar({q: view.q, search: 'Search receipt, product, customer or cashier', filters: [
    {id: 'pay', label: 'Payment', value: view.pay, options: optionsOf('All payments', Object.entries(METHOD_LABEL).filter(([value]) => !isWarehouse() || value !== 'cod').map(([value, label]) => ({value, label})))},
    {id: 'st', label: 'Status', value: view.st, options: optionsOf('All statuses', [{value: 'paid', label: 'Paid'}, {value: 'partly refunded', label: 'Partly refunded'}, {value: 'refunded', label: 'Refunded'}])},
    {id: 'src', label: 'Source', value: view.src, options: optionsOf('All sources', Object.entries(SALE_SOURCE).filter(([value]) => !isWarehouse() || value !== 'market').map(([value, label]) => ({value, label})))},
    {id: 'reg', label: 'Register', value: view.reg, options: optionsOf('All registers', S.registers.map(r => ({value: r.id, label: r.name})))},
  ]});
  return salesList(ctx, 'history', todayFigures(S) + bar + pagedTable({label: 'Sales', page: params.get('page'), noun: ['sale', 'sales'],
    cols: [['Receipt', 'minmax(0,1.7fr)'], ['Register', 'minmax(0,1.1fr)'], ['Cashier', 'minmax(0,1.1fr)'], ['Total', 'minmax(0,0.8fr)'], ['Payment', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q: view.q, picked: {pay: view.pay, st: view.st, src: view.src, reg: view.reg}}), empty: noMatch(HOME)}));
}

// The receipt's code (owner, 12 Dec 2026, package 13): finding a sale by the code or number.
function findPage(ctx, params) {
  const S = ctx.S, code = (params.get('code') || '').trim(), x = code ? saleOf(S, code.toUpperCase()) : null;
  const example = allSales(S)[0];
  const field = editable(formField({id: 'f-code', label: 'Receipt number or scan', value: code, helper: x ? '' : code ? 'No sale has this number.' : example ? `For example ${example.receipt}. A scanner types it for you.` : ''}), 'f-code', 'code');
  return recordPage(pageHead({back: {label: 'Sales', route: HOME}, title: 'Find a sale by its code', lead: 'Scan the code on a receipt, or type the number'}),
    formCard('The receipt', `<div class="form-grid">${field}</div>`),
    formFooter({route: HOME}, button({label: 'Find sale', variant: 'primary', route: 'f42.receipt-find', query: {code}})),
    x ? part('found', 'Found', `${x.receipt} · ${when(x)}`, factsPanel([['Total', money(x.total)], ['Paid by', METHOD_LABEL[methodOf(x)]], ['Items', String(unitsOf(x.lines))]]),
      button({label: 'Open the sale', variant: 'ghost', compact: true, route: 'f42.sale-view', query: {sale: x.id}})) : '');
}

function receiptPage(ctx, params) {
  const S = ctx.S;
  const back = {label: 'Sales', route: HOME};
  const x = saleOf(S, params.get('sale'));
  if (!x) return missingPage({back, title: 'Sale not found', text: 'Open it from Sales.'});
  const session = S.sessions.find(s => s.id === x.session), register = registerOf(S, x.register), order = orderOfSale(S, x), customer = customerOf(S, x.customer);
  const live = openSessionOf(S, x.register);
  const head = recordHead({back, title: x.receipt, state: saleState(S, x), line: `${x.id} · ${when(x)} · ${registerNameOf(S, x.register)}`,
    mainHtml: button({label: 'Print receipt', variant: 'primary', lead: 'printer', print: true}),
    menuHtml: moreMenu('page-more', 'Sale actions', [...saleActions(S, x, {print: false}), live ? {label: 'New sale', icon: 'plus', route: 'f44.pos-start', query: {reg: x.register}} : null])});
  const sale = part('sale', 'Sale', 'Who sold it and where.', factsPanel([
    [x.register ? 'Cashier' : 'Driver', x.cashier],
    ['Register', register ? textLink(register.name, 'f43.register-detail', {reg: x.register}) : 'At the door, not at a register', 'html'],
    ['Session', x.session ? textLink(`${x.session}${session && session.status === 'closed' ? ' · closed' : ''}`, 'f43.session-view', {session: x.session}) : '', 'html'],
    ['Source', SALE_SOURCE[saleSource(S, x)]],
    ['Customer', customer ? textLink(customer.name, 'f61.customer-detail', {cust: x.customer}) : '', 'html'],
    ['Customer order', order ? textLink(order.id, 'f62.order-view', {order: order.id}) : '', 'html'],
    ['Points earned', x.pointsEarned ? `${x.pointsEarned} points` : ''],
  ]));
  const lines = wide('items', 'Items', 'With the batches the units came from.', pagedTable({label: 'Items sold', totalled: true, page: params.get('lp'), param: 'lp', noun: ['item', 'items'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.6fr)'], ['Price', 'minmax(0,0.9fr)'], ['Total', 'minmax(0,1fr)'], ['Batch', 'minmax(0,1.2fr)']],
    rows: x.lines.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, sub: l.product}), numCell(String(l.qty)), numCell(money(l.price)), numCell(money(lineAmountOf(l)), l.off ? `Offer −${money(l.off)}` : ''),
      textCell((l.lots || []).map(t => `${t.lot} × ${t.qty}`).join(', ') || '—')]}))}) +
    totals([['Subtotal before tax', money(x.subtotal)], [taxLabelOf(x.lines), money(x.tax)], ...(x.fee ? [['Delivery fee', money(x.fee)]] : []), ...(x.service ? [['Service fee', money(x.service)]] : []), ['Customer total', money(x.total), 'total']]));
  const pays = wide('payments', 'Payment', '', pagedTable({label: 'Payments', page: 1, param: 'pp', noun: ['payment', 'payments'],
    cols: [['Method', 'minmax(0,2fr)'], ['Amount', 'minmax(0,1fr)'], ['Cash handed over', 'minmax(0,1fr)'], ['Change', 'minmax(0,1fr)']],
    rows: x.payments.map(p => ({cells: [textCell(METHOD_LABEL[p.method] || p.method), numCell(money(p.amount)), numCell(p.tendered !== undefined ? money(p.tendered) : '—'), numCell(p.change !== undefined ? money(p.change) : '—')]}))}));
  const returns = returnsOfSale(S, x);
  const returned = returns.length ? wide('returns', 'Returns', '', pagedTable({label: 'Returns on this sale', page: params.get('rp'), param: 'rp', noun: ['return', 'returns'],
    cols: [['Return', 'minmax(0,2fr)'], ['Units', 'minmax(0,0.7fr)'], ['Refund', 'minmax(0,1fr)'], ['Date', 'minmax(0,1.2fr)']],
    rows: returns.map(r => ({cells: [nameCell({title: r.id, sub: r.reason, route: 'f45.ret-view', query: {ret: r.id}}), numCell(String(unitsOf(r.lines))), numCell(money(r.amount)), textCell(when(r))]}))}) +
    totals([['Refunded so far', money(refundedOf(S, x)), 'total']])) : '';
  const printed = part('receipt', 'Receipt text', 'What prints on it.', factsPanel([['Issued by', businessOf().name], ['VAT number', businessOf().vatNo || ''], ['Printed at the bottom', settingsRulesOf().footer]]));
  const code = part('code', 'Receipt code', 'Printed on the receipt. The customer scans it and gets their own copy on their phone.', qr(customerCopy(ctx, S, x), `Code of receipt ${x.receipt}`),
    `<a class="btn btn-ghost btn-compact" href="${customerCopy(ctx, S, x)}" target="_blank" rel="noopener">What the customer sees</a>`);
  return recordPage(head, sale, lines, pays, returned, printed, code);
}

// What the customer's copy holds: the same lines and totals as this record.
const customerCopy = (ctx, S, x) => receiptUrl({s: businessOf().name, n: x.receipt, v: businessOf().vatNo || '', w: when(x),
  l: x.lines.map(l => [l.name, l.qty, money(lineAmountOf(l))]),
  x: [...(x.fee ? [['Delivery fee', money(x.fee)]] : []), ...(x.service ? [['Service fee', money(x.service)]] : []), [taxLabelOf(x.lines), money(x.tax)], ['Paid by', x.payments.map(p => METHOD_LABEL[p.method] || p.method).join(' and ')], ...(returnsOfSale(S, x).length ? [['Returned', money(refundedOf(S, x))]] : []), ...(orderOfSale(S, x) ? [['Order', orderOfSale(S, x).id]] : []), ['Return window', `${RETURN_DAYS} days`]],
  t: money(x.total), f: settingsRulesOf().footer});

// "Print the receipt" on a row opens the sale and prints it once.
function printOnce(params) {
  if (params.get('print') !== '1') return;
  const url = new URL(location.href);
  url.searchParams.delete('print');
  history.replaceState(history.state, '', url);
  setTimeout(() => window.print(), 300);
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    const view = route === 'f42.sale-view';
    showMain(view ? receiptPage(ctx, params) : route === 'f42.receipt-find' ? findPage(ctx, params) : listPage(ctx, params));
    setToast(view && params.get('saved') === 'paid' ? 'Sale paid and recorded' : '');
    if (view) printOnce(params);
    ready();
  });
}

mount({defaultRoute: HOME, render});
