// Shelf replenishment: flow 37 (Inventory), states f37.*. Copied from Figma 296:598598 to 296:602213 at 1440 (the frames say cups; the
// page says units). The saving state and the completed list (no toast) are designed. Business rules: only eligible backroom stock
// refills a shelf (held and expired units are never picked); the quantity is whole units, above zero, at most the backroom stock and
// at most the free places on the shelf; the shelf scan must match the selected shelf; a refill is posted once it is confirmed. The form
// is built once with the page (components/scan-form.js is shared with Putaway and Internal movements).
// The Shelf refill tab and a refill's page follow the design system: the shelves to refill, with one button on each line, then what was
// done or skipped; a name opens the task.
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {hereName} from '../../components/place.js';
import {esc, button, breadcrumb, toast, dialog, emptyBlock} from '../../components/ui.js';
import {scanFact} from '../../components/scan-form.js';
import {overviewCard} from '../../components/record.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFormHtml, setScanField, setScanHelp} from '../../components/scan-form.js';
import {saveDemo, moveUnits, refillSources, shelfUnits, locationCode, available, shelfCapacity, TODAY, CURRENT_USER} from '../../components/demo-data.js';
import {loadInventory, inventoryHead, tabsFor, filterBar, optionsOf, shownRows, pagedTable, noMatch, wide, stockName, textCell, numCell, statusCell, actCell, dayKey, unitsText,
  photoOf, recordHead, recordPage, factsPanel, textLink, part, showTab} from '../../components/inventory-parts.js';

const R = {
  home: 'f37.refill-home',
  detail: 'f37.refill-detail',
  draft: 'f37.refill-draft',
  ready: 'f37.refill-ready',
  review: 'f37.refill-review',
  saving: 'f37.refill-saving',
  saved: 'f37.refill-saved',
  record: 'f37.refill-record',
  list: 'f37.refill-list',
  discard: 'f37.refill-discard',
  transfers: 'f36.transfer-home',
  finished: 'f37.record-done',
};
const WHOLE = /^[1-9]\d{0,5}$/;
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

const aisleOf = shelf => 'Aisle ' + (shelf.match(/[A-Z](?=-)/) || ['A'])[0];
const stateOf = t => (t.status === 'open' ? ['warning', 'To refill'] : t.status === 'skipped' ? ['neutral', 'Skipped'] : ['success', 'Done']);

