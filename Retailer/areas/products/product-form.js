// Add and edit product: flow 13 form states f13.*. One form for both (owner, 25 Nov 2026): the same three parts, the same fields.
// The product (name, category, barcode), how it is sold, and price and cost. Everything but the barcode is required: a product always has
// a category, a regular price, a cost and a selling unit. Edit mode reads the product in the address (product=P-00x); both modes keep
// what the user types in the address and write the catalog store (components/pricing-data.js) when the saving state runs.
// Saving is data-driven: it resolves when the check passes, never on a timer. ?outcome=fail makes the save fail; a saving state stays on screen
// unless the save button adds run=1 (checks only).
import {loadJson} from '../../components/data.js';
import {mount, goTo, setParam, currentParams} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {acts} from '../../components/access.js';
import {esc, button, alert, checkedMark, formField, dropdown, dateField, dialog, toast} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {showDate} from '../../components/demo-data.js';
import {photo, photoSrc, upload, pageHead} from '../../components/retail-parts.js';
import {marginOf, belowCost} from '../../components/vat.js';
import {loadAll, applyStored, catalogOf, currentPrice, costOf, costLine, marginPct, changePrice, changeUnits, setIdentity, addProduct, savePricing, unitProblem, unitsKey, money, MONEY, TODAY_ISO, SELLING_UNITS, isCounted, plural} from '../../components/pricing-data.js';

const LIST_ROUTE = 'f12.browse-products';
const REASONS = ['Supplier cost change', 'Market price', 'End of a promotion', 'Correction', 'Other'];
const KEYS = ['name', 'barcode', 'category', 'price', 'cost', 'unit', 'per', 'eff', 'why'];

let dataPromise = null;
function loadData() {
  if (!dataPromise) {
    dataPromise = Promise.all([loadJson('catalog.json'), loadAll()]).then(([cat, [pricing, demo]]) => ({...cat, pricing, demo}));
  }
  return dataPromise;
}

const narrow = matchMedia('(max-width:68.75em)'); // the same width at which the side panel moves under the form
narrow.addEventListener('change', () => window.dispatchEvent(new Event('grabt:state')));

let built = false;
function buildShell(d, route) {
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + d.branch, user: d.user, content: '<div id="content"></div>'});
  bindShell();
  built = true;
}

// The photo chosen on the form. It is too long for the address, so the page holds it: undefined means "not touched", '' means removed.
let picture, pictureFor = '';
function pictureOf(key) {
  if (key !== pictureFor) { picture = undefined; pictureFor = key; }
  return picture;
}
// A chosen picture, made small enough to keep with the product.
function shrink(file) {
  return new Promise((done, fail) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, 360 / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      done(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('not a picture')); };
    img.src = url;
  });
}
const shownPicture = p => (picture !== undefined ? picture : p?.image || '');

const editable = (html, id, param) => html.replace(`<input class="input" id="${id}"`, `<input class="input" id="${id}" data-param="${param}" data-commit`);
const allProducts = d => catalogOf(d.pricing, d.products).map(x => applyStored(d.pricing, x));
// The product being edited (edit mode only).
const productOf = (d, params) => allProducts(d).find(x => x.code === (params.get('product') || 'P-001')) || allProducts(d)[0];

