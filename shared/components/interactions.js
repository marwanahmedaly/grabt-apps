// Shared interactions: dropdown menus, date calendars, dialogs and tabs. One implementation each.
// Choices from a dropdown or calendar fire a bubbling 'change' event on the .dd element
// (value on dd.value). app.js turns that into a URL parameter.

let bound = false;
let openDd = null;          // the open dropdown (.dd element) or null
let dialogOpener = null;    // element that opened the current dialog

const menuOf = dd => dd.querySelector('.dd-menu');
const triggerOf = dd => dd.querySelector('.dd-trigger');
// Visible options only: a search filter hides the rest.
const optionsOf = dd => Array.from(menuOf(dd).querySelectorAll('[role="option"]')).filter(o => !o.hidden);

function openDropdown(dd, focusSelected) {
  if (openDd && openDd !== dd) closeDropdown(false);
  menuOf(dd).hidden = false;
  triggerOf(dd).setAttribute('aria-expanded', 'true');
  openDd = dd;
  if (focusSelected) {
    const search = menuOf(dd).querySelector('[data-dd-search]');
    if (search) { search.focus(); return; }
    const sel = menuOf(dd).querySelector('[aria-selected="true"]') || optionsOf(dd)[0];
    if (sel) sel.focus();
    else (menuOf(dd).querySelector('.cal-day[aria-current="date"]') || menuOf(dd).querySelector('.cal-day') || triggerOf(dd)).focus();
  }
}

// restoreFocus true: focus goes back to the trigger (Escape, choosing an option).
// false: outside click or Tab, focus is already somewhere else.
function closeDropdown(restoreFocus) {
  if (!openDd) return;
  const dd = openDd;
  openDd = null;
  menuOf(dd).hidden = true;
  triggerOf(dd).setAttribute('aria-expanded', 'false');
  const search = menuOf(dd).querySelector('[data-dd-search]');
  if (search) { search.value = ''; filterOptions(dd, ''); }
  if (restoreFocus) triggerOf(dd).focus();
}

function filterOptions(dd, text) {
  const q = text.trim().toLowerCase();
  menuOf(dd).querySelectorAll('[role="option"]').forEach(o => {
    o.hidden = q !== '' && !o.textContent.toLowerCase().includes(q);
  });
}

// Sets the chosen value and label without firing change. Used by screens to sync state.
export function setDropdown(id, value) {
  const dd = document.getElementById(id);
  if (!dd) return;
  const opt = optionsOf(dd).find(o => o.dataset.value === value) || optionsOf(dd)[0];
  menuOf(dd).querySelectorAll('[role="option"]').forEach(o => o.setAttribute('aria-selected', String(o === opt)));
  dd.dataset.value = opt.dataset.value;
  dd.value = opt.dataset.value;
  const label = dd.dataset.label;
  // The first option shows the field label when the dropdown was built with defaultShowsLabel.
  const isDefault = dd.dataset.defaultLabel === 'true' && opt === optionsOf(dd)[0];
  const shown = isDefault ? label : opt.textContent;
  triggerOf(dd).querySelector('.dd-value').textContent = shown;
  // A real choice no longer reads as an empty field.
  if (opt.dataset.value) triggerOf(dd).querySelector('.dd-value').classList.remove('is-placeholder');
  triggerOf(dd).setAttribute('aria-label', label + ', ' + shown);
  // A filter set to a value other than its first option shows as active.
  triggerOf(dd).classList.toggle('is-active', dd.dataset.filter === 'true' && dd.dataset.activeStyle !== 'false' && opt !== optionsOf(dd)[0]);
}

// Date fields: sets the ISO value and the shown text ("22 Oct 2026") without firing change.
export function setDate(id, iso, shown) {
  const dd = document.getElementById(id);
  if (!dd) return;
  dd.dataset.value = iso || '';
  dd.value = iso || '';
  // The typed text shows the date; the calendar button may also carry a value label (a dropdown-style trigger).
  const text = document.getElementById(id + '-text');
  if (text) text.value = iso ? shown : '';
  const span = triggerOf(dd).querySelector('.dd-value');
  if (span) {
    span.textContent = shown;
    span.classList.toggle('is-placeholder', !iso);
  }
  menuOf(dd).querySelectorAll('.cal-day').forEach(b => {
    const on = b.dataset.date === iso;
    b.setAttribute('aria-pressed', String(on));
    if (on) b.setAttribute('aria-current', 'date'); else b.removeAttribute('aria-current');
  });
}