// The Shelf refill tab: the shelves that ask for stock, then the tasks that were done or skipped, the latest first.
function listHtml(ctx, params) {
  const {demo} = ctx;
  const q = params.get('q') || '', aisle = params.get('aisle') || 'all';
  const row = (t, cells) => ({text: `${t.product} ${t.shelf} ${t.id}`, f: {aisle: aisleOf(t.shelf)}, cells});
  const name = (t, route) => stockName(ctx, {product: t.product, sub: t.id, route, query: {task: t.id}, sr: `task ${t.id}`});
  const open = demo.refills.filter(t => t.status === 'open').map(t => {
    const free = Math.max(0, shelfCapacity(t.shelf) - shelfUnits(demo, t.shelf, t.productCode));
    const back = refillSources(demo, t.productCode).reduce((a, b) => a + available(b), 0);
    return row(t, [
      name(t, R.detail), textCell(t.shelf), numCell(String(shelfUnits(demo, t.shelf, t.productCode))), numCell(String(free)), numCell(String(back)), statusCell(stateOf(t)),
      actCell({label: 'Refill', route: back && free ? R.draft : R.detail, query: back && free ? {task: t.id, qty: '', src: '', destScan: ''} : {task: t.id}, aria: `Refill ${t.shelf} with ${t.product}`, lead: 'move'}),
    ]);
  });
  const done = demo.refills.filter(t => t.status !== 'open').sort((a, b) => dayKey(b.when) - dayKey(a.when)).map(t => row(t, [
    name(t, R.finished), textCell(t.shelf), numCell(t.status === 'skipped' ? '0' : String(t.qty)), textCell(t.when || ''), textCell(t.by || ''), statusCell(stateOf(t)),
  ]));
  const aisles = [...new Set(demo.refills.map(t => aisleOf(t.shelf)))].sort();
  const pick = {q, picked: {aisle}}, filtered = !!q || aisle !== 'all';
  return inventoryHead() + tabsFor('refill') +
    filterBar({q, search: 'Search product, shelf or task', filters: [{id: 'aisle', label: 'Aisle', value: aisle, options: optionsOf('All aisles', aisles)}]}) +
    wide('open', 'To refill', 'Shelves that ask for stock from the backroom.', pagedTable({label: 'To refill', rows: shownRows(open, pick), page: params.get('page'), noun: ['task', 'tasks'],
      cols: [['Product', 'minmax(0,2fr)'], ['Shelf', 'minmax(0,1fr)'], ['On shelf', 'minmax(0,0.8fr)'], ['Places free', 'minmax(0,0.9fr)'], ['In backroom', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']],
      empty: filtered ? noMatch(R.home) : {title: 'No shelf needs a refill', text: 'A shelf that runs low shows here.', lead: 'checkCircle'}})) +
    wide('done', 'Done', '', pagedTable({label: 'Done refills', rows: shownRows(done, pick), page: params.get('dp'), param: 'dp', noun: ['task', 'tasks'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Shelf', 'minmax(0,1fr)'], ['Units', 'minmax(0,0.7fr)'], ['When', 'minmax(0,1fr)'], ['By', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,0.8fr)']],
      empty: filtered ? noMatch(R.home) : {title: 'Nothing done yet', text: 'A finished or skipped task shows here.', lead: 'history'}}));
}

// One refill task: what it moved, or why it was skipped.
function recordHtml(ctx, task) {
  const back = {label: 'Shelf refill', route: R.home};
  if (!task) {
    return recordPage(recordHead({back, title: 'Task not found'}), emptyBlock({title: 'Task not found', text: 'Open a task from Shelf refill.', action: button({label: 'Back to Shelf refill', variant: 'secondary', route: R.home}), lead: 'box'}));
  }
  const line = ctx.demo.stock.find(b => b.code === task.batch && b.location === task.shelf) || ctx.demo.stock.find(b => b.code === task.batch);
  const facts = task.status === 'done'
    ? [['Shelf', task.shelf], ['Units', unitsText(task.qty)], ['From', task.from], ['Done on', task.when], ['By', task.by],
      ['Batch', line ? textLink(task.batch, 'f2.batch-record', {batch: line.code, location: line.location}) : task.batch, line ? 'html' : '']]
    : task.status === 'skipped'
      ? [['Shelf', task.shelf], ['Reason', task.skipReason], ['Skipped on', task.when], ['By', task.by], ['Stock', 'Nothing was moved']]
      : [['Shelf', task.shelf], ['On the shelf', unitsText(shelfUnits(ctx.demo, task.shelf, task.productCode))], ['Stock', 'Not moved yet']];
  return recordPage(
    recordHead({back, image: photoOf(ctx, task.product), title: task.product, state: stateOf(task), line: `${task.id} · ${task.shelf}`,
      mainHtml: task.status === 'open' ? button({label: 'Open task', variant: 'primary', route: R.detail, query: {task: task.id}}) : ''}),
    part('task', 'This task', task.status === 'skipped' ? 'Why nothing was moved.' : 'What went to the shelf.', factsPanel(facts)));
}

let built = false;
function buildShell(d, route) {
  const form = scanFormHtml(d.form, {task: d.task, productLot: `${d.product} · ${d.lot}`, source: d.sourceName,
    expiry: d.expiry, destFact: d.shelfName});
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    form +
    `<div id="skip-view" class="stack page-stack" hidden><section class="form-card"><h2 class="card-title">Skip task</h2><div id="skip-facts" class="form-grid"></div>` +
    `<div class="form-field"><label for="sreason">Reason for skipping</label><textarea class="input" id="sreason" data-param="sreason" rows="3" autocomplete="off"></textarea></div></section></div>` +
    `</div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="dialog-slot"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: hereName(), user: d.user, content, demoBadge: false});
  bindShell();
  built = true;
}

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'home',
    src: String(pick('src', p.src ?? '')).trim(),
    qty: String(pick('qty', p.qty ?? '')).trim(),
    destScan: String(pick('destScan', p.destScan ?? '')).trim(),
    task: params.get('task') || '',
    required: !!p.required,
    error: !!p.error,
    saving: p.saving || '',
    dialog: p.dialog || null,
    toast: params.get('toast') || p.toast || null,
    run: params.get('run') === '1',
  };
}

function valuesFor(d, qty) {
  const n = Number(qty) || 0;
  return {qty, backAfter: d.backroom - n, total: d.branchTotal, shelfName: d.shelfTitle};
}

function render({route, found, params}) {
  return Promise.all([loadJson('refill.json'), loadInventory()]).then(([d, ctx]) => {
    const {demo} = ctx;
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    show('body', false); show('form-view', false); show('skip-view', false);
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
    // The task: the one in the address, or the first open one. Its source is the earliest eligible batch; the shelf has limited places.
    const task = demo.refills.find(t => t.id === v.task) || demo.refills.find(t => t.status === 'open') || null;
    const sources = task ? refillSources(demo, task.productCode) : [];
    const source = sources[0] || null;
    const onShelf = task ? shelfUnits(demo, task.shelf, task.productCode) : 0;
    const cap = task ? shelfCapacity(task.shelf) : 0;
    const freePlaces = Math.max(0, cap - onShelf);
    const backroom = sources.reduce((a, b) => a + available(b), 0);
    const srcCode = source ? locationCode(source.location) : '';
    const shelfCode = task ? locationCode(task.shelf) : '';
    if (v.saving && v.run) {
      const nRun = Number(v.qty);
      if (task && task.status === 'open' && source && v.src === srcCode && v.destScan === shelfCode && nRun >= 1 && nRun <= available(source) && nRun <= freePlaces) {
        const fromLoc = source.location;
        moveUnits(demo, source, task.shelf, nRun);
        Object.assign(task, {status: 'done', qty: nRun, from: fromLoc, batch: source.code, when: TODAY.label, by: CURRENT_USER.name});
        saveDemo(demo);
      }
      goTo(R.saved, {toast: 'placed', qty: v.qty, task: task ? task.id : ''});
      return;
    }
    el('sub').textContent = `${d.company} · ${hereName()}`;
    const vals = {qty: v.qty, backAfter: source ? available(source) - (Number(v.qty) || 0) : 0, total: backroom, shelfName: task ? `${task.shelf} · ${shelfCode}` : ''};
    const sourceOk = !!source && v.src === srcCode;
    const destOk = !!task && v.destScan === shelfCode;
    const wrongScan = v.destScan !== '' && !destOk;
    const whole = WHOLE.test(v.qty);
    const n = Number(v.qty) || 0;
    const over = whole && !!source && n > available(source);
    const capacity = whole && !over && n > freePlaces;
    const valid = !!task && sourceOk && destOk && whole && !over && !capacity;
    const q = {task: task ? task.id : '', src: v.src, qty: v.qty, destScan: v.destScan};

    if (route === 'f37.skip-task' || route === 'f37.task-skipped') {
      const sr = params.get('sreason') || '';
      const sk = demo.refills.find(t => t.id === params.get('task')) || null;
      el('page').className = 'form-page';
      if (route === 'f37.task-skipped' && v.run && sk && sk.status === 'open' && sr.trim() !== '') {
        Object.assign(sk, {status: 'skipped', skipReason: sr.trim(), when: TODAY.label, by: CURRENT_USER.name, lowUnits: shelfUnits(demo, sk.shelf, sk.productCode)});
        saveDemo(demo);
      }
      if (route === 'f37.skip-task') {
        el('title').textContent = sk ? `Skip refill ${sk.id}` : 'Skip refill';
        el('crumbs').innerHTML = breadcrumb([{label: 'Shelf refill', route: R.home}, {label: 'Skip task'}]);
        show('skip-view', true);
        el('skip-facts').innerHTML = sk ? scanFact('Task', sk.id) + scanFact('Shelf', sk.shelf) + scanFact('Product', sk.product) + scanFact('Stock effect', 'None: nothing is moved') : '';
        if (document.activeElement !== el('sreason')) el('sreason').value = sr;
        el('footer').innerHTML = `<div class="btn-row">${button({label: 'Keep task', variant: 'secondary', route: R.detail, query: {task: sk ? sk.id : ''}})}</div>` +
          button({label: 'Skip task', variant: 'primary', route: 'f37.task-skipped', query: {task: sk ? sk.id : '', sreason: sr, run: '1'}, disabled: !sk || sk.status !== 'open' || sr.trim() === ''});
      } else showTab(recordHtml(ctx, sk), '');
      document.body.dataset.ready = 'true';
      return;
    }
    if (v.screen === 'home' || v.screen === 'list') {
      showTab(listHtml(ctx, params));
      if (v.screen === 'list' && v.toast && task) el('toast-slot').innerHTML = toast(`${unitsText(task.qty || Number(v.qty) || 0)} placed on ${task.shelf}.`);
    } else if (v.screen === 'detail') {
      el('page').className = 'form-page';
      el('title').textContent = d.detail.title;
      el('crumbs').innerHTML = breadcrumb([{label: d.detail.crumbs[0], route: R.home}, {label: d.detail.crumbs[1]}]);
      show('body', true);
      if (task) el('title').textContent = `${task.id} · Refill ${task.shelf.toLowerCase()}`;
      el('body').innerHTML = overviewCard({title: d.detail.card, facts: (task ? [['Product', task.product], ['Pick from', source ? `${source.code} · ${source.location} · ${available(source)} units` : 'No eligible stock'], ['Backroom available', `${backroom} units`], ['Shelf on hand', `${onShelf} units`],
        ['Shelf capacity', `${cap} units`], ['Places free', `${freePlaces} units`], ['Pick priority', 'Earliest eligible expiry first; held and expired excluded'], ['Expiry', source ? source.expiry : '']] : d.detail.facts).map(([label, value]) => ({label, value}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: d.detail.back, variant: 'secondary', route: R.home})}${button({label: 'Skip task', variant: 'secondary', route: 'f37.skip-task', query: {task: task ? task.id : d.task, shelf: task ? task.shelf : d.shelfTitle, product: task ? task.product : d.product}})}</div>` +
        button({label: d.detail.primary, variant: 'primary', route: R.draft, query: {task: task ? task.id : '', qty: '', src: '', destScan: ''}});
    } else if (v.screen === 'form') {
      const F = d.form;
      el('page').className = 'form-page';
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.detail}, {label: F.crumbs[1]}]);
      show('form-view', true);
      const root = el('form-view');
      const factVals = document.querySelectorAll('#form-view .field-value');
      if (task && factVals.length >= 5) {
        factVals[0].textContent = task.id; factVals[1].textContent = source ? `${task.product} · ${source.code}` : task.product; factVals[2].textContent = source ? `${source.location} · ${srcCode}` : 'No eligible stock'; factVals[3].textContent = `${task.shelf} · ${shelfCode}`; factVals[4].textContent = source ? source.expiry : '';
      }
      let qtyErr = '';
      if (v.qty !== '') {
        if (!whole) qtyErr = F.notWhole;
        else if (over) qtyErr = `Only ${source ? available(source) : 0} backroom units of ${source ? source.code : 'this batch'} are available.`;
        else if (capacity) qtyErr = `${task.shelf} has only ${freePlaces} free places.`;
      }
      setScanField(root, 'qty', qtyErr);
      setScanField(root, 'src', '');
      setScanField(root, 'destScan', wrongScan ? `Scan selected ${task ? task.shelf : 'shelf'} (${shelfCode}), not another shelf.` : '');
      setScanHelp(root, !sourceOk && v.destScan === '' ? `Verify the source (${srcCode}) first.` : sourceOk && v.destScan === '' ? `Scan the shelf code ${shelfCode}.` : '');
      if (document.activeElement !== el('qty')) el('qty').value = v.qty;
      if (document.activeElement !== el('src')) el('src').value = v.src;
      if (document.activeElement !== el('destScan')) el('destScan').value = v.destScan;
      el('banner').innerHTML = v.error ? `<div class="notice-outline is-in-card" role="alert" tabindex="-1">${esc(F.errorBanner)}</div>` : '';
      const dirty = v.qty !== '' || v.src !== '' || v.destScan !== '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, variant: 'secondary', route: dirty ? R.discard : R.detail, query: q})}${capacity && !v.error ? button({label: `Use ${freePlaces} units`, variant: 'secondary', route: R.ready, query: {...q, qty: String(freePlaces)}}) : ''}</div>` +
        (v.error
          ? button({label: F.retry, variant: 'primary', route: R.review, query: q})
          : button({label: F.review, variant: 'primary', route: R.review, query: q, disabled: !valid}));
      if (v.dialog === 'discard') {
        const x = d.discard;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, variant: 'secondary', route: R.ready, query: q}) + button({label: x.discard, variant: 'danger', route: R.detail})});
        openDialogById('discard-dialog');
      }
    } else if (v.screen === 'review') {
      const RV = d.review;
      el('page').className = 'form-page';
      el('title').textContent = RV.title;
      el('crumbs').innerHTML = breadcrumb([{label: RV.crumbs[0], route: R.detail}, {label: RV.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: RV.card, facts: task && source ? [['Product / batch', `${task.product} · ${source.code}`], ['From', `${source.location} · ${srcCode}`], ['To', vals.shelfName], ['Refill quantity', `${v.qty} units`],
        ['Backroom after refill', `${vals.backAfter} units`], ['Shelf after refill', `${onShelf + n} units`], ['Expiry', source.expiry]].map(([label, value]) => ({label, value})) : RV.facts.map(([label, value]) => ({label, value: fill(value, vals)}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: RV.back, variant: 'secondary', route: R.ready, query: q})}</div>` +
        (v.saving === 'refill'
          ? button({label: RV.saving, variant: 'primary', disabled: true, busy: true})
          : button({label: RV.primary, variant: 'primary', route: R.saving, query: {...q, run: '1'}, disabled: !valid}));
    } else if (v.screen === 'record') {
      // The page of the task in the address; without one, the latest finished task.
      const shown = demo.refills.find(x => x.id === v.task) || (v.task ? null : demo.refills.filter(x => x.status === 'done').sort((a, b) => dayKey(b.when) - dayKey(a.when))[0] || null);
      showTab(recordHtml(ctx, shown), '');
    } else if (v.screen === 'unavailable') {
      const U = d.unavailable;
      el('page').className = 'form-page';
      el('title').textContent = U.title;
      el('crumbs').innerHTML = breadcrumb([{label: U.crumbs[0], route: R.home}, {label: U.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: U.card, facts: U.facts.map(([label, value]) => ({label, value}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: U.back, variant: 'secondary', route: R.home})}</div>` +
        button({label: U.primary, variant: 'primary', route: R.transfers});
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.home, render});
