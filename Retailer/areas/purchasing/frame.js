// Shared frame of the Purchasing pages (owner, 25 Nov 2026; design system 27 Nov, samples system/look/ order, inventory and putaway): one
// shell (the same branch frame and the signed-in person as Products and Inventory), the title "Purchasing" with "New order" and the three
// dots, the tabs, a product's cell, the documents part with our own upload, the person switch, and the data every page reads: the purchasing
// store, the inventory store and the catalog.
import {goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, toast, dropdown, emptyBlock, pager as pagerHtml} from '../../components/ui.js';
import {sectionNav} from '../../components/section-nav.js';
import {loadJson} from '../../components/data.js';
import {loadAll as loadStores, catalogOf, applyStored} from '../../components/pricing-data.js';
import {loadPurchasing, actorOf, addDocument, removeDocument, docHost, showDate, suppliersFor, needOf, draftOf, DOC_TYPES, DOC_LIMIT, DOC_MAX_BYTES} from '../../components/purchasing-data.js';
import {pageHead, moreMenu, nameCell, part, panel, upload} from '../../components/retail-parts.js';
import {recordPage} from '../../components/list-parts.js';

export {filterBar, optionsOf, shownRows, pagedTable, noMatch, twoCell, textCell, numCell, statusCell, linkCell, actCell, menuCell, factsPanel, historyTable, recordHead, recordPage, textLink} from '../../components/list-parts.js';

let ctxPromise = null;
// The stores are read on every call, so a product added or a stock line changed a moment ago is there.
export function loadCtx() {
  if (!ctxPromise) {
    ctxPromise = Promise.all([loadJson('catalog.json'), loadStores()]).then(([cat, [pricing, demo]]) => ({cat, pricing, demo, P: loadPurchasing(), branch: cat.branch}));
  }
  return ctxPromise.then(c => ({...c, products: catalogOf(c.pricing, c.cat.products).map(p => applyStored(c.pricing, p))}));
}
export const productOf = (ctx, code) => ctx.products.find(p => p.code === code) || {code, name: code, category: '', unit: 'Unit'};
export const liveProducts = ctx => ctx.products.filter(p => !p.archived);

let builtFor = null;
// standIn: the person the prototype shows as signed in while a decision is made in their name (components/deciders.js, as=approver).
export function buildFrame(ctx, route, standIn = null) {
  const who = standIn || actorOf();
  const key = who.name;
  if (builtFor === key && document.getElementById('content')) return;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + ctx.branch, user: who.role, who: standIn ? who.name : who.role, content: '<div id="content"></div>'});
  bindShell();
  builtFor = key;
}

/* ---------- the head of the Purchasing tabs ---------- */
// "New order" is the next step on every tab; every other action of the area is behind the three dots. main: false leaves the button out (an
// empty list carries its own).
// action: a tab's own main button, in place of New order.
export function purchasingHead(ctx, {main = true, action = '', tab = ''} = {}) {
  const P = ctx.P;
  const todo = liveProducts(ctx).some(p => suppliersFor(P, p.code).length && needOf(P, ctx.demo, p.code).net > 0 && !draftOf(P, p.code));
  const dots = [
    todo ? {label: 'Prepare orders from the need', icon: 'bag', route: 'f30.order-all'} : null,
    {label: 'New supplier', icon: 'plus', route: 'f29.supplier-new'},
    tab === 'suppliers' ? {label: 'Save a price list', icon: 'upload', route: 'f73.price-list'} : null,
    {label: 'Purchasing rules', icon: 'settings', route: 'f29.rules'},
  ];
  return pageHead({title: 'Purchasing', lead: subOf(ctx), mainHtml: action || (main ? button({label: 'New order', variant: 'primary', route: 'f31.po-new', lead: 'plus'}) : ''), menuHtml: moreMenu('page-more', 'Purchasing actions', dots)});
}
// A tab's page: the head, the tabs, then its parts at the full width.
export const purchasingList = (ctx, tab, body, options) => `<div class="list-page">${purchasingHead(ctx, {...options, tab})}${tabs(tab)}${body}</div>`;
// A record or step that is not there: say so, and where it is opened from.
export const missingPage = ({back, title, text}) => recordPage(pageHead({back, title}), emptyBlock({title, text, action: button({label: `Back to ${back.label}`, variant: 'secondary', route: back.route, query: back.query})}));

// The first column of a table of products: the photo, the name and a line under it. The name opens the product, or the page given with it.
export const productCell = (ctx, {product, name = '', sub = '', route = '', query = null, sr = ''}) => {
  const p = ctx.products.find(x => x.code === product);
  return nameCell({title: name || (p ? p.name : product), sub, image: (p && p.image) || '', sr, ...(route ? {route, query} : p ? {route: 'f12.view-product-details', query: {product}} : {})});
};
export const wordOf = p => (p.unit === 'Kilogram' ? 'kg' : 'units');

