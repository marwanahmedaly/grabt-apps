// Cash discrepancies: flow 47 (Sales), states f47.*. A count that differs from the expected cash is recounted, explained, and sent for an
// independent review. Copied from Figma 351:919371 to 351:924626 (15 frames); the submitting state is designed. Business rules: the expected
// cash is SAR 111.50; the difference is the expected cash minus the confirmed recount (the first count if no recount); a difference needs a
// reason; the requester cannot approve their own request; a failed submit keeps the recount and the reason; the register closes only after
// the approved request. Money is compared in cents. The forms are built once with the page so typing keeps focus.
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, breadcrumb, dialog, emptyBlock, table, footerPrimary} from '../../components/ui.js';
import {overviewCard, relatedCard} from '../../components/record.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFact, scanInput, setScanField} from '../../components/scan-form.js';

const R = {
  register: 'f46.closing-mismatch',
  recount: 'f47.diff-recount',
  reason: 'f47.diff-reason',
  request: 'f47.diff-request-review',
  submitting: 'f47.diff-submitting',
  pending: 'f47.diff-pending',
  approved: 'f47.diff-approved',
  denied: 'f47.diff-self-approval-denied',
  closeReview: 'f47.diff-close-review',
  closed: 'f47.diff-closed',
  receipt: 'f42.sale-receipt',
  omarList: 'f47.diff-omar-pending',
  omarDecision: 'f47.diff-omar-decision',
  omarError: 'f47.diff-omar-error',
  stock: 'f47.diff-stock-pending',
  profile: 'f47.diff-profile-pending',
  history: 'f42.sales-home',
};
const CASH = /^\d{1,4}(\.\d{1,2})?$/;
const toCents = s => Math.round(parseFloat(s) * 100);
const money = cents => (cents / 100).toFixed(2);
const fmtDiff = cents => (cents < 0 ? `−SAR ${money(-cents)}` : `SAR ${money(cents)}`);

let builtFor = null;
function buildShell(d, route, persona) {
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    `<div id="form-view" class="stack page-stack"><section class="form-card"><h2 class="card-title" id="form-card"></h2><div class="form-grid">` +
    `<div id="cash-slot">${scanInput('cash', 'Recounted cash (SAR)', 'cash', 'inputmode="decimal"')}</div>` +
    `<div id="facts-slot"></div>` +
    `</div>` +
    `<div id="reason-slot" class="form-field"><label for="reason" id="reason-label">Reason</label>` +
    `<textarea class="input" id="reason" data-param="reason" rows="3" autocomplete="off"></textarea>` +
    `<p class="field-error" id="reason-error" hidden></p></div>` +
    `<div id="banner"></div></section></div>` +
    `</div>` +
    `<div id="related" class="related-slot"></div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="dialog-slot"></div>` +
    `</div>`;
  const who = persona === 'approver' ? d.approverUser : d.user;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: persona === 'approver' ? d.approverCrumb : d.crumb, user: who.name, who: who.who, content, demoBadge: false});
  bindShell();
  document.querySelector('#cash-slot label').id = 'cash-label';
  builtFor = persona;
}

const setInput = (id, value) => { const i = document.getElementById(id); if (document.activeElement !== i) i.value = value; };

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'recount',
    persona: p.persona || 'mona',
    cash: String(pick('cash', p.cash ?? '')).trim(),
    reason: String(pick('reason', p.reason ?? '')),
    dialog: p.dialog || null,
    saving: !!p.saving,
    error: !!p.error,
    required: !!p.required,
    notice: !!p.notice,
    toast: params.get('toast') || p.toast || null,
    run: params.get('run') === '1',
  };
}

