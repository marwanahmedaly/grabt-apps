// Move and Check (owner, 13 Dec 2026: the new menu). Each gathers what were several Inventory tabs: the work that waits, a few lines each, with
// its next step on the line and "See all" for the full screen. Sample system/look/?s=nv-move and nv-check.
import {mount} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {button} from '../../components/ui.js';
import {mayOpen} from '../../components/access.js';
import {shelfUnits, CURRENT_USER} from '../../components/demo-data.js';
import {loadInventory, inventoryHead, tabsFor, pagedTable, wide, stockName, textCell, numCell, statusCell, actCell, dayKey, photoOf} from '../../components/inventory-parts.js';
import {menuCell} from '../../components/list-parts.js';
import {nameCell} from '../../components/retail-parts.js';

const SHOWN = 5;
const sec = (id, title, text, cols, rows, all, empty, noun, words) => (mayOpen(all) ? wide(id, title, text, pagedTable({label: title, cols, rows: rows.slice(0, SHOWN), total: rows.length, empty,
  noun, foot: button({label: words, variant: 'ghost', compact: true, route: all})})) : '');
const COLS = (a, b, c, last = 'var(--size-160)') => [['Product', 'minmax(0,2fr)'], [a, 'minmax(0,1fr)'], [b, 'minmax(0,1fr)'], [c, 'minmax(0,1fr)'], [last === 'var(--size-160)' ? 'Action' : '', last]];
const act = (label, route, query, aria, lead) => actCell(mayOpen(route, query) ? {label, route, query, aria, lead} : null);
const view = (key, sr, route, query) => menuCell(key, `Actions for ${sr}`, mayOpen(route, query) ? [{label: 'View', icon: 'file', route, query}] : []);
const CLOSED = ['received', 'cancelled', 'rejected'];
const TRANSFER = {awaiting: ['warning', 'To approve'], approved: ['warning', 'To pick'], picked: ['warning', 'To send'], transit: ['warning', 'To receive'], returned: ['warning', 'Returned'], draft: ['neutral', 'Draft']};

function move(ctx) {
  const {demo} = ctx;
  const name = (x, route, query) => stockName(ctx, {product: x.product, sub: x.batch ? `Batch ${x.batch}` : x.id, route, query, sr: x.id});
  const put = demo.tasks.filter(t => t.status === 'open').map(t => ({cells: [name(t, 'f34.putaway-detail', {task: t.id}), numCell(String(t.qty)), textCell(t.from || ''), statusCell(['warning', 'To shelve']),
    act('Put away', 'f34.putaway-draft', {task: t.id, qty: '', src: '', destScan: ''}, `Put away ${t.product}`, 'move')]}));
  const refill = demo.refills.filter(t => t.status === 'open').map(t => ({cells: [name(t, 'f37.refill-detail', {task: t.id}), textCell(t.shelf), numCell(String(shelfUnits(demo, t.shelf, t.productCode))), statusCell(['warning', 'To refill']),
    act('Refill', 'f37.refill-detail', {task: t.id}, `Refill ${t.shelf}`, 'move')]}));
  const transfers = demo.transfers.filter(t => !CLOSED.includes(t.status)).sort((a, b) => dayKey(a.neededBy) - dayKey(b.neededBy)).map(t => ({cells: [name(t, 'f36.transfer-home', {q: t.id}), numCell(String(t.qty)), textCell(t.neededBy || ''),
    statusCell(TRANSFER[t.status] || ['neutral', 'Open']), act(...(t.status === 'transit' ? ['Receive', 'f36.transfer-home', {q: t.id}, `Receive ${t.id}`, 'check'] : t.status === 'awaiting' ? ['Review', 'f36.transfer-home', {q: t.id}, `Review ${t.id}`, 'check'] : ['View', 'f36.transfer-home', {q: t.id}, `View ${t.id}`, 'file']))]}));
  const moved = demo.moves.slice().sort((a, b) => dayKey(b.when) - dayKey(a.when)).map(m => ({cells: [name(m, 'f35.move-record', {move: m.id}), textCell(m.from), textCell(m.to), textCell(m.when),
    view(`mv-${m.id}`, `movement ${m.id}`, 'f35.move-record', {move: m.id})]}));
  return sec('put', 'To put away', 'Received and waiting for a shelf.', COLS('Units', 'From', 'Status'), put, 'f34.putaway-queue', {title: 'Nothing waits to be put away', text: ''}, ['batch', 'batches'], 'View all put away') +
    sec('refill', 'Shelves to refill', 'The shelf is low and the back room has stock.', COLS('Shelf', 'On shelf', 'Status'), refill, 'f37.refill-home', {title: 'No shelf needs a refill', text: ''}, ['shelf', 'shelves'], 'View all shelf work') +
    sec('transfers', 'Transfers', 'Stock moving between places.', COLS('Units', 'Needed by', 'Status'), transfers, 'f36.transfer-home', {title: 'No open transfer', text: ''}, ['transfer', 'transfers'], 'View all transfers') +
    sec('moved', 'Moved lately', 'Stock moved between locations here.', COLS('From', 'To', 'When', 'var(--rt-control)'), moved, 'f35.move-stock', {title: 'Nothing moved yet', text: ''}, ['movement', 'movements'], 'View all movements');
}

