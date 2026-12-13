// Finance store (owner, 25 Nov 2026). Finance does not keep a second copy of what other modules know. It READS them and keeps only what finance itself
// decides: payments to suppliers (scheduled by one person, confirmed by another), supplier credits, expenses and their approval, card settlements, and
// cash moves (drawer to safe, safe to bank).
//   Supplier bills      = the invoices Purchasing records against an order, with its three-way match (ordered, received, invoiced) and VAT on top.
//   Card takings        = the card payments and card refunds made at the till (Sales). Shop orders are not in them.
//   Shop payouts        = what Marketplace pays the market for each day of shop orders, after Grabt's fee.
//   Cash in the drawer  = the register sessions Sales records.
//   Stock losses        = the posted write-offs Inventory records.
// Everything is in whole halalas (cents) so figures add up. Kept in this tab (sessionStorage) as grabt.demo.finance.v3. The clock is the fixed 18 Oct 2026.
import {loadPurchasing, matchOf, supplierOf, rulesOf, orderOf} from './purchasing-data.js';
import {loadSales, expectedCash, TAX_PERCENT, isMarketOrder, allSales} from './sales-data.js';
import {loadMarket} from './market-store.js';
import {daysOf} from './market-ops.js';
import {peekDemo} from './demo-data.js';
import {can, loadTeam, memberByName} from './team-data.js';
import {placeStore} from './place.js';

const KEY = 'grabt.demo.finance.v4';
export const TODAY_ISO = '2026-10-18';
export const CARD_FEE_BPS = 150;            // the card processor keeps 1.5% of card takings
export const EXPENSE_LIMIT = 50000;         // a manager approves an expense up to SAR 500.00; above it the owner approves
export const OPENING_SAFE = 200000;         // SAR 2,000.00 in the safe at the start of the prototype
export const OPENING_BANK = 5000000;        // SAR 50,000.00 in the bank
export const CATEGORIES = ['Cleaning supplies', 'Delivery and taxi', 'Shelf labels and packaging', 'Repairs and maintenance', 'Utilities', 'Rent', 'Salaries', 'Office and stationery', 'Staff meals and welfare', 'Other'];
export const METHODS = ['Bank transfer', 'Cash from the safe'];
export const FAIL_REASONS = ['Bank rejected the transfer', 'Wrong account details', 'Not enough balance', 'Cancelled by us'];

