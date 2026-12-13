// The bottom sheet of a shop screen: the choice a customer gets from a group button (buy individually, create a group, join a group). It is the
// frame's overlay (shopFrame in shop.js; drawn over the phone, shop.css), over a scrim. The actions are the caller's buttons, one line each, so a
// sheet opened by its parameter and one opened by a tap are the same screen. A tap on the scrim, the Close icon and Escape (shop.js) all set the
// sheet's parameter off.
import {esc} from './ui.js';
import {shopIcon} from './icons.js';

// id names the sheet (its dialog is labelled by its title). actions are button HTML strings. closeSet is the parameter that closes the sheet
// (for example 'sheet='), and closeLabel names the Close icon.
export function sheetHtml({id, title, text, actions, closeLabel, closeSet}) {
  return `<div class="shop-sheet" id="${esc(id)}">` +
    `<div class="sheet-scrim" aria-hidden="true" data-set="${esc(closeSet)}"></div>` +
    `<div class="sheet" role="dialog" aria-modal="true" aria-labelledby="${esc(id)}-title" tabindex="-1">` +
    `<span class="sheet-handle" aria-hidden="true"></span>` +
    `<div class="sheet-head"><h2 class="sheet-title" id="${esc(id)}-title">${esc(title)}</h2>` +
    `<button class="icon-btn sheet-close" type="button" data-set="${esc(closeSet)}" aria-label="${esc(closeLabel)}">${shopIcon('close')}</button></div>` +
    `<p class="shop-intro">${esc(text)}</p>` +
    `<div class="sheet-actions">${actions.join('')}</div>` +
    `</div></div>`;
}
