// Business reports (flow 59), store-driven (owner, 25 Nov 2026; design system 27 Nov). Three reports for a period: margin by product (Sales
// lines at the cost of the batches they came from), sales by day (Sales, less refunds) and stock losses (posted write-offs from Inventory).
// Each is one table with its totals under it, five rows to a page; a name opens the product or the write-off. Scope is the chosen branch.
import {mount} from '../../components/app.js';
import {emptyBlock} from '../../components/ui.js';
import {loadDemo, peekDemo} from '../../components/demo-data.js';
import {loadSales, netOf, allSales} from '../../components/sales-data.js';
import {loadJson} from '../../components/data.js';
import {loadPricing, applyStored, catalogOf} from '../../components/pricing-data.js';
import {pageHead, moreMenu, wide, totals, nameCell} from '../../components/retail-parts.js';
import {pagedTable, numCell, textCell, twoCell, money as sar} from '../../components/list-parts.js';
import {dayName} from '../../components/analytics-facts.js';
import {sectionNav} from '../../components/section-nav.js';
import {loadCtx, buildFrame, showMain, ready, bindRanges, rangePicker, windowOf} from '../team/team-frame.js';
import {can} from '../../components/team-data.js';
import * as F from '../../components/finance-data.js';
import {hereName} from '../../components/place.js';

const LIST = 'f59.reports-list', MARGIN = 'f59.margin-drilldown', LOSS = 'f59.loss-drilldown', DAYS = 'f59.sales-drilldown';
const money = c => sar(c / 100), TODAY = F.TODAY_ISO, SUB = `${hereName()} · 18 Oct 2026`;
const pct = (a, b) => (b > 0 ? `${(a * 100 / b).toFixed(1)}%` : '');
const REPORTS = [
  {route: MARGIN, title: 'Margin by product', text: 'Revenue, cost and margin of each product sold.'},
  {route: DAYS, title: 'Sales by day', text: 'Sales, refunds and what is left, day by day.'},
  {route: LOSS, title: 'Stock losses', text: 'Damaged and expired stock, valued at cost.'},
];
const within = w => x => x.date >= w.from && x.date <= w.to;
const sumOf = (rows, k) => rows.reduce((n, r) => n + r[k], 0);

function listPage() {
  return '<div class="list-page">' + pageHead({title: 'Business reports', lead: SUB}) + `<div id="sections">${sectionNav('insights', 'reports')}</div>` +
    `<div class="record-page">${REPORTS.map(r => `<a class="panel linked" href="#" data-route-to="${r.route}"><span class="cell-words"><strong>${r.title}</strong><small>${r.text}</small></span><span class="linked-end">Open</span></a>`).join('')}</div></div>`;
}

// One report: the way back, the period, the table and its totals.
function reportPage(title, w, section, text, table, sums) {
  return '<div class="record-page">' + pageHead({title, lead: SUB, back: {label: 'Business reports', route: LIST}, menuHtml: moreMenu('page-more', 'Report actions', [{label: 'Print this page', icon: 'printer', print: true}])}) +
    rangePicker({id: 'period', label: 'Period', from: w.from, to: w.to}) + wide('report', section, text, table + (sums ? totals(sums) : '')) + '</div>';
}
const noSales = {title: 'No sales in this period', text: 'Choose another period, or sell something in Checkout.'};

function marginPage(S, products, w, params) {
  const demo = peekDemo(), sales = allSales(S), by = {};
  for (const sale of sales.filter(within(w))) for (const l of sale.lines) {
    const r = (by[l.product] = by[l.product] || {code: l.product, name: l.name, units: 0, revenue: 0, cost: 0});
    r.units += l.qty; r.revenue += netOf(l); r.cost += F.cogsOfLine(l, demo);
  }
  for (const ret of (S.returns || []).filter(within(w))) for (const l of ret.lines) {
    const r = by[l.product]; if (!r) continue; const sale = sales.find(x => x.id === ret.sale), sl = sale && sale.lines.find(x => x.product === l.product);
    r.units -= l.qty; r.revenue -= netOf(l); if (sl) r.cost -= Math.round(F.cogsOfLine(sl, demo) * (l.back || 0) / Math.max(1, sl.qty));
  }
  const list = Object.values(by).sort((a, b) => b.revenue - a.revenue);
  const product = code => products.find(p => p.code === code) || {};
  const rows = list.map(r => ({cells: [
    nameCell({title: r.name, sub: product(r.code).category || '', image: product(r.code).image || '', route: 'f12.view-product-details', query: {product: r.code}}),
    numCell(String(r.units)), numCell(money(r.revenue)), numCell(money(r.cost)), numCell(money(r.revenue - r.cost)), numCell(pct(r.revenue - r.cost, r.revenue))]}));
  const revenue = sumOf(list, 'revenue'), cost = sumOf(list, 'cost');
  return reportPage('Margin by product', w, 'By product', 'Revenue is without VAT, less returns. Cost is what each batch cost.',
    pagedTable({label: 'Margin by product', cols: [['Product', 'minmax(0,2fr)'], ['Units sold', 'minmax(0,0.8fr)'], ['Revenue', 'minmax(0,1fr)'], ['Cost', 'minmax(0,1fr)'], ['Gross margin', 'minmax(0,1fr)'], ['Margin', 'minmax(0,0.7fr)']], rows, page: params.get('page'), noun: ['product', 'products'], empty: noSales}),
    list.length && [['Units sold', String(sumOf(list, 'units'))], ['Revenue', money(revenue)], ['Cost', money(cost)], ['Margin', pct(revenue - cost, revenue)], ['Gross margin', money(revenue - cost), 'total']]);
}

