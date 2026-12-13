// Suppliers: flow 29 (owner, 25 Nov 2026; design system 27 Nov, samples system/look/ products and item). Store-driven: the list, the record, the form and the product references read and write
// the purchasing store (components/purchasing-data.js). A supplier is added with a system code, edited, deactivated (blocked while an
// order is open) and reactivated; its product references (the pack and the price per pack) feed the purchase order form and the
// replenishment list. Saving is data-driven: a saving state writes once and lands on the result with a toast.
import {mount, goTo} from '../../components/app.js';
import {esc, button, chip, dropdown, formField, emptyBlock, checkedMark} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {loadCtx, buildFrame, editable, subOf, setToast, showMain, ready, productOf, liveProducts, productCell, purchasingList, missingPage,
  filterBar, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, factsPanel, recordHead, recordPage} from './frame.js';
import {pageHead, moreMenu, nameCell, part, wide, ask} from '../../components/retail-parts.js';
import {actorOf, supplierOf, refOf, openOrdersOf, nextSupplierCode, saveSupplier, setSupplierActive, saveRef, supplierPerformance, rulesOf, saveRules, packsOf, money, MONEY, WHOLE, STAGE, valueOf, showDate} from '../../components/purchasing-data.js';

import {listsOf, listState} from '../../components/smart-buy.js';
import {acts} from '../../components/access.js';

