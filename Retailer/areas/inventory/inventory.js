// Inventory, the Batches tab (design system, sample system/look/ inventory). One page serves every f2.* list state: four figures with their
// change, a search and two filters that start on all, and one table of the saved batches, the soonest to expire first. A batch's name opens
// the batch; its actions are behind the row's three dots and stay in Inventory.
// Scenario = named state in flows.json. URL parameters (q, status, location, page) adjust it.
import {alertDaysOf, expiringName} from '../../components/alert-days.js';
import {mount} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {button, emptyBlock, messageCard, skeletonCard, toast} from '../../components/ui.js';
import {figures, change} from '../../components/retail-parts.js';
import {daysUntil, isoOf, TODAY, CURRENT_USER, LOCATIONS} from '../../components/demo-data.js';
import {hereName, isWarehouse} from '../../components/place.js';
import {loadOffers} from '../../components/offers-data.js';
import {loadJson} from '../../components/data.js';
import {loadInventory, inventoryHead, tabsFor, filterBar, optionsOf, shownRows, pagedTable, noMatch, batchState, stockName, batchLink, expiryCell, statusCell, textCell, numCell, menuCell, dayKey, money, batchMenu, ADD_STOCK} from '../../components/inventory-parts.js';
import {seesCost} from '../../components/access.js';

const DEFAULT_ROUTE = 'f2.view-inventory';
const STATUS_OPTIONS = optionsOf('All statuses', [['urgent', 'Urgent'], ['at-risk', 'Expiring'], ['expired', 'Expired'], ['missing', 'No date'], ['shelve', 'To shelve'], ['held', 'On hold'], ['healthy', 'Healthy']].map(([value, label]) => ({value, label})));

// The scenario's preset from flows.json, overridden by the address.
function resolveView(found, params) {
  const preset = (found && found.state.view) || {};
  const pick = (key, fallback) => (params.has(key) ? params.get(key) : (preset[key] ?? fallback));
  return {q: String(pick('q', '')).trim(), status: pick('status', 'all'), location: pick('location', 'all'), page: Number(pick('page', 1)) || 1,
    flags: preset.flags || {}, received: !!preset.received, toast: preset.toast || false};
}

// Soonest first: past dates, then dates ahead; a batch with no date sits after the ones that expire within five days.
const urgency = b => (b.iso ? daysUntil(b.iso) : 5.5);

// The units written off in the seven days up to today, against the seven days before.
function lost(demo) {
  const today = dayKey(isoOf(TODAY.day, TODAY.month)), week = dayKey(isoOf(TODAY.day - 6, TODAY.month)), before = dayKey(isoOf(TODAY.day - 13, TODAY.month));
  const sum = (from, to) => demo.writeoffs.filter(w => w.status === 'posted' && dayKey(w.postedOn) >= from && dayKey(w.postedOn) <= to).reduce((n, w) => n + w.value, 0);
  const now = sum(week, today), last = sum(before, week - 1), by = now - last;
  return {now, move: by ? change(by < 0 ? 'good' : 'bad', by < 0 ? 'down' : 'up', money(Math.abs(by))) : change('plain', '', 'Same'), note: by ? 'than last week' : 'as last week'};
}

function figuresHtml(demo) {
  const held = demo.stock.filter(b => b.onHand > 0);
  const soon = held.filter(b => b.iso && daysUntil(b.iso) >= 0 && daysUntil(b.iso) <= alertDaysOf(b.category)).length;
  const value = held.reduce((n, b) => n + b.onHand * (Number(b.cost) || 0), 0);
  const unpriced = held.filter(b => !Number(b.cost)).length;
  const l = lost(demo), products = new Set(held.map(b => b.productCode)).size;
  return figures('Stock today', [
    {name: 'Batches in stock', value: String(held.length), note: `of ${products} ${products === 1 ? 'product' : 'products'}`},
    {name: expiringName(), value: String(soon), note: soon === 1 ? 'batch to sell soon' : 'batches to sell soon', route: DEFAULT_ROUTE, query: {status: 'at-risk'}},
    ...(seesCost() ? [{name: 'Value at cost', value: money(value), note: unpriced ? `${unpriced} without a cost` : isWarehouse() ? 'in this warehouse' : 'in this branch'},
      {name: 'Lost this week', value: money(l.now), move: l.move, note: l.note, route: 'f40.loss-home'}] : []),
  ]);
}

