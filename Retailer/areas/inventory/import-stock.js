// Import a stock file (flow 14): a CSV of batches is read, its rows are checked, the person fixes or skips the ones with a problem, chooses
// where the goods go, and the batches are added to Inventory. It can be used again after the first move from another program.
import {mount, goTo} from '../../components/app.js';
import {loadCtx, buildFrame, setToast, showMain, ready, editable} from '../team/team-frame.js';
import {esc, button, emptyBlock, notice, formField} from '../../components/ui.js';
import {nameCell, upload, pageHead} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, menuCell, recordPage, formCard, choiceField, formShell, missingPage} from '../../components/list-parts.js';
import {loadJson} from '../../components/data.js';
import {loadAll as loadStores, catalogOf} from '../../components/pricing-data.js';
import {addBatch, saveDemo, LOCATIONS} from '../../components/demo-data.js';
import {acts} from '../../components/access.js';
import * as M from '../../components/move-data.js';

const HOME = 'f14.upload-a-stock-file', REVIEW = 'f14.review-invalid-import-rows', ROW = 'f14.correct-an-expiry-date', SAVE = 'f14.import-in-progress';
const STORE = 'grabt.demo.stock-file.v1';
const INVENTORY = {label: 'Inventory', route: 'f2.view-inventory'};
const BACK = {label: 'Import a stock file', route: HOME};
const FIELDS = M.kindOf('stock').fields;
const SAMPLE = 'stock-import-sample.csv';
const may = () => acts('product.change');
const grid = html => `<div class="form-grid">${html}</div>`;
const low = v => String(v || '').trim().toLowerCase();
const units = n => `${n} ${n === 1 ? 'batch' : 'batches'}`;
let fileError = '';

const load = () => { try { return JSON.parse(sessionStorage.getItem(STORE) || 'null'); } catch (e) { return null; } };
const keep = f => { try { sessionStorage.setItem(STORE, JSON.stringify(f)); } catch (e) { /* storage blocked */ } };
function read(name, text) {
  const [header, ...rows] = M.parseCsv(text);
  if (!/\.csv$/i.test(name)) return 'Choose a CSV file.';
  if (!header || header.length < 2 || !rows.length) return 'The file has no stock rows.';
  const map = {};
  for (const [field, , , like] of FIELDS) { const i = header.findIndex((h, n) => like.test(h) && !Object.values(map).includes(n)); if (i >= 0) map[field] = i; }
  const missing = FIELDS.filter(([f, , need]) => need && !(map[f] >= 0)).map(([, label]) => label);
  if (missing.length) return `The file has no column for: ${missing.join(', ')}.`;
  keep({name, header, rows, map, skip: []});
  return '';
}
const sample = () => fetch(new URL(`../../fixtures/files/${SAMPLE}`, import.meta.url)).then(r => r.text()).then(t => read(SAMPLE, t));
const rowsOf = (ctx, file) => M.checked(ctx, {files: {stock: file}}, 'stock');

