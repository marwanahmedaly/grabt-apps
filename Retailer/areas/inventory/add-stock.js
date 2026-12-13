// Add stock: flow 1 (Receive stock) form states, f1.*. One page serves them all.
// The scenario is the named state in flows.json (view). Saving is data-driven: it resolves when the
// fixture result loads, never on a timer. ?hold=1 keeps the saving state on screen (for checks only).
// The approved sample (27 Nov 2026): one panel with three short parts (what arrived, when it expires, where it goes) and its buttons,
// beside what will change after saving. An optional note is saved with the batch.
import {loadJson} from '../../components/data.js';
import {mount, currentParams, goTo, setParam} from '../../components/app.js';
import {addBatch, showDate, LOCATIONS, isShelf} from '../../components/demo-data.js';
import {loadAll as loadStores, catalogOf, applyStored, costOf, money} from '../../components/pricing-data.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, alert, dropdown, formField, dateField, dialog, breadcrumb, toast} from '../../components/ui.js';
import {icon} from '../../components/icons.js';
import {missingLine, goToMissing} from '../../components/retail-parts.js';
import {openDropdownById, openDialogById, parseDateText} from '../../components/interactions.js';
import {seesCost} from '../../components/access.js';

const INVENTORY_ROUTE = 'f2.view-inventory';
const DEFAULT_ROUTE = 'f1.choose-a-product';
// The date the demo works on (the same day as every module's TODAY_ISO).
const TODAY = '2026-10-18';
const QUICK = [['1 week', 7], ['2 weeks', 14], ['1 month', 30]];
const placeHelp = place => (place === 'Receiving bay' ? 'Put away later' : isShelf(place) ? 'On sale now' : /cold|chill|fridge|freez/i.test(place) ? 'Chilled' : '');
const daysFrom = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

let dataPromise = null;
function loadAll() {
  if (!dataPromise) {
    // The product list is the real catalog: the seeded products and the ones added in this tab, without archived ones.
    dataPromise = Promise.all([loadJson('receive.json'), loadJson('catalog.json'), loadStores()])
      .then(([receive, cat, [pricing, demo]]) => ({receive, pricing, demo, catalog: cat.products}));
  }
  return dataPromise;
}

// "Fresh yogurt · P-001" -> "Fresh yogurt"
// The products on offer now (read on every render, so a product added a moment ago is there).
const productsOf = data => catalogOf(data.pricing, data.catalog).map(x => applyStored(data.pricing, x)).filter(x => !x.archived);
const productOf = (data, code) => productsOf(data).find(x => x.code === code);
const nameOf = (data, code) => { const p = productOf(data, code); return p ? p.name : ''; };

let built = false;
function buildShell(receive, route) {
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + receive.branch, user: 'Manager', content: '<div id="content"></div>'});
  bindShell();
  built = true;
}

