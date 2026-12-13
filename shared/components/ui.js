// Shared HTML building blocks. Each one has one implementation; screens pass
// variants as arguments, never by copying markup.

import {statusIcon} from './icons.js';
import {icon as lineIcon} from '../system/icons.js';

// The customer shop keeps its own markup; the retailer app draws the parts of the design system (system/rules.js).
const isShop = () => !!globalThis.document?.body?.classList.contains('shop-page');

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
}

// variant: 'primary' | 'secondary' | 'ghost' | 'danger'. Give either route (navigates) or set ('name=value').
// query: extra parameters for the state the button opens, e.g. {run: '1'} starts a save (see the saving states).
// busy: a disabled primary that is in progress (Saving…). It keeps the primary colour, as in Figma.
// title: optional tooltip text, used for a disabled action to say why it is off (for example a screen not built yet).
// id: an element id, for a control the screen finds after it draws itself (the business logo's file picker).
// lead: an icon name (system/icons.js) for a button that starts something (add, edit, send, upload). Save, Cancel and Back have none.
// Going back is never the page's main action, so a "Back" button asked for as primary is drawn as secondary in the retailer app (26 Nov 2026).
const GOES_BACK = /^(Back($| )|Return to (assigned|cash|holds|register))/;
export function button({label, variant = 'secondary', route, set, compact = false, disabled = false, aria, product = '', query = null, busy = false, title = '', id = '', lead = '', print = false, open = ''}) {
  const demoted = variant === 'primary' && GOES_BACK.test(String(label)) && !isShop();
  if (demoted) variant = 'secondary';
  const cls = `btn btn-${variant}${compact ? ' compact' : ''}${busy ? ' is-busy' : ''}`;
  const target = route ? ` data-route-to="${esc(route)}"` : set ? ` data-set="${esc(set)}"` : open ? ` data-dialog-open="${esc(open)}"` : '';
  const queryAttr = route && query ? ` data-query="${esc(new URLSearchParams(query).toString())}"` : '';
  const label2 = aria ? ` aria-label="${esc(aria)}"` : '';
  const titleAttr = title ? ` title="${esc(title)}"` : '';
  const idAttr = id ? ` id="${esc(id)}"` : '';
  return `<button class="${cls}" type="button"${target}${queryAttr}${product ? ` data-product="${esc(product)}"` : ''}${idAttr}${label2}${titleAttr}${demoted ? ' data-goes-back' : ''}${print ? ' data-print-page' : ''}${disabled ? ' disabled' : ''}>${lead ? lineIcon(lead) : ''}${esc(label)}</button>`;
}

// A picture tile: the picture, or its placeholder when none is added. The image is named by label (its alt text); the placeholder shows
// the initials and is named by label too. One implementation for every screen that shows a picture (the business logo, the listing photo).
export function pictureTile({src = '', label, initials = ''}) {
  return src
    ? `<div class="picture-tile"><img src="${esc(src)}" alt="${esc(label)}"></div>`
    : `<div class="picture-tile is-empty" role="img" aria-label="${esc(label)}"><span aria-hidden="true">${esc(initials)}</span></div>`;
}

// A footer's primary button, with the reason it is off written under it, on the screen (not only in a hover title). Pass reason ''
// when the button is on. The footer keeps the button's own name, so the reason is text, not a second control.
export function footerPrimary(buttonHtml, reason) {
  return `<div class="footer-primary">${buttonHtml}${reason ? `<p class="field-help">${esc(reason)}</p>` : ''}</div>`;
}

// Footer links: one secondary button (or danger, when the item says so) per item, for a Back, Cancel or other action that belongs in the
// footer. Items: {label, route, variant, sr}. sr is added to the button's name, as linkAction does, so the name is unique next to the sidebar.
export function footerLinkButtons(items) {
  return items.map(l => button({label: l.label, variant: l.variant || 'secondary', route: l.route, aria: l.sr ? `${l.label} ${l.sr}` : undefined})).join('');
}

