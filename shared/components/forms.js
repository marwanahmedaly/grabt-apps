// The approved form pattern (owner, 27 Nov 2026; sample system/look/?s=product) for every retailer form. Screens keep building their fields as
// before; after each draw this dresses a form: one panel, the name of each part beside its fields, short lists shown as choices, only optional
// fields marked, "SAR" and units inside the field, a calendar icon in a date field, and a main button that can be pressed and says what is
// missing. The customer shop does not load this file.
import {icon} from './icons.js';

const CONTROLS = 'input:not([type="hidden"]), textarea, .dd:not(.dd-kebab), [role="radio"], [role="checkbox"], [role="switch"]';
// What a form does not take in: the breadcrumb, the title and the tabs above it, and a table that stands between two forms (.form-stop).
const HEAD = 'h1, nav, .crumbs, .page-head, .tablist, .form-stop';
const STARTS = '.stack, .form-card, .form-grid';

let attempted = '';   // the state whose main button was pressed with something missing
let pressed = false;  // the main button was pressed, and the screen may answer by refusing the save
let observer = null;
let bound = false;

const stateName = () => new URLSearchParams(location.search).get('state') || location.pathname;
// "Full name" reads "the full name" inside a sentence; a name that starts with capitals (VAT) keeps them.
const inSentence = text => {
  const t = text.replace(/\s*\((required|optional)\)/i, '');
  return /^[A-Z]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1);
};
const shown = el => el.getClientRects().length > 0;
// A name that is a question or ends on a joining word ("What it was for", "Opens at") does not fit after "Enter the".
const asks = (verb, name) => {
  const t = name.replace(/\s*\((required|optional)\)/i, '').replace(/[?.:]+$/, '');
  return /^(what|how|where|when|why|who|which)\b|\b(at|on|in|by|from|to|for|of|until|with)$/i.test(t) ? `Fill in “${t}”.` : `${verb} the ${inSentence(t)}.`;
};

/* ---------- the panel and its parts ---------- */

function wrap(footer) {
  if (footer.closest('.form-panel, .entry, .dialog, .dialog-backdrop')) return;
  const members = [];
  for (let el = footer.previousElementSibling; el && el.id !== 'toast-slot' && !el.matches(HEAD) && !el.querySelector(HEAD); el = el.previousElementSibling) members.unshift(el);
  // A message above the first part stays above the form.
  while (members.length && !members[0].matches(STARTS) && !members[0].querySelector(STARTS)) members.shift();
  const holdsControls = members.some(m => m.matches(CONTROLS) || m.querySelector(CONTROLS));
  if (!holdsControls) return;
  const panel = document.createElement('div');
  panel.className = 'form-panel';
  members[0].before(panel);
  panel.append(...members, footer);
}

function part(card) {
  if (card.dataset.part) return;
  card.dataset.part = 'true';
  const title = card.querySelector(':scope > .card-title');
  const wide = !title || card.querySelector('.table, table');
  if (wide) { card.classList.add('form-part', 'is-wide'); return; }
  card.classList.add('form-part');
  const intro = document.createElement('div'), fields = document.createElement('div');
  intro.className = 'part-intro';
  fields.className = 'part-fields';
  const rest = [...card.children].filter(c => c !== title);
  // A line of explanation right under the name stays with the name, when fields follow it.
  const help = rest.length > 1 && rest[0].matches('p.card-text') ? rest.shift() : null;
  intro.append(title, ...(help ? [help] : []));
  fields.append(...rest);
  card.append(intro, fields);
}

// A list that stands alone among the fields gets a field box of its own, so it has the reserved line under it like every other field.
function hold(dd) {
  const holder = document.createElement('div');
  holder.className = 'form-field is-held';
  dd.before(holder);
  holder.append(dd);
}

/* ---------- labels, units, dates and short lists ---------- */