function uploadPage(params) {
  const done = Number(params.get('done') || 0);
  const note = !may() ? notice({tone: 'info', title: 'Only the owner or a store manager imports stock'})
    : done ? notice({tone: 'success', title: `${units(done)} added to Inventory`, action: button({label: 'View stock', variant: 'secondary', compact: true, route: INVENTORY.route})})
    : fileError ? notice({tone: 'danger', title: fileError}) : '';
  const pick = `<div class="form-field is-wide">${upload({id: 'st-file', label: 'Stock file', types: ['csv'], typesText: 'CSV', max: 1, files: [], onAdd: ([file]) => file.text().then(t => {
    fileError = read(file.name, t);
    if (fileError) window.dispatchEvent(new Event('grabt:state')); else goTo(REVIEW, {});
  })})}<p class="field-help">Columns: ${esc(FIELDS.map(f => f[1]).join(', '))}. Any order and any headings.</p></div>`;
  return formShell({back: INVENTORY, title: 'Import a stock file', lead: 'Add several batches at once.', note, cards: formCard('File', grid(pick)),
    main: button({label: 'Use the sample file', variant: 'primary', route: REVIEW, query: {sample: '1'}, disabled: !may()})});
}
function reviewPage(ctx, file, params) {
  const rows = rowsOf(ctx, file), ready_ = rows.filter(r => !r.problem && !r.skipped), bad = rows.filter(r => r.problem && !r.skipped).length;
  const loc = LOCATIONS.includes(params.get('loc')) ? params.get('loc') : LOCATIONS.includes('Receiving bay') ? 'Receiving bay' : LOCATIONS[0];
  const table = pagedTable({label: 'Rows in the file', page: params.get('page'), noun: ['row', 'rows'], cols: [['Product', 'minmax(0,1.8fr)'], ['Batch', 'minmax(0,1.1fr)'], ['Units', 'minmax(0,0.6fr)'], ['Expiry', 'minmax(0,1fr)'], ['Status', 'minmax(0,1.3fr)'], ['', 'var(--rt-control)']],
    rows: rows.map(r => ({cells: [nameCell({title: r.v.name || 'No name', route: ROW, query: {row: r.i}}), textCell(r.v.batch || '—'), numCell(r.v.qty || '—'), textCell(r.v.expiry || 'No date'),
      statusCell(r.skipped ? ['neutral', 'Skipped'] : r.problem ? ['warning', r.problem] : ['success', 'Ready']),
      menuCell(`row-${r.i}`, `Actions for row ${r.i + 1}`, [{label: 'Correct the row', icon: 'pencil', route: ROW, query: {row: r.i}}, {label: r.skipped ? 'Use the row' : 'Skip the row', icon: r.skipped ? 'undo' : 'x', route: SAVE, query: {skip: r.i}}])]}))});
  const where = formCard('Where the goods go', grid(choiceField({id: 'loc', label: 'Location', value: loc, options: LOCATIONS.map(l => ({value: l, label: l}))})), loc === 'Receiving bay' ? 'They wait there with a put-away task.' : '');
  const add = button({label: `Add ${units(ready_.length)}`, variant: 'primary', route: SAVE, query: {act: 'add', loc, run: '1'}, disabled: !ready_.length || !may()});
  return recordPage(pageHead({back: BACK, title: 'Check the rows', lead: `${file.name} · ${bad ? `${bad} of ${rows.length} rows need you; rows left with a problem are not added` : `${rows.length} rows, all sorted`}`, mainHtml: add}), where + table);
}
function rowPage(ctx, file, params) {
  const i = Number(params.get('row')), r = rowsOf(ctx, file)[i];
  if (!r) return missingPage(BACK, 'Row not found', 'Choose the file again.');
  const vals = Object.fromEntries(FIELDS.map(([f]) => [f, params.has('v_' + f) ? params.get('v_' + f) : r.v[f] || '']));
  const fields = FIELDS.map(([f, label]) => editable(formField({id: 'f-' + f, label, value: vals[f], helper: f === 'expiry' ? 'Year-month-day, for example 2027-03-31' : ''}), 'f-' + f, 'v_' + f)).join('');
  return formShell({back: {label: 'Rows', route: REVIEW}, title: `Row ${i + 1}`, lead: file.name, note: r.problem ? notice({tone: 'warning', title: r.problem}) : '', cards: formCard('What the file says', grid(fields)),
    main: button({label: 'Save the row', variant: 'primary', route: SAVE, query: {fix: i, ...Object.fromEntries(FIELDS.map(([f]) => ['v_' + f, vals[f]]))}})});
}
// Every change to the file, and the adding itself.
function write(ctx, file, params) {
  if (params.has('skip')) { const i = Number(params.get('skip')); file.skip = file.skip.includes(i) ? file.skip.filter(x => x !== i) : [...file.skip, i]; keep(file); goTo(REVIEW, {}); return; }
  if (params.has('fix')) {
    const i = Number(params.get('fix'));
    for (const [f] of FIELDS) {
      const v = (params.get('v_' + f) || '').trim();
      if (!(file.map[f] >= 0)) { if (!v) continue; file.map[f] = file.header.length; file.header.push(f); }
      if (file.rows[i]) file.rows[i][file.map[f]] = v;
    }
    keep(file); goTo(REVIEW, {}); return;
  }
  const loc = params.get('loc'), good = rowsOf(ctx, file).filter(r => !r.problem && !r.skipped);
  if (params.get('act') !== 'add' || !may() || !LOCATIONS.includes(loc) || !good.length) { goTo(REVIEW, {}); return; }
  const products = catalogOf(ctx.pricing, ctx.products);
  for (const r of good) {
    const p = products.find(x => low(x.name) === low(r.v.name) || (x.barcode && low(x.barcode) === low(r.v.name)));
    const d = r.v.expiry.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    addBatch(ctx.demo, {product: p.name, productCode: p.code, category: p.category, ref: r.v.batch, qty: Number(r.v.qty), iso: d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : r.v.expiry || '', location: loc, cost: r.v.cost || '', note: `From ${file.name}`});
  }
  saveDemo(ctx.demo);
  sessionStorage.removeItem(STORE);
  goTo(HOME, {done: good.length});
}

function render({route, found, params}) {
  return Promise.all([loadCtx(), loadJson('catalog.json'), loadStores()]).then(async ([team, cat, [pricing, demo]]) => {
    buildFrame(team, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const ctx = {pricing, demo, products: cat.products};
    const wantsFile = [REVIEW, ROW, SAVE, 'f14.import-ready-to-confirm', 'f14.import-fails-retry'].includes(route);
    // An address opened with no file of its own shows the sample file.
    if (wantsFile && (!load() || params.get('sample'))) await sample();
    const file = load();
    if (route === SAVE && (params.has('skip') || params.has('fix') || params.has('act'))) { write(ctx, file, params); return; }
    showMain(!wantsFile || !file ? uploadPage(params) : route === ROW && params.has('row') ? rowPage(ctx, file, params) : reviewPage(ctx, file, params));
    setToast('');
    ready();
  });
}
mount({defaultRoute: HOME, render});