// A text link to a route (the link-action style). The label is plain text. Use this instead of writing
// data-route-to inside a page's own template, so every route is passed through here.
// sr (optional) is text read only by screen readers, added after the label so the link has a unique name (WCAG 2.4.4).
// query: the parameters the link adds to the state (for example the row's values for an edit form), as in button().
export function linkAction({route, label, className = 'link-action', sr = '', query = null}) {
  const queryAttr = query ? ` data-query="${esc(new URLSearchParams(query).toString())}"` : '';
  return `<a class="${esc(className)}" href="#" data-route-to="${esc(route)}"${queryAttr}>${esc(label)}${sr ? `<span class="sr-only"> ${esc(sr)}</span>` : ''}</a>`;
}

// Breadcrumb: describes the real hierarchy. Items are {label, route?}; the last item is the current page.
// A parent link is named "Back to <label>", so it does not share its accessible name with the sidebar link of the same page
// (AGENTS: no two visible controls share a name). The visible label is kept inside the name (WCAG 2.5.3).
export function breadcrumb(items) {
  const parts = items.map((it, i) => i === items.length - 1
    ? `<li aria-current="page">${esc(it.label)}</li>`
    // A link may carry query parameters (for example the batch), which the app adds when the link is followed.
    : `<li><a href="#" data-route-to="${esc(it.route)}"${it.query ? ` data-query="${esc(new URLSearchParams(it.query).toString())}"` : ''} aria-label="Back to ${esc(it.label)}">${esc(it.label)}</a></li>`).join('');
  return `<nav class="crumbs" aria-label="Breadcrumb"><ol>${parts}</ol></nav>`;
}

// Status badge: 16 px status icon, then the label (Figma "Status / Badge").
export function chip(tone, label) {
  return `<span class="chip ${esc(tone)}">${statusIcon(tone)}<span>${esc(label)}</span></span>`;
}

// One fact in a facts list (a dl grid cell): the label, then the value.
export function fact(label, value) {
  return `<div class="fact"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
}

// With a route the card is a link to the list it counts (24 Nov 2026), so a number is never a dead end.
export function metricCard(label, value, route = '') {
  const inner = `<div class="label">${esc(label)}</div><div class="metric">${esc(value)}</div>`;
  return route
    ? `<a class="card card-link" href="#" data-route-to="${esc(route)}">${inner}</a>`
    : `<div class="card">${inner}</div>`;
}

// Empty, loading and error blocks share one layout. action is optional HTML (a button). In the retailer app an empty screen stands in the
// place of the table, at the same width: an icon (lead), a title that says what is missing, one sentence, one button.
export function emptyBlock({title, text, action = '', lead = 'inbox'}) {
  return `<div class="empty-block" role="status">${isShop() ? '' : lineIcon(lead)}<h2>${esc(title)}</h2><p>${esc(text)}</p>${action}</div>`;
}

// Alert banner for a failed or invalid action at the top of a form. The entered values stay.
// tabindex -1 lets the page move focus to the message after a failed action (the focusable error summary, see reports/ux).
export function alert({title, text}) {
  return `<div class="alert" role="alert" tabindex="-1"><p class="alert-title">${esc(title)}</p><p class="alert-text">${esc(text)}</p></div>`;
}

// A screen that checks a form itself marks the page with this once it shows its errors. The form part (forms.js) then writes the
// approved line inside the form: how many fields need attention.
export const checkedMark = on => (on ? '<span data-checked hidden></span>' : '');

// Data table: a header row and rows. Each row is an array of cells; each cell is complete HTML
// (for example <div class="qty">…</div>), so the mobile layout can target cells directly.
// Table roles (WCAG 1.3.1) let a screen reader say each cell's column header. The grid layout and the cell markup are unchanged.
// Only the element that starts a cell gets role="cell" (a div or span).
function cellRole(html) {
  return html.replace(/^<(div|span)(?=[\s>])/, '<$1 role="cell"');
}
// labelled: every cell gets its column name as data-label, so a wide table can show the names above the values on a phone (the retailer
// app always does). The retailer app also marks each cell's kind, so the one table style can lay it out: numbers (class qty) at the right,
// the row's button, the row's three dots.
const addClass = (cell, cls) => cell.replace(/^<(div|span)([^>]*)>/, (whole, tag, attrs) => (/\sclass="/.test(attrs) ? `<${tag}${attrs.replace(/\sclass="/, ` class="${cls} `)}>` : `<${tag} class="${cls}"${attrs}>`));
const kindOf = cell => (/class="more"|dd-kebab/.test(cell) ? 'is-more' : /^<(div|span)[^>]*>(<span class="btn-row">)?<button/.test(cell) ? 'is-act' : /^<(div|span)[^>]* class="qty[ "]/.test(cell) ? 'is-num' : '');
// cols: the width of each column on a wide screen (the retailer app); without it a screen's own class lays the columns out.
export function table({label, head, rows, className = '', labelled = false, cols = null}) {
  const shop = isShop();
  const numeric = head.map((h, i) => !shop && rows.length > 0 && rows.every(cells => cells[i] !== undefined && kindOf(cells[i]) === 'is-num'));
  if (labelled || !shop) rows = rows.map(cells => cells.map((c, i) => (head[i] && /^<(div|span)(?![^>]*data-label)/.test(c) ? c.replace(/^<(div|span)/, `<$1 data-label="${esc(head[i])}"`) : c)));
  // A tick column may come first; the name beside it is then the main one.
  const first = /^<(div|span)[^>]* class="is-act[ "]/.test(String((rows[0] || [])[0])) ? 1 : 0;
  if (!shop) rows = rows.map(cells => cells.map((c, i) => { const kind = i === first ? 'is-main' : kindOf(c); return kind === 'is-num' && !numeric[i] ? c : kind ? addClass(c, kind) : c; }));
  // A column of buttons or three dots keeps its name for a screen reader only.
  const unseen = head.map((h, i) => !shop && rows.length > 0 && rows.every(cells => /^<(div|span)[^>]* class="(is-more|is-act)[ "]/.test(String(cells[i]))));
  const headHtml = `<div class="row head" role="row">${head.map((h, i) => `<span role="columnheader"${numeric[i] ? ' class="is-num"' : ''}>${unseen[i] ? `<span class="sr-only">${esc(h)}</span>` : esc(h)}</span>`).join('')}</div>`;
  if (cols) className = `cols${className ? ` ${className}` : ''}`;
  const rowsHtml = rows.map(cells => `<div class="row" role="row">${cells.map(cellRole).join('')}</div>`).join('');
  return `<section class="table${className ? " " + className : ""}" role="table" aria-label="${esc(label)}"${cols ? ` style="--cols:${esc(cols.join(' '))}"` : ''}>${headHtml}${rowsHtml}</section>`;
}

