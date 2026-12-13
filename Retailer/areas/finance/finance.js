// Finance (owner, 25 Nov 2026; design system 27 Nov, samples system/look/ sales and order): flows 55 to 58, 66 and 67, store-driven on
// components/finance-data.js, which READS the other modules. Supplier bills come from the invoices Purchasing records, with its three-way
// match; pay, part-pay, fail and retry; ask the supplier for a credit; expenses with a receipt, an approver and a payer; card settlements
// worked out from the card sales Sales recorded; cash from the drawer to the safe to the bank; and the day or period with VAT. Saving routes
// carry run=1 and change nothing on a replay.
import {formCard} from '../../components/list-parts.js';
import {choiceField} from '../../components/list-parts.js';
import {acts} from '../../components/access.js';
import {isWarehouse} from '../../components/place.js';
import {mount} from '../../components/app.js';
import {esc, chip, dropdown, formField, table, emptyBlock, notice} from '../../components/ui.js';
import {sectionNav} from '../../components/section-nav.js';
import {loadCtx, buildFrame, subOf, by, card, facts, editable, setToast, showMain, ready, goTo, button, dateInput, bindDates, bindRanges, rangePicker, windowOf} from '../team/team-frame.js';
import {pageHead, moreMenu, nameCell, part, panel, wide, figures, totals, ask} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, actCell, menuCell, factsPanel, historyTable, recordHead, recordPage, textLink, missingPage, formShell} from '../../components/list-parts.js';
import {can} from '../../components/team-data.js';
import {loadSales, sessionOf} from '../../components/sales-data.js';
import {loadPurchasing} from '../../components/purchasing-data.js';
import * as F from '../../components/finance-data.js';
import {loadDemo} from '../../components/demo-data.js';
import {payoutLabel, loadMarket, confirmPayout, releaseHold} from '../../components/market-store.js';

const {money, showDate} = F;
const tabs = key => `<div id="sections">${sectionNav('finance', key)}</div>`;
const mayView = ctx => !!ctx.me && can(ctx.me.name, 'finance.view', ctx.T);
const mayPay = ctx => !!ctx.me && can(ctx.me.name, 'finance.pay', ctx.T);
const mayApprove = ctx => !!ctx.me && can(ctx.me.name, 'finance.approve', ctx.T);
const roleLine = (ctx, text) => `<div class="role-note">${notice({title: `Signed in as ${ctx.me ? ctx.me.name : 'a guest'}`, text, tone: 'info'})}</div>`;
const payNote = ctx => (mayPay(ctx) ? '' : roleLine(ctx, 'Your role cannot schedule payments or move money. The owner does that.'));
const TOASTS = {drawn: 'Withdrawal recorded', cost: 'Cost type saved', credit: 'Credit requested from the supplier', 'credit-ok': 'Credit applied to the bill', 'credit-no': 'Credit request cancelled', accepted: 'Difference accepted, the bill can be paid', scheduled: 'Payment scheduled. It is not paid until you confirm it', paid: 'Payment confirmed', failed: 'Payment marked as failed',
  submitted: 'Expense submitted for approval', edited: 'Expense submitted again', approved: 'Expense approved', returned: 'Expense returned', rejected: 'Expense rejected', 'exp-paid': 'Expense paid', settled: 'Settlement recorded', payout: 'Payout confirmed as received', payoutsAll: 'Every ended day is confirmed as received', payoutReleased: 'Hold released and the payout confirmed', deposit: 'Deposit recorded', cashup: 'Cash moved to the safe'};
const dayLabel = iso => showDate(iso).replace(/ 2026$/, '');
const n1 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const total = (list, of = x => x.amount) => list.reduce((n, x) => n + of(x), 0);
// A payment, a credit and a settlement in one or two words.
const PAY_STATUS = {scheduled: ['info', 'Scheduled'], paid: ['success', 'Paid'], failed: ['danger', 'Failed']};
const CREDIT_STATUS = {requested: ['info', 'Requested'], applied: ['success', 'Applied'], cancelled: ['neutral', 'Cancelled']};
const SETTLE_STATUS = {waiting: ['info', 'At bank'], matched: ['success', 'Matched'], explained: ['neutral', 'Explained']};
// The status of a row with the detail under it.
const billLink = b => ({route: 'f55.bill-view', query: {bill: b.id}});
const payQuery = b => ({bill: b.id, amount: (b.available / 100).toFixed(2), method: 'Bank transfer', pdate: b.due < F.TODAY_ISO ? F.TODAY_ISO : b.due});

// ---------- the head of the Finance tabs and the shared page shapes ----------
// "New expense" is on every tab; every other action of a tab is behind the three dots.
function financeHead(dots = []) {
  const items = [...dots, {label: 'Business reports', icon: 'chart', route: 'f59.reports-list'}, {label: 'Print this page', icon: 'printer', print: true}];
  return pageHead({title: 'Finance', lead: subOf(), mainHtml: button({label: 'New expense', variant: 'primary', route: 'f57.expense-form', query: {}, lead: 'plus'}), menuHtml: moreMenu('page-more', 'Finance actions', items)});
}
const listPage = (tab, body, dots) => `<div class="list-page">${financeHead(dots)}${tabs(tab)}${body}</div>`;
const noAccess = ctx => pageHead({title: 'Finance', lead: subOf()}) + emptyBlock({title: 'Your role cannot open Finance', text: `You are signed in as ${ctx.me ? ctx.me.name : 'a guest'}. Finance is for the owner and store managers. Use Switch person to change.`});
const BACK = {bills: {label: 'Supplier bills', route: 'f55.bills'}, payables: {label: 'Payables', route: 'f56.due-bills'}, expenses: {label: 'Expenses', route: 'f57.expenses'}, settlements: {label: 'Payment settlements', route: 'f58.settlements'}, cash: {label: 'Cash', route: 'f66.cash'}};
const dd = (id, label, value, options, extra = '') => `<div class="form-field${extra}"><p class="field-label">${label}</p>${dropdown({id, label, param: id, value, options, placeholder: 'Choose', fullWidth: true})}</div>`;

// ---------- Supplier bills (flow 55) ----------
// What can be done with a bill, the next step first.
const billActions = (ctx, b) => (!mayPay(ctx) ? [] : [
  ['ready', 'partly'].includes(b.status) && {label: 'Pay this bill', icon: 'cash', route: 'f56.schedule-form', query: payQuery(b)},
  b.status === 'unmatched' && b.diff > 0 && {label: 'Request a credit', icon: 'undo', route: 'f55.credit-form', query: {bill: b.id}},
  b.status === 'unmatched' && {label: 'Accept the difference', icon: 'check', route: 'f55.bill-accept', query: {bill: b.id}},
].filter(Boolean));
const orderItem = b => ({label: 'Open the order', icon: 'file', route: 'f31.po-record', query: {po: b.order}});

