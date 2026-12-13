// Products list (design system, sample system/look/ products): flow 12 (Product catalog) list states f12.* and the list results of flow 13
// (f13.product-added, f13.product-changes-saved). One page; the scenario is the named state in flows.json, and URL parameters (q, category,
// status, sort, page) adjust it. A product's name opens its page; its actions are behind the row's three dots.
import {mount} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {button, linkAction, emptyBlock, skeletonCard, toast} from '../../components/ui.js';
import {pageHead, moreMenu, nameCell, change} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, numCell, statusCell, menuCell, money} from '../../components/list-parts.js';
import {loadPricing, applyStored, setArchived, catalogOf} from '../../components/pricing-data.js';
import {loadDemo} from '../../components/demo-data.js';
import {loadSales} from '../../components/sales-data.js';
import {onHandOf, stockState, weekChange} from '../../components/product-facts.js';
import {loadJson} from '../../components/data.js';

const DEFAULT_ROUTE = 'f12.browse-products';
const ADD_ROUTE = 'f13.add-a-product';

// The catalog, plus the latest import (flow 21 result states show it as this list, with a toast).
let dataPromise = null;
function loadData() {
  if (!dataPromise) {
    dataPromise = Promise.all([loadJson('catalog.json'), loadJson('import-products.json'), loadPricing(), loadDemo()])
      .then(([cat, imp, pricing, demo]) => ({...cat, latest: imp.latest, latestToast: imp.toast, pricing, demo}));
  }
  return dataPromise;
}

function resolveView(found, params) {
  const preset = (found && found.state.view) || {};
  const pick = (key, fallback) => (params.has(key) ? params.get(key) : (preset[key] ?? fallback));
  return {
    q: String(pick('q', '')).trim(),
    category: pick('category', 'all'),
    status: pick('status', 'all'),
    sort: pick('sort', 'default'),
    page: Number(pick('page', 1)) || 1,
    flags: preset.flags || {},
    latest: !!preset.latest,
    toast: !!preset.toast,
    added: !!preset.added,
    changed: !!preset.changed,
    archived: !!preset.archived,
  };
}

// Every product of the catalog as it is now: the saved price, unit, name and archive state, and the units in stock.
function productsFor(d, view) {
  let list = catalogOf(d.pricing, d.products).map(p => (q => (view.changed && q.code === 'P-001' && !q.edited ? {...q, barcode: d.changedBarcode} : q))(applyStored(d.pricing, p)));
  // The fixture's example new product shows only when no real product was added (a real one is already first in the list).
  if (view.added && !(d.pricing.added || []).length) list = [d.newProduct].concat(list);
  return list.map(p => ({...p, onHand: onHandOf(d.demo, p.code)}));
}

const STATUS_OPTIONS = optionsOf('All statuses', [['In stock', 'In stock'], ['Low stock', 'Low stock'], ['No stock', 'No stock'], ['Archived', 'Archived']].map(([value, label]) => ({value, label})));
const SORT_OPTIONS = [{value: 'default', label: 'Default order'}, {value: 'name', label: 'Name A to Z'}, {value: 'low', label: 'On hand, low to high'}, {value: 'price', label: 'Price, low to high'}];
function sorted(list, key) {
  const by = {name: (a, b) => a.name.localeCompare(b.name), low: (a, b) => a.onHand - b.onHand, price: (a, b) => (Number(a.price ?? Infinity)) - (Number(b.price ?? Infinity))}[key];
  return by ? list.slice().sort(by) : list;
}

const rowActions = p => (p.archived
  ? [{label: 'Restore product', icon: 'undo', route: 'f12.restore-product', query: {product: p.code}}]
  : [{label: 'Change price', icon: 'pencil', route: 'f13.edit-product-details', query: {product: p.code}},
    {label: 'Add stock', icon: 'plus', route: 'f1.choose-a-product', query: {product: p.code}},
    {label: 'Order more', icon: 'truck', route: 'f31.po-new', query: {product: p.code}}]);

function row(S, p) {
  const week = weekChange(S, p.code);
  return {
    text: `${p.name} ${p.barcode || ''} ${p.code}`,
    // "All statuses" lists the products in the catalog; an archived one is found by its status.
    f: {category: p.category, status: p.archived ? 'Archived' : stockState(p.onHand)[1]},
    cells: [
      nameCell({title: p.name, sub: p.category, image: p.image || '', route: 'f12.view-product-details', query: {product: p.code}}),
      numCell(p.price ? money(p.price) : 'Not set'),
      numCell(String(p.onHand)),
      numCell(String(week.now)),
      `<div class="qty">${change(week.tone, week.way, week.text)}</div>`,
      statusCell(p.archived ? ['neutral', 'Archived'] : stockState(p.onHand)),
      menuCell(`product-${p.code}`, `Actions for ${p.name}`, rowActions(p)),
    ],
  };
}

