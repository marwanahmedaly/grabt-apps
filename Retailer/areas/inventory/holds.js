// Holds and recalls: flow 41 (Inventory), states f41.*. Copied from Figma 317:615392 to 317:630376 at 1440 (the frames say cups; the page
// says units). The saving states are designed. Business rules: a held or recalled unit is blocked from sale and from transfer to sale;
// a hold needs a reason and inspection evidence; a recall blocks the lot and each location is verified in turn; a release needs a final
// condition check and an approval; the physical stock does not change when a hold is recorded. The form is built once with the page.
// The Holds tab and the pages of a hold and a recall follow the design system: what is held, with the next step on each line, then what
// was closed; a name opens the record, with its facts, its history or locations, one orange button and the rest behind the dots.
import {deciderOf, switchLabel} from '../../components/deciders.js';
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, breadcrumb, toast, emptyBlock, dropdown} from '../../components/ui.js';
import {saveDemo, available, keyOf, findLine, CURRENT_USER, TODAY, LOCATIONS, showDate} from '../../components/demo-data.js';
import {overviewCard} from '../../components/record.js';
import {loadInventory, inventoryHead, tabsFor, filterBar, optionsOf, shownRows, pagedTable, noMatch, wide, moreMenu, stockName, textCell, numCell, statusCell, actCell, dayKey,
  photoOf, recordHead, recordPage, factsPanel, historyTable, textLink, part, showTab} from '../../components/inventory-parts.js';
import {batchHistory} from '../../components/batch-history.js';
import {loadJson} from '../../components/data.js';
import {scanFact, scanInput, setScanField} from '../../components/scan-form.js';

const R = {
  home: 'f41.condition-home',
  holdDraft: 'f41.hold-draft',
  holdReview: 'f41.hold-review',
  holdSave: 'f41.hold-saving',
  holdSaved: 'f41.hold-saved',
  holdRecord: 'f41.hold-record',
  holdGuard: 'f41.hold-sale-guard',
  recallDraft: 'f41.recall-draft',
  recallReview: 'f41.recall-saving',
  recallTasks: 'f41.recall-tasks',
  recallCheck: 'f41.recall-check-1',
  recallDispose: 'f41.recall-dispose',
  recallDisposeSave: 'f41.recall-disposal-saving',
  releaseQueue: 'f41.hold-release-queue',
  releaseConfirm: 'f41.hold-release-confirm',
  released: 'f41.hold-released-record',
  inventory: 'f2.view-inventory',
};
const WHOLE = /^\d{1,4}$/;
const DISPOSAL_METHODS = ['Destroyed on site', 'Returned to the supplier', 'Collected by the supplier'];
// A recall in disposal closes when every write-off it opened has been recorded (posted) or cancelled.
function syncRecalls(demo) {
  let changed = false;
  for (const r of demo.recalls) {
    if (r.status !== 'disposal') continue;
    const ws = (r.writeoffs || []).map(id => demo.writeoffs.find(w => w.id === id)).filter(Boolean);
    if (ws.length && ws.every(w => ['posted', 'cancelled'].includes(w.status))) { Object.assign(r, {status: 'closed', closedAs: 'disposed', closedBy: 'Disposal recorded', closedOn: ws.map(w => w.postedOn || w.closedOn || '').filter(Boolean).slice(-1)[0] || TODAY.label}); changed = true; }
  }
  if (changed) saveDemo(demo);
}
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

const KINDS = ['Temporary hold', 'Supplier recall'];
const lotUnitsOf = r => r.tasks.reduce((n, t) => n + t.expected, 0);
const placesOf = r => `${r.tasks.length} ${r.tasks.length === 1 ? 'location' : 'locations'}`;
const writeoffOf = (demo, h) => demo.writeoffs.find(w => w.fromHold === h.id && w.status !== 'cancelled') || null;
// Where a hold or a recall stands: [tone, word, closed, closed on].
function holdState(demo, h) {
  if (h.status === 'active') return ['neutral', 'On hold', false, ''];
  if (h.status === 'released') return ['neutral', /supplier/i.test(h.closedAs || '') ? 'Returned' : 'Released', true, h.releasedOn];
  const w = writeoffOf(demo, h);
  return w && w.status === 'posted' ? ['neutral', 'Disposed', true, w.postedOn] : ['warning', 'To dispose', false, ''];
}
const recallState = r => (r.status === 'open' ? ['neutral', 'On hold', false, ''] : r.status === 'disposal' ? ['warning', 'To dispose', false, ''] : ['neutral', r.closedAs === 'disposed' ? 'Disposed' : 'Released', true, r.closedOn]);