function billsPage(ctx, params) {
  const P = loadPurchasing(), bills = F.billsOf(ctx.F, P), q = params.get('q') || '', st = params.get('st') || 'all', sup = params.get('sup') || 'all';
  const rows = [...bills].sort((a, b) => (a.balance > 0 ? 0 : 1) - (b.balance > 0 ? 0 : 1) || (a.balance > 0 ? a.due.localeCompare(b.due) : b.due.localeCompare(a.due))).map(b => ({
    text: `${b.number} ${b.supplierName} ${b.order}`,
    f: {st: [b.status, ...(b.balance > 0 ? ['open'] : []), ...(b.overdue ? ['overdue'] : [])], sup: b.supplier},
    cells: [nameCell({title: b.number, sub: `${b.order} · ${showDate(b.date)}`, ...billLink(b)}), textCell(b.supplierName), textCell(dayLabel(b.due), b.overdue ? 'Overdue' : ''),
      numCell(money(b.total)), numCell(money(b.balance)), statusCell(F.BILL_STATUS[b.status]), menuCell(`bill-more-${b.id.replace(/\W/g, '-')}`, `Actions for ${b.number}`, [...billActions(ctx, b), orderItem(b)])]}));
  const owing = bills.filter(b => b.balance > 0), late = bills.filter(b => b.overdue), decide = bills.filter(b => b.status === 'unmatched');
  const sum = figures('Supplier bills in short', [
    {name: 'Owed to suppliers', value: money(total(owing, b => b.balance)), note: n1(owing.length, 'bill', 'bills'), route: 'f55.bills', query: {st: 'open'}},
    {name: 'To decide', value: String(decide.length), note: 'Billed differently', route: 'f55.bills', query: {st: 'unmatched'}},
    {name: 'Overdue', value: String(late.length), note: late.length ? money(total(late, b => b.balance)) : 'Nothing past its terms', route: 'f55.bills', query: {st: 'overdue'}},
  ]);
  const statuses = [{value: 'open', label: 'Not paid yet'}, {value: 'overdue', label: 'Overdue'}, ...Object.entries(F.BILL_STATUS).map(([value, s]) => ({value, label: s[1]}))];
  const bar = filterBar({q, search: 'Search bill, supplier or order', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', statuses)},
    {id: 'sup', label: 'Supplier', value: sup, options: optionsOf('All suppliers', P.suppliers.map(s => ({value: s.code, label: s.name})))}]});
  const list = pagedTable({label: 'Supplier bills', page: params.get('page'), noun: ['bill', 'bills'], rows: shownRows(rows, {q, picked: {st, sup}}),
    cols: [['Bill', 'minmax(0,1.6fr)'], ['Supplier', 'minmax(0,1.4fr)'], ['Due', 'minmax(0,0.8fr)'], ['Total', 'minmax(0,0.9fr)'], ['Balance', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']],
    empty: bills.length ? noMatch('f55.bills') : {title: 'No supplier bill yet', text: 'A bill appears when Purchasing records a supplier invoice on a received order.', action: button({label: 'Open Purchasing', variant: 'secondary', route: 'f31.purchasing-home'})}});
  return listPage('bills', sum + bar + list,[{label: 'Open Purchasing', icon: 'truck', route: 'f31.purchasing-home'}]);
}

function billPage(ctx, params) {
  const b = F.billOf(params.get('bill') || '', ctx.F, loadPurchasing());
  if (!b) return missingPage(BACK.bills, 'Bill not found', 'Open a bill from Supplier bills.');
  const credits = ctx.F.credits.filter(c => c.bill === b.id), pays = ctx.F.payments.filter(p => p.bill === b.id);
  const [next, ...rest] = billActions(ctx, b);
  const head = recordHead({back: BACK.bills, title: b.number, state: F.BILL_STATUS[b.status], line: `${b.supplierName} · invoice of ${showDate(b.date)}`,
    mainHtml: next ? button({label: next.label, variant: 'primary', route: next.route, query: next.query, lead: next.icon}) : '',
    menuHtml: moreMenu('page-more', 'Bill actions', [...rest, orderItem(b), {label: 'Print this page', icon: 'printer', print: true}])});
  const says = b.status === 'unmatched' ? `${b.diff > 0 ? 'The supplier billed more than was received. Ask for a credit, or accept the difference.' : 'The supplier billed less than was received. Accept the difference to pay it.'} It cannot be paid until then.`
    : 'What was ordered, received and billed.';
  const match = part('match', 'Three-way match', says, factsPanel([['Ordered', money(b.ordered)], ['Received and accepted', money(b.received)], ['Billed by the supplier', money(b.invoiced)],
    ['Difference', b.diff === 0 ? 'None' : `${b.diff > 0 ? 'Over-billed by' : 'Under-billed by'} ${money(Math.abs(b.diff))}`],
    ...(b.approval ? [['Difference accepted by', `${b.approval.by}, ${showDate(b.approval.on)}`], ['Why', b.approval.note]] : [])]));
  const about = part('bill', 'Bill', 'Who billed it and when it is due.', factsPanel([['Supplier', textLink(b.supplierName, 'f29.supplier-detail', {supplier: b.supplier}), 'html'],
    ['Order', textLink(b.order, 'f31.po-record', {po: b.order}), 'html'], ['Invoice date', showDate(b.date)], ['Due', `${showDate(b.due)}${b.overdue ? ' · overdue' : ''}`]]));
  const amounts = part('amounts', 'Amounts', 'What is still owed.', panel(totals([['Before VAT', money(b.ex)], ['VAT', money(b.vat)], ['Total', money(b.total)], ['Credits applied', money(-b.credit)], ['Paid', money(-b.paid)], ['Balance', money(b.balance), 'total']])));
  const open = c => c.status === 'requested' && mayPay(ctx);
  const cr = credits.length ? wide('credits', 'Credits', 'What the supplier is asked to take off.', pagedTable({label: 'Credits', page: params.get('cp'), param: 'cp', noun: ['credit', 'credits'],
    cols: [['Credit', 'minmax(0,2.4fr)'], ['Asked', 'minmax(0,1fr)'], ['Amount', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']],
    rows: credits.map(c => ({cells: [textCell(c.id, c.reason), textCell(dayLabel(c.on), c.by), numCell(money(c.amount)), statusCell(CREDIT_STATUS[c.status]),
      menuCell(`credit-more-${c.id}`, `Actions for ${c.id}`, open(c) ? [{label: 'Supplier confirmed', icon: 'check', route: 'f55.credit-confirming', query: {bill: b.id, cr: c.id, run: '1'}}, {label: 'Cancel request', icon: 'x', open: `cancel-${c.id}`, danger: true}] : [])]}))})) : '';
  const pt = pays.length ? wide('payments', 'Payments', 'A payment counts once a second person confirms it.', pagedTable({label: 'Payments', page: params.get('pp'), param: 'pp', noun: ['payment', 'payments'],
    cols: [['Payment', 'minmax(0,1.6fr)'], ['How', 'minmax(0,1.4fr)'], ['Amount', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)']],
    rows: pays.map(p => ({cells: [nameCell({title: p.id, sub: showDate(p.date), route: 'f56.payment-view', query: {pay: p.id}}), textCell(p.method), numCell(money(p.amount)), statusCell(PAY_STATUS[p.status])]}))})) : '';
  const dialogs = credits.filter(open).map(c => ask({id: `cancel-${c.id}`, title: `Cancel the request ${c.id}?`, text: `The supplier is no longer asked to take ${money(c.amount)} off this bill.`, danger: true, no: 'Keep request',
    yes: {label: 'Cancel request', route: 'f55.credit-cancelling', query: {bill: b.id, cr: c.id, run: '1'}}})).join('');
  return recordPage(head, payNote(ctx), match, about, amounts, cr, pt) + dialogs;
}
function creditState(ctx, params) {
  const b = F.billOf(params.get('bill') || '', ctx.F, loadPurchasing());
  const v = {amount: params.has('amount') ? params.get('amount') : b && b.diff > 0 ? (Math.min(b.diff * 1.15, F.creditLimit(b)) / 100).toFixed(2) : '', reason: params.get('reason') || ''};
  return {b, v, problem: F.creditProblem(ctx.F, b, v.amount, v.reason, by())};
}
function creditPage(ctx, params) {
  const st = creditState(ctx, params), b = st.b, show = params.get('check') === '1' || params.has('reason');
  if (!b) return billPage(ctx, params);
  const lim = F.creditLimit(b) - ctx.F.credits.filter(c => c.bill === b.id && c.status !== 'cancelled').reduce((n, c) => n + c.amount, 0);
  const am = editable(formField({id: 'f-amount', label: 'Credit amount (SAR, required)', value: st.v.amount, helper: `Up to ${money(Math.max(0, lim))}, VAT included`, error: show && /amount|zero|more than/.test(st.problem) ? st.problem : ''}), 'f-amount', 'amount');
  const rs = editable(formField({id: 'f-reason', label: 'Why (required)', value: st.v.reason, helper: 'Such as 104 billed, 96 received', error: show && /why the credit/.test(st.problem) ? st.problem : ''}), 'f-reason', 'reason');
  return formShell({back: {label: b.number, ...billLink(b)}, title: 'Request a credit', lead: `${b.supplierName} · ${b.number}`,
    cards: card('Over-billing', facts([['Ordered', money(b.ordered)], ['Received', money(b.received)], ['Billed', money(b.invoiced)], ['Over-billed', `<strong>${money(b.diff)}</strong>`]])) + card('The credit', `<div class="form-grid">${am}${rs}</div>`),
    main: button({label: 'Request credit', variant: 'primary', route: 'f55.credit-saving', query: {bill: b.id, amount: st.v.amount, reason: st.v.reason, run: '1', n: String(ctx.F.seq.cr)}, disabled: !!st.problem, title: st.problem})});
}
function acceptPage(ctx, params) {
  const b = F.billOf(params.get('bill') || '', ctx.F, loadPurchasing()); if (!b) return billPage(ctx, params);
  const note = params.get('note') || '', problem = F.acceptProblem(b, by(), note), show = params.has('note');
  const nt = editable(formField({id: 'f-note', label: 'Why it is accepted (required)', value: note, helper: 'Kept with the bill', error: show && problem ? problem : ''}), 'f-note', 'note');
  return formShell({back: {label: b.number, ...billLink(b)}, title: 'Accept the difference', lead: `${b.supplierName} · ${b.number}`,
    note: notice({title: `The bill is ${money(Math.abs(b.diff))} ${b.diff > 0 ? 'above' : 'below'} what was received`, text: 'Accepting it means you pay the billed amount.', tone: 'warning'}),
    cards: card('Decision', `<div class="form-grid">${nt}</div>`),
    main: button({label: 'Accept the difference', variant: 'primary', route: 'f55.bill-accepting', query: {bill: b.id, note, run: '1'}, disabled: !!problem, title: problem})});
}
function billWrites(ctx, route, params) {
  const bid = params.get('bill') || '', b = F.billOf(bid, ctx.F, loadPurchasing()), run = params.get('run') === '1';
  const back = (extra = {}) => goTo('f55.bill-view', {bill: bid, ...extra});
  if (!b || !run) { back(); return; }
  if (route === 'f55.credit-saving') {
    const st = creditState(ctx, params);
    // The page carries the number of credits it was opened at, so the same address opened again asks for nothing twice.
    if (st.problem || params.get('n') !== String(ctx.F.seq.cr)) { st.problem && params.get('n') === String(ctx.F.seq.cr) ? goTo('f55.credit-form', {bill: bid, amount: st.v.amount, reason: st.v.reason, check: '1'}) : back(); return; }
    F.requestCredit(ctx.F, b, st.v.amount, st.v.reason, by()); back({saved: 'credit'}); return;
  }
  if (route === 'f55.bill-accepting') { const r = F.acceptBill(ctx.F, b, by(), params.get('note') || ''); r.error ? goTo('f55.bill-accept', {bill: bid, note: params.get('note') || ''}) : back({saved: 'accepted'}); return; }
  const c = ctx.F.credits.find(x => x.id === params.get('cr'));
  if (c && route === 'f55.credit-confirming') { F.confirmCredit(ctx.F, c, by()); back({saved: 'credit-ok'}); return; }
  if (c && route === 'f55.credit-cancelling') { F.cancelCredit(ctx.F, c, by()); back({saved: 'credit-no'}); return; }
  back();
}

// ---------- Payables and payments (flow 56) ----------
function payablesPage(ctx, params) {
  const P = loadPurchasing(), all = F.billsOf(ctx.F, P), open = all.filter(b => b.balance > 0), q = params.get('q') || '', sup = params.get('sup') || 'all', pst = params.get('pst') || 'all';
  const late = open.filter(b => b.overdue), waiting = ctx.F.payments.filter(p => p.status === 'scheduled'), paid = ctx.F.payments.filter(p => p.status === 'paid');
  const sum = figures('Payments in short', [
    {name: 'Owed to suppliers', value: money(total(open, b => b.balance)), note: n1(open.length, 'bill', 'bills')},
    {name: 'Overdue', value: money(total(late, b => b.balance)), note: n1(late.length, 'bill', 'bills')},
    {name: 'To confirm', value: money(total(waiting)), note: n1(waiting.length, 'payment', 'payments'), route: 'f56.due-bills', query: {pst: 'scheduled'}},
    {name: 'Paid this month', value: money(total(paid)), note: n1(paid.length, 'payment', 'payments'), route: 'f56.due-bills', query: {pst: 'paid'}},
  ]);
  const bar = filterBar({q, search: 'Search bill, payment or supplier', filters: [{id: 'sup', label: 'Supplier', value: sup, options: optionsOf('All suppliers', P.suppliers.map(s => ({value: s.code, label: s.name})))},
    {id: 'pst', label: 'Payment', value: pst, options: optionsOf('All payments', Object.entries(PAY_STATUS).map(([value, s]) => ({value, label: s[1]})))}]});
  const searched = q || sup !== 'all';
  const toPay = [...open].sort((a, b) => a.due.localeCompare(b.due)).map(b => {
    const payable = ['ready', 'partly'].includes(b.status) && mayPay(ctx);
    return {text: `${b.number} ${b.supplierName} ${b.order}`, f: {sup: b.supplier}, cells: [nameCell({title: b.number, sub: b.order, ...billLink(b)}), textCell(b.supplierName), textCell(dayLabel(b.due), b.overdue ? 'Overdue' : ''), numCell(money(b.balance)), statusCell(F.BILL_STATUS[b.status]),
      actCell(payable ? {label: 'Pay', route: 'f56.schedule-form', query: payQuery(b), compact: true, aria: `Pay bill ${b.number}`} : {label: 'Open', ...billLink(b), compact: true, aria: `Open bill ${b.number}`})]};
  });
  const payRows = ctx.F.payments.map(p => ({text: `${p.id} ${p.supplierName} ${p.bill}`, f: {sup: p.supplier, pst: p.status}, cells: [nameCell({title: p.id, sub: `${showDate(p.date)} · ${p.method}`, route: 'f56.payment-view', query: {pay: p.id}}), textCell(p.supplierName), textCell(p.bill.split('/')[1]), numCell(money(p.amount)), statusCell(PAY_STATUS[p.status])]}));
  const owed = Object.values(open.reduce((m, b) => { const s = (m[b.supplier] = m[b.supplier] || {code: b.supplier, name: b.supplierName, bills: 0, owed: 0, late: 0}); s.bills += 1; s.owed += b.balance; if (b.overdue) s.late += b.balance; return m; }, {})).sort((a, b) => b.owed - a.owed);
  const supRows = owed.map(s => ({text: s.name, f: {sup: s.code}, cells: [nameCell({title: s.name, route: 'f29.supplier-detail', query: {supplier: s.code}}), numCell(String(s.bills)), numCell(money(s.owed)), numCell(money(s.late))]}));
  const t1 = wide('to-pay', 'Bills to pay', 'The soonest due first.', pagedTable({label: 'Bills to pay', page: params.get('page'), noun: ['bill', 'bills'], rows: shownRows(toPay, {q, picked: {sup}}),
    cols: [['Bill', 'minmax(0,1.6fr)'], ['Supplier', 'minmax(0,1.4fr)'], ['Due', 'minmax(0,0.8fr)'], ['Balance', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--size-160)']],
    empty: searched && open.length ? noMatch('f56.due-bills') : {title: 'No bill is waiting to be paid', text: 'Every bill is paid, or none has been invoiced yet.'}}));
  const t2 = wide('payments', 'Payments', 'Made and scheduled.', pagedTable({label: 'Payments', page: params.get('pp'), param: 'pp', noun: ['payment', 'payments'], rows: shownRows(payRows, {q, picked: {sup, pst}}),
    cols: [['Payment', 'minmax(0,1.8fr)'], ['Supplier', 'minmax(0,1.4fr)'], ['Bill', 'minmax(0,1.2fr)'], ['Amount', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)']],
    empty: (searched || pst !== 'all') && ctx.F.payments.length ? noMatch('f56.due-bills') : {title: 'No payment yet', text: 'Pay a bill and it is listed here.'}}));
  const t3 = wide('suppliers', 'Owed by supplier', 'Unpaid bills added up.', pagedTable({label: 'Owed by supplier', page: params.get('sp'), param: 'sp', noun: ['supplier', 'suppliers'], rows: shownRows(supRows, {q, picked: {sup}}),
    cols: [['Supplier', 'minmax(0,2.2fr)'], ['Bills', 'minmax(0,0.8fr)'], ['Owed', 'minmax(0,1fr)'], ['Overdue', 'minmax(0,1fr)']],
    empty: searched && owed.length ? noMatch('f56.due-bills') : {title: 'Nothing owed', text: 'Every bill is paid.'}}));
  return listPage('payables', payNote(ctx) + sum + bar + t1 + t2 + t3);
}
function scheduleState(ctx, params) {
  const b = F.billOf(params.get('bill') || '', ctx.F, loadPurchasing());
  const v = {amount: params.has('amount') ? params.get('amount') : b ? (b.available / 100).toFixed(2) : '', method: params.get('method') || 'Bank transfer', date: params.get('pdate') || F.TODAY_ISO};
  return {b, v, problem: F.payProblem(ctx.F, b, v, by())};
}
function schedulePage(ctx, params) {
  const st = scheduleState(ctx, params), b = st.b; if (!b) return billPage(ctx, params);
  const show = params.has('amount') || params.get('check') === '1';
  const am = editable(formField({id: 'f-amount', label: 'Amount (SAR, required)', value: st.v.amount, helper: `The balance is ${money(b.available)}`, error: show && /amount|balance|more than/.test(st.problem) ? st.problem : ''}), 'f-amount', 'amount');
  const mt = dd('method', 'How it is paid (required)', st.v.method, F.METHODS.map(m => ({value: m, label: m})));
  const dt = dateInput('pdate', {label: 'Pay on (required)', value: st.v.date, error: show && /date/.test(st.problem) ? st.problem : '', helper: 'Today is 18 Oct 2026'});
  const other = /cash from the safe|safe holds|already|role|match/i.test(st.problem) && !/amount|balance|more than|date/.test(st.problem) ? notice({title: 'This payment cannot be scheduled', text: st.problem, tone: 'warning'}) : '';
  return formShell({back: {label: b.number, ...billLink(b)}, title: 'Schedule payment', lead: `${b.supplierName} · ${b.number}`, note: other,
    cards: card('Bill', facts([['Total', money(b.total)], ['Paid', money(b.paid)], ['Credits', money(b.credit)], ['Balance', `<strong>${money(b.balance)}</strong>`]])) +
      card('Payment', `<p class="card-text">It is scheduled, not paid. The balance falls when a second person confirms it.</p><div class="form-grid">${am}${mt}${dt}</div>`),
    main: button({label: 'Schedule payment', variant: 'primary', route: 'f56.payment-scheduling', query: {bill: b.id, amount: st.v.amount, method: st.v.method, pdate: st.v.date, run: '1', n: String(ctx.F.seq.pay)}, disabled: !!st.problem, title: st.problem})});
}
const paymentFacts = p => [['Supplier', p.supplierName], ['Bill', textLink(p.bill.split('/')[1], 'f55.bill-view', {bill: p.bill}), 'html'], ['Order', p.bill.split('/')[0]], ['Amount', money(p.amount)], ['How', p.method], ['Pay on', showDate(p.date)], ['Scheduled by', `${p.by}, ${showDate(p.on)}`],
  ...(p.status === 'paid' ? [['Confirmed by', `${p.paidBy}, ${showDate(p.paidOn)}`]] : []), ...(p.status === 'failed' ? [['Why it failed', p.failReason], ['Marked by', p.failedBy]] : [])];
function paymentPage(ctx, params, failing) {
  const p = F.paymentOf(ctx.F, params.get('pay') || '');
  if (!p) return missingPage(BACK.payables, 'Payment not found', 'Open a payment from Payables.');
  const here = {label: p.id, route: 'f56.payment-view', query: {pay: p.id}};
  if (failing && p.status === 'scheduled' && mayPay(ctx)) {
    const why = params.get('why') || '', ok = F.FAIL_REASONS.includes(why);
    return formShell({back: here, title: 'Mark as failed', lead: `${p.id} · ${p.supplierName}`,
      cards: card('Payment', facts([['Amount', money(p.amount)], ['How', esc(p.method)], ['Pay on', esc(showDate(p.date))]])) +
        card('Why it failed', `<p class="card-text">The balance does not change. Check the bank file before paying again.</p><div class="form-grid">${dd('why', 'Reason (required)', why, F.FAIL_REASONS.map(r => ({value: r, label: r})))}</div>`),
      main: button({label: 'Mark as failed', variant: 'primary', route: 'f56.payment-failing', query: {pay: p.id, why, run: '1'}, disabled: !ok, title: ok ? '' : 'Choose the reason'})});
  }
  const canConfirm = !!ctx.me && F.mayConfirm(ctx.me.name, ctx.T), no = p.status === 'scheduled' && canConfirm ? F.confirmProblem(ctx.F, p, by(), ctx.T) : '';
  const main = p.status === 'scheduled' && canConfirm ? button({label: 'Confirm paid', variant: 'primary', route: 'f56.payment-confirming', query: {pay: p.id, run: '1'}, disabled: !!no, title: no, lead: 'check'})
    : p.status === 'failed' && mayPay(ctx) ? button({label: 'Schedule a new payment', variant: 'primary', route: 'f56.schedule-form', query: {bill: p.bill, amount: '', method: p.method}, lead: 'plus'}) : '';
  const dots = [p.status === 'scheduled' && mayPay(ctx) ? {label: 'Mark as failed', icon: 'alert', route: 'f56.payment-fail', query: {pay: p.id}} : null, {label: 'Open the bill', icon: 'file', route: 'f55.bill-view', query: {bill: p.bill}}, {label: 'Print this page', icon: 'printer', print: true}];
  // One message: why it cannot be confirmed, or what the state means.
  const note = no ? notice({title: p.by === ctx.me.name ? 'A second person confirms this payment' : 'This payment cannot be confirmed yet', text: p.by === ctx.me.name ? `${no} Use Switch person to change.` : no, tone: 'warning'})
    : p.status === 'scheduled' ? (canConfirm ? notice({title: 'Not paid yet', text: 'Confirm it once the bank or the safe has paid it.', tone: 'info'}) : payNote(ctx))
      : p.status === 'failed' ? notice({title: 'This payment failed', text: 'Check the bank file so the bill is not paid twice, then schedule a new payment.', tone: 'warning'}) : '';
  const head = recordHead({back: {...BACK.payables}, title: p.id, state: PAY_STATUS[p.status], line: `${p.supplierName} · ${money(p.amount)}`, mainHtml: main, menuHtml: moreMenu('page-more', 'Payment actions', dots)});
  return recordPage(head, note, part('payment', 'Payment', 'What is paid, how and by whom.', factsPanel(paymentFacts(p))));
}
function paymentWrites(ctx, route, params) {
  const run = params.get('run') === '1';
  if (route === 'f56.payment-scheduling') {
    const st = scheduleState(ctx, params);
    if (!run || st.problem || params.get('n') !== String(ctx.F.seq.pay)) { goTo(st.b && params.get('n') === String(ctx.F.seq.pay) ? 'f56.schedule-form' : (st.b ? 'f55.bill-view' : 'f56.due-bills'), st.b ? {bill: st.b.id, amount: st.v.amount, method: st.v.method, pdate: st.v.date, check: '1'} : {}); return; }
    const r = F.schedulePayment(ctx.F, st.b, st.v, by()); goTo('f56.payment-view', {pay: r.payment.id, saved: 'scheduled'}); return;
  }
  const p = F.paymentOf(ctx.F, params.get('pay') || '');
  if (!p || !run) { goTo(p ? 'f56.payment-view' : 'f56.due-bills', p ? {pay: p.id} : {}); return; }
  if (route === 'f56.payment-confirming') { const r = F.confirmPayment(ctx.F, p, by()); goTo('f56.payment-view', {pay: p.id, ...(r.error ? {} : {saved: 'paid'})}); return; }
  const r = F.failPayment(ctx.F, p, params.get('why') || '', by()); goTo('f56.payment-view', {pay: p.id, ...(r.error ? {} : {saved: 'failed'})});
}

// ---------- Expenses (flow 57) ----------
const exOf = (ctx, params) => F.expenseOf(ctx.F, params.get('x') || '');
function expensesPage(ctx, params) {
  const q = params.get('q') || '', st = params.get('st') || 'all', cat = params.get('cat') || 'all', me = by().name;
  const actions = x => [
    x.status === 'submitted' && mayApprove(ctx) && x.by !== me && {label: 'Review', icon: 'check', route: 'f57.expense-view', query: {x: x.id}},
    x.status === 'approved' && mayPay(ctx) && {label: 'Pay', icon: 'cash', route: 'f57.expense-view', query: {x: x.id}},
    x.status === 'returned' && x.by === me && {label: 'Edit and submit again', icon: 'pencil', route: 'f57.expense-form', query: {x: x.id}},
  ].filter(Boolean);
  const rows = ctx.F.expenses.map(x => ({text: `${x.id} ${x.category} ${x.reason} ${x.by} ${x.receipt}`, f: {st: x.status, cat: x.category},
    cells: [nameCell({title: x.id, sub: showDate(x.date), route: 'f57.expense-view', query: {x: x.id}}), textCell(x.category), textCell(x.by), numCell(money(x.amount)), statusCell(F.EXP_STATUS[x.status]), menuCell(`expense-more-${x.id}`, `Actions for ${x.id}`, actions(x))]}));
  const waiting = ctx.F.expenses.filter(x => x.status === 'submitted'), toPay = ctx.F.expenses.filter(x => x.status === 'approved'), paid = ctx.F.expenses.filter(x => x.status === 'paid');
  const sum = figures('Expenses in short', [
    {name: 'To approve', value: String(waiting.length), note: money(total(waiting)), route: 'f57.expenses', query: {st: 'submitted'}},
    {name: 'To pay', value: money(total(toPay)), note: n1(toPay.length, 'expense', 'expenses'), route: 'f57.expenses', query: {st: 'approved'}},
    {name: 'Paid this month', value: money(total(paid)), note: n1(paid.length, 'expense', 'expenses'), route: 'f57.expenses', query: {st: 'paid'}},
  ]);
  const bar = filterBar({q, search: 'Search number, category, reason or person', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', Object.entries(F.EXP_STATUS).map(([value, s]) => ({value, label: s[1]})))},
    {id: 'cat', label: 'Category', value: cat, options: optionsOf('All categories', F.CATEGORIES)}]});
  const list = pagedTable({label: 'Expenses', page: params.get('page'), noun: ['expense', 'expenses'], rows: shownRows(rows, {q, picked: {st, cat}}),
    cols: [['Expense', 'minmax(0,1.2fr)'], ['Category', 'minmax(0,1.6fr)'], ['By', 'minmax(0,1.4fr)'], ['Amount', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']],
    empty: ctx.F.expenses.length ? noMatch('f57.expenses') : {title: 'No expense yet', text: 'Submit the first expense with its receipt.'}});
  return listPage('expenses', sum + bar + list);
}
function expState(ctx, params) {
  const x = exOf(ctx, params), g = (k, d) => (params.has(k) ? params.get(k) : d);
  const v = {category: g('cat', x ? x.category : ''), amount: g('amount', x ? (x.amount / 100).toFixed(2) : ''), reason: g('reason', x ? x.reason : ''), receipt: g('receipt', x ? x.receipt : ''), method: g('method', x ? x.method : 'Bank transfer')};
  const e = F.expenseProblems(ctx.F, v, x ? x.id : '');
  return {x, v, e, ok: !Object.keys(e).length && (!x || (x.status === 'returned' && x.by === by().name))};
}
function expFormPage(ctx, params) {
  const st = expState(ctx, params), x = st.x, v = st.v, show = params.get('check') === '1';
  if (params.get('x') && !x) return missingPage(BACK.expenses, 'Expense not found', 'Open an expense from Expenses.');
  const err = k => (show || String(v[k] || '') !== '') && st.e[k] ? st.e[k] : '';
  const fld = (k, id, label, helper = '', ph = '') => editable(formField({id: 'f-' + id, label, value: v[k], helper, placeholder: ph, error: err(k)}), 'f-' + id, id);
  const cat = `<div class="form-field${show && st.e.category ? ' has-error' : ''}"><p class="field-label">Category (required)</p>${dropdown({id: 'cat', label: 'Category', param: 'cat', value: v.category, placeholder: 'Choose the category', fullWidth: true, options: F.CATEGORIES.map(c => ({value: c, label: c}))})}${show && st.e.category ? `<p class="field-error">${esc(st.e.category)}</p>` : ''}</div>`;
  const mt = dd('method', 'How it will be paid (required)', v.method, F.METHODS.map(m => ({value: m, label: m})));
  const miss = Object.keys(st.e).map(k => ({category: 'Category', amount: 'Amount', reason: 'Reason', receipt: 'Receipt number', method: 'How it will be paid'}[k]));
  const blocked = x && !st.ok && !Object.keys(st.e).length ? 'Only the person who submitted a returned expense can edit it.' : '';
  return formShell({back: x ? {label: x.id, route: 'f57.expense-view', query: {x: x.id}} : BACK.expenses, title: x ? `Edit ${x.id}` : 'New expense', lead: subOf(),
    note: x && x.note ? notice({title: 'Returned', text: x.note, tone: 'warning'}) : blocked ? notice({title: 'This expense cannot be edited', text: blocked, tone: 'warning'}) : '',
    cards: card('Expense', `<div class="form-grid">${cat}${fld('amount', 'amount', 'Amount (SAR, required)', 'What was paid, VAT included', '85.00')}${fld('reason', 'reason', 'What it was for (required)', 'What was bought and why')}${fld('receipt', 'receipt', 'Receipt number (required)', 'Each number is used once')}${mt}</div>`),
    main: button({label: x ? 'Submit again' : 'Submit expense', variant: 'primary', route: 'f57.expense-saving', query: {x: x ? x.id : '', cat: v.category, amount: v.amount, reason: v.reason, receipt: v.receipt, method: v.method, run: '1', n: String(ctx.F.seq.exp)}, disabled: !st.ok, title: blocked || (st.ok ? '' : `To continue, complete: ${miss.join(', ')}`)})});
}
function expViewPage(ctx, params) {
  const x = exOf(ctx, params);
  if (!x) return missingPage(BACK.expenses, 'Expense not found', 'Open an expense from Expenses.');
  const me = by(), dec = params.get('decision') || '', note = params.get('note') || '';
  const problem = F.decideProblem(ctx.F, x, me, {decision: dec, note}), canDecide = x.status === 'submitted' && mayApprove(ctx) && x.by !== me.name;
  const payProblem = F.payExpenseProblem(ctx.F, x, me);
  const main = x.status === 'approved' && mayPay(ctx) ? button({label: x.method === 'Cash from the safe' ? 'Pay in cash from the safe' : 'Pay by bank transfer', variant: 'primary', route: 'f57.expense-paying', query: {x: x.id, run: '1'}, disabled: !!payProblem, title: payProblem, lead: 'cash'})
    : x.status === 'returned' && x.by === me.name ? button({label: 'Edit and submit again', variant: 'primary', route: 'f57.expense-form', query: {x: x.id}, lead: 'pencil'}) : '';
  const head = recordHead({back: BACK.expenses, title: x.id, state: F.EXP_STATUS[x.status], line: `${x.category} · ${money(x.amount)}`, mainHtml: main, menuHtml: moreMenu('page-more', 'Expense actions', [{label: 'Print this page', icon: 'printer', print: true}])});
  const message = x.status === 'submitted' && x.by === me.name ? notice({title: 'You cannot decide your own expense', text: 'Another person with the right to approve expenses decides it.', tone: 'info'})
    : x.status === 'approved' && payProblem ? notice({title: 'It cannot be paid yet', text: payProblem, tone: 'warning'}) : '';
  const details = part('expense', 'Expense', 'What was bought and the receipt.', factsPanel([['Category', x.category], ['Amount', money(x.amount)], ['What it was for', x.reason], ['Receipt number', x.receipt], ['How it is paid', x.method], ['Submitted', `${x.by}, ${showDate(x.date)}`],
    ['Decided by', x.decidedBy || ''], ['Note', x.note || ''], ['Paid', x.paidBy ? `${x.paidBy}, ${showDate(x.paidOn)}` : '']]));
  // The decision is a short form on the page of the expense.
  const decide = canDecide ? `<div class="decide"><section class="form-card"><h2 class="card-title">Your decision</h2><div class="form-grid">${dd('decision', 'Decision (required)', dec, [{value: 'approved', label: 'Approve'}, {value: 'returned', label: 'Return for correction'}, {value: 'rejected', label: 'Reject'}])}${editable(formField({id: 'f-note', label: dec && dec !== 'approved' ? 'Why (required)' : 'Note (optional)', value: note, error: dec && dec !== 'approved' && note && /Say why/.test(problem) ? problem : ''}), 'f-note', 'note')}</div>${dec && problem && !/Say why/.test(problem) ? `<p class="field-error">${esc(problem)}</p>` : ''}</section>` +
    `<div class="form-footer">${button({label: 'Record decision', variant: 'primary', route: 'f57.expense-deciding', query: {x: x.id, decision: dec, note, run: '1'}, disabled: !!problem, title: problem || ''})}</div></div>` : '';
  const hist = historyTable(x.history.map(h => ({what: h.what, when: h.on, by: h.by})), {units: false, text: 'Who did what.', page: params.get('hp')});
  return recordPage(head, message, details, decide, hist);
}
function expWrites(ctx, route, params) {
  const run = params.get('run') === '1', me = by();
  if (route === 'f57.expense-saving') {
    const st = expState(ctx, params);
    if (!run || !st.ok) { goTo('f57.expense-form', {x: params.get('x') || '', cat: st.v.category, amount: st.v.amount, reason: st.v.reason, receipt: st.v.receipt, method: st.v.method, check: '1'}); return; }
    if (st.x) { const r = F.resubmitExpense(ctx.F, st.x, st.v, me); goTo(r.expense ? 'f57.expense-view' : 'f57.expense-form', r.expense ? {x: st.x.id, saved: 'edited'} : {x: st.x.id, check: '1'}); return; }
    // The page carries the number of expenses at the time it was opened; the same address opened again submits nothing twice.
    if (params.get('n') !== String(ctx.F.seq.exp)) { const have = ctx.F.expenses.find(e => e.receipt.toLowerCase() === st.v.receipt.trim().toLowerCase()); goTo(have ? 'f57.expense-view' : 'f57.expenses', have ? {x: have.id, saved: 'submitted'} : {}); return; }
    const r = F.submitExpense(ctx.F, st.v, me); goTo('f57.expense-view', {x: r.expense.id, saved: 'submitted'}); return;
  }
  const x = exOf(ctx, params);
  if (!x || !run) { goTo(x ? 'f57.expense-view' : 'f57.expenses', x ? {x: x.id} : {}); return; }
  if (route === 'f57.expense-deciding') { const r = F.decideExpense(ctx.F, x, me, {decision: params.get('decision') || '', note: params.get('note') || ''}); goTo('f57.expense-view', {x: x.id, ...(r.error ? {decision: params.get('decision') || '', note: params.get('note') || ''} : {saved: params.get('decision')})}); return; }
  const r = F.payExpense(ctx.F, x, me); goTo('f57.expense-view', {x: x.id, ...(r.error ? {} : {saved: 'exp-paid'})});
}

// ---------- Settlements (flow 58) ----------
const endedDays = days => days.filter(d => d.status === 'expected' && d.date < F.TODAY_ISO);
function settlementsPage(ctx, params) {
  const S = loadSales(), days = F.cardDays(S), shop = F.shopPayouts(S), q = params.get('q') || '', st = params.get('st') || 'all', pays = mayPay(ctx);
  const waiting = days.filter(d => !F.settlementOf(ctx.F, d.date)), shopWaiting = shop.filter(d => d.status !== 'paid' && d.bank > 0), explained = ctx.F.settlements.filter(s => s.status === 'explained');
  const sum = figures('Money on the way', [
    {name: 'Card money on the way', value: money(total(waiting, d => d.expected)), note: n1(waiting.length, 'day', 'days'), route: 'f58.settlements', query: {st: 'waiting'}},
    ...(isWarehouse() ? [] : [{name: 'Shop payouts on the way', value: money(total(shopWaiting, d => d.bank)), note: n1(shopWaiting.length, 'day', 'days')}]),
    {name: 'Card fees paid', value: money(total(ctx.F.settlements, s => s.fee)), note: `${F.CARD_FEE_BPS / 100}% of till card sales`},
    {name: 'Differences explained', value: String(explained.length), note: n1(explained.length, 'settlement', 'settlements'), route: 'f58.settlements', query: {st: 'explained'}},
  ]);
  const bar = filterBar({q, search: 'Search a day or settlement', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', [{value: 'waiting', label: 'At bank'}, {value: 'matched', label: 'Matched'}, {value: 'explained', label: 'Explained'}, ...(isWarehouse() ? [] : [{value: 'held', label: 'Held'}, {value: 'topay', label: 'To pay'}])])}]});
  const tillRows = days.map(d => {
    const s = F.settlementOf(ctx.F, d.date), to = s ? {route: 'f58.settlement-view', query: {s: s.id}} : {route: 'f58.settlement-form', query: {day: d.date}};
    const key = s ? s.status : 'waiting';
    return {text: `${d.date} ${showDate(d.date)} ${s ? s.id : ''}`, f: {st: key}, cells: [
      nameCell({title: showDate(d.date), sub: s ? s.id : `${n1(d.sales, 'sale', 'sales')}${d.returns ? `, ${n1(d.returns, 'refund', 'refunds')}` : ''}`, ...to}), numCell(money(d.net)), numCell(money(d.fee)), numCell(money(d.expected)),
      statusCell(SETTLE_STATUS[key], s && s.difference ? `${money(Math.abs(s.difference))} ${s.expected < 0 ? `${s.difference < 0 ? 'more' : 'less'} taken` : s.difference < 0 ? 'less' : 'more'}` : ''),
      menuCell(`day-more-${d.date}`, `Actions for ${showDate(d.date)}`, [{label: s ? 'Open settlement' : 'Record settlement', icon: s ? 'file' : 'check', ...to}])]};
  });
  const noteOf = d => [d.status === 'held' && d.hold ? d.hold.reason : '', d.releaseNote ? 'Hold released: ' + d.releaseNote : '', d.status === 'expected' && d.date >= F.TODAY_ISO ? 'After the day ends' : '', d.paidOn ? 'Received ' + showDate(d.paidOn) : '', d.status === 'topay' ? 'Paid from Marketplace, Money' : ''].filter(Boolean).join(' · ');
  const shopActions = d => (!pays ? [] : [
    d.status === 'held' && {label: 'Release hold', icon: 'check', route: 'f58.payout-release', query: {d: d.date}},
    d.status === 'expected' && d.date < F.TODAY_ISO && {label: 'Confirm received', icon: 'check', route: 'f58.payout-confirm', query: {d: d.date, run: '1'}},
  ].filter(Boolean));
  const shopRows = shop.map(d => ({text: `${d.date} ${showDate(d.date)} ${d.ref || ''}`, f: {st: d.status === 'expected' ? 'waiting' : d.status === 'paid' ? 'matched' : d.status}, cells: [
    textCell(showDate(d.date), `${d.ref ? d.ref + ' · ' : ''}${n1(d.orders, 'order', 'orders')}`), numCell(money(d.sales)), numCell(money(d.fee)), numCell(money(d.cash)), numCell(d.bank < 0 ? `To Grabt ${money(-d.bank)}` : money(d.bank)),
    statusCell(payoutLabel[d.status], noteOf(d)), menuCell(`payout-more-${d.date}`, `Actions for the payout of ${showDate(d.date)}`, shopActions(d))]}));
  const filtered = q || st !== 'all';
  const till = wide('till-card', 'Till card sales', 'One line a day, matched against what the bank received.', pagedTable({label: 'Card settlements', page: params.get('page'), noun: ['day', 'days'], rows: shownRows(tillRows, {q, picked: {st}}),
    cols: [['Day', 'minmax(0,1.5fr)'], ['Card sales', 'minmax(0,1fr)'], ['Fee', 'minmax(0,0.8fr)'], ['Expected in bank', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,1fr)'], ['', 'var(--rt-control)']],
    empty: filtered && days.length ? noMatch('f58.settlements') : {title: 'No card sale yet', text: 'Card sales from Checkout appear here, one line a day.', action: button({label: 'Open Checkout', variant: 'secondary', route: 'f44.pos-home'})}}));
  const online = wide('shop-payouts', 'Shop payouts', `The commission is on the goods, not on delivery. ${pays ? 'Confirm a day when its money reached the bank.' : 'The owner or the Finance role confirms a day when its money reached the bank.'}`, pagedTable({label: 'Shop payouts', page: params.get('op'), param: 'op', noun: ['day', 'days'], rows: shownRows(shopRows, {q, picked: {st}}),
    cols: [['Day', 'minmax(0,1.4fr)'], ['Shop sales', 'minmax(0,0.9fr)'], ['Commission', 'minmax(0,0.8fr)'], ['Cash at the door', 'minmax(0,0.9fr)'], ['To the bank', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1.3fr)'], ['', 'var(--rt-control)']],
    empty: filtered && shop.length ? noMatch('f58.settlements') : {title: 'No shop payout yet', text: 'Shop orders handed over to customers appear here, one line a day.'}}));
  const ended = endedDays(shop);
  return listPage('settlements', sum + bar + till + (isWarehouse() ? '' : online), [pays && ended.length ? {label: 'Confirm ended days', icon: 'check', route: 'f58.payouts-confirming', query: {run: '1'}} : null, {label: 'See it in Marketplace', icon: 'store', route: 'f64.listings', query: {tab: 'money'}}]);
}
function stlState(ctx, params) {
  const day = F.cardDays().find(d => d.date === (params.get('day') || '')) || null;
  const v = {received: params.has('rec') ? params.get('rec') : day ? (Math.abs(day.expected) / 100).toFixed(2) : '', note: params.get('note') || ''};
  return {day, v, problem: F.settleProblem(ctx.F, day, v.received, v.note, by())};
}
function stlFormPage(ctx, params) {
  const st = stlState(ctx, params), d = st.day;
  if (!d) return missingPage(BACK.settlements, 'No card sale on that day', 'Open a day from Payment settlements.');
  const out = d.expected < 0, got = F.bankCents(d, st.v.received), diff = (got || 0) - d.expected, show = params.has('rec') || params.has('note');
  const rc = editable(formField({id: 'f-rec', label: out ? 'Taken from the bank (SAR, required)' : 'Received in the bank (SAR, required)', value: st.v.received, helper: out ? `Refunds are higher than sales, so the bank takes ${money(-d.expected)}` : `Expected ${money(d.expected)}`, error: show && /Enter what/.test(st.problem) ? st.problem : ''}), 'f-rec', 'rec');
  const nt = editable(formField({id: 'f-note', label: diff !== 0 && got !== null ? 'What explains the difference (required)' : 'Note (optional)', value: st.v.note, error: show && /explains/.test(st.problem) ? st.problem : ''}), 'f-note', 'note');
  const gap = got !== null ? `<p class="card-text">Difference: <strong>${diff === 0 ? 'none, it matches' : (diff > 0 ? '+' : '−') + money(Math.abs(diff))}</strong></p>` : '';
  return formShell({back: BACK.settlements, title: 'Settle card sales', lead: showDate(d.date),
    cards: card('Expected', facts([['Card sales', money(d.gross)], ['Card refunds', money(d.refunds)], ['Net card sales', money(d.net)], [`Processor fee (${F.CARD_FEE_BPS / 100}%)`, money(d.fee)], ['Expected in the bank', `<strong>${money(d.expected)}</strong>`]])) +
      card(out ? 'What the bank took' : 'What the bank received', `<div class="form-grid">${rc}${nt}</div>${gap}`),
    main: button({label: 'Record settlement', variant: 'primary', route: 'f58.settlement-saving', query: {day: d.date, rec: st.v.received, note: st.v.note, run: '1'}, disabled: !!st.problem, title: st.problem})});
}
function stlViewPage(ctx, params) {
  const s = ctx.F.settlements.find(x => x.id === params.get('s'));
  if (!s) return missingPage(BACK.settlements, 'Settlement not found', 'Open a settlement from Payment settlements.');
  const head = recordHead({back: BACK.settlements, title: s.id, state: SETTLE_STATUS[s.status], line: `Card sales of ${showDate(s.date)}`, menuHtml: moreMenu('page-more', 'Settlement actions', [{label: 'Print this page', icon: 'printer', print: true}])});
  const note = s.status === 'explained' ? notice({title: F.settleGap(s.expected, s.difference), text: s.note, tone: 'warning'}) : '';
  return recordPage(head, note, part('settlement', 'Settlement', 'Who recorded it and when.', factsPanel([['Day', showDate(s.date)], ['Recorded by', `${s.by}, ${showDate(s.on)}`], ['Difference', s.difference === 0 ? 'None' : money(s.difference)]])),
    part('amounts', 'Amounts', 'What was expected and what arrived.', panel(totals([['Card sales', money(s.gross)], ['Card refunds', money(s.refunds)], ['Processor fee', money(s.fee)], ['Expected', money(s.expected)], s.expected < 0 ? ['Taken from the bank', money(-s.received), 'total'] : ['Received in the bank', money(s.received), 'total']]))));
}
function stlWrites(ctx, params) {
  const st = stlState(ctx, params);
  if (st.day && F.settlementOf(ctx.F, st.day.date)) { goTo('f58.settlement-view', {s: F.settlementOf(ctx.F, st.day.date).id}); return; }
  if (params.get('run') !== '1' || st.problem) { goTo(st.day ? 'f58.settlement-form' : 'f58.settlements', st.day ? {day: st.day.date, rec: st.v.received, note: st.v.note} : {}); return; }
  const r = F.recordSettlement(ctx.F, st.day, st.v.received, st.v.note, by()); goTo('f58.settlement-view', {s: r.settlement.id, saved: 'settled'});
}

// ---------- Shop payouts (flow 58): confirmed here; Marketplace shows the same days, view only ----------
function releasePage(ctx, params) {
  const d = params.get('d') || '', p = loadMarket().payouts.find(x => x.date === d && x.status === 'held');
  if (!mayPay(ctx)) return missingPage(BACK.settlements, 'Your role cannot release a hold', 'The owner or the Finance role does it. Use Switch person to change.');
  if (!p) return missingPage(BACK.settlements, 'This day is not held', 'Open a held day from Payment settlements.');
  const why = params.get('why') || '', show = params.has('why') || params.get('check') === '1', short = why.trim().length < 5;
  const input = editable(formField({id: 'f-why', label: 'What was settled (required)', value: why, error: show && short ? 'Say what was settled with the customer or the bank.' : ''}), 'f-why', 'why');
  return formShell({back: BACK.settlements, title: 'Release the hold', lead: showDate(d),
    cards: card('Why it is held', facts([['Day', esc(showDate(d))], ['Sales', money(p.sales)], ...(p.cash ? [['Taken as cash', money(p.cash)]] : []), ['Reason', esc(p.hold.reason)], ['Order', esc(p.hold.order)]])) + card('Release it', `<div class="form-grid">${input}</div>`),
    main: button({label: 'Release the hold', variant: 'primary', route: 'f58.payout-releasing', query: {d, why, run: '1'}, disabled: short})});
}
function payoutWrites(ctx, route, params) {
  const M = loadMarket(), days = F.shopPayouts(loadSales(), M), d = params.get('d') || '';
  if (params.get('run') !== '1') { goTo('f58.settlements'); return; }
  if (route === 'f58.payout-releasing') {
    const r = releaseHold(M, d, params.get('why') || '', by(), ctx.T);
    goTo(r.error ? 'f58.payout-release' : 'f58.settlements', r.error ? {d, why: params.get('why') || '', check: '1'} : {saved: 'payoutReleased'});
    return;
  }
  const wanted = route === 'f58.payout-confirm' ? days.filter(x => x.date === d) : endedDays(days);
  const done = wanted.filter(x => !confirmPayout(M, x, by(), ctx.T).error).length;
  goTo('f58.settlements', done ? {saved: route === 'f58.payout-confirm' ? 'payout' : 'payoutsAll'} : {});
}

// ---------- Cash (flow 66) ----------
const PLACE = type => (type === 'drawer-to-safe' ? ['Register drawer', 'Safe'] : ['Safe', 'Bank']);
function cashPage(ctx, params) {
  const S = loadSales(), a = F.accountsOf(ctx.F, S), toBank = F.sessionsToBank(S, ctx.F), moves = ctx.F.moves, q = params.get('q') || '', mv = params.get('mv') || 'all';
  const sum = figures('Where the money is', [
    {name: 'In the drawers', value: money(a.drawer), note: 'Open register sessions'},
    {name: 'In the safe', value: money(a.safe), note: 'Cash on hand'},
    {name: 'In the bank', value: money(a.bank), note: 'After payments'},
    {name: 'Card money on the way', value: money(a.cardClearing), note: 'Not yet settled', route: 'f58.settlements'},
  ]);
  const bar = filterBar({q, search: 'Search session, move or person', filters: [{id: 'mv', label: 'Move', value: mv, options: optionsOf('All moves', [{value: 'drawer-to-safe', label: 'Drawer to safe'}, {value: 'safe-to-bank', label: 'Safe to bank'}])}]});
  const upRows = toBank.map(x => {
    const reg = S.registers.find(r => r.id === x.register);
    return {text: `${x.id} ${reg ? reg.name : x.register} ${x.openedBy}`, cells: [nameCell({title: x.id, sub: `${reg ? reg.name : x.register} · ${x.openedBy}`, route: 'f43.session-view', query: {session: x.id}}), textCell(showDate(x.closedOn)), numCell(money(x.counted)),
      actCell(mayPay(ctx) ? {label: 'Move to safe', route: 'f66.cash-up', query: {session: x.id, run: '1'}, compact: true, aria: `Move ${x.id} cash to the safe`} : null)]};
  });
  const mvRows = moves.map(m => ({text: `${m.id} ${m.session || ''} ${m.by}`, f: {mv: m.type}, cells: [textCell(m.id, `${showDate(m.on)}${m.session ? ' · ' + m.session : ''}`), textCell(PLACE(m.type)[0]), textCell(PLACE(m.type)[1]), numCell(money(m.amount)), textCell(m.by)]}));
  const up = wide('to-safe', 'Register cash to the safe', 'Closed sessions whose counted cash is not yet in the safe.', pagedTable({label: 'Closed sessions with cash to move', page: params.get('page'), noun: ['session', 'sessions'], rows: shownRows(upRows, {q}),
    cols: [['Session', 'minmax(0,2.2fr)'], ['Closed', 'minmax(0,1fr)'], ['Counted cash', 'minmax(0,1fr)'], ['', 'var(--size-160)']],
    empty: q && toBank.length ? noMatch('f66.cash') : {title: 'No cash is waiting', text: 'Close a register session in Sales and its counted cash shows here.'}}));
  const list = wide('moves', 'Cash moves', 'Drawer to safe, and safe to bank.', pagedTable({label: 'Cash moves', page: params.get('mp'), param: 'mp', noun: ['move', 'moves'], rows: shownRows(mvRows, {q, picked: {mv}}),
    cols: [['Move', 'minmax(0,1.6fr)'], ['From', 'minmax(0,1fr)'], ['To', 'minmax(0,0.8fr)'], ['Amount', 'minmax(0,0.9fr)'], ['By', 'minmax(0,1.2fr)']],
    empty: (q || mv !== 'all') && moves.length ? noMatch('f66.cash') : {title: 'No cash has been moved', text: 'Each move shows here with who made it.'}}));
  return listPage('cash', payNote(ctx) + sum + bar + up + list, [mayPay(ctx) ? {label: 'Deposit to the bank', icon: 'upload', route: 'f66.deposit-form', query: {}} : null]);
}
function depositPage(ctx, params) {
  const a = F.accountsOf(ctx.F), amount = params.has('amount') ? params.get('amount') : '', problem = F.moveProblem(ctx.F, 'safe-to-bank', amount, by()), show = params.has('amount');
  const am = editable(formField({id: 'f-amount', label: 'Amount to deposit (SAR, required)', value: amount, helper: `The safe holds ${money(a.safe)}`, error: show && problem ? problem : ''}), 'f-amount', 'amount');
  return formShell({back: BACK.cash, title: 'Deposit to the bank', lead: subOf(),
    cards: card('Deposit', `<p class="card-text">The cash leaves the safe and the bank balance rises by the same amount.</p><div class="form-grid">${am}</div>`),
    main: button({label: 'Record deposit', variant: 'primary', route: 'f66.deposit-saving', query: {amount, run: '1', n: String(ctx.F.seq.mov)}, disabled: !!problem, title: problem})});
}
function cashWrites(ctx, route, params) {
  const run = params.get('run') === '1';
  if (route === 'f66.cash-up') { const ses = sessionOf(loadSales(), params.get('session') || ''); if (run && ses) F.cashUp(ctx.F, loadSales(), ses, by()); goTo('f66.cash', {saved: run && ses && ctx.F.moves.some(m => m.session === ses.id) ? 'cashup' : ''}); return; }
  const amount = params.get('amount') || '', problem = F.moveProblem(ctx.F, 'safe-to-bank', amount, by());
  if (!run || problem) { goTo('f66.deposit-form', {amount}); return; }
  if (params.get('n') === String(ctx.F.seq.mov)) F.depositToBank(ctx.F, amount, by());
  goTo('f66.cash', {saved: 'deposit'});
}

// ---------- The day and VAT (flow 67) ----------
function summaryPage(ctx, params) {
  const S = loadSales(), P = loadPurchasing(), w = windowOf(params, {from: '2026-10-01', to: F.TODAY_ISO}), sm = F.summary(w.from, w.to, ctx.F, S, P), a = F.accountsOf(ctx.F, S), stock = F.stockValue();
  // The same number of days just before the chosen period, so the figures can be compared (owner, 13 Dec 2026).
  const days = Math.round((Date.parse(w.to) - Date.parse(w.from)) / 86400000) + 1;
  const shift = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const was = F.summary(shift(w.from, -days), shift(w.from, -1), ctx.F, S, P);
  const share = (part_, of_) => (of_ > 0 ? `${part_ < 0 ? '−' : ''}${Math.abs(part_ * 100 / of_).toFixed(1)}% of revenue` : 'No sales in this period');
  const growth = (now_, then_) => (then_ > 0 && now_ >= 0 ? `${now_ >= then_ ? 'Up' : 'Down'} ${Math.abs((now_ - then_) * 100 / then_).toFixed(1)}%`
    : now_ === then_ ? 'No change' : `${now_ > then_ ? 'Better' : 'Worse'} by ${money(Math.abs(now_ - then_))}`);
  const pct = share(sm.grossMargin, sm.revenueNet), netPct = share(sm.result, sm.revenueNet);
  const typed = (m, from, to, t) => -ctx.F.expenses.filter(x => ['approved', 'paid'].includes(x.status) && x.date >= from && x.date <= to && F.costType(ctx.F, x.category) === t).reduce((n, x) => n + x.amount, 0);
  // A cost or sales line that was nothing before only went up: more of a cost is not "better".
  const line = (name, note, now_, then_, compare = true) => [name, note, money(now_), money(then_),
    !compare ? growth(now_, then_) : then_ === 0 && now_ !== 0 ? `Up by ${money(Math.abs(now_))}` : growth(Math.abs(now_), Math.abs(then_))];
  const rows = [
    line('Sales without VAT', n1(sm.salesCount, 'sale', 'sales'), sm.gross - sm.vatOut, was.gross - was.vatOut),
    line('Refunds without VAT', n1(sm.returnCount, 'return', 'returns'), -(sm.refunds - sm.vatRef), -(was.refunds - was.vatRef)),
    line('Revenue', '', sm.revenueNet, was.revenueNet),
    line('Cost of goods sold', 'What the sold units cost when received', -sm.cogs, -was.cogs),
    line('Gross profit', pct, sm.grossMargin, was.grossMargin, false),
    line('Expenses approved or paid', n1(sm.expenseCount, 'expense', 'expenses'), -sm.expenses, -was.expenses),
    ...['Fixed', 'Variable'].map(t => line(`of which ${t.toLowerCase()}`, `${t} costs`, typed(sm, w.from, w.to, t), typed(was, shift(w.from, -days), shift(w.from, -1), t))),
    line('Stock written off', 'Posted write-offs at cost', -sm.loss, -was.loss),
    line('Net profit', netPct, sm.result, was.result, false)];
  const result = figures('The result of the period', [
    {name: 'Revenue', value: money(sm.revenueNet), note: `${growth(sm.revenueNet, was.revenueNet)} on the ${days} days before`},
    {name: 'Gross profit', value: money(sm.grossMargin), note: pct},
    {name: 'Net profit', value: money(sm.result), note: netPct},
    {name: 'Stock at cost', value: money(stock), note: 'On the shelves now'},
  ]);
  const pl = wide('profit', 'Profit and loss', `The period you chose, against the ${days} days before it. Before tax.`, table({label: 'Profit and loss', head: ['Line', 'From', 'Amount', 'Before', 'Change'], cols: ['minmax(0,1.5fr)', 'minmax(0,1.7fr)', 'minmax(0,1fr)', 'minmax(0,1fr)', 'minmax(0,1.1fr)'],
    rows: rows.map(r => [textCell(r[0]), textCell(r[1]), numCell(r[2]), numCell(r[3]), numCell(r[4])])}));
  const assets = a.drawer + a.safe + a.bank + a.cardClearing + a.shopClearing + stock;
  const now = part('position', 'Where the business stands', 'Today, whatever the period.', panel(totals([['Cash in drawers and the safe', money(a.drawer + a.safe)], ['In the bank', money(a.bank)], ['Card money on the way', money(a.cardClearing)], ['Shop payouts on the way', money(a.shopClearing)], ['Stock at cost', money(stock)], ['Owned', money(assets)], ['Owed to suppliers', money(-a.payable)], ['Net position', money(assets - a.payable), 'total']])));
  const methods = part('methods', 'Sales by payment method', 'Delivery fees are part of these sales.', panel(totals([['Cash', money(sm.byMethod.cash)], ['Cash to drivers', money(sm.byMethod.cod)], ['Card', money(sm.byMethod.card)], ['Credit and exchange', money((sm.byMethod.credit || 0) + (sm.byMethod.exchange || 0))], ['Paid with loyalty points', money(sm.byMethod.points || 0)], ['Paid in a delivery app', money(sm.byMethod.app || 0)], ['Delivery fees in these sales', money(sm.deliveryFees)]])));
  const vat = part('vat', 'VAT', 'Supplier invoices are recorded without VAT. VAT is added at 15%.', factsPanel([['Collected from customers', money(sm.vatOut - sm.vatRef)], ['Paid to suppliers', money(sm.vatIn)], [sm.vatDue >= 0 ? 'To pay the tax authority' : 'To claim back', money(Math.abs(sm.vatDue))], ['Bought from suppliers', `${money(sm.purchases)} · ${n1(sm.bills, 'bill', 'bills')}`]]));
  return listPage('summary', rangePicker({id: 'period', label: 'Period', from: w.from, to: w.to}) + result + `<div class="record-page">${pl}${now}${methods}${vat}</div>`);
}

// ---------- The owner's money (flow 77): what is left, what was taken out, and how each cost is counted ----------
const ownerOnly = () => acts('settings.change');
function ownerPage(ctx, params) {
  const S = loadSales(), P = loadPurchasing(), sm = F.summary('2026-10-01', F.TODAY_ISO, ctx.F, S, P), draws = F.drawsOf(ctx.F), out = draws.filter(d => d.on >= '2026-10-01').reduce((n, d) => n + d.amount, 0);
  const rows = [['Net profit of October', money(sm.result)], ['Taken out by you', money(-out)], ['Left for you', money(sm.result - out)]];
  return `<div class="list-page">${pageHead({title: 'Finance', lead: subOf(), mainHtml: button({label: 'Take money out', variant: 'primary', route: 'f77.withdraw', lead: 'wallet'}),
    menuHtml: moreMenu('page-more', 'Finance actions', [{label: 'Cost types', icon: 'settings', route: 'f77.costs'}, {label: 'Print this page', icon: 'printer', print: true}])})}${tabs('owner')}` +
    wide('left', 'From the sales to you', 'Salaries and every approved expense are already taken off.', table({label: 'Left for the owner', head: ['Line', 'Amount'], cols: ['minmax(0,2fr)', 'minmax(0,1fr)'], rows: rows.map(r => [textCell(r[0]), numCell(r[1])])})) +
    wide('draws', 'Withdrawals', 'Your own money. It is not an expense.', pagedTable({label: 'Withdrawals', page: params.get('page'), noun: ['withdrawal', 'withdrawals'], cols: [['Date', 'minmax(0,1fr)'], ['From', 'minmax(0,0.8fr)'], ['Note', 'minmax(0,2fr)'], ['Amount', 'minmax(0,1fr)']],
      rows: draws.map(d => ({cells: [textCell(showDate(d.on)), textCell(d.from), textCell(d.note || '—'), numCell(money(d.amount))]})), empty: {title: 'Nothing taken out yet', text: ''}})) + '</div>';
}
function drawState(params) {
  const s = {amount: params.get('amount') || '', from: params.get('src') || 'The bank', note: params.get('note') || ''};
  s.ok = /^\d{1,7}(\.\d{1,2})?$/.test(s.amount) && Number(s.amount) > 0 && ['The bank', 'The safe'].includes(s.from);
  return s;
}
function drawPage(ctx, params) {
  const s = drawState(params), a = F.accountsOf(ctx.F, loadSales()), has = s.from === 'The bank' ? a.bank : a.safe;
  const over = s.ok && F.cents(s.amount) > has;
  return formShell({back: {label: 'Left for the owner', route: 'f77.owner'}, title: 'Take money out', lead: 'Your own withdrawal. It is not an expense.',
    cards: formCard('The withdrawal', `<div class="form-grid">${editable(formField({id: 'f-amount', label: 'Amount (SAR)', value: s.amount, error: over ? `Only ${money(has)} is there.` : ''}), 'f-amount', 'amount')}${choiceField({id: 'src', label: 'From', value: s.from, options: ['The bank', 'The safe'].map(v => ({value: v, label: v}))})}${editable(formField({id: 'f-note', label: 'Note (optional)', value: s.note}), 'f-note', 'note')}</div>`),
    main: button({label: 'Record it', variant: 'primary', route: 'f77.withdraw-saving', query: {amount: s.amount, src: s.from, note: s.note, run: '1'}, disabled: !s.ok || over})});
}
function costsPage(ctx) {
  const rows = F.CATEGORIES.map(c => {
    const type = F.costType(ctx.F, c), sum = ctx.F.expenses.filter(x => x.category === c && ['approved', 'paid'].includes(x.status) && x.date >= '2026-10-01').reduce((n, x) => n + x.amount, 0);
    return {cells: [textCell(c), textCell(type), numCell(money(sum)), actCell(ownerOnly() ? {label: `Make ${type === 'Fixed' ? 'variable' : 'fixed'}`, route: 'f77.cost-saving', query: {cat: c, type: type === 'Fixed' ? 'Variable' : 'Fixed', run: '1'}, aria: `Change the type of ${c}`} : null)]};
  });
  return recordPage(pageHead({back: {label: 'Left for the owner', route: 'f77.owner'}, title: 'Cost types', lead: 'Fixed costs stay the same. Variable costs follow sales.'}),
    wide('cats', 'Expense categories', '', table({label: 'Expense categories', head: ['Category', 'Type', 'This month', 'Action'], cols: ['minmax(0,2fr)', 'minmax(0,1fr)', 'minmax(0,1fr)', 'var(--size-160)'], rows: rows.map(r => r.cells)})));
}

function render({route, found, params}) {
  // Costs and stock value come from the Inventory store, so it is there before anything is worked out.
  return loadDemo().then(() => loadCtx()).then(ctx => {
    ctx.F = F.loadFinance();
    buildFrame(ctx, route); bindDates(); bindRanges();
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (!mayView(ctx)) { showMain(noAccess(ctx)); ready(); return; }
    const W = {'f55.credit-saving': billWrites, 'f55.bill-accepting': billWrites, 'f55.credit-confirming': billWrites, 'f55.credit-cancelling': billWrites, 'f56.payment-scheduling': paymentWrites, 'f56.payment-confirming': paymentWrites, 'f56.payment-failing': paymentWrites, 'f57.expense-saving': expWrites, 'f57.expense-deciding': expWrites, 'f57.expense-paying': expWrites, 'f58.payout-confirm': payoutWrites, 'f58.payouts-confirming': payoutWrites, 'f58.payout-releasing': payoutWrites, 'f66.cash-up': cashWrites, 'f66.deposit-saving': cashWrites};
    if (W[route]) return W[route](ctx, route, params);
    if (route === 'f58.settlement-saving') return stlWrites(ctx, params);
    if (route === 'f77.withdraw-saving') { const s = drawState(params); if (params.get('run') === '1' && ownerOnly() && s.ok) F.takeOut(ctx.F, {amount: F.cents(s.amount), from: s.from, note: s.note}, by()); goTo('f77.owner', {saved: 'drawn'}); return; }
    if (route === 'f77.cost-saving') { if (params.get('run') === '1' && ownerOnly() && F.CATEGORIES.includes(params.get('cat'))) F.setCostType(ctx.F, params.get('cat'), params.get('type') === 'Fixed' ? 'Fixed' : 'Variable'); goTo('f77.costs', {saved: 'cost'}); return; }
    const pages = {'f77.owner': ownerPage, 'f77.withdraw': drawPage, 'f77.costs': costsPage, 'f55.bills': billsPage, 'f55.bill-view': billPage, 'f55.credit-form': creditPage, 'f55.bill-accept': acceptPage, 'f56.due-bills': payablesPage, 'f56.schedule-form': schedulePage, 'f56.payment-view': (c, p) => paymentPage(c, p, false), 'f56.payment-fail': (c, p) => paymentPage(c, p, true),
      'f57.expenses': expensesPage, 'f57.expense-form': expFormPage, 'f57.expense-view': expViewPage, 'f58.settlements': settlementsPage, 'f58.settlement-form': stlFormPage, 'f58.settlement-view': stlViewPage, 'f58.payout-release': releasePage, 'f66.cash': cashPage, 'f66.deposit-form': depositPage, 'f67.summary': summaryPage};
    showMain((pages[route] || billsPage)(ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}

mount({defaultRoute: 'f55.bills', render});
