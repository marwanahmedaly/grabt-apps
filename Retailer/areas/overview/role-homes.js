// The Home of each role that is not the Owner or the Store manager (roles plan section 8, step 10). Same approved Home: one main action, up to four
// figures of the role's own work, the "Needs you" list and one panel. Each figure counts what the list it opens shows.
import {esc} from '../../components/ui.js';
import {panelHead, facts, change, columns} from '../../components/retail-parts.js';
import {money as sar} from '../../components/list-parts.js';
import {CURRENT_USER, openTasks, openRefills, showDate, transfersToDecide} from '../../components/demo-data.js';
import * as F from '../../components/finance-data.js';
import * as OF from '../../components/offers-data.js';
import {loadMarket} from '../../components/market-store.js';
import {workOf, daysOf, totalsOfDays} from '../../components/market-ops.js';
import {allSales, openSessions, toAssignOrders, onRoadOrders, driverDay, deliveryLate, appOrdersOpen} from '../../components/sales-data.js';
import {holders, owedBy, cashOrdersOf} from '../../components/delivery-ops.js';
import {canReceive, outstandingOf, supplierOf, isReplacement} from '../../components/purchasing-data.js';
import {toOrderOf} from '../../components/inbox-data.js';
import {memberByName, pendingRequests} from '../../components/team-data.js';
import {netBetween, addDays, dayName} from '../../components/analytics-facts.js';

