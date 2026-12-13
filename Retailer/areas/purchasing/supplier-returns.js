// Supplier returns: flow 33 (owner, 25 Nov 2026; design system 27 Nov, samples system/look/ putaway and order). The held stock is the real inspection and condition holds of Inventory (a delivery's
// units on hold, or a batch held on the Holds page). A return is at most the held units; the reason is required; a different person
// approves it; the dispatch must match the approved quantity and takes the units out of Inventory stock (once); the expected credit is the
// returned units times the batch cost, and is recorded when the supplier credits it.
import {mount, goTo} from '../../components/app.js';
import {button, dropdown, formField, emptyBlock, notice, checkedMark} from '../../components/ui.js';
import {acts} from '../../components/access.js';
import {openDialogById} from '../../components/interactions.js';
import {deciderOf, switchLabel} from '../../components/deciders.js';
import {loadCtx, buildFrame, editable, subOf, setToast, showMain, ready, productCell, purchasingList, missingPage, documentsPart, showDocProblem,
  filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, actCell, menuCell, factsPanel, historyTable, recordHead, recordPage, textLink} from './frame.js';
import {pageHead, moreMenu, nameCell, part, wide, ask} from '../../components/retail-parts.js';
import {MONEY, actorOf, supplierOf, heldHolds, eligibleOf, holdLine, supplierForBatch, returnOf, requestReturn, decideReturn, cancelReturn, dispatchReturn, recordCredit, creditRefUsed, RETURN_STAGE, returnStageOf, isReplacement, money, WHOLE, showDate, savePurchasing} from '../../components/purchasing-data.js';

const HOME = 'f33.returns-home';
const REMEDIES = ['Supplier credit', 'Replacement'];
const TOASTS = {approved: 'Return approved', notapproved: 'Return rejected', cancelled: 'Return cancelled', dispatched: 'Return dispatched: the units left stock', credited: 'Supplier credit recorded'};

const BACK = {label: 'Supplier returns', route: HOME};
const backTo = r => ({label: r.id, route: 'f33.return-record', query: {return: r.id}});
const supplierName = (ctx, r) => (supplierOf(ctx.P, r.supplier) ? supplierOf(ctx.P, r.supplier).name : '—');

// The next step of a return is the one orange button on its page; the rest sit behind the three dots, there and on its row.
// Who decides a waiting return: a returns approver, the store manager or the owner, never the person who asked (components/deciders.js).
const choose = (r, asStandIn = false) => deciderOf('supplierReturn.decide', r.requestedBy, asStandIn);
function steps(ctx, r, asStandIn = false) {
  const q = {return: r.id}, as = asStandIn ? {as: 'approver'} : {};
  const cancel = {label: 'Cancel return', icon: 'x', route: 'f33.return-cancel', query: q, danger: true};
  if (r.status === 'pending') {
    const who = choose(r, asStandIn);
    if (who.by) return {main: {label: 'Approve return', icon: 'check', route: 'f33.return-decided', query: {...q, ...as, d: 'yes', run: '1'}},
      more: [{label: 'Reject return', icon: 'x', route: 'f33.return-decided', query: {...q, ...as, d: 'no', run: '1'}, danger: true}]};
    return {main: who.standIn ? {label: switchLabel(who.standIn), route: 'f33.return-record', query: {...q, as: 'approver'}, quiet: true} : null, more: [cancel]};
  }
  if (r.status === 'approved') return {main: {label: 'Dispatch return', icon: 'truck', route: 'f33.return-dispatch', query: q}, more: [cancel]};
  if (r.status === 'dispatched') return {main: isReplacement(r) ? {label: 'Receive replacement', icon: 'box', route: 'f32.receipt-start', query: {rtn: r.id}} : {label: 'Record supplier credit', icon: 'file', route: 'f33.return-credit', query: q}, more: []};
  return {main: null, more: []};
}

