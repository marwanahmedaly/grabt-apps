// Checkout: flow 44 (Sales), states f44.*. Basket, adding a product, the blocks (a recalled lot, a stock conflict, a lost connection, no
// register session) and discarding an unpaid basket. Nine states are copied from Figma (345:849733 to 357:857552 and 346:865973); the empty
// basket is designed. Business rules: money adds up (the subtotal is the sum of the lines; tax is 15%; the total is the subtotal plus tax);
// a recalled lot cannot be sold; the quantity is a whole number of units above zero and at most the saleable stock; a basket cannot be paid
// while the connection is down; a sale needs an open register; discarding an unpaid basket posts no payment or stock movement. Money is
// compared in cents. The add-product form is built once with the page so typing keeps focus.
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, linkAction, breadcrumb, dialog, dropdown, emptyBlock, table, chip} from '../../components/ui.js';
import {sectionNav} from '../../components/section-nav.js';
import {overviewCard} from '../../components/record.js';
import {openDialogById, openDropdownById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFact, scanInput, setScanField} from '../../components/scan-form.js';

const R = {
  basket: 'f44.checkout-two',
  empty: 'f44.checkout-empty',
  add: 'f44.add-product-ready',
  menu: 'f44.add-product-menu',
  invalid: 'f44.add-quantity-invalid',
  conflict: 'f44.stock-conflict',
  blocked: 'f44.lot-blocked',
  offline: 'f44.offline',
  guard: 'f44.session-guard',
  discard: 'f44.discard',
  open: 'f46.opening-ready',
  openSales: 'f44.open-sales',
};
const WHOLE = /^\d{1,4}$/;
const SALEABLE = 24;
const TAX = 15;
const cents = s => Math.round(parseFloat(s) * 100);
const money = c => (c / 100).toFixed(2);
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

