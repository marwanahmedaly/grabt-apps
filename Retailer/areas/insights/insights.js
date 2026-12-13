// Analytics (owner, 25 Nov 2026; design system 27 Nov): flows 10 and 52, store-driven. They READ Sales (what sold, and how fast), Inventory
// (batches, expiry, units), Offers (what was decided) and Finance, and keep nothing of their own except the task a person gives.
//   Overview: the period's figures, charts and tables (components/analytics-view.js, the approved sample).
//   Stock intelligence: three queues worked out from the stores. Expiry (units that will not sell before the date at today's pace), slow (a lot
//   of stock for the pace) and shortage (less than three days of stock). Each row's three dots offer the action: a discount, a price check, an
//   order, or a task for a person.
import {soldIn, spikes, branchScores, gradeOf, ratioOf} from '../../components/stock-watch.js';
import {isWarehouse} from '../../components/place.js';
import {mount} from '../../components/app.js';
import {esc, emptyBlock, breadcrumb, formField, notice} from '../../components/ui.js';
import {sectionNav} from '../../components/section-nav.js';
import {loadJson} from '../../components/data.js';
import {loadAll as loadStores, catalogOf, applyStored} from '../../components/pricing-data.js';
import {pageHead, moreMenu, figures, nameCell, wide, ask, part} from '../../components/retail-parts.js';
import {openDialogById} from '../../components/interactions.js';
import {textCell, statusCell, optionsOf} from '../../components/list-parts.js';
import {moveTo, writtenOff, pauseOf, pauseOrdering, resumeOrdering, historyOf} from '../../components/advice-data.js';
import {filterBar, shownRows, pagedTable, noMatch, numCell, menuCell, factsPanel, recordPage} from '../../components/list-parts.js';
import {analyticsBody, periodOf, periodPicker} from '../../components/analytics-view.js';
import {loadCtx, buildFrame, by, head, card, facts, editable, setToast, showMain, ready, goTo, button, dateInput, bindDates, peopleDropdown} from '../team/team-frame.js';
import * as O from '../../components/offers-data.js';
import {loadSales, rawSaleable, allSales} from '../../components/sales-data.js';
import {loadPurchasing} from '../../components/purchasing-data.js';
import {loadTeam, saveTeam, activeMembers, roleOf, addTask, taskProblems, can, TODAY_ISO, addDays} from '../../components/team-data.js';
import * as F from '../../components/finance-data.js';
import {sees, seesCost, acts} from '../../components/access.js';

const {money} = O;
const tabs = key => `<div id="sections">${sectionNav('insights', key)}</div>`;
const TOASTS = {task: 'Task given and added to Team', paused: 'Ordering paused', resumed: 'Ordering resumed'};
const HISTORY = 'f52.history';

// ---- what the stores say about how fast things sell ----
const paceOf = (S, product) => soldIn(S, product, 14) / 14;       // units a day over the last two weeks
const fmt1 = n => (Math.round(n * 10) / 10).toString();

