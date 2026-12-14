// App shell: sidebar, top line and, on phones, the bottom bar whose More button opens the menu. Built once per page.
// The sidebar comes from the navigation block in flows.json (see navigationFor in app.js).
import {esc} from './ui.js';
import {icon, NAV_ICON} from './icons.js';
import {navigationFor, currentParams, routeUrl} from './app.js';
import {icon as lineIcon} from '../system/icons.js';
import {HERE, setPlace, placesFor, isWarehouse} from './place.js';
import {mountScenarioPanel} from './scenarios.js';
import {CURRENT_USER, DEFAULT_USER, actorActive, setActor} from './demo-data.js';
import {unreadCount} from './notifications-data.js';
import {loadTeam, activeMembers, roleName, roleOf, memberByName} from './team-data.js';
import {menuOf, barOf, mayOpen} from './access.js';
import {loadOrg, branchOf} from './org-data.js';
import {mountSearch} from './search.js';
import {bindParts, photo} from './retail-parts.js';
import {placeLogo} from './place-logo.js';
import {stripHtml, bindStrip} from './inside.js';

// The eleven sidebar destinations in the Figma frames (fallback order when the registry is not loaded).
export const DESTINATIONS = [
  'Dashboard', 'Products', 'Inventory', 'Purchasing', 'Sales', 'Team',
  'Orders', 'Customers', 'Marketplace', 'Delivery', 'Analytics', 'Settings', 'Plan and fees',
];

const LOGO = new URL('../assets/grabt-logo.png', import.meta.url).href;

