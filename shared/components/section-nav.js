// Section navigation: one labelled row of links to the sibling screens of an area, shown under the page title. It replaces the
// unlabelled link row that used to sit at the bottom of Sales screens. Each named nav lists its items once, here.
import {linkTabs} from './ui.js';
import {mayOpen} from './access.js';
import {peekPurchasing, purchasingCounts} from './purchasing-data.js';
import {peekSales, toAssignOrders, onRoadOrders} from './sales-data.js';
import {peekTeam, pendingRequests} from './team-data.js';
import {peekDemo, openTasks, openRefills, openWriteoffs, openTransfers} from './demo-data.js';

const SALES = [
  {key: 'history', label: 'History', route: 'f42.sales-list'},
  {key: 'returns', label: 'Returns', route: 'f45.ret-home'},
  {key: 'registers', label: 'Registers', route: 'f43.registers-home'},
];
const CUSTOMERS = [
  {key: 'customers', label: 'Customers', route: 'f61.customers'},
  {key: 'groups', label: 'Customer groups', route: 'f76.insights'},
  {key: 'messages', label: 'Messages', route: 'f76.messages'},
];

// The Team sections: People (members and roles), Time (shifts and attendance), Work (tasks, checklists and handovers) and Requests.
const TEAM = [
  {key: 'members', label: 'People', route: 'f25.team-home'},
  {key: 'time', label: 'Time', route: 'f48.time'},
  {key: 'work', label: 'Work', route: 'f50.work'},
  {key: 'requests', label: 'Requests', route: 'f63.requests-list'},
];

// The Delivery sections, the dispatcher's (flow 68). The number beside a tab is what waits there.
const DELIVERY = [
  {key: 'assign', label: 'To assign', route: 'f68.assign'},
  {key: 'road', label: 'On the road', route: 'f68.road'},
  {key: 'office', label: 'Grabt delivery', route: 'f68.office'},
  {key: 'drivers', label: 'Drivers', route: 'f68.drivers'},
  {key: 'cash', label: 'Cash', route: 'f68.cash'},
];

// The Finance sections: Supplier bills, Payables, Expenses and Payment settlements.
const FINANCE = [
  {key: 'bills', label: 'Supplier bills', route: 'f55.bills'},
  {key: 'payables', label: 'Payables', route: 'f56.due-bills'},
  {key: 'expenses', label: 'Expenses', route: 'f57.expenses'},
  {key: 'settlements', label: 'Payment settlements', route: 'f58.settlements'},
  {key: 'cash', label: 'Cash', route: 'f66.cash'},
  {key: 'summary', label: 'Profit and VAT', route: 'f67.summary'},
  {key: 'owner', label: 'Left for the owner', route: 'f77.owner'},
];

// The Insights sections: Stock intelligence and Outcome analytics. Decision outcomes moved to Marketplace, Store.
const INSIGHTS = [
  {key: 'analytics', label: 'Overview', route: 'f10.analytics-outcomes'},
  {key: 'queues', label: 'Stock intelligence', route: 'f52.queues'},
  {key: 'reports', label: 'Business reports', route: 'f59.reports-list'},
  {key: 'branches', label: 'Compare branches', route: 'f70.branches'},
];

// The Inventory sections: the stock list, Move (put away, transfers, shelf refill, movements) and Check (counts, losses, holds).
const INVENTORY = [
  {key: 'stock', label: 'Stock', route: 'f2.view-inventory'},
  {key: 'move', label: 'Move', route: 'f2.move'},
  {key: 'check', label: 'Check', route: 'f2.check'},
];
// A screen reached from Move, Check, Time or Work marks its parent tab.
const PARENT = {putaway: 'move', movements: 'move', transfers: 'move', refill: 'move', counts: 'check', losses: 'check', holds: 'check',
  shifts: 'time', attendance: 'time', tasks: 'work', checklists: 'work', handovers: 'work', roles: 'members', checkout: 'registers'};
// The number beside each tab, counted from the saved stock: batches in stock, and the work Move and Check still hold.
function inventoryCounts(demo) {
  if (!demo) return {};
  const holds = demo.holds.filter(h => h.status === 'active' || h.status === 'writeoff').length + demo.recalls.filter(r => r.status === 'open' || r.status === 'disposal').length;
  return {stock: demo.stock.filter(b => b.onHand > 0).length, move: openTasks(demo).length + openTransfers(demo).length + openRefills(demo).length,
    check: demo.counts.filter(c => c.status === 'open' || c.status === 'approval').length + openWriteoffs(demo).length + holds};
}

// The Purchasing sections: purchase orders (the landing tab), expected deliveries, replenishment, supplier returns and suppliers.
const PURCHASING = [
  {key: 'orders', label: 'Purchase orders', route: 'f31.purchasing-home'},
  {key: 'quotes', label: 'Quotes', route: 'f71.quotes'},
  {key: 'deliveries', label: 'Incoming', route: 'f32.deliveries'},
  {key: 'replenishment', label: 'Replenishment', route: 'f30.reorder-home'},
  {key: 'returns', label: 'Supplier returns', route: 'f33.returns-home'},
  {key: 'suppliers', label: 'Suppliers', route: 'f29.suppliers-home'},
];

const NAVS = {
  sales: {label: 'Sales screens', items: SALES},
  customers: {label: 'Customer sections', items: CUSTOMERS},
  team: {label: 'Team sections', items: TEAM},
  finance: {label: 'Finance sections', items: FINANCE},
  insights: {label: 'Insight sections', items: INSIGHTS},
  inventory: {label: 'Inventory sections', items: INVENTORY},
  purchasing: {label: 'Purchasing sections', items: PURCHASING},
  delivery: {label: 'Delivery sections', items: DELIVERY},
};

// Returns the tab row for a named section nav, with the active item marked (aria-current). Unknown names render nothing.
export function sectionNav(name, key) {
  if (!NAVS[name]) return '';
  const active = PARENT[key] || key;
  // Only the tabs the signed-in role may open.
  const items = NAVS[name].items.filter(i => mayOpen(i.route));
  let badge = {};
  if (name === 'inventory') badge = inventoryCounts(peekDemo());
  if (name === 'sales') { const S = peekSales(); badge = {registers: S ? S.sessions.filter(x => x.review && (x.review.state === 'pending' || x.review.state === 'queried')).length : 0}; }
  if (name === 'team') { const T = peekTeam(); badge = T ? {requests: pendingRequests(T).length, work: T.tasks.filter(x => x.status === 'open').length + T.handovers.filter(x => !x.ack).length} : {}; }
  if (name === 'delivery') { const S = peekSales(); badge = {assign: S ? toAssignOrders(S).length : 0, road: S ? onRoadOrders(S).length : 0}; }
  if (name === 'purchasing') badge = purchasingCounts(peekPurchasing(), peekDemo());
  return linkTabs({label: NAVS[name].label, items: items.map(i => (badge[i.key] ? {...i, badge: badge[i.key]} : i)), active});
}
