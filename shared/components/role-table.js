// What each role sees and does (PLAN-roles-delivery-20261127.md, sections 5 to 8, approved 27 Nov 2026). The one fixed table.
// Editing a role's permissions on Team changes nothing here: those screens show the idea; this table decides the screens.
// W: they do this work. R: they need to know it, and change nothing. M: their own items only. Not listed: hidden.
// A "locked" button is not a role's treatment: it is a situation (your own request, no open register), decided by the screen.
// The screens ask it through components/access.js.

export const ROLES = ['owner', 'manager', 'cashier', 'marketer', 'finance', 'receiver', 'buyer', 'returns', 'invapprover', 'dispatcher', 'driver'];
const OTHERS = ROLES.filter(r => r !== 'owner' && r !== 'manager');

// "owner manager|W; finance|R" gives {owner: 'W', manager: 'W', finance: 'R'}.
const see = text => Object.fromEntries(text.split(';').flatMap(part => { const [who, how] = part.trim().split('|'); return who.split(/\s+/).map(r => [r, how]); }));
const BOTH = 'owner manager|W';
const all = how => see(`${ROLES.join(' ')}|${how}`);
const own = extra => ({...see(`${OTHERS.join(' ')}|M`), ...see(extra)});
const tab = (key, label, who, flows = []) => ({key, label, who, flows});