// The three queues. Each row: {key, kind, product, name, text (why), action {label, route, query}, tone}
export function queuesOf(ctx) {
  const {demo, S, O: X} = ctx, rows = {spike: [], expiry: [], shortage: [], slow: [], waste: []};
  for (const x of spikes(S, [...new Set(demo.stock.map(b => b.productCode))])) {
    const units = rawSaleable(demo, x.product), name = demo.stock.find(b => b.productCode === x.product).product, cover = Math.floor(units / x.now);
    rows.spike.push({key: 'spk:' + x.product, kind: 'spike', product: x.product, name, tone: cover <= 7 ? 'danger' : 'warning', text: `${fmt1(x.now)} a day for ${x.days} days, against ${fmt1(x.before)} a day. ${units} left covers ${cover} days.`,
      cols: [[`${fmt1(x.now)} a day`], [`${fmt1(x.before)} a day`], [String(units)], [String(cover)]], evidence: [['Sold a day now', fmt1(x.now)], ['Sold a day before', fmt1(x.before)], ['Units ready to sell', String(units)], ['Days it covers', String(cover)]],
      action: acts('po.make') ? {label: 'Order more', route: 'f30.reorder-home', query: {}} : {label: 'View product', route: 'f12.view-product-details', query: {product: x.product}}});
  }
  for (const r of O.expiryRows(demo, X)) {
    if (r.group !== 'soon') continue;
    const b = r.batch, pace = paceOf(S, b.productCode), days = Math.max(0, r.info.daysLeft), willSell = Math.min(b.onHand, Math.floor(pace * Math.max(days, 1))), left = b.onHand - willSell;
    if (left <= 0) continue;
    const cost = O.costOf(b) * left, move = moveTo(b.productCode, left);
    rows.expiry.push({key: 'exp:' + b.code, kind: 'expiry', product: b.productCode, name: b.product, batch: b.code, where: b.location, tone: days <= 2 ? 'danger' : 'warning',
      text: `${b.onHand} units, ${days} ${days === 1 ? 'day' : 'days'} left. At ${fmt1(pace)} a day only about ${willSell} will sell. About ${left} may be wasted (${money(cost)} at cost).`,
      move, cols: [[String(b.onHand)], [String(days)], [fmt1(pace)], [`${left} units`, move ? `${move.name.replace(/ branch$/, '')} has ${move.has}` : `${money(cost)} at cost`]],
      evidence: [['Units in this batch', String(b.onHand)], ['Days left', String(days)], ['Sold a day (last 14 days)', fmt1(pace)], ['Likely to sell before the date', String(willSell)], ['At risk', `${left} units, ${money(cost)} at cost`]],
      action: r.offer ? {label: 'View offer', route: 'f8.discount-detail', query: {offer: r.offer.id}} : {label: 'Request discount', route: 'f5.request-discount', query: {batch: b.code}}, offer: r.offer});
  }
  const codes = [...new Set(demo.stock.map(b => b.productCode))];
  for (const code of codes) {
    const batches = demo.stock.filter(b => b.productCode === code), name = batches[0].product, units = rawSaleable(demo, code), pace = paceOf(S, code);
    if (pace > 0 && units / pace < 3) rows.shortage.push({key: 'sho:' + code, kind: 'shortage', product: code, name, tone: units === 0 ? 'danger' : 'warning', text: units === 0 ? `Nothing to sell now. It sells ${fmt1(pace)} a day.` : `${units} units left, ${fmt1(units / pace)} days at ${fmt1(pace)} a day.`,
      cols: [[String(units)], [fmt1(pace)], [units === 0 ? '0' : fmt1(units / pace)]], evidence: [['Units ready to sell', String(units)], ['Sold a day (last 14 days)', fmt1(pace)], ['Days of stock', units === 0 ? '0' : fmt1(units / pace)]], action: {label: 'Order more', route: 'f31.po-new', query: {product: code}}});
    else if (units >= 20 && (pace === 0 || units / pace > 30)) rows.slow.push({key: 'slo:' + code, kind: 'slow', product: code, name, tone: 'info', text: pace === 0 ? `${units} units and none sold in the last 14 days.` : `${units} units is ${Math.round(units / pace)} days of sales at ${fmt1(pace)} a day.`,
      cols: [[String(units)], [fmt1(pace)], [pace === 0 ? 'No sales' : String(Math.round(units / pace))]], evidence: [['Units ready to sell', String(units)], ['Sold a day (last 14 days)', fmt1(pace)], ['Days of stock', pace === 0 ? 'No sales' : String(Math.round(units / pace))]], action: {label: 'Check the price', route: 'f12.view-product-details', query: {product: code}}});
  }
  // Written off in the last 30 days.
  for (const w of writtenOff(demo)) {
    const stopped = !!pauseOf(ctx.P, w.product);
    rows.waste.push({key: 'was:' + w.product, kind: 'waste', product: w.product, name: w.name, tone: 'warning', paused: stopped, text: `${w.units} units written off in the last 30 days.`,
      cols: [[`${w.units} units`], [money(w.value)], [stopped ? 'Paused' : 'On']], evidence: [['Written off in 30 days', `${w.units} units, ${money(w.value)} at cost`], ['Ordering', stopped ? 'Paused' : 'On']],
      action: {label: 'View product', route: 'f12.view-product-details', query: {product: w.product}}});
  }
  return rows;
}
const QUEUES = [{value: 'spike', label: 'Selling faster than usual'}, {value: 'expiry', label: 'Will not sell before the date'}, {value: 'shortage', label: 'Running short'}, {value: 'slow', label: 'Selling slowly'}, {value: 'waste', label: 'Written off'}];

