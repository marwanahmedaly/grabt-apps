// The frame and the shared page shapes of the Brain. The frame is the retailer app's own (components/shell.js) with Grabt's menu, a country
// menu where the app has its branch menu, and Grabt's people. Every page is built from the retailer app's parts (design system).
import {frameHtml, bindFrame, bindActor} from '../../components/shell.js';
import {mountSearch} from '../../components/search.js';
import {icon, NAV_ICON} from '../../components/icons.js';
import {icon as lineIcon} from '../../system/icons.js';
import {esc, button, linkTabs, notice, emptyBlock} from '../../components/ui.js';
import {pageHead, moreMenu, ask} from '../../components/retail-parts.js';
import {filterBar, shownRows, pagedTable, noMatch} from '../../components/list-parts.js';
import * as B from '../../components/brain-data.js';

/* ---------- the menu ---------- */
export const PLACES = {
  home: ['Home', 'b.home', 'Dashboard'], stores: ['Stores', 'b.stores', 'Branches'], requests: ['Requests', 'b.requests', 'Plan and fees'],
  market: ['Marketplace', 'b.market', 'Marketplace'], delivery: ['Delivery', 'b.delivery', 'Delivery'], shoppers: ['Shoppers', 'b.shoppers', 'Sales'],
  money: ['Money', 'b.money', 'Finance'], ads: ['Ads', 'b.ads', 'Products'], analytics: ['Analytics', 'b.analytics', 'Analytics'],
  team: ['Team', 'b.team', 'Team'], messages: ['Messages', 'b.messages', 'bell'], settings: ['Settings', 'b.settings', 'Settings'], activity: ['Activity', 'b.activity', 'Inventory'],
};
const GROUPS = [['', ['home']], ['Clients', ['stores', 'requests']], ['Market', ['market', 'delivery', 'shoppers']], ['Money', ['money', 'ads', 'analytics']], ['Grabt', ['team', 'messages', 'settings', 'activity']]];
const BAR = ['home', 'stores', 'money', 'delivery', 'requests', 'market', 'shoppers', 'ads', 'analytics', 'messages', 'activity'];

// What waits in each area, the same things Home lists.
export function waiting() {
  const D = B.load(), inScope = id => B.here(B.storeOf(id).country);
  return {
    requests: B.allMessages().filter(m => m.status === 'new').length + B.chatsToAnswer() + D.demos.filter(d => d.status === 'new' && B.here(d.country)).length + D.applications.filter(a => a.status === 'new').length,
    money: B.payouts().filter(p => ['approve', 'failed'].includes(p.status)).length,
    delivery: B.grabtOrders().filter(o => o.status === 'toassign' || o.status === 'failed' || o.late).length,
    shoppers: B.complaints().filter(c => c.status === 'new' && inScope(c.storeId)).length,
    market: B.listings().filter(l => l.flag && inScope(l.store)).length,
  };
}

const link = (key, current, counts) => {
  const [label, route, nav] = PLACES[key];
  return `<a href="#" data-route-to="${route}" data-dest="${key}"${key === current ? ' aria-current="page"' : ''}><span class="ico" aria-hidden="true">${icon(NAV_ICON[nav] || nav)}</span>${label}` +
    `<small class="nav-count" data-count="${key}"${counts[key] ? '' : ' hidden'}>${counts[key] ? `${counts[key]}<span class="sr-only"> waiting</span>` : ''}</small></a>`;
};
const initials = name => name.split(/\s+/).slice(0, 2).map(w => w.charAt(0)).join('');

