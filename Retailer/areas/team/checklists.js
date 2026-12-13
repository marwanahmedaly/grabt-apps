// Opening and closing checklists: flow 69 (owner approved the sample on 10 Dec 2026). Each branch ticks the same items every day; a tick keeps who
// and when. A list is finished once every item is ticked. The Owner and the Store manager set the items. Stored in the Team store.
import {mount} from '../../components/app.js';
import {esc, button, formField, emptyBlock} from '../../components/ui.js';
import {icon} from '../../system/icons.js';
import {pageHead, part, panel, nameCell} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, recordPage, missingPage, formCard, choiceField, formShell} from '../../components/list-parts.js';
import {loadCtx, buildFrame, subOf, by, editable, setToast, showMain, ready, goTo, canManage, teamList, CHECK_STATUS, DAY_STATUS} from './team-frame.js';
import {CHECK_LISTS, checkItems, checkItemOf, tickOf, checkState, setTick, finishedOf, finishList, checkDays, checkItemProblems, saveCheckItem, removeCheckItem, dayLabel, nowTime, TODAY_ISO} from '../../components/team-data.js';

const HOME = 'f69.checklists', ITEMS = 'f69.items', DAYS = 'f69.history';
const BACK = {label: 'Checklists', route: HOME};
const TOASTS = {finished: 'Checklist finished', added: 'Item added', saved: 'Item saved', removed: 'Item removed'};
const listLabel = v => CHECK_LISTS.find(l => l.value === v).label;