// What is on the form: the product as stored (edit), the state's example entries (add), then what the user chose and typed (the address carries it).
function formValues(d, view, params, isEdit) {
  let v;
  if (isEdit) {
    const p = productOf(d, params);
    const rec = d.pricing.products[p.code];
    const shown = costOf(d.demo, p.code);
    v = {name: p.name, barcode: p.barcode || '', category: p.category, price: currentPrice(rec), cost: shown === null ? '' : shown.toFixed(2), unit: rec.unit,
      per: rec.perCase ? String(rec.perCase) : '12', eff: TODAY_ISO, why: ''};
    if (view.changed && !params.has('barcode') && !p.edited) v.barcode = d.changedBarcode;
  } else {
    v = {name: view.name || '', barcode: view.barcode || '', category: view.category || '', price: view.price || '', cost: view.cost || '', unit: view.unit || '', per: view.per || '12', eff: TODAY_ISO, why: ''};
  }
  for (const k of KEYS) if (params.has(k)) v[k] = params.get(k);
  return v;
}
const priceChanged = (rec, v) => !!rec && v.price !== '' && Number(v.price).toFixed(2) !== currentPrice(rec);
const costChanged = (d, p, v) => !!p && MONEY.test(v.cost) && Number(v.cost) > 0 && (costOf(d.demo, p.code) === null || Number(v.cost).toFixed(2) !== costOf(d.demo, p.code).toFixed(2));

// Field errors. Nothing is flagged as empty until the user tries to save (show); wrong entries are flagged as they are made.
function formErrors(d, p, v, show, isEdit) {
  const rec = p ? d.pricing.products[p.code] : null;
  const e = {};
  if (!v.name.trim() && show) e.name = d.copy.nameError;
  if (!v.category && show) e.category = d.copy.categoryError;
  const other = v.barcode.trim() && allProducts(d).find(x => (!p || x.code !== p.code) && x.barcode === v.barcode.trim());
  if (other) { e.barcode = `This barcode is already used by ${other.name}.`; e.dupOf = other; }
  if (v.price !== '' ? !(MONEY.test(v.price) && Number(v.price) > 0) : show) e.price = v.price === '' ? 'Enter the selling price.' : 'Enter a price with up to two decimals, such as 5.50.';
  if (v.cost !== '' ? !(MONEY.test(v.cost) && Number(v.cost) > 0) : show) e.cost = v.cost === '' ? 'Enter the cost.' : 'Enter a cost above zero with up to two decimals, such as 2.80.';
  const cost = !e.cost && v.cost !== '' ? Number(v.cost) : (p ? costOf(d.demo, p.code) : null);
  if (!e.price && v.price !== '' && cost !== null && belowCost(Number(v.price), cost)) e.price = `${money(v.price)} includes VAT and is below the cost of ${money(cost)} once it is taken out. A below-cost price needs an approver: review a stock offer instead.`;
  if (isEdit && (priceChanged(rec, v) || costChanged(d, p, v))) {
    if (v.eff < TODAY_ISO) e.eff = 'The price cannot start in the past. Choose today or a later date.';
    if (!v.why && show) e.why = 'Choose the reason for the change.';
  }
  if (!v.unit) { if (show) e.unit = 'Choose the selling unit.'; }
  else if (isEdit) { const problem = unitProblem(d.pricing, d.demo, p.code, {unit: v.unit, perCase: v.per}); if (problem) e.unit = problem; }
  else if (isCounted(v.unit) && !/^[1-9]\d{0,3}$/.test(v.per)) e.unit = `Enter a whole number of ${plural(v.unit).toLowerCase()} in one case, such as 12.`;
  return e;
}
const hasErrors = e => Object.keys(e).some(k => k !== 'dupOf');

// The three parts of the approved form (27 Nov 2026): the product, how it is sold, price and cost; beside them, how it will look in the shop.
const field = (html, id, param, attrs = '') => editable(html, id, param).replace(`id="${id}"`, `id="${id}"${attrs ? ` ${attrs}` : ''}`);
const choice = (label, id, error, options, value, param, placeholder) =>
  `<div class="form-field${error ? ' has-error' : ''} span-all"><p class="field-label">${esc(label)}</p>` +
  dropdown({id, label, options: options.map(x => ({value: x, label: x})), value, param, placeholder, invalid: !!error}) +
  (error ? `<p class="field-error">${esc(error)}</p>` : '') + `</div>`;
const amountOf = text => (MONEY.test(String(text)) && Number(text) > 0 ? Number(text) : null);

