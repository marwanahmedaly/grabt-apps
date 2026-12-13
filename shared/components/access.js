// What each role may open (PLAN-roles-delivery-20261127.md, step 4). The one fixed table is components/role-table.js; this file asks it for the
// signed-in person. The side menu, the phone bar, the pages, the tabs, the links, search, Home and the bell all ask here.
// Editing a role's permissions on Team changes nothing here (decision A5).
import {loadTeam, peekTeam, memberByName, CURRENT_USER} from './team-data.js';
import {loadSales, peekSales, isMarketOrder} from './sales-data.js';
import {where, areaOf, tabsFor, tabAccess, may, knows, actionOf, ROLES} from './role-table.js';
import {isWarehouse} from './place.js';

const team = () => peekTeam() || loadTeam();
// The role id of an active person; '' for anyone the team does not hold.
export const roleIdOf = (name = CURRENT_USER.name) => (memberByName(team(), name) || {}).role || '';

// A warehouse sells at its own trade desk (Sales). It has no marketplace and delivers to no customer.
const SELLING = ['market', 'delivery'];
export const closedHere = area => SELLING.includes(area) && isWarehouse();

// The places of the table that open an address, any one of which is enough. [] for an address open to everyone.
export function placesOf(route, query = {}) {
  const at = where(route, query);
  if (!at || at.area === 'public') return [];
  const q = new URLSearchParams(query);
  // A marketplace order is worked on in the marketplace, with the order pages of Sales; Sales may look at it.
  if (at.area === 'orders' && at.tab === 'store' && q.get('order')) {
    const o = (peekSales() || loadSales()).orders.find(x => x.id === q.get('order'));
    if (o && isMarketOrder(o)) return [{area: 'orders', tab: 'market'}, at];
  }
  // The list of orders is open to whoever may see any kind of order; it shows only those kinds.
  if (route === 'f62.orders') return areaOf('orders').tabs.map(t => ({area: 'orders', tab: t.key}));
  // Move and Check gather several stock screens: any one of them opens the page.
  if (route === 'f2.move' || route === 'f2.check') return (route === 'f2.move' ? ['putaway', 'movements', 'transfers', 'refill'] : ['counts', 'losses', 'holds']).map(tab => ({area: 'inventory', tab}));
  if (route === 'f48.time') return ['shifts', 'attendance'].map(tab => ({area: 'team', tab}));
  if (route === 'f50.work') return ['tasks', 'checklists', 'handovers'].map(tab => ({area: 'team', tab}));
  // With no tab, the marketplace opens on the first tab the person has, so any of its tabs opens the address.
  if (route === 'f64.listings' && !q.get('tab')) return areaOf('market').tabs.map(t => ({area: 'market', tab: t.key}));
  return [at];
}
const holds = (role, p) => !closedHere(p.area) && !!tabAccess(role, p.area, p.tab);
export function mayOpen(route, query = {}, name = CURRENT_USER.name) {
  const places = placesOf(route, query);
  if (!places.length) return true;
  const role = roleIdOf(name);
  return places.some(p => (ROLES.includes(role) ? holds(role, p) : p.area === 'home')) && !actionClosed(route, query, name);
}

// An address that changes something also asks for the action. Returns why it is closed: {what, actions}, or {own: true} for another person's register
// session; null when the address changes nothing or the person may do it.
export function actionClosed(route, query = {}, name = CURRENT_USER.name) {
  const q = new URLSearchParams(query), role = roleIdOf(name);
  const order = /^f62\./.test(route) && q.get('order') && (peekSales() || loadSales()).orders.find(x => x.id === q.get('order'));
  const rule = actionOf(route, !!order && isMarketOrder(order));
  if (!rule) return null;
  if (!rule[1].some(a => may(role, a))) return {what: rule[2], actions: rule[1]};
  // A cashier closes their own session; a person who reviews cash may close anyone's.
  if (/^f46\.session-clos/.test(route) && !may(role, 'cash.review')) {
    const s = (peekSales() || loadSales()).sessions.find(x => x.id === q.get('session'));
    if (s && s.openedBy !== name) return {own: true, by: s.openedBy};
  }
  return null;
}
export const rolesWho = actions => team().roles.filter(r => actions.some(a => may(r.id, a))).map(r => r.name);

// The person does one of these actions, or may ask for it (components/role-table.js ACTIONS).
export const acts = (...actions) => { const role = roleIdOf(); return actions.some(a => may(role, a)); };
// Private information (section 7 of the plan): the table says which roles see each kind. The marketplace manager sees cost on offers only (Q3).
export const sees = info => knows(roleIdOf(), info);
export const seesCost = (onOffers = false) => sees('cost') && (onOffers || roleIdOf() !== 'marketer');
// A customer's address for a role that does not work with the customer: the area only, never the street.
export const addressText = address => (sees('customerContact') ? address || '' : String(address || '').split(',').slice(1).join(',').trim() || 'Not shown to your role');
// What a page asks about the signed-in person: does this person sell, work marketplace orders, run the marketplace, open Finance.
const HAS = {
  sales: role => may(role, 'sale.sell') === 'work',
  orders: role => may(role, 'market.pickup') === 'work',
  market: role => may(role, 'market.manage') === 'work',
  finance: role => tabsFor(role, 'finance').length > 0,
};
const HAS_AREA = {sales: 'sales', orders: 'market', market: 'market', finance: 'finance'};
export const has = (what, name = CURRENT_USER.name) => !closedHere(HAS_AREA[what]) && HAS[what](roleIdOf(name));
export const firstTab = (area, name = CURRENT_USER.name) => (tabsFor(roleIdOf(name), area)[0] || {}).key || '';
export const rolesWith = places => team().roles.filter(r => ROLES.includes(r.id) && places.some(p => tabAccess(r.id, p.area, p.tab))).map(r => r.name);

