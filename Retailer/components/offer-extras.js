// "Make an offer". An offer sells at the till and in the marketplace (owner, 26 Nov 2026: one flow, no choice of where) and may carry one extra, a
// group price or a promo code. Both are asked for with the discount and approved with it; approval is what writes the extra into the market store.
// The till only ever gets the discount (D7).
import * as O from './offers-data.js';
import * as K from './market-store.js';
import {belowCost} from './vat.js';
import {shopCodeOf} from './market-data.js';
import {dayIso} from './sales-data.js';

export const EXTRA_NAME = {group: 'Group price', code: 'Promo code'};

// The deeper rates an extra may use: approved rates above the discount that do not sell below cost.
export const deeperRates = (rate, original, cost) => (O.validRate(rate) ? O.PRESETS.filter(r => r > Number(rate) && !belowCost(O.priceAt(original, r), cost)) : []);
// The last day an extra can run: the offer's end date, else the day the batch expires. A batch with no expiry date has two weeks.
export const lastDay = (batch, to = '') => [to, batch ? batch.iso : ''].filter(Boolean).sort()[0] || (batch ? dayIso(14) : O.TODAY_ISO);

// d: {batch (code), rate, original, cost, extra, to, offerId}. Errors are keyed by the field that can fix them.
export function extraProblems(d, offers, demo, M = K.loadMarket()) {
  const e = {}, x = d.extra, b = O.batchOf(demo, d.batch);
  if (!x) return e;
  if (!EXTRA_NAME[x.type]) { e.extra = 'Choose a group price or a promo code.'; return e; }
  const rates = deeperRates(d.rate, d.original, d.cost);
  if (!rates.includes(Number(x.rate))) e.deep = rates.length ? `Choose a rate deeper than the discount: ${rates.map(r => r + '%').join(' or ')}.` : 'No deeper rate stays at or above cost with this discount.';
  const item = shopCodeOf(d.batch);
  if (x.type === 'code' && K.codeBlocked(M, item)) e.extra = K.codeBlocked(M, item);
  if (x.type === 'group' && K.groupBlocked(M, item)) e.extra = K.groupBlocked(M, item);
  if (x.type === 'code') {
    const code = String(x.code || '').trim().toUpperCase();
    const asked = offers.offers.some(o => o.id !== d.offerId && ['pending', 'returned'].includes(o.status) && o.extra && o.extra.type === 'code' && o.extra.code === code);
    if (!/^[A-Z][A-Z0-9]{3,11}$/.test(code)) e.code = 'Enter a code of 4 to 12 letters and numbers, starting with a letter.';
    else if (M.promos.some(p => p.standing && p.code === code)) e.code = 'This code belongs to a standing promotion of the shop.';
    else if (M.promos.some(p => p.code === code) || asked) e.code = 'This code is already used.';
  }
  if (x.type === 'group') {
    if (!/^\d{1,2}$/.test(String(x.buyers)) || Number(x.buyers) < 2) e.buyers = 'Enter the members needed, from 2 to 99.';
  }
  return e;
}

// One plain sentence for each price, so nobody has to work out which price wins.
export function customerWords(d, demo) {
  if (!O.validRate(d.rate)) return ['Choose the discount to see what customers get.'];
  const money = r => O.money(O.priceAt(d.original, r)), full = O.money(d.original), out = [];
  out.push(`Everyone pays ${money(d.rate)} instead of ${full}, at the till and in the marketplace.`);
  const x = d.extra;
  if (x && x.rate) {
    if (x.type === 'code') out.push(`With the code ${x.code || '…'}, marketplace buyers pay ${money(x.rate)}, until ${O.showDate(lastDay(O.batchOf(demo, d.batch), d.to))}.`);
    if (x.type === 'group') out.push(`In a group, marketplace buyers pay ${money(x.rate)} once ${x.buyers || '…'} or more members have joined.`);
  }
  return out;
}

// Writes the approved extra into the market store. extraProblems has passed, so this does not fail on the user's input.
export function applyExtra(offer, by, demo, offers, T) {
  const x = offer.extra; if (!x) return {ok: true};
  const M = K.loadMarket(), code = shopCodeOf(offer.batch);
  if (x.type === 'group') return K.setGroupPrice(M, offers, offer, [{buyers: Number(x.buyers), rate: Number(x.rate)}], by, T);
  return K.savePromo(M, {code: x.code, item: code, rate: x.rate, from: O.TODAY_ISO, to: lastDay(O.batchOf(demo, offer.batch), offer.to)}, by, T, demo, offers);
}