export const AREAS = [
  {key: 'home', label: 'Home', tabs: [tab('home', 'Home', all('W'), [11, 17])]},
  {key: 'sales', label: 'Sales', tabs: [
    tab('history', 'History', see(`${BOTH}; cashier|W; finance|R`), [42]),
    tab('registers', 'Registers', see(`${BOTH}; cashier|W; finance|R`), [43, 46]),
    tab('cashreview', 'Cash differences', see(BOTH), [47]),
    tab('checkout', 'Checkout', see(`${BOTH}; cashier|W`), [44]),
    tab('returns', 'Returns', see(`${BOTH}; cashier|W`), [45]),
  ]},
  {key: 'customers', label: 'Customers', tabs: [
    tab('customers', 'Customers', see(`${BOTH}; cashier|W; marketer|W`), [61, 76]),
  ]},
  // Every order is in one place (owner, 13 Dec 2026). The three "tabs" are not shown as tabs: they say whose orders a role sees in the list.
  {key: 'orders', label: 'Orders', tabs: [
    tab('store', 'Store orders', see(`${BOTH}; cashier|W`), [62]),
    tab('market', 'Marketplace orders', see(`${BOTH}; marketer cashier|W`)),
    tab('apps', 'App orders', see(`${BOTH}; cashier|W`), [74]),
  ]},
  {key: 'market', label: 'Marketplace', tabs: [
    tab('store', 'Store', see(`${BOTH}; marketer|W`)),
    tab('at-risk', 'At risk', see(`${BOTH}; marketer|W`), [4]),
    tab('offers', 'Offers', see(`${BOTH}; marketer|W`), [5, 6, 7, 8, 9, 54]),
    tab('groups', 'Groups', see(`${BOTH}; marketer|W`)),
    tab('feedback', 'Feedback', see(`${BOTH}; marketer|W`)),
    tab('money', 'Money', see(`${BOTH}; marketer finance|R`)),
  ]},
  // The dispatcher's screens are step 11 (flow 68, one address family per tab); the driver's are step 12.
  {key: 'delivery', label: 'Delivery', tabs: [
    tab('assign', 'To assign', see(`${BOTH}; dispatcher|W; marketer|R`)),
    tab('road', 'On the road', see(`${BOTH}; dispatcher|W; marketer|R`)),
    tab('office', 'Grabt delivery', see(`${BOTH}; dispatcher|W; cashier|W; marketer|R`)),
    tab('drivers', 'Drivers', see(`${BOTH}; dispatcher|W`)),
    tab('cash', 'Cash', see(`${BOTH}; cashier|W; dispatcher finance|R`)),
    tab('mine', 'My deliveries', see('driver|M')),
    tab('mycash', 'My cash', see('driver|M')),
    tab('done', 'Done today', see('driver|M')),
  ]},
  {key: 'products', label: 'Products', tabs: [
    tab('list', 'Products', see(`${BOTH}; cashier marketer receiver buyer invapprover|R`), [12]),
    tab('edit', 'Add and change products', see(BOTH), [13, 21, 28]),
  ]},
  {key: 'inventory', label: 'Inventory', tabs: [
    tab('batches', 'Batches', see(`${BOTH}; receiver|W; cashier marketer buyer returns invapprover|R`), [2]),
    tab('receive', 'Add stock', see(`${BOTH}; receiver|W`), [1, 3]),
    tab('import', 'Import stock', see(BOTH), [14]),
    tab('putaway', 'Put away', see(`${BOTH}; receiver|W`), [34]),
    tab('movements', 'Movements', see(`${BOTH}; receiver|W`), [35]),
    tab('transfers', 'Transfers', see(`${BOTH}; receiver invapprover|W`), [36]),
    tab('refill', 'Shelf refill', see(`${BOTH}; receiver|W`), [37]),
    tab('counts', 'Counts', see(`${BOTH}; receiver invapprover|W`), [38]),
    tab('losses', 'Losses', see(`${BOTH}; receiver invapprover|W`), [40]),
    tab('holds', 'Holds', see(`${BOTH}; receiver invapprover|W; returns|R`), [41]),
  ]},
  {key: 'purchasing', label: 'Purchasing', tabs: [
    tab('orders', 'Purchase orders', see(`${BOTH}; buyer|W; finance|R`), [31]),
    tab('quotes', 'Quotes', see(`${BOTH}; buyer|W`), [71]),
    tab('deliveries', 'Incoming', see(`${BOTH}; buyer receiver|W`), [32]),
    tab('replenishment', 'Replenishment', see(`${BOTH}; buyer|W`), [30]),
    tab('returns', 'Supplier returns', see(`${BOTH}; buyer returns|W`), [33]),
    tab('suppliers', 'Suppliers', see(`${BOTH}; buyer|W; returns finance|R`), [29, 73]),
  ]},
  {key: 'finance', label: 'Finance', tabs: [[55, 'bills', 'Supplier bills'], [56, 'payables', 'Payables'], [57, 'expenses', 'Expenses'], [58, 'settlements', 'Payment settlements'], [66, 'cash', 'Cash'], [67, 'summary', 'Profit and VAT']]
    .map(([flow, key, label]) => tab(key, label, see('owner manager finance|W'), [flow])).concat(tab('owner', 'Left for the owner', see('owner|W'), [77]))},
  {key: 'analytics', label: 'Analytics', tabs: [
    tab('overview', 'Overview', see(`${BOTH}; marketer finance|W`), [10]),
    tab('queues', 'Stock intelligence', see(`${BOTH}; buyer|W`), [52]),
    tab('reports', 'Business reports', see(`${BOTH}; finance buyer|W`), [59]),
    tab('branches', 'Branches', see(BOTH), [70]),
  ]},
  // For everyone but the Owner and the Store manager, Team is "My work": their own shifts, check-in, requests, tasks and handovers.
  {key: 'team', label: 'Team', tabs: [
    tab('members', 'Members', see(BOTH), [25]),
    tab('shifts', 'Shifts', {...see(BOTH), ...own('')}, [48]),
    tab('attendance', 'Attendance', {...see(BOTH), ...own('')}, [49]),
    tab('checklists', 'Checklists', {...see(BOTH), ...own('')}, [69]),
    tab('requests', 'Requests', {...see(BOTH), ...own('')}, [63]),
    tab('tasks', 'Tasks', {...see(BOTH), ...own('')}, [50]),
    tab('handovers', 'Handovers', {...see(BOTH), ...own('')}, [51]),
    tab('roles', 'Roles and permissions', see(BOTH), [26]),
  ]},
  {key: 'branches', label: 'Branches', tabs: [
    tab('places', 'Branches and warehouses', see(`${BOTH}; receiver|R`), [23]),
    tab('storage', 'Storage locations', see(`${BOTH}; receiver|R`), [24]),
  ]},
  {key: 'settings', label: 'Settings', tabs: [
    // "M" here is their notification choices and sign out; the manager reads the settings and sets their own notifications.
    tab('general', 'Settings', {...own(''), ...see('owner|W; manager|R')}, [16]),
    tab('business', 'Business setup', see('owner|W; manager|R'), [22, 27, 60, 75]),
  ]},
  {key: 'plan', label: 'Plan and fees', tabs: [
    tab('plan', 'Plan and fees', see('owner|W; manager|R'), [65]),
  ]},
];
// Signing up and signing in happen before there is a role.
export const PUBLIC_FLOWS = [18, 19];