// "(required)" goes, "(optional)" stays quiet, "SAR" and the unit ("days", "%", "units") move into the field.
const UNIT = /^(days|%|units|packs|cases|minutes|hours|km)$/i;
function label(el) {
  if (el.dataset.label !== undefined || el.dataset.dressed) return;
  const node = [...el.childNodes].find(n => n.nodeType === 3 && n.textContent.trim());
  if (!node) return;
  el.dataset.dressed = 'true';
  let text = node.textContent, prefix = '', suffix = '', optional = false;
  text = text.replace(/\s*\(([^()]*)\)/g, (whole, inner) => {
    const words = inner.split(',').map(w => w.trim());
    if (!words.some(w => /^(required|optional|SAR|SAR before tax)$/i.test(w) || UNIT.test(w))) return whole;
    const keep = [];
    words.forEach(w => {
      if (/^required$/i.test(w)) return;
      if (/^optional$/i.test(w)) { optional = true; return; }
      if (/^SAR$/.test(w)) { prefix = 'SAR'; return; }
      if (/^SAR before tax$/.test(w)) { prefix = 'SAR'; keep.push('before tax'); return; }
      if (UNIT.test(w)) { suffix = w; return; }
      keep.push(w);
    });
    return keep.length ? ` (${keep.join(', ')})` : '';
  });
  node.textContent = text;
  const box = el.closest('.form-field, .field') || el.parentElement;
  if (optional) {
    const mark = document.createElement('span');
    mark.className = 'optional';
    mark.textContent = ' (optional)';
    node.after(mark);
    box.dataset.optional = 'true';
  }
  const input = el.htmlFor ? document.getElementById(el.htmlFor) : null;
  if (input && (prefix || suffix)) affix(input, prefix, suffix);
}

function affix(input, prefix, suffix) {
  if (input.parentElement.classList.contains('affix')) return;
  const holder = document.createElement('span');
  holder.className = 'affix';
  input.before(holder);
  [['affix-pre', prefix], ['affix-post', suffix]].forEach(([cls, text]) => {
    if (!text) return;
    const unit = document.createElement('span');
    unit.className = cls;
    unit.id = `${input.id || 'field'}-${cls}`;
    unit.textContent = text;
    holder.append(unit);
    input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), unit.id].filter(Boolean).join(' '));
  });
  const pre = holder.querySelector('.affix-pre');
  if (pre) pre.after(input); else holder.prepend(input);
}

function date(button) {
  if (button.dataset.dressed) return;
  button.dataset.dressed = 'true';
  button.innerHTML = `${icon('calendar')}<span class="sr-only">Calendar</span>`;
  const help = document.getElementById(button.closest('.dd').id + '-format');
  if (help) help.classList.add('sr-only');
}

// The visible name above a list, when there is one: without it the choices would stand with no name.
function nameAbove(dd) {
  const box = dd.closest('.form-field, .field') || dd.parentElement;
  const name = box.querySelector(':scope > label, :scope > .field-label, :scope > legend');
  return name && !name.classList.contains('sr-only') ? name : null;
}

function choices(dd) {
  if (!dd.hasAttribute('data-short') || dd.closest('.table, table, .row') || !nameAbove(dd)) return;
  dd.classList.add('as-choices');
  dd.querySelector('.dd-menu').hidden = false;
  // More than three choices take the whole line.
  if (dd.querySelectorAll('[role="option"]').length > 3) dd.closest('.form-field, .field')?.classList.add('span-all');
  const options = [...dd.querySelectorAll('[role="option"]')];
  const held = options.find(o => o.getAttribute('aria-selected') === 'true') || options[0];
  options.forEach(o => { o.tabIndex = o === held ? 0 : -1; o.dataset.key = o.id; });
}

/* ---------- what is missing ---------- */

const nameOf = (control, box) => {
  const el = (control.labels && control.labels[0]) || box.querySelector(':scope > label, :scope > .field-label, :scope > legend');
  const text = el ? [...el.childNodes].filter(n => !(n.classList && (n.classList.contains('sr-only') || n.classList.contains('optional')))).map(n => n.textContent).join('') : (control.getAttribute('aria-label') || '');
  return text.replace(/\s+/g, ' ').trim();
};