// The next step of an open record.
function holdStep(demo, h) {
  if (h.status === 'active') return {label: 'Release', route: R.releaseConfirm, query: {hold: h.id}, aria: `Release hold ${h.id}`, lead: 'check'};
  const w = writeoffOf(demo, h);
  return {label: 'Dispose', route: w && w.status === 'approved' ? 'f40.disposal-review' : 'f40.damage-record', query: {wo: w ? w.id : ''}, aria: `Dispose of the units of hold ${h.id}`, lead: 'trash'};
}
function recallStep(r) {
  const next = r.status === 'open' ? r.tasks.find(t => t.observed === null) : null;
  if (next) return {label: 'Check', route: R.recallCheck, query: {recall: r.id, loc: next.location, obs: ''}, aria: `Check ${next.location} for recall ${r.id}`, lead: 'search'};
  if (r.status === 'open') return {label: 'Decide', route: R.recallTasks, query: {recall: r.id}, aria: `Decide recall ${r.id}`, lead: 'check'};
  return {label: 'Dispose', route: 'f40.loss-home', aria: `Open the write-offs of recall ${r.id}`, lead: 'trash'};
}

// The Holds tab: temporary holds and supplier recalls that are open, then the closed ones, the latest first.
function listHtml(ctx, params) {
  const {demo} = ctx;
  const q = params.get('q') || '', kind = params.get('type') || 'all', status = params.get('status') || 'all';
  const records = [
    ...demo.holds.map(h => ({id: h.id, kind: KINDS[0], product: h.product, batch: h.batch, units: h.qty, where: h.location, since: h.date, state: holdState(demo, h), route: R.holdRecord, query: {hold: h.id}, step: () => holdStep(demo, h)})),
    ...demo.recalls.map(r => ({id: r.id, kind: KINDS[1], product: r.product, batch: r.batch, units: lotUnitsOf(r), where: placesOf(r), since: r.date, state: recallState(r), route: R.recallTasks, query: {recall: r.id}, step: () => recallStep(r)})),
  ];
  const row = (x, cells) => ({text: `${x.id} ${x.product} ${x.batch}`, f: {kind: x.kind, status: x.state[1]}, cells});
  const cells = x => [stockName(ctx, {product: x.product, sub: `${x.id} · Batch ${x.batch}`, route: x.route, query: x.query, sr: x.id}), textCell(x.kind), numCell(String(x.units)), textCell(x.where)];
  const open = records.filter(x => !x.state[2]).sort((a, b) => dayKey(a.since) - dayKey(b.since)).map(x => row(x, [...cells(x), textCell(x.since), statusCell(x.state), actCell(x.step())]));
  const closed = records.filter(x => x.state[2]).sort((a, b) => dayKey(b.state[3]) - dayKey(a.state[3])).map(x => row(x, [...cells(x), textCell(x.state[3] || ''), statusCell(x.state)]));
  const pick = {q, picked: {kind, status}}, filtered = !!q || kind !== 'all' || status !== 'all';
  return inventoryHead() + tabsFor('holds') +
    filterBar({q, search: 'Search record, product or batch', filters: [
      {id: 'status', label: 'Status', value: status, options: optionsOf('All statuses', ['On hold', 'To dispose', 'Released', 'Returned', 'Disposed'])},
      {id: 'type', label: 'Kind', value: kind, options: optionsOf('All kinds', KINDS)}]}) +
    wide('open', 'Open', 'Units that are blocked from sale.', pagedTable({label: 'Open holds and recalls', rows: shownRows(open, pick), page: params.get('page'), noun: ['record', 'records'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Kind', 'minmax(0,1.1fr)'], ['Units', 'minmax(0,0.6fr)'], ['Where', 'minmax(0,1fr)'], ['Since', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']],
      empty: filtered ? noMatch(R.home) : {title: 'Nothing is held', text: 'Hold units when their condition is in doubt.', lead: 'checkCircle', action: button({label: 'Hold units', variant: 'secondary', route: R.holdDraft, query: {qty: ''}})}})) +
    wide('closed', 'Closed', '', pagedTable({label: 'Closed holds and recalls', rows: shownRows(closed, pick), page: params.get('cp'), param: 'cp', noun: ['record', 'records'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Kind', 'minmax(0,1.1fr)'], ['Units', 'minmax(0,0.6fr)'], ['Where', 'minmax(0,1fr)'], ['Closed on', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)']],
      empty: filtered ? noMatch(R.home) : {title: 'Nothing closed yet', text: 'A released or disposed record shows here.', lead: 'history'}}));
}

const backToHolds = {label: 'Holds', route: R.home};
const missingRecord = what => recordPage(recordHead({back: backToHolds, title: `${what} not found`}), emptyBlock({title: `${what} not found`, text: 'Open a record from Holds.', action: button({label: 'Back to Holds', variant: 'secondary', route: R.home}), lead: 'pause'}));

