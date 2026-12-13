// Branch and warehouse transfers: flow 36 (Inventory), states f36.*. Real experience (owner, 25 Nov 2026): a request is made from the
// warehouse stock (a batch is chosen, a quantity up to the available units, a reason, a needed-by date); it is saved in the demo store with
// the next reference, approved by a different person, picked (the units are reserved), dispatched (the warehouse stock leaves, the units are
// in transit), then received at the branch in one or more receipts (each puts units in the Receiving bay and opens a putaway task).
// A request can be edited or cancelled while it waits or before it is picked. Business rules: a request moves no stock until picked and
// dispatched; the requester cannot approve their own request; a dispatch is not a receipt; units not yet received stay in transit.
// The forms are built once with the page, so typing keeps focus. Writes happen when a saving or decision screen renders and are
// guarded by the record's status or an expected count, so a replayed URL changes nothing twice.
// The Transfers tab and a transfer's page follow the design system: the open transfers, with the next step on each line, then the closed
// ones; a name opens the transfer, with its facts and its history, one orange button for the next step and the rest behind the dots.
import {deciderOf, switchLabel} from '../../components/deciders.js';
import {mount, goTo, setParam} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, breadcrumb, toast, dialog, emptyBlock, dropdown, dateField} from '../../components/ui.js';
import {saveDemo, CURRENT_USER, TODAY, REASONS, whAvailable, receiveIntoBay, receivingCode, destOf, daysUntil, showDate} from '../../components/demo-data.js';
import {loadInventory, inventoryHead, tabsFor, filterBar, optionsOf, shownRows, pagedTable, noMatch, wide, moreMenu, stockName, textCell, numCell, statusCell, actCell, dayKey, money,
  photoOf, recordHead, recordPage, factsPanel, historyTable, textLink, part, showTab} from '../../components/inventory-parts.js';
import {overviewCard} from '../../components/record.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFact, scanInput, setScanField} from '../../components/scan-form.js';
import {placeName} from '../../components/org-data.js';
import {SOURCE, HERE} from '../../components/place.js';
import {seesCost} from '../../components/access.js';
// Place names come from the Branches store, so a renamed branch reads the same here. At a branch the transfers are its own requests; at the central
// warehouse they are every branch's, and the receipt is the branch's to record.
const WH = placeName(SOURCE);
const shortOf = id => placeName(id).replace(/ branch$/, '');
// The branch a page is about: the transfer's, else the chosen one.
let BR = shortOf(HERE);
// Where the units go: a branch's backroom; a warehouse that asks receives them itself.
const dest = () => (/warehouse$/i.test(BR) ? BR : `the ${BR} backroom`);
// Only the central warehouse sends; every other place, the second warehouse too, asks it and receives.
const WAREHOUSE = HERE === SOURCE;

const R = {
  home: 'f36.transfer-home', draft: 'f36.transfer-draft', review: 'f36.transfer-review', submit: 'f36.transfer-submit-saving',
  submitted: 'f36.transfer-submitted', requests: 'f36.transfer-requests', pending: 'f36.transfer-pending', guard: 'f36.transfer-own-guard',
  discard: 'f36.transfer-discard', pickQueue: 'f36.transfer-pick-queue', pickReady: 'f36.transfer-pick-ready', pickReview: 'f36.transfer-pick-review',
  dispatchReview: 'f36.transfer-dispatch-review', dispatchSave: 'f36.transfer-dispatch-saving', dispatched: 'f36.transfer-dispatched',
  transit: 'f36.transfer-transit-list', inTransit: 'f36.transfer-in-transit', receive: 'f36.transfer-receive-counted',
  receiveReview: 'f36.transfer-receive-review', receiveSave: 'f36.transfer-receive-saving', receipts: 'f36.transfer-discrepancy',
  completed: 'f36.transfer-completed', record: 'f36.transfer-record', closed: 'f36.record-closed', edit: 'f36.edit-request',
  cancel: 'f36.cancel-request', cancelled: 'f36.request-cancelled',
  variance: 'f36.transfer-variance', varReview: 'f36.transfer-variance-review', varSave: 'f36.transfer-variance-saving', varDecide: 'f36.transfer-variance-decision',
};
const VAR_REASONS = ['Lost in transit', 'Damaged in transit', 'Short-shipped by the warehouse', 'Miscounted at dispatch'];
const LISTS = new Set([R.home, R.submitted, R.requests, R.pickQueue, R.dispatched, R.transit, R.receipts, R.completed]);
const RECORDS = new Set([R.pending, R.inTransit, R.record, R.closed, R.cancelled, R.varDecide]);
const FORM_REQUEST = new Set([R.draft, 'f36.transfer-ready', 'f36.transfer-required', 'f36.transfer-excess', R.discard, R.edit]);
const WHOLE = /^[1-9]\d{0,5}$/;
const units = n => `${n} ${n === 1 ? 'unit' : 'units'}`;
const idOf = n => 'TR-' + String(n).padStart(3, '0');

const STATUS = {
  awaiting: ['warning', 'To approve'], approved: ['neutral', 'Approved'], picked: ['warning', 'To send'], transit: ['neutral', 'Delivering'],
  received: ['success', 'Done'], cancelled: ['neutral', 'Cancelled'], rejected: ['neutral', 'Rejected'],
};
const CLOSED = ['received', 'cancelled', 'rejected'];
const rem = t => t.qty - t.received - (t.lost || 0);
const varPending = t => !!(t && t.variance && t.variance.status === 'pending');
// A reported shortfall waits for a decision.
const stateOf = t => (varPending(t) ? ['warning', 'To approve'] : STATUS[t.status]);
const label = t => stateOf(t)[1];
const request = () => ({wb: '', qty: '', reason: '', need: '', edit: ''});

