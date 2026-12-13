// Change prices in bulk: flow 28 (owner, 25 Nov 2026). Opened from the three-dot menu on the Products list. Choose the products, say how the price moves,
// check the result row by row, then apply. A price, its history and the units of one product live on the product page and the Edit product form.
import {mount, goTo, setParam} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, dropdown, formField, dateField, toast, checkRow} from '../../components/ui.js';
import {pageHead, nameCell, wide} from '../../components/retail-parts.js';
import {pagedTable, numCell, textCell, statusCell} from '../../components/list-parts.js';
import {openDropdownById, openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {showDate} from '../../components/demo-data.js';
import {belowCost} from '../../components/vat.js';
import {loadPurchasing, supplierNamesOf} from '../../components/purchasing-data.js';
import {loadAll as loadStores, catalogOf, currentPrice, scheduled, costOf, marginPct, changePrice, savePricing, applyStored, money as sar, MONEY, TODAY_ISO, plural} from '../../components/pricing-data.js';

const PRODUCTS_ROUTE = 'f12.browse-products';
const money = n => 'SAR ' + Number(n).toFixed(2);

let dataPromise = null;
function loadData() {
  if (!dataPromise) {
    dataPromise = Promise.all([loadJson('units-pricing.json'), loadJson('catalog.json'), loadStores()]).then(([d, catalog, [pricing, demo]]) => ({...d, catalog, pricing, demo}));
  }
  return dataPromise;
}

let built = false;
function buildShell(d, route) {
  // The same branch frame as the rest of Products (owner, 25 Nov 2026); the Figma frames said "All assigned locations".
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + d.branch, user: 'Manager', content: '<div id="content"></div>', demoBadge: true});
  bindShell();
  built = true;
}

// The page: one back link, the title, then its parts.
const page = (lead, body, title = 'Change prices in bulk') => `<div class="record-page">${pageHead({back: {label: 'Products', route: PRODUCTS_ROUTE}, title, lead})}${body}</div>`;
const productName = (p, route = '') => nameCell({title: p.name, sub: p.category, image: p.image || '', route, query: route ? {product: p.code} : null});

// ---- Bulk price change (owner, 25 Nov 2026): choose the products, say how the price moves, check the result row by row, then apply ----
const HOW = [{value: 'pct_up', label: 'Raise by a percentage'}, {value: 'pct_down', label: 'Lower by a percentage'}, {value: 'amt_up', label: 'Raise by an amount (SAR)'},
  {value: 'amt_down', label: 'Lower by an amount (SAR)'}, {value: 'set', label: 'Set one new price (SAR)'}];
const SCOPES = [{value: 'category', label: 'A category'}, {value: 'supplier', label: 'A supplier'}, {value: 'picked', label: 'Products I choose'}, {value: 'all', label: 'Every product'}];
const BULK_REASONS = ['Supplier cost change', 'Market price', 'End of a promotion', 'Seasonal change', 'Correction', 'Other'];
const r2 = n => Math.round(n * 100) / 100;
// What happens to a product in the preview, as a status.
const RESULT = {ok: ['neutral', 'Will change'], wait: ['neutral', 'Not set'], same: ['neutral', 'No change'], below: ['danger', 'Below cost'], bad: ['danger', 'Not possible']};

function bulkValues(params) {
  return {scope: params.get('scope') || 'category', grp: params.get('grp') || '', sel: (params.get('sel') || '').split(',').filter(Boolean), how: params.get('how') || 'pct_up',
    val: params.get('val') || '', eff: params.get('eff') || TODAY_ISO, why: params.get('why') || ''};
}
// The products the change reaches, each with its new price and what happens to it.
function bulkRows(d, v) {
  const live = catalogOf(d.pricing, d.catalog.products).map(p => applyStored(d.pricing, p)).filter(p => !p.archived);
  const picked = live.filter(p => v.scope === 'all' || (v.scope === 'category' && v.grp && p.category === v.grp) || (v.scope === 'supplier' && v.grp && supplierNamesOf(loadPurchasing(), p.code).includes(v.grp)) || (v.scope === 'picked' && v.sel.includes(p.code)));
  const num = Number(v.val);
  const valid = v.val !== '' && /^\d{1,6}(\.\d{1,2})?$/.test(v.val) && num > 0 && (!v.how.startsWith('pct') || num <= 100);
  return picked.map(p => {
    const rec = d.pricing.products[p.code];
    const cur = Number(currentPrice(rec));
    const cost = costOf(d.demo, p.code);
    let next = null;
    if (valid) next = r2({pct_up: cur * (1 + num / 100), pct_down: cur * (1 - num / 100), amt_up: cur + num, amt_down: cur - num, set: num}[v.how]);
    let result = 'ok', note = 'Will change';
    if (next === null) { result = 'wait'; note = 'Enter the change'; }
    else if (next <= 0) { result = 'bad'; note = 'Price would be zero or less'; }
    else if (v.eff <= TODAY_ISO && next === cur) { result = 'same'; note = 'No change'; }
    else if (cost !== null && belowCost(next, cost)) { result = 'below'; note = `Below cost (${sar(cost)}): needs an approver`; }
    else if (cost === null) note = 'Will change · cost not recorded';
    return {p, rec, cur, next, cost, result, note};
  });
}
const bulkErrors = (v, rows, show) => {
  const e = {};
  if (v.val === '' ? show : !(/^\d{1,6}(\.\d{1,2})?$/.test(v.val) && Number(v.val) > 0)) e.val = v.val === '' ? 'Enter the amount or percentage.' : 'Enter a number above zero with up to two decimals, such as 5 or 2.50.';
  else if (v.how.startsWith('pct') && Number(v.val) > 100) e.val = 'A percentage cannot be more than 100.';
  if (v.eff < TODAY_ISO) e.eff = 'The prices cannot start in the past. Choose today or a later date.';
  if (!v.why && show) e.why = 'Choose the reason for the change.';
  if (show && rows.length === 0) e.scope = v.scope === 'picked' ? 'Choose at least one product.' : 'Choose which products to change.';
  else if (show && !rows.some(r => r.result === 'ok')) e.scope = 'No product in this selection would change.';
  return e;
};