// route: the current route, used to highlight its destination. user: the role. who: the person's name (defaults to the role).
// crumb: kept in the page for screen text; the new look does not show it (the page title and the menu already say where you are).
// demoBadge: false hides the "Demo data" note. topbarInset: no longer changes the layout.
// The person at the foot of the menu. Pressing it opens "Switch person": every active member with the role, the current one marked, a link to what
// the role may do, and the demo tools (scenarios), which are not part of the product.
function actorHtml(person, role) {
  const T = loadTeam(), me = memberByName(T, CURRENT_USER.name), people = activeMembers(T);
  const items = people.map(m => `<button class="actor-item" type="button" role="option" aria-selected="${me && m.id === me.id}" data-actor="${esc(m.id)}"><span class="actor-name">${esc(m.name)}</span><span class="actor-role">${esc(roleName(T, m))}</span></button>`).join('');
  const r = me && roleOf(T, me.role);
  const about = r && mayOpen('f26.role-detail', {r: r.id});
  return `<div class="actor"><button class="actor-btn who" id="actor-btn" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="actor-menu" aria-label="${esc(person)}${person !== role ? ', ' + esc(role) : ''}. Switch person">` +
    `<span class="who-mark" aria-hidden="true">${esc(initials(person))}</span><span><strong>${esc(person)}</strong>${person !== role ? `<small>${esc(role)}</small>` : ''}</span></button>` +
    `<div class="actor-menu" id="actor-menu" hidden><p class="actor-title">Switch person</p><p class="actor-help">Each role has its own permissions. Choose a person to see the app as they see it.</p><div class="actor-list" role="listbox" aria-label="People">${items}</div>` +
    (about ? `<a class="actor-link" href="#" data-route-to="f26.role-detail" data-query="r=${esc(r.id)}">What can a ${esc(r.name)} do?</a>` : '') +
    `<div class="actor-demo"><p class="actor-help">Demo data. Nothing here is a real shop.</p><button class="scenario-trigger" id="scenario-trigger" type="button" aria-haspopup="dialog" data-dialog-open="scenario-dialog">Scenarios</button></div></div></div>`;
}
// The sidebar is grouped by the job a retailer does, the way ERPs group their apps: stock, buying, selling, money, the organisation.
// Each destination keeps its own route; only the order and the headings are decided here.
const NAV_GROUPS = [
  {title: '', labels: ['Dashboard']},
  {title: 'Sell', labels: ['Sales', 'Orders', 'Customers', 'Marketplace', 'Delivery', 'My cash']},
  {title: 'Stock', labels: ['Products', 'Inventory', 'Purchasing']},
  {title: 'Money', labels: ['Finance', 'Analytics']},
  {title: 'Organisation', labels: ['Team', 'Settings', 'Plan and fees']},
];
function groupedLinks(items, one, ownWork) {
  const used = new Set();
  const groups = ownWork ? NAV_GROUPS.map(g => (g.labels.includes('Team') ? {...g, labels: ['Team', 'Settings', 'Plan and fees']} : g)) : NAV_GROUPS;
  const out = groups.map(g => {
    const mine = g.labels.map(l => items.find(x => x.label === l)).filter(Boolean);
    mine.forEach(x => used.add(x.label));
    return mine.length ? `<div class="nav-group" role="group"${g.title ? ` aria-label="${esc(g.title)}"` : ''}>${g.title ? `<p class="nav-title" aria-hidden="true">${esc(g.title)}</p>` : ''}${mine.map(one).join('')}</div>` : '';
  }).join('');
  const rest = items.filter(x => !used.has(x.label));
  return out + (rest.length ? `<div class="nav-group" role="group">${rest.map(one).join('')}</div>` : '');
}
// The phone's bottom bar: the first four places the role has, and More for the rest (components/access.js).
function tabbarHtml(items) {
  const links = barOf(items).map(x => `<a href="#" data-route-to="${esc(x.landing)}" data-dest="${esc(x.label)}"${x.active ? ' aria-current="page"' : ''}>${icon(x.short === 'My work' ? NAV_ICON.Team : NAV_ICON[x.label])}<span>${esc(x.short)}</span></a>`).join('');
  return `<nav class="tabbar" aria-label="Quick">${links}<button class="menu-btn" type="button" aria-expanded="false" aria-controls="sidebar">${icon('menu')}<span>More</span></button></nav>`;
}
// The branch menu (design system): the branches and warehouses the signed-in person works in, the chosen one ticked. Every screen shows the
// chosen place's records.
const myPlaces = () => placesFor(memberByName(loadTeam(), CURRENT_USER.name));
const whereOf = b => `${b.city}${b.kind === 'Warehouse' ? ' · warehouse' : ''}`;
function branchHtml() {
  const here = branchOf(loadOrg(), HERE);
  if (!here) return '';
  const items = myPlaces().map(b => `<button type="button" role="menuitemradio" aria-checked="${b.id === HERE}" tabindex="-1" data-place="${esc(b.id)}">${photo(placeLogo(b))}<span class="place-words"><strong>${esc(b.name)}</strong><small>${esc(whereOf(b))}</small></span>${b.id === HERE ? lineIcon('check') : ''}</button>`).join('');
  const manage = mayOpen('f23.locations-home') ? `<button type="button" role="menuitem" tabindex="-1" class="is-foot" data-route-to="f23.locations-home">${lineIcon('settings')}<span>Manage branches</span></button>` : '';
  return `<div class="more is-branch"><button type="button" class="branch-btn" id="branch" data-menu aria-haspopup="menu" aria-expanded="false" aria-label="Branch: ${esc(here.name)}">${placeLogo(here) ? photo(placeLogo(here), 'is-pick') : lineIcon('building')}<span>${esc(here.name)}</span>${lineIcon('down')}</button>` +
    `<div class="more-pop" role="menu" aria-labelledby="branch" hidden>${items}${manage}</div></div>`;
}
// Choosing a place opens the list of the area the person is in: a record of the old place may not exist in the new one. A warehouse has no
// marketplace or delivery, so from those it opens Home.
export function goPlace(id) {
  if (!setPlace(id)) return;
  const nav = navigationFor(currentParams().get('state'));
  const on = nav && menuOf(nav.destinations).find(x => x.active);
  const shut = on && isWarehouse(id) && ['Marketplace', 'Delivery'].includes(on.label);
  location.assign(routeUrl((on && !shut && on.landing) || 'f11.dashboard'));
}
// How many things wait for the signed-in person in an area: the same rows as Home's "Needs you" list.
const COUNTED = {'Orders': 'Orders', 'Delivery': 'Delivery', 'Sales': 'Sales', 'Marketplace': 'Marketplace', 'Inventory': 'Stock', 'Purchasing': 'Buy'};
async function showCounts() {
  try {
    const {inboxOf} = await import('./inbox-data.js');
    const {rows} = await inboxOf();
    document.querySelectorAll('.nav-count[data-count]').forEach(el => {
      const n = rows.filter(r => r.module === COUNTED[el.dataset.count]).reduce((sum, r) => sum + r.count, 0);
      el.hidden = !n;
      el.innerHTML = n ? `${n}<span class="sr-only"> waiting</span>` : '';
    });
  } catch (e) { console.error(e); }
}
const initials = name => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w.charAt(0).toUpperCase()).join('');
export function shellHtml({route = null, crumb, user, who = user, content = '', demoBadge = true, topbarInset = false}) {
  // A person who does not work in the chosen place (after Switch person) is taken to the first of theirs.
  const mine = myPlaces();
  if (mine.length && !mine.some(b => b.id === HERE) && setPlace(mine[0].id)) location.reload();
  if (actorActive()) { user = CURRENT_USER.role; who = CURRENT_USER.name; }
  // A page that names only the generic role shows the signed-in person.
  const generic = who === 'Manager' || who === CURRENT_USER.role;
  const person = generic ? CURRENT_USER.name : who, role = generic ? CURRENT_USER.role : user;
  let bellCount = 0;
  try { bellCount = unreadCount(); } catch (e) { bellCount = 0; }
  const nav = navigationFor(route);
  // The side menu lists only the areas the signed-in role may open.
  const items = menuOf(nav ? nav.destinations : DESTINATIONS.map(label => ({label, landing: null, active: false})));
  // For someone who only has their own work, it sits just above Settings.
  const ownWork = items.some(x => x.shown === 'My work');
  const one = x => {
    // The first place is called Home in the menu (approved look); the area keeps its name in the registry and the roles.
    const body = `<span class="ico" aria-hidden="true">${icon(NAV_ICON[x.label])}</span>${esc(x.shown)}${COUNTED[x.label] ? `<small class="nav-count" data-count="${esc(x.label)}" hidden></small>` : ''}`;
    if (x.landing) {
      return `<a href="#" data-route-to="${esc(x.landing)}" data-dest="${esc(x.label)}"${x.active ? ' aria-current="page"' : ''}>${body}</a>`;
    }
    // No built screen yet: visible, but not a link.
    return `<span class="nav-item is-disabled" aria-disabled="true">${body}</span>`;
  };
  const links = groupedLinks(items, one, ownWork);
  return frameHtml({links, end: actorHtml(person, role), crumb, content, topbarInset, tabbar: tabbarHtml(items), strip: stripHtml(),
    top: `${branchHtml()}
      <span class="grow"></span>
      <div class="find" id="find"></div>
      <a class="bell" href="#" data-route-to="f17.inbox" aria-label="${bellCount ? `Notifications, ${bellCount} unread` : 'Notifications'}">${icon('bell')}${bellCount ? `<span class="bell-badge" aria-hidden="true">${bellCount > 9 ? '9+' : bellCount}</span>` : ''}</a>
      <span class="avatar" aria-hidden="true">${esc(String(user).charAt(0))}</span>
      <span class="user-name">${esc(user)}</span>`});
}
// The frame every app of the design system uses (this retailer app and the Brain): the side menu, the top line, the page and the phone bar.
export function frameHtml({links, end, top, content = '', tabbar, crumb = '', topbarInset = false, strip = ''}) {
  return `<div class="shell" id="shell" data-menu="">
  <aside class="sidebar" id="sidebar">
    <div class="brand"><div class="logo-frame"><img src="${LOGO}" alt="Grabt"></div></div>
    <nav class="nav" aria-label="Main">${links}</nav>
    <div class="sidebar-end">
      ${end}
    </div>
  </aside>
  <div class="content">
    ${strip}<header class="topbar${topbarInset ? ' is-units-inset' : ''}">
      <div class="brand-mobile"><div class="logo-frame"><img src="${LOGO}" alt="Grabt"></div></div>
      <span class="crumb">${esc(crumb)}</span>
      ${top}
    </header>
    <main class="main" id="main"><div id="toast-slot"></div>${content}</main>
  </div>
  ${tabbar}
</div>`;
}