// Card days before 17 Oct are already settled (the processor paid them, one with a fee difference the finance person explained), and the closed registers
// of 13 to 15 Oct are already in the safe, with one deposit to the bank, so the Cash and Payment settlements lists open with history.
function pastSettlements() {
  const S = loadSales(), out = [];
  let paid = 0;   // the days the bank had money to pay; every second one arrived short
  cardDays(S).filter(d => d.date < '2026-10-17').sort((a, b) => a.date.localeCompare(b.date)).forEach((d, i) => {
    const diff = d.expected > 120 && paid++ % 2 === 1 ? -120 : 0, n = i + 1;
    out.unshift({id: 'STL-' + String(n).padStart(2, '0'), date: d.date, gross: d.gross, refunds: d.refunds, fee: d.fee, expected: d.expected, received: d.expected + diff, difference: diff, note: diff ? 'The processor held back a chargeback fee' : '', status: diff ? 'explained' : 'matched', by: 'Sara Ali', on: d.date});
  });
  return out;
}
const pastMoves = () => [
  {id: 'MOV-004', type: 'safe-to-bank', amount: 30000, by: 'Sara Ali', on: '2026-10-16'},
  {id: 'MOV-003', type: 'drawer-to-safe', amount: 11475, session: 'SES-022', by: 'Layla Haddad', on: '2026-10-16'},
  {id: 'MOV-002', type: 'drawer-to-safe', amount: 5250, session: 'SES-021', by: 'Layla Haddad', on: '2026-10-15'},
  {id: 'MOV-001', type: 'drawer-to-safe', amount: 16300, session: 'SES-020', by: 'Sara Ali', on: '2026-10-14'},
];
const seed = () => ({
  seq: {pay: 6, exp: 44, stl: pastSettlements().length + 1, cr: 4, mov: 5},
  payments: [
    {id: 'PAY-005', bill: 'PO-020/NPS-INV-9041', supplier: 'SUP-005', supplierName: 'Najd Pantry Supply', amount: 17940, method: 'Bank transfer', date: '2026-10-12', status: 'paid', by: 'Sara Ali', on: '2026-10-12', paidOn: '2026-10-12', paidBy: 'Layla Haddad'},
    {id: 'PAY-004', bill: 'PO-022/GFP-INV-5530', supplier: 'SUP-002', supplierName: 'Gulf Fresh Produce', amount: 7590, method: 'Bank transfer', date: '2026-10-20', status: 'scheduled', by: 'Layla Haddad', on: '2026-10-17'},
    {id: 'PAY-003', bill: 'PO-022/GFP-INV-5530', supplier: 'SUP-002', supplierName: 'Gulf Fresh Produce', amount: 7590, method: 'Bank transfer', date: '2026-10-16', status: 'failed', by: 'Layla Haddad', on: '2026-10-15', failReason: 'Wrong account details', failedBy: 'Layla Haddad'},
    {id: 'PAY-002', bill: 'PO-025/SUN-INV-2208', supplier: 'SUP-004', supplierName: 'Sunrise Farms', amount: 10000, method: 'Bank transfer', date: '2026-10-15', status: 'paid', by: 'Sara Ali', on: '2026-10-15', paidOn: '2026-10-15', paidBy: 'Omar Khaled'},
    {id: 'PAY-001', bill: 'PO-026/SUN-INV-2201', supplier: 'SUP-004', supplierName: 'Sunrise Farms', amount: 24840, method: 'Bank transfer', date: '2026-10-13', status: 'paid', by: 'Sara Ali', on: '2026-10-13', paidOn: '2026-10-13', paidBy: 'Layla Haddad'},
  ],
  credits: [
    {id: 'CR-003', bill: 'PO-021/ASD-INV-7718', supplier: 'SUP-001', amount: 1656, reason: 'Invoiced 14.40 more than was delivered', status: 'requested', by: 'Layla Haddad', on: '2026-10-17'},
    {id: 'CR-002', bill: 'PO-019/RBK-INV-3302', supplier: 'SUP-003', amount: 920, reason: 'Invoiced 8.00 more than was delivered', status: 'cancelled', by: 'Layla Haddad', on: '2026-10-08'},
    {id: 'CR-001', bill: 'PO-020/NPS-INV-9041', supplier: 'SUP-005', amount: 1380, reason: 'Invoiced 12.00 more than was delivered', status: 'applied', by: 'Layla Haddad', on: '2026-10-08', appliedOn: '2026-10-09', appliedBy: 'Sara Ali'},
  ],
  approvals: {},
  expenses: [
    {id: 'EXP-034', category: 'Salaries', amount: 90000, reason: 'Staff salaries for October, first half', receipt: 'SAL-1001', date: '2026-10-15', by: 'Layla Haddad', status: 'paid', method: 'Bank transfer', decidedBy: 'Sara Ali', history: [{on: '2026-10-15', by: 'Layla Haddad', text: 'Submitted'}, {on: '2026-10-15', by: 'Sara Ali', text: 'Approved'}, {on: '2026-10-15', by: 'Sara Ali', text: 'Paid by bank transfer'}]},
    {id: 'EXP-033', category: 'Salaries', amount: 85000, reason: 'Staff salaries for September, second half', receipt: 'SAL-0902', date: '2026-09-28', by: 'Layla Haddad', status: 'paid', method: 'Bank transfer', decidedBy: 'Sara Ali', history: [{on: '2026-09-28', by: 'Layla Haddad', text: 'Submitted'}, {on: '2026-09-28', by: 'Sara Ali', text: 'Approved'}, {on: '2026-09-28', by: 'Sara Ali', text: 'Paid by bank transfer'}]},
    {id: 'EXP-032', category: 'Utilities', amount: 42000, reason: 'Electricity for September', receipt: 'UT-0931', date: '2026-09-20', by: 'Layla Haddad', status: 'paid', method: 'Bank transfer', decidedBy: 'Sara Ali', history: [{on: '2026-09-20', by: 'Layla Haddad', text: 'Submitted'}, {on: '2026-09-20', by: 'Sara Ali', text: 'Approved'}, {on: '2026-09-20', by: 'Sara Ali', text: 'Paid by bank transfer'}]},
    {id: 'EXP-037', category: 'Rent', amount: 350000, reason: 'Shop rent for October', receipt: 'RN-1010', date: '2026-10-01', by: 'Layla Haddad', status: 'approved', method: 'Bank transfer', decidedBy: 'Sara Ali', history: [{on: '2026-10-01', by: 'Layla Haddad', what: 'Submitted'}, {on: '2026-10-02', by: 'Sara Ali', what: 'Approved'}]},
    {id: 'EXP-036', category: 'Office and stationery', amount: 3500, reason: 'Receipt paper and pens', receipt: 'OS-5521', date: '2026-10-07', by: 'Omar Khaled', status: 'paid', method: 'Bank transfer', decidedBy: 'Layla Haddad', paidBy: 'Layla Haddad', paidOn: '2026-10-08', history: [{on: '2026-10-07', by: 'Omar Khaled', what: 'Submitted'}, {on: '2026-10-07', by: 'Layla Haddad', what: 'Approved'}, {on: '2026-10-08', by: 'Layla Haddad', what: 'Marked as paid'}]},
    {id: 'EXP-035', category: 'Other', amount: 6000, reason: 'Window poster for the weekend offers', receipt: 'PS-0094', date: '2026-10-17', by: 'Dana Fahad', status: 'submitted', method: 'Bank transfer', history: [{on: '2026-10-17', by: 'Dana Fahad', what: 'Submitted'}]},
    {id: 'EXP-040', category: 'Utilities', amount: 6000, reason: 'Water bill for the shop for September', receipt: 'UT-7731', date: '2026-10-14', by: 'Omar Khaled', status: 'approved', method: 'Cash from the safe', decidedBy: 'Layla Haddad', history: [{on: '2026-10-14', by: 'Omar Khaled', what: 'Submitted'}, {on: '2026-10-15', by: 'Layla Haddad', what: 'Approved'}]},
    {id: 'EXP-039', category: 'Staff meals and welfare', amount: 24000, reason: 'Team dinner', receipt: 'ML-2204', date: '2026-10-13', by: 'Omar Khaled', status: 'rejected', method: 'Bank transfer', decidedBy: 'Layla Haddad', note: 'Not a business expense', history: [{on: '2026-10-13', by: 'Omar Khaled', what: 'Submitted'}, {on: '2026-10-14', by: 'Layla Haddad', what: 'Rejected: Not a business expense'}]},
    {id: 'EXP-038', category: 'Repairs and maintenance', amount: 15000, reason: 'Repair of the cold room door seal', receipt: 'RM-1190', date: '2026-10-09', by: 'Layla Haddad', status: 'paid', method: 'Cash from the safe', decidedBy: 'Sara Ali', paidBy: 'Sara Ali', paidOn: '2026-10-10', history: [{on: '2026-10-09', by: 'Layla Haddad', what: 'Submitted'}, {on: '2026-10-10', by: 'Sara Ali', what: 'Approved'}, {on: '2026-10-10', by: 'Sara Ali', what: 'Paid'}]},
    {id: 'EXP-041', category: 'Cleaning supplies', amount: 8500, reason: 'Floor cleaner and mops for the shop floor', receipt: 'RC-88231', date: '2026-10-16', by: 'Mona Hassan Ali', status: 'submitted', method: 'Cash from the safe', history: [{on: '2026-10-16', by: 'Mona Hassan Ali', what: 'Submitted'}]},
    {id: 'EXP-042', category: 'Delivery and taxi', amount: 4000, reason: 'Taxi to collect a late supplier delivery', receipt: 'TX-1190', date: '2026-10-15', by: 'Omar Khaled', status: 'returned', method: 'Cash from the safe', decidedBy: 'Layla Haddad', note: 'The receipt photo is unreadable. Attach a clear one.', history: [{on: '2026-10-15', by: 'Omar Khaled', what: 'Submitted'}, {on: '2026-10-16', by: 'Layla Haddad', what: 'Returned: the receipt photo is unreadable'}]},
    {id: 'EXP-043', category: 'Shelf labels and packaging', amount: 12000, reason: 'Price labels for the new dairy shelf', receipt: 'SL-4410', date: '2026-10-12', by: 'Layla Haddad', status: 'paid', method: 'Bank transfer', decidedBy: 'Sara Ali', paidBy: 'Sara Ali', paidOn: '2026-10-13', history: [{on: '2026-10-12', by: 'Layla Haddad', what: 'Submitted'}, {on: '2026-10-13', by: 'Sara Ali', what: 'Approved'}, {on: '2026-10-13', by: 'Sara Ali', what: 'Paid by bank transfer'}]},
  ],
  settlements: pastSettlements(), moves: pastMoves(),
});
let cache = null;
// Kept per place (place.js).
const store = placeStore(KEY, {store: 'finance', make: seed});
const {read} = store;
export function loadFinance() { if (!cache) cache = read() || store.seed(); return cache; }
export const peekFinance = () => cache || read();
export function saveFinance(f = cache) { cache = f; store.write(f); return f; }
export function resetFinance() { cache = store.seed(); saveFinance(cache); return cache; }