function homePage(ctx, params) {
  const view = {q: params.get('q') || '', sup: params.get('sup') || 'all', stage: params.get('stage') || 'all'};
  const holds = heldHolds(ctx.P, ctx.demo), rets = ctx.P.returns;
  const held = holds.map(h => {
    const sup = supplierForBatch(ctx.P, ctx.demo, h), line = holdLine(ctx.demo, h);
    return {text: [h.product, h.batch, h.id, h.reason, sup ? sup.name : ''].join(' '), f: {sup: sup ? sup.code : ''}, cells: [
      productCell(ctx, {product: line ? line.productCode : '', name: h.product, sub: `Batch ${h.batch}`, route: 'f2.batch-record', query: {batch: h.batch, location: h.location}, sr: `batch ${h.batch}`}),
      numCell(String(eligibleOf(ctx.P, h))), textCell(h.location), textCell(sup ? sup.name : 'No supplier linked'), textCell(h.reason),
      actCell(sup ? {label: 'Return', lead: 'undo', route: 'f33.return-prepare', query: {hold: h.id}, aria: `Return to supplier, ${h.product} ${h.batch}`} : null)]};
  });
  const done = rets.map(r => {
    const s = steps(ctx, r);
    return {text: [r.id, r.product, r.batch, r.requestedBy, supplierName(ctx, r)].join(' '), f: {sup: r.supplier, stage: r.status}, cells: [
      nameCell({title: r.id, sub: `Asked by ${r.requestedBy}`, route: 'f33.return-record', query: {return: r.id}}), textCell(r.product, r.batch), textCell(supplierName(ctx, r)), numCell(String(r.qty)),
      numCell(isReplacement(r) ? 'Replacement' : money(r.credit)), statusCell(returnStageOf(r)),
      menuCell(`rtn-${r.id}`, `Actions for ${r.id}`, [s.main, ...s.more].filter(x => x && !x.quiet && x.route !== 'f33.return-decided'))]};
  });
  const bar = holds.length || rets.length ? filterBar({q: view.q, search: 'Search product, batch, supplier or return', filters: [
    {id: 'stage', label: 'Status', value: view.stage, options: [{value: 'all', label: 'All statuses'}, ...Object.entries(RETURN_STAGE).map(([value, [, label]]) => ({value, label}))]},
    {id: 'sup', label: 'Supplier', value: view.sup, options: optionsOf('All suppliers', ctx.P.suppliers.map(s => ({value: s.code, label: s.name})))},
  ]}) : '';
  const first = wide('held', 'Held stock', 'Units on hold that can go back to their supplier.', pagedTable({label: 'Held stock', page: params.get('hpage'), param: 'hpage', noun: ['held batch', 'held batches'],
    cols: [['Product', 'minmax(0,1.8fr)'], ['Units', 'minmax(0,0.6fr)'], ['Location', 'minmax(0,1fr)'], ['Supplier', 'minmax(0,1.1fr)'], ['Why held', 'minmax(0,1.5fr)'], ['Action', 'var(--size-160)']],
    rows: shownRows(held, {q: view.q, picked: {sup: view.sup}}),
    empty: holds.length ? noMatch(HOME) : {title: 'No stock is held', text: 'Units held at a delivery or on the Holds tab show here.', action: button({label: 'View Holds', route: 'f41.condition-home'}), lead: 'pause'}}));
  const second = wide('returns', 'Returns', 'Newest first.', pagedTable({label: 'Supplier returns', page: params.get('page'), noun: ['return', 'returns'],
    cols: [['Return', 'minmax(0,1.3fr)'], ['Product', 'minmax(0,1.3fr)'], ['Supplier', 'minmax(0,1.2fr)'], ['Units', 'minmax(0,0.6fr)'], ['Credit', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1.1fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(done, {q: view.q, picked: {sup: view.sup, stage: view.stage}}),
    empty: rets.length ? noMatch(HOME) : {title: 'No return yet', text: 'A return you ask for shows here until the supplier settles it.', lead: 'undo'}}));
  return purchasingList(ctx, 'returns', bar + first + second);
}

// ---- prepare and review ----
function formState(ctx, params) {
  const h = ctx.demo.holds.find(x => x.id === params.get('hold'));
  if (!h || h.status !== 'active') return {h: null};
  const elig = eligibleOf(ctx.P, h);
  const sup = supplierForBatch(ctx.P, ctx.demo, h);
  const line = holdLine(ctx.demo, h);
  const v = {qty: params.get('qty') || '', reason: params.has('reason') ? params.get('reason') : (h.cause || ''), remedy: params.get('remedy') || REMEDIES[0]};
  const show = params.get('check') === '1';
  const e = {};
  if (v.qty !== '' ? !WHOLE.test(v.qty) : show) e.qty = v.qty === '' ? 'Enter the units to return.' : 'Enter a whole number of units, such as 12.';
  else if (WHOLE.test(v.qty) && Number(v.qty) > elig) e.qty = `${v.qty} units is more than the ${elig} units held and eligible. Enter ${elig} or fewer.`;
  if (!v.reason.trim() && show) e.reason = 'Enter the reason for the return.';
  const unit = line && line.cost ? Number(line.cost) : 0;
  return {h, elig, sup, line, v, e, show, unit, ok: WHOLE.test(v.qty) && !Object.keys(e).length && v.reason.trim() && !!sup};
}
const fq = s => ({hold: s.h.id, qty: s.v.qty, reason: s.v.reason, remedy: s.v.remedy});

function preparePage(ctx, params) {
  const s = formState(ctx, params);
  if (!s.h) return missingPage({back: BACK, title: 'Held stock not found', text: 'It was released or returned. Open it from Supplier returns.'});
  const {h, elig, sup, line, v, e, show, unit} = s;
  const banner = show && Object.keys(e).length ? checkedMark(true) : '';
  const credit = WHOLE.test(v.qty) && !e.qty && v.remedy !== 'Replacement' ? `Expected credit: ${money(Number(v.qty) * unit)} at ${money(unit)} per unit.` : '';
  return pageHead({back: BACK, title: 'Return stock to a supplier', lead: subOf(ctx)}) + banner + (sup ? '' : notice({title: 'No supplier is linked to this product', text: 'Link the product to a supplier first.'})) +
    `<section class="form-card"><h2 class="card-title">Return details</h2><div class="form-grid">${formField({id: 'f-sup', label: 'Supplier', value: sup ? `${sup.name} · ${sup.code}` : 'None', readonly: true})}${formField({id: 'f-batch', label: 'Product / batch', value: `${h.product} · ${h.batch}`, readonly: true})}` +
    `${formField({id: 'f-hold', label: 'Hold', value: `${h.id} · ${h.reason}`, readonly: true})}${formField({id: 'f-elig', label: 'Eligible held quantity', value: `${elig} units`, readonly: true})}` +
    `${editable(formField({id: 'f-qty', label: 'Return quantity (units)', value: v.qty, helper: e.qty ? '' : credit || `Up to ${elig} units`, error: e.qty || ''}), 'f-qty', 'qty')}` +
    `<div class="form-field"><p class="field-label">Requested remedy</p>${dropdown({id: 'remedy', label: 'Requested remedy', options: REMEDIES.map(x => ({value: x, label: x})), value: v.remedy, param: 'remedy', fullWidth: true})}</div>` +
    `<div class="span-all">${editable(formField({id: 'f-reason', label: 'Reason (required)', value: v.reason, helper: 'Such as damage or the wrong product', error: e.reason || ''}), 'f-reason', 'reason')}</div></div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: HOME})}${button({label: 'Review return', variant: 'primary', route: 'f33.return-review', query: fq(s), disabled: !s.ok, title: s.ok ? '' : (!sup ? 'No supplier is linked' : !WHOLE.test(v.qty) ? 'Enter the return quantity' : !v.reason.trim() ? 'Enter the reason' : 'Fix the highlighted fields')})}</div>`;
}
function reviewPage(ctx, params, saving) {
  const s = formState(ctx, params);
  if (!s.h) return preparePage(ctx, params);
  if (!s.ok) return preparePage(ctx, new URLSearchParams({...fq(s), check: '1'}));
  const {h, sup, v, unit} = s;
  const by = actorOf(ctx.P);
  const submit = saving ? button({label: 'Saving…', variant: 'primary', disabled: true, busy: true}) : button({label: 'Send for approval', variant: 'primary', route: 'f33.return-submitting', query: {...fq(s), run: '1'}});
  const request = factsPanel([['Supplier', `${sup.name} · ${sup.code}`], ['Product', h.product], ['Batch', h.batch], ['Units', `${v.qty} units`], ['Reason', v.reason], ['Asked for', v.remedy],
    v.remedy === 'Replacement' ? ['Expected', 'A replacement for the returned units, no credit'] : ['Expected credit', money(Number(v.qty) * unit)], ['Asked by', by.name], ['Approval', 'A different person approves. No stock moves until the dispatch is confirmed.']]);
  return pageHead({back: {label: 'Return stock to a supplier', route: 'f33.return-prepare', query: fq(s)}, title: 'Review the return', lead: subOf(ctx)}) +
    recordPage('', part('request', 'Return', 'Check it before it is sent for approval.', request)) +
    `<div class="form-footer">${button({label: 'Back', variant: 'secondary', route: 'f33.return-prepare', query: fq(s)})}${submit}</div>`;
}

// ---- the return ----
function returnText(r) {
  return {pending: 'Waiting for approval. No stock has moved.', approved: 'Approved. The units leave stock when the dispatch is confirmed.', dispatched: isReplacement(r) ? 'Sent back. The replacement is still to come.' : 'Sent back. The supplier credit is still to come.',
    credited: 'Complete. A change means a new return.', cancelled: 'Cancelled. A change means a new return.'}[r.status];
}
function recordView(ctx, params) {
  const r = returnOf(ctx.P, params.get('return'));
  if (!r) return missingPage({back: BACK, title: 'Return not found', text: 'Open it from Supplier returns.'});
  const asStandIn = params.get('as') === 'approver', q = {return: r.id}, own = r.status === 'pending' && r.requestedBy === actorOf().name, s = steps(ctx, r, asStandIn);
  const sup = supplierOf(ctx.P, r.supplier);
  const line = ctx.demo.stock.find(b => b.code === r.batch);
  const head = recordHead({back: BACK, title: r.id, state: returnStageOf(r), line: `${supplierName(ctx, r)} · asked ${showDate(r.requestedOn)} by ${r.requestedBy}`,
    mainHtml: s.main ? button({label: s.main.label, route: s.main.route, query: s.main.query, lead: s.main.icon, variant: s.main.quiet ? 'secondary' : 'primary'}) : '',
    menuHtml: moreMenu('page-more', 'Return actions', [{label: 'Print return', icon: 'printer', print: true}, ...s.more])});
  const message = own ? notice({title: 'A different person must approve this return', text: 'You asked for it, so you cannot approve it.', tone: 'warning'}) : '';
  const received = isReplacement(r) && (r.receipts || []).length ? `${r.receipts.reduce((n, x) => n + x.counted, 0)} of ${r.qty} units · ${r.receipts.map(x => x.id).join(', ')}` : '';
  const details = factsPanel([['Supplier', sup ? textLink(sup.name, 'f29.supplier-detail', {supplier: sup.code}) : '—', 'html'], ['Product', r.product],
    ['Batch', line ? textLink(r.batch, 'f2.batch-record', {batch: r.batch}) : r.batch, line ? 'html' : undefined], ['Hold', r.hold], ['Units', `${r.qty} units`], ['Reason', r.reason], ['Asked for', r.remedy],
    isReplacement(r) ? ['Expected', 'A replacement, no credit'] : ['Expected credit', `${money(r.credit)} at ${money(r.unitCost)} a unit`], ['Approved by', r.approvedBy || ''],
    ['Dispatch', r.dispatchRef ? `${r.dispatchRef}, ${showDate(r.dispatchedOn)}` : ''], ['Replacement received', received],
    ['Credit note', r.creditRef ? `${r.creditRef}, ${money(r.creditAmount)}` : ''],
    ['Difference from expected', r.creditRef ? (r.creditAmount === r.credit ? 'None' : `${money(Math.abs(r.creditAmount - r.credit))} ${r.creditAmount < r.credit ? 'less' : 'more'}`) : '']]);
  return recordPage(head, message, part('return', 'Return', returnText(r), details), documentsPart(r, 'return', acts('supplierReturn.make') && !['credited', 'cancelled'].includes(r.status)),
    historyTable(r.history.slice().reverse(), {label: 'Return history', text: 'Who did what.', units: false, page: params.get('hp')})) +
    ask({id: 'cancel', title: `Cancel return ${r.id}?`, danger: true, text: 'The units stay held in Inventory. You can ask for a new return.', no: {label: 'Keep return', route: 'f33.return-record', query: q}, yes: {label: 'Cancel return', route: 'f33.return-cancelled', query: q}});
}
const stepHead = (ctx, r, title) => pageHead({back: backTo(r), title, lead: `${supplierName(ctx, r)} · ${subOf(ctx)}`});
function creditPage(ctx, params) {
  const r = returnOf(ctx.P, params.get('return'));
  if (!r || r.status !== 'dispatched' || isReplacement(r)) return recordView(ctx, params);
  const cref = params.get('cref') || '', amt = params.get('camt') || '';
  const show = params.get('check') === '1';
  const e = {};
  const used = cref.trim() ? creditRefUsed(ctx.P, cref, r) : null;
  if (!cref.trim()) { if (show) e.cref = 'Enter the credit note number from the supplier.'; }
  else if (used) e.cref = `Credit note ${used.creditRef} is already recorded on ${used.id}. Enter a different number.`;
  if (amt !== '' ? !MONEY.test(amt) || Number(amt) <= 0 : show) e.amt = amt === '' ? 'Enter the credit amount.' : 'Enter an amount above zero, such as 120.50.';
  const ok = cref.trim() && amt !== '' && !Object.keys(e).length;
  const diff = ok ? Number(amt) - r.credit : 0;
  const help = e.amt ? '' : ok ? (diff === 0 ? 'Matches the expected credit.' : `${money(Math.abs(diff))} ${diff < 0 ? 'less' : 'more'} than expected.`) : `Expected ${money(r.credit)} for ${r.qty} units`;
  return stepHead(ctx, r, `Record supplier credit for ${r.id}`) +
    `<section class="form-card"><h2 class="card-title">Credit note</h2><div class="form-grid">${formField({id: 'f-exp', label: 'Expected credit', value: money(r.credit), readonly: true})}${formField({id: 'f-q', label: 'Returned units', value: `${r.qty} units`, readonly: true})}` +
    `${editable(formField({id: 'f-cref', label: 'Credit note number (required)', value: cref, helper: 'The number on the supplier\'s credit note', error: e.cref || ''}), 'f-cref', 'cref')}` +
    `${editable(formField({id: 'f-camt', label: 'Credit amount (SAR, required)', value: amt, helper: help, error: e.amt || ''}), 'f-camt', 'camt')}</div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f33.return-record', query: {return: r.id}})}${button({label: 'Record credit', variant: 'primary', route: 'f33.return-crediting', query: {return: r.id, cref, camt: amt, run: '1'}, disabled: !ok, title: ok ? '' : (!cref.trim() ? 'Enter the credit note number' : 'Enter the credit amount')})}</div>`;
}
function dispatchPage(ctx, params) {
  const r = returnOf(ctx.P, params.get('return'));
  if (!r || r.status !== 'approved') return recordView(ctx, params);
  const dref = params.get('dref') || '', qty = params.get('dqty') || '';
  const show = params.get('check') === '1';
  const e = {};
  if (!dref.trim() && show) e.dref = 'Enter the supplier collection or dispatch reference.';
  if (qty !== '' ? !WHOLE.test(qty) : show) e.qty = qty === '' ? 'Enter the units handed over.' : 'Enter a whole number of units.';
  else if (WHOLE.test(qty) && Number(qty) !== r.qty) e.qty = `${qty} units does not match the ${r.qty} approved. The dispatched quantity must match the approval.`;
  const ok = dref.trim() && !Object.keys(e).length && qty !== '';
  return stepHead(ctx, r, `Dispatch ${r.id}`) +
    `<section class="form-card"><h2 class="card-title">Handover</h2><div class="form-grid">${formField({id: 'f-batch', label: 'Product / batch', value: `${r.product} · ${r.batch}`, readonly: true})}${formField({id: 'f-appr', label: 'Approved quantity', value: `${r.qty} units`, readonly: true})}` +
    `${editable(formField({id: 'f-dref', label: 'Dispatch reference (required)', value: dref, error: e.dref || ''}), 'f-dref', 'dref')}${editable(formField({id: 'f-dqty', label: 'Units handed over', value: qty, helper: e.qty ? '' : 'Count what leaves the building', error: e.qty || ''}), 'f-dqty', 'dqty')}</div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f33.return-record', query: {return: r.id}})}${button({label: 'Confirm dispatch', variant: 'primary', route: 'f33.return-dispatching', query: {return: r.id, dref, dqty: qty, run: '1'}, disabled: !ok, title: ok ? '' : (!dref.trim() ? 'Enter the dispatch reference' : 'The units must match the approval')})}</div>`;
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    const waiting = params.get('return') ? returnOf(ctx.P, params.get('return')) : null;
    buildFrame(ctx, route, params.get('as') === 'approver' && waiting && waiting.status === 'pending' ? choose(waiting, true).by : null);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const by = actorOf(ctx.P);
    const r = returnOf(ctx.P, params.get('return'));
    let html = '', toastText = '', dialogId = '';
    switch (route) {
      case 'f33.return-submitting': {
        const s = formState(ctx, params);
        if (!s.h || !s.ok) { goTo('f33.return-prepare', {hold: params.get('hold') || '', qty: params.get('qty') || '', reason: params.get('reason') || '', check: '1'}); return; }
        if (params.get('run') !== '1') { html = reviewPage(ctx, params, true); break; }
        const key = JSON.stringify(fq(s)) + ctx.P.returns.length;
        if (ctx.P.lastRet !== key) { ctx.P.lastRet = key; ctx.P.lastRetId = requestReturn(ctx.P, ctx.demo, s.h, {qty: s.v.qty, reason: s.v.reason.trim(), remedy: s.v.remedy}, by).id; savePurchasing(ctx.P); }
        goTo('f33.return-record', {return: ctx.P.lastRetId, saved: 'requested'});
        return;
      }
      case 'f33.return-decided': {
        const yes = params.get('d') === 'yes';
        const decider = r && r.status === 'pending' ? choose(r, params.get('as') === 'approver').by : null;
        if (decider) decideReturn(ctx.P, r, yes ? 'approve' : 'no', decider);
        goTo('f33.return-record', {return: params.get('return') || '', saved: yes ? 'approved' : 'notapproved'});
        return;
      }
      case 'f33.return-cancelled': if (r && ['pending', 'approved'].includes(r.status)) cancelReturn(ctx.P, r, by); goTo('f33.return-record', {return: params.get('return') || '', saved: 'cancelled'}); return;
      case 'f33.return-dispatching': {
        const dref = (params.get('dref') || '').trim();
        if (r && r.status === 'approved' && dref && Number(params.get('dqty')) === r.qty) dispatchReturn(ctx.P, ctx.demo, r, {dispatchRef: dref}, by);
        goTo('f33.return-record', {return: params.get('return') || '', saved: dref ? 'dispatched' : ''});
        return;
      }
      case 'f33.return-crediting': {
        const cref = (params.get('cref') || '').trim(), camt = params.get('camt') || '';
        const okCredit = r && (isReplacement(r) || (cref && MONEY.test(camt) && Number(camt) > 0 && !creditRefUsed(ctx.P, cref, r)));
        if (r && r.status === 'dispatched' && okCredit) recordCredit(ctx.P, r, by, {creditRef: cref, amount: camt});
        goTo(okCredit ? 'f33.return-record' : 'f33.return-credit', {return: params.get('return') || '', ...(okCredit ? {saved: 'credited'} : {cref, camt, check: '1'})});
        return;
      }
      case 'f33.return-prepare': html = preparePage(ctx, params); break;
      case 'f33.return-review': html = reviewPage(ctx, params, false); break;
      case 'f33.return-dispatch': html = dispatchPage(ctx, params); break;
      case 'f33.return-credit': html = creditPage(ctx, params); break;
      case 'f33.return-record': case 'f33.return-cancel': html = recordView(ctx, params); toastText = params.get('saved') === 'requested' && r ? `Return ${r.id} requested` : params.get('saved') === 'credited' && r && isReplacement(r) ? 'Replacement recorded as received' : TOASTS[params.get('saved')] || ''; dialogId = route === 'f33.return-cancel' && r ? 'cancel' : ''; break;
      default: html = homePage(ctx, params);
    }
    showMain(html);
    showDocProblem();
    setToast(toastText);
    if (dialogId) openDialogById(dialogId);
    ready();
  });
}

mount({defaultRoute: HOME, render});
