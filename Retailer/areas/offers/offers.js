// Marketplace tabs At risk and Offers (plan 26 Nov 2026, step 2; before that Expiry insights and Discounts). Owner, 25 Nov 2026: flows 4 to 9, store-driven on components/offers-data.js, which READS Inventory.
// Expiry insights lists the real batches by days left. A discount is a request on one batch: a percentage, a reason, a price against cost. Another person
// (owner or store manager) approves it, changes the rate, returns it for changes or rejects it. An approved offer is live at the till and in the customer
// shop until it ends: the end date passes, the batch sells out or expires, or someone ends it and counts what is left. Saving routes carry run=1.
import {mount} from '../../components/app.js';
import {esc, button, chip, dropdown, formField, emptyBlock, notice} from '../../components/ui.js';
import {loadJson} from '../../components/data.js';
import {loadAll as loadStores, catalogOf, applyStored} from '../../components/pricing-data.js';
import {loadCtx, buildFrame, by, card, facts, editable, setToast, showMain, ready, goTo, dateInput, bindDates} from '../team/team-frame.js';
import {pageHead, moreMenu, nameCell, figures, part, ask} from '../../components/retail-parts.js';
import {filterBar, shownRows, pagedTable, textCell, numCell, statusCell, actCell, menuCell, factsPanel, historyTable, recordHead, recordPage} from '../../components/list-parts.js';
import {batchState, expiryCell} from '../../components/inventory-parts.js';
import * as O from '../../components/offers-data.js';
import {outcomeOf} from '../../components/offers-outcomes.js';
import {loadSales, shopWaitingByBatch} from '../../components/sales-data.js';
import {hiddenReason, marketOrders, shopCodeOf} from '../../components/market-data.js';
import {grabtHold, grabtSuspended} from '../../components/grabt-link.js';
import {expiryInfo} from '../../components/demo-data.js';
import * as XT from '../../components/offer-extras.js';
import {loadMarket} from '../../components/market-store.js';
import {marketTabs, marketHead} from '../../components/market-tabs.js';
import {setExampleOrders, ratingOfBatch} from '../../components/market-feedback.js';
import {TOASTS_MORE, BACK, blockedPage, missingPage, formPage, photoOf, resultsList} from '../market/market-more.js';
import {requests} from '../../components/offer-requests.js';
import {acts} from '../../components/access.js';
import * as K from '../../components/market-store.js';
import {marginOf, belowCost} from '../../components/vat.js';
import * as S5 from './offer-sections.js';

const {money, showDate, STATUS} = O;
const n1 = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const TOASTS = {...TOASTS_MORE, extra: 'Offer approved and live, with its extra', shown: 'Shown to customers in the marketplace', hidden: 'Hidden from the marketplace', sent: 'Request sent for approval', resent: 'Request sent again', approved: 'Discount approved and live', rejected: 'Request rejected', returned: 'Request returned for changes', ended: 'Offer ended', withdrawn: 'Request withdrawn', listing: 'Marketplace settings saved'};
const pausedNote = ctx => { const m = O.marketOf(ctx.O); return m.paused ? notice({title: 'The marketplace is paused', text: `${m.note.replace(/[.!?]+$/, '')}. Customers cannot order. Till prices are not affected. Open it again from Store.`, tone: 'warning'}) : ''; };
const unitPrice = (ctx, code) => { const p = ctx.products.find(x => x.code === code); return p ? Math.round(parseFloat(p.price) * 100) : 0; };
const dayText = d => (d === null ? 'No expiry date' : d < 0 ? `${-d} ${-d === 1 ? 'day' : 'days'} ago` : d === 0 ? 'Today' : `${d} ${d === 1 ? 'day' : 'days'} left`);
const offerPageBack = o => ({label: `Offer ${o.id}`, route: 'f8.discount-detail', query: {offer: o.id}});