// Pager: the count on the left; Previous, page numbers and Next on the right. On a phone: Previous, "Page 1 of 4", Next.
// prev and next are HTML (buttons, or disabled buttons). pages is the count, page the current number. One page shows the count alone.
// param: the address parameter of the page, which makes each number a button; what names the list, so two lists on a page stay apart.
export function pager({summary, prev, next, pages, page, param = '', what = ''}) {
  if (pages <= 1) return `<span>${esc(summary)}</span>`;
  // Up to seven pages show every number; a longer run keeps the ends and the neighbours.
  const near = pages <= 7 ? Array.from({length: pages}, (_, i) => i + 1) : [1, page - 1, page, page + 1, pages];
  const shown = [...new Set(near)].filter(n => n >= 1 && n <= pages).sort((a, b) => a - b);
  const numbers = shown.map((n, i) => {
    const gap = i && n - shown[i - 1] > 1 ? '<span class="page-skip" aria-hidden="true">…</span>' : '';
    const current = n === page ? ' aria-current="page"' : '';
    return gap + (param ? `<button type="button" class="page" data-set="${esc(param)}=${n}" aria-label="${esc(`${what ? `${what}, page` : 'Page'} ${n}`)}"${current}>${n}</button>` : `<span class="page"${current}>${n}</span>`);
  }).join('');
  return `<span>${esc(summary)}</span><span class="pages">${prev}${numbers}<span class="page-of">Page ${page} of ${pages}</span>${next}</span>`;
}

// Loading: shown while a list loads. Text only; the page waits for a state, never a timer.
export function loadingBlock(text) {
  return `<div class="table" role="status" aria-busy="true"><p class="placeholder">${esc(text)}</p></div>`;
}

