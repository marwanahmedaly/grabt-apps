// Damage, expiry and write-offs: flow 40 (Inventory), states f40.*. Copied from Figma 314:500931 to 315:509564 at 1440 (the frames say cups;
// the page says units). The saving states are designed. Business rules: a write-off takes eligible stock only; the quantity is a whole
// number of units, at most the eligible stock; a reason and the inspection evidence are required; the loss is SAR 2.50 per unit; the
// request is approved by a different person; the stock leaves only when the physical disposal is recorded after approval, once. The
// form is built once with the page so typing keeps focus.
// The Losses tab and a write-off's page follow the design system: what is open, with the next step on each line, then what was closed; a
// name opens the write-off, with its facts and history.
import {deciderOf, switchLabel} from '../../components/deciders.js';
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, breadcrumb, toast, dialog, emptyBlock, dropdown} from '../../components/ui.js';
import {saveDemo, available, keyOf, findLine, CURRENT_USER, TODAY} from '../../components/demo-data.js';
import {overviewCard} from '../../components/record.js';
import {loadInventory, inventoryHead, tabsFor, filterBar, optionsOf, shownRows, pagedTable, noMatch, wide, moreMenu, stockName, textCell, numCell, statusCell, actCell, dayKey, unitsText,
  photoOf, recordHead, recordPage, factsPanel, historyTable, textLink, part, showTab} from '../../components/inventory-parts.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFact, setScanField} from '../../components/scan-form.js';
import {seesCost} from '../../components/access.js';

const R = {
  home: 'f40.loss-home',
  damage: 'f40.damage-detail',
  draft: 'f40.damage-draft',
  ready: 'f40.damage-ready',
  review: 'f40.damage-review',
  submit: 'f40.damage-submit-saving',
  pending: 'f40.damage-pending',
  discard: 'f40.damage-discard',
  approval: 'f40.damage-approval',
  approveSave: 'f40.damage-approve-saving',
  queue: 'f40.disposal-queue',
  disposal: 'f40.disposal-review',
  posted: 'f40.damage-posted',
  record: 'f40.damage-record',
  retry: 'f40.damage-submit-error',
  inventory: 'f2.view-inventory',
};
const WHOLE = /^\d{1,4}$/;
const COND = ['Damaged', 'Expired', 'Failed inspection', 'Spoiled'];
const sar = x => `SAR ${x.toFixed(2)}`;
const CLOSED = ['posted', 'cancelled'];
const stateOf = w => (w.status === 'pending' ? ['warning', 'To approve'] : w.status === 'approved' ? ['warning', 'To dispose'] : w.status === 'posted' ? ['success', 'Done']
  : ['neutral', w.closedAs === 'rejected' ? 'Rejected' : w.closedAs === 'returned' ? 'Returned' : 'Cancelled']);
const newRequest = () => ({batch: '', cond: '', hold: '', qty: '', reason: '', evidence: ''});

