// Home (sample system/look/?s=home): the date, a greeting and one main action; four figures; what needs you, most urgent first; the week.
import {esc} from '../../components/ui.js';
import {pageHead, moreMenu, figures, panel, panelHead, columns, workList, change, bars} from '../../components/retail-parts.js';
import * as B from '../../components/brain-data.js';
import {mainButton, scopeText, PLACES} from './frame.js';

// Everything that waits, for the areas the signed-in role has. tone: act now, soon, information.
export function needs() {
  const D = B.load(), mine = B.areas(), rows = [];
  const add = (area, tone, line, text, when, action, route, query = {}) => { if (mine.includes(area)) rows.push({tone, line, title: line, text, when, action, route, query}); };
  const inScope = id => B.here(B.storeOf(id).country), ago = on => (on === B.TODAY_ISO ? 'Today' : `${B.plural(-B.daysFrom(on), 'day')} ago`);
  for (const p of B.payouts()) {
    const s = B.storeOf(p.store);
    if (p.status === 'failed') add('money', 'danger', `The payout to ${s.name} failed`, p.reason, ago(p.on), 'View', 'b.payout', {id: p.id});
    if (p.status === 'approve') add('money', 'warning', `Approve ${B.money(p.amount, s.country)} to ${s.name}`, p.what, ago(p.on), 'Review', 'b.payout', {id: p.id});
  }
  for (const s of B.stores()) {
    const st = B.statusOf(s);
    if (st === 'failed') add('stores', 'danger', `${s.name}: the yearly fee was not paid`, `${B.money(B.owedBy(s), s.country)} owed. It closes on ${B.day(B.addDays(s.plan.due.on, B.load().settings[s.country].grace))}.`, 'Today', 'View', 'b.store', {id: s.id, tab: 'money'});
    if (st === 'owes') add('money', 'warning', `${s.name} owes ${B.money(B.owedBy(s), s.country)}`, 'Commission on cash orders is not paid.', 'This week', 'View', 'b.store', {id: s.id, tab: 'money'});
    if (st === 'trial' && B.daysFrom(s.plan.trialEnds) <= 7) add('stores', 'warning', `${s.name}’s trial ends soon`, 'The yearly fee is not paid yet.', `in ${B.plural(B.daysFrom(s.plan.trialEnds), 'day')}`, 'View', 'b.store', {id: s.id});
    if (st === 'trial' && -B.daysFrom(s.joined) <= 7) add('stores', 'info', `New store: ${s.name}`, `${s.type} in ${s.city}. Check its details.`, ago(s.joined), 'Check', 'b.store', {id: s.id});
  }
  for (const x of B.closings().filter(x => B.here(B.officeOf(x.office).country) && ['late', 'toclose'].includes(B.closingState(x)))) add('delivery', B.closingState(x) === 'late' ? 'danger' : 'warning', `${B.closingState(x) === 'late' ? 'Late money' : 'Close the week'}: ${B.officeOf(x.office).name}`, `${B.day(x.from)} to ${B.day(x.to)}`, 'This week', 'View', 'b.closing', {id: x.id});
  for (const o of B.grabtOrders()) {
    if (o.status === 'failed') add('delivery', 'danger', `Order ${o.id} was not delivered`, `${B.nameOfStore(o.store)}. ${o.reason}`, ago(o.on), 'View', 'b.order', {id: o.id});
    else if (o.late) add('delivery', 'danger', `Order ${o.id} is late`, `${B.nameOfStore(o.store)}, ${o.status === 'toassign' ? 'no driver yet' : `with ${B.driverOf(o.driver)?.name || 'the store’s driver'}`}`, 'Now', 'View', 'b.order', {id: o.id});
    else if (o.status === 'toassign') add('delivery', 'warning', `Order ${o.id} needs a driver`, B.nameOfStore(o.store), 'Now', 'Assign', 'b.order', {id: o.id});
  }
  for (const s of B.stores()) for (const [app, state] of B.appsOf(s.id)) if (state === 'failed') add('stores', 'warning', `${s.name}: ${app} stopped syncing`, 'Its prices and stock are not sent to the app.', 'Today', 'View', 'b.store', {id: s.id});
  for (const l of B.listings().filter(x => x.flag && inScope(x.store))) add('market', l.flag.score === 'High' ? 'danger' : 'warning', `Check the photo of ${l.product}`, `${B.nameOfStore(l.store)}. ${l.flag.reason}`, 'Now', 'Check', 'b.listing', {id: l.id});
  for (const c of B.complaints().filter(x => x.status === 'new' && inScope(x.storeId))) add('shoppers', 'warning', `${c.who} complained`, c.text, ago(c.on), 'Answer', 'b.complaint', {id: c.id});
  for (const m of B.allMessages().filter(x => x.status === 'new')) add('requests', 'warning', `Answer ${m.name}`, m.text, ago(m.on), 'Answer', 'b.message', {id: m.id});
  for (const c of B.chatList().filter(x => x.status === 'new')) add('requests', 'warning', `${c.who} is waiting in chat`, c.last, ago(c.on), c.owner ? 'Open' : 'Take', 'b.chats', {id: c.id});
  for (const d of D.demos.filter(x => x.status === 'new' && B.here(x.country))) add('requests', 'info', `${d.company} asked for a demo`, `${B.plural(d.branches, 'branch', 'branches')}, ${B.COUNTRIES[d.country].name}`, ago(d.on), 'View', 'b.demo', {id: d.id});
  for (const a of D.applications.filter(x => x.status === 'new')) add('requests', 'info', `${a.name} applied`, D.jobs.find(j => j.id === a.job).title, ago(a.on), 'View', 'b.application', {id: a.id});
  const rank = {danger: 0, warning: 1, info: 2};
  return rows.sort((a, b) => rank[a.tone] - rank[b.tone]);
}