function personHtml() {
  const who = B.me(), role = B.ROLES[who.role].name;
  const people = B.load().team.filter(t => t.status === 'active').map(t => `<button class="actor-item" type="button" role="option" aria-selected="${t.id === who.id}" data-actor="${t.id}"><span class="actor-name">${esc(t.name)}</span><span class="actor-role">${esc(B.ROLES[t.role].name)}</span></button>`).join('');
  return `<div class="actor"><button class="actor-btn who" id="actor-btn" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="actor-menu" aria-label="${esc(who.name)}, ${role}. Switch person">` +
    `<span class="who-mark" aria-hidden="true">${esc(initials(who.name))}</span><span><strong>${esc(who.name)}</strong><small>${role}</small></span></button>` +
    `<div class="actor-menu" id="actor-menu" hidden><p class="actor-title">Switch person</p><p class="actor-help">Each role has its own pages and rights.</p><div class="actor-list" role="listbox" aria-label="People">${people}</div>` +
    `<div class="actor-demo"><p class="actor-help">Demo data. Nothing here is a real business.</p><button class="scenario-trigger" type="button" data-reset>Start the sample again</button></div></div></div>`;
}
// The chosen country's flag; the pin for all countries.
const flags = id => (id === 'all' ? lineIcon('pin') : `<span class="flags" aria-hidden="true"><img src="${new URL(`../../assets/flag-${id.toLowerCase()}.svg`, import.meta.url).href}" alt=""></span>`);
function countryHtml() {
  const now = B.country(), list = [['all', 'All countries', 'Saudi Arabia and Egypt'], ['SA', 'Saudi Arabia', 'SAR'], ['EG', 'Egypt', 'EGP']];
  const name = list.find(x => x[0] === now)[1];
  return `<div class="more is-branch"><button type="button" class="branch-btn" id="country" data-menu aria-haspopup="menu" aria-expanded="false" aria-label="Country: ${name}">${flags(now)}<span>${name}</span>${lineIcon('down')}</button>` +
    `<div class="more-pop" role="menu" aria-labelledby="country" hidden>${list.map(([id, title, sub]) => `<button type="button" role="menuitemradio" aria-checked="${id === now}" tabindex="-1" data-country="${id}">${flags(id)}<span class="place-words"><strong>${title}</strong><small>${sub}</small></span>${id === now ? lineIcon('check') : ''}</button>`).join('')}</div></div>`;
}

// What "Find anything" looks through.
async function records() {
  const D = B.load(), out = [], mine = B.areas();
  const add = (area, kind, title, sub, route, query, more = '') => { if (mine.includes(area)) out.push({kind, title, sub, route, query, text: `${title} ${sub} ${more}`.toLowerCase()}); };
  B.allStores().forEach(s => add('stores', 'Store', s.name, `${s.city} · ${s.type}`, 'b.store', {id: s.id}, `${s.id} ${s.owner} ${s.email}`));
  D.orders.forEach(o => add(mine.includes('delivery') ? 'delivery' : 'market', 'Order', o.id, B.nameOfStore(o.store), 'b.order', {id: o.id}));
  D.shoppers.forEach(c => add('shoppers', 'Shopper', c.name, c.city, 'b.shopper', {id: c.id}, c.id));
  B.payouts().forEach(p => add('money', 'Payout', p.id, B.nameOfStore(p.store), 'b.payout', {id: p.id}));
  D.drivers.forEach(d => add('delivery', 'Driver', d.name, d.city, 'b.driver', {id: d.id}, d.id));
  return out;
}