// ---------- Actions: who does it, and who may only ask ----------
const act = (area, work, ask = '') => ({area, work: work.split(' '), ask: ask ? ask.split(' ') : []});
export const ACTIONS = {
  'sale.sell': act('sales', 'owner manager cashier'),
  'register.open': act('sales', 'owner manager cashier'), // and close their own session
  'register.setup': act('sales', 'owner manager'), // add, change, archive a register
  'sale.refund': act('sales', 'owner manager', 'cashier'),
  'sale.discount': act('sales', 'owner manager', 'cashier'),
  'cash.review': act('sales', 'owner manager'),
  'market.pickup': act('market', 'owner manager marketer cashier'),
  'market.manage': act('market', 'owner manager marketer'),
  'offer.make': act('market', 'owner manager', 'marketer'),
  'offer.decide': act('market', 'owner manager'),
  'payout.confirm': act('finance', 'owner finance'),
  'delivery.assign': act('delivery', 'owner manager dispatcher'),
  'delivery.record': act('delivery', 'owner manager dispatcher'), // the backup for the driver, with a reason
  'delivery.drive': act('delivery', 'driver'),
  'delivery.cashin': act('delivery', 'owner manager cashier'),
  'product.change': act('products', 'owner manager'),
  'stock.work': act('inventory', 'owner manager receiver'), // receive, put away, move, refill
  'count.make': act('inventory', 'owner manager receiver'),
  'count.decide': act('inventory', 'owner manager invapprover'),
  'loss.make': act('inventory', 'owner manager receiver'),
  'loss.decide': act('inventory', 'owner manager invapprover'),
  'transfer.make': act('inventory', 'owner manager receiver'),
  'transfer.decide': act('inventory', 'owner manager invapprover'),
  'recall.make': act('inventory', 'owner manager receiver'),
  'recall.decide': act('inventory', 'owner manager invapprover'),
  'po.make': act('purchasing', 'owner manager buyer'),
  'po.decide': act('purchasing', 'owner manager'), // Q2: never their own
  'po.receive': act('purchasing', 'owner manager buyer receiver'),
  'supplierReturn.make': act('purchasing', 'owner manager buyer'),
  'supplierReturn.decide': act('purchasing', 'owner manager returns'),
  'bill.record': act('finance', 'owner manager finance'),
  'bill.pay': act('finance', 'owner finance'),
  'expense.make': act('finance', 'owner manager finance'),
  'expense.decide': act('finance', 'owner manager finance'),
  'team.ask': act('team', ROLES.join(' ')), // leave, swap, attendance correction
  'team.decide': act('team', 'owner manager'),
  'team.run': act('team', 'owner manager'), // the roster and giving out tasks
  'branch.manage': act('branches', 'owner manager'),
  'settings.change': act('settings', 'owner'), // the manager reads the settings
};

