// Move to Grabt (flow 60, owner 13 Dec 2026): bring the files of the old program, match their columns, sort out the problem rows, and bring
// everything in at once. The files are really read.
import {mount, goTo} from '../../components/app.js';
import {loadCtx, buildFrame, setToast, showMain, ready} from '../team/team-frame.js';
import {categoryNames} from '../../components/alert-days.js';
import {esc, button, emptyBlock, notice, formField} from '../../components/ui.js';
import {pageHead, wide, nameCell, upload, ask} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, menuCell, recordPage, formCard, choiceField, formShell, dayText, missingPage} from '../../components/list-parts.js';
import {loadJson} from '../../components/data.js';
import {loadAll as loadStores} from '../../components/pricing-data.js';
import {acts} from '../../components/access.js';
import * as M from '../../components/move-data.js';

const HOME = 'f60.move';
const back = {label: 'Move from another program', route: HOME};
const TOASTS = {file: 'File read', fixed: 'Row saved', reviewed: 'Rows kept', done: 'Everything is in Grabt', undone: 'The move was undone'};
const may = () => acts('settings.change');
const grid = html => `<div class="form-grid">${html}</div>`;
let fileError = '';

function statusOf(ctx, m, k) {
  const f = m.files[k.id];
  if (m.done) return m.done.count[k.id] ? ['success', 'Brought in'] : ['neutral', 'Not brought'];
  if (!f) return ['neutral', 'No file'];
  if (!f.reviewed) return ['info', 'To check'];
  return M.checked(ctx, m, k.id).some(r => r.problem && !r.skipped) ? ['warning', 'Rows to fix'] : ['success', 'Ready'];
}
function home(ctx, m) {
  const rows = M.KINDS.map(k => {
    const f = m.files[k.id], list = f && !m.done ? M.checked(ctx, m, k.id) : [];
    const go = m.done || !may() ? null : {route: f ? (f.reviewed ? 'f60.move-review' : 'f60.move-map') : 'f60.move-file', query: {k: k.id}};
    const ready = m.done ? m.done.count[k.id] || 0 : list.filter(r => !r.problem && !r.skipped).length, bad = list.filter(r => r.problem && !r.skipped).length;
    return {cells: [nameCell({title: k.name, sub: f ? f.name : 'Bring its file', ...(go || {})}), numCell(f || m.done ? String(ready) : '—'), numCell(f && !m.done ? String(bad) : '—'), statusCell(statusOf(ctx, m, k)),
      menuCell(`mv-${k.id}`, `Actions for ${k.name}`, go && f ? [{label: 'Choose another file', icon: 'upload', route: 'f60.move-file', query: {k: k.id}}, {label: 'Remove the file', icon: 'x', route: 'f60.move-saving', query: {act: 'remove', k: k.id, run: '1'}}] : [])]};
  });
  const total = m.done ? 0 : Object.keys(m.files).reduce((n, k) => n + M.checked(ctx, m, k).filter(r => !r.problem && !r.skipped).length, 0);
  const waiting = Object.values(m.files).some(f => !f.reviewed);
  const main = !may() ? '' : m.done ? button({label: 'Undo the move', variant: 'secondary', open: 'undo', disabled: !M.canUndo(m), title: M.canUndo(m) ? '' : 'There has been a sale since, so it can no longer be undone.'})
    : button({label: 'Bring everything in', variant: 'primary', open: 'bring', disabled: !total || waiting, title: waiting ? 'Check every file first.' : total ? '' : 'Bring at least one file.'});
  const source = m.done ? '' : formCard('Coming from', grid(choiceField({id: 'src', label: 'Your old program', value: m.source, options: M.SOURCES.map(s => ({value: s, label: s}))})), 'Grabt does not stay connected to it. Export its lists as CSV files and bring them here.');
  const done = m.done ? notice({tone: 'success', title: `Brought from ${m.source} on ${dayText(m.done.on)}`, text: `${m.done.skipped} rows were left out. You can undo this until the first sale.`}) : '';
  const history = pagedTable({label: 'Earlier moves', noun: ['move', 'moves'], cols: [['Date', 'minmax(0,0.9fr)'], ['From', 'minmax(0,0.9fr)'], ['What came in', 'minmax(0,2fr)'], ['Status', 'minmax(0,0.8fr)']],
    rows: m.history.map(h => ({cells: [textCell(dayText(h.on)), textCell(h.source), textCell(h.what), statusCell(h.status === 'finished' ? ['success', 'Finished'] : ['neutral', 'Undone'])]})), empty: {title: 'No move yet', text: ''}});
  return `<div class="record-page">${pageHead({back: {label: 'Settings', route: 'f16.settings-home'}, title: 'Move from another program', lead: 'Bring your products, stock, prices, suppliers and customers.', mainHtml: main})}${may() ? '' : notice({tone: 'info', title: 'You can look, not change', text: 'Only the owner moves the business to Grabt. Use Switch person to see it as the owner.'})}${done}${may() && !m.done && (waiting || !total) ? notice({tone: 'warning', title: waiting ? 'Check every file first' : 'Add at least one file first', text: 'Nothing can be brought in until every list you choose has been checked.'}) : ''}${source}` +
    wide('files', 'What to bring', 'In this order. Each one is checked before anything changes.', pagedTable({label: 'What to bring', noun: ['list', 'lists'], cols: [['List', 'minmax(0,1.8fr)'], ['Ready', 'minmax(0,0.6fr)'], ['To fix', 'minmax(0,0.6fr)'], ['Status', 'minmax(0,1fr)'], ['', 'var(--rt-control)']], rows, empty: {title: 'Nothing', text: ''}})) +
    wide('history', 'Earlier moves', '', history) +
    ask({id: 'bring', title: `Bring ${total} rows into Grabt?`, text: 'Rows that still have a problem, and skipped rows, are left out.', yes: {label: 'Bring them in', route: 'f60.move-saving', query: {act: 'bring', run: '1'}}}) +
    ask({id: 'undo', title: 'Undo the move?', text: 'What came in is taken out again.', yes: {label: 'Undo the move', route: 'f60.move-saving', query: {act: 'undo', run: '1'}}}) + '</div>';
}
function filePage(ctx, m, k) {
  const err = fileError ? notice({tone: 'danger', title: fileError}) : '';
  const pick = `<div class="form-field is-wide">${upload({id: 'mv-file', label: `${k.name} file`, types: ['csv'], typesText: 'CSV', max: 1, files: [], onAdd: ([file]) => file.text().then(t => take(k.id, file.name, t))})}` +
    `<p class="field-help">Columns: ${esc(k.fields.map(f => f[1]).join(', '))}. Any order and any headings.</p></div>`;
  return formShell({back, title: k.name, lead: `From ${m.source}`, note: err, cards: formCard('File', grid(pick)),
    main: button({label: 'Use the sample file', variant: 'primary', route: 'f60.move-saving', query: {act: 'sample', k: k.id, run: '1'}, disabled: !may(), title: may() ? '' : 'Only the owner moves the business.'})});
}
function take(kind, name, text) {
  const r = M.takeFile(M.loadMove(), kind, name, text);
  fileError = r.error || '';
  if (r.error) { window.dispatchEvent(new Event('grabt:state')); return; }
  goTo('f60.move-map', {k: kind, saved: 'file'});
}
function mapPage(ctx, m, k, params) {
  const f = m.files[k.id], options = [{value: '-1', label: 'Not in the file'}, ...f.header.map((h, i) => ({value: String(i), label: h}))];
  const pick = field => (params.has('c_' + field) ? Number(params.get('c_' + field)) : f.map[field] ?? -1);
  const map = Object.fromEntries(k.fields.map(([field]) => [field, pick(field)]));
  const missing = k.fields.filter(([field, , need]) => need && !(map[field] >= 0)).map(x => x[1]);
  const fields = k.fields.map(([field, label, need]) => choiceField({id: 'c_' + field, label: `${label}${need ? ' (required)' : ''}`, value: String(map[field]), options, help: map[field] >= 0 ? `First row: ${f.rows[0][map[field]] || 'empty'}` : ''})).join('');
  return formShell({back, title: `Match the columns: ${k.name}`, lead: `${f.name} · ${f.rows.length} rows`, cards: formCard('Columns', grid(fields), 'Say which column of your file holds each thing.'),
    main: button({label: 'Check the rows', variant: 'primary', route: 'f60.move-saving', query: {act: 'map', k: k.id, run: '1', ...Object.fromEntries(Object.entries(map).map(([x, v]) => ['c_' + x, String(v)]))}, disabled: !!missing.length, title: missing.length ? `Match: ${missing.join(', ')}` : ''})});
}
function reviewPage(ctx, m, k, params) {
  const list = M.checked(ctx, m, k.id), bad = list.filter(r => r.problem && !r.skipped).length, show = params.get('show') || 'all';
  const shown = list.filter(r => show === 'all' || (show === 'fix' ? r.problem && !r.skipped : show === 'skip' ? r.skipped : !r.problem && !r.skipped));
  const others = k.fields.slice(1);
  const rows = shown.map(r => ({cells: [nameCell({title: r.v.name || 'No name', sub: others.map(([field, label]) => (r.v[field] ? `${label}: ${r.v[field]}` : '')).filter(Boolean).join(' · ')}),
    statusCell(r.skipped ? ['neutral', 'Skipped'] : r.problem ? ['warning', r.problem] : ['success', 'Ready']),
    menuCell(`row-${r.i}`, `Actions for row ${r.i + 1}`, [{label: 'Change the row', icon: 'pencil', route: 'f60.move-row', query: {k: k.id, i: String(r.i)}}, {label: r.skipped ? 'Bring it' : 'Skip it', icon: r.skipped ? 'check' : 'x', route: 'f60.move-saving', query: {act: 'skip', k: k.id, i: String(r.i), run: '1'}}])]}));
  const filter = formCard('Show', grid(choiceField({id: 'show', label: 'Rows', value: show, options: [{value: 'all', label: 'All rows'}, {value: 'fix', label: 'To fix'}, {value: 'ready', label: 'Ready'}, {value: 'skip', label: 'Skipped'}]})));
  return recordPage(pageHead({back, title: `Check the rows: ${k.name}`, lead: bad ? `${bad} of ${list.length} rows need you. Fix or skip them; rows left with a problem are not brought in.` : `${list.length} rows, all sorted.`,
    mainHtml: button({label: 'Keep these rows', variant: 'primary', route: 'f60.move-saving', query: {act: 'review', k: k.id, run: '1'}, disabled: !may()})}), filter,
    wide('rows', 'Rows', '', pagedTable({label: 'Rows', page: params.get('page'), noun: ['row', 'rows'], cols: [['Row', 'minmax(0,2.4fr)'], ['Status', 'minmax(0,1fr)'], ['', 'var(--rt-control)']], rows, empty: {title: 'No row here', text: 'Choose another kind of rows.'}})));
}
function rowPage(ctx, m, k, params) {
  const i = Number(params.get('i'));
  if (!m.files[k.id].rows[i]) return missingPage({label: 'Move from another program', route: HOME}, 'Row not found', 'Open it from the list.');
  const v = M.valuesOf(m.files[k.id], i);
  const now = Object.fromEntries(k.fields.map(([f]) => [f, params.has('v_' + f) ? params.get('v_' + f) : v[f] || '']));
  const fields = k.fields.map(([f, label]) => (k.id === 'products' && f === 'category'
    ? choiceField({id: 'v_category', label, value: now.category, placeholder: 'Choose a category', options: ctx.categories.map(c => ({value: c, label: c}))})
    : `<div class="form-field">${formField({id: 'f-v_' + f, label, value: now[f]}).replace('<input ', `<input data-param="v_${f}" data-key="v_${f}" `)}</div>`)).join('');
  return formShell({back: {label: 'Rows', route: 'f60.move-review', query: {k: k.id}}, title: `Row ${i + 1}`, lead: k.name, cards: formCard('What the file says', grid(fields)),
    main: button({label: 'Save the row', variant: 'primary', route: 'f60.move-saving', query: {act: 'fix', k: k.id, i: String(i), run: '1', ...Object.fromEntries(Object.entries(now).map(([f, x]) => ['v_' + f, x]))}})});
}

