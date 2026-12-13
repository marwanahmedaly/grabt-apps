// Customer returns and exchanges: flow 45 (Sales), states f45.*. Find the original purchase, return part of it for a refund, request approval,
// and register the returned goods once the refund is approved. Twelve states are copied from Figma (363:684 to 363:10271); the received
// state is designed. Business rules: the return quantity is a whole number from 1 to what is still eligible on the receipt; a return needs a
// reason; the refund for a unit is its price plus its tax (SAR 5.75), so the refund is the quantity times that; submitting requests approval
// and posts neither stock nor money; the requester cannot approve their own request. Money is compared in cents. The forms are built once
// with the page so typing keeps focus.
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, linkAction, breadcrumb, emptyBlock, footerPrimary} from '../../components/ui.js';
import {overviewCard} from '../../components/record.js';
import {loadJson} from '../../components/data.js';
import {scanFact, scanInput, setScanField} from '../../components/scan-form.js';

const R = {
  find: 'f45.find-original',
  ready: 'f45.find-ready',
  notFound: 'f45.find-not-found',
  eligible: 'f45.eligible',
  setup: 'f45.return-setup',
  qtyReady: 'f45.return-qty-ready',
  excess: 'f45.return-qty-excess',
  reasonReq: 'f45.return-reason-required',
  review: 'f45.return-review',
  pending: 'f45.return-pending',
  approved: 'f45.return-approved',
  received: 'f45.return-received',
  denied: 'f45.return-self-denied',
  sales: 'f42.sales-home',
};
const WHOLE = /^\d{1,2}$/;
const cents = s => Math.round(parseFloat(s) * 100);
const money = c => (c / 100).toFixed(2);
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