const WHOLE = /^[1-9]\d{0,5}$/;
// Neither the selling price nor the cost is set here: both belong to the product (Edit product), so receiving stock records only the batch.
const FIELD_KEYS = ['product', 'ref', 'qty', 'expiry', 'location', 'note'];
// The values on the form: the state's example values, or what the user chose and typed (the address carries them).
function formValues(data, view, params) {
  const {receive, demo} = data;
  const blank = {product: '', ref: '', qty: '', expiry: '', location: 'Receiving bay', note: ''};
  const values = view.mode === 'choose' ? blank : {...blank, ...(receive[view.values] || receive.defaults)};
  if (params.get('product') && !params.has('ref')) {
    // A product just chosen on the picker: the batch reference is suggested, the rest is for the user to enter.
    const name = nameOf(data, params.get('product'));
    const prefix = name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
    const used = demo.stock.map(b => b.code).filter(c => c.startsWith(prefix + '-')).map(c => parseInt(c.slice(4), 10) || 0);
    Object.assign(values, {product: params.get('product'), ref: name ? prefix + '-' + String(Math.max(0, ...used) + 1).padStart(3, '0') : '', qty: '', expiry: ''});
  }
  for (const k of FIELD_KEYS) if (params.has(k)) values[k] = params.get(k);
  return values;
}
function fieldErrors(values, data, show) {
  const e = {};
  const ref = values.ref.trim();
  if (!values.product && show) e.product = 'Choose the product.';
  // The reference is filled in once a product is chosen.
  if (!ref) { if (show && values.product) e.ref = 'Enter the batch reference printed on the delivery.'; }
  else if (data.demo.stock.some(b => b.code === ref)) e.ref = `Batch ${ref} is already in stock. Use a different reference.`;
  if (values.qty !== '' ? !WHOLE.test(values.qty) : show) e.qty = values.qty === '' ? 'Enter the number of units received.' : 'Enter a whole number of units, such as 24.';
  if (!values.expiry && show) e.expiry = 'Choose the expiry date printed on the batch.';
  return e;
}
const editable = (html, id, param) => html.replace(`<input class="input" id="${id}"`, `<input class="input" id="${id}" data-param="${param}" data-commit`);

// The batches saved with "Save and add another" in this visit, newest first (the address carries their references).
const addedList = params => (params.get('added') || '').split(',').filter(Boolean);
const addedOf = (data, params) => addedList(params).map(ref => data.demo.stock.find(b => b.code === ref)).filter(Boolean);
const addedHtml = list => (list.length ? `<h3>Added just now</h3><ul class="entry-added">${list.map(b => `<li><span>${esc(b.onHand)} × ${esc(b.product)}</span><span>${esc(b.location)}</span></li>`).join('')}</ul>` : '');

// What the stock will be once this batch is saved: read from the stock now and the values on the form.
function summaryHtml(data, values, params) {
  const name = values.product ? nameOf(data, values.product) : '', qty = WHOLE.test(values.qty) ? Number(values.qty) : 0;
  const now = data.demo.stock.filter(b => (b.productCode ? b.productCode === values.product : b.product === name)).reduce((n, b) => n + (b.onHand || 0), 0);
  const cost = name ? costOf(data.demo, values.product) : null, iso = values.expiry;
  const left = iso ? Math.round((Date.parse(iso) - Date.parse(TODAY)) / 86400000) : null;
  const total = name ? `<p class="entry-total"><strong>${now + qty} units</strong><span>${esc(name)}: ${now} now${qty ? `, ${qty} arriving` : ''}</span></p>` : '<p class="card-text">Choose a product to see the new stock.</p>';
  const row = (term, what) => `<div><dt>${term}</dt><dd>${esc(what)}</dd></div>`;
  const warn = !name || left === null || left > 7 ? '' : `<p class="entry-warn">${left < 0 ? 'This date has passed. The batch will show as expired.' : left === 0 ? 'Expires today.' : `Expires in ${left} ${left === 1 ? 'day' : 'days'}. You can put it on offer after saving.`}</p>`;
  return `<h2 class="card-title">After you save</h2>${total}` +
    `<dl>${seesCost() ? row('Value at cost', name && cost === null ? 'No cost recorded' : name && qty ? money(cost * qty) : 'Not yet') : ''}${row('Goes to', values.location)}${row('Expires', iso ? showDate(iso) : 'Not yet')}</dl>` +
    warn + addedHtml(addedOf(data, params));
}
const part = (title, body) => `<div class="entry-part"><h2 class="card-title">${title}</h2><div class="form-grid">${body}</div></div>`;
const productPicker = (data, value, extra = {}) => dropdown({
  id: 'product', label: 'Product', options: productsOf(data).map(x => ({value: x.code, label: x.name + ' · ' + x.code})), value, placeholder: 'Search by name or barcode',
  search: true, searchLabel: 'Search product', searchPlaceholder: 'Search name or barcode', param: '', fullWidth: true, showValue: true, ...extra,
});
// A unit inside its field, and the calendar as an icon inside the date field.
const inField = (html, id, unit) => html.replace(new RegExp(`<input class="input" id="${id}"[^>]*>`), input => `<span class="affix">${input.replace('<input ', `<input aria-describedby="${id}-unit" `)}<span class="affix-post" id="${id}-unit">${unit}</span></span>`);
const withIcon = html => html.replace('>Calendar</button>', `>${icon('calendar')}<span class="sr-only">Calendar</span></button>`).replace('<p class="field-help" id="expiry-format"', '<p class="field-help sr-only" id="expiry-format"');
const pageHead = receive => breadcrumb([{label: 'Inventory', route: INVENTORY_ROUTE}, {label: 'Add stock'}]) +
  `<div class="page-head"><div><h1>Add stock</h1><p>One delivery of one product, into ${esc(receive.branch)}</p></div></div>`;
