// Discount pieces shared by the request (flow 5) and the manager approval (flow 6): the price and profit math,
// the custom percentage rule, the rate cards, the custom percentage field and the price line.
// Business rules: price = original minus the percentage; gross profit = the price before VAT minus unit cost (a loss when below cost).
// A custom percentage is above 0, at most 100, with up to two decimals.
import {esc, presetRadio, pictureTile} from './ui.js';
import {loadJson} from './data.js';
import {activeRates} from './offers-data.js';
import {marginOf} from './vat.js';
import {keptPicture, initialsOf} from './picture.js';

export const PCT_RE = /^\d{1,3}(\.\d{1,2})?$/;
export const money = n => 'SAR ' + Number(n).toFixed(2);
export const round2 = n => Math.round(n * 100) / 100;

// The price after a percentage off the original price.
export const priceAt = (batch, pct) => round2(batch.original * (1 - pct / 100));

// The custom percentage as a number, or null when it is not a valid rate.
export function customRate(pct) {
  const ok = PCT_RE.test(pct) && Number(pct) > 0 && Number(pct) <= 100;
  return ok ? Number(pct) : null;
}

// The rate a view has chosen: a preset, a valid custom percentage, or null (nothing chosen, or an invalid custom value).
export function chosenRate(view) {
  if (view.pick === 'custom') return customRate(view.pct);
  return view.pick === '' ? null : Number(view.pick);
}

// Gross profit per unit, or the loss per unit when the price is below cost.
export function marginText(price, cost, perUnit = false) {
  const gp = round2(marginOf(price, cost));
  const unit = perUnit ? ' per unit' : '';
  return gp < 0 ? `${money(-gp)} loss${unit}` : `${money(gp)} gross profit${unit}`;
}

// The four rate choices: each preset, then the custom card. view.pick says which card is chosen. The cards are one radio group
// (the container is a radiogroup, named by its heading): one tab stop, the chosen card or the first when none is chosen.
export function rateCards(d, view) {
  const cards = d.presets.map(pct => {
    const price = priceAt(d.batch, pct);
    return {value: String(pct), title: pct + '%', price: money(price), note: marginText(price, d.batch.cost), set: 'pick=' + pct};
  });
  cards.push({value: 'custom', title: d.customTitle, price: d.customCardPrice, note: d.customCardNote, set: 'pick=custom'});
  const anyChosen = cards.some(c => view.pick === c.value);
  return cards.map((c, i) => {
    const selected = view.pick === c.value;
    const tabIndex = selected || (!anyChosen && i === 0) ? 0 : -1;
    return presetRadio({title: c.title, price: c.price, note: c.note, selected, set: c.set, tabIndex, key: 'pick-' + c.value});
  }).join('');
}

// The custom percentage field. It is built once with the page, so typing keeps focus.
export function customFieldHtml(d) {
  return `<div class="field" id="custom-field" hidden><label for="pct">${esc(d.customLabel)}</label>` +
    `<input class="input" id="pct" inputmode="decimal" data-param="pct" placeholder="0.00" autocomplete="off">` +
    `<p class="field-help" id="pct-help">${esc(d.customHelp)}</p></div>`;
}

// Shows the custom field for the custom card, keeps its value and turns the help line into the error when the value is invalid.
export function syncCustomField(d, view) {
  const custom = view.pick === 'custom';
  const input = document.getElementById('pct');
  const help = document.getElementById('pct-help');
  const bad = custom && view.pct !== '' && customRate(view.pct) === null;
  document.getElementById('custom-field').hidden = !custom;
  if (document.activeElement !== input) input.value = view.pct;
  help.textContent = bad ? d.customInvalid : d.customHelp;
  help.classList.toggle('field-error', bad);
}

// The price line under the rate cards: the selected price per unit and its margin.
export function priceLineHtml(price, cost) {
  return price === null
    ? '<span>Selected price per unit</span> <strong>—</strong>'
    : `<span>Selected price per unit</span> <strong>${esc(money(price))}</strong> <span class="field-help">· ${esc(marginText(price, cost, true))}</span>`;
}

// The batch a screen shows: the batch URL parameter, then the state's preset (view.batch), else '' (the default batch).
export function batchParam(found, params) {
  return params.get('batch') || (found && found.state.view && found.state.view.batch) || '';
}

