// One inbox for the whole business (owner, 25 Nov 2026): what needs a person now, read from every module's store, and only what the signed-in
// person's role can act on. This is the ERP "my work" list: the Dashboard shows it, and each row opens the screen where the work is done.
// Nothing is stored here; a row disappears when the module's own record changes.
import {isWarehouse} from './place.js';
import {peekDemo, loadDemo, expiryInfo, openTasks, openRefills, openTransfers, openWriteoffs, transfersToDecide, CURRENT_USER} from './demo-data.js';
import {loadPurchasing, canReceive, suppliersFor, needOf, draftOf} from './purchasing-data.js';
import {loadJson} from './data.js';
import {loadPricing, applyStored, catalogOf} from './pricing-data.js';
import {loadSales, appOrders, appStatus, needsReview, storeOrdersOpen, toAssignOrders, onRoadOrders, driverDay, deliveryLate} from './sales-data.js';
import {loadTeam, pendingRequests, memberByName, openTasksOf} from './team-data.js';
import * as F from './finance-data.js';
import * as OF from './offers-data.js';
import {workOf} from './market-ops.js';
import {loadMarket} from './market-store.js';
import {mayOpen, has, acts, roleIdOf, ownWorkOnly} from './access.js';
import {holders} from './delivery-ops.js';

// The row groups, in the order a retailer works through the day.
export const MODULES = ['Orders', 'Sales', 'Marketplace', 'Delivery', 'Stock', 'Buy', 'Money', 'Team'];