// ---------- the side menu and the phone bar ----------
// Each destination of the registry, its area in the table, and the addresses it may land on, in order. A role lands on the first it may open.
// The driver's menu is their own: no Home, their deliveries and the cash they hold.
export const DESTINATION = {
  Dashboard: ['home', ['f11.dashboard']], Sales: ['sales', ['f42.sales-list']], Customers: ['customers', ['f61.customers']], Orders: ['orders', ['f62.orders']], Marketplace: ['market', ['f64.listings']],
  Delivery: ['delivery', ['f68.assign', 'f68.road', 'f68.office', 'f68.drivers', 'f68.cash', 'f68.mine']],
  'My cash': ['delivery', ['f68.mycash']],
  Products: ['products', ['f12.browse-products']], Inventory: ['inventory', ['f2.view-inventory']],
  Purchasing: ['purchasing', ['f31.purchasing-home', 'f32.deliveries', 'f33.returns-home', 'f30.reorder-home', 'f29.suppliers-home']],
  Finance: ['finance', ['f55.bills']], Analytics: ['analytics', ['f10.analytics-outcomes', 'f52.queues', 'f59.reports-list']],
  Team: ['team', ['f25.team-home', 'f48.shifts-week']], Settings: ['settings', ['f16.settings-home']], 'Plan and fees': ['plan', ['f65.subscription']],
};
// Only the Owner and the Store manager run the team; for everyone else it is their own work.
export const ownWorkOnly = (name = CURRENT_USER.name) => !tabAccess(roleIdOf(name) || 'driver', 'team', 'members');
// The destinations the person may open, each with the name the menu shows and where it leads.
export function menuOf(destinations, name = CURRENT_USER.name) {
  const driver = roleIdOf(name) === 'driver', onCash = typeof location !== 'undefined' && new URLSearchParams(location.search).get('state') === 'f68.mycash';
  const listed = !driver ? destinations : destinations.filter(x => x.label !== 'Dashboard')
    .flatMap(x => (x.label === 'Delivery' ? [{...x, active: x.active && !onCash}, {label: 'My cash', landing: 'f68.mycash', active: onCash}] : [x]));
  return listed.map(x => {
    const [area, landings] = DESTINATION[x.label] || [];
    if (!area || closedHere(area)) return null;
    const landing = landings.find(r => mayOpen(r, {}, name));
    if (!landing) return null;
    const shown = x.label === 'Dashboard' ? 'Home' : x.label === 'Team' && ownWorkOnly(name) ? 'My work' : driver && x.label === 'Delivery' ? 'Deliveries' : x.label;
    return {...x, shown, landing: x.landing ? landing : null};
  }).filter(Boolean);
}
// The phone bar: the first four places the role has, in this order, then More.
const BAR = ['Dashboard', 'Sales', 'Orders', 'Inventory', 'Marketplace', 'Delivery', 'My cash', 'Purchasing', 'Products', 'Finance', 'Team', 'Customers', 'Analytics', 'Settings'];
const SHORT = {Dashboard: 'Home', Inventory: 'Stock', Marketplace: 'Market', Finance: 'Money'};
export function barOf(items, name = CURRENT_USER.name) {
  // Someone whose only buying work is receiving sees it by that name.
  const buying = tabsFor(roleIdOf(name) || 'driver', 'purchasing').map(t => t.key).join();
  return BAR.map(label => items.find(x => x.label === label)).filter(x => x && x.landing).slice(0, 4)
    .map(x => ({...x, short: x.label === 'Purchasing' ? (buying === 'deliveries' ? 'Incoming' : 'Buy') : SHORT[x.label] || x.shown}));
}

// After a page is drawn, what leads somewhere closed is taken away: a text link stays as plain text, a number card stays without its link, and a
// button goes. A menu left with nothing in it goes with its three dots.
export function closeLinks(root) {
  if (!root) return;
  for (const el of root.querySelectorAll('[data-route-to]:not(.nav a)')) {
    if (mayOpen(el.dataset.routeTo, el.dataset.query || '')) continue;
    if (el.tagName === 'A' && !el.classList.contains('btn')) {
      const plain = document.createElement(el.classList.contains('card') ? 'div' : 'span');
      plain.className = el.className.replace(/\b(card-link|link-action|mk-link)\b/g, '').trim();
      plain.innerHTML = el.innerHTML;
      el.replaceWith(plain);
    } else {
      const menu = el.closest('.more-pop');
      el.remove();
      if (menu && !menu.children.length) menu.closest('.more')?.remove();
    }
  }
}
