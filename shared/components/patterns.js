// Page patterns: a form page, a list page and a confirmation page. Built from the shared parts in ui.js.
// Each page has one primary action. Field errors stay in place and keep the draft.
import {esc, emptyBlock} from './ui.js';

// List page: heading with one header action, a summary row, a toolbar (search and filters),
// the list and the pager. Screens fill the ids: sub, header-action, metrics, list, pager.
// Options (all off by default): headerInset moves the header actions in from the content edge; cardGap20 sets
// the metric cards 20 apart; fixedSearch gives the search field a fixed width (Figma inventory toolbar).
// searchWidth: 'products' (720) sets the search width for the Figma products toolbar; the default fixed width is the inventory one.
export function listPage({title, toolbar, metrics = true, headerInset = false, cardGap20 = false, fixedSearch = false, searchWidth = '', nav = ''}) {
  return `<div class="list-page"><div class="page-head"><div><h1>${esc(title)}</h1><p id="sub"></p></div><div id="header-action"${headerInset ? ' class="page-actions"' : ''}></div></div>` +
    nav +
    (metrics ? `<section class="cards${cardGap20 ? ' gap-20' : ''}" id="metrics" aria-label="Summary"></section>` : '') +
    `<div class="toolbar${fixedSearch ? ' fixed-search' : ''}${searchWidth ? ' search-' + searchWidth : ''}">${toolbar}</div>` +
    `<div id="list"></div>` +
    `<nav class="pager" id="pager" aria-label="Pagination"></nav></div>`;
}

// Form page: breadcrumb, heading, an optional banner (failed or invalid action), a card of fields,
// and the footer: secondary action on the left, primary action on the right.
// crumbs, banner: HTML. fields: HTML (formField and dateField calls, in grid order).
// lead: HTML card above the form card (for example a summary of the batch). cardText: a line under the card title.
// footerInset: 'wide' or 'narrow' moves the primary action in from the content edge, as in the Figma frames.
// gridCenter: a field in a row sits centred on the row (Figma add stock, record expiry); default is top-aligned.
// cardBanner: a message inside the card under its title (Figma: the expiry error on add stock).
// phoneCrumbs: false hides the breadcrumb on phones (Figma add stock 375 frame has none).
export function formPage({crumbs = '', title, sub = '', banner = '', lead = '', cardTitle = '', cardText = '', fields, primary, secondary = '', footerInset = '', gridCenter = false, phoneCrumbs = true, cardBanner = '', footerBelow = ''}) {
  return `<div class="form-page${phoneCrumbs ? '' : ' no-phone-crumbs'}">` +
    (crumbs ? crumbs : '') +
    `<div class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<p>${esc(sub)}</p>` : ''}</div></div>` +
    lead +
    banner +
    `<section class="form-card">${cardTitle ? `<h2 class="card-title">${esc(cardTitle)}</h2>` : ''}` +
    cardBanner +
    `${cardText ? `<p class="card-text">${esc(cardText)}</p>` : ''}<div class="form-grid${gridCenter ? ' is-center' : ''}">${fields}</div></section>` +
    `<div class="form-footer${footerInset ? ' is-inset-' + footerInset : ''}">${secondary}${primary}</div>` +
    footerBelow +
    `</div>`;
}

// Confirmation page: says the action is done and gives one way back to the list it came from.
export function confirmationPage({title, text, action}) {
  return emptyBlock({title, text, action});
}