// The Losses tab: the open write-offs and the holds that still need a disposal request, then the closed write-offs, the latest first.
function listHtml(ctx, params) {
  const {demo} = ctx;
  const q = params.get('q') || '', reason = params.get('reason') || 'all', status = params.get('status') || 'all';
  const row = (id, product, batch, cond, word, cells) => ({text: `${id} ${product} ${batch}`, f: {reason: cond, status: word}, cells});
  const valueCell = v => (seesCost() ? [numCell(sar(v))] : []), valueCol = seesCost() ? [['Value', 'minmax(0,0.9fr)']] : [];
  const priceOf = h => Number((demo.stock.find(b => b.code === h.batch) || {}).cost) || 2.5;
  const holds = demo.holds.filter(h => h.status === 'active').map(h => row(h.id, h.product, h.batch, 'Failed inspection', 'On hold', [
    stockName(ctx, {product: h.product, sub: `${h.id} · Batch ${h.batch}`, route: 'f41.hold-record', query: {hold: h.id}, sr: `hold ${h.id}`}),
    numCell(String(h.qty)), ...valueCell(h.qty * priceOf(h)), textCell('Failed inspection'), textCell(h.by), statusCell(['neutral', 'On hold']),
    actCell({label: 'Write off', route: R.draft, query: {batch: `${h.batch}@${h.location}`, hold: h.id, cond: 'Failed inspection', qty: String(h.qty), reason: '', evidence: ''}, aria: `Write off hold ${h.id}`, lead: 'trash'}),
  ]));
  const name = w => stockName(ctx, {product: w.product, sub: `${w.id} · Batch ${w.batch}`, route: R.record, query: {wo: w.id}, sr: `write-off ${w.id}`});
  const open = demo.writeoffs.filter(w => !CLOSED.includes(w.status)).sort((a, b) => dayKey(a.requestedOn) - dayKey(b.requestedOn)).map(w => row(w.id, w.product, w.batch, w.condition, stateOf(w)[1], [
    name(w), numCell(String(w.qty)), ...valueCell(w.value), textCell(w.condition), textCell(w.requestedBy), statusCell(stateOf(w)),
    actCell(w.status === 'approved' ? {label: 'Dispose', route: R.disposal, query: {wo: w.id}, aria: `Record the disposal of ${w.id}`, lead: 'trash'}
      : deciderOf('loss.decide', w.requestedBy).by ? {label: 'Approve', route: R.approval, query: {wo: w.id}, aria: `Approve ${w.id}`, lead: 'check'} : {label: 'Open', route: R.pending, query: {wo: w.id}, aria: `Open ${w.id}`, lead: 'file'}),
  ]));
  const closed = demo.writeoffs.filter(w => CLOSED.includes(w.status)).sort((a, b) => dayKey(b.postedOn || b.closedOn || b.requestedOn) - dayKey(a.postedOn || a.closedOn || a.requestedOn)).map(w => row(w.id, w.product, w.batch, w.condition, stateOf(w)[1], [
    name(w), numCell(String(w.qty)), ...valueCell(w.value), textCell(w.condition), textCell(w.postedOn || w.closedOn || ''), statusCell(stateOf(w)),
  ]));
  const pick = {q, picked: {reason, status}}, filtered = !!q || reason !== 'all' || status !== 'all';
  return inventoryHead() + tabsFor('losses') +
    filterBar({q, search: 'Search request, product or batch', filters: [
      {id: 'status', label: 'Status', value: status, options: optionsOf('All statuses', ['On hold', 'To approve', 'To dispose', 'Done', 'Returned', 'Rejected', 'Cancelled'])},
      {id: 'reason', label: 'Reason', value: reason, options: optionsOf('All reasons', COND)}]}) +
    wide('open', 'Open', 'Units that are blocked until they are decided and thrown away.', pagedTable({label: 'Open losses', rows: shownRows([...open, ...holds], pick), page: params.get('page'), noun: ['request', 'requests'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.6fr)'], ...valueCol, ['Reason', 'minmax(0,1.1fr)'], ['Asked by', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']],
      empty: filtered ? noMatch(R.home) : {title: 'Nothing open', text: 'Record a loss when stock cannot be sold.', lead: 'checkCircle', action: button({label: 'Record a loss', variant: 'secondary', route: R.draft, query: newRequest()})}})) +
    wide('closed', 'Closed', '', pagedTable({label: 'Closed losses', rows: shownRows(closed, pick), page: params.get('cp'), param: 'cp', noun: ['write-off', 'write-offs'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.6fr)'], ...valueCol, ['Reason', 'minmax(0,1.1fr)'], ['Closed on', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)']],
      empty: filtered ? noMatch(R.home) : {title: 'Nothing closed yet', text: 'A finished or cancelled write-off shows here.', lead: 'history'}}));
}

