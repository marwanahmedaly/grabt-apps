// One product (design system, sample system/look/ item): flow 12 states f12.view-product-details and f12.view-a-newly-added-product.
// The page says where the units are, lists its batches, what it costs and earns, what it sold this week and its price history. "Add stock"
// is the main action; changing the price or the product, ordering more and archiving sit behind the three dots. Prices, units and the
// archive state live in components/pricing-data.js; stock and cost come from the inventory store.
// The product comes from the URL (product=P-00x) or from the state's view.
import {acts} from '../../components/access.js';
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, chip, emptyBlock, notice, dialog, toast, linkAction} from '../../components/ui.js';
import {pageHead, moreMenu, nameCell, panel, facts, part, wide, split, columns} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, menuCell, twoCell, money, dayText} from '../../components/list-parts.js';
import {batchState, batchMenu, expiryCell, batchLink} from '../../components/inventory-parts.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {showDate} from '../../components/demo-data.js';
import {marginOf} from '../../components/vat.js';
import {loadSales, reservedFor} from '../../components/sales-data.js';
import {loadOffers} from '../../components/offers-data.js';
import {loadPurchasing, supplierNamesOf, inReceivingOf, inboundOf, targetOf, pointOf} from '../../components/purchasing-data.js';
import {receiptOf} from '../../components/batch-history.js';
import {isWarehouse} from '../../components/place.js';
import {linesOf, onHandOf, daysBack, soldBetween, weekChange, expired} from '../../components/product-facts.js';
import {loadAll, catalogOf, applyStored, currentPrice, scheduled, inForce, costOf, marginPct, cancelScheduled, setArchived, plural, isCounted, TODAY_ISO} from '../../components/pricing-data.js';
import {seesCost} from '../../components/access.js';

const DEFAULT_ROUTE = 'f12.view-product-details';
const LIST_ROUTE = 'f12.browse-products';
const ADD_STOCK_ROUTE = 'f1.choose-a-product';
const EDIT_ROUTE = 'f13.edit-product-details';

let dataPromise = null;
function loadData() {
  if (!dataPromise) dataPromise = Promise.all([loadJson('catalog.json'), loadAll(), loadOffers()]).then(([catalog, [pricing, demo], offers]) => ({catalog, pricing, demo, offers}));
  return dataPromise;
}

let built = false;
function buildShell(d, route) {
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + d.catalog.branch, user: d.catalog.user, content: '<div id="content"></div><div id="toast-slot"></div>'});
  bindShell();
  built = true;
}

// "40 cups", "1 loaf", "12 kg".
const unitsOf = (unit, n) => (unit === 'Kilogram' ? `${n} kg` : `${n} ${(n === 1 ? unit : plural(unit)).toLowerCase()}`);
const link = (label, route, query) => linkAction({route, query, label, className: 'link-action'});

// Where the units are right now, and what is coming.
function stockPart(d, p) {
  const P = loadPurchasing(), S = loadSales(), code = p.code, unit = p.unit || 'Piece';
  const lines = linesOf(d.demo, code);
  const total = onHandOf(d.demo, code);
  const bay = inReceivingOf(d.demo, code);
  const held = lines.reduce((n, b) => n + (b.held || 0), 0);
  const out = lines.filter(b => b.location !== 'Receiving bay');
  const past = out.filter(expired).reduce((n, b) => n + Math.max(0, b.onHand - (b.held || 0)), 0);
  const undated = out.filter(b => !b.iso).reduce((n, b) => n + Math.max(0, b.onHand - (b.held || 0)), 0);
  const reserved = Math.min(reservedFor(code, S), Math.max(0, total - bay - held - past - undated));
  const free = Math.max(0, total - bay - held - past - undated - reserved);
  const parts = [{name: 'Free to sell', value: free, tone: 'orange'}, {name: 'Reserved for orders', value: reserved, tone: 'dark'}, {name: 'Waiting to be put away', value: bay, tone: 'tint'},
    {name: 'On hold', value: held, tone: 'red'}, {name: 'No expiry date', value: undated, tone: 'quiet'}, {name: 'Expired', value: past, tone: 'red'}]
    .filter((x, i) => i < 3 || x.value > 0).map(x => ({...x, text: String(x.value), note: ''}));
  const point = pointOf(P, code), target = targetOf(P, code);
  return part('stock', 'Stock', 'Where the units are right now.',
    panel(`<p class="lead-total"><strong>${esc(unitsOf(unit, total))}</strong><span>On hand in this ${isWarehouse() ? 'warehouse' : 'branch'}</span></p>` + split('Where the units are', parts) +
      `<div class="panel-rule">${facts([['Reorder when', point ? `${point} or fewer` : 'No plan yet'], ['Order up to', target ? String(target) : 'No plan yet'], ['On the way', String(inboundOf(P, code))]])}</div>`),
    p.archived ? '' : button({label: 'Order more', variant: 'ghost', route: 'f31.po-new', query: {product: code}, lead: 'truck'}));
}

