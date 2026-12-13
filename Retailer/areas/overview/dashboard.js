// Home (flow 11), as the approved sample (system/look/ home): a greeting, four figures that say how they moved, then what needs a person now
// beside the week's sales. Every figure is read from the saved data of its own module. The list is one inbox (components/inbox-data.js), the
// most urgent first. Every figure, row and product opens the screen that holds it.
import {expiringName} from '../../components/alert-days.js';
import {isWarehouse, HERE} from '../../components/place.js';
import {branchScores, gradeOf} from '../../components/stock-watch.js';
import {mount} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, skeletonCard, emptyBlock, notice} from '../../components/ui.js';
import {planOf, trialEnds, dueNow, priceText, yearlyPrice, setupPending} from '../../components/settings-data.js';
import {setToast} from '../team/team-frame.js';

// A Custom business that skipped its setup sells with the Market lists until it makes its own.
const setupNotice = () => (setupPending() ? notice({title: 'Your setup is not finished', text: 'You are using the Market categories for now. Choose your own in three short steps.', tone: 'warning', action: button({label: 'Finish setup', route: 'f18.sign-up-setup-1'})}) : '');

// What the owner is told about paying for Grabt (flow 65).
function planNotice(params) {
  const p = planOf(), welcome = params.get('welcome');
  if (welcome) return '';
  const owed = dueNow(p);
  if (p.status === 'grace' && owed) return notice({title: owed.lapsed ? 'Pay to keep Grabt open' : 'Your yearly fee was not paid', text: owed.lapsed ? `Your paid time ended. Pay ${priceText(owed.amount)} by ${owed.by} to keep Grabt open.` : `${priceText(owed.amount)} was not taken. Pay by ${owed.by} to keep Grabt open.`, tone: 'danger', action: button({label: 'Pay now', route: 'f65.pay'})});
  if (p.status !== 'trial') return '';
  if (p.early) return notice({title: 'Your card is saved', text: `The yearly fee is taken on ${trialEnds().label}.`, tone: 'info', action: button({label: 'See plan', route: 'f65.subscription'})});
  return notice({title: `Your free trial ends on ${trialEnds().label}`, text: `Pay ${priceText(yearlyPrice())} a year to keep selling. Register sales carry no commission.`, tone: 'warning', action: button({label: 'Pay now', route: 'f65.pay'})});
}
import {pageHead, moreMenu, figures, panel, panelHead, change, columns, nameCell, workList} from '../../components/retail-parts.js';
import {money as sar} from '../../components/list-parts.js';
import {loadJson} from '../../components/data.js';
import {inboxOf, lineOf} from '../../components/inbox-data.js';
import {grabtNotice} from '../../components/market-tabs.js';
import {CURRENT_USER, daysUntil, expiryInfo} from '../../components/demo-data.js';
import {activeRates, loadOffers} from '../../components/offers-data.js';
import {has, mayOpen, roleIdOf, acts} from '../../components/access.js';
import {roleHome} from './role-homes.js';
import {marketOrders} from '../../components/market-data.js';
import * as F from '../../components/finance-data.js';
import {storeOrdersOpen, appOrdersOpen, needsReview, allSales} from '../../components/sales-data.js';
import {loadPricing, applyStored, catalogOf} from '../../components/pricing-data.js';
import {weekChange} from '../../components/product-facts.js';
import {moved, addDays, dayName, longDate, netBetween} from '../../components/analytics-facts.js';

const DEFAULT_ROUTE = 'f11.dashboard';
const money = c => sar(c / 100);
const n1 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

let built = false;
function buildShell(cat, route) {
  const content = '<div class="list-page home"><div id="head"></div><div id="sales"></div><div class="home-columns"><div class="panel" id="needs"></div><div class="panel" id="week"></div></div></div>';
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + cat.branch, user: CURRENT_USER.role, who: CURRENT_USER.name, content, demoBadge: true});
  bindShell();
  built = true;
}

// ---------- what needs a person ----------
const URGENCY = {danger: 0, warning: 1, info: 2};
const SHOWN = 5;
// When it matters: urgent rows say Now or Today; a row about dates says how long is left.
function whenOf(r, demo) {
  if (r.id === 'soon') {
    const left = Math.min(...demo.stock.filter(b => b.onHand > 0 && expiryInfo(b.iso, b.category).status === 'Expiring soon').map(b => daysUntil(b.iso)));
    return left === 0 ? 'Today' : left === 1 ? '1 day' : `${left} days`;
  }
  return r.tone === 'danger' ? 'Now' : r.tone === 'warning' ? 'Today' : '';
}
function inboxHtml(rows, demo) {
  if (!rows.length) return panelHead('Needs you', 'Nothing needs you right now') + '<p class="card-text">Orders, deliveries, approvals, bills and stock are all up to date. New work appears here as soon as it exists.</p>';
  const sorted = [...rows].sort((a, b) => URGENCY[a.tone] - URGENCY[b.tone]);
  const list = (some, cls = '') => workList(some.map(r => ({...r, line: lineOf(r), when: whenOf(r, demo)})), cls);
  return panelHead('Needs you', rows.length === 1 ? 'One thing' : `${rows.length} things, the most urgent first`) + list(sorted.slice(0, SHOWN)) +
    (sorted.length > SHOWN ? list(sorted.slice(SHOWN), ' is-more') + `<div class="home-foot"><button type="button" class="text-link home-all" aria-expanded="false">See all ${sorted.length}</button></div>` : '');
}

