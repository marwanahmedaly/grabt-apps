// One batch (design system, sample system/look/ batch), f2.batch-record and f2.edit-batch. The page holds everything about the stock line
// that was opened: what is left, when it expires, where it came from, its product, its offer and its history. Every action on it stays in
// Inventory. Real experience (owner, 25 Nov 2026): all of it is read from the saved data; the edit form starts with the saved values, a
// reason is required, and saving changes the quantity or the expiry date, keeps the change in the history and shows everywhere.
// The cost is not changed here (owner, 26 Nov 2026): prices belong to the product. A moved batch changes its location through a movement.
// The write happens when the record shows with save=1 and a change.
import {alertDaysOf} from '../../components/alert-days.js';
import {isWarehouse} from '../../components/place.js';
import {mount, goTo, setParam} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, breadcrumb, toast, emptyBlock, dateField} from '../../components/ui.js';
import {photo} from '../../components/retail-parts.js';
import {saveDemo, expiryInfo, showDate, daysUntil, available, CURRENT_USER, TODAY} from '../../components/demo-data.js';
import {scanFact, scanInput, setScanField} from '../../components/scan-form.js';
import {hereName} from '../../components/place.js';
import {loadOffers, openOfferOf, stateOf, whyNoOffer, isLive, PRESETS} from '../../components/offers-data.js';
import {loadSales} from '../../components/sales-data.js';
import {wasteForecast, SALES_DAYS} from '../../components/waste-forecast.js';
import {chip} from '../../components/ui.js';
import {bars} from '../../components/retail-parts.js';
import {suppliersFor, supplierOf} from '../../components/purchasing-data.js';
import {currentPrice} from '../../components/pricing-data.js';
import {loadInventory, productOf, photoOf, batchState, inDays, unitsText, money, recordHead, recordPage, factsPanel, leadFigures, historyTable, textLink, part, panel, panelHead, moreMenu} from '../../components/inventory-parts.js';
import {batchHistory, receiptOf} from '../../components/batch-history.js';
import {seesCost} from '../../components/access.js';

const R = {record: 'f2.batch-record', edit: 'f2.edit-batch', list: 'f2.view-inventory'};
const WHOLE0 = /^\d{1,5}$/;