// The fields that are empty or wrong: [{box, control, message}]. message is '' when the screen already says what is wrong.
export function missing(panel) {
  const found = new Map();
  const add = (control, text) => {
    const box = control.closest('.form-field, .field') || control.parentElement;
    if (found.has(box)) return;
    const own = box.querySelector(':scope > .field-error:not([hidden]):not(.form-missing)');
    if (!own && (box.dataset.optional || text === null)) return;
    found.set(box, {box, control, message: own ? '' : text});
  };
  panel.querySelectorAll('input, textarea, .dd:not(.dd-kebab):not(.dd-date), [role="radiogroup"]').forEach(el => {
    if (el.matches('input, textarea')) {
      // An empty opening time means closed (the field says so), so it is never missing.
      if (['hidden', 'search', 'checkbox', 'radio', 'file'].includes(el.type) || el.matches('[data-dd-search]') || el.readOnly || el.placeholder === 'Closed' || !shown(el)) return;
      const box = el.closest('.form-field, .field') || el.parentElement;
      const name = nameOf(el, box);
      const empty = el.value.trim() === '';
      const message = !empty ? null : el.matches('.date-text') ? 'Choose a date.' : name ? asks('Enter', name) : 'Fill this in.';
      if (empty || el.getAttribute('aria-invalid') === 'true' || box.classList.contains('has-error')) add(el, message);
      return;
    }
    if (el.matches('.dd')) {
      const trigger = el.querySelector('.dd-trigger');
      const control = el.classList.contains('as-choices') ? el.querySelector('[role="option"][tabindex="0"]') : trigger;
      if (!control || !shown(control)) return;
      const box = el.closest('.form-field, .field') || el.parentElement;
      const empty = !el.dataset.value && !!el.querySelector('.dd-value.is-placeholder');
      const name = nameOf(control === trigger ? trigger : el, box) || el.dataset.label || '';
      const ask = el.querySelector('.dd-value.is-placeholder')?.textContent.trim() || '';
      const words = /^choose/i.test(ask) ? `${ask.replace(/\.+$/, '')}.` : name ? asks('Choose', name) : 'Choose one.';
      if (empty || box.classList.contains('has-error')) add(control, empty ? words : null);
      return;
    }
    const radios = [...el.querySelectorAll('[role="radio"]')];
    if (radios.length && shown(radios[0]) && !radios.some(r => r.getAttribute('aria-checked') === 'true')) add(radios[0], 'Choose one.');
  });
  // Several boxes to tick under one name: none ticked is missing.
  new Set([...panel.querySelectorAll('.check-row[role="checkbox"]')].map(c => c.parentElement)).forEach(group => {
    const boxes = [...group.querySelectorAll(':scope > [role="checkbox"]')];
    if (boxes.length > 1 && shown(boxes[0]) && !boxes.some(b => b.getAttribute('aria-checked') === 'true')) add(boxes[0], 'Choose at least one.');
  });
  return [...found.values()];
}

function showMissing(panel, list) {
  panel.querySelectorAll('.form-missing, .form-banner').forEach(el => el.remove());
  panel.querySelectorAll('[data-missing]').forEach(el => { el.removeAttribute('aria-invalid'); el.removeAttribute('data-missing'); });
  panel.querySelectorAll('.is-missing').forEach(el => el.classList.remove('is-missing'));
  if (!list.length) return;
  list.forEach((m, i) => {
    if (!m.message) return;
    m.box.classList.add('is-missing');
    const line = document.createElement('p');
    line.className = 'field-error form-missing';
    line.id = `form-missing-${i}`;
    line.textContent = m.message;
    m.box.append(line);
    m.control.setAttribute('aria-invalid', 'true');
    m.control.dataset.missing = 'true';
    m.control.setAttribute('aria-describedby', [...new Set([...(m.control.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean), line.id])].join(' '));
  });
  // With one field the message under it says it all; with more, the top of the form counts them (sample: Add product).
  count(panel, list.length);
}