const HOME = 'f29.suppliers-home';
const TOASTS = {added: 'Supplier added', updated: 'Supplier updated', deactivated: 'Supplier deactivated', reactivated: 'Supplier reactivated', linked: 'Product reference saved', rules: 'Purchasing rules saved'};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// A rate worked out from the receipts, or a dash while there is nothing to judge yet.
const rate = v => (v === null ? '·' : v + '%');
const rateChip = (v, good, ok) => (v === null ? '' : chip(v >= good ? 'success' : v >= ok ? 'warning' : 'danger', v >= good ? 'Good' : v >= ok ? 'Watch' : 'Poor'));
const BACK = {label: 'Suppliers', route: HOME};
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`;
const stateOf = s => (s.active ? ['success', 'Active'] : ['neutral', 'Inactive']);
// How the supplier has delivered: a rate with what it is worked out from, or what is still missing.
function performancePart(ctx, sup) {
  const pf = supplierPerformance(ctx.P, sup.code);
  const text = 'Worked out from this supplier’s orders, receipts and returns.';
  if (!pf.placed) return part('performance', 'Performance', text, factsPanel([['Nothing to measure yet', 'Rates show once an approved order has been received.']]));
  const line = (v, good, ok, words) => (v === null ? esc(words) : `${esc(`${v}% · ${words}`)} ${rateChip(v, good, ok)}`);
  return part('performance', 'Performance', text, factsPanel([
    ['On-time delivery', line(pf.onTimeRate, 90, 70, pf.judged ? `${pf.onTime} of ${pf.judged} ${pf.judged === 1 ? 'order' : 'orders'}` : 'No delivery to judge yet'), 'html'],
    ['Fill rate', line(pf.fillRate, 95, 80, pf.ordered ? `${pf.delivered} of ${pf.ordered} units` : 'No finished order yet'), 'html'],
    ['Accepted at receipt', line(pf.acceptedRate, 97, 90, pf.counted ? `${pf.accepted} of ${pf.counted} units` : 'No receipt yet'), 'html'],
    ['On hold or rejected', pf.counted ? `${pf.hold} on hold (${rate(pf.holdRate)}), ${pf.rejected} rejected (${rate(pf.rejectRate)})` : 'No receipt yet'],
    ['Average lead time', pf.avgLead === null ? 'No receipt yet' : `${days(pf.avgLead)}, promised ${days(sup.lead)}`],
    ['Supplier invoices', pf.invoices ? `${pf.invoiceMatches} of ${pf.invoices} match the receipt` : ''],
    ['Returns', pf.returns ? `${pf.returns} ${pf.returns === 1 ? 'return' : 'returns'}, ${pf.returnedUnits} units${pf.creditCount ? `. Credited ${money(pf.credited)} of ${money(pf.creditExpected)}` : ''}` : 'None'],
  ]));
}
// What can be done with a supplier, on its row and behind the three dots of its page.
function actions(sup) {
  const q = {supplier: sup.code};
  return [
    {label: 'Edit supplier', icon: 'pencil', route: 'f29.supplier-edit', query: q},
    sup.active ? {label: 'Link a product', icon: 'plus', route: 'f29.reference-form', query: q} : null,
    sup.active && (acts('po.make') || acts('product.change')) ? {label: 'Save a price list', icon: 'upload', route: 'f73.price-list', query: {sup: sup.code}} : null,
    sup.active ? {label: 'Deactivate supplier', icon: 'pause', route: 'f29.supplier-deactivate', query: q} : {label: 'Reactivate supplier', icon: 'check', route: 'f29.supplier-reactivated', query: q},
  ];
}

// ---- the list ----
function listPage(ctx, params) {
  const all = ctx.P.suppliers;
  if (!all.length) return purchasingList(ctx, 'suppliers', pagedTable({label: 'Suppliers', cols: [], rows: [], empty: {title: 'No supplier yet', text: 'Add a supplier to start ordering.', action: button({label: 'New supplier', variant: 'primary', route: 'f29.supplier-new', lead: 'plus'}), lead: 'truck'}}), {main: false});
  const view = {q: params.get('q') || '', status: params.get('status') || 'all'};
  const rows = all.map(s => {
    const pf = supplierPerformance(ctx.P, s.code);
    return {text: `${s.name} ${s.code}`, f: {status: s.active ? 'active' : 'inactive'}, cells: [
      nameCell({title: s.name, sub: s.code, route: 'f29.supplier-detail', query: {supplier: s.code}}),
      textCell(days(s.lead), `pay in ${s.terms} days`), numCell(String(s.refs.length)), numCell(String(openOrdersOf(ctx.P, s.code).length)), numCell(rate(pf.onTimeRate)), numCell(rate(pf.acceptedRate)), statusCell(stateOf(s)),
      menuCell(`sup-${s.code}`, `Actions for ${s.name}`, [s.active ? {label: 'New order', icon: 'plus', route: 'f31.po-new', query: {supplier: s.code}} : null, ...actions(s)])]};
  });
  const bar = filterBar({q: view.q, search: 'Search name or code', filters: [{id: 'status', label: 'Status', value: view.status, options: [{value: 'all', label: 'All statuses'}, {value: 'active', label: 'Active'}, {value: 'inactive', label: 'Inactive'}]}]});
  return purchasingList(ctx, 'suppliers', bar + pagedTable({label: 'Suppliers', page: params.get('page'), noun: ['supplier', 'suppliers'], empty: noMatch(HOME),
    cols: [['Supplier', 'minmax(0,1.7fr)'], ['Delivers in', 'minmax(0,1fr)'], ['Products', 'minmax(0,0.7fr)'], ['Open orders', 'minmax(0,0.8fr)'], ['On time', 'minmax(0,0.7fr)'], ['Accepted', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,0.9fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q: view.q, picked: {status: view.status}})}));
}

// ---- the record ----
function detailPage(ctx, params) {
  const sup = supplierOf(ctx.P, params.get('supplier'));
  if (!sup) return missingPage({back: BACK, title: 'Supplier not found', text: 'Open it from Suppliers.'});
  const q = {supplier: sup.code};
  const main = sup.active ? button({label: 'New order', variant: 'primary', lead: 'plus', route: 'f31.po-new', query: q}) : button({label: 'Reactivate supplier', variant: 'primary', lead: 'check', route: 'f29.supplier-reactivated', query: q});
  const head = recordHead({back: BACK, title: sup.name, state: stateOf(sup), line: `${sup.code} · ${subOf(ctx)}`, mainHtml: main,
    menuHtml: moreMenu('page-more', 'Supplier actions', actions(sup).filter(a => a && (sup.active || a.route !== 'f29.supplier-reactivated')))});
  const info = part('supplier', 'Supplier', 'Who to talk to, and the terms.', factsPanel([['Contact person', sup.contact], ['Contact email', sup.email], ['Delivers in', days(sup.lead)], ['Payment terms', `${sup.terms} days`], ['Currency', 'SAR']]),
    button({label: 'Edit', variant: 'ghost', route: 'f29.supplier-edit', query: q, lead: 'pencil'}));
  const refs = wide('products', 'Products', 'What this supplier sells you, with the pack and price.', pagedTable({label: 'Product references', page: params.get('pp'), param: 'pp', noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['In a pack', 'minmax(0,0.9fr)'], ['Price per pack', 'minmax(0,0.9fr)'], ['Price per unit', 'minmax(0,0.9fr)'], ['Action', 'var(--rt-control)']],
    rows: sup.refs.map(r => { const p = productOf(ctx, r.product); return {cells: [productCell(ctx, {product: p.code, name: p.name, sub: `Supplier code ${r.code}`}), numCell(`${r.perCase} ${p.unit === 'Kilogram' ? 'kg' : 'units'}`), numCell(money(r.price)), numCell(money(Number(r.price) / r.perCase)),
      menuCell(`ref-${r.product}`, `Actions for ${p.name}`, sup.active ? [{label: 'Edit pack and price', icon: 'pencil', route: 'f29.reference-form', query: {supplier: sup.code, product: r.product}}, {label: 'New order', icon: 'plus', route: 'f31.po-new', query: {supplier: sup.code, product: r.product}}] : [])]}; }),
    empty: {title: 'No product linked yet', text: 'Link a product with its pack and price so it can be ordered.', action: sup.active ? button({label: 'Link a product', route: 'f29.reference-form', query: q, lead: 'plus'}) : '', lead: 'box'}}));
  const orders = ctx.P.orders.filter(o => o.supplier === sup.code).sort((a, b) => String(b.requestedOn).localeCompare(String(a.requestedOn)) || b.id.localeCompare(a.id));
  const ords = wide('orders', 'Orders', 'Newest first.', pagedTable({label: 'Orders', page: params.get('op'), param: 'op', noun: ['order', 'orders'],
    cols: [['Order', 'minmax(0,1.6fr)'], ['Products', 'minmax(0,1.4fr)'], ['Packs', 'minmax(0,0.6fr)'], ['Value', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1fr)']],
    rows: orders.map(o => ({cells: [nameCell({title: o.id, sub: showDate(o.requestedOn), route: 'f31.po-record', query: {po: o.id}}),
      textCell(productOf(ctx, o.lines[0].product).name, o.lines.length > 1 ? `+ ${o.lines.length - 1} more` : ''), numCell(String(packsOf(o))), numCell(money(valueOf(o))), statusCell(STAGE[o.status])]})),
    empty: {title: 'No order yet', text: 'An order with this supplier shows here.', lead: 'bag'}}));
  const lists = wide('lists', 'Price lists', 'Lists this supplier sent. Open one to update prices from it.', pagedTable({label: 'Price lists', page: params.get('lp'), param: 'lp', noun: ['list', 'lists'],
    cols: [['File', 'minmax(0,2fr)'], ['Saved', 'minmax(0,1fr)'], ['Rows', 'minmax(0,0.6fr)'], ['Status', 'minmax(0,1.4fr)']],
    rows: listsOf(sup).map(l => ({cells: [nameCell({title: l.name, sub: l.id, route: 'f73.price-review', query: {sup: sup.code, list: l.id}}), textCell(showDate(l.on), l.by), numCell(String(l.rows.length)), statusCell(listState(l))]})),
    empty: {title: 'No price list yet', text: 'Save the list a supplier sends and update prices from it.', action: sup.active && (acts('po.make') || acts('product.change')) ? button({label: 'Save a price list', route: 'f73.price-list', query: {sup: sup.code}, lead: 'upload'}) : '', lead: 'tag'}}));
  return recordPage(head, info, performancePart(ctx, sup), refs, lists, ords) + deactivateDialog(ctx, sup);
}
function deactivateDialog(ctx, sup) {
  const open = openOrdersOf(ctx.P, sup.code), back = {route: 'f29.supplier-detail', query: {supplier: sup.code}};
  return open.length
    ? ask({id: 'deactivate', title: `${sup.name} cannot be deactivated yet`, text: `${open.length} ${open.length === 1 ? 'order is' : 'orders are'} open: ${open.map(o => o.id).join(', ')}. Receive or cancel ${open.length === 1 ? 'it' : 'them'} first.`, no: {label: 'Close', ...back}, yes: null})
    : ask({id: 'deactivate', title: `Deactivate ${sup.name}?`, text: 'It is not offered on new orders. Its records stay, and you can reactivate it.', no: {label: 'Keep supplier', ...back}, yes: {label: 'Deactivate supplier', route: 'f29.supplier-deactivated', query: {supplier: sup.code}}});
}

// ---- the form (add and edit) ----
const FIELDS = ['name', 'contact', 'email', 'lead', 'terms'];
function formState(ctx, params, isNew) {
  const sup = isNew ? null : supplierOf(ctx.P, params.get('supplier'));
  const v = sup ? {name: sup.name, contact: sup.contact, email: sup.email, lead: String(sup.lead), terms: String(sup.terms)} : {name: '', contact: '', email: '', lead: '', terms: ''};
  for (const k of FIELDS) if (params.has(k)) v[k] = params.get(k);
  const code = sup ? sup.code : nextSupplierCode(ctx.P);
  const show = params.get('check') === '1';
  const e = {};
  const name = v.name.trim();
  if (!name) { if (show) e.name = 'Enter the supplier name.'; }
  else { const same = ctx.P.suppliers.find(s => s.name.toLowerCase() === name.toLowerCase() && s.code !== code); if (same) e.name = `${same.name} is already a supplier (${same.code}).`; }
  if (!v.contact.trim() && show) e.contact = 'Enter the contact person.';
  if (v.email ? !EMAIL.test(v.email.trim()) : show) e.email = v.email ? 'Enter an email address such as orders@supplier.com.' : 'Enter the contact email.';
  if (v.lead !== '' ? !/^\d{1,2}$/.test(v.lead) : show) e.lead = v.lead ? 'Enter whole days, such as 2.' : 'Enter the lead time in days.';
  if (v.terms !== '' ? !/^\d{1,3}$/.test(v.terms) : show) e.terms = v.terms ? 'Enter whole days, such as 14.' : 'Enter the payment terms in days.';
  return {sup, v, code, e, show};
}
function formPage(ctx, params, isNew) {
  const {sup, v, code, e, show} = formState(ctx, params, isNew);
  if (!isNew && !sup) return detailPage(ctx, params);
  const q = {...v, ...(isNew ? {} : {supplier: code})};
  const fields = [
    editable(formField({id: 'f-name', label: 'Supplier name (required)', value: v.name, error: e.name || ''}), 'f-name', 'name'),
    formField({id: 'f-code', label: 'Supplier code', value: code, readonly: true, helper: isNew ? 'Assigned when you save.' : ''}),
    editable(formField({id: 'f-contact', label: 'Contact person (required)', value: v.contact, error: e.contact || ''}), 'f-contact', 'contact'),
    editable(formField({id: 'f-email', label: 'Contact email (required)', value: v.email, error: e.email || ''}), 'f-email', 'email'),
    editable(formField({id: 'f-lead', label: 'Lead time (days)', value: v.lead, helper: 'From the order to the delivery', error: e.lead || ''}), 'f-lead', 'lead'),
    editable(formField({id: 'f-terms', label: 'Payment terms (days)', value: v.terms, helper: 'Days to pay a bill', error: e.terms || ''}), 'f-terms', 'terms'),
    formField({id: 'f-cur', label: 'Currency', value: 'SAR', readonly: true}),
  ].join('');
  const banner = show && Object.keys(e).length ? checkedMark(true) : '';
  const save = button({label: isNew ? 'Add supplier' : 'Save changes', variant: 'primary', route: isNew ? 'f29.supplier-saving' : 'f29.supplier-edit-saving', query: {...q, run: '1'}});
  return pageHead({back: isNew ? BACK : {label: sup.name, route: 'f29.supplier-detail', query: {supplier: code}}, title: isNew ? 'New supplier' : 'Edit supplier', lead: subOf(ctx)}) + banner +
    `<section class="form-card"><h2 class="card-title">Supplier information</h2><div class="form-grid">${fields}</div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: isNew ? HOME : 'f29.supplier-detail', query: isNew ? null : {supplier: code}})}${save}</div>`;
}

// ---- link a product (the reference: supplier code, pack, pack price) ----
function referencePage(ctx, params) {
  const sup = supplierOf(ctx.P, params.get('supplier'));
  if (!sup) return detailPage(ctx, params);
  const editing = refOf(sup, params.get('product'));
  const linked = new Set(sup.refs.map(r => r.product));
  const options = liveProducts(ctx).filter(p => editing ? p.code === editing.product : !linked.has(p.code)).map(p => ({value: p.code, label: `${p.name} · ${p.code}`}));
  const v = {product: params.get('product') || '', code: editing ? editing.code : '', per: editing ? String(editing.perCase) : '', price: editing ? editing.price : ''};
  for (const [k, p] of [['code', 'rcode'], ['per', 'per'], ['price', 'price']]) if (params.has(p)) v[k] = params.get(p);
  const show = params.get('check') === '1';
  const e = {};
  if (!v.product && show) e.product = 'Choose the product.';
  if (!v.code.trim() && show) e.code = 'Enter the supplier\'s code for this product.';
  if (v.per !== '' ? !WHOLE.test(v.per) : show) e.per = v.per ? 'Enter a whole number, such as 12.' : 'Enter the units in one pack.';
  if (v.price !== '' ? !(MONEY.test(v.price) && Number(v.price) > 0) : show) e.price = v.price ? 'Enter a price with up to two decimals, such as 30.00.' : 'Enter the price of one pack in SAR.';
  const unit = v.product ? productOf(ctx, v.product).unit : '';
  const q = {supplier: sup.code, product: v.product, rcode: v.code, per: v.per, price: v.price};
  const unitPrice = !e.per && !e.price && v.per && v.price ? `Price per ${unit === 'Kilogram' ? 'kg' : 'unit'}: ${money(Number(v.price) / Number(v.per))}.` : '';
  const fields = [
    `<div class="form-field${e.product ? ' has-error' : ''}"><p class="field-label">Product (required)</p>${dropdown({id: 'product', label: 'Product (required)', options, value: v.product, param: 'product', placeholder: options.length ? 'Choose product' : 'Every product is linked', search: true, searchLabel: 'Search product', searchPlaceholder: 'Search name or code', invalid: !!e.product, fullWidth: true})}${e.product ? `<p class="field-error">${esc(e.product)}</p>` : ''}</div>`,
    editable(formField({id: 'f-rcode', label: 'Supplier code for this product (required)', value: v.code, error: e.code || ''}), 'f-rcode', 'rcode'),
    editable(formField({id: 'f-per', label: unit === 'Kilogram' ? 'Kilograms in one pack' : 'Units in one pack', value: v.per, helper: 'Whole numbers', error: e.per || ''}), 'f-per', 'per'),
    editable(formField({id: 'f-price', label: 'Pack price before tax (SAR)', value: v.price, helper: unitPrice, error: e.price || ''}), 'f-price', 'price'),
  ].join('');
  const banner = show && Object.keys(e).length ? checkedMark(true) : '';
  const hist = editing && editing.history ? editing.history.slice().reverse() : [];
  const history = hist.length ? `<div class="form-stop">${wide('prices', 'Price history', 'Open orders keep the price they were placed at.', pagedTable({label: 'Pack price history', page: params.get('hp'), param: 'hp', noun: ['price', 'prices'],
    cols: [['From', 'minmax(0,2fr)'], ['Price per pack', 'minmax(0,1fr)'], ['Change', 'minmax(0,1.2fr)']],
    rows: hist.map((h, i) => { const prev = hist[i + 1]; const d = prev ? Number(h.price) - Number(prev.price) : 0;
      return {cells: [textCell(showDate(h.when)), numCell(money(h.price)), numCell(prev ? `${d > 0 ? '+' : '−'}${money(Math.abs(d))} (${d > 0 ? '+' : '−'}${Math.abs(Math.round((d / Number(prev.price)) * 1000) / 10)}%)` : 'First price')]}; })}))}</div>` : '';
  return pageHead({back: {label: sup.name, route: 'f29.supplier-detail', query: {supplier: sup.code}}, title: editing ? 'Edit pack and price' : 'Link a product', lead: `${sup.name} · ${sup.code}`}) + banner +
    `<div class="stack"><section class="form-card"><h2 class="card-title">Product reference</h2><div class="form-grid">${fields}</div></section></div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f29.supplier-detail', query: {supplier: sup.code}})}${button({label: editing ? 'Save changes' : 'Link product', variant: 'primary', route: 'f29.reference-saving', query: {...q, run: '1'}})}</div>` + history;
}

