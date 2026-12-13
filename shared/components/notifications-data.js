// Bell notifications (owner, 25 Nov 2026): what needs attention, worked out from the stores the other modules keep (Inventory, Purchasing, Team, Sales),
// so a notification is there while its work is waiting and goes away when the work is done. Only which ones were read is stored (sessionStorage).
import {requests} from './offer-requests.js';
import {grabtMessages} from './grabt-link.js';
import {peekDemo, CURRENT_USER, showDate} from './demo-data.js';
import {loadPurchasing, canSend, matchOf, money} from './purchasing-data.js';
import {loadTeam, pendingRequests} from './team-data.js';
import {loadSales, needsReview, toAssignOrders, onRoadOrders, deliveryLate, appOrders, appStatus} from './sales-data.js';
import {peekOffers} from './offers-data.js';
import {rulesOf, myAlertsOf, stockRules} from './settings-data.js';
import {lowStock} from './stock-watch.js';
import {peekPricing, scheduled} from './pricing-data.js';
import {workOf} from './market-ops.js';
import {loadMarket} from './market-store.js';
import {mayOpen, acts, roleIdOf} from './access.js';
import {placeKey} from './place.js';

const KEY = placeKey('grabt.demo.notifications.v2');     // what was read, per place
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') || {read: []}; } catch (e) { return {read: []}; } };
const write = n => { try { sessionStorage.setItem(KEY, JSON.stringify(n)); } catch (e) { /* storage blocked */ } };
export const AREAS = ['Inventory', 'Purchasing', 'Team', 'Sales', 'Marketplace', 'Delivery', 'Finance', 'Grabt'];

const item = (id, area, title, text, label, route, query = {}, tone = 'warning') => ({id, area, title, text, label, route, query, tone});
// Who each notice is for, by its id without the record: the actions of the role table that answer it (components/role-table.js).
const NEEDS = {
  'tr:awaiting': ['transfer.decide'], 'tr:shortfall': ['transfer.decide'], 'cnt:approval': ['count.decide'], 'wo:pending': ['loss.decide'], 'wo:approved': ['loss.make'],
  'rc:open': ['recall.make'], 'put': ['stock.work'], 'ref': ['stock.work'], 'po:pending': ['po.decide'], 'po:send': ['po.make'], 'po:due': ['po.receive'],
  'po:invoice': ['bill.record', 'po.make'], 'rtn:pending': ['supplierReturn.decide'], 'dsc:pending': ['offer.decide'], 'dsc:returned': ['offer.make'], 'req:pending': ['team.decide'],
  'ses:review': ['cash.review'], 'app:waiting': ['sale.sell'], 'mk:prepare': ['market.pickup'], 'mk:handover': ['market.pickup'], 'mk:late': ['market.pickup'], 'mk:short': ['market.pickup'],
  'dl:failed': ['delivery.assign'], 'dl:late': ['delivery.assign'], 'dl:assign': ['delivery.assign'], 'mk:groups': ['market.manage'],
  'mk:asks': ['market.manage'], 'mk:reports': ['market.manage'], 'mk:payouts': ['payout.confirm'], 'mk:paused': ['market.manage'], 'mk:closed': ['market.manage'], 'price': ['product.change'], 'grabt': ['team.decide'], // Grabt's messages: the owner and the managers
  'low': ['po.make', 'stock.work', 'po.decide'], 'price': ['product.change'],
};
// 'tr:TR-0001:awaiting' is 'tr:awaiting'; 'mk:prepare:3' is 'mk:prepare'; 'put:2' is 'put'.
export const kindOfNotice = id => { const p = id.split(':'); return p[0] === 'grabt' ? p[0] : p[0] === 'mk' || p[0] === 'dl' || p[0] === 'app' ? `${p[0]}:${p[1]}` : p[2] ? `${p[0]}:${p[2]}` : p[0]; };