export const cents = v => Math.round(Number(v) * 100);
export const money = c => `${c < 0 ? '−' : ''}SAR ${(Math.abs(c) / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
export const MONEY_RE = /^\d{1,6}(\.\d{1,2})?$/;
const log = (rec, by, what) => { rec.history = [...(rec.history || []), {on: TODAY_ISO, by: by.name, what}]; };
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const showDate = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`; };
export const isIso = v => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(v + 'T00:00:00Z').toISOString().slice(0, 10) === v;

// ---- supplier bills: one per invoice Purchasing records ----
export function billsOf(f = loadFinance(), P = loadPurchasing()) {
  const out = [];
  for (const o of P.orders) {
    const m = matchOf(o), sup = supplierOf(P, o.supplier), vat = rulesOf(P).vat;
    for (const inv of o.invoices || []) {
      const ex = cents(inv.amount), vatC = Math.round(ex * vat / 100), total = ex + vatC, id = `${o.id}/${inv.number}`;
      const pays = f.payments.filter(p => p.bill === id), credits = f.credits.filter(c => c.bill === id && c.status === 'applied');
      const paid = pays.filter(p => p.status === 'paid').reduce((n, p) => n + p.amount, 0), scheduled = pays.filter(p => p.status === 'scheduled').reduce((n, p) => n + p.amount, 0);
      const credit = credits.reduce((n, c) => n + c.amount, 0);
      const balance = Math.max(0, total - credit - paid);
      const approval = f.approvals[id] || null;
      const diff = cents(m.diff);
      const ok = m.status === 'match' || !!approval || (diff > 0 && credit >= Math.round(diff * (1 + vat / 100)));
      // For a bill that does not match, what was not covered by a credit stays unexplained until someone accepts it.
      const status = balance === 0 ? 'paid' : !ok ? 'unmatched' : scheduled > 0 ? 'scheduled' : paid > 0 ? 'partly' : 'ready';
      out.push({id, order: o.id, supplier: o.supplier, supplierName: sup ? sup.name : o.supplier, number: inv.number, date: inv.date, due: addDays(inv.date, sup && sup.terms ? sup.terms : 30), ex, vat: vatC, total, paid, scheduled, credit, balance, available: Math.max(0, balance - scheduled),
        match: m.status, diff, ordered: cents(m.ordered), received: cents(m.received), invoiced: cents(m.invoiced), status, approval, overdue: balance > 0 && addDays(inv.date, sup && sup.terms ? sup.terms : 30) < TODAY_ISO});
    }
  }
  return out;
}
export const billOf = (id, f, P) => billsOf(f, P).find(b => b.id === id) || null;
export const BILL_STATUS = {unmatched: ['warning', 'To decide'], ready: ['warning', 'To pay'], scheduled: ['info', 'Scheduled'], partly: ['warning', 'Partly paid'], paid: ['success', 'Paid']};

