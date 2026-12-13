// The retailer app's shared parts, as approved in the design system (system/rules.js; samples in system/look/). Every retailer screen builds
// its title, menus, tables' first column, figures, cards, charts, upload and confirmation from these, so one part looks and works the same
// everywhere. Tables, statuses, buttons, page numbers, notices and empty screens are the helpers in ui.js. The customer shop does not load
// this file. Values handed in as "html" are ready markup; every other value is plain text and escaped here.
import {esc, button, dialog, breadcrumb} from './ui.js';
import {icon} from '../system/icons.js';

export {icon};

// What a button or link does: open a state, set a value on this one, or open a dialog.
function action({route = '', query = null, set = '', open = '', close = false, print = false}) {
  return (route ? ` data-route-to="${esc(route)}"` : '') + (route && query ? ` data-query="${esc(new URLSearchParams(query).toString())}"` : '') +
    (set ? ` data-set="${esc(set)}"` : '') + (open ? ` data-dialog-open="${esc(open)}"` : '') + (close ? ' data-dialog-close' : '') + (print ? ' data-print-page' : '');
}

/* ---------- photos and names ---------- */

const PHOTOS = new URL('../areas/shop/img/products/', import.meta.url).pathname;
// Where a product's picture is: a shop photo by its file name, or a photo the retailer uploaded (kept as a data address).
export const photoSrc = file => (/^(data:|https?:)/.test(String(file)) ? file : `${PHOTOS}${file}-thumb.jpg`);
// A product's photo; a quiet box where there is none (a product without a photo is a fault the design check reports).
export const photo = (file, cls = '') => file
  ? `<img class="photo${cls ? ` ${cls}` : ''}" src="${esc(photoSrc(file))}" alt="" decoding="async">`
  : `<span class="photo is-none${cls ? ` ${cls}` : ''}">${icon('box')}</span>`;

// The first column of a table: the picture (image: '' draws the empty box, leave it out for no picture), the name and one line under it.
// With a route the whole of it opens the thing; sr is added to the link's name when two rows share a title.
export function nameCell({title, sub = '', image, route = '', query = null, sr = ''}) {
  const inner = `${image === undefined ? '' : photo(image)}<span class="cell-words"><strong${route ? ' class="name"' : ''}>${esc(title)}${sr ? `<span class="sr-only"> ${esc(sr)}</span>` : ''}</strong>${sub ? `<small class="sub">${esc(sub)}</small>` : ''}</span>`;
  return route ? `<div><a class="name-cell" href="#"${action({route, query})}>${inner}</a></div>` : `<div><span class="name-cell">${inner}</span></div>`;
}

// A tick box in its own first column, to act on several rows at once. The page's orange button acts on the ticked ones.
export const tickCell = (value, label) => `<div class="is-act"><label class="rt-tick"><input type="checkbox" data-pick="${esc(value)}" aria-label="${esc(label)}"><i aria-hidden="true">${icon('check')}</i></label></div>`;
// One choice out of a few, each with a line that explains it. list: [{value, title, note, off}]; a choice that is off says why in its note.
// shown: the name stands above the choices. row: they stand side by side where there is room.
export const choiceCards = (name, label, list, picked = '', {shown = false, row = false} = {}) => `<fieldset class="rt-options${row ? ' is-row' : ''}${shown ? ' is-named' : ''}"><legend class="${shown ? 'field-label' : 'sr-only'}">${esc(label)}</legend><div class="rt-option-list">${list.map(c =>
  `<label class="rt-option${c.off ? ' is-off' : ''}"><input type="radio" name="${esc(name)}" value="${esc(c.value)}"${c.off ? ' disabled' : ''}${picked === c.value ? ' checked' : ''}><i aria-hidden="true"></i><span><strong>${esc(c.title)}</strong>${c.note ? `<small>${esc(c.note)}</small>` : ''}</span></label>`).join('')}</div></fieldset>`;

/* ---------- a change, figures, cards, parts of a page ---------- */

// A change: the colour says whether it is good for the shop (good, bad, plain), the arrow says which way the number moved (up, down, '').
export const change = (tone, way, text) => `<b class="change is-${tone}">${way ? icon(way === 'up' ? 'arrowUp' : 'arrowDown') : ''}<span>${way ? `<span class="sr-only">${way === 'up' ? 'Up ' : 'Down '}</span>` : ''}${esc(text)}</span></b>`;