export function buildFrame(current) {
  const mine = B.areas(), counts = waiting(), have = list => list.filter(k => mine.includes(k));
  const links = GROUPS.map(([title, keys]) => (have(keys).length ? `<div class="nav-group" role="group"${title ? ` aria-label="${title}"` : ''}>${title ? `<p class="nav-title" aria-hidden="true">${title}</p>` : ''}${have(keys).map(k => link(k, current, counts)).join('')}</div>` : '')).join('');
  const bar = have(BAR).slice(0, 4).map(k => `<a href="#" data-route-to="${PLACES[k][1]}" data-dest="${k}"${k === current ? ' aria-current="page"' : ''}>${icon(NAV_ICON[PLACES[k][2]] || PLACES[k][2])}<span>${PLACES[k][0]}</span></a>`).join('');
  document.getElementById('app').innerHTML = frameHtml({links, end: personHtml(), content: '<div id="content"></div>', crumb: 'Grabt',
    top: `${countryHtml()}<span class="grow"></span><div class="find" id="find"></div>`,
    tabbar: `<nav class="tabbar" aria-label="Quick">${bar}<button class="menu-btn" type="button" aria-expanded="false" aria-controls="sidebar">${icon('menu')}<span>More</span></button></nav>`});
  bindFrame();
  const shell = document.getElementById('shell');
  bindActor(shell, id => { B.setMe(id); location.assign('brain.html?state=b.home'); });
  mountSearch(document.getElementById('find'), {source: records, label: 'Find a store, order, shopper, payout or driver'});
  shell.addEventListener('click', e => {
    const place = e.target.closest('[data-country]');
    if (place && place.dataset.country !== B.country()) { B.setCountry(place.dataset.country); location.reload(); }
    if (e.target.closest('[data-reset]')) { B.reset(); location.assign('brain.html?state=b.home'); }
  });
}
export function markMenu(current) {
  const counts = waiting();
  document.querySelectorAll('.nav a[data-dest], .tabbar a[data-dest]').forEach(a => { if (a.dataset.dest === current) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  document.querySelectorAll('.nav-count[data-count]').forEach(el => { const n = counts[el.dataset.count]; el.hidden = !n; el.innerHTML = n ? `${n}<span class="sr-only"> waiting</span>` : ''; });
}

/* ---------- page shapes ---------- */
export const today = () => B.day(B.TODAY_ISO);
export const scopeText = () => (B.country() === 'all' ? 'All countries' : B.COUNTRIES[B.country()].name);
// The head of a section: title, line, at most one orange button and the three dots.
export const head = (title, {main = '', menu = [], lead = `${scopeText()} · ${today()}`} = {}) =>
  pageHead({title, lead, mainHtml: main, menuHtml: moreMenu('page-more', `${title} actions`, [...menu, {label: 'Print this page', icon: 'printer', print: true}])});
// tabs: [[key, label, count]]
export const tabRow = (label, route, list, active, extra = {}) => `<div id="sections">${linkTabs({label, active, items: list.map(([key, text, badge]) => ({key, label: text, route, query: {...extra, tab: key}, badge: badge || 0}))})}</div>`;
// The one list: search, filters that start on all, the table at the full width and its pages. filters: [{id, label, all, options}]
export function listOf({params, route, query = {}, label, search, filters = [], cols, rows, noun, empty}) {
  const q = params.get('q') || '', picked = Object.fromEntries(filters.map(f => [f.id, params.get(f.id) || 'all']));
  const bar = filterBar({q, search, filters: filters.map(f => ({id: f.id, label: f.label, value: picked[f.id], options: [{value: 'all', label: f.all}, ...f.options.map(o => (Array.isArray(o) ? {value: o[0], label: o[1]} : {value: o, label: o}))]}))});
  return bar + pagedTable({label, cols, rows: shownRows(rows, {q, picked}), page: params.get('page'), noun, empty: rows.length ? noMatch(route, query) : empty});
}
export const section = html => `<div class="list-page">${html}</div>`;
export const nothing = (title, text, action = '') => emptyBlock({title, text, action});
export const cannot = what => notice({title: 'You can look, not change', text: `Only ${B.whoMay(what)} can do this. Use Switch person to change.`});
export const wordButton = (label, route, query = {}, more = {}) => button({label, route, query, ...more});
export const mainButton = (label, route, query = {}, lead = '') => button({label, variant: 'primary', route, query, lead});
export const textLink = (label, route, query) => `<a class="link-action" href="#" data-route-to="${route}"${query ? ` data-query="${esc(new URLSearchParams(query).toString())}"` : ''}>${esc(label)}</a>`;
// A window before an action that is final. yes: [label, route, query]
export const confirmWindow = (id, title, text, yes, {danger = false, no = 'Cancel'} = {}) => ask({id, title, text, danger, no, yes: {label: yes[0], route: yes[1], query: yes[2]}});
// A form on its own page: its address, with what it is about.
export const toForm = (f, extra = {}) => ({route: 'b.form', query: {f, ...extra}});