// What the product will look like in the shop, and what each sale earns. It follows what is typed.
function sideInner(d, p, v, added) {
  const price = amountOf(v.price);
  const typed = amountOf(v.cost);
  const cost = typed !== null ? typed : (p && v.cost === '' ? costOf(d.demo, p.code) : null);
  const earn = price !== null && cost !== null ? marginOf(price, cost) : null;
  const bad = earn !== null && earn < 0;
  const row = (term, what, red = false) => `<div><dt>${term}</dt><dd${red ? ' class="is-bad"' : ''}>${what}</dd></div>`;
  const weight = !!v.unit && !isCounted(v.unit);
  const per = /^[1-9]\d{0,3}$/.test(v.per) ? Number(v.per) : null;
  return `<h2>In the shop</h2><div class="pf-card">${photo(shownPicture(p), 'is-large')}<div>` +
    `<strong${v.name.trim() ? '' : ' class="is-empty"'}>${esc(v.name.trim() || 'Product name')}</strong><span>${esc(v.category || 'Category')}</span>` +
    `<p><b>${money(price === null ? 0 : price)}</b>${v.unit ? ` <em>per ${esc(v.unit.toLowerCase())}</em>` : ''}</p></div></div>` +
    `<dl>${row('You earn on each', earn === null ? 'Not yet' : money(earn), bad)}${row('Margin', earn === null ? 'Not yet' : `${marginPct(cost, price)}%`, bad)}` +
    (weight ? '' : row('Cost of one case', cost !== null && per !== null && v.unit ? money(cost * per) : 'Not yet')) + `</dl>` +
    (added.length ? `<h3>Added just now</h3><ul class="pf-added">${added.map(a => `<li><span>${esc(a.name)}</span><span>${money(currentPrice(d.pricing.products[a.code]))}</span></li>`).join('')}</ul>` : '');
}
const addedOf = (d, params) => String(params.get('added') || '').split(',').filter(code => d.pricing.products[code])
  .map(code => ({code, name: allProducts(d).find(x => x.code === code)?.name || code}));