// The line at the top of the form: an icon, how many fields, and that nothing is saved. It is written only when the number changes.
function count(panel, n) {
  const old = panel.querySelector(':scope > .form-banner');
  if (old && old.dataset.count === String(n)) return;
  old?.remove();
  if (n < 2) return;
  const banner = document.createElement('p');
  banner.className = 'form-banner';
  banner.dataset.count = String(n);
  banner.setAttribute('role', 'status');
  banner.innerHTML = `${icon('errorCircle')}<span><strong>${n} fields need your attention.</strong> Nothing is saved yet.</span>`;
  panel.prepend(banner);
}

// A main button that is off only because something is missing can be pressed, and then says what. One that is off for another reason
// (a rule of the business, a save in progress) stays off.
function mainButton(panel, list) {
  const main = panel.querySelector('.form-footer .btn-primary');
  if (!main || main.classList.contains('is-busy') || !main.disabled || !list.length) return;
  main.disabled = false;
  main.dataset.blocked = 'true';
}

/* ---------- after each draw ---------- */

export function dressForms(root = document.getElementById('app')) {
  if (!root) return;
  if (attempted && attempted !== stateName()) attempted = '';
  root.querySelectorAll('.form-footer').forEach(wrap);
  root.querySelectorAll('.form-panel').forEach(panel => {
    panel.querySelectorAll('.form-card').forEach(part);
    panel.querySelectorAll('.form-grid > .dd:not(.dd-inline):not(.dd-kebab)').forEach(hold);
    panel.querySelectorAll('label, .field-label, legend').forEach(label);
    panel.querySelectorAll('input[data-prefix], input[data-suffix]').forEach(i => affix(i, i.dataset.prefix || '', i.dataset.suffix || ''));
    panel.querySelectorAll('.date-open').forEach(date);
    panel.querySelectorAll('.dd').forEach(choices);
    const list = missing(panel);
    mainButton(panel, list);
    if (attempted) showMissing(panel, list);
    else if (root.querySelector('[data-checked]') || new URLSearchParams(location.search).get('check') === '1') count(panel, panel.querySelectorAll('.field-error:not([hidden]):not(:empty)').length);
    // A screen that checks for itself shows its own errors: the first field to fix takes the cursor, once.
    const wrong = pressed && list.find(m => m.box.querySelector(':scope > .field-error:not([hidden])'));
    if (wrong) { pressed = false; setTimeout(() => wrong.control.focus(), 0); }
  });
  observer?.takeRecords();
}

export function watchForms() {
  const root = document.getElementById('app');
  if (!root || bound) return;
  bound = true;
  // A screen may redraw a part of itself, or switch its main button, without a new state.
  observer = new MutationObserver(() => dressForms(root));
  observer.observe(root, {childList: true, subtree: true, attributes: true, attributeFilter: ['disabled']});
  // Anything the person does next ends the wait for an answer to the main button.
  const moved = () => { pressed = false; };
  document.addEventListener('pointerdown', moved, true);
  document.addEventListener('input', moved, true);
  document.addEventListener('click', e => {
    if (e.target.closest?.('.form-panel > .form-footer .btn-primary, .form-panel > .form-footer .form-more')) pressed = true;
    const main = e.target.closest && e.target.closest('.form-panel [data-blocked]');
    if (!main) return;
    const panel = main.closest('.form-panel');
    const list = missing(panel);
    if (!list.length) { main.removeAttribute('data-blocked'); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    pressed = false;
    attempted = stateName();
    showMissing(panel, list);
    observer.takeRecords();
    list[0].control.focus();
  }, true);
  const again = () => { if (attempted) queueMicrotask(() => dressForms(root)); };
  document.addEventListener('input', again);
  document.addEventListener('change', again);
}