function bulk(d, view, params) {
  if (params.get('done')) {
    // The result: the entries this batch wrote, read back from each product's history.
    const id = params.get('done');
    const rows = catalogOf(d.pricing, d.catalog.products).map(p => ({p, e: d.pricing.products[p.code].history.find(h => h.bulk === id && !h.cancelled)})).filter(x => x.e);
    const table = pagedTable({label: 'Changed prices', page: params.get('pp'), param: 'pp', noun: ['product', 'products'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Was', 'minmax(0,1fr)'], ['Now', 'minmax(0,1fr)'], ['Starts', 'minmax(0,1fr)'], ['Reason', 'minmax(0,1.4fr)']],
      rows: rows.map(({p, e}) => ({cells: [productName(applyStored(d.pricing, p), 'f12.view-product-details'), numCell(sar(e.from)), numCell(sar(e.price)), textCell(showDate(e.date)), textCell(e.reason)]}))});
    return page(d.org, wide('changed', 'Prices changed', `${rows.length} ${rows.length === 1 ? 'product has' : 'products have'} a new regular price (${id}). A past sale keeps its price.`, table) +
      `<div class="btn-row end-actions">${button({label: 'Back to Products', variant: 'secondary', route: PRODUCTS_ROUTE})}</div>`) +
      toast(`Prices changed for ${rows.length} ${rows.length === 1 ? 'product' : 'products'}.`);
  }
  const v = bulkValues(params);
  const show = params.get('check') === '1';
  const rows = bulkRows(d, v);
  const errs = bulkErrors(v, rows, show);
  const live = catalogOf(d.pricing, d.catalog.products).map(p => applyStored(d.pricing, p)).filter(p => !p.archived);
  const groups = (v.scope === 'supplier' ? [...new Set(live.flatMap(p => supplierNamesOf(loadPurchasing(), p.code)))] : d.catalog.categories).map(x => ({value: x, label: x}));
  const editable = (html, id, param) => html.replace(`<input class="input" id="${id}"`, `<input class="input" id="${id}" data-param="${param}" data-commit`);
  const fields = [
    `<div class="form-field"><p class="field-label">Which products</p>${dropdown({id: 'b-scope', label: 'Which products', options: SCOPES, value: v.scope, param: 'scope', clears: 'grp', invalid: !!errs.scope})}</div>`,
    v.scope === 'category' || v.scope === 'supplier'
      ? `<div class="form-field"><p class="field-label">${v.scope === 'category' ? 'Category' : 'Supplier'}</p>${dropdown({id: 'b-grp', label: v.scope === 'category' ? 'Category' : 'Supplier', options: groups, value: v.grp, param: 'grp', placeholder: v.scope === 'category' ? 'Choose a category' : 'Choose a supplier', invalid: !!errs.scope})}</div>` : '',
    `<div class="form-field"><p class="field-label">How the price changes</p>${dropdown({id: 'b-how', label: 'How the price changes', options: HOW, value: v.how, param: 'how'})}</div>`,
    editable(formField({id: 'b-val', label: v.how.startsWith('pct') ? 'Percentage' : 'Amount (SAR)', value: v.val, error: errs.val || ''}), 'b-val', 'val'),
    dateField({id: 'eff', label: 'Starts on', value: v.eff, error: errs.eff || ''}),
    `<div class="form-field"><p class="field-label">Reason</p>${dropdown({id: 'b-why', label: 'Reason', options: BULK_REASONS.map(x => ({value: x, label: x})), value: v.why, param: 'why', placeholder: 'Choose a reason', invalid: !!errs.why})}${errs.why ? `<p class="field-error">${esc(errs.why)}</p>` : ''}</div>`,
  ].join('');
  const picker = v.scope === 'picked'
    ? `<div class="stack-tight" role="group" aria-label="Products to change">${live.map(p => {
      const on = v.sel.includes(p.code);
      const next = on ? v.sel.filter(c => c !== p.code) : [...v.sel, p.code];
      return checkRow({label: `${p.name} · ${p.code}`, helper: `${sar(currentPrice(d.pricing.products[p.code]))} per ${d.pricing.products[p.code].unit.toLowerCase()}`, checked: on, set: 'sel=' + next.join(','), key: 'sel-' + p.code});
    }).join('')}</div>` : '';
  const scopeError = errs.scope ? `<p class="field-error" role="alert">${esc(errs.scope)}</p>` : '';
  const count = rows.filter(r => r.result === 'ok').length;
  const preview = pagedTable({label: 'Preview', page: params.get('pp'), param: 'pp', noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Current', 'minmax(0,1fr)'], ['New', 'minmax(0,1fr)'], ['Margin', 'minmax(0,0.9fr)'], ['Result', 'minmax(0,1.2fr)']],
    empty: {title: 'No product chosen yet', text: 'The products that would change show here, with the new price and margin of each.', lead: 'box'},
    rows: rows.map(r => ({cells: [productName(r.p, 'f12.view-product-details'), numCell(sar(r.cur)), numCell(r.next === null ? '—' : sar(r.next)),
      numCell(r.next === null ? '—' : r.cost === null ? 'No cost' : `${marginPct(r.cost, r.next)}%`),
      statusCell(RESULT[r.result])]}))});
  const hn = rows.filter(r => r.result === 'ok').reduce((n, r) => n + r.rec.history.length, 0);
  const query = {scope: v.scope, grp: v.grp, sel: v.sel.join(','), how: v.how, val: v.val, eff: v.eff, why: v.why, hn: String(hn)};
  const skipped = rows.filter(r => r.result === 'below' || r.result === 'bad').length;
  const said = [rows.length ? `${count} of ${rows.length} will change.` : '', skipped ? `${skipped} ${skipped === 1 ? 'is' : 'are'} left out: the new price would be below cost or zero.` : '', 'A past sale keeps its price. An external till needs its own price update.'].filter(Boolean).join(' ');
  const form = `<div class="form-panel"><section class="form-card"><h2 class="card-title">The change</h2><p class="card-text">Which products, and how their price moves.</p><div class="form-grid">${fields}</div>${picker}${scopeError}</section></div>`;
  return page(d.org, form + wide('preview', 'Preview', said, preview) +
    `<div class="btn-row end-actions">${button({label: 'Cancel', variant: 'secondary', route: PRODUCTS_ROUTE})}` +
    `${button({label: count ? `Apply to ${count} ${count === 1 ? 'product' : 'products'}` : 'Apply price change', variant: 'primary', route: 'f28.apply-bulk-prices', query})}</div>`);
}

function render({route, found, params}) {
  return loadData().then(d => {
    if (!built) buildShell(d, route);
    const main = document.getElementById('content');
    if (!found || !found.state.view) {
      main.innerHTML = `<div class="empty-block" role="status" data-not-built="${esc(route)}"><h2>Screen not built yet</h2><p>Route: ${esc(route)}</p></div>`;
      document.body.dataset.ready = 'true';
      return;
    }
    const view = found.state.view;
    // The product these pages show: the one in the address (set by the product page), else Fresh yogurt as before.
    const base0 = catalogOf(d.pricing, d.catalog.products).find(x => x.code === params.get('product'));
    const base = base0 && d.pricing.products[base0.code] ? applyStored(d.pricing, base0) : base0;
    d = {...d, org: d.branch, ...(base && d.pricing.products[base.code] ? {product: {code: base.code, name: base.name, category: base.category, barcode: base.barcode}} : {})};
    if (view.screen === 'bulk-apply') {
      // The write happens here, once: the sum of the history lengths the form was opened on must still match (replaying the address changes nothing).
      const v = bulkValues(params);
      const rows = bulkRows(d, v);
      const errs = bulkErrors(v, rows, true);
      if (Object.keys(errs).length) { goTo('f28.bulk-prices', {scope: v.scope, grp: v.grp, sel: v.sel.join(','), how: v.how, val: v.val, eff: v.eff, why: v.why, check: '1'}); return; }
      const ok = rows.filter(r => r.result === 'ok');
      d.pricing.bulkSeq = (d.pricing.bulkSeq || 0) + (ok.reduce((n, r) => n + r.rec.history.length, 0) === Number(params.get('hn')) ? 1 : 0);
      const id = 'BP-' + String(d.pricing.bulkSeq).padStart(3, '0');
      if (ok.reduce((n, r) => n + r.rec.history.length, 0) === Number(params.get('hn'))) ok.forEach(r => changePrice(d.pricing, r.p.code, {price: String(r.next), effective: v.eff, reason: v.why, bulk: id}));
      savePricing(d.pricing);
      goTo('f28.bulk-prices', {done: id});
      return;
    }
    let html;
    if (view.screen === 'bulk') html = bulk(d, view, params);
    else html = '';
    main.innerHTML = html;
    // The start date of the bulk change is kept in the address like the other fields.
    const eff = document.getElementById('eff');
    if (eff) eff.addEventListener('change', e => { if (e.target === eff) setParam('eff', eff.dataset.value || '', {replace: true}); });
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: 'f28.bulk-prices', render});