// ---------- Addresses that change something ----------
// A role that only reads a tab opens its lists and records, but not these. [address, the actions any one of which opens it, what it is].
export const ACTION_ROUTES = [
  [/^f43\.register-(form|saving|archive|archived|restoring)$/, ['register.setup'], 'Setting up registers'],
  [/^f46\./, ['register.open'], 'Opening and closing a register'],
  [/^f58\.payouts?-(confirm|confirming|release|releasing)$/, ['payout.confirm'], 'Confirming payouts'],
  [/^f64\.order-(handover|handing|picked|missed|substitute|substituting|find)$/, ['market.pickup'], 'Picking and handing over orders'],
  [/^f64\.order-(cancel|cancelling)$/, ['market.manage'], 'Cancelling a marketplace order'],
  [/^f5\./, ['offer.make'], 'Starting an offer'],
  [/^f2\.edit-batch$/, ['stock.work'], 'Changing a batch'],
  [/^f12\.(archive-product|product-archived|restore-product|cancel-scheduled-price)$/, ['product.change'], 'Changing a product'],
  [/^f36\.(edit-request|transfer-(draft|ready|required|excess|review|submit-saving|submitted|pick-queue|pick-ready|pick-review|dispatch-review|dispatch-saving|dispatched|receive-counted|receive-review|receive-saving|variance|variance-review|variance-saving)|cancel-request|request-cancelled)$/, ['transfer.make'], 'Moving stock between places'],
  [/^f38\.(count-(draft|ready|cycle|review|saving|submitted|negative|missing|save-error|duplicate|discard|open-cycle|approval-saving|cancelled|open-full|open-shelf)|cancel-count|full-|create-|b-(cycle|shelf|count-(discard|duplicate|save-error)))/, ['count.make'], 'Counting stock'],
  [/^f40\.(damage-(detail|draft|ready|review|submit-saving|submit-error|discard)|disposal-(queue|review)|damage-posted|b-expired-(ready|review|submit|disposal)|b-shortdate)/, ['loss.make'], 'Recording a loss'],
  [/^f41\.(hold-(draft|ready|review|saving|saved|release-queue|release-confirm)|recall-(draft|ready|saving|check|dispose|disposal))/, ['recall.make'], 'Holding or recalling stock'],
  [/^f31\.po-(new|edit|review|submitting|cancel|cancelled|delete|deleted|dispatch|dispatching|close|closing|send|sending)$/, ['po.make'], 'Preparing purchase orders'],
  [/^f31\.po-(invoice|invoicing)$/, ['bill.record', 'po.make'], 'Recording a supplier invoice'],
  [/^f30\.(order-all|order-all-creating|target-saving)$/, ['po.make'], 'Preparing purchase orders'],
  [/^f32\.(receipt|photo)-/, ['po.receive'], 'Receiving deliveries'],
  [/^f71\.(ask|answer|order)/, ['po.make'], 'Asking for quotes'],
  [/^f73\.price-(list|saving)$/, ['po.make', 'product.change'], 'Saving a price list'],
  [/^f73\.scanner/, ['product.change'], 'Setting up the scanner'],
  [/^f76\.(new|preview|send)/, ['market.manage'], 'Messaging customers'],
  [/^f76\.(setup|buy)/, ['settings.change'], 'Setting up messaging'],
  [/^f74\.(accept|ready|hand|reject|auto)/, ['sale.sell'], 'Answering app orders'],
  [/^f75\.(connect|price|pause|disconnect|send|hide)/, ['product.change'], 'Changing sales channels'],
  [/^f33\.return-(prepare|review|submitting|cancel|cancelled|dispatch|dispatching|credit|crediting)$/, ['supplierReturn.make'], 'Sending stock back to a supplier'],
  [/^f29\.(supplier-(new|edit|saving|edit-saving|deactivate|deactivated|reactivated)|reference-(form|saving))$/, ['po.make'], 'Changing a supplier'],
  [/^f29\.rules/, ['po.decide'], 'Changing the purchasing rules'],
  [/^f6\./, ['offer.decide'], 'Deciding an offer'],
  [/^f48\.(shift-(form|saving|remove|removed|publishing)|open-)/, ['team.run'], 'Changing the roster'],
  [/^f63\.balance/, ['team.run'], 'Changing leave balances'],
  [/^f69\.item/, ['team.run'], 'Changing the checklists'],
  [/^f50\.task-(form|saving)$/, ['team.run'], 'Giving out tasks'],
  [/^f61\.points-saving/, ['settings.change'], 'Changing the points rule'],
  [/^f52\.action-/, ['team.run'], 'Giving out tasks'],
  [/^(f30|f52)\.(pause|resume)/, ['po.make'], 'Pausing orders'],
  [/^f23\.branch-(form|saving|archive|archiving|restoring)$/, ['branch.manage'], 'Changing branches and warehouses'],
  [/^f24\.storage-(form|saving|archiving|restoring)$/, ['branch.manage'], 'Changing storage locations'],
  [/^f68\.assign-saving/, ['delivery.assign'], 'Giving orders to a driver'],
  [/^f68\.road-back/, ['delivery.record'], 'Confirming that goods are back'],
  [/^f68\.road-record/, ['delivery.record'], 'Recording a result for a driver'],
  [/^f68\.road-cancel/, ['delivery.record'], 'Cancelling a delivery'],
  [/^f68\.road-time/, ['delivery.assign'], 'Setting a new delivery time'],
  [/^f68\.drop-(done|failed)/, ['delivery.drive'], 'Recording a delivery at the door'],
  [/^f68\.cash-receive/, ['delivery.cashin'], 'Receiving cash from a driver'],
  [/^(f22\.(business-(?!saved)|rules-saving|alerts-)|f60\.integrations-(retrying|retried)|f65\.(pay|start-fee|switch-|renew-|plan-change))/, ['settings.change'], 'Changing the business settings'],
];
// The same for the order pages of Sales when the order came from the marketplace.
export const MARKET_ORDER_ROUTES = [/^f62\.order-(cancel|cancelled)$/, ['market.manage'], 'Cancelling a marketplace order'];
export const actionOf = (route, marketOrder = false) => ACTION_ROUTES.find(r => r[0].test(route)) || (marketOrder && MARKET_ORDER_ROUTES[0].test(route) ? MARKET_ORDER_ROUTES : null);