export function acceptProblem(b, by, note) {
  if (!b) return 'The bill does not exist.';
  if (b.status !== 'unmatched') return 'This bill does not need a decision.';
  if (!can(by.name, 'finance.pay')) return 'Your role cannot accept a bill that does not match.';
  if (String(note || '').trim().length < 5) return 'Say why the difference is accepted.';
  return '';
}
export function acceptBill(f, b, by, note) {
  const p = acceptProblem(b, by, note); if (p) return {error: p};
  f.approvals[b.id] = {by: by.name, on: TODAY_ISO, note: note.trim()}; saveFinance(f); return {ok: true};
}
// A credit asks the supplier to take off what was over-billed. Applied only when the supplier has confirmed it.
export function creditLimit(b, P = loadPurchasing()) { return b.diff > 0 ? Math.round(b.diff * (1 + rulesOf(P).vat / 100)) : 0; }
export function creditProblem(f, b, amount, reason, by) {
  if (!b) return 'The bill does not exist.';
  if (!can(by.name, 'finance.pay')) return 'Your role cannot request a supplier credit.';
  if (b.diff <= 0) return 'This bill is not over-billed, so there is nothing to ask the supplier to credit.';
  if (b.status === 'paid') return 'The bill is already paid.';
  if (!MONEY_RE.test(String(amount))) return 'Enter the credit as an amount, such as 30.00.';
  const open = f.credits.filter(c => c.bill === b.id && c.status !== 'cancelled').reduce((n, c) => n + c.amount, 0);
  if (cents(amount) <= 0) return 'The credit must be more than zero.';
  if (cents(amount) + open > creditLimit(b)) return `A credit cannot be more than the over-billing, ${money(Math.max(0, creditLimit(b) - open))} left to ask.`;
  if (String(reason || '').trim().length < 5) return 'Say why the credit is asked.';
  return '';
}
export function requestCredit(f, b, amount, reason, by) {
  const p = creditProblem(f, b, amount, reason, by); if (p) return {error: p};
  const c = {id: 'CR-' + String(f.seq.cr).padStart(3, '0'), bill: b.id, supplier: b.supplier, amount: cents(amount), reason: reason.trim(), status: 'requested', by: by.name, on: TODAY_ISO};
  f.seq.cr += 1; f.credits.push(c); saveFinance(f); return {credit: c};
}
export function confirmCredit(f, c, by) {
  if (!can(by.name, 'finance.pay')) return {error: 'Your role cannot confirm a credit.'};
  if (c.status !== 'requested') return {error: 'The credit is already settled.'};
  c.status = 'applied'; c.appliedOn = TODAY_ISO; c.appliedBy = by.name; saveFinance(f); return {credit: c};
}
export function cancelCredit(f, c, by) { if (c.status !== 'requested') return {error: 'Only a requested credit can be cancelled.'}; c.status = 'cancelled'; saveFinance(f); return {credit: c}; }