function render({route, found, params}) {
  return loadJson('cash-discrepancies.json').then(d => {
    const persona = found && found.state.view && found.state.view.persona === 'approver' ? 'approver' : 'mona';
    if (builtFor !== persona) buildShell(d, route, persona);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    for (const id of ['body', 'footer', 'crumbs', 'dialog-slot', 'toast-slot', 'facts-slot', 'banner', 'related']) el(id).innerHTML = '';
    show('body', false); show('form-view', false); show('cash-slot', false); show('reason-slot', false);
    el('form-card').hidden = false;
    el('title').textContent = ''; el('sub').textContent = '';
    el('page').className = 'form-page';
    el('sub').textContent = d.register;

    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const v = resolveView(found, params);
    // Submit for review opens the submitting state with run=1; submitting completes to the pending review with its notice.
    if (v.saving && v.run) { goTo(R.pending, {toast: 'submitted'}); return; }

    const ok = CASH.test(v.cash);
    const confirmed = ok ? toCents(v.cash) : toCents(d.initial);
    // The difference is counted minus expected: a shortage is negative (−SAR 1.50), as in the frames.
    const diff = confirmed - toCents(d.expected);
    const reasonText = v.reason.trim() !== '' ? v.reason : d.reasonDefault;
    const q = {cash: v.cash, reason: v.reason};
    const root = [{label: d.recount.crumbs[0], route: R.register}];
    const facts = [
      ['Request', d.request], ['Register', d.register], ['Expected cash', `SAR ${d.expected}`], ['Initial count', `SAR ${d.initial}`],
      ['Confirmed recount', `SAR ${money(confirmed)}`], ['Difference', fmtDiff(diff)], ['Reason', reasonText], ['Requested by', d.requester],
    ];

    if (v.screen === 'recount') {
      const F = d.recount;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([...root, {label: F.crumbs[1]}]);
      show('form-view', true); show('cash-slot', true);
      el('form-card').textContent = F.card;
      el('cash-label').textContent = F.field;
      setInput('cash', v.cash);
      el('facts-slot').innerHTML = F.facts.map(([l, x]) => scanFact(l, x)).join('');
      setScanField(el('form-view'), 'cash', v.cash !== '' && !ok ? F.invalid : '');
      // A disabled Continue says why, on the screen (not only in a hover title).
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, route: R.register})}</div>` +
        footerPrimary(button({label: F.review, variant: 'primary', route: R.reason, query: {cash: v.cash}, disabled: !ok}), ok ? '' : F.needCash);
    } else if (v.screen === 'reason') {
      const F = d.reason;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([...root, {label: F.crumbs[1]}]);
      show('form-view', true); show('reason-slot', true); show('body', true);
      el('form-card').hidden = true;
      const reasonFacts = [['Requested by', d.requester], ...facts.filter(([l]) => !['Request', 'Reason', 'Requested by'].includes(l))];
      el('body').innerHTML = overviewCard({title: F.card, facts: reasonFacts.map(([l, x]) => ({label: l, value: x}))});
      setInput('reason', v.reason);
      const hasReason = v.reason.trim() !== '';
      el('reason-error').hidden = !(v.required && !hasReason);
      el('reason-error').textContent = v.required && !hasReason ? F.required : '';
      el('banner').innerHTML = v.error ? `<div class="notice-outline is-in-card" role="alert" tabindex="-1">${esc(F.error)}</div>` : '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.recount, query: {cash: v.cash}})}</div>` +
        footerPrimary(button({label: F.review, variant: 'primary', route: R.request, query: {cash: v.cash, reason: v.reason}, disabled: !hasReason && !v.error}), !hasReason && !v.error ? F.needReason : '');
      if (v.dialog === 'discard') {
        const x = d.discard;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, route: R.reason, query: q}) + button({label: x.discard, variant: 'danger', route: R.register})});
        openDialogById('discard-dialog');
      }
    } else if (v.screen === 'request') {
      const F = d.review;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([...root, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.reason, query: q})}</div>` +
        (v.saving ? button({label: F.saving, variant: 'primary', disabled: true, busy: true})
          : button({label: F.primary, variant: 'primary', route: R.submitting, query: {run: '1', cash: v.cash, reason: v.reason}}));
    } else if (v.screen === 'pending') {
      const F = d.pending;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([...root, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = (v.notice || v.toast === 'submitted' ? `<div class="notice-outline" role="status">${esc(F.notice)}</div>` : '') +
        overviewCard({title: F.card, text: F.intro, facts: facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.refresh, route: R.pending, query: q})}</div>` +
        button({label: F.back, variant: 'primary', route: R.register});
    } else if (v.screen === 'approved') {
      const F = d.approved;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([...root, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [...facts, ['Approved by', d.approver]].map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.pending})}</div>` +
        button({label: F.primary, variant: 'primary', route: R.closeReview});
    } else if (v.screen === 'denied') {
      const F = d.denied;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([...root, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [
        {label: 'Request', value: d.request}, {label: 'Requested by', value: d.requester}, {label: 'Difference', value: fmtDiff(diff)},
        {label: 'Approval', value: F.approval}]});
      el('footer').innerHTML = button({label: F.back, variant: 'primary', route: R.approved});
    } else if (v.screen === 'close-review') {
      const F = d.closeReview;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([...root, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [
        {label: 'Request', value: d.request}, {label: 'Register', value: d.register}, {label: 'Expected cash', value: `SAR ${d.expected}`},
        {label: 'Confirmed count', value: `SAR ${money(confirmed)}`}, {label: 'Approved difference', value: fmtDiff(diff)},
        {label: 'Reason', value: reasonText}, {label: 'Approved by', value: d.approver}, {label: 'Sales and stock effect', value: 'No change from closing'}]}) +
        (v.error ? `<div class="notice-outline" role="alert" tabindex="-1">${esc(d.closeError.banner)}</div>` : '');
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.approved})}</div>` +
        button({label: v.error ? d.closeError.primary : F.primary, variant: 'primary', route: R.closed});
    } else if (v.screen === 'approverList') {
      const F = d.approverList;
      el('title').textContent = F.title;
      el('sub').textContent = F.sub;
      show('body', true);
      el('body').innerHTML = table({label: F.title, className: 'wide', head: F.head, rows: F.rows.map(r => r.cells.map((c, i) =>
        `<div data-label="${esc(F.head[i])}">${esc(c)}</div>`).concat([`<div data-label="Action">${button({label: r.action.label, variant: 'secondary', route: r.action.route, aria: `${r.action.label}: ${r.name}`})}</div>`]))});
    } else if (v.screen === 'approverReview') {
      const F = d.approverReview;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.omarList}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: facts.filter(([l]) => l !== 'Request').concat([['Request', d.request]]).map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.omarList})}</div>` +
        button({label: F.primary, variant: 'primary', route: R.omarDecision});
    } else if (v.screen === 'approverError') {
      const F = d.approverError;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.omarList}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = `<div class="notice-outline" role="alert" tabindex="-1">${esc(F.banner)}</div>` +
        overviewCard({title: F.card, text: F.intro, facts: [{label: 'Requester', value: d.requester}, {label: 'Expected cash', value: `SAR ${d.expected}`},
          {label: 'Recounted cash', value: `SAR ${money(confirmed)}`}, {label: 'Difference', value: fmtDiff(diff)}, {label: 'Reason', value: reasonText},
          {label: 'Your authority', value: 'Al Olaya · Cash differences up to SAR 2.00'}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, route: R.omarList})}</div>` +
        button({label: F.primary, variant: 'primary', route: R.omarDecision});
    } else if (v.screen === 'approverDecision') {
      const F = d.approverDecision;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.omarList}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [{label: 'Request', value: d.request}, {label: 'Session', value: d.register},
        {label: 'Approved difference', value: fmtDiff(diff)}, {label: 'Approver', value: `${d.approver} · EMP-MGR-001`},
        {label: 'Authority', value: 'Al Olaya · Up to SAR 2.00'}, {label: 'Reason', value: reasonText},
        {label: 'Register status', value: 'Open · Awaiting cashier closure'}, {label: 'Decision time', value: '17 Oct 2026, 10:20'}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, variant: 'primary', route: R.omarList})}</div>`;
      el('related').innerHTML = relatedCard({title: d.relatedTitle, items: [{label: F.links.history, route: R.closed}]});
    } else if (v.screen === 'stockPending') {
      const F = d.stockPending;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.register}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [{label: 'Location', value: 'Al Olaya · Shelf A-01'}, {label: 'Product', value: 'Fresh yogurt · P-001'},
        {label: 'Lot', value: 'YOG-1023'}, {label: 'Saleable shelf quantity', value: '22 units'}, {label: 'Expiry', value: '24 Oct 2026'},
        {label: 'Stock permissions', value: 'View only; no move, count or release'}, {label: 'Branch scope', value: 'BR-001 only'}]});
      el('footer').innerHTML = button({label: F.back, variant: 'primary', route: R.register});
    } else if (v.screen === 'profilePending') {
      const F = d.profilePending;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.register}, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [{label: 'Employee', value: 'Mona Hassan Ali · EMP-CASH-001'},
        {label: 'Assigned location', value: 'Al Olaya · BR-001'}, {label: 'Register session', value: 'SES-024 · Closing review'},
        {label: 'Request', value: d.request}, {label: 'Request status', value: 'Awaiting independent review'}, {label: 'Self-approval', value: 'Not permitted'}]});
      el('footer').innerHTML = button({label: F.back, variant: 'primary', route: R.register});
    } else if (v.screen === 'closed') {
      const F = d.closed;
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([...root, {label: F.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: F.card, text: F.intro, facts: [
        {label: 'Status', value: 'Closed'}, {label: 'Expected cash', value: `SAR ${d.expected}`}, {label: 'Counted cash', value: `SAR ${money(confirmed)}`},
        {label: 'Approved shortage', value: `${fmtDiff(diff)} · DIF-024 v1`}, {label: 'Independent approver', value: d.approver},
        {label: 'Sales and stock', value: 'S-023 and its stock movement unchanged'}, {label: 'Reason', value: reasonText}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.back, variant: 'primary', route: R.history})}</div>`;
      el('related').innerHTML = relatedCard({title: d.relatedTitle, items: [{label: F.links.receipt, route: R.receipt}, {label: F.links.history, route: R.history}]});
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.recount, render});