// The next step of an open transfer: [word, icon, route, extra query].
function nextStep(t) {
  if (t.status === 'awaiting') return ['Review', 'file', R.pending, {}];
  if (t.status === 'approved') return ['Pick', 'box', R.pickReady, {scanBatch: ''}];
  if (t.status === 'picked') return ['Send', 'send', R.dispatchReview, {}];
  if (varPending(t)) return ['Decide', 'check', R.varDecide, {}];
  return WAREHOUSE ? null : ['Receive', 'download', R.receive, {counted: '', scanRecv: ''}];
}

// The Transfers tab: the open transfers, the soonest needed first, then the closed ones, the latest first.
function listHtml(ctx, d, params) {
  const {demo} = ctx;
  const q = params.get('q') || '', status = params.get('status') || 'all';
  const row = (t, cells) => ({text: `${t.id} ${t.product} ${t.batch}`, f: {status: label(t)}, cells});
  const name = t => stockName(ctx, {product: t.product, sub: `${t.id} · Batch ${t.batch}${WAREHOUSE ? ` · to ${shortOf(destOf(t))}` : ''}`, route: CLOSED.includes(t.status) ? R.closed : t.status === 'awaiting' ? R.pending : t.status === 'transit' ? R.inTransit : R.record, query: {tr: t.id}, sr: `transfer ${t.id}`});
  const open = demo.transfers.filter(t => !CLOSED.includes(t.status)).sort((a, b) => dayKey(a.neededBy) - dayKey(b.neededBy)).map(t => {
    const step = nextStep(t), [word, icon, route, extra] = step || [];
    return row(t, [
      name(t), numCell(String(t.qty), t.status === 'transit' && t.received ? `${t.received} received` : ''), textCell(showDate(t.neededBy)), textCell(t.requestedBy), statusCell(stateOf(t)),
      actCell(step ? {label: word, route, query: {tr: t.id, ...extra}, aria: `${word} transfer ${t.id}`, lead: icon} : null),
    ]);
  });
  const closed = demo.transfers.filter(t => CLOSED.includes(t.status)).sort((a, b) => dayKey(b.closedOn) - dayKey(a.closedOn)).map(t => row(t, [
    name(t), numCell(String(t.status === 'received' ? t.received : t.qty), t.lost ? `${t.lost} lost` : ''), textCell(t.closedOn || ''), textCell(t.requestedBy), statusCell(stateOf(t)),
  ]));
  const pick = {q, picked: {status}}, filtered = !!q || status !== 'all';
  const mayAsk = !WAREHOUSE;
  return inventoryHead() + tabsFor('transfers') +
    filterBar({q, search: 'Search transfer, product or batch', filters: [{id: 'status', label: 'Status', value: status, options: optionsOf('All statuses', [...new Set(Object.values(STATUS).map(s => s[1]))])}]}) +
    wide('open', 'Open transfers', WAREHOUSE ? `Stock the branches asked ${WH} for.` : `Stock asked from ${WH} for ${dest()}.`, pagedTable({label: 'Open transfers', rows: shownRows(open, pick), page: params.get('page'), noun: ['transfer', 'transfers'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.8fr)'], ['Needed by', 'minmax(0,1fr)'], ['Asked by', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']],
      empty: filtered ? noMatch(R.home) : {title: 'No open transfers', text: mayAsk ? 'Ask the warehouse for stock to start one.' : `Branches ask ${WH} for stock. Their requests show here.`, lead: 'truck', ...(mayAsk ? {action: button({label: 'Ask the warehouse for stock', variant: 'secondary', route: R.draft, query: request()})} : {})}})) +
    wide('closed', 'Closed', '', pagedTable({label: 'Closed transfers', rows: shownRows(closed, pick), page: params.get('cp'), param: 'cp', noun: ['transfer', 'transfers'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.8fr)'], ['Closed on', 'minmax(0,1fr)'], ['Asked by', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,1fr)']],
      empty: filtered ? noMatch(R.home) : {title: 'Nothing closed yet', text: 'A received, cancelled or rejected transfer shows here.', lead: 'history'}}));
}

// What happened to a transfer, the latest first.
function eventsOf(t) {
  const out = [];
  const add = (what, when, by, units, note = '') => out.unshift({what, when, by, units, note});
  add('Asked from the warehouse', t.requestedOn, t.requestedBy, t.qty, t.reason);
  if (t.approvedBy) add('Approved', t.approvedOn, t.approvedBy, t.qty);
  if (t.pickedOn) add('Picked', t.pickedOn, '', t.qty);
  if (t.dispatchedOn) add('Sent from the warehouse', t.dispatchedOn, t.dispatchedBy, t.qty);
  for (const r of t.receipts || []) add(`Receipt ${r.no} into the Receiving bay`, r.on, r.by, `+${r.qty}`, r.task || '');
  for (const v of [...(t.variances || []), ...(t.variance ? [t.variance] : [])]) {
    add(`Missing units reported: ${v.reason}`, v.on, v.by, v.qty, v.note);
    if (v.status === 'approved') add('Loss approved', v.decidedOn, v.decidedBy, `−${v.qty}`, v.writeoff);
    else if (v.status === 'rejected') add('Shortfall declined', v.decidedOn, v.decidedBy, '—');
  }
  if (t.status === 'cancelled') add('Cancelled', t.closedOn, t.closedBy || t.requestedBy, '—', t.cancelReason || '');
  if (t.status === 'rejected') add('Rejected', t.closedOn, t.closedBy || '', '—');
  return out;
}