// Up to four figures on the open page. Each: {name, value, move (change html), note, route, query}. A figure with a route opens its list.
export function figures(label, list) {
  return `<section class="figures" aria-label="${esc(label)}">${list.map(f => {
    const inner = `<span class="figure-name">${esc(f.name)}</span><strong>${esc(f.value)}</strong>${f.move || f.note ? `<small>${f.move ? `${f.move} ` : ''}${esc(f.note || '')}</small>` : ''}`;
    return f.route ? `<a class="figure" href="#"${action(f)}>${inner}</a>` : `<p class="figure">${inner}</p>`;
  }).join('')}</section>`;
}

export const panel = (html, cls = '') => `<div class="panel${cls ? ` ${cls}` : ''}">${html}</div>`;
export const panelHead = (title, sub = '', endHtml = '') => `<header class="panel-head"><div><h2>${esc(title)}</h2>${sub ? `<p>${esc(sub)}</p>` : ''}</div>${endHtml}</header>`;

// The facts card: a small name above each value, three to a row. list: [[name, value html]].
export const facts = list => `<dl class="terms">${list.map(([term, html]) => `<div><dt>${esc(term)}</dt><dd>${html}</dd></div>`).join('')}</dl>`;

// Work waiting: most urgent first, a dot, the thing, when it is due and one button on each line.
// rows: {tone: 'danger'|'warning'|'info', title, count, line, text, when, action, route, query}; line is what is read, title names the row.
const URGENT = {danger: 'Act now', warning: 'Soon'};
export const workList = (rows, cls = '') => `<ul class="home-work${cls}"${cls.includes('is-more') ? ' hidden' : ''}>${rows.map(r => {
  const line = r.line || r.title;
  return `<li class="dash-row is-${r.tone}" data-title="${esc(r.title)}"${r.count === undefined ? '' : ` data-count="${r.count}"`}><i class="home-dot" aria-hidden="true"></i><div class="home-what"><p class="item-name">${esc(line)}</p><p class="row-meta">${URGENT[r.tone] ? `<span class="sr-only">${URGENT[r.tone]}. </span>` : ''}${esc(r.text)}</p></div>` +
    `<span class="home-when">${esc(r.when || '')}</span>${button({label: r.action, variant: 'secondary', compact: true, route: r.route, query: r.query, aria: `${r.action}: ${line}`})}</li>`;
}).join('')}</ul>`;

// A card or a form part of a page: its name and one sentence on the left, its content on the right. Never a table (use wide).
export const part = (id, title, text, html, actionHtml = '') => `<section class="part" aria-labelledby="${id}-title"><div class="part-name"><h2 id="${id}-title">${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}${actionHtml}</div><div class="part-body" id="${id}">${html}</div></section>`;

// A part that holds a table: its name above, the table at the full width.
export const wide = (id, title, text, html) => `<section class="wide-part" aria-labelledby="${id}-title"><header><h2 id="${id}-title">${esc(title)}</h2>${text ? `<p>${esc(text)}</p>` : ''}</header><div class="wide-body" id="${id}">${html}</div></section>`;

// Totals under a table: one row each, the value at the right. rows: [[name, value, 'total'?]].
export const totals = rows => `<dl class="totals">${rows.map(([name, value, kind]) => `<div${kind === 'total' ? ' class="is-total"' : ''}><dt>${esc(name)}</dt><dd>${esc(value)}</dd></div>`).join('')}</dl>`;

/* ---------- the head of a page and the three dots ---------- */

// The three dots: every action that is not the main button. items: [{label, icon, route, query, set, open, danger}]. Only actions that work.
// An item that cannot be undone (danger) goes last, in red. An empty list draws nothing.
export function moreMenu(id, label, items) {
  const list = items.filter(Boolean).sort((a, b) => Number(!!a.danger) - Number(!!b.danger));
  if (!list.length) return '';
  return `<div class="more"><button type="button" class="more-dots" id="${id}" data-menu aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label)}">${icon('more')}</button>` +
    `<div class="more-pop" role="menu" aria-labelledby="${id}" hidden>${list.map(i =>
      `<button type="button" role="menuitem" tabindex="-1"${i.danger ? ' class="is-danger"' : ''}${action(i)}>${icon(i.icon)}<span>${esc(i.label)}</span></button>`).join('')}</div></div>`;
}

