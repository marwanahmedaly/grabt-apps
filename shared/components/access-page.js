// The page shown for an address the signed-in role may not open: why, who may, and where to go instead.
import {shellHtml, bindShell, goPlace} from './shell.js';
import {esc, button, emptyBlock} from './ui.js';
import {loadJson} from './data.js';
import {loadTeam, memberByName, roleName, CURRENT_USER} from './team-data.js';
import {placesOf, rolesWith, closedHere, firstTab, mayOpen, actionClosed, rolesWho, acts, DESTINATION} from './access.js';
import {areaOf, tabAccess} from './role-table.js';
import {MAIN, hereName} from './place.js';
import {placeName} from './org-data.js';

export async function closedPage(route, query) {
  const cat = await loadJson('catalog.json'), T = loadTeam(), me = memberByName(T, CURRENT_USER.name);
  const places = placesOf(route, query), at = places[0], area = areaOf(at.area), label = area.label;
  const content = (title, text, action) => `<div class="list-page"><div class="page-head"><div><h1>${esc(label)}</h1><p>${esc(hereName())} · 18 Oct 2026</p></div></div>${emptyBlock({title, text, action})}</div>`;
  const draw = html => {
    document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + cat.branch, user: CURRENT_USER.role, who: CURRENT_USER.name, content: html});
    bindShell();
    document.body.dataset.closed = 'true';
    document.body.dataset.ready = 'true';
  };
  if (closedHere(at.area)) {
    draw(content(`${label} is not used at a warehouse`, `${hereName()} stores stock and sells at its trade desk. Choose a branch to work with ${label.toLowerCase()}.`,
      button({label: `Go to ${placeName(MAIN)}`, variant: 'primary', id: 'go-branch'})));
    document.getElementById('go-branch').addEventListener('click', () => goPlace(MAIN));
    return;
  }
  // A role that has the tab but not this action is told so.
  const act = actionClosed(route, query);
  if (act && places.some(p => tabAccess(me ? me.role : '', p.area, p.tab))) {
    const tab = area.tabs.find(t => t.key === at.tab);
    const words = act.own ? [`This is ${act.by}’s session`, `A cashier closes their own session. ${act.by}, or a person who reviews cash (${rolesWho(['cash.review']).join(', ')}), closes this one.`]
      : [`${act.what} is not part of your role`, `${CURRENT_USER.name} is signed in as ${me ? roleName(T, me) : CURRENT_USER.role}. This is open to: ${rolesWho(act.actions).join(', ')}. Use Switch person to sign in as one of them, or ask the owner.`];
    const to = at.area === 'orders' ? {route: 'f62.orders'} : at.area === 'market' ? {route: 'f64.listings', query: {tab: at.tab}} : {route: {registers: 'f43.registers-home', orders: 'f62.orders', settlements: 'f58.settlements', offers: 'f8.open-active'}[at.tab] || LANDING(at.area)};
    draw(content(words[0], words[1], `<div class="btn-row">${button({label: 'Back to Home', variant: 'secondary', route: 'f11.dashboard'})}${to.route && tab && mayOpen(to.route, to.query) ? button({label: `Open ${tab.label}`, variant: 'primary', route: to.route, query: to.query}) : ''}</div>`));
    return;
  }
  // A role with part of the area is told which part is closed, and offered the part it has.
  const mine = area.tabs.find(t => t.key === firstTab(at.area));
  const part = (area.tabs.find(t => t.key === at.tab) || {}).label || label;
  const ordersOnly = at.area === 'market' && mine?.key === 'orders';
  const what = mine && area.tabs.length > 1 ? part : label;
  const title = ordersOnly ? 'Your role handles marketplace orders only' : `Your role cannot open ${what}`;
  const text = `${CURRENT_USER.name} is signed in as ${me ? roleName(T, me) : CURRENT_USER.role}. ${ordersOnly ? 'The rest of the marketplace' : what} is open to: ${rolesWith(places).join(', ')}. Use Switch person to sign in as one of them, or ask the owner.`;
  const other = mine && (at.area === 'market' ? {route: 'f64.listings', query: {tab: mine.key}} : {route: LANDING(at.area)});
  const actions = `<div class="btn-row">${button({label: 'Back to Home', variant: 'secondary', route: 'f11.dashboard'})}${other && other.route && mayOpen(other.route, other.query) ? button({label: `Open ${mine.label}`, variant: 'primary', route: other.route, query: other.query}) : ''}</div>`;
  draw(content(title, text, actions));
}
// The first address of the area the person may open.
const LANDING = area => (Object.values(DESTINATION).find(d => d[0] === area)?.[1] || []).find(r => mayOpen(r));