// More: opens the sidebar on phones. Escape and outside click close it and return focus to the More
// button. Choosing a destination closes it. Call once after the shell is in the page.
// What every frame does: the parts of the design system, the current tab kept in view, and More on a phone.
export function bindFrame() {
  bindParts(); // the three dots, charts and uploads of the design system, on every page
  keepTabInView();
  const shell = document.getElementById('shell');
  // Looked up in the page, not in the shell: a screen whose own markup closes one tag too many leaves the bar outside it.
  const btn = document.querySelector('.menu-btn');
  const sidebar = shell.querySelector('#sidebar');
  const setOpen = open => {
    shell.dataset.menu = open ? 'open' : '';
    btn.setAttribute('aria-expanded', String(open));
  };
  btn.addEventListener('click', () => setOpen(shell.dataset.menu !== 'open'));
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && shell.dataset.menu === 'open') {
      setOpen(false);
      btn.focus();
    }
  });
  document.addEventListener('click', e => {
    if (shell.dataset.menu === 'open' && !sidebar.contains(e.target) && !btn.contains(e.target)) setOpen(false);
  });
  shell.querySelectorAll('.nav [data-route-to]').forEach(a => a.addEventListener('click', () => setOpen(false)));
}
export function bindShell() {
  bindFrame();
  bindStrip();
  const shell = document.getElementById('shell');
  mountScenarioPanel();
  bindActor(shell);
  shell.querySelector('.topbar').addEventListener('click', e => {
    const item = e.target.closest('[data-place]');
    if (item && item.dataset.place !== HERE) goPlace(item.dataset.place);
  });
  mountSearch(document.getElementById('find'));
  showCounts();
  // A page can host several flows (the offers page holds several Marketplace flows; Insights and Settings share one too). The sidebar is built once, so
  // on every route change the active item is moved to the destination of the flow now showing.
  window.addEventListener('grabt:state', () => {
    showCounts();
    const nav = navigationFor(currentParams().get('state'));
    if (!nav) return;
    // Asked of the menu itself: the driver's "My cash" is an entry of its own inside the Delivery area.
    const on = menuOf(nav.destinations).find(x => x.active);
    document.querySelectorAll('.nav a[data-route-to], .tabbar a[data-route-to]').forEach(a => {
      if (on && a.dataset.dest === on.label) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  });
}

// On a phone the tabs slide sideways: the current one is brought into view when the tabs are drawn.
function keepTabInView() {
  const main = document.getElementById('main');
  if (!main) return;
  const show = () => main.querySelectorAll('.tablist:not(.is-filter)').forEach(list => {
    const on = list.querySelector('[aria-current="page"], [aria-selected="true"]');
    if (!on || list.dataset.shown === on.textContent || list.scrollWidth <= list.clientWidth) return;
    list.dataset.shown = on.textContent;
    const a = on.getBoundingClientRect(), b = list.getBoundingClientRect();
    if (a.left < b.left || a.right > b.right) list.scrollLeft += a.left - b.left - (b.width - a.width) / 2;
  });
  new MutationObserver(show).observe(main, {childList: true, subtree: true});
  show();
}

export function bindActor(shell, choose = null) {
  const btn = shell.querySelector('#actor-btn'), menu = shell.querySelector('#actor-menu');
  if (!btn || !menu) return;
  const close = () => { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); };
  const open = () => {
    const r = btn.getBoundingClientRect();
    menu.hidden = false; btn.setAttribute('aria-expanded', 'true');
    const w = Math.min(320, window.innerWidth - 32);
    menu.style.width = w + 'px';
    menu.style.left = Math.max(16, Math.min(r.left, window.innerWidth - w - 16)) + 'px';
    menu.style.bottom = (window.innerHeight - r.top + 8) + 'px';
    const cur = menu.querySelector('[aria-selected="true"]') || menu.querySelector('.actor-item');
    if (cur) cur.focus();
  };
  btn.addEventListener('click', () => (menu.hidden ? open() : close()));
  menu.addEventListener('click', e => {
    const item = e.target.closest('.actor-item');
    if (item && choose) { close(); choose(item.dataset.actor); }
    else if (item) {
      const T = loadTeam(), m = T.members.find(x => x.id === item.dataset.actor);
      // Switching person always opens that role's Home, never the page the person before was on.
      if (m) { setActor(m.name === DEFAULT_USER.name ? null : {name: m.name, role: roleName(T, m)}); location.assign(routeUrl('f11.dashboard')); }
    } else if (e.target.closest('.actor-link, .scenario-trigger')) close();
  });
  document.addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target) && !btn.contains(e.target)) close(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !menu.hidden) { close(); btn.focus(); }
    if (menu.hidden || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    const items = [...menu.querySelectorAll('.actor-item')], i = items.indexOf(document.activeElement);
    e.preventDefault();
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  });
}

// Keeps the bell's unread count current when something changes on the page without the shell being drawn again (marking a notification read).
export function refreshBell() {
  const bell = document.querySelector('a.bell');
  if (!bell) return;
  let n = 0;
  try { n = unreadCount(); } catch (e) { n = 0; }
  bell.setAttribute('aria-label', n ? `Notifications, ${n} unread` : 'Notifications');
  let b = bell.querySelector('.bell-badge');
  if (!n) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('span'); b.className = 'bell-badge'; b.setAttribute('aria-hidden', 'true'); bell.appendChild(b); }
  b.textContent = n > 9 ? '9+' : String(n);
}