// One temporary hold.
function holdHtml(ctx, h, params) {
  if (!h) return missingRecord('Hold');
  const {demo} = ctx;
  const b = demo.stock.find(x => x.code === h.batch && x.location === h.location) || null;
  const state = holdState(demo, h), w = writeoffOf(demo, h);
  const events = [{what: 'Held', when: h.date, by: h.by, units: h.qty, note: h.reason}];
  if (h.status === 'released') events.unshift({what: h.closedAs || 'Released', when: h.releasedOn, by: h.releasedBy, units: h.qty});
  if (w) events.unshift(w.status === 'posted' ? {what: 'Disposed', when: w.postedOn, by: w.postedBy, units: `−${w.qty}`, note: w.id} : {what: 'Write-off asked', when: w.requestedOn, by: w.requestedBy, units: w.qty, note: w.id});
  const releasable = h.status === 'active';
  return recordPage(
    recordHead({back: backToHolds, image: photoOf(ctx, h.product), title: h.product, state, line: `${h.id} · Batch ${h.batch}`,
      mainHtml: releasable ? button({label: 'Release this hold', variant: 'primary', route: R.releaseConfirm, query: {hold: h.id}}) : !state[2] ? button({label: 'Open the write-off', variant: 'primary', route: 'f40.damage-record', query: {wo: w ? w.id : ''}}) : '',
      menuHtml: releasable && b ? moreMenu('record-more', `Actions for hold ${h.id}`, [{label: 'Write off these units', icon: 'trash', route: 'f40.damage-draft', query: {batch: `${h.batch}@${h.location}`, hold: h.id, cond: 'Failed inspection', qty: String(h.qty), reason: '', evidence: ''}}]) : ''}),
    part('hold', 'This hold', releasable ? 'The units stay where they are and cannot be sold.' : 'What was held, and why.', factsPanel([
      ['Units', unitsText(h.qty)], ['Location', h.location], ['Held by', `${h.by}, ${h.date}`], ['Reason', h.reason], ['Evidence', h.evidence],
      b ? ['Saleable now', `${available(b)} of ${unitsText(b.onHand)}`] : null,
      w ? ['Write-off', textLink(w.id, 'f40.damage-record', {wo: w.id}), 'html'] : null,
      b ? ['Batch', textLink(h.batch, 'f2.batch-record', {batch: b.code, location: b.location}), 'html'] : ['Batch', h.batch],
    ].filter(Boolean))),
    historyTable(events, {text: 'Every step of this hold.', page: params.get('hp')}));
}

// One supplier recall: each location is checked in turn, then the lot is released or thrown away.
function recallHtml(ctx, r, params) {
  if (!r) return missingRecord('Recall');
  const verified = r.tasks.filter(t => t.observed !== null).length, all = verified === r.tasks.length;
  const firstOpen = r.tasks.find(t => t.observed === null);
  // Releasing a recalled lot is a decision: someone who may decide recalls, not the person who recorded it.
  const asStand = params.get('as') === 'approver', who = deciderOf('recall.decide', r.by, asStand);
  const release = who.by ? button({label: 'Release the lot', variant: 'primary', route: R.recallTasks, query: {recall: r.id, ...(asStand ? {as: 'approver'} : {}), release: '1'}})
    : who.standIn ? button({label: switchLabel(who.standIn), variant: 'secondary', route: R.recallTasks, query: {recall: r.id, as: 'approver'}}) : '';
  const main = r.status === 'open' ? (all ? release
    : button({label: `Check ${firstOpen.location}`, variant: 'primary', route: R.recallCheck, query: {recall: r.id, loc: firstOpen.location, obs: ''}}))
    : r.status === 'disposal' ? button({label: 'Open the write-offs', variant: 'primary', route: 'f40.loss-home'}) : '';
  const line = ctx.demo.stock.find(b => b.code === r.batch);
  const rows = r.tasks.map(t => ({cells: [textCell(t.location), numCell(String(t.expected)), numCell(t.observed === null ? '—' : String(t.observed)),
    textCell(t.observed === null ? (t === firstOpen ? 'Next to check' : 'Waiting') : t.observed === t.expected ? 'Matches' : 'Difference recorded'),
    textCell(t.by || '—', t.on || '')]}));
  return recordPage(
    recordHead({back: backToHolds, image: photoOf(ctx, r.product), title: r.product, state: recallState(r), line: `${r.id} · Batch ${r.batch}`, mainHtml: main,
      menuHtml: r.status === 'open' && all ? moreMenu('record-more', `Actions for recall ${r.id}`, [{label: 'Dispose of the lot', icon: 'trash', route: R.recallDispose, query: {recall: r.id, dmethod: ''}}]) : ''}),
    part('recall', 'This recall', r.status === 'open' ? 'The whole lot is blocked from sale and transfer.' : 'What was recalled, and why.', factsPanel([
      ['Supplier notice', r.notice], ['Units in the lot', unitsText(lotUnitsOf(r))], ['Recorded by', `${r.by}, ${r.date}`], ['Reason', r.reason], ['Evidence', r.evidence], ['Locations checked', `${verified} of ${r.tasks.length}`],
      r.disposalMethod ? ['Disposal', `${r.disposalMethod}, asked by ${r.disposalBy}, ${r.disposalOn}`] : null,
      r.writeoffs && r.writeoffs.length ? ['Write-offs', r.writeoffs.map(id => textLink(id, 'f40.damage-record', {wo: id})).join(' '), 'html'] : null,
      r.status === 'closed' ? ['Closed', [r.closedBy, r.closedOn].filter(Boolean).join(', ')] : null,
      line ? ['Batch', textLink(r.batch, 'f2.batch-record', {batch: line.code, location: line.location}), 'html'] : ['Batch', r.batch],
    ].filter(Boolean))),
    wide('places', 'Locations', '', pagedTable({label: 'Locations of the recalled lot', rows, page: params.get('page'), noun: ['location', 'locations'],
      cols: [['Location', 'minmax(0,1.6fr)'], ['Expected', 'minmax(0,0.8fr)'], ['Counted', 'minmax(0,0.8fr)'], ['Result', 'minmax(0,1.2fr)'], ['Checked by', 'minmax(0,1.2fr)']]})));
}

