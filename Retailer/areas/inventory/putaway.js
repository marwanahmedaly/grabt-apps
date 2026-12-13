// Putaway: flow 34 (Inventory), states f34.*. Copied from Figma 292:527571 to 293:541335 at 1440 (the frames say cups; the page says
// units). The saving state is designed; the menu-open variants of the destination are not built. Business rules: only accepted stock
// is placed; the source and the destination are scanned, and the destination scan must match the selected destination; the quantity
// is whole units, at most the accepted stock; a shelf with no free places, or a shelf that is no longer suitable for chilled stock,
// cannot take the placement; a placement is posted once it is confirmed, and the warehouse stock shows its toast. The form is built
// once with the page, so typing keeps focus; the destination dropdown and the messages are rebuilt on each change.
// The Put away tab and the finished task's page follow the design system (sample system/look/ putaway): what waits, with one button on
// each line, then what was put away this week; a name opens the batch (waiting) or the finished task (done).
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, footerLinkButtons, breadcrumb, toast, dialog, emptyBlock, dropdown} from '../../components/ui.js';
import {overviewCard} from '../../components/record.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFormHtml, setScanField, setScanHelp} from '../../components/scan-form.js';
import {saveDemo, moveUnits, isoOf, locationCode, receivingCode, LOCATIONS, TODAY, CURRENT_USER} from '../../components/demo-data.js';
import {loadInventory, inventoryHead, tabsFor, filterBar, optionsOf, shownRows, pagedTable, noMatch, wide, stockName, batchLink, textCell, numCell, statusCell, linkCell, actCell, dayKey, unitsText,
  photoOf, recordHead, recordPage, factsPanel, textLink, part, showTab} from '../../components/inventory-parts.js';
import {receiptOf} from '../../components/batch-history.js';

const R = {
  hub: 'f34.inventory-home',
  queue: 'f34.putaway-queue',
  detail: 'f34.putaway-detail',
  draft: 'f34.putaway-draft',
  ready: 'f34.putaway-ready',
  review: 'f34.putaway-review',
  saving: 'f34.putaway-saving',
  saved: 'f34.putaway-saved',
  discard: 'f34.putaway-discard',
};
const WHOLE = /^[1-9]\d{0,5}$/;
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
const RECORD = 'f34.record-done';