let built = false;
function buildShell(d, route) {
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div id="sections" hidden></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    `<div id="add-view" class="stack page-stack"><section class="form-card"><h2 class="card-title" id="add-card"></h2><div class="form-grid">` +
    `<div id="product-slot"></div>` +
    `<div id="qty-slot">${scanInput('qty', d.addProduct.qtyLabel, 'qty', 'inputmode="numeric"')}</div>` +
    `</div><div id="add-message"></div></section></div>` +
    `</div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="links" class="link-row"></div>` +
    `<div id="dialog-slot"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: d.crumb, user: d.user.name, who: d.user.who, content, demoBadge: false});
  bindShell();
  document.querySelector('#qty-slot label').id = 'qty-label';
  built = true;
}

const setValue = (id, value) => { const i = document.getElementById(id); if (document.activeElement !== i) i.value = value; };

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'basket',
    product: String(pick('product', p.product ?? '')),
    qty: String(pick('qty', p.qty ?? '')).trim(),
    offline: !!p.offline,
    dialog: p.dialog || null,
    menu: !!p.menu,
    empty: !!p.empty,
    toast: params.get('toast') || p.toast || null,
  };
}

function render({route, found, params}) {
  return loadJson('checkout.json').then(d => {
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    for (const id of ['body', 'footer', 'crumbs', 'dialog-slot', 'links', 'toast-slot', 'product-slot', 'add-message']) el(id).innerHTML = '';
    show('body', false); show('add-view', false); show('links', false); show('sections', false);
    el('title').textContent = ''; el('sub').textContent = d.register;
    el('page').className = 'form-page';

    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const v = resolveView(found, params);
    const root = {label: d.basket.crumbs[0], route: R.guard};
    const lines = d.basket.lines.map(l => ({...l, total: l.qty * cents(l.price)}));
    const subtotal = lines.reduce((s, l) => s + l.total, 0);
    const tax = Math.round(subtotal * TAX / 100);
    const total = subtotal + tax;

    if (v.screen === 'open-sales') {
      // The Checkout section: the open sales on this branch. Each row opens that sale's basket; with none, the empty state starts one.
      const F = d.openSales;
      el('title').textContent = F.title;
      el('sub').textContent = d.branch;
      el('sections').innerHTML = sectionNav('sales', 'checkout'); show('sections', true);
      show('body', true);
      if (v.empty || F.rows.length === 0) {
        el('body').innerHTML = emptyBlock({title: F.empty.title, text: F.empty.text});
        el('footer').innerHTML = button({label: F.empty.add, variant: 'primary', route: R.empty});
      } else {
        el('body').innerHTML = table({label: F.card, className: 'wide spaced', head: F.head, rows: F.rows.map(r => [
          `<div data-label="${esc(F.head[0])}"><span class="strong">${esc(r.ref)}</span></div>`,
          `<div data-label="${esc(F.head[1])}">${esc(r.register)}</div>`,
          `<div data-label="${esc(F.head[2])}">${esc(r.items)}</div>`,
          `<div data-label="${esc(F.head[3])}">${esc(r.total)}</div>`,
          `<div data-label="${esc(F.head[4])}">${chip(r.tone, r.status)}</div>`,
          `<div data-label="${esc(F.head[5])}">${button({label: F.action, variant: 'secondary', route: r.route, aria: `${F.action}: ${r.ref}`})}</div>`])});
        el('footer').innerHTML = button({label: F.empty.add, variant: 'primary', route: R.empty});
      }
    } else if (v.screen === 'basket') {
      const F = d.basket;
      el('title').textContent = F.title;
      // A sale opened from the Checkout list goes back to that list (not to the register session).
      el('crumbs').innerHTML = breadcrumb([{label: d.openSales.crumb, route: R.openSales}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = (v.offline ? `<div class="notice-outline" role="alert" tabindex="-1">${esc(d.offline.notice)}</div>` : '') +
        `<section class="form-card"><h2 class="card-title">${esc(F.card)}</h2><p class="card-text">${esc(F.cardText)}</p>` +
        table({label: F.card, className: 'wide plain-rows', head: F.head, rows: lines.map(l => [
          `<div data-label="${esc(F.head[0])}">${esc(l.product)}</div>`, `<div data-label="${esc(F.head[1])}">${esc(String(l.qty))}</div>`,
          `<div data-label="${esc(F.head[2])}">${esc(l.unit)}</div>`, `<div data-label="${esc(F.head[3])}">SAR ${esc(l.price)}</div>`,
          `<div data-label="${esc(F.head[4])}">SAR ${money(l.total)}</div>`])}) +
        `<dl class="record-facts"><div class="record-row"><dt>Subtotal before tax</dt><dd>SAR ${money(subtotal)}</dd></div>` +
        `<div class="record-row"><dt>Tax · ${TAX}%</dt><dd>SAR ${money(tax)}</dd></div>` +
        `<div class="record-row is-total"><dt>Customer total</dt><dd>SAR ${money(total)}</dd></div>` +
        `<div class="record-row"><dt>Saleable at scan</dt><dd>${esc(F.saleable)}</dd></div>` +
        `<div class="record-row"><dt>Lot</dt><dd>${esc(F.lot)}</dd></div>` +
        `<div class="record-row"><dt>Payment</dt><dd>${esc(F.payment)}</dd></div></dl></section>`;
      if (v.offline) {
        el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancelSale, route: R.discard})}</div>` +
          button({label: d.offline.reconnect, variant: 'primary', route: R.basket});
      } else {
        el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancelSale, route: R.discard})}</div>` +
          button({label: F.pay, variant: 'primary', route: 'f44.pay-method'});
      }
      el('links').innerHTML = '';
      if (v.dialog === 'discard') {
        const x = d.discard;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, route: R.basket}) + button({label: x.discard, variant: 'danger', route: R.empty})});
        openDialogById('discard-dialog');
      }
    } else if (v.screen === 'empty') {
      const F = d.empty;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([root, {label: d.basket.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = `<section class="form-card"><h2 class="card-title">${esc(F.card)}</h2><p class="card-text">${esc(F.text)}</p>` +
        `<dl class="record-facts"><div class="record-row"><dt>Customer total</dt><dd>SAR 0.00</dd></div></dl></section>`;
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.guard})}</div>` +
        button({label: F.add, variant: 'primary', route: R.add});
    } else if (v.screen === 'add') {
      const F = d.addProduct;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([root, {label: F.crumbs[1]}]);
      show('add-view', true);
      el('add-card').textContent = F.card;
      el('product-slot').innerHTML = `<div class="form-field"><p class="field-label">${esc(F.productLabel)}</p>` +
        dropdown({id: 'product', label: F.productLabel, param: 'product', value: v.product, placeholder: F.placeholder,
          options: F.products.map(([value, label]) => ({value, label}))}) + `</div>`;
      el('qty-label').textContent = F.qtyLabel;
      setValue('qty', v.qty);
      const isWhole = WHOLE.test(v.qty);
      const n = Number(v.qty);
      const invalid = v.qty !== '' && (!isWhole || n < 1);
      const conflict = isWhole && n > SALEABLE;
      setScanField(el('add-view'), 'qty', invalid ? F.invalid : conflict ? F.conflict : '');
      el('add-message').innerHTML = conflict ? `<p class="card-text" role="status">${esc(F.conflictText)}</p>` : '';
      const chosen = v.product !== '';
      const canAdd = chosen && isWhole && n >= 1 && !conflict;
      const label = v.menu || !chosen ? 'Add to basket' : 'Update basket';
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, route: R.basket})}</div>` +
        button({label: label, variant: 'primary', route: R.basket, query: {product: v.product, qty: v.qty}, disabled: !canAdd});
      if (v.menu) openDropdownById('product');
    } else if (v.screen === 'blocked') {
      const F = d.blocked;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([root, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: F.facts.map(([l, x]) => ({label: l, value: x}))}) +
        `<p class="card-text">${esc(F.text)}</p>`;
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.basket})}</div>` +
        button({label: F.primary, variant: 'primary', route: R.empty});
    } else if (v.screen === 'guard') {
      const F = d.guard;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([root, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: F.facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.empty})}</div>` +
        button({label: F.primary, variant: 'primary', route: R.open});
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.basket, render});
