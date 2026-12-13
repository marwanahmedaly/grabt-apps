// Shared frame of the store-driven Sales pages (owner, 25 Nov 2026; design system 27 Nov, samples system/look/ sales and registers): the
// branch shell with the signed-in person, the title "Sales" with "New sale" and the three dots, the tabs, the page of a record that is not
// there, the status words, and the data every page reads: the sales store, the inventory store and the catalog.
import {shellHtml, bindShell} from '../../components/shell.js';
import {sectionNav} from '../../components/section-nav.js';
import {loadJson} from '../../components/data.js';
import {loadAll as loadStores, catalogOf, applyStored} from '../../components/pricing-data.js';
import {chip, button, emptyBlock} from '../../components/ui.js';
import {pageHead, moreMenu, nameCell} from '../../components/retail-parts.js';
import {recordPage} from '../../components/list-parts.js';
import {hereName} from '../../components/place.js';
import {loadSales, CURRENT_USER, saleStatus, openSessions, openableRegisters} from '../../components/sales-data.js';

export {filterBar, optionsOf, shownRows, pagedTable, noMatch, twoCell, textCell, numCell, statusCell, linkCell, actCell, menuCell, factsPanel, recordHead, recordPage, textLink} from '../../components/list-parts.js';
export {subOf, hasText, termOf, editable, setToast, showMain, ready, goTo, card} from '../purchasing/frame.js';

let ctxPromise = null;
// The stores are read on every call, so a stock line or a price changed a moment ago is there.
export function loadCtx() {
  if (!ctxPromise) {
    ctxPromise = Promise.all([loadJson('catalog.json'), loadStores()]).then(([cat, [pricing, demo]]) => ({cat, pricing, demo, S: loadSales(), branch: cat.branch}));
  }
  return ctxPromise.then(c => ({...c, products: catalogOf(c.pricing, c.cat.products).map(p => applyStored(c.pricing, p))}));
}
export const productOf = (ctx, code) => ctx.products.find(p => p.code === code) || {code, name: code, unit: 'Unit'};
// The first column of a table of products: the photo, the name and a line under it. With open, the name opens the product.
export const productCell = (ctx, {product, name, sub = '', open = true, sr = ''}) => {
  const p = ctx.products.find(x => x.code === product);
  return nameCell({title: name, sub, image: (p && p.image) || '', sr, ...(open && p ? {route: 'f12.view-product-details', query: {product}} : {})});
};

export function buildFrame(ctx, route) {
  if (document.getElementById('content')) return;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + ctx.branch, user: CURRENT_USER.role, who: CURRENT_USER.name, content: '<div id="content"></div>'});
  bindShell();
}

// The status of a sale: [tone, words].
const SALE_STATE = {paid: ['success', 'Paid'], 'partly refunded': ['neutral', 'Partly refunded'], refunded: ['neutral', 'Refunded']};
export const saleState = (S, sale) => SALE_STATE[saleStatus(S, sale)];
export const statusChip = (S, sale) => chip(...saleState(S, sale));

/* ---------- the head of the Sales tabs ---------- */
// The one orange button is the next step at the till: a new sale on the person's own register (or the only open one), Checkout when several
// are open, or opening a register when none is.
function nextStep(S, tab) {
  const live = openSessions(S), openable = openableRegisters(S);
  const mine = live.find(s => s.openedBy === CURRENT_USER.name) || (live.length === 1 ? live[0] : null);
  if (mine) return {label: 'New sale', route: 'f44.pos-start', query: {reg: mine.register}, lead: 'plus'};
  if (live.length) return tab === 'checkout' ? null : {label: 'New sale', route: 'f44.pos-home', lead: 'plus'};
  return openable.length ? {label: 'Open register', route: 'f46.session-open', query: openable.length === 1 ? {reg: openable[0].id} : {}, lead: 'till'} : null;
}
// main: false leaves the button out (an empty list carries its own).
export function salesHead(ctx, tab, {main = true} = {}) {
  const S = ctx.S, step = main ? nextStep(S, tab) : null;
  const dots = [
    S.baskets.length ? {label: `Open sales (${S.baskets.length})`, icon: 'receipt', route: 'f44.pos-home'} : null,
    {label: 'Start a return', icon: 'undo', route: 'f45.ret-find'},
    {label: 'Start an exchange', icon: 'move', route: 'f45.exch-find'},
    {label: 'Find a receipt', icon: 'receipt', route: 'f42.receipt-find'},
    openableRegisters(S).length && !(step && step.route === 'f46.session-open') ? {label: 'Open a register', icon: 'till', route: 'f46.session-open'} : null,
    {label: 'New register', icon: 'plus', route: 'f43.register-form'},
  ];
  return pageHead({title: 'Sales', lead: `${hereName()} · 18 Oct 2026`, mainHtml: step ? button({...step, variant: 'primary'}) : '', menuHtml: moreMenu('page-more', 'Sales actions', dots)});
}
// A tab's page: the head, the tabs, then its parts at the full width.
export const tabs = key => `<div id="sections">${sectionNav('sales', key)}</div>`;
export const salesList = (ctx, tab, body, options) => `<div class="list-page">${salesHead(ctx, tab, options)}${tabs(tab)}${body}</div>`;

/* ---------- Customers: its own place in the menu (owner, 13 Dec 2026) ---------- */
// main is the tab's one orange button; dots are its other actions.
export function customersList(ctx, tab, body, {main = '', dots = []} = {}) {
  const all = [...dots, {label: 'Loyalty points rule', icon: 'tag', route: 'f61.points'}];
  return `<div class="list-page">${pageHead({title: 'Customers', lead: `${hereName()} · 18 Oct 2026`, mainHtml: main, menuHtml: moreMenu('page-more', 'Customer actions', all)})}<div id="sections">${sectionNav('customers', tab)}</div>${body}</div>`;
}
// A record or step that is not there: say so, and where it is opened from.
export const missingPage = ({back, title, text}) => recordPage(pageHead({back, title}), emptyBlock({title, text, action: button({label: `Back to ${back.label}`, variant: 'secondary', route: back.route, query: back.query})}));
