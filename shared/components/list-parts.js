// The parts of a list and of a record page that every retailer area shares (design system, system/rules.js): the cells of a table, the one
// list (search and filters that start on all, the table at the full width, five rows to a page), the facts card and the history table.
import {esc, button, chip, table, dropdown, pager, emptyBlock} from './ui.js';
import {moreMenu, panel, facts, wide, pageHead} from './retail-parts.js';
import {showDate} from './demo-data.js';

/* ---------- words ---------- */
export const unitsText = n => `${n} ${Math.abs(n) === 1 ? 'unit' : 'units'}`;
export const money = n => `${n < 0 ? '−' : ''}SAR ${Math.abs(Number(n)).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
// "17 Oct 2026" or "2026-10-17" as a number that sorts.
const MONTH = {Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12};
export function dayKey(text) {
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(text || '');
  if (iso) return Number(iso[1] + iso[2] + iso[3]);
  const m = /^(\d{1,2}) (\w{3}) (\d{4})/.exec(text || '');
  return m ? Number(m[3]) * 10000 + MONTH[m[2]] * 100 + Number(m[1]) : 0;
}
export const dayText = text => (/^\d{4}-/.test(text || '') ? showDate(text.slice(0, 10)) : text || '');

/* ---------- cells ---------- */
const lines = (strong, small) => `<span class="cell-words"><strong>${esc(strong)}</strong>${small ? `<small>${esc(small)}</small>` : ''}</span>`;
export const twoCell = (strong, small = '') => `<div>${lines(strong, small)}</div>`;
export const textCell = (text, sub = '') => `<div>${sub ? lines(text, sub) : esc(text)}</div>`;
export const numCell = (value, sub = '') => `<div class="qty">${sub ? `<span class="cell-words"><span>${esc(value)}</span><small>${esc(sub)}</small></span>` : esc(value)}</div>`;
// One status word and dot; note: one short line under it (who and when).
export const statusCell = ([tone, word], note = '') => `<div>${note ? `<span class="cell-words">${chip(tone, word)}<small>${esc(note)}</small></span>` : chip(tone, word)}</div>`;
export const linkCell = (text, route, query, sr = '') => (route
  ? `<div><a class="link-action name-link" href="#" data-route-to="${esc(route)}"${query ? ` data-query="${esc(new URLSearchParams(query).toString())}"` : ''}>${esc(text)}${sr ? `<span class="sr-only"> ${esc(sr)}</span>` : ''}</a></div>`
  : `<div><span class="muted">${esc(text)}</span></div>`);
export const actCell = b => `<div>${b ? button({...b, variant: b.variant || 'secondary'}) : ''}</div>`;
// A row with nothing to do keeps its empty place, so the column stays a column of menus.
export const menuCell = (id, label, items) => (items.filter(Boolean).length ? `<div>${moreMenu(id, label, items)}</div>` : '<div class="is-more"></div>');

/* ---------- the one list ---------- */
// The search box and the filters. filters: [{id, label, param, value, options: [{value, label}]}]; every filter starts on "all".
// term: the address word the search writes to, when q already means something else on that page. A filter with always: true is a choice that
// is never "all", so its pill shows what is chosen.
export function filterBar({q = '', search = 'Search', term = 'q', filters = []}) {
  return `<div class="toolbar fixed-search"><div class="field"><label for="${term}">Search</label><input class="input" id="${term}" data-param="${term}" data-commit placeholder="${esc(search)}" autocomplete="off" value="${esc(q)}"></div>` +
    filters.map(f => dropdown({id: f.id, label: f.label, param: f.param || f.id, value: f.value, options: f.options, ...(f.always ? {showValue: true} : {defaultShowsLabel: true})})).join('') + '</div>';
}
export const optionsOf = (all, list) => [{value: 'all', label: all}, ...list.map(x => (typeof x === 'string' ? {value: x, label: x} : x))];
const matches = (row, q) => !q || String(row.text || '').toLowerCase().includes(q.trim().toLowerCase());
// The rows a search and the filters leave. row: {text, f: {field: value, or the values it answers to}, cells}. picked: {field: value}.
export const shownRows = (rows, {q = '', picked = {}}) => rows.filter(r => matches(r, q) && Object.entries(picked).every(([k, v]) => v === 'all' || [].concat((r.f || {})[k]).includes(v)));

export const PAGE = 5;
// The table and its page numbers. cols: [[head, width]]; noun: ['batch', 'batches']; empty is the block shown in place of the table.
// totalled: the table's totals follow it, so a single page draws no line between them.
export function pagedTable({label, cols, rows, page = 1, param = 'page', noun = ['record', 'records'], empty = null, totalled = false, foot = '', total = 0}) {
  if (!rows.length) return empty ? emptyBlock(empty) + foot : '';
  const pages = Math.max(1, Math.ceil(rows.length / PAGE)), at = Math.min(Math.max(1, Number(page) || 1), pages);
  const from = (at - 1) * PAGE, shown = rows.slice(from, from + PAGE);
  const step = (name, to, off) => button({label: name, variant: 'secondary', ...(off ? {disabled: true} : {set: `${param}=${to}`}), aria: `${name} page, ${label}`});
  const count = total > rows.length ? `${rows.length} of ${total} ${noun[1]}` : pages === 1 ? `${rows.length} ${rows.length === 1 ? noun[0] : noun[1]}` : `${from + 1}–${from + shown.length} of ${rows.length} ${noun[1]}`;
  const body = table({label, head: cols.map(c => c[0]), cols: cols.map(c => c[1]), rows: shown.map(r => r.cells)});
  if (totalled && pages === 1) return body;
  return body +
    `<nav class="pager" aria-label="${esc(`Pagination, ${label}`)}">${pager({summary: count, prev: step('Previous', at - 1, at === 1), next: step('Next', at + 1, at === pages), pages, page: at, param, what: label})}${foot}</nav>`;
}
// What shows in place of a table that has nothing: nothing matches, or nothing yet.
// query: what stays when the search and filters are cleared (the period, say).
export const noMatch = (route, query) => ({title: 'Nothing matches', text: 'Try another word, or clear the search and filters.', action: button({label: 'Clear search and filters', variant: 'secondary', route, query}), lead: 'search'});

/* ---------- the page of one record ---------- */
// One back link, the photo and name, the status with one line beside it, at most one orange button, the three dots, then its parts.
export function recordHead({back, title, state = null, line = '', image, mainHtml = '', menuHtml = ''}) {
  return pageHead({back, title, image, leadHtml: `${state ? chip(state[0], state[1]) : ''}${line ? `<span>${esc(line)}</span>` : ''}`, mainHtml, menuHtml});
}
// The facts of a record in white panels, beside the part's name. list: [[name, value, 'html'?]]; empty values are left out.
export const factsPanel = list => panel(facts(list.filter(x => x && x[1] !== '' && x[1] !== undefined && x[1] !== null).map(([name, value, kind]) => [name, kind === 'html' ? value : esc(value)])));
export const leadFigures = list => panel(`<div class="lead-figures">${list.map(([value, name, soon]) => `<p><strong${soon ? ' class="is-soon"' : ''}>${esc(value)}</strong><span>${esc(name)}</span></p>`).join('')}</div>`);
export const textLink = (label, route, query) => `<a class="link-action" href="#" data-route-to="${esc(route)}"${query ? ` data-query="${esc(new URLSearchParams(query).toString())}"` : ''}>${esc(label)}</a>`;
// The history of a record: what happened, when, by whom and the units. events: [{what, when, by, units}], newest first.
// units: false for a thing that counts no units (an order, a return).
export function historyTable(events, {label = 'History', title = 'History', text = 'Everything that happened to it.', page = 1, param = 'hp', units = true} = {}) {
  const rows = events.map((e, i) => ({e, i, k: dayKey(e.when)})).sort((a, b) => b.k - a.k || a.i - b.i)
    .map(({e}) => ({cells: [`<div><span class="cell-words"><strong>${esc(e.what)}</strong>${e.note ? `<small>${esc(e.note)}</small>` : ''}</span></div>`, textCell(dayText(e.when) || '—'), textCell(e.by || '—'), ...(units ? [numCell(e.units ?? '—')] : [])]}));
  const body = rows.length ? pagedTable({label, cols: [['What happened', 'minmax(0,2.2fr)'], ['When', 'minmax(0,1fr)'], ['By', 'minmax(0,1.2fr)'], ...(units ? [['Units', 'minmax(0,0.7fr)']] : [])], rows, page, param, noun: ['entry', 'entries']})
    : emptyBlock({title: 'Nothing recorded yet', text: units ? 'Moves, holds and counts of this stock show here.' : 'Each step shows here with who took it.', lead: 'history'});
  return wide('history', title, text, body);
}
// A record's page.
export const recordPage = (head, ...parts) => `<div class="record-page">${head}${parts.filter(Boolean).join('')}</div>`;
// A record or step that is not there: say so, and where it is opened from.
export const missingPage = (back, title, text) => recordPage(pageHead({back, title}), emptyBlock({title, text, action: button({label: `Back to ${back.label}`, variant: 'secondary', route: back.route, query: back.query})}));

/* ---------- forms ---------- */
// A part of a form: its name, one sentence if it needs it, and its fields.
export const formCard = (title, html, text = '') => `<section class="form-card"><h2 class="card-title">${esc(title)}</h2>${text ? `<p class="card-text">${esc(text)}</p>` : ''}${html}</section>`;
// A field whose value comes from a list (a menu, or choices when the list is short).
export const choiceField = ({id, label, value, options, param = id, error = '', help = '', placeholder = 'Choose', ...rest}) => `<div class="form-field${error ? ' has-error' : ''}"><p class="field-label">${esc(label)}</p>${dropdown({id, label, param, value, options, placeholder, fullWidth: true, ...rest})}${error ? `<p class="field-error">${esc(error)}</p>` : help ? `<p class="field-help">${esc(help)}</p>` : ''}</div>`;
// Cancel, then the main action.
export const formFooter = (cancel, main) => `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: cancel.route, query: cancel.query})}${main}</div>`;
// A form: one back link, the title, a message if there is one, its parts, and Cancel then the main action.
export const formShell = ({back, title, lead = '', note = '', cards, cancel = back, main}) => pageHead({back, title, lead}) + note + `<div class="stack">${cards}</div>` + formFooter(cancel, main);