async function write(ctx, params) {
  const m = M.loadMove(), act = params.get('act'), k = params.get('k'), i = Number(params.get('i'));
  if (params.get('run') !== '1' || !may()) return goTo(HOME, {});
  if (act === 'sample') return take(k, `titan-${k}.csv`, await (await fetch(M.sampleUrl(k))).text());
  if (act === 'source') { m.source = params.get('src'); M.saveMove(m); return goTo(HOME, {}); }
  if (act === 'remove') { delete m.files[k]; M.saveMove(m); return goTo(HOME, {}); }
  if (act === 'map') { m.files[k].map = Object.fromEntries(M.kindOf(k).fields.map(([f]) => [f, Number(params.get('c_' + f))])); M.saveMove(m); return goTo('f60.move-review', {k}); }
  if (act === 'skip') { M.toggleSkip(m, k, i); return goTo('f60.move-review', {k}); }
  if (act === 'fix') { M.fixRow(m, k, i, Object.fromEntries(M.kindOf(k).fields.map(([f]) => [f, params.get('v_' + f) || '']))); return goTo('f60.move-review', {k, saved: 'fixed'}); }
  if (act === 'review') { M.review(ctx, m, k); return goTo(HOME, {saved: 'reviewed'}); }
  if (act === 'bring') { const r = M.bringIn(ctx, m); return goTo(HOME, r.error ? {} : {saved: 'done'}); }
  if (act === 'undo') {
    // A full load: every screen reads the restored data again.
    if (M.undo(m)) { const u = new URL(location.href); u.searchParams.set('state', HOME); u.searchParams.delete('act'); u.searchParams.delete('run'); u.searchParams.set('saved', 'undone'); location.replace(u); return null; }
  }
  return goTo(HOME, {});
}

function render({route, found, params}) {
  return Promise.all([loadCtx(), loadJson('catalog.json'), loadStores()]).then(([team, cat, [pricing, demo]]) => {
    buildFrame(team, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const ctx = {pricing, demo, products: cat.products, categories: categoryNames()};
    const m = M.loadMove(), k = M.kindOf(params.get('k')) || M.KINDS[0];
    // The choice of the old program is saved as soon as it is made.
    if (route === HOME && params.get('src') && params.get('src') !== m.source && M.SOURCES.includes(params.get('src'))) { m.source = params.get('src'); M.saveMove(m); }
    if (route === 'f60.move-saving') return write(ctx, params);
    const needsFile = ['f60.move-map', 'f60.move-review', 'f60.move-row'].includes(route) && !m.files[k.id];
    showMain(route === 'f60.move-file' || needsFile ? filePage(ctx, m, k) : route === 'f60.move-map' ? mapPage(ctx, m, k, params)
      : route === 'f60.move-review' ? reviewPage(ctx, m, k, params) : route === 'f60.move-row' ? rowPage(ctx, m, k, params) : home(ctx, m));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}
mount({defaultRoute: HOME, render});