const countries = () => (B.country() === 'all' ? ['SA', 'EG'] : [B.country()]);
// A money figure for the countries in view: the first as the figure, the other in the line under it. Currencies are never added together.
export function moneyFigure(name, of, extra = {}) {
  const [a, b] = countries();
  return {name, value: B.money(of(a), a), note: b ? `and ${B.money(of(b), b)}` : extra.note || '', ...extra};
}

const MAIN = {stores: ['Add store', 'b.form', {f: 'store'}, 'plus', 'store.edit'], money: ['Review payouts', 'b.money', {tab: 'payouts'}, '', 'money.pay'], delivery: ['Add driver', 'b.form', {f: 'driver'}, 'plus', 'delivery.manage'], messages: ['New message', 'b.form', {f: 'send'}, 'send', 'message.send']};
const SHOWN = 5;

export function homePage() {
  const who = B.me(), D = B.load(), mine = B.areas(), rows = needs();
  const key = {owner: 'stores', support: 'stores', finance: 'money', operations: 'delivery', growth: 'messages'}[who.role];
  const [label, route, query, lead] = MAIN[key];
  const quick = ['stores', 'requests', 'money', 'delivery', 'activity'].filter(k => mine.includes(k)).map(k => ({label: `Open ${PLACES[k][0]}`, icon: 'right', route: PLACES[k][1]}));
  const head = pageHead({kicker: `Sunday, 18 October · ${scopeText()}`, title: `Good morning, ${who.name.split(' ')[0]}`, mainHtml: mainButton(label, route, query, lead), menuHtml: moreMenu('page-more', 'Quick actions', quick)});

  const all = B.marketOrders(), today = all.filter(o => o.on === B.TODAY_ISO && B.here(B.storeOf(o.store).country));
  const lastSunday = 14, stores = B.stores();
  const sum = figures('Grabt today', [
    mine.includes('money') || mine.includes('analytics') ? moneyFigure('Earned in October', c => B.earned(c).total, {route: mine.includes('analytics') ? 'b.analytics' : 'b.money'}) : {name: 'Stores open', value: String(stores.filter(s => ['active', 'owes', 'failed'].includes(B.statusOf(s))).length)},
    {name: 'Online orders today', value: String(today.length), move: change(today.length >= lastSunday ? 'good' : 'bad', today.length >= lastSunday ? 'up' : 'down', String(Math.abs(today.length - lastSunday))), note: 'on last Sunday'},
    {name: 'Stores', value: String(stores.length), note: `${stores.filter(s => B.statusOf(s) === 'trial').length} in a trial`, ...(mine.includes('stores') ? {route: 'b.stores'} : {})},
    {name: 'Waiting for you', value: String(rows.length), note: `${rows.filter(r => r.tone === 'danger').length} to do now`},
  ]);

  const list = rows.length ? panelHead('Needs you', rows.length === 1 ? 'One thing' : `${rows.length} things, the most urgent first`) + workList(rows.slice(0, SHOWN)) +
    (rows.length > SHOWN ? workList(rows.slice(SHOWN), ' is-more') + `<div class="home-foot"><button type="button" class="text-link home-all" aria-expanded="false">See all ${rows.length}</button></div>` : '')
    : panelHead('Needs you', 'Nothing needs you right now') + '<p class="card-text">New work shows here as soon as it exists.</p>';

  const days = ['12', '13', '14', '15', '16', '17', '18'], names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const counted = days.map(d => all.filter(o => o.on === `2026-10-${d}` && B.here(B.storeOf(o.store).country)).length);
  const total = counted.reduce((n, x) => n + x, 0);
  const best = stores.map(s => [s.name, all.filter(o => o.store === s.id && o.on >= '2026-10-12').length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 4);
  const week = panelHead('This week', 'Online orders') +
    columns({id: 'chart-week', label: 'Online orders on each of the last 7 days', total: String(total), totalLabel: 'Orders in the last 7 days', format: v => B.plural(v, 'order'), strong: 6, data: days.map((d, i) => ({short: names[i], long: `${names[i]} ${d} Oct`, values: [counted[i]]}))}) +
    (best.length ? `<h3>Busiest stores</h3>${bars('Orders by store', best.map(([name, n]) => ({name, value: n, text: String(n)})))}` : '');

  return `<div class="list-page home">${head}${sum}<div class="home-columns">${panel(list)}${panel(week)}</div></div>`;
}