// Toast: shown after a completed action, bottom right. inline = true for static previews (gallery).
// Message card: a left-aligned card with a title, text and the state's actions (Figma empty, error and no-match list states).
// Titles and text are escaped here, so pass plain text.
export function messageCard({title, text, actions = '', lead = 'inbox'}) {
  return `<section class="form-card${isShop() ? '' : ' is-empty'}">${isShop() ? '' : lineIcon(lead)}<h2 class="card-title">${esc(title)}</h2><p class="card-text">${esc(text)}</p>` +
    (actions ? `<div class="card-actions">${actions}</div>` : '') + '</section>';
}

// Loading placeholder (Figma loading frames): a card with grey bars in rows. No text.
export function skeletonCard(rows = 3) {
  const bar = w => `<span class="skeleton" style="width:${w}"></span>`;
  const row = `<div class="skeleton-row">${bar('60%')}${bar('18%')}${bar('28%')}${bar('22%')}</div>`;
  return `<section class="form-card skeleton-card" aria-busy="true">${Array(rows).fill(row).join('')}</section>`;
}

export function toast(text, {inline = false, action = null} = {}) {
  return `<div class="toast${inline ? ' is-static' : ''}" role="status">` +
    `<span class="toast-icon">${statusIcon('success')}</span><span>${esc(text)}</span>` +
    (action ? linkAction({route: action.route, label: action.label, className: 'link-action toast-action'}) : '') +
    `<button class="toast-close" type="button" aria-label="Dismiss">×</button></div>`;
}

// Dropdown (shared dropdown standard): a trigger with a menu listbox 8 px below it.
// param = URL parameter the choice writes (optional). search = true adds a search field above
// the options (product picker); marks = 'radio' shows a selection circle on each option.
// Behaviour lives in interactions.js.
// placeholder: shown when no option is chosen (value '' or unknown). searchValue: text already in the search field.
// defaultShowsLabel: when the first option is chosen (for example "All statuses"), the trigger shows the field label
// ("Status") in the normal text colour, as in the Figma filter controls.
// showValue (a filter with defaultShowsLabel): the trigger always reads the chosen option, "All statuses" included, so the person sees what the list
// holds before they narrow it (owner, 26 Nov 2026: the Marketplace filters).
// fullWidth: the trigger and its menu are 528 wide (Figma product picker), not the default size.
// describedBy (optional) is the id of an error or help line for the trigger; invalid marks the trigger aria-invalid (WCAG 3.3.1).
export function dropdown({id, label, options, value, param = '', clears = '', search = false, searchLabel = '', searchPlaceholder = '', searchValue = '', marks = '', placeholder = '', defaultShowsLabel = false, fullWidth = false, inline = false, activeStyle = true, radio = false, describedBy = '', invalid = false, showValue = false}) {
  const current = options.find(o => o.value === value) || null;
  const isDefault = defaultShowsLabel && !showValue && current !== null && current === options[0];
  // A filter set to a value other than its first option shows as active (Figma: orange text and border).
  const active = defaultShowsLabel && activeStyle && current !== null && current !== options[0];
  const q = String(searchValue).trim().toLowerCase();
  const opts = options.map(o => {
    const hidden = q !== '' && !o.label.toLowerCase().includes(q);
    return `<li role="option" id="${id}-opt-${esc(o.value)}" data-value="${esc(o.value)}" aria-selected="${!!current && o.value === current.value}"${o.disabled ? ' aria-disabled="true"' : ''} tabindex="-1"${hidden ? ' hidden' : ''}>` +
      `${marks === 'radio' ? '<span class="mark" aria-hidden="true"></span>' : ''}<span>${esc(o.label)}</span></li>`;
  }).join('');
  const shown = isDefault ? label : (current ? current.label : placeholder);
  // A short list of short names can be shown as choices in a form (components/forms.js decides where).
  const short = !search && !defaultShowsLabel && !showValue && !inline && options.length >= 2 && options.length <= 7 &&
    options.every(o => o.value !== '') && options.reduce((n, o) => n + String(o.label).length, 0) <= 60;
  const searchHtml = search
    ? `<p class="dd-heading">${esc(searchLabel)}</p><div class="dd-search"><input class="input" id="${id}-search" data-dd-search value="${esc(searchValue)}" placeholder="${esc(searchPlaceholder)}" autocomplete="off" aria-label="${esc(searchLabel)}"></div>`
    : '';
  // Marked beside the class, so screens that restyle a menu by replacing class="dd" still find it.
  return `<div class="dd${fullWidth ? ' dd-full' : ''}${inline ? ' dd-inline' : ''}${showValue ? ' dd-shows' : ''}"${short ? ' data-short' : ''} id="${id}" data-label="${esc(label)}" data-default-label="${defaultShowsLabel && !showValue ? 'true' : 'false'}" data-filter="${defaultShowsLabel ? 'true' : 'false'}" data-active-style="${activeStyle ? 'true' : 'false'}"${param ? ` data-param="${esc(param)}"` : ''}${clears ? ` data-clears="${esc(clears)}"` : ''} data-value="${esc(current ? current.value : '')}">` +
    `<button class="dd-trigger${active ? ' is-active' : ''}" id="${id}-trigger" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="${id}-menu"${describedBy ? ` aria-describedby="${esc(describedBy)}"` : ''}${invalid ? ' aria-invalid="true"' : ''} aria-label="${esc(label)}, ${esc(shown)}"><span class="dd-value${current || isDefault ? '' : ' is-placeholder'}">${esc(shown)}</span></button>` +
    `<div class="dd-menu${radio ? ' is-radio' : ''}" id="${id}-menu" hidden>${searchHtml}<ul class="dd-list" role="listbox" aria-label="${esc(label)}">${opts}</ul></div>` +
    `</div>`;
}

