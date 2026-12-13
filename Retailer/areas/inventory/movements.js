// Internal stock movements: flow 35 (Inventory), states f35.*. Copied from Figma 293:537424 to 293:542220 at 1440 (the frames say cups;
// the page says units). The saving state is designed. Business rules: only eligible stock moves; held goods never move into saleable
// stock; the quantity is whole units, above zero and at most the available stock; the destination scan must match the selected
// destination; the batch is kept (the same product, lot and expiry); the stock shows the new balances once it is posted. The form is
// built once with the page (it shares its parts with Putaway, components/scan-form.js).
// The Movements tab and a movement's page follow the design system: what can be moved, with one button on each line, then what was
// moved; a name opens the batch (to move) or the movement (moved).
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, breadcrumb, toast, dialog, emptyBlock, dropdown} from '../../components/ui.js';
import {overviewCard} from '../../components/record.js';
import {openDialogById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFormHtml, setScanField, setScanHelp} from '../../components/scan-form.js';
import {saveDemo, moveUnits, keyOf, findLine, available, locationCode, daysUntil, LOCATIONS, TODAY, CURRENT_USER} from '../../components/demo-data.js';
import {loadInventory, inventoryHead, tabsFor, filterBar, optionsOf, shownRows, pagedTable, noMatch, wide, stockName, batchLink, textCell, numCell, expiryCell, actCell, dayKey, unitsText,
  photoOf, recordHead, recordPage, factsPanel, textLink, part, showTab} from '../../components/inventory-parts.js';

const R = {
  stock: 'f35.move-stock',
  detail: 'f35.move-detail',
  draft: 'f35.move-draft',
  ready: 'f35.move-ready',
  review: 'f35.move-review',
  saving: 'f35.move-saving',
  saved: 'f35.move-saved',
  record: 'f35.move-record',
  discard: 'f35.move-discard',
  inventory: 'f2.view-inventory',
  returns: 'f33.returns-home',
};
const WHOLE = /^[1-9]\d{0,5}$/;
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