// Every notification waiting now, newest areas first within each module.
export function notificationItems() {
  const out = [];
  const demo = peekDemo(), P = loadPurchasing(), T = loadTeam(), S = loadSales();
  if (demo) {
    for (const t of demo.transfers || []) {
      if (t.status === 'awaiting') out.push(item(`tr:${t.id}:awaiting`, 'Inventory', `Transfer ${t.id} waits for approval`, `${t.qty} units of ${t.product} requested by ${t.requestedBy}.`, 'Review request', 'f36.transfer-pending', {tr: t.id}));
      if (t.variance && t.variance.status === 'pending') out.push(item(`tr:${t.id}:shortfall`, 'Inventory', `Transfer ${t.id} has a reported shortfall`, `${t.variance.qty} units, ${t.variance.reason}. A different person decides it.`, 'Decide shortfall', 'f36.transfer-variance-decision', {tr: t.id, as: 'approver'}, 'danger'));
    }
    for (const c of demo.counts || []) if (c.status === 'approval') out.push(item(`cnt:${c.id}:approval`, 'Inventory', `Count ${c.id} waits for approval`, `${c.where}: a large difference must be approved before it posts.`, 'Review for approval', 'f38.count-approval', {count: c.id}));
    for (const w of demo.writeoffs || []) {
      if (w.status === 'pending') out.push(item(`wo:${w.id}:pending`, 'Inventory', `Write-off ${w.id} waits for approval`, `${w.qty} units of ${w.product} (${w.condition}).`, 'Review request', 'f40.damage-pending', {wo: w.id}));
      if (w.status === 'approved') out.push(item(`wo:${w.id}:approved`, 'Inventory', `Write-off ${w.id} is approved`, `Record the physical disposal of ${w.qty} units of ${w.product}.`, 'Record disposition', 'f40.disposal-queue', {wo: w.id}, 'info'));
    }
    for (const r of demo.recalls || []) if (r.status === 'open') out.push(item(`rc:${r.id}:open`, 'Inventory', `Recall ${r.id} is being verified`, `${r.tasks.filter(t => t.observed === null).length} of ${r.tasks.length} locations of ${r.batch} still to check.`, 'Open the recall', 'f41.recall-tasks', {recall: r.id}, 'danger'));
    const putaway = (demo.tasks || []).filter(t => t.status === 'open').length;
    if (putaway) out.push(item(`put:${putaway}`, 'Inventory', `${putaway} putaway ${putaway === 1 ? 'task' : 'tasks'} open`, 'Delivered stock is waiting in the receiving bay.', 'Open putaway', 'f34.putaway-queue', {}, 'info'));
    const refills = (demo.refills || []).filter(t => t.status === 'open').length;
    if (refills) out.push(item(`ref:${refills}`, 'Inventory', `${refills} shelf ${refills === 1 ? 'refill' : 'refills'} due`, 'A shelf is running low and stock is available elsewhere.', 'Open replenishment', 'f37.refill-home', {}, 'info'));
  }
  if (P) {
    for (const o of P.orders || []) {
      if (o.status === 'pending') out.push(item(`po:${o.id}:pending`, 'Purchasing', `Order ${o.id} waits for approval`, `${money(o.lines.reduce((n, l) => n + l.cases * Number(l.price), 0))} before tax, requested by ${o.requestedBy}.`, 'Review order', 'f31.po-record', {po: o.id}));
      else if (canSend(o)) out.push(item(`po:${o.id}:send`, 'Purchasing', `Order ${o.id} is approved but not sent`, 'Send it to the supplier so the delivery can be planned.', 'Open order', 'f31.po-record', {po: o.id}, 'info'));
      if (['approved', 'dispatched', 'partial'].includes(o.status) && o.delivery && o.delivery < '2026-10-19' && o.sentOn) out.push(item(`po:${o.id}:due`, 'Purchasing', `Delivery for ${o.id} is due`, 'The supplier was due to deliver by now. Receive it when it arrives.', 'Open order', 'f31.po-record', {po: o.id}, 'info'));
      if (matchOf(o).status === 'over') out.push(item(`po:${o.id}:invoice`, 'Purchasing', `Invoice for ${o.id} is above what was received`, `Invoiced ${money(matchOf(o).invoiced)} against ${money(matchOf(o).received)} accepted to pay.`, 'Check the invoice', 'f31.po-record', {po: o.id}, 'danger'));
    }
    const used = P.suppliers.flatMap(u => (u.lists || []).filter(l => l.applied).map(l => ({u, l}))).sort((a, b) => b.l.applied.on.localeCompare(a.l.applied.on))[0];
    if (used) out.push(item(`price:${used.l.id}-${used.l.applied.on}`, 'Purchasing', 'Prices changed', `Prices from ${used.u.name} were updated on ${showDate(used.l.applied.on)}.`, 'See the list', 'f73.price-review', {sup: used.u.code, list: used.l.id}, 'info'));
    for (const r of P.returns || []) if (r.status === 'pending') out.push(item(`rtn:${r.id}:pending`, 'Purchasing', `Supplier return ${r.id} waits for approval`, `${r.qty} units, ${r.reason}.`, 'Review return', 'f33.return-record', {return: r.id}));
  }
  const OX = peekOffers();
  if (OX) for (const o of OX.offers) {
    if (o.status === 'pending' && o.by !== CURRENT_USER.name) out.push(item(`dsc:${o.id}:pending`, 'Marketplace', `Discount ${o.id} waits for a decision`, `${o.rate}% off ${o.product} (${o.batch}), asked by ${o.by}.`, 'Review request', 'f6.review-request', {offer: o.id}));
    if (o.status === 'returned' && o.by === CURRENT_USER.name) out.push(item(`dsc:${o.id}:returned`, 'Marketplace', `Discount ${o.id} was returned`, o.note || 'The approver asked for a change.', 'Change request', 'f5.request-discount', {offer: o.id}));
  }
  if (T) for (const r of pendingRequests(T)) out.push(item(`req:${r.id}:pending`, 'Team', `Request ${r.id} waits for a decision`, `A ${r.type} request from ${(T.members.find(m => m.id === r.member) || {name: 'a team member'}).name}.`, 'Review', 'f63.request-view', {r: r.id}));
  if (S) for (const x of needsReview(S)) out.push(item(`ses:${x.id}:review`, 'Sales', `Session ${x.id} has a cash difference to review`, x.review.state === 'queried' ? 'The reviewer asked a question about it.' : 'A manager other than the cashier reviews it.', 'Review difference', 'f47.diff-review', {session: x.id}, 'danger'));
  // Deliveries from both sources, followed in Delivery.
  if (S) {
    const waiting = toAssignOrders(S), late = waiting.filter(o => deliveryLate(S, o)).length, failed = onRoadOrders(S).filter(o => o.delivery.state === 'failed').length;
    const many = (c, one, more) => `${c} ${c === 1 ? one : more}`;
    if (failed) out.push(item(`dl:failed:${failed}`, 'Delivery', `${many(failed, 'delivery', 'deliveries')} failed`, 'Confirm the goods are back, then choose a new try or cancel.', 'Review', 'f68.road', {st: 'Delivery failed'}, 'danger'));
    if (late) out.push(item(`dl:late:${late}`, 'Delivery', `${many(late, 'late order has', 'late orders have')} no driver`, 'The promised time has passed.', 'Give to a driver', 'f68.assign', {}, 'danger'));
    if (waiting.length - late) out.push(item(`dl:assign:${waiting.length - late}`, 'Delivery', `${many(waiting.length - late, 'order is', 'orders are')} waiting for a driver`, 'Picked and ready to leave.', 'Give to a driver', 'f68.assign', {}, 'info'));
  }
  if (S) {
    const asking = appOrders(S).filter(o => appStatus(S, o) === 'waiting').length;
    if (asking) out.push(item(`app:waiting:${asking}`, 'Sales', `${asking} ${asking === 1 ? 'app order is' : 'app orders are'} waiting`, 'A delivery app cancels an order nobody answers.', 'Answer', 'f62.orders', {src: 'apps'}, 'danger'));
    const w = workOf(loadMarket(), S, demo, OX || undefined);
    const n = (c, one, many) => `${c} ${c === 1 ? one : many}`;
    if (w.prepare) out.push(item(`mk:prepare:${w.prepare}`, 'Marketplace', `${n(w.prepare, 'marketplace order', 'marketplace orders')} to prepare`, 'Customers placed these in the shop. Pick them before the pickup window or the delivery time.', 'Open the queue', 'f62.orders', {src: 'market', st: 'waiting'}, 'info'));
    if (w.handover) out.push(item(`mk:handover:${w.handover}`, 'Marketplace', `${n(w.handover, 'order is', 'orders are')} ready for hand-over`, 'Check the pickup code from the customer’s phone.', 'Hand over', 'f62.orders', {src: 'market', st: 'ready'}, 'info'));
    if (w.late) out.push(item(`mk:late:${w.late}`, 'Marketplace', `${n(w.late, 'order was', 'orders were')} not collected`, 'The pickup day has passed. Put the units back on the shelf.', 'Review', 'f62.orders', {src: 'market', st: 'late'}));
    if (w.short) out.push(item(`mk:short:${w.short}`, 'Marketplace', `${n(w.short, 'order has', 'orders have')} units Inventory cannot supply`, 'Replace the item or cancel the line with a reason.', 'Review', 'f62.orders', {src: 'market', st: 'short'}, 'danger'));
    if (w.groups) out.push(item(`mk:groups:${w.groups}`, 'Marketplace', 'The branch’s group needs you today', 'Close it once it reaches the minimum order so each member gets a delivery order, or extend it.', 'Open Groups', 'f64.listings', {tab: 'groups'}, 'info'));
    { const asks = requests().filter(r => r.store === 'OLY' && r.status === 'waiting').length; if (asks) out.push(item(`mk:asks:${asks}`, 'Marketplace', n(asks, 'customer asked for offers', 'customers asked for offers'), 'Answer with one of your offers.', 'Answer', 'f76.messages', {}, 'info')); }
    if (w.reports) out.push(item(`mk:reports:${w.reports}`, 'Marketplace', `${n(w.reports, 'customer report is', 'customer reports are')} waiting`, 'A customer wrote about an order.', 'Handle', 'f64.listings', {tab: 'feedback'}));
    if (w.payouts) out.push(item(`mk:payouts:${w.payouts}`, 'Finance', `${n(w.payouts, 'shop payout is', 'shop payouts are')} expected`, 'Confirm when the money reached your account.', 'Open settlements', 'f58.settlements', {}, 'info'));
    if (w.paused) out.push(item('mk:paused', 'Marketplace', 'The marketplace is paused', 'Customers cannot order until you open it again.', 'Open the marketplace', 'f64.listings', {tab: 'store'}));
    if (w.closed) out.push(item('mk:closed', 'Marketplace', 'The store is closed today', 'Customers do not see your offers on a closed day.', 'Check the hours', 'f64.listings', {tab: 'store'}, 'info'));
  }
  // Products at their reorder point, for the roles the business chose (Settings, Low stock alerts).
  const role = roleIdOf(), told = stockRules();
  if (demo && P && (!['receiver', 'manager', 'owner'].includes(role) || told[role])) for (const x of lowStock(P, demo, [...new Map(demo.stock.map(b => [b.productCode, {code: b.productCode, name: b.product}])).values()])) out.push(item(`low:${x.product.code}`, 'Inventory', x.left ? `${x.product.name} is at its reorder point` : `${x.product.name} is out of stock`, x.left ? `${x.left} left, reorder at ${x.point}.` : 'Nothing left to sell.', 'Order more', 'f30.reorder-home', {}, x.left ? 'warning' : 'danger'));
  // Prices waiting for their start day, from a supplier's list.
  const priced = peekPricing(), later = priced ? Object.values(priced.products).flatMap(rec => scheduled(rec)).filter(h => String(h.reason).startsWith('Price list')) : [];
  if (later.length) out.push(item(`price:${later.length}`, 'Purchasing', `${later.length} ${later.length === 1 ? 'price changes' : 'prices change'} soon`, `${later[0].reason}. Print the new shelf labels before the start date.`, 'Open products', 'f12.browse-products', {}, 'info'));
  // What Grabt sent to this business (the Brain's Messages).
  for (const m of grabtMessages('store')) out.push(item(`grabt:${m.id}`, 'Grabt', m.title, m.text, 'Mark as read', 'f17.inbox', {area: 'Grabt'}, 'info'));
  const al = rulesOf().alerts, mine = myAlertsOf(CURRENT_USER.name);
  return out.filter(i => al[i.area] !== false && mine[i.area] !== false && acts(...NEEDS[kindOfNotice(i.id)]) && mayOpen(i.route, i.query));
}
export const readIds = () => new Set(read().read);
export const unreadCount = () => { const r = readIds(); return notificationItems().filter(i => !r.has(i.id)).length; };
export function markRead(ids) { const n = read(); n.read = [...new Set([...n.read, ...ids])]; write(n); }
export function markUnread(id) { const n = read(); n.read = n.read.filter(x => x !== id); write(n); }
export { CURRENT_USER };