let built = false;
function buildShell(d, route) {
  const form = (id, title, rows, fields) => `<div id="${id}" class="stack page-stack"><section class="form-card"><h2 class="card-title">${esc(title)}</h2>` +
    `<div class="form-grid">${rows}</div>${fields}<div id="banner"></div></section></div>`;
  const hold = d.holdDraft;
  const recall = d.recallDraft;
  const text = (id, label) => `<div class="form-field"><label for="${id}">${esc(label)}</label><textarea class="input" id="${id}" data-param="${id}" rows="3" autocomplete="off"></textarea></div>`;
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    form('hold-view', hold.card, '<div id="hold-facts" class="contents"></div>', scanInput('qty', hold.qty, 'qty', 'inputmode="numeric"', hold.qtyHelp) + text('reason', hold.reason) + text('evidence', hold.evidence)) +
    form('recall-view', recall.card, '<div id="recall-facts" class="contents"></div>' + scanInput('notice', 'Supplier / notice reference', 'notice'), text('rreason', recall.reason) + text('revidence', recall.evidence)) +
    form('check-view', 'Condition and traceability', '<div id="check-facts" class="contents"></div>' + scanInput('obs', 'Observed quantity (units)', 'obs', 'inputmode="numeric"'), '') +
    `</div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="dialog-slot"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: d.crumb, user: d.user, content, demoBadge: false});
  bindShell();
  built = true;
}

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'home',
    kind: p.kind || '',
    qty: String(pick('qty', p.qty ?? (p.screen === 'hold-form' ? '' : '4'))).trim(),
    reason: String(pick(p.kind === 'recall' ? 'rreason' : 'reason', p.reason ?? '')),
    evidence: String(pick(p.kind === 'recall' ? 'revidence' : 'evidence', p.evidence ?? '')),
    saving: p.saving || '',
    toast: params.get('toast') || p.toast || null,
    run: params.get('run') === '1',
    tasks: p.tasks || '',
    check: !!p.check,
    recordKey: p.recordKey || '',
  };
}


// Real holds: the batch is chosen from the stock list, the location comes from the batch, the reference is assigned on save,
// the inspector is the signed-in user, and the stock effect is calculated (components/demo-data.js).
const holdId = n => 'HOL-' + String(n).padStart(3, '0');
const unitsText = n => `${n} ${n === 1 ? 'unit' : 'units'}`;
const findHold = (demo, id) => demo.holds.find(h => h.id === id);

function render({route, found, params}) {
  return Promise.all([loadJson('holds.json'), loadInventory()]).then(([d, ctx]) => {
    const {demo} = ctx;
    syncRecalls(demo);
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    show('body', false); show('hold-view', false); show('recall-view', false); show('check-view', false);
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
    const v = resolveView(found, params);
    const bCode = params.get('batch') || '';
    const batch = findLine(demo, bCode);
    // ---- Real recalls: the lot is chosen from the stock, every location that holds it is blocked and verified in turn ----
    const rcId = n => 'RCL-' + String(n).padStart(3, '0');
    const RECALL_FORM = new Set([R.recallDraft, 'f41.recall-ready']);
    const rbCode = params.get('rbatch') || '';
    const lotLines = demo.stock.filter(b => b.code === rbCode && b.onHand > 0);
    const rNotice = (params.get('notice') || '').trim();
    const rReason = (params.get('rreason') || '').trim();
    const rEvidence = (params.get('revidence') || '').trim();
    const recallOk = lotLines.length > 0 && rNotice !== '' && rReason !== '' && rEvidence !== '';
    const rec = demo.recalls.find(x => x.id === params.get('recall')) || null;
    const locOrder = l => LOCATIONS.indexOf(l);
    if (route === R.recallReview && v.run) {
      const at = Number(params.get('n'));
      if (recallOk && at === demo.seq.recall + 1) {
        demo.seq.recall += 1;
        const tasks = lotLines.slice().sort((a, b) => locOrder(a.location) - locOrder(b.location)).map(b => {
          const blocked = b.onHand - (b.held || 0);
          b.held = b.onHand;
          return {location: b.location, expected: b.onHand, blocked, observed: null, status: 'open'};
        });
        demo.recalls = [{id: rcId(demo.seq.recall), product: lotLines[0].product, batch: rbCode, notice: rNotice, reason: rReason, evidence: rEvidence, by: CURRENT_USER.name, date: TODAY.label, status: 'open', tasks}, ...demo.recalls];
        saveDemo(demo);
        goTo(R.recallTasks, {recall: rcId(demo.seq.recall), toast: 'recall'});
      } else if (recallOk) goTo(R.recallTasks, {recall: rcId(at)});
      else goTo(R.recallDraft, {rbatch: rbCode, notice: rNotice, rreason: rReason, revidence: rEvidence});
      return;
    }
    if (route === R.recallCheck && params.get('save') === '1' && rec && rec.status === 'open') {
      const task = rec.tasks.find(t => t.location === params.get('loc'));
      const firstOpen = rec.tasks.find(t => t.observed === null);
      const obs = (params.get('obs') || '').trim();
      if (task && task === firstOpen && /^\d{1,5}$/.test(obs)) {
        Object.assign(task, {observed: Number(obs), status: 'verified', by: CURRENT_USER.name, on: TODAY.label});
        saveDemo(demo);
      }
      goTo(R.recallTasks, {recall: rec.id, toast: 'verified', loc: params.get('loc')});
      return;
    }
    const releaser = route === R.recallTasks && rec ? deciderOf('recall.decide', rec.by, params.get('as') === 'approver').by : null;
    if (route === R.recallTasks && params.get('release') === '1' && releaser && rec.status === 'open' && rec.tasks.every(t => t.observed !== null)) {
      for (const t of rec.tasks) {
        const b = demo.stock.find(x => x.code === rec.batch && x.location === t.location);
        if (b) b.held = Math.max(0, (b.held || 0) - t.blocked);
      }
      Object.assign(rec, {status: 'closed', closedBy: releaser.name, closedOn: TODAY.label});
      saveDemo(demo);
    }
    // Disposal: after every location is verified, the verified units go through the ordinary write-off approval and disposal; the lot stays blocked until they are posted.
    const dmethod = params.get('dmethod') || '';
    const canDispose = !!rec && rec.status === 'open' && rec.tasks.every(t => t.observed !== null);
    if (route === R.recallDisposeSave && params.get('run') === '1') {
      if (canDispose && DISPOSAL_METHODS.includes(dmethod)) {
        const ids = [];
        for (const t of rec.tasks) {
          if (!t.observed) continue;
          const line = demo.stock.find(x => x.code === rec.batch && x.location === t.location);
          const unitCost = line ? Number(line.cost) || 2.5 : 2.5;
          demo.seq.writeoff += 1;
          const wid = 'WO-D' + String(demo.seq.writeoff).padStart(3, '0');
          ids.push(wid);
          demo.writeoffs = [{id: wid, product: rec.product, batch: rec.batch, location: t.location, qty: t.observed, unitCost, value: t.observed * unitCost, condition: 'Recalled', reason: `Recall ${rec.id}: ${rec.notice}`,
            evidence: `${dmethod}. ${rec.evidence}`, requestedBy: CURRENT_USER.name, requestedOn: TODAY.label, status: 'pending', fromRecall: rec.id}, ...demo.writeoffs];
        }
        Object.assign(rec, {status: ids.length ? 'disposal' : 'closed', writeoffs: ids, disposalMethod: dmethod, disposalBy: CURRENT_USER.name, disposalOn: TODAY.label});
        if (!ids.length) Object.assign(rec, {closedAs: 'disposed', closedBy: CURRENT_USER.name, closedOn: TODAY.label});
        saveDemo(demo);
        goTo(R.recallTasks, {recall: rec.id, toast: 'disposal'});
      } else goTo(R.recallDispose, {recall: params.get('recall') || '', dmethod});
      return;
    }
    if (RECALL_FORM.has(route)) {
      el('page').className = 'form-page';
      el('title').textContent = 'Record supplier recall';
      el('crumbs').innerHTML = breadcrumb([{label: 'Holds', route: R.home}, {label: 'Record supplier recall'}]);
      show('recall-view', true);
      const lots = [...new Set(demo.stock.filter(b => b.onHand > 0 && b.location !== 'Receiving bay').map(b => b.code))].map(c => {
        const ls = demo.stock.filter(b => b.code === c && b.onHand > 0);
        return {value: c, label: `${ls[0].product} · ${c} · ${ls.reduce((n, b) => n + b.onHand, 0)} units in ${ls.length} ${ls.length === 1 ? 'location' : 'locations'}`};
      });
      const tot = lotLines.reduce((n, b) => n + b.onHand, 0);
      el('recall-facts').innerHTML = scanFact('Recall', rcId(demo.seq.recall + 1) + ' (assigned when you record it)') +
        `<div class="form-field"><p class="field-label">Product / batch</p>${dropdown({id: 'recall-lot', label: 'Product / batch', options: lots, value: rbCode, param: 'rbatch', placeholder: 'Choose the recalled lot', fullWidth: true})}</div>` +
        scanFact('Affected locations', lotLines.length ? lotLines.map(b => `${b.location} (${b.onHand})`).join('; ') : 'Shown when you choose a lot') +
        scanFact('Scope / expiry', lotLines.length ? `All ${tot} lot units · expiry ${lotLines[0].iso ? showDate(lotLines[0].iso) : 'not recorded'}` : 'Shown when you choose a lot') + scanFact('Recorded on', `${TODAY.label} by ${CURRENT_USER.name}`);
      if (document.activeElement !== el('notice')) el('notice').value = params.get('notice') || '';
      if (document.activeElement !== el('rreason')) el('rreason').value = params.get('rreason') || '';
      if (document.activeElement !== el('revidence')) el('revidence').value = params.get('revidence') || '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Cancel', variant: 'secondary', route: R.home})}</div>` +
        button({label: 'Record recall', variant: 'primary', route: R.recallReview, query: {rbatch: rbCode, notice: rNotice, rreason: rReason, revidence: rEvidence, run: '1', n: String(demo.seq.recall + 1)}, disabled: !recallOk});
      document.body.dataset.ready = 'true';
      return;
    }
    if (route === R.recallDispose) {
      el('page').className = 'form-page';
      el('title').textContent = rec ? `${rec.id} · Dispose of the recalled lot` : 'Dispose of the recalled lot';
      el('crumbs').innerHTML = breadcrumb([{label: rec ? rec.id : 'Recall', route: R.recallTasks, query: {recall: rec ? rec.id : ''}}, {label: 'Dispose of the lot'}]);
      show('body', true);
      if (!rec || !canDispose) el('body').innerHTML = emptyBlock({title: 'This recall cannot be disposed of yet', text: 'Verify every location first, or it is already settled.', action: button({label: 'Open the recall', variant: 'secondary', route: R.recallTasks, query: {recall: rec ? rec.id : ''}})});
      else {
        const total = rec.tasks.reduce((n, t) => n + (t.observed || 0), 0);
        el('body').innerHTML = overviewCard({title: 'Disposal of the recalled lot', facts: [['Recall', `${rec.id} · ${rec.notice}`], ['Product / batch', `${rec.product} · ${rec.batch}`], ...rec.tasks.map(t => [t.location, `${t.observed} observed units to dispose`]),
          ['Total to dispose', `${total} ${total === 1 ? 'unit' : 'units'}`], ['What happens', 'One write-off request per location goes to a different approver. The units stay blocked until each disposal is recorded.']].map(([label, value]) => ({label, value}))}) +
          `<section class="form-card"><div class="form-field"><p class="field-label">How the lot is disposed of</p>${dropdown({id: 'dmethod', label: 'Disposal method', options: DISPOSAL_METHODS.map(m => ({value: m, label: m})), value: dmethod, param: 'dmethod', placeholder: 'Choose a method', fullWidth: true})}</div></section>`;
      }
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to the recall', variant: 'secondary', route: R.recallTasks, query: {recall: rec ? rec.id : ''}})}</div>` +
        button({label: 'Request disposal', variant: 'primary', route: R.recallDisposeSave, query: {recall: rec ? rec.id : '', dmethod, run: '1'}, disabled: !canDispose || !DISPOSAL_METHODS.includes(dmethod)});
      document.body.dataset.ready = 'true';
      return;
    }
    if (route === R.recallTasks) {
      // Without a recall in the address, the latest open one.
      const shown = rec || (params.get('recall') ? null : demo.recalls.find(x => x.status === 'open') || demo.recalls[0] || null);
      showTab(recallHtml(ctx, shown, params), '');
      if (params.get('toast') === 'recall' && rec) el('toast-slot').innerHTML = toast(`Lot ${rec.batch} blocked at ${placesOf(rec)}; checks assigned`);
      if (params.get('toast') === 'disposal' && rec) el('toast-slot').innerHTML = toast(rec.status === 'closed' ? `Recall ${rec.id} closed: nothing was left to dispose of` : `Disposal requested: ${rec.writeoffs.length} write-off ${rec.writeoffs.length === 1 ? 'request' : 'requests'} waiting for approval`);
      if (params.get('toast') === 'verified') el('toast-slot').innerHTML = toast(`${params.get('loc')} verified`);
      if (rec && rec.status === 'closed' && params.get('release') === '1') el('toast-slot').innerHTML = toast(`Recall ${rec.id} released; the lot is saleable again`);
      document.body.dataset.ready = 'true';
      return;
    }
    if (route === R.recallCheck) {
      el('page').className = 'form-page';
      const task = rec ? rec.tasks.find(t => t.location === params.get('loc')) : null;
      el('title').textContent = task ? `Verify ${task.location}` : 'Verify location';
      el('crumbs').innerHTML = breadcrumb([{label: 'Holds', route: R.home}, {label: task ? `Verify ${task.location}` : 'Verify location'}]);
      show('check-view', true);
      const obs = (params.get('obs') || '').trim();
      const obsOk = /^\d{1,5}$/.test(obs);
      el('check-facts').innerHTML = rec && task ? scanFact('Recall', rec.id) + scanFact('Assigned location', task.location) + scanFact('Product / batch', `${rec.product} · ${rec.batch}`) + scanFact('Condition', 'Batch blocked in place; no physical movement')
        + scanFact('Verified by', `${CURRENT_USER.name}, ${TODAY.label}`) + scanFact('Verification result', obsOk ? (Number(obs) === task.expected ? 'Matches the assigned physical quantity' : `Differs from the ${task.expected} expected: the difference is recorded`) : 'Shown when you enter the observed quantity') : '';
      setScanField(el('check-view'), 'obs', obs !== '' && !obsOk ? 'Enter the units you counted, zero or more.' : '');
      if (document.activeElement !== el('obs')) el('obs').value = obs;
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back', variant: 'secondary', route: R.recallTasks, query: {recall: rec ? rec.id : ''}})}</div>` +
        button({label: obsOk ? `Confirm ${obs} observed ${Number(obs) === 1 ? 'unit' : 'units'}` : 'Confirm observed units', variant: 'primary', route: R.recallCheck, query: {recall: rec ? rec.id : '', loc: task ? task.location : '', obs, save: '1'}, disabled: !obsOk || !rec || !task || task.observed !== null});
      document.body.dataset.ready = 'true';
      return;
    }
    if (v.saving === 'hold' && v.run && batch) {
      const n = Number(v.qty);
      if (WHOLE.test(v.qty) && n >= 1 && n <= available(batch) && v.reason.trim() && v.evidence.trim()) {
        demo.seq.hold += 1;
        const h = {id: holdId(demo.seq.hold), product: batch.product, batch: batch.code, location: batch.location, qty: n, reason: v.reason.trim(), evidence: v.evidence.trim(),
          by: CURRENT_USER.name, date: TODAY.label, status: 'active'};
        demo.holds = [h, ...demo.holds];
        batch.held = (batch.held || 0) + n;
        saveDemo(demo);
        goTo(R.holdSaved, {hold: h.id, toast: 'held'});
        return;
      }
    }
    if (v.saving && v.run) {
      const next = v.saving === 'hold' ? {route: R.holdSaved, toast: 'held'} : {route: R.recallTasks, toast: 'recall'};
      goTo(next.route, {toast: next.toast, qty: v.qty});
      return;
    }
    el('sub').textContent = `${d.company} · ${d.scope}`;
    const real = findHold(demo, params.get('hold') || '');
    if (real && route === R.released && real.status === 'active') {
      real.status = 'released';
      const rb = demo.stock.find(b => b.code === real.batch && b.location === real.location);
      if (rb) rb.held = Math.max(0, (rb.held || 0) - real.qty);
      real.releasedBy = CURRENT_USER.name; real.releasedOn = TODAY.label;
      saveDemo(demo);
    }
    const vals = {qty: v.qty || '4', reason: v.reason, evidence: v.evidence};
    const q = {...(bCode ? {batch: bCode} : {}), qty: v.qty, reason: v.reason, evidence: v.evidence};
    const isRecall = v.kind === 'recall';
    const qtyOk = isRecall || (WHOLE.test(v.qty) && Number(v.qty) >= 1 && Number(v.qty) <= d.holdDraft.maxQty);
    const reasonOk = v.reason.trim() !== '' && v.evidence.trim() !== '' && qtyOk;

    if (v.screen === 'home' || v.screen === 'queue') {
      showTab(listHtml(ctx, params));
    } else if (v.screen === 'hold-form' || v.screen === 'recall-form') {
      const F = isRecall ? d.recallDraft : d.holdDraft;
      let holdOk = false;
      el('page').className = 'form-page';
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.home}, {label: F.crumbs[1]}]);
      show(isRecall ? 'recall-view' : 'hold-view', true);
      show(isRecall ? 'hold-view' : 'recall-view', false);
      const ta = isRecall ? ['rreason', 'revidence'] : ['reason', 'evidence'];
      const r = el(ta[0]); const e = el(ta[1]);
      if (!isRecall) {
        const max = batch ? available(batch) : 0;
        const nq = Number(v.qty);
        const qOk = batch && WHOLE.test(v.qty) && nq >= 1 && nq <= max;
        holdOk = !!(qOk && v.reason.trim() && v.evidence.trim());
        const options = demo.stock.filter(b => available(b) > 0).map(b => ({value: keyOf(demo, b), label: `${b.product} · ${b.code} · ${b.location} · ${available(b)} available`}));
        el('hold-facts').innerHTML = scanFact('Hold reference', holdId(demo.seq.hold + 1) + ' (assigned when you save)') +
          `<div class="form-field"><p class="field-label">Product / batch</p>${dropdown({id: 'hold-batch', label: 'Product / batch', options, value: bCode, param: 'batch', placeholder: 'Choose a batch', fullWidth: true})}</div>` +
          scanFact('Location', batch ? batch.location : 'Shown when you choose a batch') + scanFact('Inspected by', `${CURRENT_USER.name} (you), ${TODAY.label}`) +
          scanFact('Stock effect', qOk ? `${batch.onHand} physical / ${max - nq} saleable after block` : 'Calculated when you enter the quantity');
        document.querySelector('label[for="qty"]').textContent = batch ? `Quantity to hold (of ${max} available)` : 'Quantity to hold';
        el('qty-help').textContent = batch ? `The units to block from sale, up to ${max}.` : 'Choose a batch first.'; el('qty-help').hidden = false;
        setScanField(el('hold-view'), 'qty', v.qty !== '' && batch && !qOk ? `Enter a whole number from 1 to ${max}.` : '');
        if (document.activeElement !== el('qty')) el('qty').value = v.qty;
      }
      if (document.activeElement !== r) r.value = v.reason;
      if (document.activeElement !== e) e.value = v.evidence;
      const dirty = v.reason !== '' || v.evidence !== '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, variant: 'secondary', route: R.home})}</div>` +
        (v.saving === 'recall' ? button({label: 'Recording…', variant: 'primary', disabled: true, busy: true})
          : button({label: F.review, variant: 'primary', route: isRecall ? R.recallReview : R.holdReview, query: isRecall ? {...q, run: '1'} : q, disabled: isRecall ? !reasonOk : !holdOk}));
    } else if (v.screen === 'hold-review') {
      const H = d.holdReview;
      el('page').className = 'form-page';
      el('title').textContent = H.title;
      el('crumbs').innerHTML = breadcrumb([{label: H.crumbs[0], route: R.home}, {label: H.crumbs[1]}]);
      show('body', true);
      const nq = Number(v.qty);
      const facts = batch ? [['Hold', holdId(demo.seq.hold + 1)], ['Product / batch', `${batch.product} · ${batch.code}`], ['Location / quantity', `${batch.location} · ${unitsText(nq)}`],
        ['Reason', v.reason], ['Evidence', v.evidence], ['Inspected by', `${CURRENT_USER.name}, ${TODAY.label}`],
        ['Physical / saleable now', `${batch.onHand} / ${available(batch)} units`], ['Physical / saleable after', `${batch.onHand} / ${available(batch) - nq} units`],
        ['Restriction', 'Selected units blocked from sale and transfer-to-sale; no physical move']] : H.facts.map(([l, x]) => [l, fill(x, vals)]);
      const reviewOk = batch ? WHOLE.test(v.qty) && nq >= 1 && nq <= available(batch) && !!v.reason.trim() && !!v.evidence.trim() : reasonOk;
      el('body').innerHTML = overviewCard({title: H.card, facts: facts.map(([label, value]) => ({label, value}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: H.back, variant: 'secondary', route: R.holdDraft, query: q})}</div>` +
        (v.saving === 'hold' ? button({label: H.saving, variant: 'primary', disabled: true, busy: true})
          : button({label: H.primary, variant: 'primary', route: R.holdSave, query: {...q, run: '1'}, disabled: !reviewOk}));
    } else if (v.screen === 'hold-saved') {
      showTab(listHtml(ctx, params));
      if (v.toast && real) el('toast-slot').innerHTML = toast(`${unitsText(real.qty)} held in ${real.location} (${real.id}).`);
    } else if (v.screen === 'tasks') {
      showTab(recallHtml(ctx, demo.recalls.find(x => x.status === 'open') || null, params), '');
    } else if (v.screen === 'record' && ['holdRecord', 'released'].includes(v.recordKey)) {
      // The hold's own page. Without one in the address, the latest of that kind.
      const wanted = v.recordKey === 'released' ? 'released' : 'active';
      const shown = real || (params.get('hold') ? null : demo.holds.find(h => h.status === wanted) || null);
      showTab(holdHtml(ctx, shown, params), '');
      if (v.recordKey === 'released' && real) el('toast-slot').innerHTML = toast(`${real.id} released: ${unitsText(real.qty)} can be sold again.`);
    } else if (v.screen === 'record' || v.screen === 'guard' || v.screen === 'confirm' || v.screen === 'check') {
      const key = v.recordKey;
      const confirm = real && key === 'releaseConfirm';
      const rec = confirm ? {...d[key], title: `Release ${real.id}`, crumbs: [d[key].crumbs[0], real.id],
        facts: [['Hold', real.id], ['Product / batch', `${real.product} · ${real.batch}`], ['Quantity to release', unitsText(real.qty)], ['Recorded reason', real.reason], ['Released by', `${CURRENT_USER.name}, ${TODAY.label}`], ['Effect', `${unitsText(real.qty)} return to saleable stock; physical stock does not change`]]} : d[key];
      el('page').className = 'form-page';
      el('title').textContent = rec.title;
      el('crumbs').innerHTML = breadcrumb([{label: confirm ? real.id : rec.crumbs[0], route: confirm ? R.holdRecord : R.home, query: confirm ? {hold: real.id} : undefined}, {label: confirm ? 'Release' : rec.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: rec.card, text: rec.intro || '', facts: rec.facts.map(([l, x]) => ({label: l, value: fill(x, vals)}))});
      const back = confirm ? R.holdRecord : ({holdGuard: R.holdRecord, releaseConfirm: R.home, recallCheck: R.recallTasks}[key] || R.home);
      let footer = `<div class="btn-row">${button({label: rec.back, variant: 'secondary', route: back, query: confirm ? {hold: real.id} : undefined})}</div>`;
      if (rec.primary) {
        const next = key === 'holdGuard' ? R.holdRecord : key === 'releaseConfirm' ? R.released : key === 'recallCheck' ? R.recallTasks : null;
        footer += next ? button({label: rec.primary, variant: 'primary', route: next, query: confirm ? {hold: real.id} : undefined}) : button({label: rec.primary, variant: 'primary', disabled: true, title: rec.reason || ''});
      }
      el('footer').innerHTML = footer;
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.home, render});