// The batches of the product, the one that expires first at the top.
function batchesPart(d, p, params) {
  const P = loadPurchasing();
  const lines = linesOf(d.demo, p.code).slice().sort((a, b) => (a.iso || '9999').localeCompare(b.iso || '9999'));
  const received = b => {
    const got = receiptOf(P, b.code);
    return got ? `Received ${showDate(got.receipt.on)}` : b.added ? `Received ${b.added.on}` : '';
  };
  const rows = lines.map(b => ({cells: [
    nameCell({title: b.code, sub: received(b), ...batchLink(b.code, b.location)}),
    textCell(b.location), numCell(String(b.onHand), b.held ? `${b.held} on hold` : ''), expiryCell(b), statusCell(batchState(b)),
    menuCell(`batch-${b.code}-${b.location.replace(/\W+/g, '-')}`, `Actions for batch ${b.code}, ${b.location}`, batchMenu(d.demo, d.offers, b)),
  ]}));
  return wide('batches', 'Batches', rows.length ? 'The one that expires first is at the top.' : '', pagedTable({label: `Batches of ${p.name}`, rows, page: params.get('bp'), param: 'bp', noun: ['batch', 'batches'],
    cols: [['Batch', 'minmax(0,1.6fr)'], ['Location', 'minmax(0,1.2fr)'], ['Units', 'minmax(0,0.7fr)'], ['Expires', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']],
    empty: {title: 'No batches in stock', text: 'A batch shows here when you add stock or receive an order.', lead: 'box'}}));
}

// What it costs, what it earns, and who it is bought from.
function pricePart(d, p, rec) {
  const price = currentPrice(rec), cost = costOf(d.demo, p.code), unit = rec.unit.toLowerCase();
  const wait = scheduled(rec).sort((a, b) => a.date.localeCompare(b.date))[0];
  const suppliers = supplierNamesOf(loadPurchasing(), p.code);
  const next = wait ? `<small class="block">Next: ${esc(money(wait.price))} from ${esc(showDate(wait.date))}. ${link('Cancel scheduled price', 'f12.cancel-scheduled-price', {product: p.code, id: String(wait.id)})}</small>` : '';
  const showCost = seesCost(); // cost and margin are for the roles the table names (plan, section 7)
  return part('price', showCost ? 'Price and cost' : 'Price', showCost ? 'What you charge and what you earn.' : 'What you charge.',
    panel(facts([
      ['Regular price', `${esc(money(price))} per ${esc(unit)}${next}`],
      ...(showCost ? [['Cost', cost === null ? 'Not recorded' : `${esc(money(cost))} per ${esc(unit)}`],
        ['Margin before VAT', cost === null ? 'Not known yet' : `${esc(marginPct(cost, Number(price)))}% · ${esc(money(marginOf(Number(price), cost)))}`]] : []),
      [suppliers.length > 1 ? 'Suppliers' : 'Supplier', suppliers.length ? esc(suppliers.join(', ')) : 'Not linked'],
      ['Barcode', p.barcode ? esc(p.barcode) : 'Not recorded'],
      ['Units in one case', !isCounted(rec.unit) ? 'Sold by weight' : rec.perCase ? String(rec.perCase) : 'Not set'],
    ])),
    p.archived ? '' : button({label: 'Change price', variant: 'ghost', route: EDIT_ROUTE, query: {product: p.code, focus: 'price'}, lead: 'pencil'}));
}

// Units sold on each of the last seven days.
function salesPart(p) {
  const S = loadSales();
  const day = (iso, form) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', {weekday: form, timeZone: 'UTC'});
  const data = [6, 5, 4, 3, 2, 1, 0].map(n => { const iso = daysBack(n); return {short: day(iso, 'short'), long: day(iso, 'long'), values: [soldBetween(S, p.code, iso, iso)]}; });
  const w = weekChange(S, p.code);
  const said = !w.now ? 'In the last seven days' : !w.before ? 'None the week before' : w.way ? `${w.way === 'up' ? 'Up' : 'Down'} ${w.text} on the week before` : 'The same as the week before';
  return part('sales', 'Sales', 'The last seven days.',
    panel(columns({id: 'chart-product', label: `Units of ${p.name} sold each day`, total: `${w.now} sold`, totalLabel: said, format: v => `${v} sold`, strong: 6, data})));
}

// Every price the product has had, the latest first.
function historyPart(p, rec, params) {
  const live = inForce(rec).sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id).slice(-1)[0];
  const rows = rec.history.filter(h => !h.cancelled).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).map(h => {
    const cost = h.cost && seesCost() ? (h.costFrom ? `Cost ${money(h.costFrom)} to ${money(h.cost)}` : `Cost ${money(h.cost)}`) + (h.batch ? `, batch ${h.batch}` : '') : '';
    return {cells: [
      twoCell(money(h.price), h.date > TODAY_ISO ? 'Not started yet' : h === live ? 'In force' : ''),
      textCell(dayText(h.date)),
      textCell(h.reason, cost),
      textCell(h.by),
    ]};
  });
  return wide('price-history', 'Price history', 'A past sale keeps the price it was sold at.',
    pagedTable({label: 'Price history', rows, page: params.get('ph'), param: 'ph', noun: ['price', 'prices'], cols: [['Price', 'minmax(0,1fr)'], ['From', 'minmax(0,1fr)'], ['Why', 'minmax(0,1.6fr)'], ['By', 'minmax(0,1fr)']]}));
}