// Each row said as one sentence with its number, as Home shows it: [one, more than one].
const LINES = {
  'cash-review': ['Review a cash difference', 'Review {n} cash differences'], 'dl-cash': ['Count a driver’s cash', 'Count the cash of {n} drivers'], 'mk-prepare': ['Prepare a marketplace order', 'Prepare {n} marketplace orders'],
  'mk-handover': ['Hand over a marketplace order', 'Hand over {n} marketplace orders'], 'mk-late': ['An order was not collected', '{n} orders were not collected'],
  'mk-short': ['An order cannot be supplied', '{n} orders cannot be supplied'], 'mk-groups': ['A group ends today', '{n} groups end today'],
  'mk-reports': ['A customer report to handle', '{n} customer reports to handle'], 'mk-paused': ['The marketplace is paused', 'The marketplace is paused'],
  'mk-closed': ['The store is closed today', 'The store is closed today'], 'apps': ['An app order is waiting for an answer', '{n} app orders are waiting for an answer'], 'orders': ['Prepare a customer order', 'Prepare {n} customer orders'],
  'offer-decide': ['Decide a discount request', 'Decide {n} discount requests'], 'offer-returned': ['A discount request came back to you', '{n} discount requests came back to you'],
  'offer-over': ['Count and close an offer', 'Count and close {n} offers'], 'expired': ['An expired batch is still in stock', '{n} expired batches are still in stock'],
  'soon': ['A batch expires soon', '{n} batches expire soon'], 'missing': ['A batch has no expiry date', '{n} batches have no expiry date'],
  'putaway': ['A batch to put away', '{n} batches to put away'], 'refill': ['A shelf to refill', '{n} shelves to refill'],
  'transfers': ['A transfer is on the way', '{n} transfers are on the way'], 'count-approve': ['Approve a stock count', 'Approve {n} stock counts'],
  'writeoff-approve': ['Approve a write-off', 'Approve {n} write-offs'], 'po-approve': ['Approve a purchase order', 'Approve {n} purchase orders'],
  'deliveries': ['A delivery to receive', '{n} deliveries to receive'], 'bill-decide': ['A supplier bill does not match', '{n} supplier bills do not match'],
  'bill-late': ['A supplier bill is overdue', '{n} supplier bills are overdue'], 'pay-confirm': ['A payment to confirm', '{n} payments to confirm'],
  'exp-approve': ['Decide an expense', 'Decide {n} expenses'], 'exp-pay': ['An approved expense to pay', '{n} approved expenses to pay'],
  'cash-safe': ['A register has cash to move to the safe', '{n} registers have cash to move to the safe'],
  'mk-payouts': ['A marketplace payout to confirm', '{n} marketplace payouts to confirm'], 'card-days': ['A day of card sales to settle', '{n} days of card sales to settle'],
  'requests': ['A team request to decide', '{n} team requests to decide'],
  'my-tasks': ['A task of yours to do', '{n} tasks of yours to do'],
  'reorder': ['A product to order again', '{n} products to order again'], 'po-returned': ['A purchase order came back to you', '{n} purchase orders came back to you'],
  'po-late': ['A supplier order is late', '{n} supplier orders are late'], 'return-approve': ['Decide a supplier return', 'Decide {n} supplier returns'],
  'transfer-approve': ['Decide a transfer', 'Decide {n} transfers'],
  'dl-failed': ['A delivery failed', '{n} deliveries failed'], 'dl-late': ['An order with no driver is late', '{n} orders with no driver are late'],
  'dl-assign': ['An order to give to a driver', '{n} orders to give to a driver'], 'dl-nodriver': ['No driver has checked in', 'No driver has checked in'],
};
// Who each row is for: the actions of the role table that finish it (components/role-table.js). Others do not see it, here or in the counts. The
// money rows stay with everyone who records bills, so the Store manager's list is as before (plan section 8), though only the Owner and Finance pay.
const NEEDS = {
  'cash-review': ['cash.review'], 'mk-prepare': ['market.pickup'], 'mk-handover': ['market.pickup'], 'mk-late': ['market.pickup'], 'mk-short': ['market.pickup'],
  'mk-groups': ['market.manage'],
  'mk-reports': ['market.manage'], 'mk-paused': ['market.manage'], 'mk-closed': ['market.manage'], 'orders': ['sale.sell'], 'apps': ['sale.sell'],
  'offer-decide': ['offer.decide'], 'offer-returned': ['offer.make'], 'offer-over': ['market.manage'],
  'expired': ['loss.make'], 'soon': ['offer.make', 'stock.work'], 'missing': ['stock.work'], 'putaway': ['stock.work'], 'refill': ['stock.work'], 'transfers': ['transfer.make'],
  'count-approve': ['count.decide'], 'writeoff-approve': ['loss.decide'], 'po-approve': ['po.decide'], 'deliveries': ['po.receive'],
  'bill-decide': ['bill.record'], 'bill-late': ['bill.record'], 'pay-confirm': ['bill.record'], 'exp-approve': ['expense.decide'], 'exp-pay': ['bill.record'],
  'cash-safe': ['bill.record'], 'mk-payouts': ['payout.confirm'], 'card-days': ['bill.record'], 'requests': ['team.decide'],
  'reorder': ['po.make'], 'po-returned': ['po.make'], 'po-late': ['po.make'], 'return-approve': ['supplierReturn.decide'], 'transfer-approve': ['transfer.decide'],
  'dl-cash': ['delivery.cashin'], 'dl-failed': ['delivery.assign'],'dl-late': ['delivery.assign'], 'dl-assign': ['delivery.assign'], 'dl-nodriver': ['delivery.assign'],
};
export const lineOf = r => (LINES[r.id] ? LINES[r.id][r.count === 1 ? 0 : 1].replace('{n}', r.count) : `${r.count} · ${r.title}`);

// The products that need an order and have no draft yet: what Replenishment lists as "To order".
export const toOrderOf = (P, demo, products) => products.filter(p => !p.archived && suppliersFor(P, p.code).length && needOf(P, demo, p.code).net > 0 && !draftOf(P, p.code));

export function stockHealth(demo) {
  const rows = (demo ? demo.stock : []).filter(b => (b.onHand || 0) > 0);
  const by = s => rows.filter(b => expiryInfo(b.iso, b.category).status === s).length;
  return {batches: rows.length, expired: by('Expired'), soon: by('Expiring soon'), missing: by('Missing expiry date')};
}