// One title, one line under it, at most one orange button (mainHtml) and the three dots on the far side. image: the thing's photo.
// back: {label, route, query}, the one link to the parent of a record or form page. leadHtml: the line under the title when it holds a status.
export function pageHead({title, lead = '', leadHtml = '', kicker = '', image, back = null, mainHtml = '', menuHtml = ''}) {
  const under = leadHtml ? `<p class="head-state">${leadHtml}</p>` : lead ? `<p>${esc(lead)}</p>` : '';
  return (back ? breadcrumb([back, {label: title}]) : '') +
    `<div class="page-head is-parts">${image === undefined ? '' : photo(image, 'is-large')}<div class="head-words">${kicker ? `<p class="page-kicker">${esc(kicker)}</p>` : ''}<h1>${esc(title)}</h1>${under}</div>` +
    (mainHtml ? `<div class="head-main">${mainHtml}</div>` : '') + menuHtml + '</div>';
}

/* ---------- the confirmation window ---------- */

// Only before an action that is final or cannot be undone. The title asks and names the thing; one or two sentences say the effect; Cancel,
// then the action in the same words ("Keep …" when the action is itself a cancel). danger: it cannot be undone. yes: {label, route, query, set}.
// no: the word of the other button, or {label, route, query} when keeping goes back to another address.
export function ask({id, title, text, yes, no = 'Cancel', danger = false}) {
  const kind = danger ? 'danger' : 'primary';
  return dialog({id, title, body: `<p>${esc(text)}</p>`,
    actions: (typeof no === 'string' ? `<button class="btn btn-secondary" type="button" data-dialog-close data-initial>${esc(no)}</button>` : button({variant: 'secondary', ...no})) +
      (yes ? button({label: yes.label, variant: kind, route: yes.route, query: yes.query, set: yes.set}) : '')});
}

/* ---------- charts ---------- */

// Columns over time. One series needs no legend; with an earlier period the legend names both. The readout follows the pointer.
export function columns({id, label, data, format, total, totalLabel, series = ['This period'], second = 'Before', strong = -1}) {
  const top = Math.max(...data.flatMap(d => d.values)) || 1;
  return `<figure class="cols-chart" id="${id}" data-total="${esc(total)}" data-total-label="${esc(totalLabel)}">` +
    `<p class="readout" aria-live="polite"><strong>${esc(total)}</strong><span>${esc(totalLabel)}</span></p>` +
    (series.length > 1 ? `<figcaption class="legend">${series.map((s, i) => `<span><i class="is-s${i}"></i>${esc(s)}</span>`).join('')}</figcaption>` : '') +
    `<div class="chart-cols${data.length > 10 ? ' is-dense' : ''}${series.length > 1 ? ' is-pair' : ''}" role="group" aria-label="${esc(label)}">${data.map((d, i) => {
      const said = d.values.map((v, j) => `${series.length > 1 ? `${series[j].toLowerCase()} ` : ''}${format(v)}`).join(', ');
      const bars = d.values.map((v, j) => ({v, j})).reverse().map(({v, j}) => `<i class="is-s${j}${v ? '' : ' is-zero'}" style="height:${v / top * 100}%"></i>`).join('');
      return `<button type="button" class="chart-col${i === strong ? ' is-strong' : ''}" data-value="${esc(format(d.values[0]))}" data-label="${esc(series.length > 1 ? `${d.long}. ${second}: ${format(d.values[1])}` : d.long)}" aria-label="${esc(`${d.long}: ${said}`)}"><span>${bars}</span><small>${esc(d.short)}</small></button>`;
    }).join('')}</div></figure>`;
}

// One whole in parts: a single bar with each part named and counted under it. parts: [{name, value, text, tone, note}].
export function split(label, parts) {
  const total = parts.reduce((n, p) => n + p.value, 0) || 1;
  return `<figure class="split" aria-label="${esc(label)}"><div class="split-bar" aria-hidden="true">${parts.filter(p => p.value).map(p => `<i class="is-${p.tone}" style="flex-grow:${p.value}"></i>`).join('')}</div>` +
    `<ul>${parts.map(p => `<li><span><i class="is-${p.tone}" aria-hidden="true"></i>${esc(p.name)}</span><strong>${esc(p.text)}</strong><small>${esc(p.note ?? `${Math.round(p.value / total * 100)}%`)}</small></li>`).join('')}</ul></figure>`;
}