// ---- paying a bill ----
export function payProblem(f, b, {amount, method, date}, by) {
  if (!b) return 'The bill does not exist.';
  if (!can(by.name, 'finance.pay')) return 'Your role cannot pay bills.';
  if (b.status === 'unmatched') return 'The bill does not match what was ordered and received. Request a credit or accept the difference first.';
  if (b.status === 'paid') return 'The bill is already paid.';
  if (b.scheduled > 0) return 'A payment is already scheduled for this bill. Confirm it or mark it failed first.';
  if (!MONEY_RE.test(String(amount)) || cents(amount) <= 0) return 'Enter the amount as money, such as 270.00.';
  if (cents(amount) > b.available) return `The amount cannot be more than the balance, ${money(b.available)}.`;
  if (!METHODS.includes(method)) return 'Choose how it is paid.';
  if (!isIso(date)) return 'Enter a real date.';
  if (method === 'Cash from the safe' && cents(amount) > accountsOf(f).safe) return `The safe holds ${money(accountsOf(f).safe)}, not enough for this cash payment.`;
  return '';
}
export function schedulePayment(f, b, d, by) {
  const p = payProblem(f, b, d, by); if (p) return {error: p};
  const pay = {id: 'PAY-' + String(f.seq.pay).padStart(3, '0'), bill: b.id, supplier: b.supplier, supplierName: b.supplierName, amount: cents(d.amount), method: d.method, date: d.date, status: 'scheduled', by: by.name, on: TODAY_ISO};
  f.seq.pay += 1; f.payments.push(pay); saveFinance(f); return {payment: pay};
}
export const paymentOf = (f, id) => f.payments.find(p => p.id === id) || null;
// A payment needs a second person: whoever scheduled it cannot confirm it. The owner, or a manager who approves Finance work, confirms it.
export const mayConfirm = (name, T) => can(name, 'finance.pay', T) || can(name, 'finance.approve', T);
export function confirmProblem(f, pay, by, T) {
  if (!mayConfirm(by.name, T)) return 'Your role cannot confirm payments.';
  if (!pay || pay.status !== 'scheduled') return 'Only a scheduled payment can be confirmed.';
  if (pay.by === by.name) return 'You scheduled this payment, so another person confirms it: the owner or a manager.';
  if (pay.method === 'Cash from the safe' && pay.amount > accountsOf(f).safe) return `The safe holds ${money(accountsOf(f).safe)}, not enough for this cash payment.`;
  return '';
}
export function confirmPayment(f, pay, by) {
  const p = confirmProblem(f, pay, by); if (p) return {error: p};
  pay.status = 'paid'; pay.paidOn = TODAY_ISO; pay.paidBy = by.name; saveFinance(f); return {payment: pay};
}
export function failPayment(f, pay, reason, by) {
  if (pay.status !== 'scheduled') return {error: 'Only a scheduled payment can be marked failed.'};
  if (!FAIL_REASONS.includes(reason)) return {error: 'Choose why it failed.'};
  pay.status = 'failed'; pay.failReason = reason; pay.failedBy = by.name; saveFinance(f); return {payment: pay};
}

// ---- expenses ----
export const expenseOf = (f, id) => f.expenses.find(e => e.id === id) || null;
export const EXP_STATUS = {submitted: ['warning', 'To approve'], returned: ['info', 'Returned'], approved: ['warning', 'To pay'], paid: ['success', 'Paid'], rejected: ['neutral', 'Rejected']};
export function expenseProblems(f, d, except) {
  const e = {};
  if (!CATEGORIES.includes(d.category)) e.category = 'Choose the category.';
  if (!MONEY_RE.test(String(d.amount || '')) || cents(d.amount) <= 0) e.amount = 'Enter the amount as money, such as 85.00.';
  if (String(d.reason || '').trim().length < 5) e.reason = 'Say what it was for.';
  const rc = String(d.receipt || '').trim();
  if (!rc) e.receipt = 'Enter the receipt number. It is the evidence.';
  else if (f.expenses.some(x => x.id !== except && x.status !== 'rejected' && x.receipt.toLowerCase() === rc.toLowerCase())) e.receipt = 'This receipt number is already on another expense.';
  if (!METHODS.includes(d.method)) e.method = 'Choose how it will be paid.';
  return e;
}
export function submitExpense(f, d, by) {
  if (Object.keys(expenseProblems(f, d, '')).length) return {error: 'The expense cannot be submitted yet.'};
  const x = {id: 'EXP-' + String(f.seq.exp).padStart(3, '0'), category: d.category, amount: cents(d.amount), reason: d.reason.trim(), receipt: d.receipt.trim(), date: TODAY_ISO, by: by.name, status: 'submitted', method: d.method, history: []};
  f.seq.exp += 1; log(x, by, 'Submitted'); f.expenses.unshift(x); saveFinance(f); return {expense: x};
}
export function resubmitExpense(f, x, d, by) {
  if (x.status !== 'returned') return {error: 'Only a returned expense is edited.'};
  if (x.by !== by.name) return {error: 'Only the person who submitted it can edit it.'};
  if (Object.keys(expenseProblems(f, d, x.id)).length) return {error: 'The expense cannot be submitted yet.'};
  Object.assign(x, {category: d.category, amount: cents(d.amount), reason: d.reason.trim(), receipt: d.receipt.trim(), method: d.method, status: 'submitted', note: ''}); log(x, by, 'Edited and submitted again'); saveFinance(f); return {expense: x};
}
export function decideProblem(f, x, by, {decision, note}) {
  if (!x) return 'The expense does not exist.';
  if (x.status !== 'submitted') return 'This expense is not waiting for a decision.';
  if (!can(by.name, 'finance.approve')) return 'Your role cannot approve expenses.';
  if (x.by === by.name) return 'You cannot decide your own expense.';
  if (!['approved', 'returned', 'rejected'].includes(decision)) return 'Choose a decision.';
  const m = memberByName(loadTeam(), by.name);
  if (decision === 'approved' && x.amount > EXPENSE_LIMIT && !(m && m.role === 'owner')) return `Expenses above ${money(EXPENSE_LIMIT)} need the owner to approve.`;
  if (decision !== 'approved' && String(note || '').trim().length < 5) return 'Say why. The person needs it to fix or understand the decision.';
  return '';
}
export function decideExpense(f, x, by, d) {
  const p = decideProblem(f, x, by, d); if (p) return {error: p};
  x.status = d.decision; x.decidedBy = by.name; x.note = (d.note || '').trim();
  log(x, by, d.decision === 'approved' ? 'Approved' : d.decision === 'returned' ? `Returned: ${x.note}` : `Rejected: ${x.note}`); saveFinance(f); return {expense: x};
}
export function payExpenseProblem(f, x, by) {
  if (!x || x.status !== 'approved') return 'Only an approved expense is paid.';
  if (!can(by.name, 'finance.pay')) return 'Your role cannot pay expenses.';
  if (x.method === 'Cash from the safe' && x.amount > accountsOf(f).safe) return `The safe holds ${money(accountsOf(f).safe)}, not enough for ${money(x.amount)}.`;
  return '';
}
export function payExpense(f, x, by) {
  const p = payExpenseProblem(f, x, by); if (p) return {error: p};
  x.status = 'paid'; x.paidBy = by.name; x.paidOn = TODAY_ISO; log(x, by, x.method === 'Cash from the safe' ? 'Paid in cash from the safe' : 'Paid by bank transfer'); saveFinance(f); return {expense: x};
}