function daysPage(S, w, params) {
  const days = {};
  const day = d => (days[d] = days[d] || {date: d, sales: 0, count: 0, refunds: 0});
  for (const x of allSales(S).filter(within(w))) { const r = day(x.date); r.sales += x.total; r.count += 1; }
  for (const x of (S.returns || []).filter(within(w))) day(x.date).refunds += x.amount;
  const list = Object.values(days).sort((a, b) => b.date.localeCompare(a.date));
  const rows = list.map(r => ({cells: [twoCell(F.showDate(r.date), dayName(r.date)), numCell(String(r.count)), numCell(money(r.sales)), numCell(money(r.refunds)), numCell(money(r.sales - r.refunds))]}));
  const sales = sumOf(list, 'sales'), refunds = sumOf(list, 'refunds');
  return reportPage('Sales by day', w, 'By day', 'Amounts include VAT, as the customer paid.',
    pagedTable({label: 'Sales by day', cols: [['Day', 'minmax(0,1.6fr)'], ['Orders', 'minmax(0,0.8fr)'], ['Sales', 'minmax(0,1fr)'], ['Refunds', 'minmax(0,1fr)'], ['Net', 'minmax(0,1fr)']], rows, page: params.get('page'), noun: ['day', 'days'], empty: noSales}),
    list.length && [['Orders', String(sumOf(list, 'count'))], ['Sales', money(sales)], ['Refunds', money(refunds)], ['Net', money(sales - refunds), 'total']]);
}

function lossPage(products, w, params) {
  const demo = peekDemo(), list = demo ? demo.writeoffs.filter(x => x.status === 'posted' && F.postedIso(x) >= w.from && F.postedIso(x) <= w.to) : [];
  const cents = v => money(Math.round(Number(v || 0) * 100));
  const rows = list.map(x => ({cells: [
    nameCell({title: x.product, sub: `${x.batch} · ${x.postedOn || ''}`, image: (products.find(p => p.name === x.product) || {}).image || '', sr: x.batch, route: 'f40.damage-record', query: {wo: x.id}}),
    textCell(x.condition || x.reason || ''), numCell(String(x.qty)), numCell(cents(x.unitCost)), numCell(cents(x.value))]}));
  return reportPage('Stock losses', w, 'Written off', 'Units lost times what each unit cost.',
    pagedTable({label: 'Stock losses', cols: [['Product', 'minmax(0,2fr)'], ['Why', 'minmax(0,1.2fr)'], ['Units lost', 'minmax(0,0.8fr)'], ['Cost per unit', 'minmax(0,1fr)'], ['Loss', 'minmax(0,1fr)']], rows, page: params.get('page'), noun: ['write-off', 'write-offs'],
      empty: {title: 'No stock written off in this period', text: 'Posted write-offs from Inventory appear here.'}}),
    list.length && [['Units lost', String(sumOf(list, 'qty'))], ['Loss', cents(list.reduce((n, x) => n + Number(x.value || 0), 0)), 'total']]);
}

function render({route, found, params}) {
  return loadDemo().then(() => Promise.all([loadCtx(), loadJson('catalog.json'), loadPricing()])).then(([ctx, cat, pricing]) => {
    buildFrame(ctx, route); bindRanges();
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (!ctx.me || !(can(ctx.me.name, 'finance.view', ctx.T) || can(ctx.me.name, 'costs.view', ctx.T))) {
      showMain('<div class="list-page">' + pageHead({title: 'Business reports', lead: SUB}) + emptyBlock({title: 'Your role cannot open reports', text: 'Reports show costs and margins. Ask the owner or a store manager.'}) + '</div>'); ready(); return;
    }
    const w = windowOf(params, {from: '2026-10-01', to: TODAY});
    const products = catalogOf(pricing, cat.products).map(p => applyStored(pricing, p)), S = loadSales();
    showMain(route === MARGIN ? marginPage(S, products, w, params) : route === DAYS ? daysPage(S, w, params) : route === LOSS ? lossPage(products, w, params) : listPage());
    ready();
  });
}

mount({defaultRoute: LIST, render});