// ---------- Expiry insights (flow 4) ----------
const VIEWS = [{value: 'all', label: 'All batches'}, {value: 'risk', label: 'To decide'}, {value: 'soon', label: 'Expiring'}, {value: 'expired', label: 'Expired'}, {value: 'missing', label: 'No date'}, {value: 'offers', label: 'On offer'}];
// The batches in stock by how soon they expire, one button on each: what to do next with it.
function expiryPage(ctx, params) {
  const rows0 = O.expiryRows(ctx.demo, ctx.O), g = VIEWS.some(v => v.value === params.get('g')) ? params.get('g') : 'all', q = params.get('q') || '';
  const count = k => rows0.filter(r => r.group === k).length, live = ctx.O.offers.filter(o => O.isLive(o, ctx.demo)).length;
  const sum = figures('At risk', [{name: 'Expired', value: String(count('expired')), note: 'Still in stock', route: 'f4.view-expiry-queue', query: {g: 'expired'}}, {name: 'Expiring', value: String(count('soon')), note: '5 days or less', route: 'f4.view-expiry-queue', query: {g: 'soon'}},
    {name: 'No date', value: String(count('missing')), note: 'Enter the date', route: 'f4.view-expiry-queue', query: {g: 'missing'}}, {name: 'On offer now', value: String(live), note: 'Active at the till', route: 'f8.open-active'}]);
  const act = r => {
    const b = r.batch;
    if (r.offer) return {label: 'View offer', route: 'f8.discount-detail', query: {offer: r.offer.id}, aria: `View offer ${r.offer.id}`};
    if (r.group === 'expired') return {label: 'Write off', lead: 'trash', route: 'f40.loss-home', aria: `Write off ${b.product}`};
    if (r.group === 'missing') return {label: 'Add expiry date', lead: 'calendar', route: 'f2.edit-batch', query: {batch: b.code, location: b.location}, aria: `Add the date for ${b.product}`};
    return {label: 'Put on offer', lead: 'percent', route: 'f5.request-discount', query: {batch: b.code, from: 'risk'}, aria: `Put ${b.product} ${b.code} on offer`};
  };
  const waiting = shopWaitingByBatch(ctx.demo, loadSales());
  const rows = rows0.map(r => { const b = r.batch, st = batchState(b);
    return {text: `${b.product} ${b.code} ${b.places || b.location}`, f: {g: [r.group, ...(['expired', 'soon', 'missing'].includes(r.group) || (r.offer && ['pending', 'returned'].includes(r.offer.status)) ? ['risk'] : []), ...(r.offer ? ['offers'] : [])]},
      cells: [nameCell({title: b.product, sub: b.code, image: photoOf(ctx, b.productCode), route: 'f2.batch-record', query: {batch: b.code, location: b.location}, sr: b.code}), textCell(b.places || b.location),
        numCell(b.onHand, waiting[b.code] ? `${waiting[b.code]} waiting` : ''), expiryCell(b), statusCell([st[0], st[1]]), r.offer ? textCell(`${r.offer.rate}% off`, STATUS[O.stateOf(r.offer, ctx.demo)][1]) : textCell('—'), actCell(act(r))]}; });
  const body = pagedTable({label: 'Batches', cols: [['Product', 'minmax(0,1.8fr)'], ['Where', 'minmax(0,1.1fr)'], ['Units', 'minmax(0,0.6fr)'], ['Expiry', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.9fr)'], ['Offer', 'minmax(0,0.9fr)'], ['Action', 'var(--size-160)']],
    rows: shownRows(rows, {q, picked: {g}}), page: params.get('page'), noun: ['batch', 'batches'],
    empty: rows0.length ? {title: 'Nothing matches', text: 'Try another word, or clear the search and filters.', action: button({label: 'Clear search and filters', variant: 'secondary', route: 'f4.view-expiry-queue'}), lead: 'search'} : {title: 'No stock', text: 'Stock appears here as soon as it is received.', lead: 'box'}});
  return `<div class="list-page">` + marketHead(ctx) + pausedNote(ctx) + marketTabs(ctx.demo, ctx.O, 'at-risk') + sum + filterBar({q, search: 'Search product, batch or place', filters: [{id: 'g', label: 'View', value: g, options: VIEWS}]}) + body + `</div>`;
}

// ---------- the request form (flow 5) ----------
function rateOf(params, def = '') { const pick = params.has('pick') ? params.get('pick') : def; return pick === 'custom' ? (params.get('pct') || '') : pick; }
const pickOf = (rate, params) => (params.has('pick') ? params.get('pick') : O.PRESETS.includes(Number(rate)) ? String(Number(rate)) : rate ? 'custom' : '');
// Where the form was opened from: its path back, and where Cancel goes.
const ORIGINS = {offers: {label: 'Offers', route: 'f8.open-active', query: {}}, inventory: {label: 'Inventory', route: 'f2.view-inventory', query: {}}, risk: {label: 'At risk', route: 'f4.view-expiry-queue', query: {}}, results: {label: 'Results', route: 'f8.open-active', query: {view: 'results'}}};
const originOf = params => ORIGINS[params.get('from')] || ORIGINS.offers;
// Every batch in stock with why it cannot have an offer now ('' when it can), the soonest date first and no date last.
const batchesOf = (ctx, edit) => [...new Set(ctx.demo.stock.map(x => x.code))].map(c => O.batchOf(ctx.demo, c)).map(x => ({x, why: O.whyNoOffer(ctx.O, ctx.demo, x.code, edit ? edit.id : '')}))
  .sort((a, c) => (a.x.iso || '9999').localeCompare(c.x.iso || '9999'));
function requestState(ctx, params) {
  const edit = ctx.O.offers.find(o => o.id === (params.get('offer') || '') && o.status === 'returned');
  // A product with one batch that can have an offer needs no second choice.
  const asked = params.get('product') || '', only = asked && !params.get('batch') ? batchesOf(ctx, edit).filter(r => r.x.productCode === asked && !r.why) : [];
  const code = edit ? edit.batch : params.get('batch') || (only.length === 1 ? only[0].x.code : ''), b = O.batchOf(ctx.demo, code);
  const product = b ? b.productCode : asked;
  const rate = params.has('pick') ? rateOf(params) : edit ? String(edit.rate) : '';
  const reason = params.has('reason') ? params.get('reason') : edit ? edit.reason : '';
  const original = edit ? edit.original : b ? unitPrice(ctx, b.productCode) : 0;
  const e = b || edit ? O.requestProblems(ctx.O, ctx.demo, {batch: code, rate, reason}, by(), original, edit ? edit.id : '') : {batch: 'Choose a batch.'};
  const old = edit && edit.extra ? edit.extra : null, val = (k, d) => (params.has(k) ? params.get(k) : d);
  const cost = edit ? edit.cost : b ? O.costOf(b) : 0;
  const kind = val('extra', old ? old.type : 'none');
  const raw = {extra: kind, deep: val('deep', old ? String(old.rate) : ''), code: val('code', old && old.code ? old.code : '').toUpperCase(), buyers: val('buyers', old && old.buyers ? String(old.buyers) : '')};
  const extra = extraOf(raw), d = {batch: code, rate, original, cost, extra, to: '', offerId: edit ? edit.id : ''};
  const xe = b ? XT.extraProblems(d, ctx.O, ctx.demo) : {};
  const open = params.get('boost') === 'open' || kind !== 'none';
  return {edit, b, code, product, rate, reason, original, e: {...e, ...xe}, pick: pickOf(rate, params), cost, raw, extra, d, open};
}
// The extra as the form's address parameters hold it.
function extraOf(raw) {
  if (raw.extra === 'code') return {type: 'code', rate: Number(raw.deep) || 0, code: raw.code.trim()};
  if (raw.extra === 'group') return {type: 'group', rate: Number(raw.deep) || 0, buyers: raw.buyers.trim()};
  return null;
}
const wordsHtml = (ctx, d) => XT.customerWords(d, ctx.demo).map(t => `<p class="card-text mk-words">${esc(t)}</p>`).join('');
const extraText = x => (!x ? '' : x.type === 'code' ? `promo code ${x.code}, ${x.rate}% off` : `group price ${x.rate}% off from ${x.buyers} members`);
function boostHtml(ctx, st, params, show) {
  if (!st.b) return '<p class="card-text">Choose the batch first.</p>';
  const rates = XT.deeperRates(st.rate, st.original, st.cost);
  if (!O.validRate(st.rate)) return '<p class="card-text">Choose the discount first.</p>';
  if (!rates.length && st.raw.extra === 'none') return '<p class="card-text">No extra is possible: no deeper approved rate stays at or above cost.</p>';
  if (!st.open) return `<p class="card-text">Sell faster with a group price or a promo code. You can skip this.</p><div class="btn-row">${button({label: 'Add an extra', variant: 'secondary', set: 'boost=open'})}</div>`;
  const M = loadMarket(), item = shopCodeOf(st.code), noGroup = K.groupBlocked(M, item), noCode = K.codeBlocked(M, item);
  const kinds = [{value: 'none', label: 'No extra'}, ...(noGroup ? [] : [{value: 'group', label: 'Group price: cheaper when the group has more members'}]), ...(noCode ? [] : [{value: 'code', label: 'Promo code: cheaper with a code'}])];
  const pickField = (id, label, value, options, error) => `<div class="form-field"><p class="field-label">${label}</p>${dropdown({id, label, param: id, value, options, placeholder: 'Choose', fullWidth: true})}${error ? `<p class="field-error">${esc(error)}</p>` : ''}</div>`;
  const typed = (id, label, key, helper) => editable(formField({id: 'f-' + id, label, value: st.raw[key], error: (show || params.has(id)) && st.e[id] ? st.e[id] : '', helper}), 'f-' + id, id);
  let h = pickField('extra', 'Extra', st.raw.extra, kinds, st.e.extra || (noCode ? noCode : noGroup));
  if (st.raw.extra !== 'none') h += pickField('deep', st.raw.extra === 'code' ? 'Price with the code' : 'Price for the group', st.raw.deep, rates.map(r => ({value: String(r), label: `${r}% off · ${money(O.priceAt(st.original, r))}`})), (show || params.has('deep')) && st.e.deep ? st.e.deep : '');
  if (st.raw.extra === 'code') h += typed('code', 'Code (required)', 'code', '4 to 12 letters and numbers. It runs until the offer ends or the batch expires.');
  if (st.raw.extra === 'group') h += typed('buyers', 'Members needed (required)', 'buyers', 'The price applies once the branch’s group has this many members. Until then members pay the offer price.');
  return `<div class="form-grid">${h}</div>`;
}

function figuresHtml(original, rate, b) {
  if (!O.validRate(rate)) return '<p class="card-text">Choose a percentage to see the price.</p>';
  const price = O.priceAt(original, rate), cost = O.costOf(b), m = Math.round(marginOf(price, cost));
  return facts([['Price now (VAT included)', money(original)], ['Price with the discount', `<strong>${money(price)}</strong>`], ['Cost of the batch', money(cost)], [m < 0 ? 'Loss per unit, before VAT' : 'Margin per unit, before VAT', m < 0 ? `<strong class="neg">${money(-m)}</strong>` : money(m)]]);
}
function requestPage(ctx, params) {
  const st = requestState(ctx, params), show = params.get('check') === '1' || params.has('reason') || params.has('pick');
  const origin = originOf(params);
  if (!O.mayRequest(ctx.T, by())) return blockedPage({back: origin, head: 'New offer', title: 'Your role cannot ask for discounts', text: 'Ask someone who runs the marketplace.'});
  if (st.edit && st.edit.by !== by().name) return blockedPage({back: offerPageBack(st.edit), head: `Edit ${st.edit.id}`, title: `Only ${st.edit.by} can change this request`, text: 'It was returned to the person who asked. Switch to that person to change it and send it again.'});
  // Any product can be searched; its batches that can have an offer are the choices, and the others say why they cannot.
  const all = batchesOf(ctx, st.edit), mine = st.product ? all.filter(r => r.x.productCode === st.product) : all;
  const options = mine.filter(r => !r.why).map(({x}) => ({value: x.code, label: `${x.product} · ${x.code} · ${x.onHand} units · ${dayText(O.daysLeftOf(x))}`}));
  const ready = code => all.filter(r => r.x.productCode === code && !r.why).length;
  const products = [...ctx.products].sort((a, c) => a.name.localeCompare(c.name)).map(p => ({value: p.code, label: `${p.name} · ${p.code} · ${ready(p.code) ? n1(ready(p.code), 'batch can be offered', 'batches can be offered') : 'nothing to offer now'}`}));
  const picked = ctx.products.find(p => p.code === st.product), refused = st.product ? mine.filter(r => r.why) : [];
  const refusedText = !picked || st.edit ? '' : !mine.length ? `<p class="card-text mk-refused">There is no stock of ${esc(picked.name)}. Receive it first.</p>`
    : refused.length ? `<p class="card-text mk-refused">${options.length ? 'Not offered' : `No batch of ${esc(picked.name)} can be offered now`}: ${refused.map(r => `${esc(r.x.code)}, ${esc(r.why)}`).join('; ')}.</p>` : '';
  const productField = st.edit ? '' : `<div class="form-field"><p class="field-label">Product</p>${dropdown({id: 'product', label: 'Product', param: 'product', clears: 'batch', value: st.product, options: products, placeholder: 'Any product', search: true, searchLabel: 'Search product', searchPlaceholder: 'Search any product', fullWidth: true})}<p class="field-help">Any product, close to its date or not.</p></div>`;
  const batchField = st.edit ? `<div class="form-field"><p class="field-label">Batch</p><p class="item-name">${esc(st.b.product)} · ${esc(st.b.code)}</p></div>` : `<div class="form-field"><p class="field-label">Batch (required)</p>${dropdown({id: 'batch', label: 'Batch', param: 'batch', value: st.code, options, placeholder: options.length ? 'Choose a batch' : 'No batch to choose', search: true, searchLabel: 'Search batch', searchPlaceholder: 'Search product or batch', fullWidth: true})}${show && st.e.batch ? `<p class="field-error">${esc(st.e.batch)}</p>` : '<p class="field-help">Batches that can be sold and have no discount yet.</p>'}</div>`;
  const batchFacts = st.b ? facts([['Units', String(st.b.onHand)], ['Where', esc(st.b.places || st.b.location)], ['Expires', st.b.iso ? esc(expiryInfo(st.b.iso, st.b.category).expiry) : 'No expiry date'], ...(O.validRate(st.rate) ? [] : [['Price now (VAT included)', money(st.original)], ['Cost of the batch', money(st.cost)]])]) : '';
  const rateField = `<div class="form-field"><p class="field-label">Discount (required)</p>${dropdown({id: 'pick', label: 'Discount', param: 'pick', value: st.pick, placeholder: 'Choose a percentage', fullWidth: true, options: [...O.PRESETS.map(r => ({value: String(r), label: r + '% off'})), {value: 'custom', label: 'Another percentage'}]})}</div>`;
  const custom = st.pick === 'custom' ? editable(formField({id: 'f-pct', label: 'Percentage (above 0 and up to 100)', value: params.get('pct') || '', error: (params.get('check') === '1' || params.has('pct')) && st.e.rate ? st.e.rate : '', helper: 'For example 15 or 12.5.'}), 'f-pct', 'pct') : '';
  const rs = editable(formField({id: 'f-reason', label: st.b && O.validRate(st.rate) && belowCost(O.priceAt(st.original, st.rate), O.costOf(st.b)) ? 'Why sell below cost (required)' : 'Why (optional)', value: st.reason, error: show && st.e.reason ? st.e.reason : '', helper: 'For example: two days left and the bay is still full.'}), 'f-reason', 'reason');
  const note = st.edit ? notice({title: `Returned by ${st.edit.decidedBy}`, text: st.edit.note, tone: 'warning'}) : '';
  const ok = !Object.keys(st.e).length;
  const q = {...formQuery(st, params), n: String(ctx.O.seq.offer), run: '1'};
  return pageHead({back: st.edit ? offerPageBack(st.edit) : origin, title: st.edit ? `Edit ${st.edit.id}` : 'New offer', lead: ctx.sub}) + note +
    `<div class="stack">${card('The product', `<div class="form-grid">${productField}${batchField}</div>${refusedText}${batchFacts}`)}` +
    `${card('Discount', `<div class="form-grid">${rateField}${custom}${rs}</div>${st.b ? figuresHtml(st.original, st.rate, st.b) : ''}`)}` +
    `${card('Boost sales (optional)', boostHtml(ctx, st, params, show))}${card('What customers get', st.b ? wordsHtml(ctx, st.d) : '<p class="card-text">Choose the batch first.</p>')}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: st.edit ? 'f8.discount-detail' : origin.route, query: st.edit ? {offer: st.edit.id} : origin.query})}${button({label: 'Send for approval', variant: 'primary', route: 'f5.request-saving', query: q, disabled: !ok, title: ok ? '' : 'Complete the fields first'})}</div>`;
}
const formQuery = (st, params) => ({batch: st.code, product: st.product, from: params.get('from') || '', pick: st.pick, pct: params.get('pct') || '', reason: st.reason, ...st.raw, ...(st.edit ? {offer: st.edit.id} : {})});
function requestWrites(ctx, params) {
  const st = requestState(ctx, params), run = params.get('run') === '1';
  if (!run || Object.keys(st.e).length || params.get('n') !== String(ctx.O.seq.offer)) { goTo('f5.request-discount', {...formQuery(st, params), check: '1'}); return; }
  const sold = {where: 'both', extra: st.extra ? {...st.extra, rate: Number(st.extra.rate)} : null};
  if (st.edit) { const r = O.resubmit(ctx.O, ctx.demo, st.edit, {rate: st.rate, reason: st.reason, ...sold}, by()); goTo('f8.discount-detail', {offer: st.edit.id, ...(r.error ? {} : {saved: 'resent'})}); return; }
  const r = O.createRequest(ctx.O, ctx.demo, {batch: st.code, rate: st.rate, reason: st.reason, ...sold}, by(), st.original);
  goTo(r.offer ? 'f8.discount-detail' : 'f5.request-discount', r.offer ? {offer: r.offer.id, saved: 'sent'} : {batch: st.code, from: params.get('from') || '', check: '1'});
}

// ---------- the review (flows 6 and 7) ----------
const offerIn = (ctx, params) => O.offerOf(ctx.O, params.get('offer') || '');
const missing = () => missingPage({back: BACK.offers, title: 'Offer not found'});
const waitingBack = {label: 'Offers', route: 'f8.open-active', query: {tab: 'awaiting'}};
function reviewState(ctx, params, o) {
  const rate = params.has('pick') ? rateOf(params) : String(o.rate), pick = pickOf(rate, params);
  const ack = params.get('ack') === 'yes', to = params.has('to') ? params.get('to') : '';
  const drop = params.get('boost') === 'remove', extra = drop ? null : o.extra || null;
  const d = {batch: o.batch, rate, original: o.original, cost: o.cost, extra, to, offerId: o.id};
  const xe = XT.extraProblems(d, ctx.O, ctx.demo), e = O.decideProblems(ctx.O, ctx.demo, o, {rate, ack, to}, by(), ctx.T);
  return {rate, pick, ack, to, drop, extra, d, xe, e: {...e, ...xe}};
}
function reviewPage(ctx, params) {
  const o = offerIn(ctx, params); if (!o) return missing();
  if (o.status !== 'pending') return detailPage(ctx, params);
  const st = reviewState(ctx, params, o), b = O.batchOf(ctx.demo, o.batch), show = params.get('check') === '1';
  const f = O.figures(o, O.validRate(st.rate) ? st.rate : o.rate);
  const yesNo = (id, label, v) => `<div class="form-field"><p class="field-label">${label}</p>${dropdown({id, label, param: id === 'list' ? 'list' : id, value: v ? 'yes' : 'no', fullWidth: true, options: [{value: 'no', label: 'No'}, {value: 'yes', label: 'Yes'}]})}</div>`;
  const rateField = `<div class="form-field"><p class="field-label">Approve at</p>${dropdown({id: 'pick', label: 'Approve at', param: 'pick', value: st.pick, fullWidth: true, options: [...O.PRESETS.map(r => ({value: String(r), label: r + '% off' + (Number(o.rate) === r ? ' (asked for)' : '')})), {value: 'custom', label: Number(o.rate) && !O.PRESETS.includes(Number(o.rate)) ? `${o.rate}% off (asked for)` : 'Another percentage'}]})}</div>`;
  const custom = st.pick === 'custom' ? editable(formField({id: 'f-pct', label: 'Percentage', value: params.has('pct') ? params.get('pct') : String(o.rate), error: show && st.e.rate ? st.e.rate : ''}), 'f-pct', 'pct') : '';
  const below = f.below ? yesNo('ack', `The price is below cost (${money(f.cost)}). I accept selling at a loss`, st.ack) : '';
  const end = dateInput('to', {label: 'Ends on (optional)', value: st.to, error: show && st.e.to ? st.e.to : '', helper: 'Leave empty to run until the batch sells out or expires.'});
  const gen = st.e.general ? notice({title: 'You cannot decide this one', text: st.e.general, tone: 'info'}) : '';
  const decide = !st.e.general;
  const q = reviewQuery(o, st, params);
  const extraErr = ['extra', 'deep', 'code', 'buyers', 'date', 'time'].map(k => st.xe[k]).find(Boolean) || '';
  const extraDd = o.extra ? `<div class="form-field"><p class="field-label">The extra</p>${dropdown({id: 'boost', label: 'The extra', param: 'boost', value: st.drop ? 'remove' : 'keep', fullWidth: true, options: [{value: 'keep', label: `Keep the ${extraText(o.extra)}`}, {value: 'remove', label: 'Remove it and approve the discount only'}]})}${extraErr ? `<p class="field-error">${esc(extraErr)} Change the decision, or remove the extra.</p>` : ''}</div>` : '';
  const approvable = !Object.keys(st.e).length;
  return pageHead({back: waitingBack, title: `Review ${o.id}`, lead: `${o.product} · ${o.batch} · asked by ${o.by}`}) + gen +
    `<div class="stack">${card('The request', facts([['Product', esc(o.product)], ['Batch', b ? `<a href="#" data-route-to="f2.batch-record" data-query="${esc(new URLSearchParams({batch: b.code, location: b.location}).toString())}">${esc(b.code)}</a>` : esc(o.batch)], ['Units left', String(b ? b.onHand : 0)], ['Expires', esc(b ? expiryInfo(b.iso, b.category).expiry : '')], ['Asked for', `${o.rate}% off`], o.extra ? ['With', esc(extraText(o.extra))] : null, ['Why', esc(o.reason || 'No reason given')], ['Asked on', esc(showDate(o.on))]]))}` +
    `${card('The price', facts([['Price now (VAT included)', money(o.original)], ['Price with the discount', `<strong>${money(f.price)}</strong>`], ['Cost of the batch', money(f.cost)], [f.margin < 0 ? 'Loss per unit, before VAT' : 'Margin per unit, before VAT', f.margin < 0 ? `<strong class="neg">${money(-f.margin)}</strong>` : money(f.margin)]]))}` +
    (decide ? card('Your decision', `<div class="form-grid">${rateField}${custom}${below}${extraDd}${end}</div>`) : '') + card('What customers get', wordsHtml(ctx, st.d)) + `</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f8.open-active', query: {tab: 'awaiting'}})}<div class="btn-row">${decide ? button({label: 'Reject', variant: 'secondary', route: 'f6.reject-request', query: {offer: o.id}}) + button({label: 'Return for changes', variant: 'secondary', route: 'f7.return-blank', query: {offer: o.id}}) + button({label: 'Approve and publish', variant: 'primary', route: 'f6.publish-saving', query: {...q, run: '1'}, disabled: !approvable, title: approvable ? '' : 'Fix the fields first'}) : ''}</div></div>`;
}
const reviewQuery = (o, st, params) => ({offer: o.id, pick: st.pick, pct: params.get('pct') || '', ack: st.ack ? 'yes' : 'no', boost: st.drop ? 'remove' : 'keep', to: st.to});
function reasonPage(ctx, params, mode) {
  const o = offerIn(ctx, params); if (!o) return missing();
  if (o.status !== 'pending') return detailPage(ctx, params);
  const reason = params.get('reason') || '', show = params.has('reason') || params.get('check') === '1';
  const problem = O.reasonProblem(reason, mode === 'return' ? 'return it' : 'reject it') || (o.by === by().name ? 'You asked for this discount, so another person must decide it.' : '') || (!O.mayDecide(ctx.T, by()) ? 'Your role cannot decide discounts.' : '');
  const rs = editable(formField({id: 'f-reason', label: mode === 'return' ? 'What should change (required)' : 'Why it is rejected (required)', value: reason, error: show && problem ? problem : '', helper: mode === 'return' ? `${o.by} sees this and can change the request.` : `${o.by} sees this reason.`}), 'f-reason', 'reason');
  return pageHead({back: {label: `Review ${o.id}`, route: 'f6.review-request', query: {offer: o.id}}, title: mode === 'return' ? `Return ${o.id} for changes` : `Reject ${o.id}`, lead: `${o.product} · ${o.batch}`}) +
    `<div class="stack">${card(mode === 'return' ? 'Return for changes' : 'Reject the request', `<div class="form-grid">${rs}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f6.review-request', query: {offer: o.id}})}${button({label: mode === 'return' ? 'Return request' : 'Reject request', variant: 'primary', route: mode === 'return' ? 'f7.return-saving' : 'f6.reject-saving', query: {offer: o.id, reason, run: '1'}, disabled: !!problem})}</div>`;
}
function decisionWrites(ctx, route, params) {
  const o = offerIn(ctx, params), run = params.get('run') === '1';
  if (!o || !run) { goTo(o ? 'f6.review-request' : 'f8.open-active', o ? {offer: o.id} : {}); return; }
  if (route === 'f6.publish-saving') {
    const st = reviewState(ctx, params, o);
    const r = Object.keys(st.xe).length ? {error: Object.values(st.xe)[0]} : O.approve(ctx.O, ctx.demo, o, {rate: st.rate, ack: st.ack, to: st.to, where: 'both', extra: st.extra}, by(), loadSales().sales.length);
    if (!r.error) XT.applyExtra(o, by(), ctx.demo, ctx.O, ctx.T);
    goTo(r.error ? 'f6.review-request' : 'f8.discount-detail', r.error ? {...reviewQuery(o, st, params), check: '1'} : {offer: o.id, saved: st.extra ? 'extra' : 'approved'}); return;
  }
  const reason = params.get('reason') || '', r = route === 'f7.return-saving' ? O.returnForChanges(ctx.O, o, reason, by(), ctx.T) : O.reject(ctx.O, o, reason, by(), ctx.T);
  goTo(r.error ? (route === 'f7.return-saving' ? 'f7.return-blank' : 'f6.reject-request') : 'f8.discount-detail', r.error ? {offer: o.id, reason} : {offer: o.id, saved: route === 'f7.return-saving' ? 'returned' : 'rejected'});
}

// ---------- the list and the record (flow 8) ----------
// Four statuses and All, where the list starts (owner, 26 Nov 2026). Live offers also carry what the old Listings tab showed: whether customers see them, their units and group buying.
const TABS = [{value: 'all', label: 'All statuses'}, {value: 'action', label: 'Needs action'}, {value: 'awaiting', label: 'To approve'}, {value: 'live', label: 'Active'}, {value: 'ended', label: 'Ended'}];
const OLD_TABS = {active: 'live', returned: 'action', closing: 'action', history: 'ended'};
const mayChange = (ctx, o) => O.mayChangeOffer(ctx.T, by(), o);
// One list holds offers and baskets; Type narrows it to the offers with an extra, or to the baskets.
const TYPES = [{value: 'all', label: 'All offers'}, {value: 'group', label: 'Has group price'}, {value: 'code', label: 'Has promo code'}, {value: 'baskets', label: 'Baskets'}];
const mayStop = (ctx, o) => !O.stopProblem(ctx.T, by(), o);
const mayToggle = (ctx, o) => (o.listed ? mayStop(ctx, o) : mayChange(ctx, o));
const listingItems = (ctx, o, from, tab) => mayChange(ctx, o) ? [{label: 'Marketplace settings', icon: 'settings', route: 'f64.listing-settings', query: {offer: o.id}},
  mayToggle(ctx, o) && !grabtHold(o.id) && !grabtSuspended() ? {label: o.listed ? 'Hide from customers' : 'Show to customers', icon: o.listed ? 'pause' : 'store', route: 'f64.listing-saving', query: {offer: o.id, on: o.listed ? 'no' : 'yes', run: '1', ...(from ? {from} : {}), ...(tab ? {tab} : {})}} : null] : [];
// Whether customers see a live offer now: [status, the line under it].
function seenState(ctx, o) {
  const why = hiddenReason(o, ctx.demo);
  if (!why) return [['success', 'Showing'], `${n1(O.shopUnitsOf(o, ctx.demo), 'unit', 'units')}${K.groupPriceOf(ctx.M, shopCodeOf(o.batch)).length ? ' · group price' : ''}${o.till === false ? ' · not at the till' : ''}`];
  if (!o.listed && o.till === false) return [['warning', 'Not selling'], 'Hidden, and not sold at the till'];
  return [['warning', 'Hidden'], why];
}
function listPage(ctx, params) {
  const raw = params.get('tab'), tab = TABS.some(t => t.value === raw) ? raw : OLD_TABS[raw] || 'all', q = params.get('q') || '', all = ctx.O.offers, me = by(), mine = params.get('who') === 'me';
  const has = s => !q || String(s).toLowerCase().includes(q.trim().toLowerCase());
  const bucket = o => { const s = O.stateOf(o, ctx.demo); return s === 'approved' ? 'live' : s === 'pending' ? 'awaiting' : ['returned', 'paused', 'over'].includes(s) ? 'action' : 'ended'; };
  const type = TYPES.some(t => t.value === params.get('type')) ? params.get('type') : 'all';
  const scope = type === 'baskets' ? [] : all.filter(o => (!mine || o.by === me.name) && (type === 'all' || S5.offerHas(ctx, o, type)) && has([o.product, o.batch, shopCodeOf(o.batch), o.id, o.by, ...S5.codesOf(ctx, o)].join(' ')));
  const baskets = ['all', 'baskets'].includes(type) ? ctx.M.baskets.filter(b => (!mine || b.by === me.name) && has([b.id, b.title, b.by, ...b.items, ...S5.basketItems(ctx, b)].join(' '))) : [];
  const lst = params.get('lst') || 'all', seen = showing => lst === 'all' || (lst === 'hidden') !== showing;
  // All lists what needs someone first, then what waits, what is live and what has ended.
  const here = k => (k === 'all' ? ['action', 'awaiting', 'live', 'ended'].flatMap(here) : [...scope.filter(o => bucket(o) === k).map(o => ({o})), ...baskets.filter(b => S5.basketBucket(ctx, b) === k).map(b => ({b}))]);
  const rows = here(tab).filter(r => tab !== 'live' || seen(r.o ? !hiddenReason(r.o, ctx.demo) : S5.basketShowing(ctx, r.b)));
  const S = loadSales(), waiting = shopWaitingByBatch(ctx.demo, S);
  const pick = (id, label, param, value, options) => ({id, label, param, value, options});
  const filters = [pick('status', 'Status', 'tab', tab, TABS), pick('type', 'Type', 'type', type, TYPES),
    ...(tab === 'live' ? [pick('lst', 'Visibility', 'lst', lst, [{value: 'all', label: 'Showing and hidden'}, {value: 'showing', label: 'Showing'}, {value: 'hidden', label: 'Not showing'}])] : []),
    pick('who', 'Asked by', 'who', mine ? 'me' : 'all', [{value: 'all', label: 'Asked by anyone'}, {value: 'me', label: 'Only my requests'}])];
  const took = all.filter(o => ['approved', 'ended'].includes(o.status)), fig = took.map(o => outcomeOf(o, S));
  const units = fig.reduce((n, f) => n + f.units, 0), margin = fig.reduce((n, f) => n + f.margin, 0);
  const liveNow = all.filter(o => bucket(o) === 'live'), mayBasket = K.mayRun(ctx.T, me), shown = liveNow.filter(o => !hiddenReason(o, ctx.demo)).length;
  const sum = figures('Offers', [{name: 'Active offers', value: String(liveNow.length), note: O.marketOf(ctx.O).paused ? 'At the till. Marketplace paused' : `${shown} shown to customers`, route: 'f8.open-active', query: {tab: 'live'}},
    {name: 'To approve', value: String(all.filter(o => bucket(o) === 'awaiting').length), note: 'Need a decision', route: 'f8.open-active', query: {tab: 'awaiting'}}, {name: 'Units sold on offer', value: String(units), note: 'Since approval'}, {name: 'Margin made', value: money(margin), note: 'After the discount'}]);
  const endsOf = (o, b) => o.status === 'ended' ? showDate(o.endedOn) : o.to ? showDate(o.to) : b ? dayText(O.daysLeftOf(b)) : 'Batch gone';
  const menu = o => {
    const k = bucket(o), s = O.stateOf(o, ctx.demo);
    const first = s === 'pending' && O.mayDecide(ctx.T, me) && o.by !== me.name ? {label: 'Review and decide', icon: 'checkCircle', route: 'f6.review-request', query: {offer: o.id}} : s === 'over' ? {label: 'Count and close', icon: 'checkCircle', route: 'f9.close-batch', query: {offer: o.id}} : {label: 'View offer', icon: 'percent', route: 'f8.discount-detail', query: {offer: o.id}};
    return menuCell(`offer-${o.id}`, `Actions for ${o.id}`, [first, ...(k === 'live' ? listingItems(ctx, o, 'list', tab) : [])]);
  };
  const listRows = rows.map(x => {
    if (x.b) return S5.basketRow(ctx, x.b, {pickup: type === 'baskets'});
    const o = x.o, b = O.batchOf(ctx.demo, o.batch), f = ['approved', 'ended'].includes(o.status) ? outcomeOf(o, S) : null;
    const waits = o.status !== 'ended' && waiting[o.batch] ? `${waiting[o.batch]} waiting` : '';
    return {cells: [nameCell({title: o.product, sub: `${o.id} · ${o.by}`, image: photoOf(ctx, o.productCode), route: 'f8.discount-detail', query: {offer: o.id}, sr: o.id}),
      numCell(money(O.priceAt(o.original, o.rate)), `${o.rate}% off${o.extra ? ` + ${XT.EXTRA_NAME[o.extra.type].toLowerCase()}` : ''}`),
      f ? numCell(f.units, waits || `${b ? b.onHand : 0} left`) : numCell('—', waits || `${b ? b.onHand : 0} in the batch`), textCell(endsOf(o, b)),
      statusCell(tab === 'live' ? seenState(ctx, o)[0] : STATUS[O.stateOf(o, ctx.demo)]), menu(o)]};
  });
  // Nothing yet: the orange button sits in the empty block, and the title row does not repeat it.
  const narrowed = !!(q || mine || type !== 'all' || (tab === 'live' && lst !== 'all'));
  const first = !rows.length && !narrowed && ['all', 'live', 'awaiting'].includes(tab);
  const make = button({label: 'New offer', variant: 'primary', route: 'f5.request-discount', query: {from: 'offers'}, lead: 'plus'});
  const empty = narrowed ? {title: 'Nothing matches', text: 'Try another word, or clear the search and filters.', action: button({label: 'Clear search and filters', variant: 'secondary', route: 'f8.open-active'}), lead: 'search'}
    : {title: {all: 'No offer yet', live: 'No active offer', awaiting: 'Nothing is waiting', action: 'Nothing needs action', ended: 'No ended offer yet'}[tab], text: {all: 'An offer you make, and every basket, appears here.', live: 'Make an offer for any product.', awaiting: 'Requests wait here until another person decides them.', action: 'A request sent back for changes, a paused offer, or an offer to count and close, appears here.', ended: 'Rejected and ended offers are kept here.'}[tab], action: first ? make : '', lead: 'percent'};
  const baskets1 = type === 'baskets';
  const body = pagedTable({label: baskets1 ? 'Baskets' : 'Offers', cols: [[baskets1 ? 'Basket' : 'Offer', 'minmax(0,2.2fr)'], ['Price', 'minmax(0,1fr)'], [baskets1 ? 'Pickup' : 'Sold', 'minmax(0,0.9fr)'], ['Ends', 'minmax(0,1fr)'], [tab === 'live' ? 'Marketplace' : 'Status', 'minmax(0,1fr)'], ['Actions', 'var(--rt-control)']],
    rows: listRows, page: params.get('page'), noun: baskets1 ? ['basket', 'baskets'] : ['offer', 'offers'], empty});
  const dots = [mayBasket ? {label: 'New basket', icon: 'bag', route: 'f64.basket-form'} : null, {label: 'Promo codes', icon: 'percent', route: 'f64.promo-codes'}, {label: 'Requests from shoppers', icon: 'send', route: 'f76.requests'}];
  // Shoppers ask for offers from the store page: they are answered here, with one of the offers.
  const asked = acts('market.manage') ? requests().filter(r => r.store === K.OWN_STORE && r.status === 'waiting').length : 0;
  const asks = asked ? notice({title: `${asked} ${asked === 1 ? 'shopper asked' : 'shoppers asked'} for offers`, action: button({label: 'Answer', variant: 'secondary', compact: true, route: 'f76.requests'})}) : '';
  const view = params.get('view') === 'results' ? 'results' : 'offers';
  const viewPick = pick('view', 'View', 'view', view, [{value: 'offers', label: 'Offers'}, {value: 'results', label: 'Results'}]);
  return `<div class="list-page">` + marketHead(ctx, {main: first ? '' : make, dots}) + pausedNote(ctx) + marketTabs(ctx.demo, ctx.O, 'offers') + asks + sum + (view === 'results' ? resultsList(ctx, params, viewPick) : filterBar({q, search: 'Search offer, basket, product or code', filters: [viewPick, ...filters]}) + body) + `</div>`;
}
function detailPage(ctx, params) {
  const o = offerIn(ctx, params); if (!o) return missing();
  const b = O.batchOf(ctx.demo, o.batch), s = O.stateOf(o, ctx.demo), out = outcomeOf(o, loadSales()), me = by();
  const live = s === 'approved', link = b ? `<a class="link-action" href="#" data-route-to="f2.batch-record" data-query="${esc(new URLSearchParams({batch: b.code, location: b.location}).toString())}">${esc(b.code)}</a>` : esc(o.batch);
  const info = factsPanel([['Product', o.product], ['Batch', link, 'html'], ['Discount', `${o.rate}% off${o.requested && o.requested !== o.rate ? ` (asked for ${o.requested}%)` : ''}`], ['Price', `${money(O.priceAt(o.original, o.rate))} instead of ${money(o.original)}`], ['Cost of the batch', money(o.cost)], o.extra ? ['Extra', extraText(o.extra).replace(/^./, c => c.toUpperCase())] : null,
    o.belowCost ? ['Below cost', 'Accepted by the approver'] : null, ['Asked by', `${o.by} on ${showDate(o.on)}`], o.reason ? ['Why', o.reason] : null, o.decidedBy ? [o.status === 'rejected' ? 'Rejected by' : o.status === 'returned' ? 'Returned by' : 'Approved by', `${o.decidedBy} on ${showDate(o.decidedOn)}`] : null, o.note ? ['Note', o.note] : null,
    o.status === 'approved' || o.status === 'ended' ? ['Ends', o.to ? showDate(o.to) : 'When the batch sells out or expires'] : null, b ? ['Units left', String(b.onHand)] : null]);
  const result = ['approved', 'ended'].includes(o.status) ? part('achieved', 'What it achieved', 'Since it was approved.', factsPanel([['Units sold on offer', String(out.units)], ['Sales', String(out.sales)], ['Revenue before tax', money(out.revenue)], ['Given up against the full price', money(out.given)], ['Margin made', money(out.margin)], o.status === 'ended' ? ['Counted at the end', `${o.counted} (system ${o.left}${o.diff ? `, difference ${o.diff}` : ''})`] : null])) : '';
  const rating = ratingOfBatch(o.batch, loadSales()), [seen, seenLine] = live ? seenState(ctx, o) : [null, ''];
  const market = live ? part('marketplace', 'Marketplace', o.by === me.name && !mayStop(ctx, o) ? `${O.stopProblem(ctx.T, me, o)}${mayChange(ctx, o) ? '' : ' You can see it here.'}` : 'What customers see in the shop.',
    factsPanel([['Customers see it', `${chip(seen[0], seen[1])}<small class="sub"> ${esc(seenLine)}</small>`, 'html'], ['Units for customers', o.shopUnits ? `${O.shopUnitsOf(o, ctx.demo)} (kept to ${o.shopUnits})` : `${O.shopUnitsOf(o, ctx.demo)} (every unit that can be sold)`], rating ? ['Customer rating', `${rating.percent}% liked · ${n1(rating.count, 'rating', 'ratings')}`] : null]),
    mayChange(ctx, o) ? button({label: 'Edit', variant: 'ghost', compact: true, route: 'f64.listing-settings', query: {offer: o.id}, aria: 'Marketplace settings', lead: 'pencil'}) : '') : '';
  const extras = S5.extraParts(ctx, o, params);
  const history = historyTable((o.history || []).map(h => ({what: h.what, when: h.on, by: h.by})).reverse(), {units: false, text: 'Everything that happened to this offer.', page: params.get('hp')});
  const gone = (o.endedAlone && o.endedAlone.stopped) || [];
  const stopped = gone.length ? ` Ended with it: ${gone.join(', ')}.` : '';
  const note = s === 'over' ? notice({title: 'This offer is over', text: `${o.to && O.endedForGood(o, ctx.demo).endsWith('end date') ? 'The end date has passed.' : 'The batch sold out or passed its date.'} Count what is left to close it.${stopped}`, tone: 'info'})
    : s === 'paused' ? notice({title: 'This offer is paused', text: `No unit can be sold now: ${O.pausedWhy(o, ctx.demo)} The offer starts again on its own when units can be sold.${stopped}`, tone: 'warning'})
    : o.status === 'returned' ? notice({title: `Returned by ${o.decidedBy}`, text: o.note, tone: 'warning'}) : '';
  // The next step is the one orange button; every other action is behind the three dots.
  let main = '';
  if (o.status === 'pending' && O.mayDecide(ctx.T, me) && o.by !== me.name) main = button({label: 'Review and decide', variant: 'primary', route: 'f6.review-request', query: {offer: o.id}, lead: 'checkCircle'});
  if (o.status === 'returned' && o.by === me.name) main = button({label: 'Edit and send again', variant: 'primary', route: 'f5.request-discount', query: {offer: o.id}, lead: 'pencil'});
  if (s === 'over' && mayStop(ctx, o)) main = button({label: 'Count and close', variant: 'primary', route: 'f9.close-batch', query: {offer: o.id}, lead: 'checkCircle'});
  const withdraws = ['pending', 'returned'].includes(o.status) && o.by === me.name;
  const dots = [...(live ? listingItems(ctx, o, '') : []), ...extras.dots, b ? {label: 'View batch', icon: 'box', route: 'f2.batch-record', query: {batch: b.code, location: b.location}} : null,
    withdraws ? {label: 'Withdraw request', icon: 'trash', open: 'withdraw', danger: true} : null, o.status === 'approved' && s !== 'over' && mayStop(ctx, o) ? {label: 'End offer', icon: 'x', route: 'f9.close-batch', query: {offer: o.id}, danger: true} : null];
  const dialog = withdraws ? ask({id: 'withdraw', title: `Withdraw ${o.id}?`, danger: true, text: 'The request is closed and no one can approve it. You can ask again with a new offer.', yes: {label: 'Withdraw request', route: 'f8.withdrawing', query: {offer: o.id, run: '1'}}, no: 'Keep request'}) : '';
  return recordPage(recordHead({back: BACK.offers, title: `Offer ${o.id}`, image: photoOf(ctx, o.productCode), state: STATUS[s], line: `${o.product} · ${o.rate}% off`, mainHtml: main, menuHtml: moreMenu('page-more', 'Offer actions', dots)}),
    note, part('offer', 'The offer', 'The price, and who asked and decided.', info), market, extras.html, result, history) + extras.dialogs + dialog;
}
function withdrawWrites(ctx, params) {
  const o = offerIn(ctx, params); if (!o || params.get('run') !== '1') { goTo('f8.open-active', {}); return; }
  const r = O.withdraw(ctx.O, o, by()); goTo(r.error ? 'f8.discount-detail' : 'f8.open-active', r.error ? {offer: o.id} : {tab: 'awaiting', saved: 'withdrawn'});
}

// ---------- ending an offer: count what is left (flow 9) ----------
function closeState(ctx, params, o) {
  const b = O.batchOf(ctx.demo, o.batch), counted = params.has('counted') ? params.get('counted').trim() : '', reason = params.get('reason') || '';
  return {b, counted, reason, e: O.endProblems(ctx.O, ctx.demo, o, {counted, reason}, by(), ctx.T)};
}
function closePage(ctx, params) {
  const o = offerIn(ctx, params); if (!o) return missing();
  if (o.status !== 'approved') return detailPage(ctx, params);
  const st = closeState(ctx, params, o), show = params.get('check') === '1' || params.has('counted'), sys = st.b ? st.b.onHand : 0;
  const diff = /^\d+$/.test(st.counted) && Number(st.counted) !== sys;
  const split = !!st.b && !!st.b.places && st.b.places !== st.b.location;
  const c = editable(formField({id: 'f-counted', label: split ? 'Units counted in all places (required)' : 'Units counted on the shelf (required)', value: st.counted, error: show && st.e.counted ? st.e.counted : '', helper: split ? `The system shows ${sys}: ${st.b.places}.` : `The system shows ${sys}.`}), 'f-counted', 'counted');
  const r = diff ? editable(formField({id: 'f-reason', label: 'Why the count is different (required)', value: st.reason, error: show && st.e.reason ? st.e.reason : ''}), 'f-reason', 'reason') : '';
  const out = outcomeOf(o, loadSales());
  return pageHead({back: offerPageBack(o), title: `Count and close ${o.id}`, lead: `${o.product} · ${o.batch}`}) + (st.e.general ? notice({title: 'You cannot close this offer', text: st.e.general, tone: 'info'}) : '') +
    `<div class="stack">${card('So far', facts([['Units sold on offer', String(out.units)], ['Revenue before tax', money(out.revenue)], ['Units in the system', String(sys)]]))}${st.e.general ? '' : S5.stopsCard(ctx, o, 'Ending the offer also ends these.')}${card('Count what is left', `<div class="form-grid">${c}${r}</div><p class="card-text">The offer ends. A difference is kept with the offer; adjust the stock itself with a count in Inventory.</p>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f8.discount-detail', query: {offer: o.id}})}${button({label: 'End offer', variant: 'primary', route: 'f9.close-saving', query: {offer: o.id, counted: st.counted, reason: st.reason, run: '1'}, disabled: !!Object.keys(st.e).length})}</div>`;
}
function closeWrites(ctx, params) {
  const o = offerIn(ctx, params); if (!o || params.get('run') !== '1') { goTo(o ? 'f9.close-batch' : 'f8.open-active', o ? {offer: o.id} : {}); return; }
  const had = K.hasDependants(K.dependantsOf(ctx.M, o));
  const st = closeState(ctx, params, o), r = O.endOffer(ctx.O, ctx.demo, o, {counted: st.counted, reason: st.reason}, by(), loadSales().sales.length);
  if (!r.error) K.stopDependants(ctx.M, ctx.O, o, by(), 'The offer was ended');
  goTo(r.error ? 'f9.close-batch' : 'f8.discount-detail', r.error ? {offer: o.id, counted: st.counted, reason: st.reason, check: '1'} : {offer: o.id, saved: had ? 'endedStop' : 'ended'});
}

function render({route, found, params}) {
  return Promise.all([loadCtx(), loadStores(), loadJson('catalog.json'), loadJson('shop-orders.json')]).then(([ctx, [pricing, demo], cat, shopOrders]) => {
    setExampleOrders(shopOrders.orders);
    ctx.demo = demo; ctx.O = O.loadOffers(); ctx.M = loadMarket(); ctx.sub = `${ctx.branch} · 18 Oct 2026`;
    ctx.products = catalogOf(pricing, cat.products).map(p => applyStored(pricing, p));
    buildFrame(ctx, route); bindDates();
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const W = {'f5.request-saving': () => requestWrites(ctx, params), 'f6.publish-saving': () => decisionWrites(ctx, route, params), 'f7.return-saving': () => decisionWrites(ctx, route, params), 'f6.reject-saving': () => decisionWrites(ctx, route, params), 'f9.close-saving': () => closeWrites(ctx, params), 'f8.withdrawing': () => withdrawWrites(ctx, params)};
    if (W[route]) return W[route]();
    const pages = {'f4.view-expiry-queue': expiryPage, 'f5.request-discount': requestPage, 'f6.review-request': reviewPage, 'f7.return-blank': (c, p) => reasonPage(c, p, 'return'), 'f6.reject-request': (c, p) => reasonPage(c, p, 'reject'), 'f8.open-active': listPage, 'f8.discount-detail': detailPage, 'f9.close-batch': closePage};
    showMain((pages[route] || expiryPage)(ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}

mount({defaultRoute: 'f4.view-expiry-queue', render});