// ---- card takings and settlements ----
// Card money Sales took on each day, less card refunds that day. A settlement is when the processor pays it into the bank, less its fee.
// Shop orders are left out of the till's card takings: the customer paid in the shop, and Marketplace pays the market out (shopPayouts). A refund made at
// the till goes through the till's card machine, so it stays here.
export function cardDays(S = loadSales()) {
  const days = {};
  const day = d => (days[d] = days[d] || {date: d, gross: 0, refunds: 0, sales: 0, returns: 0});
  const shop = new Set((S.orders || []).filter(isMarketOrder).map(o => o.id));
  for (const s of S.sales.filter(x => !(x.order && shop.has(x.order)))) { const card = (s.payments || []).filter(p => p.method === 'card').reduce((n, p) => n + p.amount, 0); if (card) { day(s.date).gross += card; day(s.date).sales += 1; } }
  for (const r of S.returns || []) if (r.cardRefund) { day(r.date).refunds += r.cardRefund; day(r.date).returns += 1; }
  return Object.values(days).sort((a, b) => b.date.localeCompare(a.date)).map(d => { const net = d.gross - d.refunds, fee = Math.round(net * CARD_FEE_BPS / 10000); return {...d, net, fee, expected: net - fee}; });
}
// The shop's money by day, as Marketplace keeps it: sales, Grabt's fee, the cash taken at the door, and what goes to the bank. A day is confirmed
// in Finance; Marketplace shows it as paid.
export const shopPayouts = (S = loadSales(), M = loadMarket()) => daysOf(M, S);
export const settlementOf = (f, date) => f.settlements.find(s => s.date === date) || null;
// A day with more card refunds than card sales has the bank taking money. That amount is typed as it is (a leading minus is also read) and kept as a negative.
export function bankCents(day, typed) {
  const out = !!day && day.expected < 0, v = String(typed).trim().replace(out ? /^[-−]/ : '', '');
  return MONEY_RE.test(v) ? (out ? 0 - cents(v) : cents(v)) : null;
}
// The sentence for a settlement that does not match.
export const settleGap = (expected, diff) => (expected < 0 ? `The bank took ${money(Math.abs(diff))} ${diff < 0 ? 'more' : 'less'} than expected` : `The bank received ${money(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than expected`);
export function settleProblem(f, day, received, note, by) {
  if (!day) return 'There is no card activity on that day.';
  if (!can(by.name, 'finance.pay')) return 'Your role cannot record a settlement.';
  if (settlementOf(f, day.date)) return 'This day is already settled.';
  const got = bankCents(day, received), out = day.expected < 0;
  if (got === null) return out ? 'Enter what the bank took as money, such as 4.93.' : 'Enter what the bank received as money, such as 405.82.';
  const diff = got - day.expected;
  if (diff !== 0 && String(note || '').trim().length < 5) return `${settleGap(day.expected, diff)}. Say what explains it.`;
  return '';
}
export function recordSettlement(f, day, received, note, by) {
  const p = settleProblem(f, day, received, note, by); if (p) return {error: p};
  const got = bankCents(day, received), diff = got - day.expected;
  const s = {id: 'STL-' + String(f.seq.stl).padStart(2, '0'), date: day.date, gross: day.gross, refunds: day.refunds, fee: day.fee, expected: day.expected, received: got, difference: diff, note: (note || '').trim(), status: diff === 0 ? 'matched' : 'explained', by: by.name, on: TODAY_ISO};
  f.seq.stl += 1; f.settlements.unshift(s); saveFinance(f); return {settlement: s};
}

