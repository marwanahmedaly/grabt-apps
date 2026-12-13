// Stock counts: flow 38 (Inventory), states f38.*. Real experience (owner, 25 Nov 2026): a count is created by choosing its type and place; it
// takes a snapshot of the stock lines there (the expected quantities stay hidden while counting: the count is blind); each line is counted
// in full cases (12 units) and loose units (0 to 11); a counted line can be recounted; when every line is counted the variance is reviewed
// and the count is posted, which sets the stock to what was counted (changes since the snapshot are kept). Submitting a line changes no
// stock; only posting does. A count can be cancelled with a reason while it is open. Saved counts show in the list, the record and the
// Inventory badge. Writes happen when a saving or decision screen renders and are guarded by the count's status.
// The Counts tab and a count's page follow the design system: the open counts, with the next step on each line, then the finished ones; a
// name opens the count, with its facts and one table of its lines.
import {deciderOf, switchLabel} from '../../components/deciders.js';
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, breadcrumb, toast, dialog, emptyBlock, dropdown} from '../../components/ui.js';
import {saveDemo, CURRENT_USER, TODAY, LOCATIONS, UNITS_PER_CASE} from '../../components/demo-data.js';
import {overviewCard} from '../../components/record.js';
import {loadInventory, inventoryHead, tabsFor, filterBar, optionsOf, shownRows, pagedTable, noMatch, wide, moreMenu, nameCell, stockName, textCell, numCell, statusCell, actCell, dayKey,
  recordHead, recordPage, factsPanel, part, showTab} from '../../components/inventory-parts.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFact, setScanField} from '../../components/scan-form.js';
import {statusIcon} from '../../components/icons.js';
import {hereName} from '../../components/place.js';
import {seesCost} from '../../components/access.js';


