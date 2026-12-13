// Register sessions: flow 46 (Sales), states f46.*. Opening and closing the cash drawer of a register. Copied from Figma 345:850071 to 346:863719
// (8 frames); the other states are designed from the same components. Business rules: the opening cash is zero or positive, up to two
// decimals; the expected closing cash is the opening float plus the cash sales (SAR 111.50); a different count needs a recount and a cash
// difference request (flow 47) before the session can close; a session cannot close while a payment is unresolved. Money is compared in
// cents, so the difference is exact. The forms are built once with the page so typing keeps focus.
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, linkAction, breadcrumb, toast, dialog, emptyBlock} from '../../components/ui.js';
import {overviewCard} from '../../components/record.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFact, scanInput, setScanField} from '../../components/scan-form.js';

const R = {
  openingReady: 'f46.opening-ready',
  openingEmpty: 'f46.opening-empty',
  openingReview: 'f46.opening-review',
  opened: 'f46.opening-opened',
  openingDiscard: 'f46.opening-discard',
  closingReady: 'f46.closing-ready',
  closingEmpty: 'f46.closing-empty',
  closingMismatch: 'f46.closing-mismatch',
  closingReview: 'f46.closing-review',
  closingSaving: 'f46.closing-saving',
  closingError: 'f46.closing-error',
  closingDiscard: 'f46.closing-discard',
  closed: 'f46.session-closed',
  guard: 'f46.closing-payment-guard',
  recount: 'f47.diff-recount',
  difference: 'f47.diff-reason',
  sales: 'f42.sales-home',
};
const CASH = /^\d{1,4}(\.\d{1,2})?$/;
const toCents = s => Math.round(parseFloat(s) * 100);
const money = cents => (cents / 100).toFixed(2);
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