const COLS = [['Product', 'minmax(0,2.2fr)'], ['Price', 'minmax(0,1fr)'], ['On hand', 'minmax(0,0.8fr)'], ['Sold in 7 days', 'minmax(0,1fr)'], ['Change', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']];
const productTable = (rows, page, empty) => pagedTable({label: 'Products', cols: COLS, rows, page, noun: ['product', 'products'], empty});

const head = ({count = null, main = true} = {}) => pageHead({title: 'Products', lead: count === null ? '' : `${count} ${count === 1 ? 'product' : 'products'}`,
  mainHtml: main ? button({label: 'Add product', variant: 'primary', route: ADD_ROUTE, lead: 'plus'}) : '',
  menuHtml: main ? moreMenu('page-more', 'Product actions', [{label: 'Change several prices', icon: 'pencil', route: 'f28.bulk-prices'}, {label: 'Import a list', icon: 'upload', route: 'f21.upload-a-product-csv'}, {label: 'Categories and units', icon: 'settings', route: 'f22.categories'}]) : ''});

function content(d, S, view) {
  if (view.flags.error) {
    return head({main: false}) + emptyBlock({title: d.copy.errorTitle, text: d.copy.errorText, action: button({label: 'Try again', variant: 'primary', route: DEFAULT_ROUTE}), lead: 'alert'});
  }
  if (view.flags.loading) return head({main: false}) + skeletonCard();
  if (view.flags.empty) {
    return head({main: false}) + emptyBlock({title: d.copy.emptyTitle, text: d.copy.emptyText, action: button({label: 'Add product', variant: 'primary', route: ADD_ROUTE, lead: 'plus'}) +
      button({label: 'Import a list', variant: 'secondary', route: 'f21.upload-a-product-csv', lead: 'upload'}), lead: 'box'});
  }
  // The latest import: the imported rows in the same table, with a link back to Products.
  if (view.latest) {
    const rows = d.latest.rows.map(p => row(S, {...p, onHand: onHandOf(d.demo, p.code), image: p.image || ''}));
    return pageHead({back: {label: 'Products', route: DEFAULT_ROUTE}, title: 'Latest import', lead: d.latest.summary}) + productTable(rows, view.page);
  }
  const all = productsFor(d, view);
  const current = all.filter(p => !p.archived);
  const pool = view.status === 'Archived' ? all.filter(p => p.archived) : current;
  const rows = shownRows(sorted(pool, view.sort).map(p => row(S, p)), {q: view.q, picked: {category: view.category, status: view.status}});
  return head({count: current.length}) +
    filterBar({q: view.q, search: 'Search name or barcode', filters: [
      {id: 'category', label: 'Category', value: view.category, options: optionsOf('All categories', d.categories)},
      {id: 'status', label: 'Status', value: view.status, options: STATUS_OPTIONS},
      {id: 'sort', label: 'Sort by', value: view.sort, options: SORT_OPTIONS}]}) +
    productTable(rows, view.page, noMatch(DEFAULT_ROUTE));
}

let built = false;
function buildShell(d, route) {
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + d.branch, user: d.user, content: '<div id="content" class="list-page"></div><div id="toast-slot"></div>'});
  bindShell();
  built = true;
}

function render({route, found, params}) {
  return Promise.all([loadData(), Promise.resolve(loadSales())]).then(([d, S]) => {
    if (!built) buildShell(d, route);
    const main = document.getElementById('content');
    if (!found || !found.state.view) {
      main.innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      main.firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const view = resolveView(found, params);
    // Archiving writes here, once (archiving an archived product changes nothing); the message offers Undo.
    const archivedCode = view.archived ? (params.get('product') || 'P-001') : '';
    if (archivedCode) setArchived(d.pricing, archivedCode, true);
    main.innerHTML = content(d, S, view);
    let message = '';
    if (view.changed && params.get('saved')) message = toast('Product changes saved.');
    else if (view.added && params.get('saved')) message = toast('Product added.');
    else if (view.latest && view.toast) message = toast(d.latestToast);
    else if (view.archived && view.toast) {
      const name = (productsFor(d, view).find(x => x.code === archivedCode) || {name: 'Product'}).name;
      const undo = linkAction({route: 'f12.restore-product', label: 'Undo', sr: 'archive', className: 'link-action toast-action', query: {product: archivedCode}});
      message = toast(d.copy.archive.toast.replace('Fresh yogurt', name)).replace('<button class="toast-close"', undo + '<button class="toast-close"');
    }
    document.getElementById('toast-slot').innerHTML = message;
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: DEFAULT_ROUTE, render});