// The form with its buttons, and what will change beside it; on one column the summary is read before the buttons.
const narrow = matchMedia('(max-width:68.75em)'); // the same width at which the side panel moves under the form
narrow.addEventListener('change', () => window.dispatchEvent(new Event('grabt:state')));
const entry = (main, summary, foot) => {
  const side = `<aside class="entry-summary" id="summary" aria-live="polite">${summary}</aside>`;
  return `<div class="entry"><section class="form-card entry-form">${main}${narrow.matches ? side : ''}<div class="form-footer">${foot}</div></section>${narrow.matches ? '' : side}</div>`;
};

// The whole form at once (approved sample, 27 Nov 2026): the product is the first field, not a step of its own.
function formContent(data, view, params) {
  const {receive} = data;
  const choosing = view.mode === 'choose';
  const values = formValues(data, view, params);
  const show = view.error === 'expiry' || params.get('check') === '1';
  const errs = fieldErrors(values, data, show);
  const name = values.product ? nameOf(data, values.product) : '';
  const query = Object.fromEntries(FIELD_KEYS.map(k => [k, values[k]]));
  if (params.get('added')) query.added = params.get('added');
  // Something missing is said by the buttons; a box above the form is only for a save that did not work.
  const banner = view.banner === 'saveFail' ? alert({...receive.saveFailBanner, text: receive.saveFailBanner.text.replace('Fresh milk', name)}) : '';
  const missing = show ? missingLine([['product', 'Product'], ['qty', 'Quantity'], ['ref', 'Batch reference'], ['expiry', 'Expiry date']].filter(([k]) => errs[k]).map(([, label]) => label)) : '';
  const isSaving = !!view.saving;
  const places = LOCATIONS.map(x => `<button type="button" class="entry-place" role="radio" aria-checked="${x === values.location}" tabindex="${x === values.location ? 0 : -1}" data-place="${esc(x)}"><i aria-hidden="true"></i><span><strong>${esc(x)}</strong>${placeHelp(x) ? `<small>${placeHelp(x)}</small>` : ''}</span></button>`).join('');

  const body = banner +
    part('What arrived',
      `<div class="form-field span-all${errs.product ? ' has-error' : ''}"><p class="field-label">Product</p>${productPicker(data, values.product, {searchValue: view.search || '', invalid: !!errs.product})}${errs.product ? `<p class="field-error">${esc(errs.product)}</p>` : ''}</div>` +
      inField(editable(formField({id: 'f-qty', label: 'Quantity', value: values.qty, placeholder: '0', error: errs.qty || ''}), 'f-qty', 'qty'), 'f-qty', 'units') +
      editable(formField({id: 'f-ref', label: 'Batch reference', value: values.ref, placeholder: 'Filled in for you', error: errs.ref || ''}), 'f-ref', 'ref')) +
    part('When it expires',
      withIcon(dateField({id: 'expiry', label: 'Expiry date', value: values.expiry, error: errs.expiry || ''})) +
      `<div class="form-field"><p class="field-label">Or count from today</p><div class="entry-quick">${QUICK.map(([label, n]) => `<button type="button" data-expiry="${daysFrom(TODAY, n)}" aria-pressed="${values.expiry === daysFrom(TODAY, n)}">${label}</button>`).join('')}</div></div>`) +
    part('Where it goes',
      `<div class="entry-places span-all" role="radiogroup" aria-label="Location">${places}</div>` +
      editable(formField({id: 'f-note', label: 'Note (optional)', value: values.note, placeholder: 'For example: two boxes were wet'}), 'f-note', 'note')
        .replace('<div class="form-field', '<div class="form-field span-all').replace('Note (optional)</label>', 'Note <span class="optional">(optional)</span></label>'));

  const save = more => (view.banner === 'saveFail'
    ? button({label: 'Try again', variant: 'primary', route: 'f1.saving-stock', query: {...query, run: '1'}})
    : isSaving
      ? button({label: 'Saving…', variant: 'primary', disabled: true, busy: true})
      : button({label: more ? 'Save and add another' : 'Save stock', variant: more ? 'ghost' : 'primary', route: 'f1.saving-stock', query: {...query, run: '1', ...(more ? {more: '1'} : {})}}));
  const more = isSaving || view.banner === 'saveFail' ? '' : save(true).replace('class="btn ', 'class="btn form-more ');
  const clear = view.search ? button({label: 'Clear search', variant: 'secondary', route: 'f1.choose-a-product', query: params.get('added') ? {added: params.get('added')} : null}) : '';
  // Nothing chosen or typed yet: leaving loses nothing, so Cancel goes straight back. After a saved batch it reads "Finish".
  const untouched = choosing && !values.product && !values.qty && !values.expiry && !values.note;
  const leave = untouched
    ? button({label: addedList(params).length ? 'Finish' : 'Cancel', variant: 'secondary', route: INVENTORY_ROUTE})
    : button({label: 'Cancel', variant: 'secondary', route: 'f1.cancel-unsaved-stock', query});
  const foot = missing + more + clear + leave + save(false);

  const discard = dialog({
    id: 'discard',
    title: receive.discard.title,
    body: `<p>${esc(receive.discard.text)}</p>`,
    actions: button({label: 'Keep editing', variant: 'secondary', route: 'f1.enter-stock-details', query}) +
      button({label: 'Discard changes', variant: 'danger', route: INVENTORY_ROUTE}),
  });
  return `<div class="form-page">${pageHead(receive)}${entry(body, summaryHtml(data, values, params), foot)}</div>` + discard;
}