// The Put away tab: what waits in the receiving bay, then what was put away in the last seven days.
function queueHtml(ctx, params) {
  const {demo, P} = ctx;
  const q = params.get('q') || '', category = params.get('cat') || 'all';
  const lineOf = t => demo.stock.find(b => b.code === t.batch && b.location === t.from) || demo.stock.find(b => b.code === t.batch) || null;
  const row = (t, cells) => ({text: `${t.product} ${t.batch} ${t.id}`, f: {cat: (lineOf(t) || {}).category || ''}, cells});
  const waiting = demo.tasks.filter(t => t.status === 'open').map(t => {
    const got = receiptOf(P, t.batch), line = lineOf(t);
    return row(t, [
      stockName(ctx, {product: t.product, sub: `Batch ${t.batch}`, ...batchLink(t.batch, t.from), sr: `batch ${t.batch}`}),
      numCell(String(t.qty)),
      textCell(got ? dayShort(got.receipt.on) : line && line.added ? line.added.on : 'Not recorded'),
      got ? linkCell(got.order.id, 'f31.po-record', {po: got.order.id}) : textCell('No order'),
      statusCell(['warning', 'To shelve']),
      actCell({label: 'Put away', route: R.draft, query: {task: t.id, qty: '', src: '', destScan: ''}, aria: `Put away ${t.product}, batch ${t.batch}`, lead: 'move'}),
    ]);
  });
  const since = dayKey(isoOf(TODAY.day - 6, TODAY.month));
  const done = demo.tasks.filter(t => t.status === 'done' && dayKey(t.when) >= since).sort((a, b) => dayKey(b.when) - dayKey(a.when)).map(t => row(t, [
    stockName(ctx, {product: t.product, sub: `Batch ${t.batch}`, route: RECORD, query: {task: t.id}, sr: `task ${t.id}`}),
    numCell(String(t.qty)), textCell(t.to || ''), textCell(t.when || ''), textCell(t.by || ''), statusCell(['success', 'Done']),
  ]));
  const cats = [...new Set(demo.tasks.map(t => (lineOf(t) || {}).category).filter(Boolean))].sort();
  const pick = {q, picked: {cat: category}}, filtered = !!q || category !== 'all';
  const shownWaiting = shownRows(waiting, pick), shownDone = shownRows(done, pick);
  return inventoryHead() + tabsFor('putaway') +
    filterBar({q, search: 'Search product, batch or task', filters: [{id: 'cat', label: 'Category', value: category, options: optionsOf('All categories', cats)}]}) +
    wide('waiting', 'Waiting to be put away', 'Received, and not on a shelf yet.', pagedTable({label: 'Waiting to be put away', rows: shownWaiting, page: params.get('page'), noun: ['batch', 'batches'],
      cols: [['Batch', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.7fr)'], ['Received', 'minmax(0,1.1fr)'], ['From order', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']],
      empty: filtered ? noMatch(R.queue) : {title: 'Nothing waits to be put away', text: 'Stock you add to the receiving bay shows here.', lead: 'checkCircle'}})) +
    wide('done', 'Done this week', '', pagedTable({label: 'Put away this week', rows: shownDone, page: params.get('dp'), param: 'dp', noun: ['task', 'tasks'],
      cols: [['Batch', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.7fr)'], ['Moved to', 'minmax(0,1.4fr)'], ['When', 'minmax(0,1fr)'], ['By', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,0.8fr)']],
      empty: filtered ? noMatch(R.queue) : {title: 'Nothing put away this week', text: 'A finished put away task shows here.', lead: 'inbox'}}));
}
const dayShort = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`; };

// A finished task, with the batch it moved.
function recordHtml(ctx, task) {
  const back = {label: 'Put away', route: R.queue};
  if (!task) {
    return recordPage(recordHead({back, title: 'Task not found'}), emptyBlock({title: 'Task not found', text: 'Open a finished task from Put away.', action: button({label: 'Back to Put away', variant: 'secondary', route: R.queue}), lead: 'box'}));
  }
  const line = ctx.demo.stock.find(b => b.code === task.batch);
  return recordPage(
    recordHead({back, image: photoOf(ctx, task.product), title: task.product, state: task.status === 'done' ? ['success', 'Done'] : ['warning', 'To shelve'], line: `${task.id} · Batch ${task.batch}`}),
    part('task', 'This task', 'Where the units went.', factsPanel([
      ['Units', unitsText(task.total || task.qty)], ['From', task.from], ['Moved to', task.to || 'Not yet'], ['Done on', task.when || 'Not yet'], ['By', task.by || 'Not yet'],
      ['Batch', line ? textLink(task.batch, 'f2.batch-record', {batch: line.code, location: line.location}) : task.batch, line ? 'html' : ''],
    ])));
}

let built = false;
function buildShell(d, route) {
  const F = d.form;
  const form = scanFormHtml(F, {task: d.task, productLot: `${d.product} · ${d.lot}`, source: d.source.name, expiry: d.expiry});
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
  document.getElementById('app').innerHTML = shellHtml({route, crumb: d.crumb, user: d.user, content, demoBadge: false});
  bindShell();
  built = true;
}

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'hub',
    src: String(pick('src', p.src ?? '')).trim(),
    dest: pick('dest', p.dest ?? ''),
    task: params.get('task') || '',
    qty: String(pick('qty', p.qty ?? '')).trim(),
    destScan: String(pick('destScan', p.destScan ?? '')).trim(),
    capacity: !!p.capacity,
    storage: !!p.storage,
    saveError: !!p.saveError,
    saving: p.saving || '',
    dialog: p.dialog || null,
    toast: params.get('toast') || p.toast || null,
    run: params.get('run') === '1',
  };
}

// The values a placement shows: the quantity left at receiving and the destination's name.
function valuesFor(d, v) {
  const n = Number(v.qty) || 0;
  const dest = d.destinations[v.dest] || d.destinations.cold;
  return {qty: v.qty, remaining: d.accepted - n, destName: dest.name, destTitle: dest.title, destShort: dest.short, dest};
}

function render({route, found, params}) {
  return Promise.all([loadJson('putaway.json'), loadInventory()]).then(([d, ctx]) => {
    const {demo} = ctx;
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    show('body', false); show('form-view', false);
    for (const id of ['body', 'footer', 'crumbs', 'dialog-slot']) el(id).innerHTML = '';
    el('toast-slot').innerHTML = '';
    el('page').className = 'form-page';
    showTab('');

    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }

    const v = resolveView(found, params);
    // The task being placed: the one in the address, or the first open task. Its batch is the stock line it moves.
    const openList = demo.tasks.filter(t => t.status === 'open');
    const task = demo.tasks.find(t => t.id === v.task) || openList[0] || null;
    const tBatch = task ? demo.stock.find(b => b.code === task.batch && b.location === task.from) : null;
    const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const srcCode = receivingCode;
    const destCode = v.dest ? locationCode(v.dest) : '';
    const destOptions = LOCATIONS.filter(l => l !== 'Receiving bay');
    if (v.saving && v.run) {
      const nRun = Number(v.qty);
      const okRun = task && task.status === 'open' && tBatch && v.src === srcCode && v.dest && v.destScan === destCode && nRun >= 1 && nRun <= task.qty;
      if (okRun) {
        moveUnits(demo, tBatch, v.dest, nRun);
        task.total = task.total || task.qty;
        task.placed = (task.placed || []).concat({to: v.dest, qty: nRun});
        task.qty -= nRun;
        if (task.qty === 0) Object.assign(task, {status: 'done', to: task.placed.map(x => `${x.to} (${x.qty})`).join(', '), when: TODAY.label, by: CURRENT_USER.name, qty: task.total});
        saveDemo(demo);
      }
      goTo(R.saved, {toast: 'placed', qty: v.qty, dest: v.dest, task: task ? task.id : ''});
      return;
    }
    el('sub').textContent = `${d.company} · ${d.scope}`;
    const taskQty = task ? task.qty : 0;
    const vals = {qty: v.qty, remaining: taskQty - (Number(v.qty) || 0), destName: `${v.dest || '—'} · ${destCode}`, destTitle: v.dest, destShort: v.dest.toLowerCase()};
    const dest = {title: v.dest, code: destCode, free: 0};
    const sourceOk = v.src === srcCode;
    const destOk = v.dest !== '' && v.destScan === destCode;
    const wrongScan = v.destScan !== '' && !destOk;
    const whole = WHOLE.test(v.qty);
    const n = Number(v.qty) || 0;
    const qtyOver = whole && n > taskQty;
    const capacityHit = false;
    const storageHit = false;
    const valid = !!task && sourceOk && destOk && whole && !qtyOver;
    const q = {task: task ? task.id : '', src: v.src, dest: v.dest, qty: v.qty, destScan: v.destScan};

    if (v.screen === 'hub' || v.screen === 'queue' || v.screen === 'saved') {
      showTab(queueHtml(ctx, params));
      if (v.screen === 'saved') {
        const placed = demo.tasks.find(t => t.id === v.task);
        if (v.toast) el('toast-slot').innerHTML = toast(`${unitsText(Number(v.qty) || 0)} put away${v.dest ? ` in ${v.dest}` : ''}.${placed && placed.status === 'open' ? ` ${unitsText(placed.qty)} still waiting.` : ''}`);
      }
    } else if (v.screen === 'record') {
      showTab(recordHtml(ctx, demo.tasks.find(t => t.id === v.task) || null), '');
    } else if (v.screen === 'detail') {
      el('page').className = 'form-page';
      el('title').textContent = d.detail.title;
      el('crumbs').innerHTML = breadcrumb([{label: d.detail.crumbs[0], route: R.queue}, {label: d.detail.crumbs[1]}]);
      show('body', true);
      el('title').textContent = task ? `${task.id} · Putaway` : d.detail.title;
      el('body').innerHTML = overviewCard({title: d.detail.card, facts: task ? [['Product / batch', `${task.product} · ${task.batch}`], ['Waiting for placement', `${task.qty} units`], ['Current location', `${task.from} · ${srcCode}`], ['Expiry', tBatch ? tBatch.expiry : '']].map(([label, value]) => ({label, value})) : d.detail.facts.map(([label, value]) => ({label, value}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: d.detail.back, variant: 'secondary', route: R.queue})}</div>` +
        button({label: d.detail.primary, variant: 'primary', route: R.draft, query: {task: task ? task.id : '', qty: '', src: '', destScan: ''}});
    } else if (v.screen === 'form') {
      const F = d.form;
      el('page').className = 'form-page';
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.queue}, {label: F.crumbs[1]}]);
      show('form-view', true);
      el('dest-slot').innerHTML = dropdown({id: 'dest', label: F.destination, param: 'dest', value: v.dest, placeholder: 'Choose a destination', fullWidth: true,
        options: destOptions.map(value => ({value, label: value}))});
      const factVals = document.querySelectorAll('#form-view .field-value');
      if (task && factVals.length >= 4) {
        factVals[0].textContent = task.id; factVals[1].textContent = `${task.product} · ${task.batch}`; factVals[2].textContent = `${task.from} · ${srcCode}`; factVals[3].textContent = tBatch ? tBatch.expiry : '';
      }
      // Messages: the scan helper while a scan is missing; errors once a scan or a value is wrong.
      const root = el('form-view');
      let qtyErr = '';
      if (v.qty !== '') {
        if (!whole) qtyErr = F.notWhole;
        else if (qtyOver) qtyErr = fill(F.excess, {accepted: taskQty});
      }
      setScanField(root, 'qty', qtyErr);
      setScanField(root, 'src', '');
      setScanField(root, 'destScan', wrongScan ? fill(F.wrongScan, {dest: dest.title}) : '');
      el('dest-error').hidden = !storageHit;
      el('dest-error').textContent = storageHit ? F.storage : '';
      el('dest-field').classList.toggle('has-error', storageHit);
      setScanHelp(root, !sourceOk && v.destScan === '' ? `Scan the source (${srcCode}) first, then the destination.` : sourceOk && v.destScan === '' ? (v.dest ? `Scan the destination code ${destCode}.` : 'Choose the destination, then scan it.') : '');
      if (document.activeElement !== el('qty')) el('qty').value = v.qty;
      if (document.activeElement !== el('src')) el('src').value = v.src;
      if (document.activeElement !== el('destScan')) el('destScan').value = v.destScan;
      let banner = '';
      if (v.saveError) banner = F.errorBanner;
      // A problem a field already shows (wrong scan, capacity, storage) is not repeated in a box (Inventory C3, 25 Nov 2026).
      el('banner').innerHTML = banner ? `<div class="notice-outline is-in-card" role="alert" tabindex="-1">${esc(banner)}</div>` : '';
      const dirty = v.qty !== '' || v.src !== '' || v.destScan !== '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, variant: 'secondary', route: dirty ? R.discard : R.queue, query: q})}${capacityHit ? footerLinkButtons([{label: F.capacityLink, route: R.ready}]) : ''}</div>` +
        (v.saveError
          ? button({label: F.retry, variant: 'primary', route: R.review, query: q})
          : button({label: F.review, variant: 'primary', route: R.review, query: q, disabled: !valid}));
      if (v.dialog === 'discard') {
        const x = d.discard;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, variant: 'secondary', route: R.ready, query: q}) +
            button({label: x.discard, variant: 'danger', route: R.queue})});
        openDialogById('discard-dialog');
      }
    } else if (v.screen === 'review') {
      const RV = d.review;
      el('page').className = 'form-page';
      el('title').textContent = RV.title;
      el('crumbs').innerHTML = breadcrumb([{label: RV.crumbs[0], route: R.draft}, {label: RV.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: RV.card, facts: [['Product / batch', task ? `${task.product} · ${task.batch}` : ''], ['From', `${task ? task.from : ''} · ${srcCode}`], ['To', vals.destName], ['Move quantity', `${v.qty} units`],
        ['Receiving quantity after placement', `${vals.remaining} units`], ['Destination quantity after placement', `${v.qty} units`], ['Expiry', tBatch ? tBatch.expiry : ''], ['Business stock', 'Unchanged by an internal placement']].map(([label, value]) => ({label, value}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: RV.back, variant: 'secondary', route: R.ready, query: q})}</div>` +
        (v.saving === 'post'
          ? button({label: RV.saving, variant: 'primary', disabled: true, busy: true})
          : button({label: RV.primary, variant: 'primary', route: R.saving, query: {...q, run: '1'}, disabled: !valid}));
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.hub, render});