// ---------- Private information (section 7) ----------
export const INFO = {
  cost: ['owner', 'manager', 'buyer', 'returns', 'finance', 'marketer'], // the marketplace manager on offers only (Q3)
  shopTotals: ['owner', 'manager', 'finance'],
  expectedCash: ['owner', 'manager', 'finance'], // and never the person counting, before the count is saved (Q4)
  customerContact: ['owner', 'manager', 'cashier', 'dispatcher', 'driver'], // the driver: their own open deliveries only
  deliveryCode: [], // the customer only; group orders show it until the shop does (Q5)
  colleagues: ['owner', 'manager'], // the dispatcher sees drivers' name, phone and whether checked in
};

// ---------- Asking the table ----------
export const areaOf = key => AREAS.find(a => a.key === key);
export const tabsFor = (role, area) => areaOf(area).tabs.filter(t => t.who[role]);
export const tabAccess = (role, area, key) => areaOf(area).tabs.find(t => t.key === key).who[role] || '';
// The strongest treatment the role has anywhere in the area: '' means hidden.
export const areaAccess = (role, area) => { const how = tabsFor(role, area).map(t => t.who[role]); return ['W', 'R', 'M'].find(x => how.includes(x)) || ''; };
export const may = (role, action) => (ACTIONS[action].work.includes(role) ? 'work' : ACTIONS[action].ask.includes(role) ? 'ask' : '');
export const knows = (role, info) => INFO[info].includes(role);