// ---------- the four figures ----------
function figureList({S, f, demo, rows, health}) {
  const TODAY = F.TODAY_ISO, now = netBetween(S, TODAY, TODAY), list = [];
  const clock = `${String(Math.floor(S.clock / 60)).padStart(2, '0')}:${String(S.clock % 60).padStart(2, '0')}`;
  const market = marketOrders(S).filter(o => o.status === 'open').length;
  // Each role sees the figures of the areas it works in.
  if (has('sales')) {
    // Against the same day last week, up to the same time.
    const before = netBetween(S, addDays(TODAY, -7), addDays(TODAY, -7), clock);
    list.push({name: 'Sales today', value: money(now), route: 'f42.sales-list', ...(before > 0 ? {move: moved(now, before), note: `than last ${dayName(TODAY)} by now`} : {note: n1(allSales(S).filter(s => s.date === TODAY).length, 'sale', 'sales')})});
    const open = storeOrdersOpen(S), late = open.filter(o => o.pickup < TODAY).length, apps = appOrdersOpen(S).length;
    list.push({name: 'Orders to prepare', value: String(open.length + market + apps), route: 'f62.orders', move: late ? change('bad', '', `${late} overdue`) : change('good', '', 'On time'), note: isWarehouse() ? 'to be collected' : `${market} from the marketplace`});
  } else if (has('orders')) {
    list.push({name: 'Marketplace orders open', value: String(market), route: 'f62.orders', query: {src: 'market'}, note: 'Placed by customers in the shop'});
  }
  if (has('finance')) {
    const a = F.accountsOf(f, S), waiting = needsReview(S), apart = waiting.reduce((n, x) => n + x.difference, 0);
    list.push({name: 'Cash on hand', value: money(a.drawer + a.safe), route: 'f66.cash',
      move: waiting.length ? change(apart < 0 ? 'bad' : 'plain', '', apart === 0 ? 'Differences' : `${money(Math.abs(apart))} ${apart < 0 ? 'short' : 'over'}`) : change('good', '', 'All counted'),
      note: waiting.length ? `at ${n1(new Set(waiting.map(x => x.register)).size, 'register', 'registers')}` : 'no differences'});
  } else if (has('sales')) {
    list.push({name: 'Registers open', value: String(S.sessions.filter(s => s.status === 'open').length), route: 'f43.registers-home', note: 'Right now'});
  }
  const rates = activeRates(demo);
  const soon = demo.stock.filter(b => b.onHand > 0 && expiryInfo(b.iso, b.category).status === 'Expiring soon');
  const onOffer = soon.filter(b => rates[b.code] !== undefined).length;
  list.push({name: expiringName(), value: n1(health.soon, 'batch', 'batches'), route: 'f2.filter-at-risk-stock',
    ...(!health.soon ? {move: change('good', '', 'None'), note: 'at risk'}
      : isWarehouse() ? {note: 'to sell or move first'}
      : {move: change(onOffer ? 'good' : 'bad', '', onOffer ? `${onOffer} on offer` : 'No offer yet'), note: onOffer ? `of ${soon.length}` : ''})});
  // A figure of an area the role does not open is not shown.
  return list.filter(x => mayOpen(x.route));
}

// How much of the near-date stock this branch saved this month (owner, 13 Dec 2026: seen on Home, not only under Analytics).
function expiryHtml() {
  const b = branchScores().find(x => x.id === HERE);
  if (!b || !mayOpen('f70.branch')) return '';
  const [now] = b.months, [tone, grade] = gradeOf(b.ratio), query = {place: b.id};
  const by = b.change === null ? '' : b.change === 0 ? 'no change' : `${b.change > 0 ? 'up' : 'down'} ${n1(Math.abs(b.change), 'point', 'points')} on last month`;
  return figures('Expiry this month', [
    {name: 'Expiry reduction ratio', value: `${b.ratio}%`, route: 'f70.branch', query, move: change(tone === 'success' ? 'good' : tone === 'danger' ? 'bad' : 'plain', '', grade), note: by},
    {name: 'Saved by selling or returning', value: money(now.saved), route: 'f70.branch', query, note: 'at cost'},
    {name: 'Written off as expired', value: money(now.lost), route: 'f70.branch', query, note: 'at cost'},
  ]);
}