let built = false;
function buildShell(route) {
  document.getElementById('app').innerHTML = shellHtml({route, crumb: hereName(), user: CURRENT_USER.role,
    content: '<div class="list-page" id="inventory"></div>'});
  bindShell();
  built = true;
}

function render({route, found, params}) {
  return Promise.all([loadInventory(), loadJson('receive.json')]).then(([ctx, receive]) => {
    if (!built) buildShell(route);
    const page = document.getElementById('inventory');
    document.getElementById('toast-slot').innerHTML = '';
    if (!found || !found.state.view) {
      page.innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      page.firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const view = resolveView(found, params), {demo} = ctx;
    const none = view.flags.empty || (!view.flags.error && !view.flags.loading && !demo.stock.length);
    let body;
    if (view.flags.error) {
      body = messageCard({title: 'Inventory could not be loaded', text: 'Your stock has not changed. Check your connection and try again.', actions: button({label: 'Try again', variant: 'primary', route: DEFAULT_ROUTE})});
    } else if (view.flags.loading) {
      body = skeletonCard() + '<p class="card-text">Loading inventory…</p>';
    } else if (none) {
      body = emptyBlock({title: 'No batches yet', text: 'Add your first batch to start tracking stock and expiry dates.', lead: 'box',
        action: button({label: 'Add stock', variant: 'primary', route: ADD_STOCK, lead: 'plus'})});
    } else {
      const O = loadOffers();
      const rows = demo.stock.slice().sort((a, b) => urgency(a) - urgency(b)).map(b => {
        const state = batchState(b);
        return {text: `${b.product} ${b.code}`, f: {status: state[2] === 'urgent' ? ['urgent', 'at-risk'] : state[2], location: b.location}, cells: [
          stockName(ctx, {product: b.product, sub: `Batch ${b.code}`, ...batchLink(b.code, b.location), sr: `batch ${b.code}, ${b.location}`}),
          textCell(b.location),
          numCell(String(b.onHand), b.held ? `${b.held} on hold` : ''),
          expiryCell(b),
          statusCell(state),
          menuCell(`batch-${b.code}-${b.location.replace(/\W+/g, '-')}`, `Actions for batch ${b.code}, ${b.location}`, batchMenu(demo, O, b)),
        ]};
      });
      const places = [...new Set([...LOCATIONS, ...demo.stock.map(b => b.location)])];
      body = figuresHtml(demo) +
        filterBar({q: view.q, search: 'Search product or batch number', filters: [
          {id: 'status', label: 'Status', value: view.status, options: STATUS_OPTIONS},
          {id: 'location', label: 'Location', value: view.location, options: optionsOf('All locations', places)}]}) +
        pagedTable({label: 'Batches in stock', page: view.page, noun: ['batch', 'batches'],
          cols: [['Batch', 'minmax(0,2.2fr)'], ['Location', 'minmax(0,1.2fr)'], ['Units', 'minmax(0,0.7fr)'], ['Expires', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']],
          rows: shownRows(rows, {q: view.q, picked: {status: view.status, location: view.location}}), empty: noMatch(DEFAULT_ROUTE)});
    }
    page.innerHTML = inventoryHead({main: !none && !view.flags.error}) + tabsFor('stock') + body;
    // A message after a saved delivery, closed by its own button.
    if (view.toast && !view.flags.error && !view.flags.loading) {
      const text = typeof view.toast === 'string' ? view.toast : params.get('ref') ? `Stock received · ${params.get('ref')}` : receive.toast;
      document.getElementById('toast-slot').innerHTML = toast(text, view.received && params.get('put') !== '' ? {action: {label: 'Put away this stock', route: 'f34.putaway-queue'}} : {});
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: DEFAULT_ROUTE, render});
