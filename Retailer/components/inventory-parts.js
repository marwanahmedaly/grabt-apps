// What every Inventory screen shares (design system, samples system/look/ inventory, putaway and batch): the page title with "Add stock"
// and the three dots, the tabs, the words a batch's status is written in, the product photo, the cells of a table, the one list (search
// and filters that start on all, the table at the full width, five rows to a page) and the page of one record.
import {alertDaysOf, urgentDaysOf} from './alert-days.js';
import {button} from './ui.js';
import {pageHead, moreMenu, nameCell, panel, panelHead, facts, part, wide} from './retail-parts.js';
import {twoCell} from './list-parts.js';
import {whyNoOffer} from './offers-data.js';
import {sectionNav} from './section-nav.js';
import {loadDemo, available, daysUntil, showDate, TODAY} from './demo-data.js';
import {loadPricing, catalogOf, applyStored} from './pricing-data.js';
import {loadPurchasing} from './purchasing-data.js';
import {loadJson} from './data.js';
import {hereName, isWarehouse, HERE, SOURCE} from './place.js';

export {nameCell, panel, panelHead, facts, part, wide, moreMenu};
export * from './list-parts.js';

// The saved stock, the products (for their photo, price and name) and the purchase orders (for where a batch came from).
export function loadInventory() {
  return Promise.all([loadDemo(), loadPricing(), loadJson('catalog.json'), loadPurchasing()]).then(([demo, pricing, cat, P]) =>
    ({demo, pricing, P, products: catalogOf(pricing, cat.products).map(p => applyStored(pricing, p))}));
}
export const productOf = (ctx, codeOrName) => ctx.products.find(p => p.code === codeOrName || p.name === codeOrName) || null;
export const photoOf = (ctx, codeOrName) => productOf(ctx, codeOrName)?.image || '';

/* ---------- words ---------- */
// The status of a batch in a place, in the design system's words: [tone, word, filter value].
export function batchState(b) {
  const days = b.iso ? daysUntil(b.iso) : null;
  if (days !== null && days < 0) return ['danger', 'Expired', 'expired'];
  if (b.location === 'Receiving bay') return ['warning', 'To shelve', 'shelve'];
  if (days === null) return ['danger', 'No date', 'missing'];
  if (days <= urgentDaysOf(b.category)) return ['danger', 'Urgent', 'urgent'];
  if (days <= alertDaysOf(b.category)) return ['warning', 'Expiring', 'at-risk'];
  if (b.onHand > 0 && available(b) === 0) return ['neutral', 'On hold', 'held'];
  return ['success', 'Healthy', 'healthy'];
}
export function inDays(iso) {
  const n = daysUntil(iso);
  if (n < -1) return `${-n} days ago`;
  return n === -1 ? 'Yesterday' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
}

/* ---------- cells ---------- */
export const expiryCell = b => twoCell(b.iso ? showDate(b.iso) : 'Not entered', b.iso && daysUntil(b.iso) <= 60 ? inDays(b.iso) : '');
// The first column of a stock table: the product's photo and name, a line under it, and the page the name opens.
export const stockName = (ctx, {product, sub, route = '', query = null, sr = ''}) => nameCell({title: product, sub, image: photoOf(ctx, product), route, query, sr});
export const batchLink = (code, location) => ({route: 'f2.batch-record', query: {batch: code, location: location || ''}});

// What can be done with one batch where it is (the Batches tab, the batch table of a product). Each choice opens its own form with the batch
// already chosen. O: the saved offers.
export function batchMenu(demo, O, b) {
  const key = demo.stock.filter(x => x.code === b.code).length > 1 ? `${b.code}@${b.location}` : b.code;
  const free = available(b), bay = b.location === 'Receiving bay';
  const task = demo.tasks.find(t => t.status === 'open' && t.batch === b.code && t.from === b.location);
  return [
    bay && task ? {label: 'Put away', icon: 'move', route: 'f34.putaway-draft', query: {task: task.id, qty: '', src: '', destScan: ''}} : null,
    !bay && free > 0 ? {label: 'Move stock', icon: 'move', route: 'f35.move-detail', query: {batch: key}} : null,
    !bay && free > 0 ? {label: 'Record a loss', icon: 'trash', route: 'f40.damage-draft', query: {batch: key, cond: '', hold: '', qty: '', reason: '', evidence: ''}} : null,
    free > 0 ? {label: 'Hold units', icon: 'pause', route: 'f41.hold-draft', query: {batch: key, qty: ''}} : null,
    !whyNoOffer(O, demo, b.code) ? {label: 'Put on offer', icon: 'percent', route: 'f5.request-discount', query: {batch: b.code, from: 'inventory'}} : null,
    b.iso ? {label: 'Edit batch', icon: 'pencil', route: 'f2.edit-batch', query: {batch: b.code, location: b.location}} : {label: 'Add expiry date', icon: 'calendar', route: 'f2.edit-batch', query: {batch: b.code, location: b.location}},
  ];
}

/* ---------- the head of the Inventory tabs ---------- */
const ACTIONS = [
  {label: 'Move stock', icon: 'move', route: 'f35.move-stock'},
  {label: 'Record a loss', icon: 'trash', route: 'f40.damage-draft', query: {batch: '', cond: '', hold: '', qty: '', reason: '', evidence: ''}},
  {label: 'Hold units', icon: 'pause', route: 'f41.hold-draft', query: {qty: ''}},
  {label: 'Record a recall', icon: 'alert', route: 'f41.recall-draft'},
  {label: 'Start a stock count', icon: 'check', route: 'f38.create-count-start', query: {type: '', loc: ''}},
  {label: 'Ask the warehouse for stock', icon: 'truck', route: 'f36.transfer-draft', query: {wb: '', qty: '', reason: '', need: '', edit: ''}},
  {label: 'Import a stock file', icon: 'upload', route: 'f14.upload-a-stock-file'},
  {label: 'Storage locations', icon: 'box', route: 'f24.hierarchy-home', query: {branch: HERE, from: 'inventory'}},
];
export const ADD_STOCK = 'f1.choose-a-product';
// main: false leaves "Add stock" out (an empty list carries it instead).
export function inventoryHead({main = true} = {}) {
  return pageHead({title: 'Inventory', lead: `${hereName()} · ${TODAY.label}`,
    mainHtml: main ? button({label: 'Add stock', variant: 'primary', route: ADD_STOCK, lead: 'plus'}) : '',
    // The central warehouse asks itself for nothing.
    menuHtml: moreMenu('page-more', 'Inventory actions', HERE === SOURCE ? ACTIONS.filter(a => a.route !== 'f36.transfer-draft') : ACTIONS)});
}
export const tabsFor = key => sectionNav('inventory', key);

/* ---------- two views on one page ---------- */
// A tab's list (or one record of it) on a page that also holds forms: it sits beside the form's wrapper (#page), and only one of the
// two shows. An empty html goes back to the form.
export function showTab(html, cls = 'list-page') {
  const form = document.getElementById('page');
  let view = document.getElementById('tab-view');
  if (!view) { view = document.createElement('div'); view.id = 'tab-view'; form.before(view); }
  view.className = html ? cls : '';
  view.innerHTML = html;
  view.hidden = !html;
  form.hidden = !!html;
}