// Date values are ISO (YYYY-MM-DD). Shown as "22 Oct 2026".
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

// Calendar grid for one month, Monday first. Used inside a date field's menu.
function calendarHtml(id, year, month0, selectedIso) {
  const days = new Date(year, month0 + 1, 0).getDate();
  const lead = (new Date(year, month0, 1).getDay() + 6) % 7;
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push('<span class="cal-blank" aria-hidden="true"></span>');
  for (let d = 1; d <= days; d++) {
    const iso = `${year}-${String(month0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push(`<button class="cal-day" type="button" data-date="${iso}" aria-pressed="${iso === selectedIso}"${iso === selectedIso ? ' aria-current="date"' : ''}>${d}</button>`);
  }
  const heads = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="cal-wd" aria-hidden="true">${d}</span>`).join('');
  return `<div class="cal" aria-label="${MONTH_NAMES[month0]} ${year}"><p class="cal-head">${MONTH_NAMES[month0]} ${year}</p>` +
    `<div class="cal-grid">${heads}${cells.join('')}</div></div>`;
}

// Date field (NN/g date input): a typed date, or a date picked from the calendar. The text is the main control; "Calendar" opens
// the picker. A typed date is read by parseDateText in interactions.js. The entered text stays on error.
export function dateField({id, label, value = '', placeholder = 'e.g. 22 Oct 2026', error = '', helper = '', year = 2026, month0 = 9}) {
  const describedBy = [`${id}-format`, helper ? `${id}-help` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  const text = value ? formatDate(value) : '';
  return `<div class="form-field${error ? ' has-error' : ''}">` +
    `<label for="${id}-text">${esc(label)}</label>` +
    `<div class="dd dd-date" id="${id}" data-label="${esc(label)}" data-value="${esc(value)}" data-kind="date">` +
    `<div class="date-entry">` +
    `<input class="input date-text" id="${id}-text" type="text" value="${esc(text)}" placeholder="${esc(placeholder)}" autocomplete="off" aria-describedby="${describedBy}"${error ? ' aria-invalid="true"' : ''}>` +
    `<button class="dd-trigger date-open" id="${id}-trigger" type="button" aria-haspopup="dialog" aria-expanded="false" aria-controls="${id}-menu">Calendar</button>` +
    `</div>` +
    `<div class="dd-menu dd-cal-menu" id="${id}-menu" hidden>${calendarHtml(id, year, month0, value)}</div>` +
    `</div>` +
    `<p class="field-help" id="${id}-format">Type a date such as 22 Oct 2026, or choose one from the calendar.</p>` +
    `<p class="field-error" id="${id}-typed" hidden>Enter a real date, such as 22 Oct 2026.</p>` +
    `${helper ? `<p class="field-help" id="${id}-help">${esc(helper)}</p>` : ''}` +
    `${error ? `<p class="field-error" id="${id}-error">${esc(error)}</p>` : ''}` +
    `</div>`;
}

// Dialog: hidden until openDialog(id). Escape, the Close button and backdrop click close it.
export function dialog({id, title, body = '', actions = ''}) {
  return `<div class="dialog-backdrop" id="${id}" hidden>` +
    `<div class="dialog" role="dialog" aria-modal="true" aria-labelledby="${id}-title" tabindex="-1">` +
    `<h2 id="${id}-title">${esc(title)}</h2><div class="dialog-body">${body}</div>` +
    `<div class="dialog-actions">${actions}</div></div></div>`;
}

// Tabs: one tab selected at a time; arrow keys move between tabs.
export function tabs({id, label, items, selected = 0}) {
  const tabsHtml = items.map((t, i) =>
    `<button class="tab" role="tab" type="button" id="${id}-tab-${i}" aria-controls="${id}-panel-${i}" aria-selected="${i === selected}" tabindex="${i === selected ? 0 : -1}">${esc(t.label)}</button>`
  ).join('');
  const panels = items.map((t, i) =>
    `<div role="tabpanel" id="${id}-panel-${i}" aria-labelledby="${id}-tab-${i}"${i === selected ? '' : ' hidden'}>${t.panel}</div>`
  ).join('');
  return `<div class="tabs" id="${id}" data-tabs><div class="tablist" role="tablist" aria-label="${esc(label)}">${tabsHtml}</div>${panels}</div>`;
}

// Form field: visible label, optional helper, optional error. The error stays in place.
// srHint: text read after the visible label only (for example "for row 2"), so repeated fields in one state have unique names.
export function formField({id, label, value = '', type = 'text', placeholder = '', helper = '', error = '', readonly = false, srHint = ''}) {
  const describedBy = [helper ? `${id}-help` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');
  return `<div class="form-field${error ? ' has-error' : ''}">` +
    `<label for="${id}">${esc(label)}${srHint ? ` <span class="sr-only">${esc(srHint)}</span>` : ''}</label>` +
    `<input class="input" id="${id}" type="${esc(type)}" value="${esc(value)}" placeholder="${esc(placeholder)}"` +
    `${readonly ? ' readonly' : ''}${error ? ' aria-invalid="true"' : ''}${describedBy ? ` aria-describedby="${describedBy}"` : ''}>` +
    // Figma: an invalid field shows a red status icon inside the input, at its right edge.
    `${error ? `<span class="field-icon">${statusIcon('warning')}</span>` : ''}` +
    `${helper ? `<p class="field-help" id="${id}-help">${esc(helper)}</p>` : ''}` +
    `${error ? `<p class="field-error" id="${id}-error">${esc(error)}</p>` : ''}` +
    `</div>`;
}

// Choice card for a rate (Figma discount presets): a radio card with the rate, a price and a note.
// set: the data-set value that picks it (for example pick=10). selected: the chosen card, shown with a check mark.
// tabIndex: only one card of a radio group is in the tab order (the chosen one, or the first); the others are -1 (WAI-ARIA radio group).
// key keeps the keyboard focus on this card when the screen re-renders after a choice.
export function presetRadio({title, price, note, selected = false, set, tabIndex = 0, key = ''}) {
  return `<div class="preset${selected ? ' is-selected' : ''}" role="radio" tabindex="${tabIndex}" aria-checked="${selected}" data-set="${esc(set)}"${key ? ` data-key="${esc(key)}"` : ''}>` +
    `<span class="preset-top"><span class="preset-pct">${esc(title)}</span>${selected ? checkCircle() : ''}</span>` +
    `<span class="preset-price">${esc(price)}</span><span class="preset-gp">${esc(note)}</span></div>`;
}

function checkCircle() {
  return '<svg class="icon preset-check" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="10" fill="currentColor"/>' +
    '<path d="M6 10.4l2.6 2.6L14 7.6" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
}

// Check row (a checkbox): a box, a label and a helper line. set is the data-set that toggles it.
// key (optional) names the row so the keyboard focus stays on it after the list re-renders (see mount in app.js).
export function checkRow({label, helper = '', checked = false, set, key = ''}) {
  return `<div class="check-row" role="checkbox" tabindex="0" aria-checked="${checked}" data-set="${esc(set)}"${key ? ` data-key="${esc(key)}"` : ''}>` +
    `<span class="check-box">${checked ? '<svg class="icon check-tick" viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="M5 10.4l3 3L15 6.8" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}</span>` +
    `<span class="check-text"><span class="check-label">${esc(label)}</span>${helper ? `<span class="field-help">${esc(helper)}</span>` : ''}</span></div>`;
}

// Switch row: a label and a helper line with an on/off switch at the right. A focusable role switch (Space and Enter toggle it, see components/app.js). set is
// the data-set that toggles it.
export function switchRow({label, helper = '', checked = false, set, key = ''}) {
  return `<div class="switch-row" role="switch" tabindex="0" aria-checked="${checked}" data-set="${esc(set)}"${key ? ` data-key="${esc(key)}"` : ''}>` +
    `<span class="switch-text"><span class="check-label">${esc(label)}</span>${helper ? `<span class="field-help">${esc(helper)}</span>` : ''}</span>` +
    `<span class="switch-track" aria-hidden="true"><span class="switch-thumb"></span></span></div>`;
}

// Notice above the cards (Figma banners). tone: 'info' (default), 'warning', 'success' or 'danger'. text is optional (a one-line banner).
// In the retailer app it is the design system's notice: an icon in the colour of its urgency, the title, one sentence and at most one button
// (action: html of a secondary button, never orange).
const NOTICE_ICON = {info: 'info', warning: 'alert', danger: 'errorCircle', success: 'checkCircle'};
export function notice({title, text = '', tone = 'info', action = ''}) {
  const cls = tone === 'warning' ? ' is-warning' : tone === 'success' ? ' is-success' : tone === 'danger' ? ' is-danger' : '';
  const words = `<p class="alert-title">${esc(title)}</p>${text ? `<p class="alert-text">${esc(text)}</p>` : ''}`;
  return `<div class="notice${cls}" role="status">${isShop() ? words : `${lineIcon(NOTICE_ICON[tone] || 'info')}<div class="notice-words">${words}</div>${action}`}</div>`;
}

// Stepper (Figma count): a minus button, the value and a plus button. minusSet and plusSet are the data-set values.
// valueParam (optional) makes the value typed as well as stepped (NN/g input steppers): the value is an input bound to that URL
// parameter, with its own key so the keyboard focus stays in it while the screen re-renders.
export function stepper({label, value, minusSet, plusSet, minusLabel, plusLabel, minusDisabled = false, plusDisabled = false, valueParam = ''}) {
  const shown = valueParam
    ? `<input class="input stepper-value" type="text" inputmode="numeric" autocomplete="off" aria-label="${esc(label)}" value="${esc(value)}" data-param="${esc(valueParam)}" data-key="${esc(valueParam)}">`
    : `<output class="stepper-value">${esc(value)}</output>`;
  return `<div class="stepper" role="group" aria-label="${esc(label)}">` +
    `<button class="stepper-btn" type="button" data-set="${esc(minusSet)}" aria-label="${esc(minusLabel)}"${minusDisabled ? ' disabled' : ''}>−</button>` +
    shown +
    `<button class="stepper-btn" type="button" data-set="${esc(plusSet)}" aria-label="${esc(plusLabel)}"${plusDisabled ? ' disabled' : ''}>+</button></div>`;
}

// Section tabs that are links (Team: Members, Shifts, Attendance, Tasks, Handovers). Each item goes to its route.
// active is the key of the current section; it is marked with aria-current and styled as selected.
// className: 'tablist is-filter' draws the filter row of a list (the same tabs, placed above the list).
export function linkTabs({label, items, active, className = 'tablist'}) {
  return `<nav class="${esc(className)}" aria-label="${esc(label)}">` +
    items.map(t => `<a class="tab${t.key === active ? ' is-active' : ''}" href="#" data-route-to="${esc(t.route)}"${t.query ? ` data-query="${esc(new URLSearchParams(t.query).toString())}"` : ''}${t.key === active ? ' aria-current="page"' : ''}>${esc(t.label)}${t.badge ? `<span class="tab-count" aria-hidden="true">${esc(t.badge)}</span><span class="sr-only"> (${esc(t.badge)} open)</span>` : ''}</a>`).join('') +
    `</nav>`;
}