// The listing details a discount takes to the marketplace (flow 64): the description, the pickup window, the quantity offered and the
// picture. The picture is one of none, sample (the placeholder on file) or upload (the picture kept for this batch's draft).
export const LISTING_PICTURES = ['none', 'sample', 'upload'];
export const pictureKeyFor = code => 'grabt.listingPicture.' + code;
export const samplePictureUrl = d => new URL('../fixtures/' + d.samplePicture, import.meta.url).href;

// The listing details as URL parameters. A detail that is not given is left out, so the listing shows the batch's example for it.
export function listingQuery(l) {
  const out = {};
  const desc = String(l.desc || '').trim();
  const qty = String(l.qty || '').trim();
  if (desc) out.desc = desc;
  if (l.pickup) out.pickup = l.pickup;
  if (qty) out.qty = qty;
  if (l.picture && l.picture !== 'none') out.picture = l.picture;
  return out;
}

// The listing values a screen shows: each detail the URL gives (not empty), else the batch's example. The picture is the placeholder
// when none is given.
export function listingValues(given, example) {
  const pick = (key, fallback) => (given[key] ? String(given[key]) : String(fallback));
  return {
    desc: pick('desc', example.description),
    pickup: pick('pickup', example.pickup),
    qty: pick('qty', example.qty),
    picture: pick('picture', 'sample'),
  };
}

// The picture of a listing: the upload kept for its batch; the placeholder when none was given or the upload is not kept; or no picture.
export function listingPicture(d, l) {
  if (l.picture === 'none') return {src: '', label: d.listingPictureEmpty};
  if (l.picture === 'upload') {
    const kept = keptPicture(pictureKeyFor(d.batch.code));
    if (kept) return {src: kept, label: d.listingPictureAlt};
  }
  return {src: samplePictureUrl(d), label: d.listingSampleAlt};
}

// The listing's item: the picture beside the quantity offered, the pickup window and the description. headHtml (optional) sits above
// those lines in the same column. The Marketplace listings row (flow 64) and the discount detail (flow 8) both show the item this way.
export function listingItemHtml(d, l, headHtml = '') {
  const slot = d.pickupWindows.find(w => w.value === l.pickup);
  const pic = listingPicture(d, l);
  const media = pictureTile({src: pic.src, label: pic.label, initials: initialsOf(d.batch.product)});
  return `<div class="listing-main">${media}<div>${headHtml}` +
    `<p class="row-meta">${esc(fill(d.offered, {qty: l.qty, units: d.batch.units}))}</p>` +
    (slot ? `<p class="card-text">${esc(fill(d.pickupLine, {window: slot.label}))}</p>` : '') +
    `<p class="card-text">${esc(l.desc)}</p>` +
    `</div></div>`;
}

// Fills {name} placeholders in a line of copy from the values given.
// Approved offers shared with the shop (23 Nov 2026, the plan's Phase 4 shop-side check): publishing a discount in the back office keeps its batch code and rate
// in this tab (sessionStorage, as the shop's placed orders are), and the shop applies the rate to that product's offer. Only an approved preset rate counts.
export const APPROVED_OFFERS_KEY = 'grabt-approved-offers';
// The live rate for each batch with an approved offer (Offers store, read by the till and the customer shop): {batchCode: percent}.
export function approvedOffersOf() { return activeRates(); }
export function saveApprovedOffer(code, rate) {
  try { sessionStorage.setItem(APPROVED_OFFERS_KEY, JSON.stringify({...approvedOffersOf(), [code]: Number(rate)})); } catch (e) { /* the shop keeps its own rate */ }
}

export const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? vars[k] : ''));

// Loads a page's fixture with the shared discount fixture. The screen's batch (code, or the default batch when empty) becomes d.batch,
// with the copy that belongs to that batch (reason, batchDates, requestCode) set on d as well.
export function loadDiscount(pageFixture, code = '') {
  return Promise.all([loadJson('discount-shared.json'), loadJson(pageFixture)]).then(([shared, page]) => {
    const key = code || shared.defaultBatch;
    const batch = shared.batches[key];
    if (!batch) throw new Error(key + ' is not in discount-shared.json');
    return {...shared, ...page, batch, reason: batch.reason, batchDates: batch.batchDates, requestCode: batch.requestCode};
  });
}