// What happened to a write-off, the latest first.
function eventsOf(w) {
  const out = [];
  const add = (what, when, by, units, note = '') => out.unshift({what, when, by, units, note});
  add('Write-off asked', w.requestedOn, w.requestedBy, w.qty, w.reason);
  if (w.approvedBy) add('Approved', w.approvedOn, w.approvedBy, w.qty);
  if (w.status === 'posted') add('Disposal recorded', w.postedOn, w.postedBy, `−${w.qty}`);
  if (w.status === 'cancelled') add(stateOf(w)[1], w.closedOn || w.approvedOn || w.requestedOn, w.closedBy, '—', 'The units are saleable again');
  return out;
}

// One write-off: the next step as the orange button, cancelling behind the dots.
function recordHtml(ctx, w, params) {
  const back = {label: 'Losses', route: R.home};
  if (!w) {
    return recordPage(recordHead({back, title: 'Write-off not found'}), emptyBlock({title: 'Write-off not found', text: 'Open a write-off from Losses.', action: button({label: 'Back to Losses', variant: 'secondary', route: R.home}), lead: 'trash'}));
  }
  const line = ctx.demo.stock.find(b => b.code === w.batch && b.location === w.location) || ctx.demo.stock.find(b => b.code === w.batch);
  const effect = w.status === 'posted' ? `${unitsText(w.qty)} removed from stock` : w.status === 'cancelled' ? 'None: the units can be sold again' : `${unitsText(w.qty)} blocked until they are thrown away`;
  return recordPage(
    recordHead({back, image: photoOf(ctx, w.product), title: w.product, state: stateOf(w), line: `${w.id} · Batch ${w.batch}`,
      mainHtml: w.status === 'pending' ? approveButton(w) : w.status === 'approved' ? button({label: 'Record disposal', variant: 'primary', route: R.disposal, query: {wo: w.id}}) : '',
      menuHtml: w.status === 'pending' ? moreMenu('record-more', `Actions for write-off ${w.id}`, [{label: 'Cancel request', icon: 'x', danger: true, route: R.pending, query: {wo: w.id, cancel: '1'}}]) : ''}),
    part('writeoff', 'This loss', 'What is lost, and why.', factsPanel([
      ['Units', unitsText(w.qty)], ...(seesCost() ? [['Cost each', sar(w.unitCost)], ['Value', sar(w.value)]] : []), ['Condition', w.condition], ['Location', w.location], ['Asked by', `${w.requestedBy}, ${w.requestedOn}`],
      w.approvedBy ? ['Approved by', [w.approvedBy, w.approvedOn].filter(Boolean).join(', ')] : null,
      w.postedBy ? ['Disposal recorded by', `${w.postedBy}, ${w.postedOn}`] : null,
      ['Reason', w.reason], ['Inspection evidence', w.evidence],
      line ? ['Batch', textLink(w.batch, 'f2.batch-record', {batch: line.code, location: line.location}), 'html'] : null,
      ['Stock effect', effect],
    ].filter(Boolean))),
    historyTable(eventsOf(w), {text: 'Every step of this write-off.', page: params.get('hp')}));
}
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