// One transfer: the next step as the orange button, the rest behind the dots.
function recordHtml(ctx, t, params) {
  const asStand = params.get('as') === 'approver';
  const back = {label: 'Transfers', route: R.home};
  if (!t) {
    return recordPage(recordHead({back, title: 'Transfer not found'}), emptyBlock({title: 'Transfer not found', text: 'Open a transfer from the list.', action: button({label: 'Back to Transfers', variant: 'secondary', route: R.home}), lead: 'truck'}));
  }
  const w = ctx.demo.warehouse.find(b => b.code === t.batch) || null;
  const own = {tr: t.id};
  const go = (label, route, query) => button({label, variant: 'primary', route, query});
  const cancel = {label: 'Cancel request', icon: 'x', danger: true, route: R.cancel, query: {...own, creason: ''}};
  let main = '';
  const items = [];
  if (t.status === 'awaiting') {
    const who = deciderOf('transfer.decide', t.requestedBy, asStand);
    main = who.by ? go('Approve request', R.guard, {...own, ...(asStand ? {as: 'approver'} : {})}) : who.standIn ? button({label: switchLabel(who.standIn), variant: 'secondary', route: R.guard, query: {...own, as: 'approver'}}) : '';
    items.push({label: 'Edit request', icon: 'pencil', route: R.edit, query: {edit: t.id, wb: t.batch, qty: String(t.qty), reason: t.reason, need: t.neededBy}}, cancel);
  } else if (t.status === 'approved') { main = go('Pick the units', R.pickReady, {...own, scanBatch: ''}); items.push(cancel); }
  else if (t.status === 'picked') main = go('Send the units', R.dispatchReview, own);
  else if (varPending(t)) {
    const who = deciderOf('transfer.decide', t.variance.by, asStand), as = asStand ? {as: 'approver'} : {};
    if (who.by) {
      main = go(`Approve loss of ${units(t.variance.qty)}`, R.varDecide, {...own, ...as, decision: 'approved'});
      items.push({label: 'Decline shortfall', icon: 'x', route: R.varDecide, query: {...own, ...as, decision: 'rejected'}});
    } else if (who.standIn) main = button({label: switchLabel(who.standIn), variant: 'secondary', route: R.varDecide, query: {...own, as: 'approver'}});
  } else if (t.status === 'transit' && !WAREHOUSE) {
    main = go(`Receive at ${BR}`, R.receive, {...own, counted: '', scanRecv: ''});
    items.push({label: 'Report missing units', icon: 'alert', route: R.variance, query: {...own, vq: '', vr: '', vn: ''}});
  }
  const effect = {awaiting: 'None until the units are picked and sent', approved: 'None yet: the units are reserved when picked', picked: `${units(t.qty)} reserved in the warehouse`,
    transit: `${units(rem(t))} still on the way; the warehouse stock went down when it was sent`, received: 'The units arrived in the Receiving bay', cancelled: 'None', rejected: 'None'}[t.status];
  const line = ctx.demo.stock.find(b => b.code === t.batch);
  const waiting = varPending(t) ? t.variance : null;
  return recordPage(
    recordHead({back, image: photoOf(ctx, t.product), title: t.product, state: stateOf(t), line: `${t.id} · Batch ${t.batch}`, mainHtml: main, menuHtml: moreMenu('record-more', `Actions for transfer ${t.id}`, items)}),
    part('transfer', 'This transfer', `From ${WH} to ${dest()}.`, factsPanel([
      ['Units', units(t.qty)], ['Needed by', showDate(t.neededBy)], ['Reason', t.reason], ['Asked by', `${t.requestedBy}, ${t.requestedOn}`],
      t.approvedBy ? ['Approved by', [t.approvedBy, t.approvedOn].filter(Boolean).join(', ')] : null,
      ['transit', 'received'].includes(t.status) ? ['Received', units(t.received)] : null,
      t.status === 'transit' ? ['Still on the way', units(rem(t))] : null,
      t.lost ? ['Lost', units(t.lost)] : null,
      w && ['awaiting', 'approved'].includes(t.status) ? ['Warehouse stock', `${units(whAvailable(w))} free of ${w.onHand}`] : null,
      waiting ? ['Reported missing', `${units(waiting.qty)} · ${waiting.reason}${seesCost() ? ` · ${money(waiting.qty * (Number(t.cost) || 2.5))}` : ''}`] : null,
      waiting ? ['What happened', waiting.note] : null,
      line ? ['Batch', textLink(t.batch, 'f2.batch-record', {batch: line.code, location: line.location}), 'html'] : null,
      ['Stock effect', effect],
    ].filter(Boolean))),
    historyTable(eventsOf(t), {text: 'Every step of this transfer.', page: params.get('hp')}));
}