// ---------- the week ----------
function weekHtml(S, products) {
  const TODAY = F.TODAY_ISO, from = addDays(TODAY, -6);
  const days = Array.from({length: 7}, (_, i) => { const iso = addDays(from, i), today = i === 6; return {iso, short: dayName(iso, 'short'), long: today ? 'Today so far' : dayName(iso), values: [Math.max(0, netBetween(S, iso, iso))]}; });
  const total = netBetween(S, from, TODAY), before = netBetween(S, addDays(from, -7), addDays(TODAY, -7));
  const sold = new Map();
  for (const s of allSales(S)) if (s.date >= from && s.date <= TODAY) for (const l of s.lines) sold.set(l.product, (sold.get(l.product) || 0) + l.qty);
  const best = [...sold].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return panelHead('This week', '', before > 0 ? moved(total, before, {suffix: ' on last week'}) : '') +
    columns({id: 'chart-week', label: 'Sales for each of the last 7 days', total: money(total), totalLabel: 'Sales in the last 7 days', format: money, strong: 6, data: days}) +
    (best.length ? `<h3>Best sellers</h3><ol class="home-rank">${best.map(([code, units]) => {
      const p = products.find(x => x.code === code) || {name: code}, w = weekChange(S, code);
      return `<li>${nameCell({title: p.name, sub: `${units} sold`, image: p.image || '', route: 'f12.view-product-details', query: {product: code}})}${change(w.tone, w.way, w.text)}</li>`;
    }).join('')}</ol>` : '');
}

// ---------- the head: one action of the day, and the quick ones behind the dots ----------
// The Owner's and the Store manager's action and quick ones, as far as the role has them.
function mainActions() {
  const main = [has('sales') && {label: 'New sale', route: 'f44.pos-home'}, mayOpen('f1.choose-a-product') && {label: 'Add stock', route: 'f1.choose-a-product'}].find(Boolean);
  return {main, quick: [
    main?.label === 'New sale' && {label: 'Add stock', icon: 'layers', route: 'f1.choose-a-product'},
    {label: 'Add a product', icon: 'box', route: 'f13.add-a-product'},
    {label: 'New purchase order', icon: 'truck', route: 'f31.po-new'},
    {label: 'Record an expense', icon: 'wallet', route: 'f57.expense-form'},
  ]};
}
function headHtml(who, {main, quick}) {
  const open = quick.filter(x => x && mayOpen(x.route));
  return pageHead({kicker: longDate(F.TODAY_ISO), title: `${greeting()}, ${who.split(' ')[0]}`, mainHtml: main && mayOpen(main.route, main.query || {}) ? button({lead: 'plus', ...main, variant: 'primary'}) : '', menuHtml: open.length ? moreMenu('page-more', 'Quick actions', open) : ''});
}

if (!window.__home) {
  window.__home = true;
  document.addEventListener('click', e => {
    const all = e.target.closest('.home-all'); if (!all) return;
    const more = document.querySelector('.home-work.is-more'); if (!more) return;
    more.hidden = !more.hidden;
    all.setAttribute('aria-expanded', String(!more.hidden));
    all.textContent = more.hidden ? `See all ${more.parentElement.querySelectorAll('.dash-row').length}` : 'Show fewer';
  });
}

function render({route, found}) {
  // The driver has no Home: their day is the list of their deliveries.
  if (roleIdOf() === 'driver') { location.replace(new URL('../delivery/delivery.html?state=f68.mine', location.href)); return; }
  return loadJson('catalog.json').then(async cat => {
    if (!built) buildShell(cat, route);
    const el = id => document.getElementById(id);
    if (!found || !found.state.view) { el('needs').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route}); document.body.dataset.ready = 'true'; return; }
    if (found.state.view.loading) {
      el('week').hidden = true;
      el('needs').innerHTML = `${skeletonCard()}<p class="card-text">Loading the dashboard.</p>`;
      document.body.dataset.ready = 'true'; return;
    }
    const [{rows, health, demo, S, P, T, f}, pricing] = await Promise.all([inboxOf(), loadPricing()]);
    const who = CURRENT_USER.name, sells = has('sales');
    const products = catalogOf(pricing, cat.products).map(p => applyStored(pricing, p));
    // Each other role has its own action, figures and panel (roles plan section 8); the Owner and the Store manager keep the sales Home.
    const own = roleHome(roleIdOf(), {S, P, T, f, demo, products, offers: loadOffers()});
    el('head').innerHTML = headHtml(who, own || mainActions());
    const today = own ? own.figures.filter(x => mayOpen(x.route)) : figureList({S, f, demo, rows, health});
    el('sales').innerHTML = (today.length ? figures(own ? own.label : 'Today', today) : '') + (own ? '' : expiryHtml());
    el('needs').innerHTML = grabtNotice() + (acts('settings.change') ? setupNotice() + planNotice(new URLSearchParams(location.search)) : '') + inboxHtml(rows, demo);
    const welcome = new URLSearchParams(location.search).get('welcome');
    if (welcome) setToast('Payment received. Grabt is open.');
    const side = own ? own.panel : sells ? weekHtml(S, products) : '';
    el('week').hidden = !side;
    el('week').parentElement.classList.toggle('is-single', !side);
    el('week').innerHTML = side;
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: DEFAULT_ROUTE, render});