// Named amounts, longest first, each with a bar. list: [{name, value, text}].
export function bars(label, list) {
  const top = Math.max(...list.map(l => l.value)) || 1;
  return `<ul class="bars" aria-label="${esc(label)}">${list.map(l => `<li><span>${esc(l.name)}</span><span class="bar-line" aria-hidden="true"><i style="width:${l.value / top * 100}%"></i></span><strong>${esc(l.text)}</strong></li>`).join('')}</ul>`;
}

/* ---------- our own file upload ---------- */

const MB = 1024 * 1024;
export const sizeText = n => n >= MB ? `${Number((n / MB).toFixed(1))} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
const uploads = new Map(); // id -> {files, onAdd, onRemove}

const fileRows = files => files.map((f, i) => `<li>${f.url ? `<img class="photo" src="${esc(f.url)}" alt="">` : `<span class="photo is-none">${icon('file')}</span>`}<span class="cell-words"><strong>${esc(f.name)}</strong><small>${esc([f.size ? sizeText(f.size) : '', f.note || ''].filter(Boolean).join(' · '))}</small></span>` +
  (f.locked ? '' : `<button type="button" class="more-dots" data-drop-file="${i}" aria-label="Remove ${esc(f.name)}">${icon('trash')}</button>`) + '</li>').join('');

// files: what is already attached [{name, size, note, url, locked}]. onAdd(list of accepted File objects) and onRemove(file, index) let a screen
// store them; without them the part keeps its own list. types: endings, such as ['pdf', 'jpg'].
export function upload({id, label, types, typesText, max = 5, limit = 5 * MB, files = [], onAdd = null, onRemove = null}) {
  uploads.set(id, {files: files.slice(), onAdd, onRemove});
  const many = max > 1;
  return `<div class="upload${files.length >= max ? ' is-full' : ''}" data-upload="${id}" data-max="${max}" data-limit="${limit}" data-types="${types.join(',')}">` +
    `<label class="drop" for="${id}">${icon('upload')}<span><strong>Drop ${many ? 'files' : 'a file'} here or <u>browse</u></strong><small>${esc(typesText)} · up to ${sizeText(limit)}${many ? ` each, ${max} at most` : ''}</small></span>` +
    `<input type="file" id="${id}" accept="${types.map(t => `.${t}`).join(',')}"${many ? ' multiple' : ''} aria-label="${esc(label)}" aria-describedby="${id}-problem"></label>` +
    `<p class="upload-problem" id="${id}-problem" role="alert"></p><ul class="upload-files" aria-label="Attached files">${fileRows(files)}</ul></div>`;
}

function takeFiles(box, chosen) {
  const id = box.dataset.upload, kept = uploads.get(id);
  if (!kept) return;
  const max = Number(box.dataset.max), limit = Number(box.dataset.limit), types = box.dataset.types.split(',');
  const list = max === 1 ? [] : kept.files.slice();
  const accepted = [];
  let problem = '';
  for (const file of chosen) {
    const type = file.name.split('.').pop().toLowerCase();
    if (!types.includes(type)) problem = `${file.name} is not a file type we take.`;
    else if (file.size > limit) problem = `${file.name} is over ${sizeText(limit)}.`;
    else if (list.length >= max) problem = `Only ${max} ${max === 1 ? 'file' : 'files'}. Remove one first.`;
    else if (list.some(f => f.name === file.name && f.size === file.size)) problem = `${file.name} is already attached.`;
    else { list.push({name: file.name, size: file.size, note: 'added just now', url: file.type.startsWith('image/') ? URL.createObjectURL(file) : ''}); accepted.push(file); }
  }
  kept.files = list;
  box.querySelector('.upload-files').innerHTML = fileRows(list);
  box.classList.toggle('is-full', list.length >= max);
  box.querySelector('.upload-problem').textContent = problem;
  if (accepted.length) kept.onAdd?.(accepted);
}

function dropFile(box, index) {
  const kept = uploads.get(box.dataset.upload);
  const [gone] = kept.files.splice(index, 1);
  box.querySelector('.upload-files').innerHTML = fileRows(kept.files);
  box.classList.remove('is-full');
  box.querySelector('.upload-problem').textContent = '';
  box.querySelector('input[type="file"]').focus();
  kept.onRemove?.(gone, index);
}

/* ---------- behaviour, bound once ---------- */

let bound = false;
// A form saved with something missing: the line above the buttons says what, and how many; goToMissing() takes the person to the first
// field. names: the missing fields in the order they are on the form.
export const missingLine = names => (names.length ? `<p class="form-missing" role="alert">${names.length === 1 ? '1 field to complete' : `${names.length} fields to complete`}: ${esc(names.join(', ').toLowerCase())}.</p>` : '');
export function goToMissing(root = document) {
  const field = root.querySelector('.form-field.has-error, .field.has-error');
  const target = field && field.querySelector('input:not([type="hidden"]), textarea, select, button');
  if (!target) return;
  field.scrollIntoView({block: 'center'});
  target.focus({preventScroll: true});
}

export function bindParts() {
  if (bound) return;
  bound = true;
  // "Print this page" in the three dots: the browser's own print window.
  document.addEventListener('click', e => { if (e.target.closest('[data-print-page]')) setTimeout(() => window.print(), 0); });
  // The three dots.
  const items = menu => [...menu.querySelectorAll('.more-pop > button:not(:disabled)')];
  const shut = (menu, back = false) => {
    const trigger = menu.querySelector('[data-menu]');
    menu.querySelector('.more-pop').hidden = true; trigger.setAttribute('aria-expanded', 'false');
    if (back) trigger.focus();
  };
  const shutAll = except => document.querySelectorAll('.more').forEach(m => { if (m !== except) shut(m); });
  const open = menu => {
    shutAll(menu);
    const pop = menu.querySelector('.more-pop'), trigger = menu.querySelector('[data-menu]');
    pop.classList.remove('is-up'); pop.hidden = false; trigger.setAttribute('aria-expanded', 'true');
    const bar = document.querySelector('.tabbar'), foot = innerHeight - (bar && bar.offsetParent !== null ? bar.offsetHeight : 0);
    pop.classList.toggle('is-up', pop.getBoundingClientRect().bottom > foot && trigger.getBoundingClientRect().top > pop.offsetHeight);
    items(menu)[0]?.focus({preventScroll: true});
  };
  document.addEventListener('click', e => {
    const trigger = e.target.closest('.more > [data-menu]');
    if (trigger) { const menu = trigger.parentElement; if (menu.querySelector('.more-pop').hidden) open(menu); else shut(menu, true); return; }
    // A choice closes the menu; focus goes back to the dots, so a window it opens can return there.
    const item = e.target.closest('.more-pop > button');
    if (item) { shut(item.closest('.more'), true); return; }
    shutAll();
  }, true);
  document.addEventListener('keydown', e => {
    const menu = e.target.closest?.('.more'); if (!menu || menu.querySelector('.more-pop').hidden) return;
    const list = items(menu), at = list.indexOf(e.target);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(menu, true); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); list[(at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus(); }
    if (e.key === 'Tab') shut(menu);
  });
  // Charts: the readout shows the column under the pointer or the cursor.
  const read = col => document.querySelectorAll('.cols-chart').forEach(f => {
    const mine = col && f.contains(col) ? col : null;
    f.querySelector('.readout strong').textContent = mine ? mine.dataset.value : f.dataset.total;
    f.querySelector('.readout span').textContent = mine ? mine.dataset.label : f.dataset.totalLabel;
  });
  for (const type of ['pointerover', 'focusin']) document.addEventListener(type, e => read(e.target.closest?.('.chart-col')));
  document.addEventListener('focusout', e => { if (e.target.closest?.('.chart-col')) read(); });
  // Upload: browse, drop, remove.
  document.addEventListener('change', e => {
    const box = e.target.closest?.('.upload'); if (!box || e.target.type !== 'file') return;
    takeFiles(box, [...e.target.files]); e.target.value = '';
  });
  for (const type of ['dragover', 'dragleave', 'drop']) document.addEventListener(type, e => {
    const box = e.target.closest?.('.upload'); if (!box) return;
    e.preventDefault(); box.classList.toggle('is-over', type === 'dragover');
    if (type === 'drop') takeFiles(box, [...e.dataTransfer.files]);
  });
  document.addEventListener('click', e => {
    const at = e.target.closest('.upload [data-drop-file]');
    if (at) dropFile(at.closest('.upload'), Number(at.dataset.dropFile));
  });
}