let built = false;
function buildShell(route) {
  const edit = `<div class="form-page" id="edit-page" hidden><div id="crumbs"></div><div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div id="form-view" class="stack page-stack"><section class="form-card"><h2 class="card-title">Batch details</h2><div class="form-grid">` +
    '<div id="batch-facts" class="contents"></div>' + scanInput('qty', 'On hand (units)', 'qty', 'inputmode="numeric"', 'Whole units counted now') +
    '<div id="batch-date" class="contents"></div>' +
    `</div><div class="form-field"><label for="reason">Reason for the change</label><input class="input" id="reason" data-param="reason" data-commit autocomplete="off">` +
    `<p class="field-help">For example: counted again</p></div></section></div><div class="form-footer" id="footer"></div></div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: hereName(), user: CURRENT_USER.role, content: `<div id="record"></div>${edit}`, demoBadge: false});
  bindShell();
  built = true;
}

const offerWords = (offer, demo) => ({approved: 'approved', paused: 'approved, paused', over: 'approved, over', pending: 'waiting for approval', returned: 'returned for changes'})[stateOf(offer, demo)];

// The waste forecast (sample system/look/ batch): the result in one sentence, three figures, and what an offer would change.
function forecastPart(demo, O, offer, line, cost) {
  if (isWarehouse()) return '';
  const live = offer && isLive(offer, demo) ? Number(offer.rate) : 0;
  const f = wasteForecast(demo, loadSales(), line, live);
  if (!f) return '';
  const whole = body => part('forecast', 'Waste forecast', `AI estimate from the last ${SALES_DAYS} days of sales. Updated after each sale.`, body);
  if (f.why) return whole(panel(`<div class="empty-line"><span class="cell-words"><strong>No estimate yet</strong><small>${f.why === 'date' ? 'Add the expiry date to get one.' : 'It needs sales to work from.'}</small></span></div>`));
  const end = showDate(line.iso).replace(` ${TODAY.year}`, '');
  const sentence = f.left ? `About ${f.left} of ${unitsText(f.units)} may be left on ${end}.` : `All ${unitsText(f.units)} should sell before ${end}.`;
  const figure = (value, name, soon) => `<p><strong${soon ? ' class="is-soon"' : ''}>${esc(value)}</strong><span>${esc(name)}</span></p>`;
  const result = panel(`<p class="forecast-line">${chip(f.tone, f.word)}<span>${esc(sentence)}</span></p><div class="lead-figures">` +
    figure(String(f.left), 'Likely left', f.left > 0) + (seesCost() && cost ? figure(money(cost * f.left), 'Cost of what is left') : '') +
    figure(f.perDay < 0.1 ? 'Under 0.1' : f.perDay.toFixed(1).replace(/\.0$/, ''), 'Sold a day') + '</div>');
  // Only the offers that can still be asked for: all of them without an offer, the deeper ones beside a running offer.
  const rates = live ? PRESETS.filter(r => r > live) : !offer && whyNoOffer(O, demo, line.code) ? [] : PRESETS;
  if (!f.left || !rates.length) return whole(result);
  const list = [[live ? `As now, ${live}% off` : 'No offer', live], ...rates.map(r => [`${r}% off`, r])];
  return whole(result + panel(panelHead(live ? 'With a bigger offer' : 'If you put it on offer', 'Units likely left at expiry.') +
    bars('Units likely left, by offer', list.map(([name, rate]) => ({name, value: f.at(rate), text: unitsText(f.at(rate))})))));
}

function recordHtml(ctx, line, params) {
  const {demo, P, pricing} = ctx;
  const O = loadOffers(), offer = openOfferOf(O, line.code), canOffer = !whyNoOffer(O, demo, line.code);
  const key = demo.stock.filter(x => x.code === line.code).length > 1 ? `${line.code}@${line.location}` : line.code;
  const held = line.held || 0, free = available(line), bay = line.location === 'Receiving bay';
  const days = line.iso ? daysUntil(line.iso) : null, soon = days !== null && days >= 0 && days <= alertDaysOf(line.category);
  const task = demo.tasks.find(t => t.status === 'open' && t.batch === line.code && t.from === line.location);
  const here = {batch: line.code, location: line.location};
  const all = {
    putaway: bay && task ? {label: 'Put away', icon: 'move', route: 'f34.putaway-draft', query: {task: task.id, qty: '', src: '', destScan: ''}} : null,
    date: days === null ? {label: 'Add expiry date', icon: 'calendar', route: R.edit, query: here} : null,
    offer: canOffer && !isWarehouse() ? {label: 'Put on offer', icon: 'percent', route: 'f5.request-discount', query: {batch: line.code, from: 'inventory'}} : null,
    move: !bay && free > 0 ? {label: 'Move stock', icon: 'move', route: 'f35.move-detail', query: {batch: key}} : null,
    loss: !bay && free > 0 ? {label: 'Record a loss', icon: 'trash', route: 'f40.damage-draft', query: {batch: key, cond: days !== null && days < 0 ? 'Expired' : '', hold: '', qty: '', reason: '', evidence: ''}} : null,
    hold: free > 0 ? {label: 'Hold units', icon: 'pause', route: 'f41.hold-draft', query: {batch: key, qty: ''}} : null,
    edit: {label: 'Edit batch', icon: 'pencil', route: R.edit, query: here},
  };
  // The next step for this batch is the one orange button; everything else is behind the three dots.
  const next = all.putaway ? 'putaway' : all.date ? 'date' : days !== null && days < 0 && all.loss ? 'loss' : soon && all.offer ? 'offer' : all.move ? 'move' : 'edit';
  const main = all[next];
  const mainHtml = button({label: main.label, variant: 'primary', route: main.route, query: main.query, lead: main.icon});
  const menu = moreMenu('page-more', 'Batch actions', ['move', 'loss', 'hold', 'offer', 'edit'].filter(k => k !== next && !(k === 'edit' && next === 'date')).map(k => all[k]));

  const state = batchState(line), product = productOf(ctx, line.productCode);
  const receipt = receiptOf(P, line.code);
  const supplier = receipt ? supplierOf(P, receipt.order.supplier) : suppliersFor(P, line.productCode)[0] || null;
  const received = receipt ? `${showDate(receipt.receipt.on)} · ${receipt.receipt.by}` : line.added ? `${line.added.on} · ${line.added.by}` : 'Not recorded';
  const cost = Number(line.cost) || 0;
  const shelfPrice = product && pricing.products[product.code] ? Number(currentPrice(pricing.products[product.code])) : product ? Number(product.price) : 0;
  const mine = demo.stock.filter(b => b.productCode === line.productCode && b.onHand > 0);

  const figures = leadFigures([
    [String(line.onHand), 'On hand'], [String(held), 'On hold'], [String(free), 'Free to sell'],
    days === null ? ['—', 'No expiry date yet', true] : [days < 0 ? 'Past' : days === 0 ? 'Today' : `${days} ${days === 1 ? 'day' : 'days'}`, `${days < 0 ? 'Expired' : 'Expires'} ${showDate(line.iso)}`, days <= 5],
  ]);
  const details = factsPanel([
    ['Received', received],
    ['Purchase order', receipt ? textLink(receipt.order.id, 'f31.po-record', {po: receipt.order.id}) : 'No order', receipt ? 'html' : ''],
    ['Supplier', supplier ? supplier.name : 'Not recorded'],
    seesCost() ? ['Cost', cost ? `${money(cost)} each` : 'Not recorded'] : null,
    seesCost() ? ['Value at cost', cost ? money(cost * line.onHand) : 'Not recorded'] : null,
    ['Shelf price', shelfPrice ? `${money(shelfPrice)} each` : 'Not recorded'],
    line.note ? ['Note', line.note] : null,
  ].filter(Boolean));
  const elsewhere = demo.stock.filter(b => b.code === line.code && b !== line);
  const productPart = product ? part('product', 'Product', 'The product this batch belongs to.',
    `<a class="panel linked" href="#" data-route-to="f12.view-product-details" data-query="${esc(new URLSearchParams({product: product.code}).toString())}">${photo(photoOf(ctx, product.code))}` +
    `<span class="cell-words"><strong>${esc(product.name)}</strong><small>${esc(`${product.category} · ${unitsText(mine.reduce((n, b) => n + b.onHand, 0))} on hand in ${new Set(mine.map(b => b.code)).size} ${new Set(mine.map(b => b.code)).size === 1 ? 'batch' : 'batches'}`)}</small></span><span class="linked-end">Open product</span></a>`) : '';
  const offerPart = offer ? part('offer', 'Offer', 'The lower price on this batch.',
    panel(`<div class="empty-line"><span class="cell-words"><strong>${esc(`${offer.id} · ${offer.rate}% off · ${offerWords(offer, demo)}`)}</strong><small>An approved offer lowers the price at the till and in the shop.</small></span>${button({label: 'View offer', variant: 'secondary', route: 'f8.discount-detail', query: {offer: offer.id}})}</div>`))
    : all.offer && soon ? part('offer', 'Offer', 'Sell it before it expires.',
      panel(`<div class="empty-line"><span class="cell-words"><strong>Not on offer</strong><small>An approved offer lowers the price at the till and in the shop.</small></span>${button({label: 'Put on offer', variant: 'secondary', route: all.offer.route, query: all.offer.query, lead: 'percent', aria: `Put on offer, batch ${line.code}`})}</div>`)) : '';
  const places = elsewhere.length ? part('places', 'Other places', 'The rest of this batch.', factsPanel(elsewhere.map(b => [b.location, textLink(unitsText(b.onHand), R.record, {batch: b.code, location: b.location}), 'html']))) : '';

  return recordPage(
    recordHead({back: {label: 'Inventory', route: R.list}, image: photoOf(ctx, line.productCode), title: line.product, state, line: `Batch ${line.code} · ${line.location}`, mainHtml, menuHtml: menu}),
    part('units', 'This batch', 'What is left of it, and when it expires.', figures + details),
    forecastPart(demo, O, offer, line, cost),
    productPart, places, offerPart,
    historyTable(batchHistory(ctx, line.code), {page: params.get('hp') || 1}),
  );
}

function render({route, params}) {
  return loadInventory().then(ctx => {
    const {demo} = ctx;
    if (!built) buildShell(route);
    const el = id => document.getElementById(id);
    el('edit-page').hidden = true; el('record').innerHTML = '';
    el('toast-slot').innerHTML = '';
    const line = demo.stock.find(b => b.code === params.get('batch') && b.location === params.get('location')) || demo.stock.find(b => b.code === params.get('batch')) || (params.has('batch') ? null : demo.stock[0]) || null;
    if (!line) {
      el('record').innerHTML = recordPage(recordHead({back: {label: 'Inventory', route: R.list}, title: 'Batch not found'}),
        emptyBlock({title: 'Batch not found', text: 'Open a batch from Inventory.', action: button({label: 'Back to Inventory', variant: 'secondary', route: R.list}), lead: 'box'}));
      document.body.dataset.ready = 'true';
      return;
    }
    const id = {batch: line.code, location: line.location};
    // The edited values: the address, else the saved ones.
    const v = {qty: params.has('qty') ? params.get('qty').trim() : String(line.onHand), exp: params.has('exp') ? params.get('exp') : (line.iso || ''), reason: params.get('reason') || ''};
    const held = line.held || 0;
    const qtyOk = WHOLE0.test(v.qty) && Number(v.qty) >= held;
    const changed = qtyOk && (Number(v.qty) !== line.onHand || v.exp !== (line.iso || ''));
    const valid = qtyOk && v.reason.trim() !== '' && changed;
    if (route === R.record && params.get('save') === '1' && valid) {
      const before = {qty: line.onHand, exp: line.iso || ''};
      const info = expiryInfo(v.exp);
      Object.assign(line, {onHand: Number(v.qty), iso: v.exp, ...info, action: info.status === 'Missing expiry date' ? 'Record expiry date' : (info.status === 'Healthy' ? 'View product' : 'Review batch')});
      line.history = [{on: TODAY.label, by: CURRENT_USER.name, reason: v.reason.trim(), before, after: {qty: line.onHand, exp: v.exp}}, ...(line.history || [])];
      saveDemo(demo);
      goTo(R.record, {...id, toast: 'updated'});
      return;
    }
    if (route !== R.edit) {
      el('record').innerHTML = recordHtml(ctx, line, params);
      if (params.get('toast') === 'updated') el('toast-slot').innerHTML = toast('Batch updated.');
    } else {
      el('edit-page').hidden = false;
      el('title').textContent = `Edit batch ${line.code}`;
      el('sub').textContent = `${line.product} · ${line.location}. The old values stay in the history.`;
      el('crumbs').innerHTML = breadcrumb([{label: line.product, route: R.record, query: id}, {label: 'Edit batch'}]);
      el('batch-facts').innerHTML = scanFact('Product', line.product) + scanFact('Batch', line.code) + scanFact('Location', line.location);
      el('batch-date').innerHTML = dateField({id: 'exp', label: 'Expiry date', value: v.exp});
      const dt = el('exp');
      dt.addEventListener('change', e => { if (e.target === dt) setParam('exp', dt.dataset.value || '', {replace: true}); });
      const root = el('form-view');
      setScanField(root, 'qty', v.qty !== '' && !qtyOk ? (WHOLE0.test(v.qty) ? `At least the ${unitsText(held)} on hold.` : 'Enter a whole number of units, zero or more.') : '');
      if (document.activeElement !== el('qty')) el('qty').value = v.qty;
      if (document.activeElement !== el('reason')) el('reason').value = v.reason;
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Cancel', variant: 'secondary', route: R.record, query: id})}</div>` +
        button({label: 'Save changes', variant: 'primary', route: R.record, query: {...id, qty: v.qty, exp: v.exp, reason: v.reason, save: '1'}, disabled: !valid, title: valid ? '' : (changed ? 'Enter a reason for the change to save.' : 'Change a value and give a reason to save.')});
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.record, render});