// The rows for the signed-in person. Each: {module, id, title, text, count, route, query, tone, action}.
export async function inboxOf() {
  const demo = await loadDemo(), P = loadPurchasing(), S = loadSales(), T = loadTeam(), f = F.loadFinance();
  const who = CURRENT_USER.name;
  const out = [];
  const add = (module, id, title, text, count, route, query = {}, tone = 'info', action = 'Open') => { if (count > 0 && acts(...NEEDS[id])) out.push({module, id, title, text, count, route, query, tone, action}); };
  const n = (c, one, many) => `${c} ${c === 1 ? one : many}`;

  // Sales
  add('Sales', 'cash-review', 'Cash differences to review', 'The till closed with a different amount.', needsReview(S).length, 'f43.registers-home', {}, 'danger', 'Review');
  const mk = workOf(loadMarket(), S, demo, OF.loadOffers());
  // An app order is cancelled if nobody answers in time, so it comes first.
  add('Orders', 'apps', 'App orders waiting for an answer', 'HungerStation and Talabat cancel an order nobody answers.', isWarehouse() ? 0 : appOrders(S).filter(o => appStatus(S, o) === 'waiting').length, 'f62.orders', {src: 'apps'}, 'danger', 'Accept');
  add('Orders', 'mk-prepare', 'Marketplace orders to prepare', 'Customers placed these in the shop. Pick them before the pickup window or the delivery time.', mk.prepare, 'f62.orders', {src: 'market', st: 'waiting'}, 'info', 'Prepare');
  add('Orders', 'mk-handover', 'Marketplace orders ready for hand-over', 'Check the pickup code from the customer’s phone.', mk.handover, 'f62.orders', {src: 'market', st: 'ready'}, 'info', 'Hand over');
  add('Orders', 'mk-late', 'Marketplace orders not collected', 'The pickup day has passed. Put the units back on the shelf.', mk.late, 'f62.orders', {src: 'market', st: 'late'}, 'warning', 'Review');
  add('Orders', 'mk-short', 'Marketplace orders short of stock', 'Inventory cannot supply every unit.', mk.short, 'f62.orders', {src: 'market', st: 'short'}, 'danger', 'Fix');
  add('Marketplace', 'mk-groups', 'Group to close or extend today', 'Close it once it reaches the minimum order, or extend it.', mk.groups, 'f64.listings', {tab: 'groups'}, 'info');
  add('Marketplace', 'mk-reports', 'Customer reports to handle', 'A customer wrote about a marketplace order.', mk.reports, 'f64.listings', {tab: 'feedback'}, 'warning', 'Handle');
  add('Marketplace', 'mk-paused', 'The marketplace is paused', 'Customers cannot order until you open it.', mk.paused ? 1 : 0, 'f64.listings', {tab: 'store'}, 'warning', 'Open');
  add('Marketplace', 'mk-closed', 'The store is closed today', 'Customers do not see your offers on a closed day.', mk.closed ? 1 : 0, 'f64.listings', {tab: 'store'}, 'info', 'Check');
  add('Orders', 'orders', 'Customer orders to prepare', isWarehouse() ? 'Orders taken at the warehouse, waiting to be picked or handed over.' : 'Orders taken by the store, waiting to be picked, delivered or handed over.', storeOrdersOpen(S).length, 'f62.orders', {src: 'store', st: 'open'}, 'info', 'Prepare');

  const OX = OF.loadOffers();
  add('Marketplace', 'offer-decide', 'Discount requests to decide', 'A batch is close to its date and someone asked to sell it cheaper.', OX.offers.filter(o => o.status === 'pending' && o.by !== who).length, 'f8.open-active', {tab: 'awaiting'}, 'warning', 'Decide');
  add('Marketplace', 'offer-returned', 'Discount requests returned to you', 'The approver asked for a change before deciding.', OX.offers.filter(o => o.status === 'returned' && o.by === who).length, 'f8.open-active', {tab: 'awaiting'}, 'warning', 'Change');
  add('Marketplace', 'offer-over', 'Offers to count and close', 'The batch sold out or passed its date, or the end date came. Count what is left.', OX.offers.filter(o => OF.stateOf(o, demo) === 'over').length, 'f8.open-active', {tab: 'active'}, 'info', 'Close');

  // Stock
  const h = stockHealth(demo);
  add('Stock', 'expired', 'Expired batches still in stock', 'Past the printed date. Write them off.', h.expired, 'f2.filter-expired-stock', {}, 'danger', 'See batches');
  add('Stock', 'soon', 'Batches expiring soon', isWarehouse() ? 'Close to their date. Sell them or move them.' : 'Close to their date. Sell them, discount them or move them.', h.soon, ...(has('market') ? ['f4.view-expiry-queue', {g: 'soon'}, 'warning', 'Ask for a discount'] : ['f2.filter-at-risk-stock', {}, 'warning', 'See batches']));
  add('Stock', 'missing', 'Batches without an expiry date', 'Add the date so the batch can be sold first-expiring first.', h.missing, 'f2.filter-missing-data', {}, 'warning', 'Fix');
  add('Stock', 'putaway', 'Stock to put away', 'Received into the bay and waiting for a shelf.', openTasks(demo).length, 'f34.putaway-queue', {}, 'info');
  add('Stock', 'refill', 'Shelves to refill', 'Open shelf replenishment tasks.', openRefills(demo).length, 'f37.refill-home', {}, 'info');
  add('Stock', 'transfers', 'Transfers on the way', 'Stock moving between places. Receive it when it arrives.', openTransfers(demo).length, 'f36.transfer-home', {}, 'info');
  add('Stock', 'count-approve', 'Counts waiting for approval', 'The count found differences. Another person approves the adjustment.', demo.counts.filter(c => c.status === 'approval').length, 'f38.count-home', {}, 'warning', 'Review');
  add('Stock', 'writeoff-approve', 'Write-offs waiting for approval', 'Stock reported as lost, damaged or expired.', demo.writeoffs.filter(w => w.status === 'pending').length, 'f40.loss-home', {}, 'warning', 'Review');

  // Buy
  add('Buy', 'po-approve', 'Purchase orders waiting for approval', 'Over the approval limit, so a second person decides.', P.orders.filter(o => o.status === 'pending').length, 'f31.purchasing-home', {stage: 'pending'}, 'warning', 'Review');
  add('Buy', 'deliveries', 'Deliveries to receive', 'Approved orders the supplier has sent or will send.', P.orders.filter(o => ['approved', 'dispatched', 'partial'].includes(o.status)).length, 'f32.deliveries', {}, 'info');

  // Money
  const bills = F.billsOf(f, P);
  add('Money', 'bill-decide', 'Supplier bills that do not match', 'Billed differently from what was received.', bills.filter(b => b.status === 'unmatched').length, 'f55.bills', {st: 'unmatched'}, 'danger', 'Decide');
  add('Money', 'bill-late', 'Supplier bills overdue', 'Past the supplier terms and still unpaid.', bills.filter(b => b.overdue && b.balance > 0 && b.status !== 'unmatched').length, 'f56.due-bills', {}, 'warning', 'Pay');
  add('Money', 'pay-confirm', 'Payments to confirm', 'Scheduled, not yet confirmed as paid.', f.payments.filter(p => p.status === 'scheduled').length, 'f56.due-bills', {pst: 'scheduled'}, 'info', 'Confirm');
  add('Money', 'exp-approve', 'Expenses waiting for approval', 'Another person decides what was submitted.', f.expenses.filter(x => x.status === 'submitted' && x.by !== who).length, 'f57.expenses', {st: 'submitted'}, 'warning', 'Review');
  add('Money', 'exp-pay', 'Approved expenses to pay', 'Approved and not yet paid.', f.expenses.filter(x => x.status === 'approved').length, 'f57.expenses', {st: 'approved'}, 'info', 'Pay');
  add('Money', 'cash-safe', 'Closed registers with cash to move', 'Counted cash is still in the drawer record, not in the safe.', F.sessionsToBank(S, f).length, 'f66.cash', {}, 'info', 'Move');
  add('Money', 'mk-payouts', 'Marketplace payouts to confirm', 'Days the marketplace owes you. Confirm when the money arrived.', mk.payouts, 'f58.settlements', {}, 'info', 'Confirm');
  add('Money', 'card-days', 'Card days to settle', 'Card sales the bank has not yet paid out, or not yet matched.', F.cardDays(S).filter(d => !F.settlementOf(f, d.date)).length, 'f58.settlements', {st: 'waiting'}, 'info', 'Match');

  // Team
  add('Team', 'requests', 'Team requests to decide', 'Leave, shift swaps, refunds above a cashier’s limit.', pendingRequests(T).filter(r => !(r.by === (T.members.find(m => m.name === who) || {}).id)).length, 'f63.requests-list', {st: 'pending'}, 'warning', 'Decide');

  // Cash a driver collected waits for someone with a register to count it in.
  if (acts('delivery.cashin')) add('Delivery', 'dl-cash', 'Driver cash to count in', 'Collected at the door and not yet in a register.', holders(S).filter(d => d !== who).length, 'f68.cash', {c: 'With driver'}, 'warning', 'Receive');

  // Rows that only one role's Home needs (roles plan section 8). The Owner's and the Store manager's lists stay as before.
  const role = roleIdOf(), me = memberByName(T, who);
  if (role === 'buyer') {
    const [cat, pricing] = await Promise.all([loadJson('catalog.json'), loadPricing()]);
    const products = catalogOf(pricing, cat.products).map(p => applyStored(pricing, p));
    add('Buy', 'reorder', 'Products to order again', 'Below the stock plan, with no draft order yet.', toOrderOf(P, demo, products).length, 'f30.reorder-home', {status: 'order'}, 'warning', 'Prepare');
    add('Buy', 'po-late', 'Supplier orders running late', 'The expected date has passed.', P.orders.filter(o => canReceive(o) && o.delivery < F.TODAY_ISO).length, 'f32.deliveries', {when: 'late'}, 'danger', 'Follow up');
    add('Buy', 'po-returned', 'Purchase orders returned to you', 'The approver asked for a change.', P.orders.filter(o => o.status === 'returned').length, 'f31.purchasing-home', {stage: 'returned'}, 'warning', 'Change');
  }
  if (role === 'returns') add('Buy', 'return-approve', 'Supplier returns to decide', 'Someone else asked to send stock back.', P.returns.filter(r => r.status === 'pending' && r.requestedBy !== who).length, 'f33.returns-home', {stage: 'pending'}, 'warning', 'Decide');
  if (role === 'invapprover') add('Stock', 'transfer-approve', 'Transfers to decide', 'Someone else asked to move stock, or reported a shortfall.', transfersToDecide(demo, who).length, 'f36.transfer-home', {}, 'warning', 'Decide');
  // Delivery work, for those who give orders to drivers: the Dispatcher, the Owner and the Store manager.
  if (acts('delivery.assign')) {
    const waiting = toAssignOrders(S), late = waiting.filter(o => deliveryLate(S, o)).length;
    add('Delivery', 'dl-failed', 'Deliveries that failed', 'Confirm the goods are back, then choose a new try or cancel.', onRoadOrders(S).filter(o => o.delivery.state === 'failed').length, 'f68.road', {st: 'Delivery failed'}, 'danger', 'Decide');
    add('Delivery', 'dl-late', 'Late orders with no driver', 'The promised time has passed.', late, 'f68.assign', {}, 'danger', 'Assign');
    add('Delivery', 'dl-assign', 'Orders to give to a driver', 'Picked and ready to leave.', waiting.length - late, 'f68.assign', {}, 'warning', 'Assign');
    add('Delivery', 'dl-nodriver', 'No driver has checked in', 'Orders are waiting and no driver is at work yet.', waiting.length && !driverDay(S, T).some(d => d.today === 'in') ? 1 : 0, 'f68.drivers', {}, 'warning', 'See drivers');
  }
  // A task given to a person is their own work. Those who run the team follow tasks in Team.
  const mine = me && ownWorkOnly() ? openTasksOf(T, me.id) : [];
  if (mine.length) out.push({module: 'Team', id: 'my-tasks', title: 'Your tasks', text: 'Tasks given to you that are not done yet.', count: mine.length, route: 'f50.tasks-list', query: {st: 'todo'}, tone: mine.some(t => t.due <= F.TODAY_ISO) ? 'warning' : 'info', action: 'Open'});

  const rows = out.filter(r => mayOpen(r.route, r.query)).sort((a, b) => MODULES.indexOf(a.module) - MODULES.indexOf(b.module));
  return {rows, health: h, demo, P, S, T, f};
}