function formContent(d, route, view, params) {
  const c = d.copy;
  const isEdit = view.mode === 'edit';
  const p = isEdit ? productOf(d, params) : null;
  const rec = p ? d.pricing.products[p.code] : null;
  const v = formValues(d, view, params, isEdit);
  pictureOf(isEdit ? p.code : 'new');
  const show = params.get('check') === '1' || view.banner === 'invalid' || view.banner === 'recover';
  const errs = formErrors(d, p, v, show, isEdit);
  const pc = isEdit && priceChanged(rec, v), cc = isEdit && costChanged(d, p, v);
  const dup = errs.dupOf;
  const banner = view.banner === 'saveFail' ? alert(c.saveFailBanner) : view.banner === 'editFail' ? alert(c.editFailBanner)
    : dup ? alert({title: 'Barcode already belongs to another product', text: `This barcode belongs to ${dup.name}. Use a different barcode or open that product.`})
    : checkedMark(show && hasErrors(errs));

  const unitName = (v.unit || 'unit').toLowerCase();
  const line = p ? costLine(d.demo, p.code) : null;
  const counted = !v.unit || isCounted(v.unit);

  const what = [
    field(formField({id: 'f-name', label: 'Name', value: v.name, placeholder: 'For example: Fresh milk 1 L', error: errs.name || ''}), 'f-name', 'name').replace('<div class="form-field', '<div class="form-field span-all'),
    choice('Category', 'category', errs.category, d.categories, v.category, 'category', 'Choose a category').replace(/<\/div>$/, `${!isEdit && acts('settings.change') ? `<div>${button({label: 'Manage categories', variant: 'ghost', compact: true, route: 'f22.categories', query: {from: 'product', ...v}})}</div>` : ''}</div>`),
    field(formField({id: 'f-barcode', label: 'Barcode (optional)', value: v.barcode, helper: errs.barcode ? '' : 'Leave empty if there is none.', error: errs.barcode || ''}), 'f-barcode', 'barcode', 'inputmode="numeric"'),
    `<div class="form-field span-all"><p class="field-label">Photo (optional)</p>${upload({id: 'f-photo', label: 'Photo of the product', types: ['jpg', 'jpeg', 'png'], typesText: 'JPG or PNG', max: 1,
      files: shownPicture(p) ? [{name: picture ? 'New photo' : 'Current photo', url: photoSrc(shownPicture(p))}] : [],
      onAdd: ([file]) => shrink(file).then(data => { picture = data; showSide(d, view); }, () => { document.getElementById('f-photo-problem').textContent = `${file.name} could not be read as a picture.`; }),
      onRemove: () => { picture = ''; showSide(d, view); }})}</div>`,
  ].join('');

  const how = [
    choice('Sold by', 'unit', errs.unit && !v.unit ? errs.unit : '', SELLING_UNITS, v.unit, 'unit', 'Choose how you sell it'),
    counted ? field(formField({id: 'f-per', label: 'Units in one case', value: v.per, helper: 'Used when a full case arrives.'}), 'f-per', 'per', `inputmode="numeric" data-suffix="${esc(v.unit ? plural(v.unit).toLowerCase() : 'units')}"`)
      : `<p class="field-help span-all">Sold by weight, down to 1 gram.</p>`,
  ].join('');

  // What a change of price or cost will do, said under the fields.
  const effects = [];
  if (isEdit && !errs.price && v.price !== '') {
    if (cc && costOf(d.demo, p.code) !== null) effects.push(`The cost changes from ${money(costOf(d.demo, p.code))} to ${money(v.cost)} per ${unitName}${line ? `, and batch ${line.code} is updated` : ''}. Past sales and movements keep their recorded values.`);
    if (pc) effects.push(v.eff > TODAY_ISO ? `The new price starts on ${showDate(v.eff)}. Until then ${money(currentPrice(rec))} stays in force.` : 'The new price starts today.');
  }
  if (isEdit) effects.push('Posted sales keep their original prices. An external POS needs its own price sync.');
  const priceFields = [
    field(formField({id: 'f-price', label: v.unit ? `Selling price per ${v.unit.toLowerCase()}` : 'Selling price', value: v.price, placeholder: '0.00', helper: 'Includes 15% VAT.', error: errs.price || ''}), 'f-price', 'price', 'inputmode="decimal" data-prefix="SAR"'),
    field(formField({id: 'f-cost', label: 'Cost', value: v.cost, placeholder: '0.00', helper: line ? `Without VAT. This is the cost of batch ${line.code}, which sells first.` : 'Without VAT.', error: errs.cost || ''}), 'f-cost', 'cost', 'inputmode="decimal" data-prefix="SAR"'),
    pc || cc ? dateField({id: 'eff', label: 'Starts on', value: v.eff, error: errs.eff || ''}) : '',
    pc || cc ? choice('Reason for the change', 'f-why', errs.why, REASONS, v.why, 'why', 'Choose a reason') : '',
  ].join('');

  const added = isEdit ? [] : addedOf(d, params);
  const q = {...Object.fromEntries(KEYS.map(k => [k, v[k]])), ...(isEdit ? {product: p.code, n: String(rec.history.length), un: unitsKey(rec)} : {}), ...(params.get('added') ? {added: params.get('added')} : {})};
  const saveRoute = isEdit ? 'f13.saving-product-edits' : 'f13.saving-a-new-product';
  const failed = view.banner === 'saveFail' || view.banner === 'editFail';
  const primary = view.saving ? button({label: 'Saving…', variant: 'primary', disabled: true, busy: true})
    : button({label: failed ? 'Try again' : 'Save product', variant: 'primary', route: saveRoute, query: {...q, run: '1'}});
  const more = isEdit || view.saving ? '' : button({label: 'Save and add another', variant: 'ghost', route: saveRoute, query: {...q, run: '1', more: '1'}}).replace('class="btn ', 'class="btn form-more ');
  const secondary = button({label: 'Cancel', variant: 'secondary', route: isEdit ? 'f13.discard-product-edits' : 'f13.cancel-adding-a-product', query: q}) +
    (dup ? button({label: 'Open existing product', variant: 'secondary', route: 'f12.view-product-details', product: dup.code}) : '');
  const card = (title, about, inner, extra = '') => `<section class="form-card"><h2 class="card-title">${esc(title)}</h2><p class="card-text">${esc(about)}</p><div class="form-grid">${inner}</div>${extra}</section>`;
  const back = isEdit ? {label: p.name, route: 'f12.view-product-details', query: {product: p.code}} : {label: 'Products', route: LIST_ROUTE};
  const side = `<aside class="pf-side" id="pf-side" aria-label="In the shop">${sideInner(d, p, v, added)}</aside>`;
  // On one column the result is read before the buttons; on two it sits beside the form.
  const oneColumn = narrow.matches;
  const bodyHtml = `<div class="form-page">` + pageHead({back, title: isEdit ? 'Edit product' : 'Add product', lead: isEdit ? `${p.code} · Stock quantities and expiry dates stay as they are.` : 'You add stock later, when it arrives.'}) +
    `<div class="pf-layout"><div class="pf-main">` + banner + `<div class="stack">` +
    card('The product', 'What staff and customers see.', what) +
    card('How you sell it', 'This sets how stock is counted.', how, (errs.unit && v.unit ? `<p class="field-error" role="alert">${esc(errs.unit)}</p>` : '') + (isEdit ? '<p class="field-help">Existing stock, receipts and sales keep their recorded quantities and units.</p>' : '')) +
    card('Price and cost', 'For one unit, in riyals.', priceFields, effects.length ? `<div class="stack-tight">${effects.map(l => `<p class="field-help">${esc(l)}</p>`).join('')}</div>` : '') + `</div>` +
    (oneColumn ? side : '') +
    `<div class="form-footer">${more}${secondary}${primary}</div></div>${oneColumn ? '' : side}</div></div>`;
  const discard = dialog({id: 'discard', title: c.discard.title, body: `<p>${esc(c.discard.text)}</p>`,
    actions: button({label: 'Keep editing', variant: 'secondary', route: isEdit ? 'f13.edit-product-details' : 'f13.add-a-product', query: q}) +
      button({label: 'Discard changes', variant: 'danger', route: isEdit ? 'f12.view-product-details' : LIST_ROUTE, product: isEdit ? p.code : ''})});
  return bodyHtml + discard;
}