function check(ctx) {
  const {demo} = ctx;
  const counts = demo.counts.filter(c => !['posted', 'cancelled'].includes(c.status)).map(c => {
    const done = c.lines.filter(l => l.counted !== null).length, approve = c.status === 'approval';
    const route = approve ? 'f38.count-approval' : 'f38.count-cycle';
    return {cells: [nameCell({title: c.id, sub: c.type, route: 'f38.count-home'}), textCell(c.where), textCell(`${done} of ${c.lines.length}`), statusCell(approve ? ['warning', 'To approve'] : ['neutral', 'Counting']),
      act(approve ? 'Review' : 'Count', route, {count: c.id}, `${approve ? 'Review' : 'Count'} ${c.id}`, approve ? 'check' : 'pencil')]};
  });
  const losses = demo.writeoffs.filter(w => !['posted', 'cancelled'].includes(w.status)).map(w => ({cells: [stockName(ctx, {product: w.product, sub: `${w.id} · Batch ${w.batch}`, route: 'f40.loss-home', sr: w.id}), numCell(String(w.qty)), textCell(w.condition),
    statusCell(w.status === 'pending' ? ['warning', 'To approve'] : ['warning', 'To dispose']), act(w.status === 'pending' ? 'Review' : 'View', 'f40.loss-home', {q: w.id}, `${w.status === 'pending' ? 'Review' : 'View'} ${w.id}`, w.status === 'pending' ? 'check' : 'file')]}));
  const held = [...demo.holds.filter(h => h.status === 'active').map(h => ({id: h.id, product: h.product, batch: h.batch, units: h.qty, since: h.date})),
    ...demo.recalls.filter(r => r.status === 'open' || r.status === 'disposal').map(r => ({id: r.id, product: r.product, batch: r.batch, units: r.units || '', since: r.date}))]
    .map(h => ({cells: [stockName(ctx, {product: h.product, sub: `${h.id} · Batch ${h.batch}`, route: 'f41.condition-home', sr: h.id}), numCell(String(h.units)), textCell(h.since), statusCell(['neutral', 'On hold']),
      view(`ho-${h.id}`, h.id, 'f41.condition-home', {q: h.id})]}));
  return sec('counts', 'Counts', 'Count what is really there.', [['Count', 'minmax(0,2fr)'], ['Where', 'minmax(0,1fr)'], ['Counted', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']], counts, 'f38.count-home', {title: 'No open count', text: ''}, ['count', 'counts'], 'View finished counts') +
    sec('losses', 'Losses', 'Damaged, expired or lost units.', COLS('Units', 'Reason', 'Status'), losses, 'f40.loss-home', {title: 'Nothing open', text: ''}, ['loss', 'losses'], 'View all losses') +
    sec('holds', 'Holds and recalls', 'Units that must not be sold.', COLS('Units', 'Since', 'Status', 'var(--rt-control)'), held, 'f41.condition-home', {title: 'Nothing is held', text: ''}, ['hold', 'holds'], 'View all holds');
}

let built = false;
mount({defaultRoute: 'f2.move', async render({route}) {
  const ctx = await loadInventory();
  if (!built) {
    document.getElementById('app').innerHTML = shellHtml({route, user: CURRENT_USER.role, who: CURRENT_USER.name, content: '<div id="content"></div>'});
    bindShell();
    built = true;
  }
  const isCheck = route === 'f2.check';
  document.getElementById('content').innerHTML = `<div class="list-page">${inventoryHead()}${tabsFor(isCheck ? 'check' : 'move')}${isCheck ? check(ctx) : move(ctx)}</div>`;
  document.body.dataset.ready = 'true';
}});