let builtFor = null;
// On a waiting request: approve it, or (prototype help) switch to the person who may.
function approveButton(w) {
  const who = deciderOf('loss.decide', w.requestedBy);
  return who.by ? button({label: 'Approve request', variant: 'primary', route: R.approval, query: {wo: w.id}})
    : who.standIn ? button({label: switchLabel(who.standIn), variant: 'secondary', route: R.approval, query: {wo: w.id, as: 'approver'}}) : '';
}
function buildShell(d, route, crumb, actor = null) {
  const F = d.form;
  const form = `<div id="form-view" class="stack page-stack"><section class="form-card"><h2 class="card-title">${esc(F.card)}</h2><div class="form-grid">` +
    '<div id="loss-top" class="contents"></div>' +
    `<div class="form-field" id="qty-field"><label for="qty">${esc(F.qty)}</label><input class="input" id="qty" data-param="qty" data-commit inputmode="numeric" autocomplete="off">` +
    `<span class="field-icon"><span></span></span><p class="field-error" id="qty-error" hidden></p></div>` +
    '<div id="loss-bottom" class="contents"></div>' +
    `</div>` +
    `<div class="form-field"><label for="reason">${esc(F.reason)}</label><textarea class="input" id="reason" data-param="reason" rows="3" autocomplete="off"></textarea></div>` +
    `<div class="form-field"><label for="evidence">${esc(F.evidence)}</label><textarea class="input" id="evidence" data-param="evidence" rows="3" autocomplete="off"></textarea></div>` +
    `<div id="banner"></div></section></div>`;
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    form +
    `</div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="dialog-slot"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb, user: actor ? actor.role : d.user,
    ...(actor ? {who: actor.name} : {}), content, demoBadge: false});
  bindShell();
}

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'home',
    recordKey: p.recordKey || '',
    listKey: p.listKey || '',
    persona: p.persona || 'manager',
    crumbKey: p.crumbKey || '',
    qty: String(pick('qty', p.qty ?? '')).trim(),
    batch: params.get('batch') || '',
    cond: params.get('cond') || '',
    hold: params.get('hold') || '',
    wo: params.get('wo') || '',
    reason: String(pick('reason', p.reason ?? '')),
    evidence: String(pick('evidence', p.evidence ?? '')),
    error: !!p.error,
    dialog: p.dialog || null,
    saving: p.saving || '',
    toast: params.get('toast') || p.toast || null,
    run: params.get('run') === '1',
  };
}

function render({route, found, params}) {
  return Promise.all([loadJson('losses.json'), loadInventory()]).then(([d, ctx]) => {
    const {demo} = ctx;
    const v = found && found.state.view ? resolveView(found, params) : {persona: 'manager', crumbKey: ''};
    const crumb = v.crumbKey === 'approver' ? d.approverCrumb : d.crumb;
    const wo = demo.writeoffs.find(w => w.id === (v.wo || params.get('wo'))) || null;
    // Who is deciding on a decision screen: the signed-in person, or the stand-in the prototype switched to.
    const asStand = params.get('as') === 'approver', deciding = v.recordKey === 'approval' || v.saving === 'approve';
    const choosing = deciding ? deciderOf('loss.decide', wo ? wo.requestedBy : '', asStand) : null;
    const standingIn = choosing && asStand ? choosing.by : null;
    const key = `${crumb}|${standingIn ? standingIn.name : ''}`;
    if (builtFor !== key) { buildShell(d, route, crumb, standingIn); builtFor = key; }
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    show('body', false); show('form-view', false);
    for (const id of ['body', 'footer', 'crumbs', 'dialog-slot']) el(id).innerHTML = '';
    showTab('');
    el('toast-slot').innerHTML = '';
    el('title').textContent = ''; el('sub').textContent = '';

    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const line = findLine(demo, v.batch);
    const free = line ? available(line) : 0;
    const n = Number(v.qty);
    const qtyOk = !!line && WHOLE.test(v.qty) && n >= 1 && n <= free;
    const valid = qtyOk && COND.includes(v.cond) && v.reason.trim() !== '' && v.evidence.trim() !== '';
    const q = {batch: v.batch, cond: v.cond, hold: v.hold, qty: v.qty, reason: v.reason, evidence: v.evidence};
    const money = x => `SAR ${x.toFixed(2)}`;
    const unitCost = line ? Number(line.cost) || 2.5 : 2.5;
    const nextId = 'WO-D' + String(demo.seq.writeoff + 1).padStart(3, '0');
    if (v.saving && v.run) {
      if (v.saving === 'submit') {
        if (valid) {
          demo.seq.writeoff += 1;
          const w = {id: nextId, product: line.product, batch: line.code, location: line.location, qty: n, unitCost, value: n * unitCost, condition: v.cond, reason: v.reason.trim(), evidence: v.evidence.trim(),
            requestedBy: CURRENT_USER.name, requestedOn: TODAY.label, status: 'pending', fromHold: v.hold || ''};
          const h = v.hold ? demo.holds.find(x => x.id === v.hold && x.status === 'active') : null;
          if (h) h.status = 'writeoff'; else line.held = (line.held || 0) + n;
          demo.writeoffs = [w, ...demo.writeoffs];
          saveDemo(demo);
          goTo(R.pending, {wo: w.id});
        } else goTo(R.ready, q);
        return;
      }
      if (v.saving === 'approve') {
        if (wo && wo.status === 'pending' && choosing.by) { Object.assign(wo, {status: 'approved', approvedBy: choosing.by.name, approvedOn: TODAY.label}); saveDemo(demo); }
        goTo(wo && wo.status === 'approved' ? R.queue : R.approval, {wo: v.wo});
        return;
      }
      goTo(R.posted, {toast: 'posted', wo: v.wo});
      return;
    }
    // Recording the disposal removes the units from stock and posts the loss, once.
    if (v.screen === 'list' && v.listKey === 'posted' && wo && wo.status === 'approved') {
      const wl = demo.stock.find(b => b.code === wo.batch && b.location === wo.location);
      if (wl) { wl.onHand -= wo.qty; wl.held = Math.max(0, (wl.held || 0) - wo.qty); }
      if (wl && wl.onHand <= 0) demo.stock = demo.stock.filter(b => b !== wl);
      Object.assign(wo, {status: 'posted', postedBy: CURRENT_USER.name, postedOn: TODAY.label});
      saveDemo(demo);
    }
    el('sub').textContent = `${d.company} · ${d.scope}`;
    const woFacts = w => [['Write-off', `${w.id} · ${stateOf(w)[1]}`], ['Product / batch', `${w.product} · ${w.batch}`], ['Location / quantity', `${w.location} · ${w.qty} ${w.qty === 1 ? 'unit' : 'units'}`],
      ...(seesCost() ? [['Quantity / cost', `${w.qty} · ${money(w.unitCost)} each · ${money(w.value)}`]] : []), ['Condition', w.condition], ['Reason', w.reason], ['Inspection evidence', w.evidence], ['Requested by', `${w.requestedBy}, ${w.requestedOn}`],
      ...(w.approvedBy ? [['Approved by', [w.approvedBy, w.approvedOn].filter(Boolean).join(', ')]] : []), ...(w.postedBy ? [['Disposal recorded by', `${w.postedBy}, ${w.postedOn}`]] : []),
      ['Stock effect', w.status === 'posted' ? `${w.qty} units removed${seesCost() ? `; ${money(w.value)} loss recorded` : ''}` : w.status === 'cancelled' ? 'None: the units are saleable again' : `${w.qty} units blocked; physical stock unchanged until disposal`]];
    const vals = {qty: v.qty || '1', reason: v.reason || d.form.reasonDefault, evidence: v.evidence || d.form.evidenceDefault};

    if (v.screen === 'home' || v.screen === 'list') {
      // After an approval or a disposal the list shows again, with what happened.
      showTab(listHtml(ctx, params));
      if (v.listKey === 'posted' && v.toast) el('toast-slot').innerHTML = toast(wo ? `${unitsText(wo.qty)} disposed; ${money(wo.value)} loss recorded.` : d.posted.toast);
      else if (v.listKey && v.listKey !== 'posted' && wo && wo.status === 'approved') el('toast-slot').innerHTML = toast(`${wo.id} approved. Record the disposal when the units are thrown away.`);
    } else if (v.screen === 'wo') {
      showTab(recordHtml(ctx, wo, params), '');
    } else if (v.screen === 'record') {
      const rec = d[v.recordKey];
      // Cancelling a pending request, or the approver rejecting or returning it, releases the blocked units.
      const decision = params.get('decision') || (params.get('cancel') === '1' ? 'cancelled' : '');
      // Cancelling is the asker's side; rejecting or returning is the decider's.
      const allowed = decision === 'cancelled' || (choosing && choosing.by);
      if (wo && wo.status === 'pending' && decision && allowed && (v.recordKey === 'pending' || v.recordKey === 'approval')) {
        const wl = demo.stock.find(b => b.code === wo.batch && b.location === wo.location);
        const h = wo.fromHold ? demo.holds.find(x => x.id === wo.fromHold) : null;
        if (h) h.status = 'active'; else if (wl) wl.held = Math.max(0, (wl.held || 0) - wo.qty);
        Object.assign(wo, {status: 'cancelled', closedBy: decision === 'cancelled' ? CURRENT_USER.name : choosing.by.name, closedAs: decision, closedOn: TODAY.label});
        saveDemo(demo);
      }
      // The write-off's own page: while it waits, and afterwards. Without one in the address, the latest of that kind.
      if (v.recordKey === 'pending' || v.recordKey === 'record') {
        const latest = demo.writeoffs.find(w => w.status === (v.recordKey === 'pending' ? 'pending' : 'posted')) || null;
        showTab(recordHtml(ctx, wo || (v.wo ? null : latest), params), '');
        document.body.dataset.ready = 'true';
        return;
      }
      const dLine = findLine(demo, v.batch);
      const draftFacts = dLine && valid ? [['Request', `${nextId} · ${CURRENT_USER.name}`], ['Product / batch', `${dLine.product} · ${dLine.code}`], ['Location', dLine.location], seesCost() ? ['Quantity / cost', `${n} unit${n === 1 ? '' : 's'} · ${money(unitCost)} each · ${money(n * unitCost)}`] : ['Quantity', `${n} unit${n === 1 ? '' : 's'}`],
        ['Condition', v.cond], ['Reason', v.reason], ['Inspection evidence', v.evidence], ['Pending approval effect', `${n} selected unit${n === 1 ? '' : 's'} blocked; physical stock unchanged`],
        ['After confirmed disposal', `${dLine.onHand - n} physical / ${free - n} saleable units`]] : null;
      const real = v.recordKey === 'review' ? draftFacts : wo ? woFacts(wo) : null;
      el('page').className = 'form-page';
      el('title').textContent = wo && v.recordKey !== 'review' ? `${wo.id} · ${stateOf(wo)[1]}` : rec.title;
      el('crumbs').innerHTML = breadcrumb([{label: rec.crumbs[0], route: R.home}, {label: rec.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: rec.card, text: rec.intro || '', facts: (real || rec.facts.map(([l, x]) => [l, fill(x, vals)]).filter(([l]) => seesCost() || !/cost|value/i.test(l))).map(([label, value]) => ({label, value}))});
      let secondary = button({label: rec.back, variant: 'secondary', route: R.home});
      let footer = '';
      const canAct = !wo || (v.recordKey === 'approval' ? wo.status === 'pending' : true);
      const as = asStand ? {as: 'approver'} : {};
      if (v.recordKey === 'approval' && wo && canAct && choosing.by) secondary += button({label: rec.return, variant: 'secondary', route: R.approval, query: {wo: wo.id, ...as, decision: 'returned'}}) + button({label: rec.reject, variant: 'secondary', route: R.approval, query: {wo: wo.id, ...as, decision: 'rejected'}});
      if (v.recordKey === 'pending' && wo && wo.status === 'pending') secondary += button({label: 'Cancel request', variant: 'secondary', route: R.pending, query: {wo: wo.id, cancel: '1'}});
      footer = `<div class="btn-row">${secondary}</div>`;
      if (rec.primary) {
        if (v.recordKey === 'detail') footer += button({label: rec.primary, variant: 'primary', route: R.draft});
        else if (v.recordKey === 'approval') footer += wo && wo.status !== 'pending' ? '' : !choosing.by ? (choosing.standIn ? button({label: switchLabel(choosing.standIn), variant: 'secondary', route: R.approval, query: {wo: wo ? wo.id : '', as: 'approver'}}) : '') : (v.saving === 'approve' ? button({label: rec.saving, variant: 'primary', disabled: true, busy: true})
          : button({label: wo ? `Approve ${wo.qty}-unit disposal` : rec.primary, variant: 'primary', route: R.approveSave, query: {...as, run: '1', wo: wo ? wo.id : ''}}));
        else if (v.recordKey === 'disposal') footer += button({label: rec.primary, variant: 'primary', route: R.posted, query: {toast: 'posted', wo: wo ? wo.id : ''}});
      }
      el('footer').innerHTML = footer;
      if (v.recordKey === 'review') {
        el('footer').innerHTML = `<div class="btn-row">${button({label: rec.back, variant: 'secondary', route: R.ready, query: q})}</div>` +
          (v.saving === 'submit' ? button({label: rec.saving, variant: 'primary', disabled: true, busy: true})
            : button({label: rec.primary, variant: 'primary', route: R.submit, query: {...q, run: '1'}, disabled: !valid}));
      }
    } else if (v.screen === 'form') {
      const F = d.form;
      el('page').className = 'form-page';
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.home}, {label: F.crumbs[1]}]);
      show('form-view', true);
      const root = el('form-view');
      const options = demo.stock.filter(b => available(b) > 0 && b.location !== 'Receiving bay').map(b => ({value: keyOf(demo, b), label: `${b.product} · ${b.code} · ${b.location} · ${available(b)} available · ${b.status}`}));
      el('loss-top').innerHTML = scanFact(F.writeOff, nextId + ' (assigned when you submit)') +
        `<div class="form-field"><p class="field-label">Product / batch</p>${dropdown({id: 'loss-batch', label: 'Product / batch', options, value: v.batch, param: 'batch', placeholder: 'Choose a batch', fullWidth: true})}</div>` +
        scanFact(F.source, line ? line.location : 'Shown when you choose a batch');
      el('loss-bottom').innerHTML = `<div class="form-field"><p class="field-label">Condition</p>${dropdown({id: 'loss-cond', label: 'Condition', options: COND.map(c => ({value: c, label: c})), value: v.cond, param: 'cond', placeholder: 'Choose a condition', fullWidth: true})}</div>` +
        (seesCost() ? scanFact(F.unit, line ? `${money(unitCost)} per unit` + (n >= 1 && qtyOk ? ` · ${money(n * unitCost)} in total` : '') : 'Shown when you choose a batch') : '');
      document.querySelector('label[for="qty"]').textContent = line ? `Quantity (of ${free} available)` : F.qty;
      setScanField(root, 'qty', v.qty !== '' && !qtyOk && line ? `Enter a whole number of units, up to the eligible ${free} ${free === 1 ? 'unit' : 'units'}.` : '');
      if (document.activeElement !== el('qty')) el('qty').value = v.qty;
      if (document.activeElement !== el('reason')) el('reason').value = v.reason;
      if (document.activeElement !== el('evidence')) el('evidence').value = v.evidence;
      el('banner').innerHTML = v.error ? `<div class="notice-outline is-in-card" role="alert" tabindex="-1">${esc(F.errorBanner)}</div>` : '';
      const dirty = v.qty !== '' || v.reason !== '' || v.evidence !== '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, variant: 'secondary', route: dirty ? R.discard : R.home, query: q})}</div>` +
        (v.error
          ? button({label: F.retry, variant: 'primary', route: R.review, query: q})
          : button({label: F.review, variant: 'primary', route: R.review, query: q, disabled: !valid}));
      if (v.dialog === 'discard') {
        const x = d.discard;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, variant: 'secondary', route: R.ready, query: q}) + button({label: x.discard, variant: 'danger', route: R.home})});
        openDialogById('discard-dialog');
      }
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.home, render});