// The preview follows the fields while they are typed; the fields are saved when the user leaves them.
function showSide(d, view) {
  const at = document.getElementById('pf-side');
  if (!at) return;
  const isEdit = view.mode === 'edit', params = currentParams();
  const p = isEdit ? productOf(d, params) : null;
  const v = formValues(d, view, params, isEdit);
  for (const k of ['name', 'barcode', 'price', 'cost', 'per']) { const input = document.getElementById('f-' + k); if (input) v[k] = input.value; }
  at.innerHTML = sideInner(d, p, v, isEdit ? [] : addedOf(d, params));
}
function followTyping(d, view) {
  document.getElementById('content').oninput = e => { if (e.target.type !== 'file') showSide(d, view); };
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
    main.innerHTML = formContent(d, route, view, params);
    followTyping(d, view);
    // "Change price" on the product page opens the form at the price.
    if (params.get('focus') === 'price') {
      const url = new URL(location.href);
      url.searchParams.delete('focus');
      history.replaceState(null, '', url);
      setTimeout(() => { const input = document.getElementById('f-price'); input?.scrollIntoView({block: 'center'}); input?.focus({preventScroll: true}); }, 0);
    }
    // The product just added with "Save and add another": say so once and start the next one at its name.
    const justAdded = params.get('toast') && addedOf(d, params).find(a => a.code === params.get('toast'));
    if (justAdded) {
      document.getElementById('toast-slot').innerHTML = toast(`${justAdded.name} added.`);
      const url = new URL(location.href);
      url.searchParams.delete('toast');
      history.replaceState(null, '', url);
      queueMicrotask(() => document.getElementById('f-name')?.focus());
    }
    if (view.overlay === 'discard') openDialogById('discard');
    // The start date is kept in the address like the other fields.
    const eff = document.getElementById('eff');
    if (eff) eff.addEventListener('change', e => { if (e.target === eff) setParam('eff', eff.dataset.value || '', {replace: true}); });
    if (view.overlay === 'category') {
      const cat = document.getElementById('category');
      if (cat) cat.querySelector('.dd-trigger').click();
    }
    const isEdit = view.mode === 'edit';
    // A barcode that belongs to another product takes the focus.
    const live = formErrors(d, isEdit ? productOf(d, params) : null, formValues(d, view, params, isEdit), false, isEdit);
    if (live.dupOf) document.getElementById('f-barcode')?.focus();

    // Saving resolves when the check passes. No timer. The write happens here, once (the address a Save click opens carries the values).
    if (view.saving && params.get('run') === '1') {
      const fail = params.get('outcome') === 'fail' || d.saveOutcome === 'fail';
      const real = isEdit ? params.has('product') && params.has('name') : params.has('name');
      if (!fail && real) {
        const p = isEdit ? productOf(d, params) : null;
        const v = formValues(d, view, params, isEdit);
        const errs = formErrors(d, p, v, true, isEdit);
        const q = {...Object.fromEntries(KEYS.map(k => [k, v[k]])), ...(isEdit ? {product: p.code} : {})};
        if (hasErrors(errs) || errs.dupOf) { goTo(isEdit ? 'f13.edit-product-details' : 'f13.fix-missing-product-fields', {...q, check: '1', ...(params.get('added') ? {added: params.get('added')} : {})}); return; }
        if (isEdit) {
          const rec = d.pricing.products[p.code];
          setIdentity(d.pricing, p.code, {name: v.name.trim(), barcode: v.barcode.trim(), category: v.category, image: picture}, d.demo, p.name);
          picture = undefined;
          changeUnits(d.pricing, p.code, {unit: v.unit, perCase: v.per, n: params.get('un')});
          if (priceChanged(rec, v) || costChanged(d, p, v)) changePrice(d.pricing, p.code, {price: v.price, effective: v.eff, reason: v.why, n: params.get('n'), cost: v.cost, demo: d.demo});
          goTo('f13.product-changes-saved', {product: p.code, saved: '1'});
        } else {
          // The same saved address opened again must not add a second product.
          const key = JSON.stringify(q);
          if (d.pricing.lastAdd !== key) {
            const row = addProduct(d.pricing, d.products, {name: v.name.trim(), barcode: v.barcode.trim(), category: v.category, price: v.price, cost: v.cost, unit: v.unit, perCase: v.per, image: picture || ''});
            picture = undefined;
            d.pricing.lastAdd = key;
            d.pricing.lastAddCode = row.code;
            savePricing(d.pricing);
          }
          if (params.get('more') === '1') {
            // The next product is usually of the same kind: the category and the unit stay.
            const added = [d.pricing.lastAddCode, ...String(params.get('added') || '').split(',').filter(x => x && x !== d.pricing.lastAddCode)];
            goTo('f13.add-a-product', {category: v.category, unit: v.unit, per: v.per, added: added.join(','), toast: d.pricing.lastAddCode});
          } else goTo('f13.product-added', {code: d.pricing.lastAddCode, saved: '1'});
        }
        return;
      }
      goTo(fail ? (isEdit ? 'f13.edit-fails-retry' : 'f13.create-fails-retry') : (isEdit ? 'f13.product-changes-saved' : 'f13.product-added'));
      return;
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: 'f13.add-a-product', render});