// ---- purchasing rules: the approval limit, the over-receipt tolerance and the VAT rate ----
const ZERO_WHOLE = /^(0|[1-9]\d{0,5})$/;
function rulesState(ctx, params) {
  const r = rulesOf(ctx.P);
  const v = {limit: params.has('limit') ? params.get('limit') : String(r.approvalLimit), tol: params.has('tol') ? params.get('tol') : String(r.tolerance), vat: params.has('vat') ? params.get('vat') : String(r.vat)};
  const e = {};
  if (!ZERO_WHOLE.test(v.limit)) e.limit = 'Enter whole riyals, such as 500, or 0 so every order needs approval.';
  if (!/^(0|[1-9]\d?)$/.test(v.tol) || Number(v.tol) > 50) e.tol = 'Enter a whole percent from 0 to 50.';
  if (!/^\d{1,2}(\.\d)?$/.test(v.vat) || Number(v.vat) > 30) e.vat = 'Enter a percent from 0 to 30, such as 15.';
  return {v, e, ok: !Object.keys(e).length, same: v.limit === String(r.approvalLimit) && v.tol === String(r.tolerance) && v.vat === String(r.vat)};
}
function rulesPage(ctx, params) {
  const {v, e, ok, same} = rulesState(ctx, params);
  const fields = editable(formField({id: 'f-limit', label: 'Approval limit (SAR before tax)', value: v.limit, helper: '0 means every order needs approval', error: e.limit || ''}), 'f-limit', 'limit') +
    editable(formField({id: 'f-tol', label: 'Over-delivery tolerance (%)', value: v.tol, helper: 'Extra units a delivery may bring', error: e.tol || ''}), 'f-tol', 'tol') +
    editable(formField({id: 'f-vat', label: 'VAT rate (%)', value: v.vat, helper: 'Prices are entered before VAT', error: e.vat || ''}), 'f-vat', 'vat');
  return pageHead({back: BACK, title: 'Purchasing rules', lead: subOf(ctx)}) +
    `<section class="form-card"><h2 class="card-title">Rules for every order</h2><p class="card-text">An order up to the limit is approved when it is sent. Above it, a different person approves.</p><div class="form-grid">${fields}</div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: HOME})}${button({label: 'Save rules', variant: 'primary', route: 'f29.rules-saving', query: {limit: v.limit, tol: v.tol, vat: v.vat, run: '1'}, disabled: !ok || same, title: !ok ? 'Fix the highlighted fields' : same ? 'Change a rule first' : ''})}</div>`;
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const by = actorOf(ctx.P);
    let html = '', toastText = '', dialogId = '';
    switch (route) {
      case 'f29.supplier-saving': case 'f29.supplier-edit-saving': {
        const isNew = route === 'f29.supplier-saving';
        const s = formState(ctx, params, isNew);
        if (Object.keys(s.e).length || (!isNew && !s.sup)) { goTo(isNew ? 'f29.supplier-new' : 'f29.supplier-edit', {...Object.fromEntries(FIELDS.map(k => [k, s.v[k]])), ...(isNew ? {} : {supplier: s.code}), check: '1'}); return; }
        if (params.get('run') === '1' && !(isNew && supplierOf(ctx.P, s.code))) saveSupplier(ctx.P, {code: s.code, name: s.v.name.trim(), contact: s.v.contact.trim(), email: s.v.email.trim(), lead: s.v.lead, terms: s.v.terms}, isNew);
        goTo('f29.supplier-detail', {supplier: s.code, saved: isNew ? 'added' : 'updated'});
        return;
      }
      case 'f29.supplier-deactivated': case 'f29.supplier-reactivated': {
        const code = params.get('supplier');
        if (!supplierOf(ctx.P, code)) { goTo(HOME); return; }
        const on = route === 'f29.supplier-reactivated';
        if (setSupplierActive(ctx.P, code, on)) { goTo('f29.supplier-detail', {supplier: code, saved: on ? 'reactivated' : 'deactivated'}); return; }
        goTo('f29.supplier-deactivate', {supplier: code});
        return;
      }
      case 'f29.reference-saving': {
        const code = params.get('supplier');
        const sup = supplierOf(ctx.P, code);
        const product = params.get('product') || '', rc = (params.get('rcode') || '').trim(), per = params.get('per') || '', price = params.get('price') || '';
        if (!sup || !product || !rc || !WHOLE.test(per) || !(MONEY.test(price) && Number(price) > 0)) { goTo('f29.reference-form', {supplier: code, product, rcode: rc, per, price, check: '1'}); return; }
        saveRef(ctx.P, code, {product, code: rc, perCase: per, price});
        goTo('f29.supplier-detail', {supplier: code, saved: 'linked'});
        return;
      }
      case 'f29.rules-saving': {
        const rs = rulesState(ctx, params);
        if (rs.ok) saveRules(ctx.P, {approvalLimit: rs.v.limit, tolerance: rs.v.tol, vat: rs.v.vat});
        goTo(rs.ok ? HOME : 'f29.rules', rs.ok ? {saved: 'rules'} : {limit: rs.v.limit, tol: rs.v.tol, vat: rs.v.vat});
        return;
      }
      case 'f29.rules': html = rulesPage(ctx, params); break;
      case 'f29.supplier-detail': case 'f29.supplier-deactivate': html = detailPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; dialogId = route === 'f29.supplier-deactivate' && supplierOf(ctx.P, params.get('supplier')) ? 'deactivate' : ''; break;
      case 'f29.supplier-new': html = formPage(ctx, params, true); break;
      case 'f29.supplier-edit': html = formPage(ctx, params, false); break;
      case 'f29.reference-form': html = referencePage(ctx, params); break;
      default: html = listPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; break;
    }
    showMain(html);
    setToast(toastText);
    if (dialogId) openDialogById(dialogId);
    ready();
  });
}

mount({defaultRoute: HOME, render});