// ---- cash: drawer, safe, bank ----
export const sessionsToBank = (S, f) => S.sessions.filter(x => x.status === 'closed' && x.counted > 0 && !f.moves.some(m => m.type === 'drawer-to-safe' && m.session === x.id));
export function moveProblem(f, type, amount, by, S = loadSales()) {
  if (!can(by.name, 'finance.pay')) return 'Your role cannot move cash.';
  if (!MONEY_RE.test(String(amount)) || cents(amount) <= 0) return 'Enter the amount as money, such as 500.00.';
  if (type === 'safe-to-bank' && cents(amount) > accountsOf(f, S).safe) return `The safe holds ${money(accountsOf(f, S).safe)}.`;
  return '';
}
export function depositToBank(f, amount, by) {
  const p = moveProblem(f, 'safe-to-bank', amount, by); if (p) return {error: p};
  const m = {id: 'MOV-' + String(f.seq.mov).padStart(3, '0'), type: 'safe-to-bank', amount: cents(amount), by: by.name, on: TODAY_ISO}; f.seq.mov += 1; f.moves.unshift(m); saveFinance(f); return {move: m};
}
// Close a register's cash into the safe: the counted cash of a closed session, once.
export function cashUp(f, S, session, by) {
  if (!can(by.name, 'finance.pay')) return {error: 'Your role cannot move cash.'};
  if (!session || session.status !== 'closed' || !(session.counted > 0)) return {error: 'Only a closed session with counted cash is moved to the safe.'};
  if (f.moves.some(m => m.type === 'drawer-to-safe' && m.session === session.id)) return {error: 'This session is already in the safe.'};
  const m = {id: 'MOV-' + String(f.seq.mov).padStart(3, '0'), type: 'drawer-to-safe', amount: session.counted, session: session.id, by: by.name, on: TODAY_ISO}; f.seq.mov += 1; f.moves.unshift(m); saveFinance(f); return {move: m};
}
export function accountsOf(f = loadFinance(), S = loadSales()) {
  const drawer = S.sessions.filter(x => x.status === 'open').reduce((n, x) => n + expectedCash(S, x), 0);
  const intoSafe = f.moves.filter(m => m.type === 'drawer-to-safe').reduce((n, m) => n + m.amount, 0), toBank = f.moves.filter(m => m.type === 'safe-to-bank').reduce((n, m) => n + m.amount, 0);
  const cashPays = f.payments.filter(p => p.status === 'paid' && p.method === 'Cash from the safe').reduce((n, p) => n + p.amount, 0);
  const cashExp = f.expenses.filter(x => x.status === 'paid' && x.method === 'Cash from the safe').reduce((n, x) => n + x.amount, 0);
  const bankPays = f.payments.filter(p => p.status === 'paid' && p.method === 'Bank transfer').reduce((n, p) => n + p.amount, 0);
  const bankExp = f.expenses.filter(x => x.status === 'paid' && x.method === 'Bank transfer').reduce((n, x) => n + x.amount, 0);
  const settled = f.settlements.reduce((n, s) => n + s.received, 0);
  const cardClearing = cardDays(S).filter(d => !settlementOf(f, d.date)).reduce((n, d) => n + d.expected, 0);
  const drawn = from => drawsOf(f).filter(d => d.from === from).reduce((n, d) => n + d.amount, 0);
  const safe = OPENING_SAFE + intoSafe - toBank - cashPays - cashExp - drawn('The safe');
  const shop = shopPayouts(S), shopPaid = shop.filter(d => d.status === 'paid').reduce((n, d) => n + d.bank, 0);
  const shopClearing = shop.filter(d => d.status !== 'paid').reduce((n, d) => n + d.bank, 0);
  const bank = OPENING_BANK + settled + shopPaid + toBank - bankPays - bankExp - drawn('The bank');
  const bills = billsOf(f);
  const payable = bills.reduce((n, b) => n + b.balance, 0);
  return {drawer, safe, bank, cardClearing, shopClearing, payable};
}