let built = false;
// The cash field is built once with the page; the render only sets its value (unless it is being typed in).
const setCash = v => { const i = document.getElementById('cash'); if (document.activeElement !== i) i.value = v; };
function buildShell(d, route) {
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    `<div id="form-view" class="stack page-stack"><section class="form-card"><h2 class="card-title" id="form-card"></h2><div class="form-grid">` +
    `<div id="cash-slot">${scanInput('cash', 'Cash (SAR)', 'cash', 'inputmode="decimal"')}</div>` +
    `<div id="facts-slot"></div>` +
    `</div><div id="banner"></div><div id="message"></div><div id="actions" class="link-row"></div></section></div>` +
    `</div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="dialog-slot"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: d.crumb, user: d.user.name, who: d.user.who, content, demoBadge: false});
  bindShell();
  document.querySelector('#cash-slot label').id = 'cash-label';
  built = true;
}

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'opening',
    cash: String(pick('cash', p.cash ?? '')).trim(),
    dialog: p.dialog || null,
    saving: !!p.saving,
    error: !!p.error,
    toast: params.get('toast') || p.toast || null,
    run: params.get('run') === '1',
  };
}

function render({route, found, params}) {
  return loadJson('register-sessions.json').then(d => {
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    for (const id of ['body', 'footer', 'crumbs', 'dialog-slot', 'toast-slot', 'message', 'facts-slot']) el(id).innerHTML = '';
    show('body', false); show('form-view', false);
    el('title').textContent = ''; el('sub').textContent = '';
    el('page').className = 'form-page';
    el('sub').textContent = d.branchShort;

    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const v = resolveView(found, params);
    // The closing's Close register opens the saving state with run=1; saving completes to the closed summary with its toast.
    if (v.saving && v.run) { goTo(R.closed, {toast: d.closed.toast}); return; }

    const q = {cash: v.cash};
    const crumbRoot = [{label: 'Register session', route: R.sales}];

    if (v.screen === 'opening' || v.screen === 'opening-review') {
      if (v.screen === 'opening') {
        const O = d.opening;
        el('title').textContent = O.title;
        el('crumbs').innerHTML = breadcrumb([...crumbRoot, {label: O.crumbs[1]}]);
        show('form-view', true);
        el('form-card').textContent = O.card;
        const ok = CASH.test(v.cash);
        el('cash-label').textContent = O.field;
        if (v.error) el('message').innerHTML = `<div class="notice-outline" role="alert" tabindex="-1">${esc(O.error)}</div>`;
        el('facts-slot').innerHTML = O.facts.map(([l, x]) => scanFact(l, x)).join('');
        setCash(v.cash);
        setScanField(el('form-view'), 'cash', v.cash !== '' && !ok ? O.invalid : '');
        const dirty = v.cash !== '';
        el('footer').innerHTML = `<div class="btn-row">${button({label: O.cancel, route: dirty ? R.openingDiscard : R.sales, query: dirty ? q : null})}</div>` +
          button({label: O.review, variant: 'primary', route: R.openingReview, query: q, disabled: !ok});
        if (v.dialog === 'discard') {
          const x = d.discardOpen;
          el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
            actions: button({label: x.keep, route: R.openingReady, query: q}) + button({label: x.discard, variant: 'danger', route: R.openingEmpty})});
          openDialogById('discard-dialog');
        }
      } else {
        const O = d.openingReview;
        el('title').textContent = O.title;
        el('crumbs').innerHTML = breadcrumb([...crumbRoot, {label: O.crumbs[1]}]);
        show('body', true);
        el('body').innerHTML = overviewCard({title: O.card, facts: O.facts.map(([l, x]) => ({label: l, value: x}))});
        el('footer').innerHTML = `<div class="btn-row">${button({label: O.back, route: R.openingReady, query: q})}</div>` +
          button({label: O.primary, variant: 'primary', route: R.opened, query: {toast: 'opened'}});
      }
    } else if (v.screen === 'opened') {
      const O = d.opened;
      el('title').textContent = O.title;
      el('crumbs').innerHTML = breadcrumb([...crumbRoot, {label: O.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: O.card, facts: O.facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = button({label: O.primary, variant: 'primary', route: R.closingEmpty});
      if (v.toast === 'opened') el('toast-slot').innerHTML = toast(O.toast);
    } else if (v.screen === 'closing') {
      const C = d.closing;
      el('title').textContent = C.title;
      el('crumbs').innerHTML = breadcrumb([{label: C.crumbs[0], route: R.closed}, {label: C.crumbs[1]}]);
      show('form-view', true);
      el('form-card').textContent = C.card;
      const ok = CASH.test(v.cash);
      const counted = ok ? toCents(v.cash) : null;
      const expected = toCents(d.expectedCash);
      el('cash-label').textContent = C.field;
      setCash(v.cash);
      el('facts-slot').innerHTML = C.facts.map(([l, x]) => scanFact(l, x)).join('');
      setScanField(el('form-view'), 'cash', v.cash !== '' && !ok ? C.invalid : '');
      const mismatch = ok && counted !== expected;
      if (mismatch) {
        el('message').innerHTML = `<p class="card-text" role="status">${esc(fill(C.mismatch, {counted: money(counted), expected: money(expected), diff: money(expected - counted)}))}</p>`;
      }
      const dirty = v.cash !== '';
      if (v.error) el('message').innerHTML += `<div class="notice-outline" role="alert" tabindex="-1">${esc(C.error)}</div>`;
      el('footer').innerHTML = `<div class="btn-row">${button({label: C.cancel, route: dirty ? R.closingDiscard : R.closed, query: dirty ? q : null})}` +
        (mismatch ? button({label: C.recount, route: R.recount, query: {cash: v.cash}}) + `</div>` + button({label: C.difference, variant: 'primary', route: R.difference, query: {cash: v.cash}})
          : `</div>` + button({label: C.review, variant: 'primary', route: R.closingReview, query: q, disabled: !(ok && counted === expected)}));
      if (v.dialog === 'discard') {
        const x = d.discardClose;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, route: R.closingReady, query: q}) + button({label: x.discard, variant: 'danger', route: R.closingEmpty})});
        openDialogById('discard-dialog');
      }
    } else if (v.screen === 'closing-review') {
      const C = d.closingReview;
      el('title').textContent = C.title;
      el('crumbs').innerHTML = breadcrumb([{label: C.crumbs[0], route: R.closed}, {label: C.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: C.card, facts: C.facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: C.back, route: R.closingReady, query: q})}</div>` +
        (v.saving ? button({label: C.saving, variant: 'primary', disabled: true, busy: true})
          : button({label: C.primary, variant: 'primary', route: R.closingSaving, query: {run: '1'}}));
    } else if (v.screen === 'closed') {
      const C = d.closed;
      el('title').textContent = C.title;
      el('crumbs').innerHTML = breadcrumb([{label: C.crumbs[0], route: R.sales}, {label: C.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: C.card, facts: C.facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: C.back, variant: 'primary', route: R.sales})}</div>`;
      if (v.toast === 'closed') el('toast-slot').innerHTML = toast(C.toast);
    } else if (v.screen === 'guard') {
      const G = d.guard;
      el('title').textContent = G.title;
      el('crumbs').innerHTML = breadcrumb([{label: G.crumbs[0], route: R.sales}, {label: G.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: G.card, text: G.intro, facts: G.facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: G.back, route: R.closingReady, query: {cash: '111.50'}})}</div>` +
        button({label: G.primary, variant: 'primary', disabled: true, title: G.reason});
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.openingReady, render});