// The area and tab of an address: {area, tab}, {area: 'public'}, or null for an address the table does not know.
// The marketplace is one flow with several tabs, so it is read from the address and its query.
const MARKET_TABS = [[/^f64\.group-(view|stop|extend|close)/, 'groups'], [/^f64\.report-/, 'feedback'], [/^f64\.(listing-|basket-|promo-|group-price)/, 'offers']];
export function where(route, query = {}) {
  const m = /^f(\d+)\./.exec(route || ''); if (!m) return null;
  const flow = Number(m[1]);
  if (PUBLIC_FLOWS.includes(flow)) return {area: 'public'};
  // Delivery addresses are named after their tab: f68.assign, f68.road-back and so on.
  if (flow === 68) { const named = /^f68\.([a-z]+)/.exec(route)[1], key = named === 'drop' ? 'mine' : named; return {area: 'delivery', tab: areaOf('delivery').tabs.some(t => t.key === key) ? key : 'assign'}; }
  // Shoppers ask for offers from the store page: they are answered in Marketplace, Offers (owner, 13 Dec 2026).
  if (/^f76\.(requests|answer)/.test(route)) return {area: 'market', tab: 'offers'};
  if (flow === 64) {
    // Picking, handing over and the rest are work on an order; the old Orders tab now lives in Orders.
    if (/^f64\.order-/.test(route) || new URLSearchParams(query).get('tab') === 'orders') return {area: 'orders', tab: 'market'};
    const asked = new URLSearchParams(query).get('tab'), named = MARKET_TABS.find(([re]) => re.test(route));
    // An address that belongs to one tab keeps it, whatever the query says.
    const key = named ? named[1] : areaOf('market').tabs.some(t => t.key === asked) ? asked : 'store';
    return {area: 'market', tab: key};
  }
  for (const a of AREAS) { const t = a.tabs.find(x => x.flows.includes(flow)); if (t) return {area: a.key, tab: t.key}; }
  return null;
}

// ---------- Nobody gets stuck (section 10) ----------
// Each kind of waiting item: who starts it, who finishes it, where it happens, and whether its maker may finish it.
// places: 'selling' is every branch; 'all' adds the warehouses.
const wait = (name, make, decide, places, own = false, askOnly = false) => ({name, make, decide, places, own, askOnly});
export const WAITING = [
  wait('Refunds to approve', 'sale.refund', 'sale.refund', 'selling', false, true),
  wait('Discounts to approve', 'sale.discount', 'sale.discount', 'selling', false, true),
  wait('Offers to approve', 'offer.make', 'offer.decide', 'selling'),
  wait('Cash differences to review', 'register.open', 'cash.review', 'selling'),
  wait('Stock counts to approve', 'count.make', 'count.decide', 'all'),
  wait('Write-offs to approve', 'loss.make', 'loss.decide', 'all'),
  wait('Transfers to approve', 'transfer.make', 'transfer.decide', 'all'),
  wait('Recalls to approve', 'recall.make', 'recall.decide', 'all'),
  wait('Purchase orders to approve', 'po.make', 'po.decide', 'all'),
  wait('Supplier returns to approve', 'supplierReturn.make', 'supplierReturn.decide', 'all'),
  wait('Bills to pay', 'bill.record', 'bill.pay', 'all', true),
  wait('Expenses to approve', 'expense.make', 'expense.decide', 'all'),
  wait('Leave, swap and correction requests', 'team.ask', 'team.decide', 'all'),
  wait('Deliveries to assign', 'sale.sell', 'delivery.assign', 'selling', true),
  wait('Deliveries to drive', 'delivery.assign', 'delivery.drive', 'selling', true),
  wait('Driver cash to count in', 'delivery.drive', 'delivery.cashin', 'selling'),
];

// people: [{name, role, places}] who are active; places: [{name, selling}]. Returns what nobody could finish.
export function stuck(people, places) {
  const found = [];
  for (const w of WAITING) {
    for (const place of places.filter(p => w.places === 'all' || p.selling)) {
      const here = people.filter(p => p.places.includes(place.name) || p.places.includes('All locations'));
      const finishers = here.filter(p => may(p.role, w.decide) === 'work');
      if (!finishers.length) { found.push({kind: w.name, place: place.name, who: ''}); continue; }
      if (w.own) continue;
      for (const maker of here.filter(p => (w.askOnly ? may(p.role, w.make) === 'ask' : may(p.role, w.make)))) {
        if (!finishers.some(p => p.name !== maker.name)) found.push({kind: w.name, place: place.name, who: maker.name});
      }
    }
  }
  return found;
}