function detailContent(d, p, rec, params) {
  const archived = !!(rec && rec.archived);
  const actions = [
    archived ? null : {label: 'Change price', icon: 'pencil', route: EDIT_ROUTE, query: {product: p.code, focus: 'price'}},
    {label: 'Edit product', icon: 'pencil', route: EDIT_ROUTE, query: {product: p.code}},
    archived ? null : {label: 'Order more', icon: 'truck', route: 'f31.po-new', query: {product: p.code}},
    archived ? null : {label: 'Replenishment plan', icon: 'layers', route: 'f30.reorder-home'},
    archived ? null : {label: 'Where it is sold', icon: 'store', route: 'f75.sell-as', query: {product: p.code}},
    archived || !acts('product.change') ? null : {label: 'Archive product', icon: 'trash', open: 'archive', danger: true},
  ];
  const unit = (rec ? rec.unit : p.unit || '').toLowerCase();
  const lead = (archived ? chip('neutral', 'Archived') : '') + `<span>${esc([p.category, unit ? `sold by the ${unit}` : '', p.code].filter(Boolean).join(' · '))}</span>`;
  const head = pageHead({back: {label: 'Products', route: LIST_ROUTE}, title: p.name, image: p.image || '', leadHtml: lead,
    mainHtml: archived ? button({label: 'Restore product', variant: 'primary', route: 'f12.restore-product', query: {product: p.code}})
      : button({label: 'Add stock', variant: 'primary', route: ADD_STOCK_ROUTE, query: {product: p.code}, lead: 'plus'}),
    menuHtml: rec ? moreMenu('page-more', 'Product actions', actions) : ''});
  return `<div class="record-page">` + head +
    (archived ? notice({title: 'This product is archived', text: 'It is left out of the catalog and of new stock. Its batches, sales and history are kept.', tone: 'warning'}) : '') +
    stockPart(d, p) + batchesPart(d, p, params) +
    (rec ? pricePart(d, p, rec) + salesPart(p) + historyPart(p, rec, params) : '') +
    `</div>`;
}

const SAVED = {cancel: 'Scheduled price cancelled.', restored: 'Product restored.'};

function render({route, found, params}) {
  return loadData().then(d => {
    if (!built) buildShell(d, route);
    const main = document.getElementById('content');
    if (!found || !found.state.view) {
      main.innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      main.firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const view = found.state.view;
    const code = params.get('product') || view.product || 'P-001';
    const all = catalogOf(d.pricing, d.catalog.products);
    const base = all.find(x => x.code === code) || (code === d.catalog.newProduct.code ? d.catalog.newProduct : all.find(x => x.code === 'P-001') || all[0]);
    const p = applyStored(d.pricing, base);
    const rec = d.pricing.products[p.code] || null;

    // Saving states: the write happens here, once, then the page shows the result.
    if (view.save && rec) {
      if (view.save === 'cancel') { cancelScheduled(d.pricing, p.code, params.get('id')); goTo(DEFAULT_ROUTE, {product: p.code, saved: 'cancel'}); return; }
      if (view.save === 'restore') { setArchived(d.pricing, p.code, false); goTo(DEFAULT_ROUTE, {product: p.code, saved: 'restored'}); return; }
    }

    const saved = params.get('saved');
    main.innerHTML = detailContent(d, p, rec, params) + dialog({
      id: 'archive', title: d.catalog.copy.archive.title.replace('Fresh yogurt', p.name), body: `<p>${esc(d.catalog.copy.archive.text)}</p>`,
      actions: button({label: 'Keep product', variant: 'secondary', route: DEFAULT_ROUTE, query: {product: p.code}}) +
        button({label: 'Archive product', variant: 'primary', route: 'f12.product-archived', query: {product: p.code}}),
    });
    document.getElementById('toast-slot').innerHTML = saved && SAVED[saved] ? toast(SAVED[saved]) : '';
    if (view.overlay === 'archive') openDialogById('archive');
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: DEFAULT_ROUTE, render});