const money = c => sar(c / 100);
const n1 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const text = line => `<p class="card-text">${esc(line)}</p>`;
const list = rows => `<ul class="home-rank">${rows.map(([a, b]) => `<li><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join('')}</ul>`;
// Whole days from a saved date ("2026-10-17" or "17 Oct 2026") to today.
const daysSince = day => Math.max(0, Math.round((Date.parse(F.TODAY_ISO) - Date.parse(/^\d{4}-/.test(day) ? day : `${day} UTC`)) / 86400000));
const oldest = days => (days.length ? n1(Math.max(...days), 'day', 'days') : 'None');
const weekDays = () => Array.from({length: 7}, (_, i) => { const iso = addDays(F.TODAY_ISO, i - 6); return {iso, short: dayName(iso, 'short'), long: i === 6 ? 'Today so far' : dayName(iso)}; });

function cashier({S, T}) {
  const me = memberByName(T, CURRENT_USER.name), mine = allSales(S).filter(x => x.cashier === CURRENT_USER.name);
  const own = {...S, sales: mine, past: [], returns: (S.returns || []).filter(r => mine.some(x => x.id === r.sale))};
  const session = openSessions(S).find(x => x.openedBy === CURRENT_USER.name), count = mine.filter(x => x.date === F.TODAY_ISO).length;
  const open = S.orders.filter(o => o.status === 'open'), late = open.filter(o => o.pickup < F.TODAY_ISO).length;
  const next = open.map(o => o.pickup).filter(d => d >= F.TODAY_ISO).sort()[0];
  const refunds = pendingRequests(T).filter(r => r.type === 'refund' && me && r.by === me.id).length;
  const shift = me ? T.shifts.find(x => x.member === me.id && x.date === F.TODAY_ISO) : null;
  const drivers = holders(S).filter(d => d !== CURRENT_USER.name);
  const receipts = session ? allSales(S).filter(x => x.session === session.id) : [];
  const last = receipts.slice().sort((a, b) => `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`))[0];
  const register = session ? S.registers.find(r => r.id === session.register) : null;
  return {
    main: session ? {label: 'New sale', route: 'f44.pos-home', lead: 'plus'} : {label: 'Open register', route: 'f43.registers-home', lead: 'till'},
    quick: [{label: 'Start a return', icon: 'undo', route: 'f45.ret-find'}, {label: 'New customer', icon: 'users', route: 'f61.customer-form'}, {label: 'Check in or out', icon: 'clock', route: 'f49.attendance-today'}],
    label: 'My day',
    figures: [
      {name: 'My sales today', value: money(netBetween(own, F.TODAY_ISO, F.TODAY_ISO)), route: 'f42.sales-list', note: n1(count, 'receipt', 'receipts')},
      {name: 'Orders to hand over', value: String(open.length + appOrdersOpen(S).length), route: 'f62.orders', query: {st: 'open'}, ...(late ? {move: change('bad', '', `${late} late`)} : {}), note: next ? `next ${next === F.TODAY_ISO ? 'today' : showDate(next)}` : late ? '' : 'none waiting'},
      {name: 'Drivers to count in', value: String(drivers.length), route: 'f68.cash', query: {c: 'With driver'}, note: drivers.length === 1 ? `${drivers[0]}, ${n1(cashOrdersOf(S, drivers[0]).length, 'delivery', 'deliveries')}` : drivers.length ? 'count before the amount shows' : 'no cash with a driver'},
      {name: 'My refunds waiting', value: String(refunds), route: 'f63.requests-list', query: {st: 'pending', ty: 'refund'}, note: refunds ? 'for a manager to decide' : 'none waiting'},
    ],
    panel: panelHead('My shift', shift ? `${shift.start} to ${shift.end} today` : '') + (session
      ? facts([['Register', esc(register ? register.name : session.register)], ['Opened', esc(`${session.openedOn === F.TODAY_ISO ? 'Today' : showDate(session.openedOn)}, ${session.openedAt}`)], ['Receipts', String(receipts.length)], ['Last sale', last ? esc(last.time) : 'None yet']])
      : text('No register is open in your name. Open one to start selling.')),
  };
}

function marketer({S, demo, offers}) {
  const M = loadMarket(), work = workOf(M, S, demo, offers), days = daysOf(M, S), total = totalsOfDays(days);
  const live = offers.offers.filter(o => OF.stateOf(o, demo) === 'approved').length;
  const week = weekDays().map(d => ({...d, values: [days.filter(x => x.date === d.iso).reduce((n, x) => n + x.sales, 0)]}));
  const sum = week.reduce((n, d) => n + d.values[0], 0);
  return {
    main: {label: 'New offer', route: 'f5.request-discount', lead: 'plus'},
    quick: [{label: 'Open the marketplace orders', icon: 'store', route: 'f62.orders', query: {src: 'market'}}, {label: 'Add a product', icon: 'box', route: 'f13.add-a-product'}],
    label: 'My marketplace work',
    figures: [
      {name: 'Marketplace sales', value: money(total.sales), route: 'f64.listings', query: {tab: 'money'}, note: n1(total.orders, 'order', 'orders')},
      {name: 'Orders to prepare', value: String(work.prepare), route: 'f62.orders', query: {src: 'market'}, note: work.late ? `${work.late} not collected` : 'waiting or being picked'},
      {name: 'Active offers', value: String(live), route: 'f8.open-active', query: {tab: 'live'}, note: offers.offers.some(o => o.status === 'pending') ? `${offers.offers.filter(o => o.status === 'pending').length} waiting for approval` : 'none waiting for approval'},
      {name: 'Reports to answer', value: String(work.reports), route: 'f64.listings', query: {tab: 'feedback'}, note: 'from customers'},
    ],
    panel: panelHead('Marketplace week', '') + columns({id: 'chart-week', label: 'Marketplace sales for each of the last 7 days', total: money(sum), totalLabel: 'Collected or delivered in the last 7 days', format: money, strong: 6, data: week}),
  };
}

function finance({S, P, f}) {
  const bills = F.billsOf(f, P), owing = bills.filter(b => b.balance > 0), late = bills.filter(b => b.overdue);
  const total = some => some.reduce((n, b) => n + b.balance, 0), a = F.accountsOf(f, S);
  const paidOn = d => f.payments.filter(p => p.status === 'paid' && (p.paidOn || p.date) === d).reduce((n, p) => n + p.amount, 0) + f.expenses.filter(x => x.status === 'paid' && (x.paidOn || x.date) === d).reduce((n, x) => n + x.amount, 0);
  const week = weekDays().map(d => ({...d, values: [Math.max(0, netBetween(S, d.iso, d.iso)), paidOn(d.iso)]}));
  return {
    main: {label: 'Record expense', route: 'f57.expense-form', lead: 'plus'},
    quick: [{label: 'Supplier payments', icon: 'wallet', route: 'f56.due-bills'}, {label: 'Reports', icon: 'file', route: 'f59.reports-list'}],
    label: 'My money work',
    figures: [
      {name: 'Owed to suppliers', value: money(total(owing)), route: 'f55.bills', query: {st: 'open'}, note: n1(owing.length, 'bill', 'bills')},
      {name: 'Overdue bills', value: String(late.length), route: 'f55.bills', query: {st: 'overdue'}, note: late.length ? money(total(late)) : 'nothing past its terms'},
      {name: 'Cash on hand', value: money(a.drawer + a.safe), route: 'f66.cash', note: 'drawers and safe'},
      {name: 'Cash with drivers', value: money(holders(S).reduce((n, d) => n + owedBy(S, d), 0)), route: 'f68.cash', note: holders(S).length ? n1(holders(S).length, 'driver', 'drivers') : 'all handed in'},
    ],
    panel: panelHead('Money week', '') + columns({id: 'chart-week', label: 'Sales taken and money paid out for each of the last 7 days', total: money(week.reduce((n, d) => n + d.values[0], 0)), totalLabel: 'Sales taken in the last 7 days', format: money, series: ['Sales taken', 'Paid out'], second: 'Paid out', data: week}),
  };
}

function receiver({P, demo}) {
  const coming = P.orders.filter(canReceive), today = coming.filter(o => o.delivery === F.TODAY_ISO), late = coming.filter(o => o.delivery < F.TODAY_ISO).length;
  const next = coming.filter(o => o.delivery >= F.TODAY_ISO).sort((a, b) => a.delivery.localeCompare(b.delivery));
  const shown = today.length ? today : next.slice(0, 3);
  return {
    main: {label: 'Receive stock', route: 'f32.deliveries', lead: 'plus'},
    quick: [{label: 'Move stock', icon: 'move', route: 'f36.transfer-home'}, {label: 'Start a count', icon: 'check', route: 'f38.count-home'}, {label: 'Add stock', icon: 'layers', route: 'f1.choose-a-product'}],
    label: 'My stock work',
    figures: [
      {name: 'Expected today', value: String(today.length), route: 'f32.deliveries', query: {when: 'today'}, ...(late ? {move: change('bad', '', `${late} late`)} : {}), note: late ? 'from earlier days' : 'nothing late'},
      {name: 'To put away', value: String(openTasks(demo).length), route: 'f34.putaway-queue', note: 'in the receiving bay'},
      {name: 'Shelves to refill', value: String(openRefills(demo).length), route: 'f37.refill-home', note: 'open tasks'},
      {name: 'Counts open', value: String(demo.counts.filter(c => !['posted', 'cancelled'].includes(c.status)).length), route: 'f38.count-home', note: 'not yet finished'},
    ],
    panel: panelHead(today.length || !shown.length ? 'Arriving today' : 'Arriving next', shown.length ? n1(shown.length, 'order', 'orders') : '') +
      (shown.length ? list(shown.map(o => [`${supplierOf(P, o.supplier).name} · ${o.id}`, today.length ? n1(outstandingOf(o), 'unit', 'units') : showDate(o.delivery)])) : text('No delivery is on its way.')),
  };
}

function buyer({P, demo, products}) {
  const toOrder = toOrderOf(P, demo, products).length;
  const by = s => P.orders.filter(o => o.status === s).length;
  const coming = P.orders.filter(canReceive).sort((a, b) => a.delivery.localeCompare(b.delivery)), late = coming.filter(o => o.delivery < F.TODAY_ISO).length;
  return {
    main: {label: 'New order', route: 'f31.po-new', lead: 'plus'},
    quick: [{label: 'Replenishment', icon: 'bag', route: 'f30.reorder-home'}, {label: 'Suppliers', icon: 'truck', route: 'f29.suppliers-home'}],
    label: 'My buying work',
    figures: [
      {name: 'To order', value: String(toOrder), route: 'f30.reorder-home', query: {status: 'order'}, note: toOrder === 1 ? 'product below its plan' : 'products below their plan'},
      {name: 'Drafts', value: String(by('draft')), route: 'f31.purchasing-home', query: {stage: 'draft'}, note: 'not sent yet'},
      {name: 'Waiting for approval', value: String(by('pending')), route: 'f31.purchasing-home', query: {stage: 'pending'}, note: 'with a manager'},
      {name: 'Late orders', value: String(late), route: 'f32.deliveries', query: {when: 'late'}, note: late ? 'past the expected date' : 'every order is on time'},
    ],
    panel: panelHead('Incoming', coming.length > 5 ? `The next 5 of ${coming.length}` : '') +
      (coming.length ? list(coming.slice(0, 5).map(o => [`${supplierOf(P, o.supplier).name} · ${o.id}`, o.delivery < F.TODAY_ISO ? `Late, ${showDate(o.delivery)}` : showDate(o.delivery)])) : text('No order is on its way.')),
  };
}

function returnsApprover({P}) {
  const waiting = P.returns.filter(r => r.status === 'pending' && r.requestedBy !== CURRENT_USER.name);
  const out = P.returns.filter(r => r.status === 'dispatched'), credit = out.filter(r => !isReplacement(r));
  return {
    main: {label: 'Review returns', route: 'f33.returns-home', query: {stage: 'pending'}, lead: 'check'},
    quick: [], label: 'My decisions',
    figures: [
      {name: 'To decide', value: String(waiting.length), route: 'f33.returns-home', query: {stage: 'pending'}, note: 'returns made by others'},
      {name: 'Sent to suppliers', value: String(out.length), route: 'f33.returns-home', query: {stage: 'dispatched'}, note: 'credit or replacement due'},
      {name: 'Credit due', value: sar(credit.reduce((n, r) => n + Number(r.credit || 0), 0)), route: 'f33.returns-home', query: {stage: 'dispatched'}, note: !credit.length && out.length ? `${n1(out.length, 'replacement', 'replacements')} due instead` : n1(credit.length, 'return', 'returns')},
      {name: 'Oldest wait', value: oldest(waiting.map(r => daysSince(r.requestedOn))), route: 'f33.returns-home', query: {stage: 'pending'}, note: waiting.length ? 'waiting for a decision' : 'nothing is waiting'},
    ],
    panel: '',
  };
}

function inventoryApprover({demo}) {
  const me = CURRENT_USER.name;
  const types = [['Counts', demo.counts.filter(c => c.status === 'approval' && c.submittedBy !== me), c => c.submittedOn, 'f38.count-home'],
    ['Write-offs', demo.writeoffs.filter(w => w.status === 'pending' && w.requestedBy !== me), w => w.requestedOn, 'f40.loss-home'],
    // A transfer waits for a decision when it is asked for, or when a shortfall is reported on it.
    ['Transfers', transfersToDecide(demo, me), t => (t.status === 'awaiting' ? t.requestedOn : t.variance.on), 'f36.transfer-home']];
  const first = types.find(t => t[1].length) || types[0];
  const toApprove = {status: 'To approve'};
  const waits = types.flatMap(([, some, day]) => some.map(x => daysSince(day(x) || F.TODAY_ISO)));
  return {
    main: {label: 'Review requests', route: first[3], query: {status: 'To approve'}, lead: 'check'},
    quick: [], label: 'My decisions',
    figures: [...types.map(([name, some, , route]) => ({name: `${name} to decide`, value: String(some.length), route, query: toApprove, note: 'asked by others'})),
      {name: 'Oldest wait', value: oldest(waits), route: first[3], query: toApprove, note: waits.length ? 'waiting for a decision' : 'nothing is waiting'}],
    panel: '',
  };
}

function dispatcher({S, T}) {
  const waiting = toAssignOrders(S), late = waiting.filter(o => deliveryLate(S, o)).length, road = onRoadOrders(S);
  const failed = road.filter(o => o.delivery.state === 'failed').length, going = road.filter(o => o.delivery.state !== 'failed');
  const drivers = driverDay(S, T), onLeave = drivers.filter(d => d.today === 'leave'), here = drivers.filter(d => d.today === 'in').length;
  return {
    main: {label: 'Assign deliveries', route: 'f68.assign', lead: 'scooter'},
    quick: [], label: 'Deliveries today',
    figures: [
      {name: 'To assign', value: String(waiting.length), route: 'f68.assign', ...(late ? {move: change('bad', '', `${late} late`)} : {}), note: late ? '' : 'picked, with no driver'},
      {name: 'On the road', value: String(going.length), route: 'f68.road', note: `with ${n1(new Set(going.map(o => o.delivery.driver)).size, 'driver', 'drivers')}`},
      {name: 'Failed', value: String(failed), route: 'f68.road', query: {st: 'Delivery failed'}, note: failed ? 'needs a new time' : 'none today'},
      {name: 'Drivers checked in', value: `${here} of ${drivers.length - onLeave.length}`, route: 'f68.drivers', note: onLeave.length === 1 ? `${onLeave[0].name} is on leave` : onLeave.length ? `${onLeave.length} are on leave` : 'nobody is on leave'},
    ],
    panel: panelHead('Drivers today', '') + (drivers.length ? list(drivers.map(d => [d.name, d.today === 'leave' ? 'On leave' : `${d.today === 'away' ? 'No check-in, ' : ''}${n1(d.left, 'stop', 'stops')} left`])) : text('No driver works at this branch.')),
  };
}

const HOMES = {dispatcher, cashier, marketer, finance, receiver, buyer, returns: returnsApprover, invapprover: inventoryApprover};
export const roleHome = (role, ctx) => (HOMES[role] ? HOMES[role](ctx) : null);
