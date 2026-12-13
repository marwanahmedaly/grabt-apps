// Scan form (Figma "Movement details"): a task moves stock from a source to a destination. The source and the destination are
// scanned, a quantity is typed, the destination is chosen in a dropdown. Shared by Putaway (flow 34) and Internal movements (flow 35).
// The form is built once per page so typing keeps focus; the pages update the values, the messages and the dropdown.
import {esc} from './ui.js';
import {statusIcon} from './icons.js';

// A read-only fact (regular label, bold value).
export function scanFact(label, value) {
  return `<div class="form-field is-readonly"><p class="field-label">${esc(label)}</p><p class="field-value">${esc(value)}</p></div>`;
}

// An input field with its status icon, helper and error (the page toggles them with setScanField).
// helper (optional) is shown from the start, as the format of the field.
export function scanInput(id, label, param, extra = '', helper = '') {
  return `<div class="form-field" id="${id}-field"><label for="${id}">${esc(label)}</label>` +
    `<input class="input" id="${id}" data-param="${param}" data-commit ${extra} autocomplete="off">` +
    `<span class="field-icon">${statusIcon('warning')}</span>` +
    `<p class="field-help" id="${id}-help"${helper ? '' : ' hidden'}>${esc(helper)}</p><p class="field-error" id="${id}-error" role="alert" hidden></p></div>`;
}

// The destination: a visible label over the dropdown slot, and an error line under it.
export function scanDestination(label) {
  return `<div class="form-field" id="dest-field"><p class="field-label">${esc(label)}</p><div id="dest-slot"></div>` +
    `<p class="field-error" id="dest-error" hidden></p></div>`;
}

// The whole form card: the title, the grid of facts and inputs (in Figma order), and the banner under the grid.
// F: the screen's labels; rows: {task, productLot, source, expiry} values, and destFact for a fixed destination (a shelf is not
// chosen from a list); the card has id="form-view".
export function scanFormHtml(F, rows) {
  return `<div id="form-view" class="stack page-stack"><section class="form-card"><h2 class="card-title">${esc(F.card)}</h2>` +
    `<div class="form-grid">` +
    scanFact(F.task, rows.task) + scanFact(F.productLot, rows.productLot) +
    scanFact(F.source, rows.source) + (rows.destFact ? scanFact(F.destination, rows.destFact) : scanDestination(F.destination)) +
    scanInput('qty', F.qty, 'qty', 'inputmode="numeric"') +
    scanInput('src', F.scanSource, 'src') +
    scanInput('destScan', F.scanDest, 'destScan') +
    scanFact(F.expiry, rows.expiry) +
    `</div><div id="banner"></div></section></div>`;
}

// Sets a field's error: the red outline and status icon (has-error), aria-invalid and the message under the field.
export function setScanField(root, id, message) {
  const wrap = root.querySelector(`#${id}-field`);
  wrap.classList.toggle('has-error', message !== '');
  const input = root.querySelector(`#${id}`);
  if (message) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
  const help = root.querySelector(`#${id}-error`);
  help.hidden = message === '';
  help.textContent = message;
}

// The helper line under the destination scan (grey, not an error).
export function setScanHelp(root, text) {
  const help = root.querySelector('#destScan-help');
  help.hidden = text === '';
  help.textContent = text;
}