// User choice: sets the value and fires change, unless it is already the value.
function choose(dd, value) {
  const changed = dd.dataset.value !== value;
  setDropdown(dd.id, value);
  closeDropdown(true);
  if (changed) dd.dispatchEvent(new Event('change', {bubbles: true}));
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function chooseDate(dd, iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const shown = `${d} ${MONTHS[m - 1]} ${y}`;
  const changed = dd.dataset.value !== iso;
  setDate(dd.id, iso, shown);
  closeDropdown(true);
  if (changed) dd.dispatchEvent(new Event('change', {bubbles: true}));
}

// A typed date (NN/g date input) is read as day first: 22 Oct 2026, 22 October 2026, 22/10/2026, 22-10-2026, 22.10.2026 or 2026-10-22.
// Returns the ISO date, or null when the text is not a real date (31 Feb is not).
const MONTH_INDEX = {jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12};
export function parseDateText(text) {
  const t = String(text || '').trim().toLowerCase();
  let y, m, d, match;
  if ((match = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) { y = +match[1]; m = +match[2]; d = +match[3]; }
  else if ((match = t.match(/^(\d{1,2})[-/. ]\s*(\d{1,2})[-/. ]\s*(\d{4})$/))) { d = +match[1]; m = +match[2]; y = +match[3]; }
  else if ((match = t.match(/^(\d{1,2})\s*([a-z]{3,9})\.?,?\s*(\d{4})$/))) { d = +match[1]; m = MONTH_INDEX[match[2].slice(0, 3)]; y = +match[3]; }
  else return null;
  if (!m || m < 1 || m > 12 || !d || d < 1 || d > new Date(y, m, 0).getDate()) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// A typed date's message clears on the keystroke that makes the date valid (Baymard inline validation: an error disappears as soon
// as the field is corrected, not only on blur). Until then the message stays, so a partly typed date is not flagged early.
document.addEventListener('input', e => {
  const text = e.target;
  if (!text.matches || !text.matches('input.date-text')) return;
  const dd = text.closest('.dd');
  if (!dd || parseDateText(text.value.trim()) === null) return;
  const typedError = document.getElementById(dd.id + '-typed');
  if (typedError) typedError.hidden = true;
  if (!document.getElementById(dd.id + '-error')) text.removeAttribute('aria-invalid');
});

// Typed date: read when the text is entered (change: Tab, Enter or blur). A real date sets the field, as a calendar pick does
// (the text is shown in the standard form). Anything else keeps the text and shows the message under the field.
document.addEventListener('change', e => {
  const text = e.target;
  if (!text.matches || !text.matches('input.date-text')) return;
  const dd = text.closest('.dd');
  if (!dd) return;
  const typedError = document.getElementById(dd.id + '-typed');
  const value = text.value.trim();
  if (value === '') { if (typedError) typedError.hidden = true; return; }
  const iso = parseDateText(value);
  if (!iso) {
    if (typedError) typedError.hidden = false;
    text.setAttribute('aria-invalid', 'true');
    return;
  }
  if (typedError) typedError.hidden = true;
  // A screen error stays until the screen changes it; only the typed-entry flag is cleared here.
  if (!document.getElementById(dd.id + '-error')) text.removeAttribute('aria-invalid');
  chooseDate(dd, iso);
});

function openDialog(id, opener) {
  const d = document.getElementById(id);
  const from = opener || document.activeElement;
  // A window opened from the three dots gives the focus back to the dots: the menu is closed by then.
  dialogOpener = from?.closest?.('.more')?.querySelector('[data-menu]') || from;
  d.hidden = false;
  // Focus the dialog box itself (as the dialog pattern does), so no action button shows a focus ring when it opens. A confirmation
  // window starts on its Cancel button (data-initial), so Enter never does the final action by accident.
  const box = d.querySelector('.dialog');
  box.setAttribute('tabindex', '-1');
  (box.querySelector('[data-initial]') || box).focus({preventScroll: true});
}

function closeDialog(d) {
  d.hidden = true;
  if (dialogOpener) dialogOpener.focus();
  dialogOpener = null;
}

// For screens that open a menu or dialog as their state (for example ?state=...&overlay=calendar).
export function openDropdownById(id) {
  const dd = document.getElementById(id);
  if (dd) openDropdown(dd, false);
}

export function openDialogById(id) {
  openDialog(id, null);
}

function activateTab(tab) {
  const root = tab.closest('[data-tabs]');
  root.querySelectorAll('[role="tab"]').forEach(t => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
  tab.focus();
}

export function bindInteractions() {
  if (bound) return;
  bound = true;

  // Radio cards and check rows (role="radio" or role="checkbox" with data-set, such as the discount presets and the task list):
  // Enter or Space chooses or ticks the focused control, as a click does (WCAG 2.1.1).
  document.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[role="radio"][data-set], [role="checkbox"][data-set]')) {
      e.preventDefault();
      e.target.click();
    }
    // Arrow keys move through a radio group and choose the card they reach (WAI-ARIA radio group: the arrows check the radio).
    // The card takes the focus first, so the focus stays on it when the screen re-renders (see data-key in app.js).
    const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key];
    if (step && e.target.matches && e.target.matches('[role="radio"][data-set]')) {
      const group = e.target.closest('[role="radiogroup"]');
      if (!group) return;
      const cards = [...group.querySelectorAll(':scope > [role="radio"][data-set]')];
      const next = cards[(cards.indexOf(e.target) + step + cards.length) % cards.length];
      e.preventDefault();
      next.focus();
      next.click();
    }
  });

  document.addEventListener('click', e => {
    const trigger = e.target.closest('.dd-trigger');
    if (trigger) {
      const dd = trigger.closest('.dd');
      if (openDd === dd) closeDropdown(true);
      else openDropdown(dd, true);
      return;
    }
    const day = e.target.closest('.cal-day');
    if (day) {
      chooseDate(day.closest('.dd'), day.dataset.date);
      return;
    }
    const option = e.target.closest('.dd-menu [role="option"]');
    if (option) {
      if (option.getAttribute('aria-disabled') !== 'true') choose(option.closest('.dd'), option.dataset.value);
      return;
    }
    if (openDd && !openDd.contains(e.target)) closeDropdown(false);

    const openBtn = e.target.closest('[data-dialog-open]');
    if (openBtn) {
      openDialog(openBtn.dataset.dialogOpen, openBtn);
      return;
    }
    const closeBtn = e.target.closest('[data-dialog-close]');
    if (closeBtn) {
      closeDialog(closeBtn.closest('.dialog-backdrop'));
      return;
    }
    if (e.target.classList && e.target.classList.contains('dialog-backdrop')) {
      closeDialog(e.target);
      return;
    }

    // Tabs of the tabs component switch their panels here; plain tabs (data-set) are handled by the app.
    const tab = e.target.closest('[role="tab"]');
    if (tab && tab.closest('[data-tabs]')) activateTab(tab);
  });

  document.addEventListener('input', e => {
    const search = e.target.closest && e.target.closest('[data-dd-search]');
    if (search) filterOptions(search.closest('.dd'), search.value);
  });

  document.addEventListener('keydown', e => {
    // Choices shown in a form (a short list without its menu): the arrows move between them, Enter or Space takes one.
    const choice = e.target.closest && e.target.closest('.dd.as-choices [role="option"]');
    if (choice) {
      const opts = optionsOf(choice.closest('.dd'));
      const step = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.key];
      if (step) {
        e.preventDefault();
        const next = opts[(opts.indexOf(choice) + step + opts.length) % opts.length];
        opts.forEach(o => { o.tabIndex = o === next ? 0 : -1; });
        next.focus();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        choice.click();
      }
      return;
    }
    if (openDd) {
      const opts = optionsOf(openDd);
      const i = opts.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.preventDefault(); closeDropdown(true); return; }
      if (e.key === 'Tab') { closeDropdown(false); return; }
      const inSearch = document.activeElement && document.activeElement.hasAttribute && document.activeElement.hasAttribute('data-dd-search');
      if (inSearch && e.key === 'Enter') { e.preventDefault(); if (opts[0]) choose(openDd, opts[0].dataset.value); return; }
      if (opts.length) {
        if (e.key === 'ArrowDown') { e.preventDefault(); opts[Math.min(opts.length - 1, i + 1)].focus(); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); opts[Math.max(0, i - 1)].focus(); return; }
        if (e.key === 'Home') { e.preventDefault(); opts[0].focus(); return; }
        if (e.key === 'End') { e.preventDefault(); opts[opts.length - 1].focus(); return; }
        if ((e.key === 'Enter' || e.key === ' ') && i >= 0) { e.preventDefault(); choose(openDd, opts[i].dataset.value); return; }
      }
    }

    const trigger = e.target.closest && e.target.closest('.dd-trigger');
    if (trigger && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      openDropdown(trigger.closest('.dd'), true);
      return;
    }

    const openDlg = document.querySelector('.dialog-backdrop:not([hidden])');
    if (openDlg) {
      if (e.key === 'Escape') { e.preventDefault(); closeDialog(openDlg); return; }
      if (e.key === 'Tab') {
        const items = Array.from(openDlg.querySelectorAll('button, input, select, textarea, [href], [tabindex="0"]')).filter(el => !el.disabled);
        if (items.length === 0) return;
        const first = items[0], last = items[items.length - 1];
        if (e.shiftKey && (document.activeElement === first || !openDlg.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }

    const tab = e.target.closest && e.target.closest('[role="tab"]');
    if (tab) {
      const list = Array.from(tab.closest('[role="tablist"]').querySelectorAll('[role="tab"]'));
      const i = list.indexOf(tab);
      let next = null;
      if (e.key === 'ArrowRight') next = list[(i + 1) % list.length];
      if (e.key === 'ArrowLeft') next = list[(i - 1 + list.length) % list.length];
      if (e.key === 'Home') next = list[0];
      if (e.key === 'End') next = list[list.length - 1];
      if (next) { e.preventDefault(); activateTab(next); }
    }
  });
}