function listPart(ctx, list) {
  const T = ctx.T, where = ctx.branch, items = checkItems(T, list.value), done = items.filter(i => tickOf(T, i.id, where)).length, finished = finishedOf(T, list.value, where);
  const rows = items.map(i => {
    const tick = tickOf(T, i.id, where), state = checkState(T, i, where);
    return `<li><label class="rt-tickline"><span class="rt-tick"><input type="checkbox" data-check="${i.id}"${tick ? ' checked' : ''}${finished ? ' disabled' : ''}><i aria-hidden="true">${icon('check')}</i></span>` +
      `<span class="rt-tickwords"><strong>${esc(i.text)}</strong><small>${tick ? `${esc(tick.by)} at ${tick.at}` : `Due by ${i.due}`}</small></span></label>${statusCell(CHECK_STATUS[state])}</li>`;
  }).join('');
  const left = items.length - done;
  const foot = !items.length ? '<p>No item yet.</p>' : finished ? `<p class="rt-checkfoot">Finished by ${esc(finished.by)} at ${finished.at}.</p>`
    : `<div class="rt-checkfoot"><p${left ? '' : ' class="is-ready"'}>${left ? `Tick ${left === 1 ? 'the last item' : `the ${left} items left`} to finish.` : 'Everything is ticked.'}</p>` +
      button({label: `Finish ${list.label.toLowerCase()}`, variant: 'secondary', route: 'f69.finishing', query: {list: list.value}, disabled: !!left, title: left ? 'Tick every item first' : ''}) + '</div>';
  return part(list.value, list.label, `${done} of ${items.length} done today.`, panel(`<ul class="rt-checklist">${rows}</ul>${foot}`));
}
function homePage(ctx) {
  const dots = [{label: 'Earlier days', icon: 'history', route: DAYS}, canManage(ctx) && {label: 'Edit items', icon: 'pencil', route: ITEMS}].filter(Boolean);
  return teamList(ctx, 'checklists', `<p class="rt-checkwhen">${esc(ctx.branch)} · ${dayLabel(TODAY_ISO)}, ${nowTime(ctx.T)}</p>` + `<div class="record-page">${CHECK_LISTS.map(l => listPart(ctx, l)).join('')}</div>`, {dots});
}
function daysPage(ctx, params) {
  const q = params.get('q') || '', st = params.get('st') || 'all', all = checkDays(ctx.T, ctx.branch);
  const rows = all.map(d => {
    const state = d.done === d.total ? 'done' : 'partial';
    return {text: `${dayLabel(d.date)} ${listLabel(d.list)} ${d.by}`, f: {st: state}, cells: [textCell(dayLabel(d.date)), textCell(listLabel(d.list)), numCell(`${d.done} of ${d.total}`), textCell(d.by || '—', d.at), statusCell(DAY_STATUS[state])]};
  });
  return `<div class="list-page">` + pageHead({back: BACK, title: 'Earlier days', lead: ctx.branch}) +
    filterBar({q, search: 'Search day or person', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', Object.entries(DAY_STATUS).map(([value, [, label]]) => ({value, label})))}]}) +
    pagedTable({label: 'Earlier days', cols: [['Day', 'minmax(0,1.4fr)'], ['List', 'minmax(0,1fr)'], ['Done', 'minmax(0,0.8fr)'], ['Finished by', 'minmax(0,1.4fr)'], ['Status', 'minmax(0,0.9fr)']],
      rows: shownRows(rows, {q, picked: {st}}), page: params.get('page'), noun: ['list', 'lists'], empty: all.length ? noMatch(DAYS) : {title: 'No earlier day yet', text: 'A day shows here once it has passed.', lead: 'calendar'}}) + '</div>';
}
function itemsPage(ctx, params) {
  const T = ctx.T, q = params.get('q') || '', ls = params.get('ls') || 'all';
  const rows = CHECK_LISTS.flatMap(l => checkItems(T, l.value)).map(i => ({text: i.text, f: {ls: i.list}, cells: [nameCell({title: i.text}), textCell(listLabel(i.list)), textCell(i.due),
    menuCell(`item-${i.id}`, `Actions for ${i.text}`, [{label: 'Edit item', icon: 'pencil', route: 'f69.item-form', query: {i: i.id}}, {label: 'Remove item', icon: 'trash', route: 'f69.item-removed', query: {i: i.id}, danger: true}])]}));
  return `<div class="list-page">` + pageHead({back: BACK, title: 'Checklist items', lead: 'The same for every branch', mainHtml: button({label: 'Add item', variant: 'primary', route: 'f69.item-form', lead: 'plus'})}) +
    filterBar({q, search: 'Search item', filters: [{id: 'ls', label: 'List', value: ls, options: optionsOf('Both lists', CHECK_LISTS)}]}) +
    pagedTable({label: 'Checklist items', cols: [['Item', 'minmax(0,2.4fr)'], ['List', 'minmax(0,1fr)'], ['Due by', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: shownRows(rows, {q, picked: {ls}}), page: params.get('page'), noun: ['item', 'items'], empty: rows.length ? noMatch(ITEMS) : {title: 'No item yet', text: 'Add what a branch checks each day.'}}) + '</div>';
}
function itemState(ctx, params) {
  const cur = params.get('i') ? checkItemOf(ctx.T, params.get('i')) : null;
  const pick = (k, d) => (params.has(k) ? params.get(k) : d);
  const v = {list: pick('list', cur ? cur.list : ''), text: pick('text', cur ? cur.text : ''), due: pick('due', cur ? cur.due : '').trim()};
  const e = checkItemProblems(ctx.T, v);
  const changed = !cur || v.list !== cur.list || v.text.trim() !== cur.text || v.due !== cur.due;
  return {cur, v, e, changed, ok: !Object.keys(e).length && changed};
}
function itemPage(ctx, params) {
  const st = itemState(ctx, params);
  if (params.get('i') && !st.cur) return missingPage({label: 'Checklist items', route: ITEMS}, 'Item not found', 'Open an item from Checklist items.');
  const err = k => (params.get('check') === '1' || (params.get(k) || '') !== '' ? st.e[k] || '' : '');
  const list = choiceField({id: 'list', label: 'List (required)', value: st.v.list, placeholder: 'Choose a list', options: CHECK_LISTS, error: err('list')});
  const text = editable(formField({id: 'f-text', label: 'What to check (required)', value: st.v.text, error: err('text')}), 'f-text', 'text');
  const due = editable(formField({id: 'f-due', label: 'Due by (required)', value: st.v.due, helper: '24-hour time, for example 08:00.', error: err('due')}), 'f-due', 'due');
  return formShell({back: {label: 'Checklist items', route: ITEMS}, title: st.cur ? 'Edit item' : 'Add item', lead: subOf(), cards: formCard('Item', `<div class="form-grid">${list}${text}${due}</div>`),
    main: button({label: st.cur ? 'Save changes' : 'Save item', variant: 'primary', route: 'f69.item-saving', query: {i: st.cur ? st.cur.id : '', list: st.v.list, text: st.v.text, due: st.v.due, v: String(ctx.T.seq.check), run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.changed ? 'Complete the highlighted fields' : 'Nothing has changed'})});
}

// A tick is saved at once, and the page is drawn again with who ticked it and when.
let current = null;
document.addEventListener('change', e => {
  const box = e.target.closest && e.target.closest('[data-check]');
  if (!box || !current) return;
  setTick(current.T, box.dataset.check, current.branch, box.checked, by());
  showMain(homePage(current));
  const again = document.querySelector(`[data-check="${box.dataset.check}"]`);
  if (again) again.focus();
});

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const T = ctx.T, mg = canManage(ctx);
    current = ctx;
    if (route.startsWith('f69.item') && !mg) { goTo(HOME, {}); return; }
    switch (route) {
      case 'f69.finishing': goTo(HOME, finishList(T, params.get('list'), ctx.branch, by()) ? {saved: 'finished'} : {}); return;
      case 'f69.item-saving': {
        const st = itemState(ctx, params);
        if (!st.ok || params.get('run') !== '1' || (!st.cur && params.get('v') !== String(T.seq.check))) { goTo(ITEMS, {}); return; }
        saveCheckItem(T, {id: st.cur ? st.cur.id : '', ...st.v}, by());
        goTo(ITEMS, {saved: st.cur ? 'saved' : 'added'});
        return;
      }
      case 'f69.item-removed': goTo(ITEMS, removeCheckItem(T, params.get('i'), by()) ? {saved: 'removed'} : {}); return;
    }
    showMain(route === DAYS ? daysPage(ctx, params) : route === ITEMS ? itemsPage(ctx, params) : route === 'f69.item-form' ? itemPage(ctx, params) : homePage(ctx));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}

mount({defaultRoute: HOME, render});