const R = {
  home: 'f38.count-home', draft: 'f38.count-draft', ready: 'f38.count-ready', review: 'f38.count-review', saving: 'f38.count-saving',
  submitted: 'f38.count-submitted', cycle: 'f38.count-cycle', dup: 'f38.count-duplicate', discard: 'f38.count-discard', full: 'f38.full-start',
  fullSaved: 'f38.full-cold-saved', fullReview: 'f38.full-count-review', homeFull: 'f38.count-home-full', create: 'f38.create-count-start',
  done: 'f38.record-done', open: 'f38.count-open-cycle', cancel: 'f38.cancel-count', cancelled: 'f38.count-cancelled',
  apSave: 'f38.count-approval-saving', approve: 'f38.count-approval',
};
const COUNT_LIMIT = 10; // a count whose net difference is SAR 10 or more is posted only after a different person approves it
const RECORD = new Set([R.cycle, R.open, R.submitted, R.full, R.fullSaved]);
const ENTRY = new Set([R.draft, R.ready, R.discard, 'f38.count-negative', 'f38.count-missing', 'f38.count-save-error']);
const WHOLE = /^\d{1,4}$/;
const units = n => `${n} ${Math.abs(n) === 1 ? 'unit' : 'units'}`;
const signed = n => (n > 0 ? '+' : '') + n;
const money = x => `${x < 0 ? '-' : ''}SAR ${Math.abs(x).toFixed(2)}`;
const idOf = n => 'CNT-' + String(n).padStart(3, '0');
const STATUS = {open: ['neutral', 'Counting'], ready: ['warning', 'To review'], posted: ['success', 'Done'], approval: ['warning', 'To approve'], cancelled: ['neutral', 'Cancelled']};
const statusOf = c => (c.status === 'open' && c.lines.length && c.lines.every(l => l.counted !== null) ? 'ready' : c.status);
const lineKey = b => `${b.code}@${b.location}`;
const countedOf = c => c.lines.filter(l => l.counted !== null).length;
const lineCount = n => `${n} ${n === 1 ? 'line' : 'lines'}`;
const differenceOf = c => c.lines.reduce((n, l) => n + (l.counted === null ? 0 : (l.counted - l.expected) * (Number(l.cost) || 0)), 0);
// The value of a difference is cost information; a role without it reads the units.
const worth = v => (seesCost() ? ` · ${money(v)}` : '');
function differenceText(c) {
  if (seesCost()) return money(differenceOf(c));
  const n = c.lines.reduce((sum, l) => sum + (l.counted === null ? 0 : l.counted - l.expected), 0);
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} ${Math.abs(n) === 1 ? 'unit' : 'units'}`;
}
const FINISHED = ['posted', 'cancelled'];
const routeOf = c => (c.status === 'posted' ? R.done : c.status === 'cancelled' ? R.cancelled : c.status === 'approval' ? R.approve : R.cycle);

// The Counts tab: the open counts, the latest first, then the posted and cancelled ones.
function listHtml(ctx, params) {
  const {demo} = ctx;
  const q = params.get('q') || '', status = params.get('status') || 'all', type = params.get('type') || 'all';
  const row = (c, cells) => ({text: `${c.id} ${c.type} ${c.where} ${c.lines.map(l => `${l.product} ${l.code}`).join(' ')}`, f: {status: STATUS[statusOf(c)][1], type: c.type}, cells});
  const name = c => nameCell({title: c.id, sub: c.type, route: routeOf(c), query: {count: c.id}});
  const open = demo.counts.filter(c => !FINISHED.includes(c.status)).sort((a, b) => dayKey(b.createdOn) - dayKey(a.createdOn)).map(c => {
    const st = statusOf(c);
    const next = st === 'approval' ? (deciderOf('count.decide', c.submittedBy || c.createdBy).by ? ['Decide', 'check', R.approve] : ['Open', 'file', R.approve]) : st === 'ready' ? ['Review', 'file', R.fullReview] : ['Count', 'pencil', R.cycle];
    return row(c, [name(c), textCell(c.where), numCell(`${countedOf(c)} of ${c.lines.length}`), textCell(c.createdOn), textCell(c.createdBy), statusCell(STATUS[st]),
      actCell({label: next[0], route: next[2], query: {count: c.id}, aria: `${next[0]} ${c.id}`, lead: next[1]})]);
  });
  const finished = demo.counts.filter(c => FINISHED.includes(c.status)).sort((a, b) => dayKey(b.postedOn || b.closedOn) - dayKey(a.postedOn || a.closedOn)).map(c => row(c, [
    name(c), textCell(c.where), numCell(c.status === 'posted' ? differenceText(c) : '—'), textCell(c.postedOn || c.closedOn || ''), textCell(c.postedBy || c.createdBy), statusCell(STATUS[c.status]),
  ]));
  const pick = {q, picked: {status, type}}, filtered = !!q || status !== 'all' || type !== 'all';
  return inventoryHead() + tabsFor('counts') +
    filterBar({q, search: 'Search count, place or product', filters: [
      {id: 'status', label: 'Status', value: status, options: optionsOf('All statuses', [...new Set(Object.values(STATUS).map(s => s[1]))])},
      {id: 'type', label: 'Type', value: type, options: optionsOf('All types', ['Cycle count', 'Full count'])}]}) +
    wide('open', 'Open counts', 'Stock changes only when a count is posted.', pagedTable({label: 'Open counts', rows: shownRows(open, pick), page: params.get('page'), noun: ['count', 'counts'],
      cols: [['Count', 'minmax(0,1.4fr)'], ['Where', 'minmax(0,1.2fr)'], ['Counted', 'minmax(0,0.8fr)'], ['Started', 'minmax(0,1fr)'], ['By', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']],
      empty: filtered ? noMatch(R.home) : {title: 'No open counts', text: 'Start a count to check what is really there.', lead: 'checkCircle', action: button({label: 'Start a stock count', variant: 'secondary', route: R.create, query: {type: '', loc: ''}})}})) +
    wide('finished', 'Finished', '', pagedTable({label: 'Finished counts', rows: shownRows(finished, pick), page: params.get('fp'), param: 'fp', noun: ['count', 'counts'],
      cols: [['Count', 'minmax(0,1.4fr)'], ['Where', 'minmax(0,1.2fr)'], ['Difference', 'minmax(0,1fr)'], ['Closed on', 'minmax(0,1fr)'], ['By', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,1fr)']],
      empty: filtered ? noMatch(R.home) : {title: 'Nothing finished yet', text: 'A posted or cancelled count shows here.', lead: 'history'}}));
}

const backToCounts = {label: 'Counts', route: R.home};
const missingCount = () => recordPage(recordHead({back: backToCounts, title: 'Count not found'}), emptyBlock({title: 'Count not found', text: 'Open a count from the list.', action: button({label: 'Back to Counts', variant: 'secondary', route: R.home}), lead: 'check'}));

// One count: while it is open its lines are counted here (the expected quantities stay hidden); once finished, it shows what was found.
function recordHtml(ctx, c, params) {
  if (!c) return missingCount();
  const st = statusOf(c), finished = FINISHED.includes(c.status);
  const enter = l => ({count: c.id, line: l.key, cases: l.counted === null ? '' : String(l.cases ?? ''), loose: l.counted === null ? '' : String(l.loose ?? '')});
  const product = l => stockName(ctx, {product: l.product, sub: `Batch ${l.code}`});
  const difference = l => (l.counted === null ? '—' : l.counted === l.expected ? '0' : `${l.counted > l.expected ? '+' : '−'}${Math.abs(l.counted - l.expected)}`);
  const rows = c.lines.map(l => ({cells: finished
    ? [product(l), textCell(l.location), numCell(String(l.expected)), numCell(l.counted === null ? '—' : String(l.counted)), numCell(difference(l))]
    : [product(l), textCell(l.location), numCell(l.counted === null ? '—' : String(l.counted), l.counted === null || l.cases === undefined ? '' : `${l.cases} cases + ${l.loose}`),
      actCell({label: l.counted === null ? 'Count' : 'Recount', route: R.draft, query: enter(l), aria: `${l.counted === null ? 'Count' : 'Recount'} ${l.product}, batch ${l.code}`, lead: 'pencil'})]}));
  const cols = finished
    ? [['Product', 'minmax(0,2.2fr)'], ['Location', 'minmax(0,1.2fr)'], ['Expected', 'minmax(0,0.8fr)'], ['Counted', 'minmax(0,0.8fr)'], ['Difference', 'minmax(0,0.8fr)']]
    : [['Product', 'minmax(0,2.2fr)'], ['Location', 'minmax(0,1.2fr)'], ['Counted', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']];
  const facts = [['Where', c.where], ['Lines counted', `${countedOf(c)} of ${c.lines.length}`], ['Started', `${c.createdBy}, ${c.createdOn}`],
    c.returnedBy && !finished ? ['Returned for a recount', [c.returnedBy, c.returnedOn, c.returnNote].filter(Boolean).join(', ')] : null,
    c.status === 'posted' ? ['Posted', `${c.postedBy}, ${c.postedOn}`] : null,
    c.approvedBy ? ['Approved by', [c.approvedBy, c.approvedOn].filter(Boolean).join(', ')] : null,
    c.status === 'posted' ? ['Net difference', differenceText(c)] : null,
    c.status === 'cancelled' ? ['Cancelled on', c.closedOn] : null,
    c.status === 'cancelled' ? ['Reason', c.cancelReason] : null,
    ['Stock effect', c.status === 'posted' ? 'Stock was set to what was counted' : c.status === 'cancelled' ? 'Nothing changed' : 'None until the count is posted']].filter(Boolean);
  return recordPage(
    recordHead({back: backToCounts, title: c.id, state: STATUS[st], line: `${c.type} · ${c.where}`,
      mainHtml: st === 'ready' ? button({label: 'Review count', variant: 'primary', route: R.fullReview, query: {count: c.id}}) : '',
      menuHtml: c.status === 'open' ? moreMenu('record-more', `Actions for count ${c.id}`, [{label: 'Cancel count', icon: 'x', danger: true, route: R.cancel, query: {count: c.id, creason: ''}}]) : ''}),
    part('count', 'This count', finished ? 'What was found.' : 'The expected quantities stay hidden until you review it.', factsPanel(facts)),
    wide('lines', 'Lines', '', pagedTable({label: 'Lines of the count', cols, rows, page: params.get('page'), noun: ['line', 'lines'], empty: {title: 'No lines', text: 'There was no stock to count here.', lead: 'box'}})));
}

let builtFor = null;
function buildShell(d, route, crumb, actor = null) {
  const form = `<div id="form-view" class="stack page-stack"><section class="form-card"><h2 class="card-title">Count details</h2><div class="form-grid">` +
    '<div id="entry-top" class="contents"></div>' +
    `<div class="form-field" id="cases-field"><label for="cases">Full cases</label><input class="input" id="cases" data-param="cases" data-commit inputmode="numeric" autocomplete="off">` +
    `<span class="field-icon">${statusIcon('warning')}</span><p class="field-help" id="cases-help">${UNITS_PER_CASE} units per case</p><p class="field-error" id="cases-error" hidden></p></div>` +
    `<div class="form-field" id="loose-field"><label for="loose">Loose units</label><input class="input" id="loose" data-param="loose" data-commit inputmode="numeric" autocomplete="off">` +
    `<span class="field-icon">${statusIcon('warning')}</span><p class="field-help" id="loose-help">${esc(d.entry.looseHint)}</p><p class="field-error" id="loose-error" hidden></p></div>` +
    '<div id="entry-bottom" class="contents"></div>' +
    `</div><div id="banner"></div></section></div>`;
  const create = `<div id="create-view" class="stack page-stack"><section class="form-card"><h2 class="card-title">${esc(d.create.card)}</h2><div id="create-body" class="form-grid"></div></section></div>`;
  const cancel = `<div id="cancel-view" class="stack page-stack"><section class="form-card"><h2 class="card-title">Cancel count</h2><div id="cancel-facts" class="form-grid"></div>` +
    `<div class="form-field"><label for="creason">Reason for cancelling</label><textarea class="input" id="creason" data-param="creason" rows="3" autocomplete="off"></textarea></div></section></div>`;
  const content = `<div class="form-page" id="page"><div id="crumbs"></div><div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack"><div id="body" class="stack page-stack"></div>${form}${create}${cancel}</div>` +
    `<div class="form-footer" id="footer"></div><div id="dialog-slot"></div></div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb, user: actor ? actor.role : d.user, ...(actor ? {who: actor.name} : {}), content, demoBadge: false});
  bindShell();
}

function render({route, found, params}) {
  return Promise.all([loadJson('stock-counts.json'), loadInventory()]).then(([d, ctx]) => {
    const {demo} = ctx;
    const isCreate = route === R.create;
    const crumb = isCreate ? d.createCrumb : d.crumb;
    // A stand-in who decides (prototype help) is shown as the person signed in.
    const waiting = route === R.approve && params.get('as') === 'approver' ? demo.counts.find(x => x.id === params.get('count')) : null;
    const standingIn = waiting ? deciderOf('count.decide', waiting.submittedBy || waiting.createdBy, true).by : null;
    const key = `${crumb}|${standingIn ? standingIn.name : ''}`;
    if (builtFor !== key) { buildShell(d, route, crumb, standingIn); builtFor = key; }
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    for (const id of ['body', 'form-view', 'create-view', 'cancel-view']) show(id, false);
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

    const c = demo.counts.find(x => x.id === params.get('count')) || null;
    const line = c ? c.lines.find(l => l.key === params.get('line')) || null : null;
    const crumbs = (name, back = R.home) => { el('crumbs').innerHTML = breadcrumb([{label: 'Counts', route: back}, {label: name}]); };
    const sub = `${d.company} · ${hereName()}`;
    // The entry fields, read from the URL only: nothing is pre-filled by the page.
    const E = d.entry;
    const cases = (params.get('cases') || '').trim();
    const loose = (params.get('loose') || '').trim();
    const casesOk = WHOLE.test(cases);
    const looseOk = loose === '' || (WHOLE.test(loose) && Number(loose) <= UNITS_PER_CASE - 1);
    const calc = casesOk && looseOk ? Number(cases) * UNITS_PER_CASE + Number(loose || 0) : null;
    const q = {count: c ? c.id : '', line: line ? line.key : '', cases, loose: loose || (cases !== '' ? '0' : '')};

    // ---- writes (guarded by status) ----
    if (route === R.saving && params.get('run') === '1') {
      if (c && line && c.status === 'open' && calc !== null) {
        Object.assign(line, {cases: Number(cases), loose: Number(loose || 0), counted: calc, countedBy: CURRENT_USER.name, countedOn: TODAY.label});
        saveDemo(demo);
        goTo(R.submitted, {count: c.id, toast: 'saved', name: `${line.product} · ${line.code}`, calc: String(calc)});
      } else goTo(R.draft, q);
      return;
    }
    if (isCreate && params.get('make') === '1') {
      const type = params.get('type');
      const loc = params.get('loc');
      const at = Number(params.get('n'));
      if (at !== demo.seq.count + 1) { goTo(R.cycle, {count: idOf(at)}); return; }
      const pool = demo.stock.filter(b => b.onHand > 0 && (type === 'full' || b.location === loc));
      if ((type === 'cycle' && !loc) || !['cycle', 'full'].includes(type) || !pool.length) { goTo(R.create, {type: type || '', loc: loc || ''}); return; }
      demo.seq.count += 1;
      demo.counts = [{id: idOf(demo.seq.count), type: type === 'full' ? 'Full count' : 'Cycle count', where: type === 'full' ? 'All locations' : loc, status: 'open', createdBy: CURRENT_USER.name, createdOn: TODAY.label,
        lines: pool.map(b => ({key: lineKey(b), product: b.product, code: b.code, location: b.location, expected: b.onHand, counted: null, cost: b.cost || '2.50'}))}, ...demo.counts];
      saveDemo(demo);
      goTo(R.cycle, {count: idOf(demo.seq.count), toast: 'created'});
      return;
    }
    let postedNow = false;
    const asStand = params.get('as') === 'approver';
    const choosing = route === R.approve && c ? deciderOf('count.decide', c.submittedBy || c.createdBy, asStand) : null;
    const diffOf = x => ({units: x.lines.reduce((n, l) => n + (l.counted === null ? 0 : l.counted - l.expected), 0), value: x.lines.reduce((n, l) => n + (l.counted === null ? 0 : (l.counted - l.expected) * (Number(l.cost) || 0)), 0),
      any: x.lines.some(l => l.counted !== null && l.counted !== l.expected)});
    const needsApproval = x => { const t = diffOf(x); return t.any && Math.abs(t.value) >= COUNT_LIMIT; };
    const applyCount = (by, extra = {}) => {
      for (const l of c.lines) {
        const s = demo.stock.find(b => lineKey(b) === l.key);
        const delta = l.counted - l.expected;
        if (s && delta !== 0) { s.onHand = Math.max(0, s.onHand + delta); s.held = Math.min(s.held || 0, s.onHand); }
      }
      demo.stock = demo.stock.filter(b => b.onHand > 0);
      Object.assign(c, {status: 'posted', postedBy: by, postedOn: TODAY.label, ...extra});
      saveDemo(demo);
      postedNow = true;
    };
    if (route === R.done && params.get('post') === '1' && c && c.status === 'open' && c.lines.every(l => l.counted !== null) && !needsApproval(c)) applyCount(CURRENT_USER.name);
    // A count with a large difference goes to a different person first; approving posts it, returning it reopens the count for a recount.
    if (route === R.apSave && params.get('run') === '1' && c && c.status === 'open' && c.lines.every(l => l.counted !== null) && needsApproval(c)) {
      Object.assign(c, {status: 'approval', submittedBy: CURRENT_USER.name, submittedOn: TODAY.label});
      saveDemo(demo);
      goTo(R.approve, {count: c.id, toast: 'submitted'});
      return;
    }
    const decision = params.get('decision');
    if (route === R.approve && choosing && choosing.by && c.status === 'approval' && ['approved', 'returned'].includes(decision)) {
      if (decision === 'approved') applyCount(c.submittedBy, {approvedBy: choosing.by.name, approvedOn: TODAY.label});
      else { Object.assign(c, {status: 'open', returnedBy: choosing.by.name, returnedOn: TODAY.label, returnNote: (params.get('note') || '').trim()}); saveDemo(demo); }
    }
    if (route === R.cancelled && params.get('run') === '1' && c && c.status === 'open') {
      Object.assign(c, {status: 'cancelled', cancelReason: (params.get('creason') || '').trim(), closedOn: TODAY.label});
      saveDemo(demo);
    }

    const variance = l => l.counted - l.expected;
    const totals = x => ({units: x.lines.reduce((n, l) => n + (l.counted === null ? 0 : variance(l)), 0), value: x.lines.reduce((n, l) => n + (l.counted === null ? 0 : variance(l) * (Number(l.cost) || 0)), 0)});

    // ---- the list ----
    if (route === R.home || route === R.homeFull) {
      showTab(listHtml(ctx, params));

    // ---- create a count ----
    } else if (isCreate) {
      el('title').textContent = d.create.title;
      crumbs('Create stock count');
      show('create-view', true);
      const type = params.get('type') || '';
      const loc = params.get('loc') || '';
      const locOptions = LOCATIONS.filter(l => demo.stock.some(b => b.location === l && b.onHand > 0)).map(l => ({value: l, label: `${l} · ${demo.stock.filter(b => b.location === l && b.onHand > 0).length === 1 ? '1 line' : demo.stock.filter(b => b.location === l && b.onHand > 0).length + ' lines'}`}));
      const pool = demo.stock.filter(b => b.onHand > 0 && (type === 'full' || (type === 'cycle' && b.location === loc)));
      const nextId = idOf(demo.seq.count + 1);
      el('create-body').innerHTML = scanFact('Count reference', `${nextId} (assigned when you create it)`) +
        `<div class="form-field"><p class="field-label">${esc(d.create.type)}</p>${dropdown({id: 'type', label: d.create.type, param: 'type', value: type, options: [{value: 'cycle', label: 'Cycle count (one location)'}, {value: 'full', label: 'Full count (every location)'}], placeholder: d.create.typePlaceholder, fullWidth: true})}</div>` +
        (type === 'cycle' ? `<div class="form-field"><p class="field-label">Location to count</p>${dropdown({id: 'loc', label: 'Location to count', param: 'loc', value: loc, options: locOptions, placeholder: 'Choose a location', fullWidth: true})}</div>` : '') +
        scanFact('Lines to count', pool.length ? `${pool.length} stock ${pool.length === 1 ? 'line' : 'lines'}, ${units(pool.reduce((n, b) => n + b.onHand, 0))} in the system (hidden while counting)` : 'Choose a type' + (type === 'cycle' ? ' and a location' : ' first')) +
        scanFact('Assigned to', CURRENT_USER.name) + scanFact('Stock snapshot', `Captured when you create the count, ${TODAY.label}`) + scanFact('Stock changes', d.create.changesValue);
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Cancel', variant: 'secondary', route: R.home})}</div>` +
        button({label: 'Create count', variant: 'primary', route: R.create, query: {type, loc, make: '1', n: String(demo.seq.count + 1)}, disabled: !pool.length});

    // ---- a count (open): its lines ----
    } else if (RECORD.has(route)) {
      showTab(recordHtml(ctx, c, params), '');
      if (c && route === R.submitted && params.get('toast')) el('toast-slot').innerHTML = toast(`${params.get('name')} counted: ${units(Number(params.get('calc')))}`);
      if (c && params.get('toast') === 'created') el('toast-slot').innerHTML = toast(`Count ${c.id} created with ${lineCount(c.lines.length)} to count`);

    // ---- the count entry ----
    } else if (ENTRY.has(route)) {
      el('title').textContent = E.title;
      crumbs('Record physical count', R.home);
      show('form-view', true);
      const root = el('form-view');
      const s = line ? demo.stock.find(b => lineKey(b) === line.key) : null;
      el('entry-top').innerHTML = scanFact('Count reference', c ? c.id : 'No count chosen') + scanFact('Product / batch', line ? `${line.product} · ${line.code}` : 'Open a count line first') +
        scanFact('Count location', line ? line.location : '') + scanFact('Movement cutoff', c ? `Snapshot of ${c.createdOn}` : '');
      el('entry-bottom').innerHTML = scanFact('Calculated count', calc === null ? E.calcNone : `${Number(cases)} × ${UNITS_PER_CASE} + ${Number(loose || 0)} = ${units(calc)}`) + scanFact('Expiry', s && s.expiry ? s.expiry : 'Not recorded');
      let casesErr = '';
      let looseErr = '';
      if ((route === 'f38.count-missing' && cases === '') || (cases !== '' && !casesOk)) casesErr = E.casesError;
      if (loose !== '' && !looseOk) looseErr = E.looseError;
      setScanField(root, 'cases', casesErr);
      setScanField(root, 'loose', looseErr);
      if (document.activeElement !== el('cases')) el('cases').value = cases;
      if (document.activeElement !== el('loose')) el('loose').value = loose;
      el('loose').placeholder = '0';
      el('banner').innerHTML = route === 'f38.count-save-error' ? `<div class="notice-outline is-in-card" role="alert" tabindex="-1">${esc(E.errorBanner)}</div>` : '';
      const dirty = cases !== '' || loose !== '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Cancel', variant: 'secondary', route: dirty ? R.discard : (c ? R.cycle : R.home), query: dirty ? q : {count: c ? c.id : ''}})}</div>` +
        (route === 'f38.count-save-error' ? button({label: E.retry, variant: 'primary', route: R.review, query: q}) : button({label: 'Review count', variant: 'primary', route: R.review, query: q, disabled: calc === null || !line || !c || c.status !== 'open'}));
      if (route === R.discard) {
        const x = d.discard;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, variant: 'secondary', route: R.draft, query: q}) + button({label: x.discard, variant: 'danger', route: R.cycle, query: {count: c ? c.id : ''}})});
        openDialogById('discard-dialog');
      }

    // ---- review one counted line ----
    } else if (route === R.review || route === R.saving) {
      el('title').textContent = 'Review count entry';
      crumbs('Review count entry');
      show('body', true);
      const done = c ? c.lines.filter(l => l.counted !== null && l !== line).length + 1 : 0;
      el('body').innerHTML = overviewCard({title: 'Count entry', facts: c && line && calc !== null ? [['Count', c.id], ['Product / batch', `${line.product} · ${line.code}`], ['Location', line.location], ['Cases / loose units', `${cases} / ${loose || '0'}`],
        ['Calculated count', units(calc)], ['Lines counted after this', `${done} of ${c.lines.length}`], ['Stock effect', 'No stock change until the whole count is posted']].map(([label, value]) => ({label, value})) : [{label: 'Entry', value: 'The cases or loose units are missing. Go back to the entry.'}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to entry', variant: 'secondary', route: R.ready, query: q})}</div>` + button({label: 'Save count entry', variant: 'primary', route: R.saving, query: {...q, run: '1'}, disabled: !(c && line && calc !== null)});

    // ---- the whole-count review and the posted record ----
    } else if (route === R.fullReview) {
      el('title').textContent = 'Review count variance';
      crumbs('Review count variance', R.home);
      show('body', true);
      if (!c) { el('body').innerHTML = emptyBlock({title: 'No count selected', text: 'Open a count from the list.'}); } else {
        const t = totals(c);
        el('body').innerHTML = overviewCard({title: `${c.id} · expected against counted`, facts: [...c.lines.map(l => ({label: `${l.product} · ${l.code} (${l.location})`, value: l.counted === null ? 'Not counted' : `Expected ${l.expected} · Counted ${l.counted} · ${variance(l) === 0 ? 'No difference' : signed(variance(l)) + ' units'}`})),
          {label: 'Net variance', value: `${signed(t.units)} units${worth(t.value)}`}, {label: 'Stock effect', value: 'Posting sets each line to what was counted; changes since the snapshot are kept'},
          ...(needsApproval(c) ? [{label: 'Approval', value: seesCost() ? `The net difference is ${money(t.value)}. From SAR ${COUNT_LIMIT} a different authorized employee approves before it posts` : 'The difference is above the approval limit, so a different authorized employee approves before it posts'}] : [])]});
        el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to count', variant: 'secondary', route: R.cycle, query: {count: c.id}})}</div>` + (needsApproval(c) ? button({label: 'Submit for approval', variant: 'primary', route: R.apSave, query: {count: c.id, run: '1'}, disabled: c.status !== 'open' || c.lines.some(l => l.counted === null)})
          : button({label: 'Post count', variant: 'primary', route: R.done, query: {count: c.id, post: '1'}, disabled: c.status !== 'open' || c.lines.some(l => l.counted === null)}));
      }
    } else if (route === R.approve) {
      el('title').textContent = c ? `${c.id} · ${c.status === 'approval' ? 'To approve' : c.status === 'posted' ? 'Done' : 'Returned for a recount'}` : 'Count not found';
      crumbs(c ? `${c.id} · Approval` : 'Count not found');
      show('body', true);
      if (!c) { el('body').innerHTML = emptyBlock({title: 'No count selected', text: 'Open a count from the list.'}); } else {
        const t = totals(c);
        const note = params.get('note') || '';
        const open = c.status === 'approval';
        const deciding = open ? choosing.by : null, as = asStand ? {as: 'approver'} : {};
        el('body').innerHTML = overviewCard({title: open ? 'Approve or return this count' : 'Count record', facts: [['Count', `${c.id} · ${c.type}`], ['Where', c.where], ['Submitted', `${c.submittedBy || c.createdBy}, ${c.submittedOn || c.createdOn}`],
          ...c.lines.map(l => [`${l.product} · ${l.code} (${l.location})`, `Expected ${l.expected} · Counted ${l.counted} · ${variance(l) === 0 ? 'No difference' : signed(variance(l)) + ' units'}`]),
          ['Net difference', `${signed(t.units)} units${worth(t.value)}`], ...(c.returnedBy ? [['Returned for recount', `${c.returnedBy}, ${c.returnedOn}${c.returnNote ? ' · ' + c.returnNote : ''}`]] : []),
          ['Stock effect', open ? 'None until approved' : c.status === 'posted' ? `Posted by ${c.postedBy}, approved by ${c.approvedBy}` : 'None: recount the lines']].map(([label, value]) => ({label, value}))}) +
          (deciding ? `<section class="form-card"><div class="form-field"><label for="apnote">Note for the counter (needed to return the count)</label><textarea class="input" id="apnote" data-param="note" rows="3" autocomplete="off">${esc(note)}</textarea></div></section>` : '');
        const back = button({label: 'Back to counts', variant: 'secondary', route: R.home});
        if (deciding) el('footer').innerHTML = `<div class="btn-row">${back}${button({label: 'Return for recount', variant: 'secondary', route: R.approve, query: {count: c.id, ...as, decision: 'returned', note}, disabled: note.trim() === ''})}</div>` + button({label: 'Approve and post', variant: 'primary', route: R.approve, query: {count: c.id, ...as, decision: 'approved'}});
        else if (open) el('footer').innerHTML = `<div class="btn-row">${back}</div>` + (choosing.standIn ? button({label: switchLabel(choosing.standIn), variant: 'secondary', route: R.approve, query: {count: c.id, as: 'approver'}}) : '');
        else el('footer').innerHTML = `<div class="btn-row">${back}${c.status === 'open' ? button({label: 'Recount', variant: 'primary', route: R.cycle, query: {count: c.id}}) : ''}</div>`;
        if (params.get('toast') === 'submitted') el('toast-slot').innerHTML = toast(`Count ${c.id} submitted: a different person approves it before it posts`);
        if (postedNow) el('toast-slot').innerHTML = toast(`Count ${c.id} approved and posted; stock now matches what was counted`);
        if (decision === 'returned' && c.status === 'open') el('toast-slot').innerHTML = toast(`Count ${c.id} returned for a recount`);
      }
    } else if (route === R.done || route === R.cancelled) {
      showTab(recordHtml(ctx, c, params), '');
      if (c && postedNow) el('toast-slot').innerHTML = toast(`Count ${c.id} posted; stock now matches what was counted`);

    // ---- cancel a count ----
    } else if (route === R.cancel) {
      el('title').textContent = c ? `Cancel count ${c.id}` : 'Cancel count';
      crumbs('Cancel count');
      show('cancel-view', true);
      el('cancel-facts').innerHTML = c ? scanFact('Count', `${c.id} · ${c.type}`) + scanFact('Where', c.where) + scanFact('Lines counted', `${c.lines.filter(l => l.counted !== null).length} of ${c.lines.length}`) : '';
      const cr = params.get('creason') || '';
      if (document.activeElement !== el('creason')) el('creason').value = cr;
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Keep count', variant: 'secondary', route: R.cycle, query: {count: c ? c.id : ''}})}</div>` +
        button({label: 'Cancel count', variant: 'primary', route: R.cancelled, query: {count: c ? c.id : '', creason: cr, run: '1'}, disabled: !c || c.status !== 'open' || cr.trim() === ''});

    // ---- a line that is already counted ----
    } else if (route === R.dup) {
      el('title').textContent = d.duplicate.title;
      crumbs('Already counted');
      show('body', true);
      el('body').innerHTML = overviewCard({title: 'This line was already counted', facts: c && line ? [['Count', c.id], ['Product / batch', `${line.product} · ${line.code}`], ['Counted', line.counted === null ? 'Not yet' : units(line.counted)], ['Rule', 'A product is counted once per count. Recount it to replace the entry.']].map(([label, value]) => ({label, value}))
        : [{label: 'Count', value: 'Open a count line first'}]});
      el('footer').innerHTML = `<div class="btn-row">${button({label: 'Back to count', variant: 'secondary', route: R.cycle, query: {count: c ? c.id : ''}})}</div>` +
        (c && line ? button({label: 'Recount', variant: 'primary', route: R.draft, query: {count: c.id, line: line.key, cases: line.counted === null ? '' : String(line.cases), loose: line.counted === null ? '' : String(line.loose)}}) : '');
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.home, render});