// ---- the day or a period: what money did across the modules ----
// The day a write-off was posted, as ISO (Inventory keeps it as "15 Oct 2026").
const MON = {Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12};
export const postedIso = w => { const m = /^(\d{1,2}) (\w{3}) (\d{4})$/.exec(w.postedOn || w.date || ''); return m ? `${m[3]}-${String(MON[m[2]] || 0).padStart(2, '0')}-${m[1].padStart(2, '0')}` : (w.date || ''); };
// What the stock on the shelves cost: units on hand times the cost each batch was received at (Purchasing sets it, Inventory holds it), in cents.
export function stockValue(demo = peekDemo()) {
  return demo ? Math.round(demo.stock.reduce((n, b) => n + Math.max(0, b.onHand || 0) * (Number(b.cost) || 0), 0) * 100) : 0;
}
// What the units of a sale cost: each lot at the cost its batch was received at (kept on the sale line when it was sold; older sales look the batch up).
const unitCostOf = (demo, lot) => (lot.cost !== undefined ? Number(lot.cost) : Number(((demo && demo.stock.find(b => b.code === lot.lot)) || {}).cost)) || 0;
export const cogsOfLine = (line, demo = peekDemo()) => Math.round((line.lots || []).reduce((m, lot) => m + lot.qty * unitCostOf(demo, lot), 0) * 100);
export const cogsOfSale = (sale, demo = peekDemo()) => Math.round(sale.lines.reduce((n, l) => n + (l.lots || []).reduce((m, lot) => m + lot.qty * unitCostOf(demo, lot), 0), 0) * 100);
// The cost of units a customer brought back that went on the shelf again (reversed out of the cost of goods sold).
function cogsBack(ret, S, demo) {
  const sale = allSales(S).find(x => x.id === ret.sale); if (!sale) return 0;
  return Math.round(ret.lines.reduce((n, r) => {
    const l = sale.lines.find(x => x.product === r.product); const units = (l.lots || []).reduce((q, x) => q + x.qty, 0) || 1;
    const avg = (l.lots || []).reduce((c, x) => c + x.qty * unitCostOf(demo, x), 0) / units;
    return n + (r.back || 0) * avg;
  }, 0) * 100);
}
export function summary(from, to, f = loadFinance(), S = loadSales(), P = loadPurchasing()) {
  const inR = d => d >= from && d <= to;
  const vatRate = TAX_PERCENT;
  const sales = allSales(S).filter(s => inR(s.date)), rets = (S.returns || []).filter(r => inR(r.date));
  const deliveryFees = sales.reduce((n, s) => n + (s.fee || 0), 0);
  // The customer's service fee is Grabt's money, so it is not part of the store's sales.
  const gross = sales.reduce((n, s) => n + s.total - (s.service || 0), 0), vatOut = sales.reduce((n, s) => n + s.tax, 0);
  const refunds = rets.reduce((n, r) => n + r.amount, 0), vatRef = rets.reduce((n, r) => n + Math.round(r.amount * vatRate / (100 + vatRate)), 0);
  const byMethod = {cash: 0, card: 0, cod: 0, credit: 0, exchange: 0};
  for (const s of sales) { let service = s.service || 0; for (const p of s.payments || []) { const own = p.amount - Math.min(service, p.amount); service -= p.amount - own; byMethod[p.method] = (byMethod[p.method] || 0) + own; } }
  const bills = billsOf(f, P).filter(b => inR(b.date));
  const purchases = bills.reduce((n, b) => n + b.ex, 0), vatIn = bills.reduce((n, b) => n + b.vat, 0);
  const exps = f.expenses.filter(x => ['approved', 'paid'].includes(x.status) && inR(x.date));
  const expenses = exps.reduce((n, x) => n + x.amount, 0);
  const demo = peekDemo();
  const loss = demo ? Math.round(demo.writeoffs.filter(w => w.status === 'posted' && inR(postedIso(w))).reduce((n, w) => n + Number(w.value || 0), 0) * 100) : 0;
  const revenueNet = gross - vatOut - (refunds - vatRef);
  const cogs = sales.reduce((n, x) => n + cogsOfSale(x, demo), 0) - rets.reduce((n, r) => n + cogsBack(r, S, demo), 0);
  const grossMargin = revenueNet - cogs;
  return {from, to, deliveryFees, gross, vatOut, refunds, vatRef, revenueNet, byMethod, salesCount: sales.length, returnCount: rets.length, bills: bills.length, purchases, vatIn, expenses, expenseCount: exps.length, loss,
    vatDue: (vatOut - vatRef) - vatIn, cogs, grossMargin, result: grossMargin - expenses - loss};
}

// ---- the owner's money (owner, 12 Dec 2026, package 6): which costs are fixed, and what the owner takes out. A withdrawal is not an expense. ----
export const FIXED = ['Rent', 'Salaries', 'Utilities', 'Repairs and maintenance'];
export const costType = (f, category) => (f.costTypes || {})[category] || (FIXED.includes(category) ? 'Fixed' : 'Variable');
export function setCostType(f, category, type) { f.costTypes = {...(f.costTypes || {}), [category]: type}; saveFinance(f); }
export const drawsOf = f => f.draws || [{id: 'DRW-2', on: '2026-10-12', from: 'The bank', note: 'October draw', amount: 100000, by: 'Owner'}, {id: 'DRW-1', on: '2026-10-03', from: 'The safe', note: 'Family expense', amount: 50000, by: 'Owner'}];
export function takeOut(f, {amount, from, note}, by) {
  const list = drawsOf(f);
  f.draws = [{id: 'DRW-' + (list.length + 1), on: TODAY_ISO, from, note: String(note || '').trim(), amount, by: by.name}, ...list];
  saveFinance(f);
}