// The search and filters above a list (the same as Purchase orders and Inventory): the search box and the dropdowns in one toolbar.
// key: the address parameter of the search, for a page with two lists that are searched apart.
export const searchField = (params, placeholder, key = 'q') => `<div class="field"><label for="${key}">Search</label><input class="input" id="${key}" data-param="${key}" data-commit placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" autocomplete="off" value="${esc(params.get(key) || '')}"></div>`;
export const supplierDropdown = (ctx, params) => dropdown({id: 'sup', label: 'Supplier', param: 'sup', value: params.get('sup') || 'all', defaultShowsLabel: true,
  options: [{value: 'all', label: 'All suppliers'}, ...ctx.P.suppliers.map(s => ({value: s.code, label: s.name}))]});
export const toolbar = (params, placeholder, dropdowns = '', key = 'q') => `<div class="toolbar fixed-search">${searchField(params, placeholder, key)}${dropdowns}</div>`;
export const clearFilters = keys => `<button class="btn btn-secondary" type="button" data-set="${keys.map(k => k + '=' + (k === 'q' ? '' : 'all')).join('&')}">Clear filters</button>`;
export const hasText = (q, ...texts) => !q || texts.join(' ').toLowerCase().includes(q);
export const termOf = params => (params.get('q') || '').trim().toLowerCase();

// Paging, the same as Products and Inventory: one page of rows, then the pager under the table (the count alone when everything fits one page).
// key is the address parameter of the page, noun the plural word in the summary.
export const PAGE_SIZE = 5;
export function paged(rows, params, key, noun, singular, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const page = Math.min(Math.max(1, parseInt(params.get(key) || '1', 10) || 1), pages);
  const from = (page - 1) * size + 1, to = Math.min(rows.length, page * size);
  const prev = button({label: 'Previous', variant: 'secondary', disabled: page <= 1, ...(page > 1 ? {set: `${key}=${page - 1}`} : {})});
  const next = button({label: 'Next', variant: 'secondary', disabled: page >= pages, ...(page < pages ? {set: `${key}=${page + 1}`} : {})});
  const label = noun[0].toUpperCase() + noun.slice(1);
  const summary = pages > 1 ? `${from}–${to} of ${rows.length} ${noun}` : `${rows.length} ${rows.length === 1 ? singular : noun}`;
  return {rows: rows.slice(from - 1, to), pager: rows.length ? `<nav class="pager" aria-label="${esc(label)} pagination">${pagerHtml({summary, prev, next, pages, page, param: key, what: label})}</nav>` : ''};
}

// A field input that commits on change or Enter and keeps its value in the address.
export const editable = (html, id, param) => html.replace(`<input class="input" id="${id}"`, `<input class="input" id="${id}" data-param="${param}" data-key="${param}"`);

export function head(title, sub, actions = '') {
  return `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(sub)}</p></div>${actions ? `<div id="header-action">${actions}</div>` : ''}</div>`;
}
export const subOf = ctx => `${ctx.branch} · 18 Oct 2026`;
export const tabs = key => `<div id="sections">${sectionNav('purchasing', key)}</div>`;
export const card = (title, inner, extra = '') => `<section class="form-card"><h2 class="card-title">${esc(title)}</h2>${inner}${extra}</section>`;
export const facts = rows => `<dl class="record-facts">${rows.filter(Boolean).map(([l, v]) => `<div class="record-row"><dt>${esc(l)}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
export const fact = (l, v) => [l, esc(v)];

export function setToast(text) { const slot = document.getElementById('toast-slot'); if (slot) slot.innerHTML = text ? toast(text) : ''; }
export function showMain(html) { document.getElementById('content').innerHTML = html; }
export const ready = () => { document.body.dataset.ready = 'true'; };
export {goTo, button};

// ---- Documents: our own upload. The record keeps each file's name, size and type (not the file itself), who attached it and when; a type,
// size or name it cannot take is refused with the reason under the box.
let docProblem = '';
const redraw = () => window.dispatchEvent(new Event('grabt:state'));
export function documentsPart(host, kind, canEdit = true) {
  const docs = host.documents || [];
  const text = kind === 'order' ? 'The supplier’s quote, delivery note or invoice.' : 'The supplier’s credit note and other papers.';
  if (!canEdit && !docs.length) return part('documents', 'Documents', text, panel('<p class="muted">No document was attached.</p>'));
  const change = act => files => {
    const P = loadPurchasing(), record = docHost(P, kind, host.id);
    if (record) act(P, record, files);
    redraw();
  };
  const html = upload({id: `docs-${kind}`, label: 'Attach documents', types: Object.keys(DOC_TYPES), typesText: 'PDF, picture, spreadsheet or Word', limit: DOC_MAX_BYTES,
    max: canEdit ? DOC_LIMIT : docs.length,
    files: docs.map(d => ({name: d.name, size: d.size, note: `${d.by}, ${showDate(d.on)}`, locked: !canEdit})),
    onAdd: change((P, record, files) => { for (const f of files) docProblem = addDocument(P, record, {name: f.name, size: f.size}, actorOf(P)) || docProblem; }),
    onRemove: change((P, record, file) => removeDocument(P, record, file.name, actorOf(P)))});
  return part('documents', 'Documents', text, panel(html));
}
// After a draw: why the last file was refused, shown once.
export function showDocProblem() {
  const slot = docProblem && document.querySelector('#content .upload-problem');
  if (slot) { slot.textContent = docProblem; docProblem = ''; }
}