const WHY = {spike: 'Selling much more a day than it usually does. Order before it runs out.', expiry: 'At today’s pace some units will not sell before the date.', shortage: 'Less than three days of stock left.', slow: 'More than a month of stock, at today’s pace.', waste: 'What was thrown away in the last 30 days. Pause ordering what keeps being lost.'};
function queuesPage(ctx, params) {
  const q = queuesOf(ctx), g = QUEUES.some(x => x.value === params.get('q')) ? params.get('q') : (q.spike.length ? 'spike' : 'expiry'), term = params.get('term') || '';
  const photoOf = code => (ctx.products.find(p => p.code === code) || {}).image || '';
  // A slow product can go on offer (its soonest batch that may have one), and its ordering can be paused.
  const offerBatch = code => ctx.demo.stock.filter(b => b.productCode === code && b.onHand > 0 && !O.whyNoOffer(ctx.O, ctx.demo, b.code)).sort((a, b) => String(a.iso || '9').localeCompare(String(b.iso || '9')))[0];
  const pauseItem = r => (!acts('po.make') ? null : pauseOf(ctx.P, r.product) ? {label: 'Resume ordering', icon: 'undo', route: 'f52.resume', query: {product: r.product, q: g, run: '1'}} : {label: 'Pause ordering', icon: 'pause', route: 'f52.pause', query: {product: r.product, q: g}});
  const dots = r => {
    const b = r.kind === 'slow' ? offerBatch(r.product) : null;
    return menuCell(`queue-${r.key.replace(':', '-')}`, `Actions for ${r.name}${r.batch ? ', ' + r.batch : ''}`, [
      {label: r.action.label, icon: r.kind === 'shortage' || r.kind === 'spike' ? 'truck' : r.kind === 'slow' ? 'pencil' : r.kind === 'waste' ? 'box' : 'tag', route: r.action.route, query: r.action.query},
      b && acts('offer.make') ? {label: 'New offer', icon: 'tag', route: 'f5.request-discount', query: {batch: b.code}} : null,
      r.move ? {label: `Move ${r.move.units} to ${r.move.name}`, icon: 'move', route: 'f52.action-form', query: {key: r.key, q: g, cause: 'Will not sell here before the date', title: `Move ${r.move.units} to ${r.move.name}`, pre: '1'}} : null,
      r.kind === 'slow' || r.kind === 'waste' ? pauseItem(r) : null,
      {label: 'Give a task', icon: 'users', route: 'f52.action-form', query: {key: r.key, q: g}}].filter(Boolean));
  };
  const rows = q[g].map(r => ({text: `${r.name} ${r.batch || ''} ${r.product}`, cells: [
    nameCell({title: r.name, sub: r.batch ? `${r.batch}${r.where ? ' · ' + r.where : ''}` : r.product, image: photoOf(r.product), sr: r.batch || '', route: r.batch ? 'f2.batch-record' : 'f12.view-product-details', query: r.batch ? {batch: r.batch} : {product: r.product}}),
    ...r.cols.map(([value, sub]) => numCell(value, sub)), dots(r)]}));
  const COLS = g === 'spike' ? [['Product', 'minmax(0,2fr)'], ['Now', 'minmax(0,0.9fr)'], ['Usually', 'minmax(0,0.9fr)'], ['Ready to sell', 'minmax(0,0.9fr)'], ['Days covered', 'minmax(0,0.9fr)'], ['Action', 'var(--rt-control)']]
    : g === 'expiry' ? [['Product', 'minmax(0,2fr)'], ['On hand', 'minmax(0,0.8fr)'], ['Days left', 'minmax(0,0.8fr)'], ['Sold a day', 'minmax(0,0.9fr)'], ['At risk', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']]
    : g === 'waste' ? [['Product', 'minmax(0,2fr)'], ['Written off', 'minmax(0,1fr)'], ['At cost', 'minmax(0,1fr)'], ['Ordering', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']]
    : [['Product', 'minmax(0,2fr)'], ['Ready to sell', 'minmax(0,1fr)'], ['Sold a day', 'minmax(0,1fr)'], ['Days of stock', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']];
  const title = QUEUES.find(x => x.value === g).label;
  return `<div class="list-page">` + pageHead({title: 'Stock intelligence', lead: ctx.sub, menuHtml: moreMenu('page-more', 'Stock intelligence actions', [acts('settings.change') ? {label: 'Spike alerts', icon: 'settings', route: 'f16.spike-alerts', query: {from: 'insights'}} : null, {label: 'Action history', icon: 'history', route: HISTORY}].filter(Boolean))}) + tabs('queues') +
    figures('Queues', QUEUES.filter(x => x.value !== 'waste').map(x => ({name: x.label, value: String(q[x.value].length), note: q[x.value].length ? 'to look at' : 'nothing to do', route: 'f52.queues', query: {q: x.value}}))) +
    filterBar({q: term, term: 'term', search: 'Search product or batch', filters: [{id: 'q', label: 'Queue', value: g, options: QUEUES, always: true}]}) +
    wide('queue', title, WHY[g], pagedTable({label: 'Stock intelligence', cols: COLS, rows: shownRows(rows, {q: term}), page: params.get('page'), noun: ['row', 'rows'],
      empty: q[g].length ? noMatch('f52.queues') : {title: 'Nothing in this queue', text: 'The queues are worked out from Inventory and Sales. A row appears when the numbers say it needs a look.'}})) + '</div>';
}
function taskState(ctx, params) {
  const all = queuesOf(ctx), key = params.get('key') || '', row = [...all.expiry, ...all.slow, ...all.shortage, ...all.waste].find(r => r.key === key) || null;
  const v = {cause: params.has('cause') ? params.get('cause') : '', title: params.has('title') ? params.get('title') : '', who: params.get('who') || '', due: params.get('due') || ''};
  const T = ctx.T, e = row ? taskProblems(T, {title: v.title, who: v.who, due: v.due, location: ctx.branch}) : {title: 'Row not found'};
  if (v.cause.trim().length < 3) e.cause = 'Write the cause in at least 3 characters.';
  return {row, v, e, key};
}
function actionPage(ctx, params) {
  const st = taskState(ctx, params), q = params.get('q') || 'expiry', show = params.get('check') === '1' || (params.has('cause') && !params.has('pre'));
  if (!st.row) return breadcrumb([{label: 'Stock intelligence', route: 'f52.queues'}, {label: 'Task'}]) + head('Task', ctx.sub) + emptyBlock({title: 'This row is not in the queues any more', text: 'The stock changed. Open the queues again.', action: button({label: 'Stock intelligence', variant: 'secondary', route: 'f52.queues'})});
  const canGive = require_manage(ctx);
  const cause = editable(formField({id: 'f-cause', label: 'Cause (required)', value: st.v.cause, error: show && st.e.cause ? st.e.cause : '', helper: 'For example: delivery came late'}), 'f-cause', 'cause');
  const title = editable(formField({id: 'f-title', label: 'Action (required)', value: st.v.title, error: show && st.e.title ? st.e.title : '', helper: 'For example: move 10 cups to the front'}), 'f-title', 'title');
  const who = `<div class="form-field"><p class="field-label">Who does it (required)</p>${peopleDropdown({id: 'who', label: 'Who does it', param: 'who', value: st.v.who, members: activeMembers(ctx.T).filter(m => (m.locations || []).includes(ctx.branch)), roleName: m => (roleOf(ctx.T, m.role) || {name: m.role}).name})}${show && st.e.who ? `<p class="field-error">${esc(st.e.who)}</p>` : ''}</div>`;
  const due = dateInput('due', {label: 'Due (required)', value: st.v.due, error: show && st.e.due ? st.e.due : '', helper: 'Today is 18 Oct 2026.'});
  const ok = !Object.keys(st.e).length && canGive;
  return breadcrumb([{label: 'Stock intelligence', route: 'f52.queues', query: {q}}, {label: st.row.name}]) + head(`Give a task · ${st.row.name}`, ctx.sub) + (canGive ? '' : notice({title: 'Your role cannot give tasks', text: 'The owner or a store manager gives tasks from Team.', tone: 'info'})) +
    `<div class="stack">${card('The evidence', facts(st.row.evidence))}${card('The task', `<div class="form-grid">${cause}${title}${who}${due}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f52.queues', query: {q}})}${button({label: 'Give the task', variant: 'primary', route: 'f52.action-saving', query: {key: st.key, q, cause: st.v.cause, title: st.v.title, who: st.v.who, due: st.v.due, n: String(ctx.T.seq.task), run: '1'}, disabled: !ok, title: ok ? '' : 'Complete the fields first'})}</div>`;
}
const require_manage = ctx => can(by().name, 'team.manage', ctx.T);
function actionWrites(ctx, params) {
  const st = taskState(ctx, params), q = params.get('q') || 'expiry';
  if (params.get('run') !== '1' || Object.keys(st.e).length || !require_manage(ctx) || params.get('n') !== String(ctx.T.seq.task)) { goTo(st.row ? 'f52.action-form' : 'f52.queues', {key: st.key, q, cause: st.v.cause, title: st.v.title, who: st.v.who, due: st.v.due, check: '1'}); return; }
  const r = addTask(ctx.T, {title: `${st.v.title} (${st.row.name}: ${st.v.cause})`.slice(0, 80), who: st.v.who, due: st.v.due, location: ctx.branch}, by());
  // Marked as advice acted on, so it shows in Action history.
  if (r.task) { r.task.insight = st.row.product; saveTeam(ctx.T); }
  goTo(r.task ? 'f52.queues' : 'f52.action-form', r.task ? {q, saved: 'task'} : {key: st.key, q, check: '1'});
}

// ---------- Action history: what was done about the stock, and what it brought back ----------
const DONE_STATE = {approve: ['warning', 'To approve'], active: ['success', 'Active'], todo: ['neutral', 'To do'], done: ['success', 'Done'], rejected: ['neutral', 'Rejected']};
const dayShort = isoText => `${Number(isoText.slice(8))} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(isoText.slice(5, 7)) - 1]}`;
function historyPage(ctx, params) {
  const q = params.get('q') || '', st = params.get('st') || 'all';
  const all = historyOf({demo: ctx.demo, O: ctx.O, S: ctx.S, P: ctx.P, T: ctx.T, products: ctx.products});
  const photoOf = code => (ctx.products.find(p => p.code === code) || {}).image || '';
  const rows = all.map(r => ({text: `${r.name} ${r.by} ${r.action}`, f: {st: r.state}, cells: [
    nameCell({title: r.name, sub: `${dayShort(r.on)} · ${r.by}`, image: photoOf(r.product), sr: r.action, ...(r.offer ? {route: 'f8.open-active', query: {view: 'results'}} : r.task ? {route: 'f50.tasks-list'} : {route: 'f12.view-product-details', query: {product: r.product}})}),
    textCell(r.action), textCell(r.result), numCell(r.saved ? money(r.saved) : '—'), statusCell(DONE_STATE[r.state])]}));
  const lost = writtenOff(ctx.demo).reduce((n, w) => n + w.value, 0);
  return `<div class="list-page">` + pageHead({back: {label: 'Stock intelligence', route: 'f52.queues'}, title: 'Action history', lead: ctx.sub,
    menuHtml: moreMenu('page-more', 'History actions', [{label: 'Offer results', icon: 'tag', route: 'f8.open-active', query: {view: 'results'}}, {label: 'Print this page', icon: 'printer', print: true}])}) +
    figures('What the actions brought', [...(seesCost() ? [{name: 'Sold on offer', value: money(all.reduce((n, r) => n + r.saved, 0)), note: 'taken back from waste'}] : []),
      {name: 'Units saved', value: String(all.reduce((n, r) => n + r.units, 0)), note: 'sold on offer'}, {name: 'Actions', value: String(all.length), note: 'offers, tasks and pauses'},
      ...(seesCost() ? [{name: 'Still written off', value: money(lost), note: 'at cost, 30 days', route: 'f52.queues', query: {q: 'waste'}}] : [])]) +
    filterBar({q, search: 'Search product, person or action', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', Object.entries(DONE_STATE).map(([value, [, label]]) => ({value, label})))}]}) +
    pagedTable({label: 'Action history', cols: [['Product', 'minmax(0,1.7fr)'], ['Action', 'minmax(0,1.5fr)'], ['Result', 'minmax(0,1.3fr)'], ['Sold', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)']],
      rows: shownRows(rows, {q, picked: {st}}), page: params.get('page'), noun: ['action', 'actions'], empty: all.length ? noMatch(HISTORY) : {title: 'No action yet', text: 'Offers, tasks and pauses show here.'}}) + '</div>';
}

// ---------- Analytics (flow 10) ----------
// ---------- how much near-date stock each branch saved ----------
const sarOf = n => money(n);
const changeWord = c => (c === null ? 'No month before' : c === 0 ? 'No change' : `${c > 0 ? 'Up' : 'Down'} ${Math.abs(c)} ${Math.abs(c) === 1 ? 'point' : 'points'}`);
const printItem = {label: 'Print this page', icon: 'printer', print: true}, howItem = {label: 'How the ratio is worked out', icon: 'info', route: 'f70.ratio'};
function branchesPage(ctx, params) {
  const list = branchScores(), t = k => list.reduce((n, b) => n + b.months[0][k], 0), saved = t('saved'), lost = t('lost');
  const rows = list.map(b => ({text: b.name, cells: [nameCell({title: b.name, sub: b.manager, route: 'f70.branch', query: {place: b.id}}), statusCell(gradeOf(b.ratio)), numCell(`${b.ratio}%`, changeWord(b.change)), numCell(sarOf(b.months[0].saved)), numCell(sarOf(b.lost))]}));
  return '<div class="list-page">' + pageHead({title: 'Compare branches', lead: 'Of the stock near its date in October, how much was sold or returned in time.', menuHtml: moreMenu('page-more', 'Branch actions', [howItem, printItem])}) + tabs('branches') +
    figures('Expiry', [{name: 'Expiry reduction ratio', value: `${ratioOf({saved, lost})}%`, note: 'all places'}, {name: 'Saved by selling or returning', value: sarOf(saved), note: 'at cost'}, {name: 'Written off as expired', value: sarOf(lost), note: 'at cost'}]) +
    wide('branches', 'Branches', 'The best first. Good is 70% or more, poor is under 60%.', pagedTable({label: 'Branches', cols: [['Branch', 'minmax(0,1.8fr)'], ['Grade', 'minmax(0,0.8fr)'], ['Ratio', 'minmax(0,1fr)'], ['Saved', 'minmax(0,1fr)'], ['Written off', 'minmax(0,1fr)']], rows, page: params.get('page'), noun: ['place', 'places'], empty: {title: 'No place has near-date stock yet', text: 'A place shows here once a batch came near its date.'}})) + '</div>';
}
function branchPage(ctx, params) {
  const list = branchScores(), b = list.find(x => x.id === params.get('place')) || list[list.length - 1], [now] = b.months;
  const months = b.months.map(m => ({text: m.month, cells: [textCell(m.month), numCell(sarOf(m.near)), numCell(sarOf(m.saved)), numCell(sarOf(m.lost)), numCell(`${ratioOf(m)}%`)]}));
  const lost = now.rows.map(w => ({text: w.product, cells: [nameCell({title: w.product, sub: w.batch}), numCell(String(w.qty)), numCell(sarOf(w.value))]}));
  return '<div class="list-page">' + pageHead({back: {label: 'Branches', route: 'f70.branches'}, title: b.name, lead: `${gradeOf(b.ratio)[1]} · ratio ${b.ratio}%${b.manager ? ` · Manager: ${b.manager}` : ''}`,
    mainHtml: acts('team.run') ? button({label: 'Give a task', variant: 'primary', route: 'f50.task-form', lead: 'users'}) : '', menuHtml: moreMenu('page-more', 'Branch actions', [howItem, printItem])}) +
    figures('This month', [{name: 'Ratio', value: `${b.ratio}%`, note: changeWord(b.change)}, {name: 'Sold or returned in time', value: sarOf(now.saved), note: `of ${sarOf(now.near)} near its date`}, {name: 'Written off', value: sarOf(now.lost), note: 'at cost'}]) +
    wide('months', 'Month by month', '', pagedTable({label: 'Months', cols: [['Month', 'minmax(0,1.4fr)'], ['Near its date', 'minmax(0,1fr)'], ['Saved', 'minmax(0,1fr)'], ['Written off', 'minmax(0,1fr)'], ['Ratio', 'minmax(0,0.8fr)']], rows: months, noun: ['month', 'months'], empty: {title: 'No month yet', text: ''}})) +
    wide('batches', 'Batches behind it', 'Written off as expired this month.', pagedTable({label: 'Written off', cols: [['Product', 'minmax(0,2fr)'], ['Units', 'minmax(0,1fr)'], ['Loss', 'minmax(0,1fr)']], rows: lost, noun: ['batch', 'batches'], empty: {title: 'Nothing was written off', text: 'This place lost no batch to expiry this month.'}})) + '</div>';
}
function ratioPage() {
  const b = branchScores()[0], m = b.months[0];
  return recordPage(pageHead({back: {label: 'Branches', route: 'f70.branches'}, title: 'How the ratio is worked out', lead: 'So each manager can see why a number is what it is.'}),
    part('formula', 'The ratio', 'What was done in time, out of what was saved and lost.', factsPanel([[`Near its date, ${b.name}`, `${sarOf(m.near)} at cost`], ['Sold, returned or moved in time', sarOf(m.saved)], ['Expired and written off', sarOf(m.lost)], ['Ratio', `${sarOf(m.saved)} ÷ (${sarOf(m.saved)} + ${sarOf(m.lost)}) = ${b.ratio}%`]])),
    part('rules', 'What counts', 'Held and recalled batches are left out, so a manager is not marked for what they could not sell.', factsPanel([['Counts as saved', 'Sold at any price, including offers'], ['Counts as saved', 'Returned to the supplier for credit'], ['Counts as lost', 'Written off as expired'], ['Left out', 'Held, recalled and received late']])));
}

function analyticsPage(ctx, params) {
  const days = periodOf(params);
  const menu = moreMenu('page-more', 'Analytics actions', [{label: 'Offer results', icon: 'tag', route: 'f8.open-active', query: {view: 'results'}}, {label: 'Print this page', icon: 'printer', print: true}]);
  return '<div class="list-page">' + pageHead({title: 'Analytics', lead: ctx.sub, mainHtml: periodPicker(days), menuHtml: menu}) + tabs('analytics') +
    '<div class="record-page">' + analyticsBody({S: ctx.S, demo: ctx.demo, f: ctx.F, P: ctx.P, offers: ctx.O, products: ctx.products, days, page: params.get('op'), marketOnly: !sees('shopTotals') && !seesCost(), noMarket: isWarehouse()}) + '</div></div>';
}

function render({route, found, params}) {
  return Promise.all([loadCtx(), loadStores(), loadJson('catalog.json')]).then(([ctx, [pricing, demo], cat]) => {
    ctx.demo = demo; ctx.O = O.loadOffers(); ctx.S = loadSales(); ctx.P = loadPurchasing(); ctx.F = F.loadFinance(); ctx.sub = `${ctx.branch} · 18 Oct 2026`;
    ctx.products = catalogOf(pricing, cat.products).map(p => applyStored(pricing, p));
    buildFrame(ctx, route); bindDates();
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    // Decision outcomes moved to Marketplace, Results: an old link to this page is sent there.
    if (route.startsWith('f54.')) { const q = Object.fromEntries(params); delete q.state; goTo(route, q); return; }
    if (route === 'f52.action-saving') return actionWrites(ctx, params);
    if (route === 'f52.resume') { if (params.get('run') === '1' && acts('po.make')) resumeOrdering(ctx.P, params.get('product')); goTo('f52.queues', {q: params.get('q') || 'waste', saved: 'resumed'}); return; }
    if (route === 'f52.pause-saving') { if (params.get('run') === '1' && acts('po.make')) pauseOrdering(ctx.P, params.get('product'), by()); goTo('f52.queues', {q: params.get('q') || 'waste', saved: 'paused'}); return; }
    if (route === 'f52.pause') {
      const p = ctx.products.find(x => x.code === params.get('product')), g = params.get('q') || 'waste';
      showMain(queuesPage(ctx, new URLSearchParams({q: g})) + (p && acts('po.make') ? ask({id: 'pause', title: `Pause ordering ${p.name}?`, text: 'It leaves the replenishment drafts until you resume it. Stock does not change.',
        yes: {label: 'Pause ordering', route: 'f52.pause-saving', query: {product: p.code, q: g, run: '1'}}, no: {label: 'Cancel', route: 'f52.queues', query: {q: g}}}) : ''));
      if (p && acts('po.make')) openDialogById('pause');
      ready();
      return;
    }
    const pages = {'f70.branches': branchesPage, 'f70.branch': branchPage, 'f70.ratio': ratioPage, [HISTORY]: historyPage, 'f52.queues': queuesPage, 'f52.action-form': actionPage, 'f10.analytics-outcomes': analyticsPage};
    showMain((pages[route] || queuesPage)(ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}

mount({defaultRoute: 'f52.queues', render});