// The Movements tab: the stock that can be moved, the soonest to expire first, then every movement, the latest first.
function listHtml(ctx, params) {
  const {demo} = ctx;
  const q = params.get('q') || '', location = params.get('location') || 'all';
  const urgency = b => (b.iso ? daysUntil(b.iso) : 5.5);
  const ready = demo.stock.filter(b => b.location !== 'Receiving bay' && available(b) > 0).sort((a, b) => urgency(a) - urgency(b)).map(b => ({
    text: `${b.product} ${b.code}`, f: {location: b.location}, cells: [
      stockName(ctx, {product: b.product, sub: `Batch ${b.code}`, ...batchLink(b.code, b.location), sr: `batch ${b.code}, ${b.location}`}),
      textCell(b.location),
      numCell(String(available(b)), b.held ? `${b.held} on hold` : ''),
      expiryCell(b),
      actCell({label: 'Move stock', route: R.detail, query: {batch: keyOf(demo, b)}, aria: `Move stock: ${b.product}, batch ${b.code}, ${b.location}`, lead: 'move'}),
    ]}));
  const moved = demo.moves.slice().sort((a, b) => dayKey(b.when) - dayKey(a.when)).map(m => ({
    text: `${m.product} ${m.batch} ${m.id}`, f: {location: location !== 'all' && (m.from === location || m.to === location) ? location : m.from}, cells: [
      stockName(ctx, {product: m.product, sub: `Batch ${m.batch}`, route: R.record, query: {move: m.id}, sr: `movement ${m.id}`}),
      numCell(String(m.qty)), textCell(m.from), textCell(m.to), textCell(m.when), textCell(m.by),
    ]}));
  const places = [...new Set([...LOCATIONS.filter(l => l !== 'Receiving bay'), ...demo.moves.flatMap(m => [m.from, m.to])])];
  const pick = {q, picked: {location}}, filtered = !!q || location !== 'all';
  return inventoryHead() + tabsFor('movements') +
    filterBar({q, search: 'Search product or batch number', filters: [{id: 'location', label: 'Location', value: location, options: optionsOf('All locations', places)}]}) +
    wide('ready', 'Ready to move', 'Free units that are on a shelf or in a room.', pagedTable({label: 'Ready to move', rows: shownRows(ready, pick), page: params.get('page'), noun: ['batch', 'batches'],
      cols: [['Batch', 'minmax(0,2.2fr)'], ['Location', 'minmax(0,1.2fr)'], ['Units', 'minmax(0,0.7fr)'], ['Expires', 'minmax(0,1.1fr)'], ['Action', 'var(--size-160)']],
      empty: filtered ? noMatch(R.stock) : {title: 'Nothing to move', text: 'Free stock on a shelf or in a room shows here.', lead: 'move'}})) +
    wide('moved', 'Moved', '', pagedTable({label: 'Moved', rows: shownRows(moved, pick), page: params.get('mp'), param: 'mp', noun: ['movement', 'movements'],
      cols: [['Batch', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.7fr)'], ['From', 'minmax(0,1.2fr)'], ['To', 'minmax(0,1.2fr)'], ['When', 'minmax(0,1fr)'], ['By', 'minmax(0,1.1fr)']],
      empty: filtered ? noMatch(R.stock) : {title: 'Nothing moved yet', text: 'A movement shows here once it is posted.', lead: 'history'}}));
}

// One movement, with the batch it moved.
function recordHtml(ctx, move) {
  const back = {label: 'Movements', route: R.stock};
  if (!move) {
    return recordPage(recordHead({back, title: 'Movement not found'}), emptyBlock({title: 'Movement not found', text: 'Open a movement from the list.', action: button({label: 'Back to Movements', variant: 'secondary', route: R.stock}), lead: 'move'}));
  }
  const line = ctx.demo.stock.find(b => b.code === move.batch && b.location === move.to) || ctx.demo.stock.find(b => b.code === move.batch);
  const after = move.fromAfter === undefined ? '' : `${move.from} ${unitsText(move.fromAfter)}, ${move.to} ${unitsText(move.toAfter)}`;
  return recordPage(
    recordHead({back, image: photoOf(ctx, move.product), title: move.product, state: ['success', 'Done'], line: `${move.id} · Batch ${move.batch}`}),
    part('movement', 'This movement', 'Where the units went.', factsPanel([
      ['Units', unitsText(move.qty)], ['From', move.from], ['To', move.to], ['Moved on', move.when], ['By', move.by],
      ['Batch', line ? textLink(move.batch, 'f2.batch-record', {batch: line.code, location: line.location}) : move.batch, line ? 'html' : ''],
      ['After the move', after],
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
    screen: p.screen || 'stock',
    list: p.list || 'before',
    src: String(pick('src', p.src ?? '')).trim(),
    qty: String(pick('qty', p.qty ?? '')).trim(),
    destScan: String(pick('destScan', p.destScan ?? '')).trim(),
    dest: params.get('dest') || '',
    batch: params.get('batch') || '',
    move: params.get('move') || '',
    error: !!p.error,
    held: !!p.held,
    saving: p.saving || '',
    dialog: p.dialog || null,
    toast: params.get('toast') || p.toast || null,
    run: params.get('run') === '1',
  };
}

// The values a movement shows: what is left at the source, the shelf and the warehouse after the move.
function valuesFor(d, qty) {
  const n = Number(qty) || 0;
  return {qty, coldAfter: d.available - n, total: d.available, destName: d.destinations.shelf.name, sourceName: d.source.name};
}

function render({route, found, params}) {
  return Promise.all([loadJson('movements.json'), loadInventory()]).then(([d, ctx]) => {
    const {demo} = ctx;
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    show('body', false); show('form-view', false);
    for (const id of ['body', 'footer', 'crumbs', 'dialog-slot']) el(id).innerHTML = '';
    el('toast-slot').innerHTML = '';
    el('title').textContent = ''; el('sub').textContent = '';
    showTab('');

    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }

    const v = resolveView(found, params);
    const line = findLine(demo, v.batch);
    const srcCode = line ? locationCode(line.location) : '';
    const destCode = v.dest ? locationCode(v.dest) : '';
    const destOptions = line ? LOCATIONS.filter(l => l !== line.location && l !== 'Receiving bay') : [];
    const free = line ? available(line) : 0;
    if (v.saving && v.run) {
      const nRun = Number(v.qty);
      if (line && v.src === srcCode && v.dest && v.destScan === destCode && nRun >= 1 && nRun <= free) {
        const from = line.location;
        const got = moveUnits(demo, line, v.dest, nRun);
        demo.seq.move += 1;
        const mv = {id: 'MOV-' + String(demo.seq.move).padStart(3, '0'), product: got.product, batch: got.code, from, to: v.dest, qty: nRun, when: TODAY.label, by: CURRENT_USER.name,
          fromAfter: (demo.stock.find(b => b.code === got.code && b.location === from) || {onHand: 0}).onHand, toAfter: got.onHand};
        demo.moves = [mv, ...demo.moves];
        saveDemo(demo);
        goTo(R.saved, {toast: 'moved', qty: v.qty, move: mv.id});
      } else goTo(R.saved, {qty: v.qty});
      return;
    }
    el('sub').textContent = `${d.company} · ${d.scope}`;
    const moveRec = demo.moves.find(m => m.id === v.move) || null;
    const vals = {qty: v.qty, coldAfter: line ? line.onHand - (Number(v.qty) || 0) : 0, total: line ? line.onHand : 0, destName: `${v.dest} · ${destCode}`, sourceName: line ? `${line.location} · ${srcCode}` : ''};
    const dest = {title: v.dest, code: destCode};
    const sourceOk = !!line && v.src === srcCode;
    const destOk = v.dest !== '' && v.destScan === destCode;
    const wrongScan = v.destScan !== '' && !destOk;
    const whole = WHOLE.test(v.qty);
    const n = Number(v.qty) || 0;
    const qtyOver = whole && n > free;
    const valid = !!line && sourceOk && destOk && whole && !qtyOver && !v.held;
    const q = {batch: v.batch, dest: v.dest, src: v.src, qty: v.qty, destScan: v.destScan};

    if (v.screen === 'stock') {
      showTab(listHtml(ctx, params));
      if (v.toast && moveRec) el('toast-slot').innerHTML = toast(`${unitsText(moveRec.qty)} moved to ${moveRec.to}.`);
    } else if (v.screen === 'detail') {
      el('page').className = 'form-page';
      el('title').textContent = d.detail.title;
      el('crumbs').innerHTML = breadcrumb([{label: d.detail.crumbs[0], route: R.stock}, {label: d.detail.crumbs[1]}]);
      show('body', true);
      if (line) el('title').textContent = `${line.code} · Internal move`;
      el('body').innerHTML = overviewCard({title: d.detail.card, facts: (line ? [['Product', line.product], ['Source', `${line.location} · ${srcCode}`], ['Available', `${free} units${line.held ? ` (${line.held} on hold)` : ''}`], ['Expiry', line.expiry]] : d.detail.facts).map(([label, value]) => ({label, value}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: d.detail.back, variant: 'secondary', route: R.stock})}</div>` +
        button({label: d.detail.primary, variant: 'primary', route: R.draft, query: {batch: v.batch, dest: '', qty: '', src: '', destScan: ''}});
    } else if (v.screen === 'form') {
      const F = d.form;
      el('page').className = 'form-page';
      el('title').textContent = F.title;
      el('crumbs').innerHTML = breadcrumb([{label: F.crumbs[0], route: R.stock}, {label: F.crumbs[1]}]);
      show('form-view', true);
      el('dest-slot').innerHTML = dropdown({id: 'dest', label: F.destination, param: 'dest', value: v.dest, placeholder: 'Choose a destination', fullWidth: true,
        options: destOptions.map(value => ({value, label: value}))});
      const factVals = document.querySelectorAll('#form-view .field-value');
      if (line && factVals.length >= 4) {
        factVals[0].textContent = 'Move ' + line.code; factVals[1].textContent = `${line.product} · ${line.code}`; factVals[2].textContent = `${line.location} · ${srcCode}`; factVals[3].textContent = line.expiry;
      }
      const root = el('form-view');
      let qtyErr = '';
      if (v.qty !== '') {
        if (!whole) qtyErr = F.notWhole;
        else if (qtyOver) qtyErr = fill(F.excess, {available: free});
      }
      setScanField(root, 'qty', qtyErr);
      setScanField(root, 'src', '');
      setScanField(root, 'destScan', wrongScan ? fill(F.wrongScan, {dest: dest.title}) : '');
      setScanHelp(root, !sourceOk && v.destScan === '' ? `Scan the source (${srcCode}) first, then the destination.` : sourceOk && v.destScan === '' ? (v.dest ? `Scan the destination code ${destCode}.` : 'Choose the destination, then scan it.') : '');
      if (document.activeElement !== el('qty')) el('qty').value = v.qty;
      if (document.activeElement !== el('src')) el('src').value = v.src;
      if (document.activeElement !== el('destScan')) el('destScan').value = v.destScan;
      let banner = '';
      if (v.error) banner = F.errorBanner;
      el('banner').innerHTML = banner ? `<div class="notice-outline is-in-card" role="alert" tabindex="-1">${esc(banner)}</div>` : '';
      const dirty = v.qty !== '' || v.src !== '' || v.destScan !== '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: F.cancel, variant: 'secondary', route: dirty ? R.discard : R.detail, query: q})}</div>` +
        (v.error
          ? button({label: F.retry, variant: 'primary', route: R.review, query: q})
          : button({label: F.review, variant: 'primary', route: R.review, query: q, disabled: !valid}));
      if (v.dialog === 'discard') {
        const x = d.discard;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, variant: 'secondary', route: R.ready, query: q}) +
            button({label: x.discard, variant: 'danger', route: R.stock})});
        openDialogById('discard-dialog');
      }
    } else if (v.screen === 'held') {
      el('page').className = 'form-page';
      el('title').textContent = d.held.title;
      el('crumbs').innerHTML = breadcrumb([{label: d.held.crumbs[0], route: R.stock}, {label: d.held.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: d.held.card, facts: d.held.facts.map(([label, value]) => ({label, value}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: d.held.back, variant: 'secondary', route: R.inventory})}</div>` +
        button({label: d.held.primary, variant: 'primary', route: R.returns});
    } else if (v.screen === 'review') {
      const RV = d.review;
      el('page').className = 'form-page';
      el('title').textContent = RV.title;
      el('crumbs').innerHTML = breadcrumb([{label: RV.crumbs[0], route: R.draft}, {label: RV.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: RV.card, facts: line ? [['Product / batch', `${line.product} · ${line.code}`], ['Source', vals.sourceName], ['Destination', vals.destName], ['Move quantity', `${v.qty} units`],
          [`${line.location} after move`, `${line.onHand - n} units`], [`${v.dest} after move`, `${((demo.stock.find(b => b.code === line.code && b.location === v.dest) || {onHand: 0}).onHand) + n} units`], ['Expiry', line.expiry]].map(([label, value]) => ({label, value}))
          : RV.facts.map(([label, value]) => ({label, value: fill(value, vals)}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: RV.back, variant: 'secondary', route: R.ready, query: q})}</div>` +
        (v.saving === 'move'
          ? button({label: RV.saving, variant: 'primary', disabled: true, busy: true})
          : button({label: RV.primary, variant: 'primary', route: R.saving, query: {...q, run: '1'}, disabled: !valid}));
    } else if (v.screen === 'record') {
      showTab(recordHtml(ctx, moveRec), '');
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.stock, render});
