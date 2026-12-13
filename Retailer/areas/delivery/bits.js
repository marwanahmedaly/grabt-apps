// What every Delivery screen says the same way (flow 68).
import {esc} from '../../components/ui.js';
import {icon} from '../../components/retail-parts.js';
import {money as sar} from '../../components/list-parts.js';
import {CURRENT_USER, showDate} from '../../components/demo-data.js';
import {isMarketOrder, marketPayOf, handoverTotal, deliveryDue, TODAY_ISO} from '../../components/sales-data.js';

export const money = c => sar(c / 100);
export const n1 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const actor = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});
export const sourceOf = o => (isMarketOrder(o) ? 'Marketplace' : `Sales · ${String(o.channel).toLowerCase()}`);
// The part of an address that tells a driver where to go in a list: what follows the flat, villa or building.
export const areaOf = address => String(address || '').split(',').slice(1).join(',').trim() || address || '';
export const paidInShop = o => isMarketOrder(o) && marketPayOf(o) !== 'cash';
export const collect = (demo, o) => (paidInShop(o) ? 'Paid' : money(handoverTotal(demo, o)));
export const promised = o => deliveryDue(o) || '—';
export const dayNote = o => (o.pickup === TODAY_ISO ? '' : showDate(o.pickup));
export const orderLink = o => ({title: o.id, sub: sourceOf(o), route: 'f62.order-view', query: {order: o.id}});
export const lastTry = o => (o.delivery.attempts.length ? o.delivery.attempts[o.delivery.attempts.length - 1] : null);

// A tick box with its words beside it. name: how the screen finds it when saving.
export const tickLine = (name, label) => `<label class="rt-tickline"><span class="rt-tick"><input type="checkbox" data-check="${esc(name)}"><i aria-hidden="true">${icon('check')}</i></span><span>${esc(label)}</span></label><p class="field-error" id="${esc(name)}-error" role="alert"></p>`;
// A short form in one column: its parts, then Cancel and the main action. A summary, when there is one, stands beside it (below the fields on a phone).
const narrow = matchMedia('(max-width:68.75em)');
narrow.addEventListener('change', () => window.dispatchEvent(new Event('grabt:state')));
export const entryPart = (title, html) => `<div class="entry-part"><h2 class="card-title">${esc(title)}</h2><div class="form-grid is-single">${html}</div></div>`;
export const entryForm = (id, parts, foot, summary = '') => {
  const side = summary ? `<aside class="entry-summary" id="summary" aria-live="polite">${summary}</aside>` : '';
  return `<div class="entry"><form class="form-card entry-form" id="${id}" novalidate>${parts}${narrow.matches ? side : ''}<div class="form-footer">${foot}</div></form>${narrow.matches ? '' : side}</div>`;
};
export const saveButton = (what, label, off = false) => `<button class="btn btn-primary" type="submit" data-save="${what}"${off ? ' disabled' : ''}>${esc(label)}</button>`;
// Shows or clears the message under a field.
export function say(id, text) {
  const line = document.getElementById(`${id}-error`);
  if (!line) return;
  line.textContent = text || '';
  const box = line.closest('.form-field');
  if (box) box.classList.toggle('has-error', !!text);
}
export const radio = name => (document.querySelector(`#content input[name="${name}"]:checked`) || {}).value || '';
export const ticked = name => !!document.querySelector(`#content input[data-check="${name}"]:checked`);
export const typed = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