let builtFor = null;
function buildShell(d, route, key, crumb, approver) {
  const grid = html => `<section class="form-card"><h2 class="card-title">%T%</h2><div class="form-grid">${html}</div></section>`;
  const card = (title, html) => grid(html).replace('%T%', esc(title));
  const request = `<div id="form-request" class="stack page-stack">${card('Transfer details',
    '<div id="tr-top" class="contents"></div>' + scanInput('qty', 'Requested quantity (units)', 'qty', 'inputmode="numeric"') + '<div id="tr-bottom" class="contents"></div>')}</div>`;
  const pick = `<div id="form-pick" class="stack page-stack">${card('Pick the approved transfer', '<div id="pick-facts" class="contents"></div>' + scanInput('scanBatch', 'Scanned batch label', 'scanBatch'))}</div>`;
  const receive = `<div id="form-receive" class="stack page-stack">${card('Receive the transfer', '<div id="recv-facts" class="contents"></div>' +
    scanInput('counted', 'Counted and accepted (units)', 'counted', 'inputmode="numeric"') + scanInput('scanRecv', 'Scanned receiving location', 'scanRecv'))}</div>`;
  const variance = `<div id="form-variance" class="stack page-stack"><section class="form-card"><h2 class="card-title">Missing units</h2><div id="var-facts" class="form-grid"></div>` +
    `<div class="form-grid">${scanInput('varQty', 'Units that will not arrive', 'vq', 'inputmode="numeric"')}<div id="var-reason" class="contents"></div></div>` +
    `<div class="form-field"><label for="varNote">What happened</label><textarea class="input" id="varNote" data-param="vn" rows="3" autocomplete="off"></textarea></div></section></div>`;
  const cancel = `<div id="form-cancel" class="stack page-stack"><section class="form-card"><h2 class="card-title">Cancel request</h2><div id="cancel-facts" class="form-grid"></div>` +
    `<div class="form-field"><label for="creason">Reason for cancelling</label><textarea class="input" id="creason" data-param="creason" rows="3" autocomplete="off"></textarea></div></section></div>`;
  const content = `<div class="form-page" id="page"><div id="crumbs"></div><div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack"><div id="body" class="stack page-stack"></div>${request}${pick}${receive}${variance}${cancel}</div>` +
    `<div class="form-footer" id="footer"></div><div id="dialog-slot"></div></div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb, user: approver ? approver.role : CURRENT_USER.role, who: approver ? approver.name : CURRENT_USER.role, content, demoBadge: false});
  bindShell();
  builtFor = key;
}

function render({route, found, params}) {
  return Promise.all([loadJson('transfers.json'), loadInventory()]).then(([d, ctx]) => {
    const {demo} = ctx;
    const asStand = params.get('as') === 'approver';
    const subject = demo.transfers.find(x => x.id === params.get('tr'));
    // Who is deciding on this screen, when it is a decision: the signed-in person, or the stand-in the prototype switched to.
    const choosing = route === R.guard || route === R.varDecide ? deciderOf('transfer.decide', subject ? (varPending(subject) || route === R.varDecide ? (subject.variance || (subject.variances || []).slice(-1)[0] || {}).by : subject.requestedBy) : '', asStand) : null;
    const approver = choosing && asStand ? choosing.by : null;
    const isReceive = [R.receive, R.receiveReview, R.receiveSave, R.inTransit, R.variance, R.varReview, R.varSave].includes(route);
    const crumb = isReceive ? d.branchCrumb : d.crumb;
    const key = `${approver ? approver.name : ''}|${crumb}`;
    if (builtFor !== key) buildShell(d, route, key, crumb, approver);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    for (const id of ['body', 'form-request', 'form-pick', 'form-receive', 'form-variance', 'form-cancel']) show(id, false);
    for (const id of ['body', 'footer', 'crumbs', 'dialog-slot']) el(id).innerHTML = '';
    showTab('');
    el('toast-slot').innerHTML = '';
    el('title').textContent = ''; el('sub').textContent = '';
    el('page').className = 'form-page';
    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }

    const trId = params.get('tr') || '';
    const t = demo.transfers.find(x => x.id === trId) || null;
    BR = shortOf(t ? destOf(t) : HERE);
    // A warehouse asks itself for nothing, and a branch records what reaches it.
    if (WAREHOUSE && (FORM_REQUEST.has(route) || [R.review, R.submit].includes(route))) { goTo(R.home); return; }
    if (WAREHOUSE && [R.receive, R.receiveReview, R.receiveSave, R.variance, R.varReview, R.varSave].includes(route)) { goTo(t ? R.record : R.home, t ? {tr: t.id} : {}); return; }
    const wh = code => demo.warehouse.find(b => b.code === code) || null;
    const run = params.get('run') === '1';
    const crumbs = (name, back = R.home) => { el('crumbs').innerHTML = breadcrumb([{label: 'Transfers', route: back}, {label: name}]); };
    const sub = `${d.company} · ${WH} → ${BR}`;
    el('sub').textContent = sub;

    // The request fields, read from the URL.
    const f = {wb: params.get('wb') || '', qty: (params.get('qty') || '').trim(), reason: params.get('reason') || '', need: params.get('need') || '', edit: params.get('edit') || ''};
    const editing = demo.transfers.find(x => x.id === f.edit && x.status === 'awaiting') || null;
    const line = wh(f.wb);
    // An edited request still holds its own units back from nobody (units are reserved only when picked), so the limit is what is free.
    const free = line ? whAvailable(line) : 0;
    const n = Number(f.qty);
    const qtyOk = !!line && WHOLE.test(f.qty) && n >= 1 && n <= free;
    const needOk = f.need !== '' && daysUntil(f.need) >= 0;
    const valid = qtyOk && REASONS.includes(f.reason) && needOk;
    const q = {...f};
    const nextN = demo.seq.transfer + 1;

    // ---- saving screens (a write, then on to the next screen) ----
    if (route === R.submit && run) {
      const at = Number(params.get('n'));
      if (valid && !editing && at === nextN) {
        demo.seq.transfer += 1;
        demo.transfers = [{id: idOf(demo.seq.transfer), product: line.product, productCode: line.productCode, category: line.category, batch: line.code, iso: line.iso, cost: line.cost,
          qty: n, received: 0, reason: f.reason, neededBy: f.need, requestedBy: CURRENT_USER.name, requestedOn: TODAY.label, status: 'awaiting', to: HERE, receipts: []}, ...demo.transfers];
        saveDemo(demo);
        goTo(R.submitted, {toast: 'submitted', tr: idOf(demo.seq.transfer)});
      } else if (valid && editing) {
        Object.assign(editing, {product: line.product, productCode: line.productCode, category: line.category, batch: line.code, iso: line.iso, cost: line.cost, qty: n, reason: f.reason, neededBy: f.need});
        saveDemo(demo);
        goTo(R.pending, {toast: 'edited', tr: editing.id});
      } else if (valid && at !== nextN) goTo(R.submitted, {tr: idOf(at)});
      else goTo(R.draft, q);
      return;
    }
    if (route === R.dispatchSave && run) {
      if (t && t.status === 'picked') {
        const w = wh(t.batch);
        if (w) { w.onHand -= t.qty; w.reserved = Math.max(0, (w.reserved || 0) - t.qty); }
        Object.assign(t, {status: 'transit', dispatchedBy: CURRENT_USER.name, dispatchedOn: TODAY.label});
        saveDemo(demo);
      }
      goTo(R.dispatched, {toast: 'dispatched', tr: trId});
      return;
    }
    if (route === R.receiveSave && run) {
      const counted = Number(params.get('counted'));
      const seen = Number(params.get('seen'));
      let task = null;
      if (t && t.status === 'transit' && t.received === seen && counted >= 1 && counted <= rem(t)) {
        task = receiveIntoBay(demo, {product: t.product, productCode: t.productCode, category: t.category, code: t.batch, qty: counted, iso: t.iso, cost: t.cost});
        t.received += counted;
        t.receipts = [...(t.receipts || []), {no: (t.receipts || []).length + 1, qty: counted, by: CURRENT_USER.name, on: TODAY.label, task: task.id}];
        if (rem(t) === 0) Object.assign(t, {status: 'received', closedOn: TODAY.label});
        saveDemo(demo);
      }
      goTo(R.receipts, {toast: 'received', tr: trId, got: String(counted), task: task ? task.id : ''});
      return;
    }
    const vq = (params.get('vq') || '').trim();
    const vr = params.get('vr') || '';
    const vn = (params.get('vn') || '').trim();
    const left0 = t ? rem(t) : 0;
    const varOk = !!t && t.status === 'transit' && !varPending(t) && WHOLE.test(vq) && Number(vq) <= left0 && VAR_REASONS.includes(vr) && vn !== '';
    if (route === R.varSave && run) {
      if (varOk) {
        t.variance = {qty: Number(vq), reason: vr, note: vn, by: CURRENT_USER.name, on: TODAY.label, status: 'pending'};
        saveDemo(demo);
        goTo(R.inTransit, {tr: trId, toast: 'variance'});
      } else goTo(R.variance, {tr: trId, vq, vr, vn});
      return;
    }
    // The approver decides a reported shortfall: approving closes the transfer and posts the loss, once; declining sends it back to be received or reported again.
    if (route === R.varDecide && choosing.by && varPending(t) && ['approved', 'rejected'].includes(params.get('decision'))) {
      const decider = choosing.by.name;
      if (params.get('decision') === 'approved') {
        const cost = Number(t.cost) || 2.5;
        demo.seq.writeoff += 1;
        const wid = 'WO-D' + String(demo.seq.writeoff).padStart(3, '0');
        demo.writeoffs = [{id: wid, product: t.product, batch: t.batch, location: `In transit to ${BR}`, qty: t.variance.qty, unitCost: cost, value: t.variance.qty * cost, condition: t.variance.reason,
          reason: `Transfer ${t.id} shortfall`, evidence: t.variance.note, requestedBy: t.variance.by, requestedOn: t.variance.on, status: 'posted', approvedBy: decider, approvedOn: TODAY.label,
          postedBy: decider, postedOn: TODAY.label, fromTransfer: t.id}, ...demo.writeoffs];
        Object.assign(t.variance, {status: 'approved', decidedBy: decider, decidedOn: TODAY.label, writeoff: wid, value: t.variance.qty * cost});
        t.lost = (t.lost || 0) + t.variance.qty;
        t.variances = [...(t.variances || []), t.variance]; t.variance = null;
        if (rem(t) === 0) Object.assign(t, {status: 'received', closedOn: TODAY.label});
      } else {
        Object.assign(t.variance, {status: 'rejected', decidedBy: decider, decidedOn: TODAY.label});
        t.variances = [...(t.variances || []), t.variance]; t.variance = null;
      }
      saveDemo(demo);
    }
    // Decisions and one-step changes happen when their screen shows.
    if (route === R.guard && choosing.by && t && t.status === 'awaiting' && ['approved', 'rejected'].includes(params.get('decision'))) {
      Object.assign(t, params.get('decision') === 'approved' ? {status: 'approved', approvedBy: choosing.by.name, approvedOn: TODAY.label} : {status: 'rejected', closedOn: TODAY.label, closedBy: choosing.by.name});
      saveDemo(demo);
    }
    if (route === R.cancelled && run && t && ['awaiting', 'approved'].includes(t.status)) {
      Object.assign(t, {status: 'cancelled', closedOn: TODAY.label, cancelReason: (params.get('creason') || '').trim()});
      saveDemo(demo);
    }
    if (route === R.dispatchReview && params.get('confirmPick') === '1' && t && t.status === 'approved') {
      const w = wh(t.batch);
      if (w && whAvailable(w) >= t.qty) { w.reserved = (w.reserved || 0) + t.qty; t.status = 'picked'; t.pickedOn = TODAY.label; saveDemo(demo); }
    }

    // ---- list screens ----
    if (LISTS.has(route)) {
      showTab(listHtml(ctx, d, params));
      const tk = params.get('toast');
      if (tk) {
        const got = Number(params.get('got')) || 0;
        const text = tk === 'submitted' ? `Transfer request ${trId} submitted for approval` : tk === 'dispatched' && t ? `${units(t.qty)} dispatched to ${BR}`
          : tk === 'received' && t ? `${units(got)} received into the Receiving bay${params.get('task') ? `; putaway task ${params.get('task')} opened` : ''}${t.status === 'transit' ? `; ${units(rem(t))} still in transit` : ''}` : '';
        if (text) el('toast-slot').innerHTML = toast(text);
      }
      document.body.dataset.ready = 'true';
      return;
    }

    // ---- the request form and its review ----
    if (FORM_REQUEST.has(route)) {
      const isEdit = !!editing;
      el('title').textContent = isEdit ? `Edit request ${editing.id}` : 'Request transfer';
      crumbs(isEdit ? `Edit ${editing.id}` : 'Request transfer', R.home);
      show('form-request', true);
      const root = el('form-request');
      const options = demo.warehouse.filter(b => whAvailable(b) > 0).map(b => ({value: b.code, label: `${b.product} · ${b.code} · ${whAvailable(b)} available`}));
      el('tr-top').innerHTML = scanFact('Request', isEdit ? editing.id : `${idOf(nextN)} (assigned when you submit)`) +
        `<div class="form-field"><p class="field-label">Product / batch</p>${dropdown({id: 'tr-batch', label: 'Product / batch', options, value: f.wb, param: 'wb', placeholder: 'Choose a batch', fullWidth: true})}</div>` +
        scanFact('Source', line ? `${WH} · ${whAvailable(line)} units available of ${line.onHand}` : `${WH}`) + scanFact('Destination', `${dest()}`) + (line ? scanFact('Expiry', showDate(line.iso)) : '');
      el('tr-bottom').innerHTML = `<div class="form-field"><p class="field-label">Reason</p>${dropdown({id: 'tr-reason', label: 'Reason', options: REASONS.map(r => ({value: r, label: r})), value: f.reason, param: 'reason', placeholder: 'Choose a reason', fullWidth: true})}</div>` +
        dateField({id: 'need', label: 'Needed by', value: f.need, error: f.need && !needOk ? 'Choose today or a later date.' : ''}) + scanFact('Requested by', `${CURRENT_USER.name} · current account`);
      const dt = el('need');
      dt.addEventListener('change', e => { if (e.target === dt) setParam('need', dt.dataset.value || '', {replace: true}); });
      document.querySelector('label[for="qty"]').textContent = line ? `Requested quantity (of ${free} available)` : 'Requested quantity (units)';
      const qtyErr = f.qty === '' ? (route === 'f36.transfer-required' ? 'Enter a positive whole number of units.' : '') : !WHOLE.test(f.qty) ? 'Enter a positive whole number of units.'
        : line && n > free ? `Only ${units(free)} are available in this warehouse batch.` : '';
      setScanField(root, 'qty', qtyErr);
      if (document.activeElement !== el('qty')) el('qty').value = f.qty;
      const dirty = f.wb !== '' || f.qty !== '' || f.reason !== '' || f.need !== '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Cancel', variant: 'secondary', route: dirty ? R.discard : R.home, query: q})}</div>` +
        button({label: 'Review request', variant: 'primary', route: R.review, query: q, disabled: !valid});
      if (route === R.discard) {
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: 'Discard changes?', body: '<p>Only the unsaved changes will be discarded. Posted stock movements remain recorded.</p>',
          actions: button({label: 'Keep editing', variant: 'secondary', route: R.draft, query: q}) + button({label: 'Discard changes', variant: 'danger', route: R.home})});
        openDialogById('discard-dialog');
      }
    } else if (route === R.review) {
      el('title').textContent = 'Review transfer request';
      crumbs('Review transfer request');
      show('body', true);
      const ok = valid;
      el('body').innerHTML = overviewCard({title: 'Exact request to submit', facts: ok ? [
        ['Request', editing ? `${editing.id} (changed)` : `${idOf(nextN)} · ${CURRENT_USER.name}`], ['Product / batch', `${line.product} · ${line.code}`], ['From / to', `${WH} → ${dest()}`],
        ['Requested quantity', units(n)], ['Source available', `${units(free)} of ${line.onHand} on hand`], ['Reason', f.reason], ['Needed by', showDate(f.need)],
        ['Stock effect', 'None until the units are picked and dispatched']].map(([l, v]) => ({label: l, value: v}))
        : [{label: 'Request', value: 'Some details are missing or over the limit. Go back to the request.'}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to request', variant: 'secondary', route: editing ? R.edit : R.draft, query: q})}</div>` +
        button({label: editing ? 'Save changes' : 'Submit for approval', variant: 'primary', route: R.submit, query: {...q, run: '1', n: String(nextN)}, disabled: !ok});

    // ---- cancel ----
    } else if (route === R.cancel) {
      el('title').textContent = t ? `Cancel request ${t.id}` : 'Cancel request';
      crumbs('Cancel request');
      show('form-cancel', true);
      el('cancel-facts').innerHTML = t ? scanFact('Request', `${t.id} · ${label(t)}`) + scanFact('Product / batch', `${t.product} · ${t.batch}`) + scanFact('Quantity', units(t.qty)) : '';
      const cr = params.get('creason') || '';
      if (document.activeElement !== el('creason')) el('creason').value = cr;
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Keep request', variant: 'secondary', route: R.pending, query: {tr: trId}})}</div>` +
        button({label: 'Cancel request', variant: 'primary', route: R.cancelled, query: {tr: trId, creason: cr, run: '1'}, disabled: !t || cr.trim() === '' || !['awaiting', 'approved'].includes(t.status)});

    // ---- pick ----
    } else if (route === R.pickReady || route === R.pickQueue) {
      el('title').textContent = 'Pick approved transfer';
      crumbs('Pick approved transfer');
      show('form-pick', true);
      const w = t ? wh(t.batch) : null;
      el('pick-facts').innerHTML = t ? scanFact('Approved request', `${t.id} · ${units(t.qty)}`) + scanFact('Product / batch', `${t.product} · ${t.batch}`) +
        scanFact('Warehouse stock', w ? `${units(w.onHand)} on hand · ${units(whAvailable(w))} free` : 'Not found') + scanFact('Destination', `${dest()}`) : '';
      const sb = params.get('scanBatch') || '';
      if (document.activeElement !== el('scanBatch')) el('scanBatch').value = sb;
      const scanOk = t && sb.trim().toLowerCase() === t.batch.toLowerCase();
      const enough = !!w && t && whAvailable(w) >= t.qty;
      setScanField(el('form-pick'), 'scanBatch', sb !== '' && !scanOk ? `That is not the batch to pick. Scan the label of ${t ? t.batch : 'the batch'}.` : (t && !enough ? `Only ${units(w ? whAvailable(w) : 0)} are free now.` : ''));
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Cancel', variant: 'secondary', route: R.home})}</div>` +
        button({label: 'Review pick', variant: 'primary', route: R.pickReview, query: {tr: trId, scanBatch: sb}, disabled: !(scanOk && enough && t.status === 'approved')});
    } else if (route === R.pickReview) {
      el('title').textContent = 'Review transfer pick';
      crumbs('Review transfer pick');
      show('body', true);
      const w = t ? wh(t.batch) : null;
      el('body').innerHTML = overviewCard({title: 'Reserve the picked units', facts: t && w ? [['Request', `${t.id} · Approved ${units(t.qty)}`], ['Product / batch', `${t.product} · ${t.batch}`], ['Total picked', units(t.qty)],
        ['Warehouse free after reservation', units(whAvailable(w) - t.qty)], ['Physical warehouse stock', `${units(w.onHand)} until dispatch`], ['Destination receipt', '0 units'], ['Expiry', showDate(w.iso)]].map(([l, v]) => ({label: l, value: v})) : [{label: 'Request', value: 'Not found'}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to picking', variant: 'secondary', route: R.pickReady, query: {tr: trId, scanBatch: params.get('scanBatch') || ''}})}</div>` +
        button({label: 'Confirm pick', variant: 'primary', route: R.dispatchReview, query: {tr: trId, confirmPick: '1'}, disabled: !t || t.status !== 'approved'});
    } else if (route === R.dispatchReview) {
      el('title').textContent = 'Review physical dispatch';
      crumbs('Review physical dispatch');
      show('body', true);
      const w = t ? wh(t.batch) : null;
      el('body').innerHTML = overviewCard({title: `Dispatch to ${BR}`, facts: t && w ? [['Transfer', t.id], ['Product / batch', `${t.product} · ${t.batch}`], ['Dispatch quantity', units(t.qty)],
        ['Warehouse physical stock after dispatch', units(w.onHand - (t.status === 'picked' ? t.qty : 0))], ['In transit after dispatch', units(t.qty)], ['Destination received', '0 units'], ['Expiry', showDate(w.iso)]].map(([l, v]) => ({label: l, value: v}))
        : [{label: 'Transfer', value: 'Not found'}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to transfers', variant: 'secondary', route: R.home})}</div>` +
        button({label: 'Confirm dispatch', variant: 'primary', route: R.dispatchSave, query: {tr: trId, run: '1'}, disabled: !t || t.status !== 'picked'});

    // ---- a shortfall on a transfer: report, review ----
    } else if (route === R.variance || route === R.varReview) {
      el('title').textContent = route === R.variance ? 'Report missing units' : 'Review shortfall';
      crumbs(route === R.variance ? 'Report missing units' : 'Review shortfall');
      const left = t ? rem(t) : 0;
      const vReasonErr = '';
      if (route === R.variance) {
        show('form-variance', true);
        el('var-facts').innerHTML = t ? scanFact('Transfer', `${t.id} · Dispatched ${units(t.qty)}`) + scanFact('Product / batch', `${t.product} · ${t.batch}`) + scanFact('Received so far', units(t.received)) + scanFact('Still expected', units(left)) : '';
        el('var-reason').innerHTML = `<div class="form-field"><p class="field-label">Reason</p>${dropdown({id: 'var-reason-dd', label: 'Reason', options: VAR_REASONS.map(r => ({value: r, label: r})), value: vr, param: 'vr', placeholder: 'Choose a reason', fullWidth: true})}</div>`;
        if (document.activeElement !== el('varQty')) el('varQty').value = vq;
        if (document.activeElement !== el('varNote')) el('varNote').value = vn;
        setScanField(el('form-variance'), 'varQty', vq !== '' && !(WHOLE.test(vq) && Number(vq) <= left) ? `Enter a whole number of units, up to the ${units(left)} still expected.` : vReasonErr);
        el('footer').innerHTML = `<div class="btn-row">${button({label: 'Cancel', variant: 'secondary', route: R.inTransit, query: {tr: trId}})}</div>` +
          button({label: 'Review shortfall', variant: 'primary', route: R.varReview, query: {tr: trId, vq, vr, vn}, disabled: !varOk});
      } else {
        show('body', true);
        const cost = t ? Number(t.cost) || 2.5 : 0;
        el('body').innerHTML = overviewCard({title: 'Exact shortfall to report', facts: varOk ? [['Transfer', t.id], ['Product / batch', `${t.product} · ${t.batch}`], ['Units that will not arrive', units(Number(vq))], ['Reason', vr], ['What happened', vn],
          ['Reported by', CURRENT_USER.name], ...(seesCost() ? [['Value of the loss', `SAR ${(Number(vq) * cost).toFixed(2)}`]] : []), ['Approval', 'A different authorized employee decides it'], ['Stock effect', 'None until approved. Then the transfer closes and the loss is posted']].map(([l, v]) => ({label: l, value: v}))
          : [{label: 'Shortfall', value: 'Some details are missing. Go back.'}]});
        el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back', variant: 'secondary', route: R.variance, query: {tr: trId, vq, vr, vn}})}</div>` +
          button({label: 'Submit for approval', variant: 'primary', route: R.varSave, query: {tr: trId, vq, vr, vn, run: '1'}, disabled: !varOk});
      }
    // ---- receive ----
    } else if (route === R.receive) {
      const heading = /warehouse$/i.test(BR) ? 'Receive transfer' : 'Receive branch transfer';
      el('title').textContent = heading;
      crumbs(heading);
      show('form-receive', true);
      const left = t ? rem(t) : 0;
      el('recv-facts').innerHTML = t ? scanFact('Transfer', `${t.id} · Dispatched ${units(t.qty)}`) + scanFact('Product / batch', `${t.product} · ${t.batch}`) +
        scanFact('Already received', units(t.received)) + scanFact('Still expected', units(left)) : '';
      const cn = params.get('counted') || '';
      const sr = params.get('scanRecv') || '';
      if (document.activeElement !== el('counted')) el('counted').value = cn;
      if (document.activeElement !== el('scanRecv')) el('scanRecv').value = sr;
      const cnOk = WHOLE.test(cn.trim()) && Number(cn) <= left;
      const srOk = sr.trim().toLowerCase() === receivingCode.toLowerCase();
      setScanField(el('form-receive'), 'counted', cn !== '' && !cnOk ? `Enter a whole number of units, up to the ${units(left)} still expected.` : '');
      setScanField(el('form-receive'), 'scanRecv', sr !== '' && !srOk ? `That is not the receiving location. Scan ${receivingCode}.` : '');
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Cancel', variant: 'secondary', route: R.inTransit, query: {tr: trId}})}</div>` +
        button({label: 'Review receipt', variant: 'primary', route: R.receiveReview, query: {tr: trId, counted: cn, scanRecv: sr}, disabled: !(t && t.status === 'transit' && !varPending(t) && cnOk && srOk)});
    } else if (route === R.receiveReview) {
      el('title').textContent = t && t.received ? 'Review transfer receipt' : 'Review first transfer receipt';
      crumbs('Review receipt');
      show('body', true);
      const c = Number(params.get('counted')) || 0;
      el('body').innerHTML = overviewCard({title: 'Transfer receipt', facts: t ? [['Transfer', `${t.id} · Dispatched ${units(t.qty)}`], ['Product / batch', `${t.product} · ${t.batch}`], ['Receipt quantity', units(c)],
        ['Accepted to date', units(t.received + c)], ['Still in transit', units(rem(t) - c)], ['Goes to', 'Receiving bay, with a putaway task'], ['Expiry', t.iso ? showDate(t.iso) : 'Not recorded']].map(([l, v]) => ({label: l, value: v})) : [{label: 'Transfer', value: 'Not found'}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to receipt', variant: 'secondary', route: R.receive, query: {tr: trId, counted: params.get('counted') || '', scanRecv: params.get('scanRecv') || ''}})}</div>` +
        button({label: `Post ${units(c)} receipt`, variant: 'primary', route: R.receiveSave, query: {tr: trId, counted: String(c), seen: String(t ? t.received : 0), run: '1'}, disabled: !t || t.status !== 'transit'});

    // ---- a transfer record (any state) and the approval ----
    } else if (RECORDS.has(route) || route === R.guard) {
      if (route === R.guard && t) {
        // The approval step: the approver decides; the requester is told that someone else has to.
        const blocked = choosing.own ? 'Your own request' : 'Waiting for a decision';
        el('title').textContent = choosing.by ? `${t.id} · Approval` : blocked;
        crumbs(choosing.by ? `${t.id} · Approval` : blocked);
        show('body', true);
        if (choosing.by) {
          const as = asStand ? {as: 'approver'} : {};
          const open = t.status === 'awaiting';
          el('body').innerHTML = overviewCard({title: open ? 'Approve or reject this request' : 'Decision recorded', facts: [['Request', `${t.id} · ${label(t)}`], ['Product / batch', `${t.product} · ${t.batch}`], ['From / to', `${WH} → ${dest()}`], ['Quantity', units(t.qty)],
            ['Reason', t.reason], ['Needed by', showDate(t.neededBy)], ['Requested by', `${t.requestedBy}, ${t.requestedOn}`]].map(([l, v]) => ({label: l, value: v}))});
          el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to transfers', variant: 'secondary', route: R.home})}` +
            (open ? button({label: 'Reject request', variant: 'secondary', route: R.guard, query: {tr: t.id, ...as, decision: 'rejected'}}) : '') + `</div>` +
            (open ? button({label: `Approve ${units(t.qty)}`, variant: 'primary', route: R.guard, query: {tr: t.id, ...as, decision: 'approved'}}) : '');
        } else {
          el('body').innerHTML = overviewCard({title: 'Transfer record', facts: [['Request', t.id], ['Requested by', `${t.requestedBy}${t.requestedBy === CURRENT_USER.name ? ' (you)' : ''}`], ['Quantity', units(t.qty)], ['Approval', choosing.own ? 'Someone else decides your request' : 'Your role asks; another person decides'], ['Stock effect', 'No reservation or dispatch']].map(([l, v]) => ({label: l, value: v}))});
          el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to transfers', variant: 'secondary', route: R.home})}${button({label: 'View submitted request', variant: 'secondary', route: R.pending, query: {tr: t.id}})}</div>` +
            (choosing.standIn && t.status === 'awaiting' ? button({label: switchLabel(choosing.standIn), variant: 'secondary', route: R.guard, query: {tr: t.id, as: 'approver'}}) : '');
        }
      } else {
        showTab(recordHtml(ctx, t, params), '');
        if (!t) { document.body.dataset.ready = 'true'; return; }
        if (route === R.varDecide) { const dv = [...(t.variances || []), ...(t.variance ? [t.variance] : [])].slice(-1)[0]; if (dv && dv.status === 'approved') el('toast-slot').innerHTML = toast(`Loss approved: ${units(dv.qty)} written off (${dv.writeoff})`); else if (dv && dv.status === 'rejected') el('toast-slot').innerHTML = toast('Shortfall declined: the units stay on the way'); }
        if (params.get('toast') === 'variance') el('toast-slot').innerHTML = toast('Shortfall reported. It waits for a different person to approve it.');
        if (params.get('toast') === 'edited') el('toast-slot').innerHTML = toast('Request updated. It is waiting for approval again.');
        if (route === R.cancelled && t.status === 'cancelled') el('toast-slot').innerHTML = toast(`Request ${t.id} cancelled`);
      }
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.home, render});