let built = false;
function buildShell(d, route) {
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    `<div id="form-view" class="stack page-stack"><section class="form-card"><h2 class="card-title" id="form-card"></h2><div class="form-grid">` +
    `<div id="ref-slot">${scanInput('ref', d.find.field, 'ref', 'autocomplete="off"')}</div>` +
    `<div id="qty-slot">${scanInput('qty', d.setup.qtyField, 'qty', 'inputmode="numeric"')}</div>` +
    `<div id="facts-slot"></div>` +
    `</div>` +
    `<div id="reason-slot" class="form-field"><label for="reason">${esc(d.setup.reason)}</label>` +
    `<textarea class="input" id="reason" data-param="reason" rows="3" autocomplete="off"></textarea>` +
    `<p class="field-help" id="reason-help">${esc(d.setup.reasonHint)}</p><p class="field-error" id="reason-error" hidden></p></div>` +
    `<p class="card-text" id="hint"></p></section></div>` +
    `</div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="links" class="link-row"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: d.crumb, user: d.user.name, who: d.user.who, content, demoBadge: false});
  bindShell();
  document.querySelector('#ref-slot label').id = 'ref-label';
  document.querySelector('#qty-slot label').id = 'qty-label';
  built = true;
}

const setValue = (id, value) => { const i = document.getElementById(id); if (document.activeElement !== i) i.value = value; };

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'find',
    ref: String(pick('ref', p.ref ?? '')).trim(),
    qty: String(pick('qty', p.qty ?? '')).trim(),
    reason: String(pick('reason', p.reason ?? '')),
    notFound: !!p.notFound,
    required: !!p.required,
    notice: params.get('notice') === '1' || !!p.notice,
    toast: params.get('toast') || p.toast || null,
  };
}

function render({route, found, params}) {
  return loadJson('customer-returns.json').then(d => {
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    for (const id of ['body', 'footer', 'crumbs', 'links', 'facts-slot', 'toast-slot']) el(id).innerHTML = '';
    show('body', false); show('form-view', false); show('ref-slot', false); show('qty-slot', false); show('reason-slot', false); show('links', false);
    el('hint').textContent = '';
    el('title').textContent = ''; el('sub').textContent = d.branch;
    el('page').className = 'form-page';
    el('form-card').hidden = false;

    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const v = resolveView(found, params);
    const qtyWhole = WHOLE.test(v.qty);
    const n = Number(v.qty);
    const qtyOk = qtyWhole && n >= 1 && n <= d.eligibleQty;
    const reasonOk = v.reason.trim() !== '';
    const refund = qtyOk ? n * (cents(d.unitPrice) + cents(d.unitTax)) : 0;
    const root = {label: d.find.crumbs[0], route: R.sales};

    if (v.screen === 'find') {
      const F = d.find;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([root, {label: F.crumbs[1]}]);
      show('form-view', true); show('ref-slot', true);
      el('form-card').textContent = F.card;
      el('ref-label').textContent = F.field;
      setValue('ref', v.ref);
      el('hint').textContent = F.hint;
      setScanField(el('form-view'), 'ref', v.notFound ? F.notFound : '');
      const lookup = v.ref === d.receipt;
      // A disabled Find button says why, on the screen (not only in a hover title).
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, route: R.sales})}</div>` +
        footerPrimary(button({label: F.find, variant: 'primary', route: lookup ? R.eligible : R.notFound, query: lookup ? null : {ref: v.ref}, disabled: v.ref === ''}), v.ref === '' ? F.needRef : '');
    } else if (v.screen === 'eligible') {
      const F = d.eligible;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.find}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [
        {label: 'Original purchase', value: `${d.receipt} · ${d.sale} · 17 Oct 2026, 10:00`}, {label: 'Product / lot', value: 'Fresh yogurt · P-001 · YOG-1023'},
        {label: 'Purchased', value: '2 units'}, {label: 'Already returned', value: '0 units'}, {label: 'Available to return', value: `${d.eligibleQty} units`},
        {label: 'Original unit price', value: `SAR ${d.unitPrice} before tax`}, {label: 'Original unit tax', value: `SAR ${d.unitTax} · configured 15%`},
        {label: 'Paid per unit', value: `SAR ${money(cents(d.unitPrice) + cents(d.unitTax))} · Cash`}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.find})}${button({label: F.exchange, disabled: true, title: F.exchangeReason})}</div>` +
        button({label: F.primary, variant: 'primary', route: R.setup});
    } else if (v.screen === 'setup') {
      const F = d.setup;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.eligible}, {label: F.crumbs[1]}]);
      show('form-view', true); show('qty-slot', true); show('reason-slot', true);
      el('form-card').textContent = F.card;
      el('qty-label').textContent = F.qtyField;
      setValue('qty', v.qty);
      setValue('reason', v.reason);
      el('facts-slot').innerHTML = F.facts.map(([l, x]) => scanFact(l, x)).join('');
      const excess = qtyWhole && n > d.eligibleQty;
      setScanField(el('form-view'), 'qty', v.qty !== '' && !qtyWhole ? 'Enter a whole number of units.' : excess ? fill(F.excess, {eligible: d.eligibleQty}) : '');
      el('reason-error').hidden = !(v.required && !reasonOk);
      el('reason-error').textContent = v.required && !reasonOk ? F.reasonRequired : '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, route: R.eligible})}</div>` +
        footerPrimary(button({label: F.review, variant: 'primary', route: R.review, query: {qty: v.qty, reason: v.reason}, disabled: !(qtyOk && reasonOk)}), qtyOk && reasonOk ? '' : F.needReason);
    } else if (v.screen === 'review') {
      const F = d.review;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: d.setup.crumbs[1], route: R.setup}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [
        {label: 'Return request', value: 'RMA-024 · Version 1'}, {label: 'Original purchase', value: `${d.receipt} · ${d.sale}`},
        {label: 'Returned item', value: `P-001 · YOG-1023 · ${v.qty} of ${d.eligibleQty} eligible`}, {label: 'Original saved price / tax', value: `SAR ${d.unitPrice} + SAR ${d.unitTax}`},
        {label: 'Cash refund', value: `SAR ${money(refund)}`}, {label: 'Condition / disposition', value: 'Damaged packaging · Returns hold'},
        {label: 'Reason', value: v.reason}, {label: 'Requester', value: `${d.user.name} · Al Olaya`}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.setup, query: {qty: v.qty, reason: v.reason}})}</div>` +
        button({label: F.primary, variant: 'primary', route: R.pending, query: {notice: '1'}});
    } else if (v.screen === 'pending' || v.screen === 'approved' || v.screen === 'received') {
      const F = d[v.screen];
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.sales}, {label: F.crumbs[1]}]);
      show('body', true);
      const status = {pending: 'Awaiting refund approval', approved: 'Refund approved · Goods not registered', received: 'Goods registered to the returns hold'}[v.screen];
      const stock = {pending: 'Not registered', approved: 'Not registered', received: 'Registered to returns hold · 1 unit'}[v.screen];
      el('body').innerHTML = (v.screen === 'pending' && (v.notice || v.toast) ? `<div class="notice-outline" role="status">${esc(d.pending.notice)}</div>` : '') +
        overviewCard({title: F.card, text: F.intro, facts: [
          {label: 'Session status', value: 'Open'}, {label: 'Cash balance', value: d.cashBalance}, {label: 'Customer return', value: 'RMA-024 · Version 1'},
          {label: 'Return status', value: status}, {label: 'Refund', value: `SAR ${money(cents(d.unitPrice) + cents(d.unitTax))} · Not paid`},
          {label: 'Returned stock', value: stock}, {label: 'Saleable shelf stock', value: '22 units · Unchanged by the return'}]});
      if (v.screen === 'pending') {
        el('footer').innerHTML = `<div class="btn-row">${button({label: d.pending.refresh, route: R.pending})}</div>` +
          button({label: d.pending.back, variant: 'primary', route: R.sales});
      } else if (v.screen === 'approved') {
        el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.pending})}</div>` +
          button({label: F.primary, variant: 'primary', route: R.received});
      } else {
        el('footer').innerHTML = button({label: F.back, variant: 'primary', route: R.approved});
      }
    } else if (v.screen === 'denied') {
      const F = d.denied;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.sales}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: F.facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = button({label: F.back, variant: 'primary', route: R.sales});
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.find, render});