// Redraws the summary while the user types, before the value is committed to the address.
let live = null;
let jumpToMissing = false; // set by a Save with something missing: the next draw goes to the first such field
function render({route, found, params}) {
  return loadAll().then(data => {
    if (!built) buildShell(data.receive, route);
    const main = document.getElementById('content');
    if (!found || !found.state.view) {
      main.innerHTML = `<div class="empty-block" role="status" data-not-built="${esc(route)}"><h2>Screen not built yet</h2><p>Route: ${esc(route)}</p></div>`;
      document.body.dataset.ready = 'true';
      return;
    }
    const view = found.state.view;
    // The location choice keeps the keyboard focus when the screen is drawn again.
    const focused = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.place : '';
    main.innerHTML = formContent(data, view, params);
    if (jumpToMissing && !view.saving) { jumpToMissing = false; goToMissing(main); }
    if (focused) { const at = [...main.querySelectorAll('[data-place]')].find(x => x.dataset.place === focused); if (at) at.focus(); }
    // After "Save and add another": say what was saved.
    const added = addedList(params);
    if (view.mode === 'choose' && added.length) document.getElementById('toast-slot').innerHTML = toast(`Stock received · ${added[0]}`);

    // Overlays that a state starts with.
    if (view.overlay === 'product') openDropdownById('product');
    if (view.overlay === 'calendar') openDropdownById('expiry');
    if (view.overlay === 'discard') openDialogById('discard');

    // Choosing a product fills in its batch reference; what was already typed stays.
    const product = document.getElementById('product');
    if (product && !product.dataset.bound) {
      product.dataset.bound = '1';
      product.addEventListener('change', e => {
        // The search box inside the list also fires a change; only a chosen product counts.
        if (e.target !== product || !product.dataset.value) return;
        const now = currentParams(), values = formValues(data, view, now);
        const keep = Object.fromEntries(['qty', 'expiry', 'note'].filter(k => values[k]).map(k => [k, values[k]]));
        if (values.location !== 'Receiving bay') keep.location = values.location;
        if (now.get('added')) keep.added = now.get('added');
        goTo('f1.enter-stock-details', {product: product.dataset.value, ...keep});
      });
    }

    // The saving state stays on screen when opened by URL. Save (run=1) resolves when the fixture result arrives. No timer.
    if (view.saving && params.get('run') === '1') {
      const values = formValues(data, view, params);
      const q = Object.fromEntries(FIELD_KEYS.map(k => [k, values[k]]));
      if (params.get('added')) q.added = params.get('added');
      if (Object.keys(fieldErrors(values, data, true)).length) { jumpToMissing = true; goTo('f1.fix-missing-stock-details', {...q, check: '1'}); return; }
      const outcome = params.get('outcome') || data.receive.saveOutcome;
      if (outcome === 'fail') { goTo('f1.save-fails-retry', q); return; }
      const name = nameOf(data, values.product);
      const known = productOf(data, values.product);
      const ref = values.ref.trim();
      addBatch(data.demo, {product: name, productCode: values.product, category: known ? known.category : '', ref, qty: Number(values.qty),
        iso: values.expiry, location: values.location, note: values.note.trim(), cost: costOf(data.demo, values.product) === null ? '' : costOf(data.demo, values.product).toFixed(2)});
      if (params.get('more') === '1') goTo('f1.choose-a-product', {added: [ref, ...addedList(params)].join(',')});
      else goTo('f1.stock-saved', {ref, put: values.location === 'Receiving bay' ? '1' : ''});
      return;
    }
    // A date chosen on the calendar or typed is kept in the address like the other fields.
    const expiry = document.getElementById('expiry');
    if (expiry && !expiry.dataset.bound) {
      expiry.dataset.bound = '1';
      expiry.addEventListener('change', e => { if (e.target === expiry) setParam('expiry', expiry.dataset.value || '', {replace: true}); });
    }
    live = typed => {
      const box = document.getElementById('summary'); if (!box) return;
      const now = currentParams(), values = formValues(data, view, now);
      const qty = document.getElementById('f-qty');
      if (qty) values.qty = qty.value.trim();
      if (typed.id === 'expiry-text') values.expiry = parseDateText(typed.value) || '';
      box.innerHTML = summaryHtml(data, values, now);
    };
    document.body.dataset.ready = 'true';
  });
}

// Quick expiry dates and the location choice are real fields: each writes the address, like typing does.
document.addEventListener('click', e => {
  const quick = e.target.closest('[data-expiry]');
  if (quick) setParam('expiry', quick.dataset.expiry, {replace: true});
  const place = e.target.closest('[data-place]');
  if (place) setParam('location', place.dataset.place, {replace: true});
});
document.addEventListener('keydown', e => {
  const place = e.target.closest && e.target.closest('[data-place]');
  if (!place || !['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  const all = [...document.querySelectorAll('[data-place]')], step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
  const next = all[(all.indexOf(place) + step + all.length) % all.length];
  next.focus();
  setParam('location', next.dataset.place, {replace: true});
});
document.addEventListener('input', e => { if (live && (e.target.id === 'f-qty' || e.target.id === 'expiry-text')) live(e.target); });

mount({defaultRoute: DEFAULT_ROUTE, render});
