// Smarter buying and receiving (owner, 12 Dec 2026, packages 3, 14 and 12): receive from a picture of the invoice, ask suppliers for quotes,
// and bring in a supplier's price list. Reading the picture and the list is simulated: the draft comes from the open order and the current
// prices, and everything is checked and changed by the person before it is saved.
import {mount, goTo, setParams} from '../../components/app.js';
import {esc, button, formField, emptyBlock, notice} from '../../components/ui.js';
import {loadCtx, buildFrame, editable, setToast, showMain, ready, productOf, liveProducts, purchasingList, missingPage} from './frame.js';
import {icon} from '../../system/icons.js';
import {upload, pageHead, part, wide, nameCell} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, factsPanel, recordPage, formCard, choiceField, formShell, dayText} from '../../components/list-parts.js';
import {dateInput, bindDates} from '../team/team-frame.js';
import {acts, mayOpen} from '../../components/access.js';
import {belowCost} from '../../components/vat.js';
import * as PD from '../../components/purchasing-data.js';
import * as PR from '../../components/pricing-data.js';
import {quotesOf, saveQuote, QUOTE_STAGE, askedOf, cheapest, ordersFromQuote, applyList, readPriceList, listsOf, listOf, listLines, saveList, scannerOf, saveScanner} from '../../components/smart-buy.js';

const DELIVERIES = 'f32.deliveries', QUOTES = 'f71.quotes', PRODUCTS = 'f12.browse-products';
const TOASTS = {asked: 'Quote request sent to the suppliers', listed: 'Price list saved', answer: 'Answer saved', scanner: 'Scanner saved'};
const plus = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const actor = ctx => PD.actorOf(ctx.P);
const text = (params, key, label, value, extra = {}) => editable(formField({id: `f-${key}`, label, value: params.has(key) ? params.get(key) : value, ...extra}), `f-${key}`, key);
const val = (params, key, value) => (params.has(key) ? params.get(key) : String(value));
const grid = html => `<div class="form-grid">${html}</div>`;
const keep = params => Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'toast', 'saved'].includes(k)));
// Our own upload part. The chosen file's name is kept in the address, so the screen draws it again with the file in place.
const pickFile = (name, value) => { const u = new URL(location.href); if (value) u.searchParams.set('file', value); else u.searchParams.delete('file'); history.replaceState(null, '', u); window.dispatchEvent(new Event('grabt:state')); };
const filePick = (label, types, typesText, chosen, read) => `<div class="form-field is-wide"><p class="field-label">${esc(label)}</p>${upload({id: 'f-file', label, types, typesText, max: 1,
  files: chosen ? [{name: chosen}] : [], onAdd: ([file]) => (read ? file.text().then(t => { read(file.name, t); pickFile('file', file.name); }) : pickFile('file', file.name)), onRemove: () => pickFile('file', '')})}</div>`;
const waiting = words => `<p class="field-help">${esc(words)}</p>`;
const WHOLE = /^\d{1,5}$/, MONEY = /^\d{1,6}(\.\d{1,2})?$/;

// ---------- receive from a picture ----------
const receivable = ctx => ctx.P.orders.filter(o => PD.canReceive(o) && PD.outstandingOf(o) > 0);
const orderLabel = (ctx, o) => `${o.id} · ${PD.supplierOf(ctx.P, o.supplier).name}`;
const picture = name => /\.(jpe?g|png|pdf)$/i.test(name);
function photoStart(ctx, params) {
  const orders = receivable(ctx), po = val(params, 'po', orders[0] ? orders[0].id : ''), file = params.get('file') || '';
  if (!orders.length) return missingPage({back: {label: 'Incoming', route: DELIVERIES}, title: 'No delivery is expected', text: 'Make or send an order first, then receive it from a picture.'});
  const bad = !!file && !picture(file);
  return formShell({back: {label: 'Incoming', route: DELIVERIES}, title: 'Receive from a photo', lead: 'Take a picture of the supplier’s invoice. You check it before anything is saved.',
    note: bad ? notice({title: 'This file cannot be read. Choose a JPG, PNG or PDF of the invoice.'}) : '',
    cards: formCard('The invoice', grid(choiceField({id: 'po', label: 'Order it belongs to', value: po, options: orders.map(o => ({value: o.id, label: orderLabel(ctx, o)}))}) +
      filePick('Picture or file', ['jpg', 'jpeg', 'png', 'pdf'], 'The whole page, in good light', file))) + (file ? '' : waiting('Add the picture or file to go on.')),
    main: button({label: 'Read the invoice', variant: 'primary', route: 'f32.photo-draft', query: {po, file}, disabled: !file || bad || !po})});
}
function draftOf(ctx, params) {
  const o = PD.orderOf(ctx.P, params.get('po'));
  if (!o || !PD.canReceive(o) || !PD.outstandingOf(o)) return null;
  const open = o.lines.filter(l => PD.outstandingOfLine(o, l) > 0);
  const lines = open.map((l, i) => {
    const p = productOf(ctx, l.product), out = PD.outstandingOfLine(o, l);
    // The reader is never sure of everything: the date of the last line is left for the person to read.
    const v = {qty: val(params, `q_${l.product}`, out), lot: val(params, `l_${l.product}`, `SL-${o.id.slice(3)}${i + 1}`), expiry: val(params, `e_${l.product}`, i === open.length - 1 ? '' : plus(PD.TODAY_ISO, 120))};
    const limit = out + PD.toleranceOf(ctx.P, l);
    const e = {qty: !WHOLE.test(v.qty) ? 'Enter a whole number.' : Number(v.qty) > limit ? `At most ${limit}.` : '', expiry: v.expiry && v.expiry <= PD.TODAY_ISO ? 'This date has passed.' : ''};
    return {l, p, out, v, e, cost: PD.unitPrice(l)};
  });
  const total = lines.reduce((n, x) => n + (WHOLE.test(x.v.qty) ? Number(x.v.qty) * x.cost : 0), 0) * (1 + PD.rulesOf(ctx.P).vat / 100);
  const inv = {number: val(params, 'inv', `INV-${o.id.slice(3)}-${(o.invoices || []).length + 1}`), amount: val(params, 'amount', total.toFixed(2))};
  const taken = PD.invoiceUsed(ctx.P, o.supplier, inv.number.trim());
  const ok = lines.every(x => !x.e.qty && !x.e.expiry && x.v.expiry && x.v.lot.trim()) && lines.some(x => Number(x.v.qty) > 0) && !!inv.number.trim() && !taken && MONEY.test(inv.amount);
  return {o, lines, inv, taken, ok};
}
function photoDraft(ctx, params) {
  const d = draftOf(ctx, params);
  if (!d) return photoStart(ctx, new URLSearchParams());
  const doubts = d.lines.filter(x => !x.v.expiry).length;
  const cards = d.lines.map(x => formCard(x.p.name, grid(text(params, `q_${x.l.product}`, 'Units on the invoice', x.v.qty, {error: x.e.qty, helper: x.e.qty ? '' : `${x.out} still to come`}) + text(params, `l_${x.l.product}`, 'Batch from the supplier', x.v.lot) +
    dateInput(`e_${x.l.product}`, {label: 'Expiry date', value: x.v.expiry, error: x.e.expiry || (x.v.expiry ? '' : 'Check the date on the pack.')})), `${PD.money(x.cost)} a unit`)).join('');
  return formShell({back: {label: 'Receive from a photo', route: 'f32.photo-start'}, title: 'Check the invoice', lead: `${orderLabel(ctx, d.o)} · ${params.get('file') || 'picture'}`,
    note: doubts ? notice({title: `${doubts} ${doubts === 1 ? 'value needs' : 'values need'} a look. Nothing is saved until you confirm.`}) : '',
    cards: cards + formCard('The bill', grid(text(params, 'inv', 'Invoice number', d.inv.number, {error: d.taken ? 'This number is already recorded for this supplier.' : ''}) + text(params, 'amount', 'Amount with VAT (SAR)', d.inv.amount))),
    main: button({label: 'Confirm and receive', variant: 'primary', route: 'f32.photo-saving', query: {...keep(params), run: '1'}, disabled: !d.ok})});
}
function photoSave(ctx, params) {
  const d = draftOf(ctx, params);
  if (params.get('run') !== '1' || !d || !d.ok || !acts('po.receive')) { goTo('f32.photo-draft', keep(params)); return; }
  const by = actor(ctx), recs = [];
  for (const x of d.lines) {
    const units = Number(x.v.qty);
    if (units > 0) recs.push(PD.receiveDelivery(ctx.P, ctx.demo, d.o, x.p, {ref: d.inv.number.trim(), counted: units, lot: x.v.lot.trim(), expiry: x.v.expiry, accepted: units, hold: 0, rejected: 0, note: 'Read from a photo of the invoice'}, by));
  }
  PD.addInvoice(ctx.P, d.o, {number: d.inv.number, date: PD.TODAY_ISO, amount: d.inv.amount}, by);
  goTo('f32.photo-done', {po: d.o.id, recs: recs.map(r => r.id).join('.'), inv: d.inv.number.trim()});
}
function photoDone(ctx, params) {
  const o = PD.orderOf(ctx.P, params.get('po')), ids = String(params.get('recs') || '').split('.');
  const recs = o ? o.receipts.filter(r => ids.includes(r.id)) : [], inv = o && (o.invoices || []).find(i => i.number === params.get('inv'));
  if (!o || !recs.length || !inv) return missingPage({back: {label: 'Incoming', route: DELIVERIES}, title: 'Receipt not found', text: 'Open the delivery from Incoming.'});
  const units = recs.reduce((n, r) => n + r.counted, 0);
  return recordPage(pageHead({back: {label: 'Incoming', route: DELIVERIES}, title: 'Delivery received', lead: orderLabel(ctx, o), mainHtml: mayOpen('f34.putaway-queue', '') ? button({label: 'Put away', variant: 'primary', route: 'f34.putaway-queue'}) : ''}),
    part('made', 'Stock and the bill are made', 'The units wait in the receiving bay.', factsPanel([['Receipts', recs.map(r => r.id).join(', ')], ['Units', String(units)], ['Supplier bill', `${inv.number} · ${PD.money(inv.amount)}`], ['Due', dayText(PD.dueOf(ctx.P, o, inv))]])));
}

// ---------- quotes ----------
const supName = (ctx, code) => (PD.supplierOf(ctx.P, code) || {name: code || ''}).name;
const answersIn = q => q.suppliers.filter(s => q.answers[s]).length;
function quotesPage(ctx, params) {
  const rank = {review: 0, waiting: 1, done: 2, expired: 3};
  const rows = [...quotesOf(ctx.P)].sort((a, b) => rank[askedOf(a)] - rank[askedOf(b)]).map(q => ({text: q.id, cells: [
    nameCell({title: q.id, sub: `${q.lines.length} ${q.lines.length === 1 ? 'product' : 'products'} · ${q.suppliers.length} suppliers`, route: 'f71.quote', query: {quote: q.id}}),
    textCell(dayText(q.asked)), numCell(`${answersIn(q)} of ${q.suppliers.length}`), textCell(dayText(q.answerBy)), statusCell(QUOTE_STAGE[askedOf(q)])]}));
  const ask = acts('po.make') ? button({label: 'Ask for quotes', variant: 'primary', route: 'f71.ask', lead: 'plus'}) : '';
  return purchasingList(ctx, 'quotes', wide('quotes', 'Quote requests', 'The ones that need you first.', pagedTable({label: 'Quote requests', cols: [['Request', 'minmax(0,1.6fr)'], ['Asked', 'minmax(0,1fr)'], ['Answers', 'minmax(0,0.8fr)'], ['Answer by', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)']], rows, page: params.get('page'), noun: ['request', 'requests'],
    empty: {title: 'No quote request yet', text: 'Ask a few suppliers for a price and compare them side by side.', lead: 'bag'}})), {main: false, action: ask});
}
function askState(ctx, params) {
  const products = liveProducts(ctx).filter(p => PD.suppliersFor(ctx.P, p.code).length);
  const count = Math.min(Math.max(Number(params.get('n')) || 2, 1), products.length || 1);
  const lines = Array.from({length: count}, (_, x) => x + 1).map(i => ({i, product: val(params, `p${i}`, i === 1 ? (products[0] || {}).code || 'none' : 'none'), units: val(params, `u${i}`, i === 1 ? '24' : '')}));
  const used = lines.filter(l => l.product !== 'none');
  const suppliers = PD.activeSuppliers(ctx.P).map(s => ({code: s.code, name: s.name, sells: used.filter(l => PD.refOf(s, l.product)).length, on: params.has(`s_${s.code}`) ? params.get(`s_${s.code}`) === 'on' : used.some(l => PD.refOf(s, l.product))}));
  const answerBy = val(params, 'by', plus(PD.TODAY_ISO, 3));
  const twice = new Set(used.map(l => l.product)).size !== used.length;
  const ok = !!used.length && !twice && used.every(l => WHOLE.test(l.units) && Number(l.units) > 0) && suppliers.filter(s => s.on).length >= 2 && answerBy > PD.TODAY_ISO;
  return {products, lines, used, suppliers, answerBy, twice, ok};
}
function askPage(ctx, params) {
  const s = askState(ctx, params), options = [{value: 'none', label: 'No product'}, ...s.products.map(p => ({value: p.code, label: p.name}))];
  const supplier = x => `<label class="rt-tickline"><span class="rt-tick"><input type="checkbox" data-supplier="${esc(x.code)}"${x.on ? ' checked' : ''}><i aria-hidden="true">${icon('check')}</i></span>` +
    `<span class="cell-words"><strong>${esc(x.name)}</strong><small class="sub">${x.sells ? `Sells ${x.sells} of your ${x.sells === 1 ? 'product' : 'products'} here` : 'Has not sold you these yet'}</small></span></label>`;
  const more = s.lines.length < s.products.length ? `<div class="form-field is-wide">${button({label: 'Add a product', variant: 'secondary', lead: 'plus', set: `n=${s.lines.length + 1}`})}</div>` : '';
  return formShell({back: {label: 'Quotes', route: QUOTES}, title: 'Ask for quotes', lead: 'Ask at least two suppliers for a price on what you need.',
    cards: formCard('What you need', grid(s.lines.map(l => choiceField({id: `p${l.i}`, label: `Product ${l.i}`, value: l.product, options}) + text(params, `u${l.i}`, `Units of product ${l.i}`, l.units)).join('') + more), s.twice ? 'Choose each product once.' : 'The products and how many of each.') +
      formCard('Who to ask', grid(`<div class="form-field is-wide" role="group" aria-label="Suppliers">${s.suppliers.map(supplier).join('')}</div>` + dateInput('by', {label: 'Answer by', value: s.answerBy, error: s.answerBy <= PD.TODAY_ISO ? 'Choose a later day.' : ''})), 'Tick at least two.'),
    main: button({label: 'Send the request', variant: 'primary', route: 'f71.ask-saving', query: {...keep(params), run: '1'}, disabled: !s.ok})});
}
function askSave(ctx, params) {
  const s = askState(ctx, params);
  if (params.get('run') !== '1' || !s.ok || !acts('po.make')) { goTo('f71.ask', keep(params)); return; }
  const q = saveQuote(ctx.P, {lines: s.used.map(l => ({product: l.product, units: Number(l.units)})), suppliers: s.suppliers.filter(x => x.on).map(x => x.code), answerBy: s.answerBy}, actor(ctx));
  goTo('f71.quote', {quote: q.id, saved: 'asked'});
}
const quoteOf = (ctx, params) => quotesOf(ctx.P).find(q => q.id === params.get('quote'));
const noQuote = () => missingPage({back: {label: 'Quotes', route: QUOTES}, title: 'Request not found', text: 'Open it from Quotes.'});
function quotePage(ctx, params) {
  const q = quoteOf(ctx, params);
  if (!q) return noQuote();
  const stage = askedOf(q), waiting = q.orders ? [] : q.suppliers.filter(s => !q.answers[s]), best = cheapest(q);
  const make = stage === 'review' && acts('po.make') && best.length ? button({label: 'Make the orders', variant: 'primary', route: 'f71.order-saving', query: {quote: q.id, run: '1'}, lead: 'truck'}) : '';
  const rows = q.lines.map(l => {
    const low = best.find(b => b.product === l.product);
    return {text: l.product, cells: [nameCell({title: productOf(ctx, l.product).name, sub: low ? `Lowest: ${supName(ctx, low.supplier)}` : 'No price yet'}), numCell(String(l.units)),
      ...q.suppliers.map(s => { const price = (q.answers[s] || {})[l.product]; return numCell(price ? PD.money(price) : q.answers[s] ? 'No quote' : 'No answer', price && low && low.supplier === s ? 'Lowest' : ''); })]};
  });
  const answer = waiting.length && stage !== 'expired' && acts('po.make') ? part('answers', 'Answers still to come', 'Enter the prices a supplier sends.', factsPanel(waiting.map(s => [supName(ctx, s), 'No answer yet'])),
    waiting.map(s => button({label: `Enter ${supName(ctx, s)}’s prices`, variant: 'ghost', compact: true, route: 'f71.answer', query: {quote: q.id, sup: s}})).join('')) : '';
  const orders = (q.orders || []).filter(id => PD.orderOf(ctx.P, id));
  const made = orders.length ? part('made', 'Orders made', 'One for each supplier.', factsPanel(orders.map(id => [id, supName(ctx, PD.orderOf(ctx.P, id).supplier)])),
    orders.map(id => button({label: `Open ${id}`, variant: 'ghost', compact: true, route: 'f31.po-record', query: {po: id}})).join('')) : '';
  return recordPage(pageHead({back: {label: 'Quotes', route: QUOTES}, title: `Quotes for ${q.id}`, lead: `${QUOTE_STAGE[stage][1]} · ${answersIn(q)} of ${q.suppliers.length} answered · asked on ${dayText(q.asked)}`, mainHtml: make}),
    wide('compare', 'Price of one unit', 'The lowest price for each product is named.', pagedTable({label: 'Quotes', cols: [['Product', 'minmax(0,1.8fr)'], ['Units', 'minmax(0,0.7fr)'], ...q.suppliers.map(s => [supName(ctx, s), 'minmax(0,1fr)'])], rows, noun: ['product', 'products'], empty: {title: 'No product', text: ''}})), answer, made);
}
function answerState(ctx, params) {
  const q = quoteOf(ctx, params), sup = params.get('sup');
  if (!q || !q.suppliers.includes(sup)) return null;
  const lines = q.lines.map(l => ({...l, price: val(params, `a_${l.product}`, '')}));
  const ok = lines.some(l => l.price) && lines.every(l => !l.price || (MONEY.test(l.price) && Number(l.price) > 0));
  return {q, sup, lines, ok};
}
function answerPage(ctx, params) {
  const s = answerState(ctx, params);
  if (!s) return noQuote();
  return formShell({back: {label: s.q.id, route: 'f71.quote', query: {quote: s.q.id}}, title: `Prices from ${supName(ctx, s.sup)}`, lead: 'Leave a price empty if they have no quote for it.',
    cards: formCard('Price of one unit', grid(s.lines.map(l => text(params, `a_${l.product}`, `${productOf(ctx, l.product).name} (SAR)`, l.price, {error: l.price && !MONEY.test(l.price) ? 'Enter a price, such as 4.20.' : ''})).join(''))),
    main: button({label: 'Save the answer', variant: 'primary', route: 'f71.answer-saving', query: {...keep(params), run: '1'}, disabled: !s.ok})});
}
function answerSave(ctx, params) {
  const s = answerState(ctx, params);
  if (params.get('run') !== '1' || !s || !s.ok || !acts('po.make')) { goTo('f71.answer', keep(params)); return; }
  s.q.answers[s.sup] = Object.fromEntries(s.lines.filter(l => l.price).map(l => [l.product, Number(l.price).toFixed(2)]));
  PD.savePurchasing(ctx.P);
  goTo('f71.quote', {quote: s.q.id, saved: 'answer'});
}
function orderSave(ctx, params) {
  const q = quoteOf(ctx, params);
  if (params.get('run') === '1' && q && askedOf(q) === 'review' && acts('po.make')) ordersFromQuote(ctx.P, q, actor(ctx));
  goTo('f71.quote', q ? {quote: q.id} : {});
}

// ---------- a supplier's price list ----------
const supplierBack = sup => (sup ? {label: sup.name, route: 'f29.supplier-detail', query: {supplier: sup.code}} : {label: 'Suppliers', route: 'f29.suppliers-home'});
let read = null;
function listStart(ctx, params) {
  const suppliers = PD.activeSuppliers(ctx.P), fixed = PD.supplierOf(ctx.P, params.get('sup'));
  const sup = val(params, 'sup', suppliers[0].code), per = val(params, 'per', 'unit'), file = params.get('file') || '';
  const why = file && read && read.name === file ? read.error : '';
  const ok = !!file && !!read && read.name === file && !read.error;
  return formShell({back: supplierBack(fixed), title: 'Save a price list', lead: 'The list is kept on the supplier. No price changes until you update from it.',
    note: why ? notice({title: 'This file cannot be used', text: why, tone: 'danger'}) : '',
    cards: formCard('The list', grid(filePick('File', ['csv'], 'CSV with a barcode or name, and a price', file, (name, body) => { read = readPriceList(name, body); }) +
      choiceField({id: 'sup', label: 'Supplier', value: sup, options: suppliers.map(x => ({value: x.code, label: x.name}))}) +
      choiceField({id: 'per', label: 'Prices in the file are', value: per, options: [{value: 'unit', label: 'Per unit'}, {value: 'pack', label: 'Per pack'}]}))) + (file ? '' : waiting('Add the file to go on.')),
    main: button({label: 'Save the list', variant: 'primary', route: 'f73.price-saving', query: {act: 'save', sup, per, file, run: '1'}, disabled: !ok})});
}
// The list asked for, or the newest one of the first supplier that has one.
function chosenList(ctx, params) {
  const sup = PD.supplierOf(ctx.P, params.get('sup')) || ctx.P.suppliers.find(s => listsOf(s).length);
  return {sup, list: params.get('list') ? listOf(sup, params.get('list')) : listsOf(sup)[0]};
}
const WHAT = [{value: 'buying', label: 'Buying prices'}, {value: 'selling', label: 'Selling prices'}, {value: 'both', label: 'Buying and selling prices'}];
function reviewState(ctx, params) {
  const {sup, list} = chosenList(ctx, params);
  if (!sup || !list) return null;
  const may = acts('product.change'), what = val(params, 'what', 'buying'), eff = val(params, 'eff', PD.TODAY_ISO);
  const lines = listLines(ctx.P, ctx.pricing, sup.code, list, liveProducts(ctx)).map(x => {
    if (x.problem) return {...x, word: ['neutral', x.problem]};
    const typed = may && what !== 'buying' ? val(params, `n_${x.product}`, '') : '';
    const bad = !!typed && !(MONEY.test(typed) && Number(typed) > 0);
    const sell = typed && !bad ? Number(typed) : Number(x.selling);
    const word = belowCost(sell, Number(x.next)) ? ['danger', 'Sells below cost'] : x.next === x.was ? ['neutral', 'Same price'] : Number(x.next) > Number(x.was) ? ['warning', 'Costs more'] : ['info', 'Costs less'];
    const log = list.applied && list.applied.log.find(o => o.product === x.product);
    return {...x, typed, bad, word, shownWas: log && x.was === x.next ? log.buyingWas : x.was};
  });
  const ready = lines.filter(x => !x.problem);
  const buying = what === 'selling' ? [] : ready.filter(x => x.next !== x.was);
  const sells = ready.filter(x => x.typed && !x.bad && Number(x.typed).toFixed(2) !== x.selling).map(x => ({product: x.product, price: x.typed}));
  const late = what !== 'buying' && eff < PD.TODAY_ISO;
  const ok = may && !late && !ready.some(x => x.bad) && (buying.length + sells.length > 0);
  return {sup, list, may, what, eff, late, lines, ready, buying, sells, ok};
}
function reviewList(ctx, params) {
  const s = reviewState(ctx, params);
  if (!s) return missingPage({back: {label: 'Suppliers', route: 'f29.suppliers-home'}, title: 'No price list here', text: 'Save a supplier’s list first.'});
  const rows = s.lines.map(x => ({text: x.title, cells: [nameCell({title: x.title, sub: x.problem ? 'Left out' : `Supplier code ${x.ref.code}`}), numCell(x.problem ? '—' : PR.money(x.shownWas)), numCell(x.problem ? '—' : PR.money(x.next)), numCell(x.problem ? '—' : PR.money(x.selling)), statusCell(x.word)]}));
  const below = s.ready.filter(x => x.word[1] === 'Sells below cost').length;
  const n = s.buying.length + s.sells.length;
  const main = s.may ? button({label: n ? `Update ${n} ${n === 1 ? 'price' : 'prices'}` : 'Update prices', variant: 'primary', route: 'f73.price-saving', query: {...keep(params), act: 'apply', sup: s.sup.code, list: s.list.id, run: '1'}, lead: 'check', disabled: !s.ok}) : '';
  const update = !s.may ? notice({tone: 'info', title: 'Only the owner or a store manager updates prices from a list.'})
    : formCard('What to update', grid(choiceField({id: 'what', label: 'Update', value: s.what, options: WHAT}) +
      (s.what === 'buying' ? '' : dateInput('eff', {label: 'Selling prices start on', value: s.eff, error: s.late ? 'Choose today or a later day.' : ''}))), 'Buying prices change at once.');
  const typed = s.may && s.what !== 'buying' && s.ready.length ? formCard('New selling prices', grid(s.ready.map(x => text(params, `n_${x.product}`, `${x.title} (SAR)`, x.typed, {error: x.bad ? 'Enter a price, such as 6.50.' : '', helper: x.bad ? '' : `Sells at ${PR.money(x.selling)}. Buying was ${PR.money(x.shownWas)}, now ${PR.money(x.next)}.`})).join('')), 'Leave a field empty to keep the price.') : '';
  const about = `${s.sup.name} · saved on ${dayText(s.list.on)} by ${s.list.by} · prices in the file are per ${s.list.per}`;
  return recordPage(pageHead({back: supplierBack(s.sup), title: s.list.name, lead: about, mainHtml: main}),
    (below ? notice({tone: 'warning', title: `${below} ${below === 1 ? 'product sells' : 'products sell'} below the new buying price.`}) : '') + update,
    wide('changes', 'The list', 'Prices are for one unit.', pagedTable({label: 'Price list rows', cols: [['Product', 'minmax(0,1.8fr)'], ['Buying before', 'minmax(0,0.9fr)'], ['Buying in list', 'minmax(0,0.9fr)'], ['Selling now', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1.2fr)']], rows, page: params.get('page'), noun: ['row', 'rows'], empty: {title: 'The list has no rows', text: ''}})), typed);
}
function listSave(ctx, params) {
  if (params.get('act') === 'save') {
    const sup = PD.supplierOf(ctx.P, params.get('sup'));
    if (params.get('run') !== '1' || !sup || !read || read.error || read.name !== params.get('file') || !(acts('po.make') || acts('product.change'))) { goTo('f73.price-list', {sup: params.get('sup') || ''}); return; }
    const list = saveList(ctx.P, sup.code, {name: read.name, rows: read.rows, per: params.get('per') === 'pack' ? 'pack' : 'unit'}, actor(ctx));
    read = null;
    goTo('f73.price-review', {sup: sup.code, list: list.id, saved: 'listed'});
    return;
  }
  const s = reviewState(ctx, params);
  if (params.get('run') !== '1' || !s || !s.ok) { goTo('f73.price-review', keep(params)); return; }
  const done = applyList(ctx.P, ctx.pricing, s.sup.code, s.list, {buying: s.buying, sells: s.sells, effective: s.eff}, actor(ctx));
  goTo('f73.price-done', {sup: s.sup.code, list: s.list.id, b: String(done.bought), s: String(done.sold), eff: s.eff});
}
function listDone(ctx, params) {
  const {sup, list} = chosenList(ctx, params);
  if (!sup || !list || !list.applied) return reviewList(ctx, params);
  const sold = Number(params.get('s') || list.applied.sold), bought = Number(params.get('b') || list.applied.bought), eff = params.get('eff') || list.applied.effective;
  return recordPage(pageHead({back: supplierBack(sup), title: 'Prices updated', lead: `${list.name} · ${sup.name}`}),
    part('done', 'What changed', 'New orders use the new buying prices.', factsPanel([['Buying prices', String(bought)], ['Selling prices', String(sold)], ...(sold ? [['Selling prices start', dayText(eff)]] : [])]),
      button({label: 'Open the list', variant: 'ghost', compact: true, route: 'f73.price-review', query: {sup: sup.code, list: list.id}})));
}

// ---------- the barcode scanner ----------
function scannerPage(ctx, params) {
  const st = scannerOf(), kind = val(params, 'kind', st.kind), code = (params.get('code') || '').trim();
  const found = code ? liveProducts(ctx).find(p => p.barcode === code) : null, sample = liveProducts(ctx).find(p => p.barcode);
  return formShell({back: {label: 'Connections', route: 'f60.integrations-home'}, title: 'Barcode scanner', lead: 'A scanner types the barcode where the cursor is.',
    cards: formCard('Connection', grid(choiceField({id: 'kind', label: 'Connected by', value: kind, options: [{value: 'none', label: 'No scanner'}, {value: 'usb', label: 'USB'}, {value: 'bluetooth', label: 'Bluetooth'}]}))) +
      formCard('Test it', grid(text(params, 'code', 'Scan or type a barcode', code, {helper: found ? `Found: ${found.name}` : code ? 'No product has this barcode.' : sample ? `For example ${sample.barcode}` : ''})) +
        (code && !found ? button({label: 'Add this product', route: 'f13.add-a-product', query: {barcode: code}, lead: 'plus'}) : '')),
    main: button({label: 'Save changes', variant: 'primary', route: 'f73.scanner-saving', query: {kind, run: '1'}})});
}
function scannerSave(ctx, params) {
  if (params.get('run') === '1' && acts('product.change')) saveScanner({kind: params.get('kind')});
  goTo('f73.scanner', {saved: 'scanner'});
}

const PAGES = {'f32.photo-start': photoStart, 'f32.photo-draft': photoDraft, 'f32.photo-done': photoDone, 'f71.quotes': quotesPage, 'f71.ask': askPage, 'f71.quote': quotePage, 'f71.answer': answerPage,
  'f73.price-list': listStart, 'f73.price-review': reviewList, 'f73.price-done': listDone, 'f73.scanner': scannerPage};
const WRITES = {'f32.photo-saving': photoSave, 'f71.ask-saving': askSave, 'f71.answer-saving': answerSave, 'f71.order-saving': orderSave, 'f73.price-saving': listSave, 'f73.scanner-saving': scannerSave};
function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route); bindDates();
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (WRITES[route]) { WRITES[route](ctx, params); return; }
    showMain((PAGES[route] || quotesPage)(ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}
// A supplier ticked or unticked, to be asked for a quote.
document.addEventListener('change', e => {
  const box = e.target.closest && e.target.closest('input[data-supplier]');
  if (box) setParams({[`s_${box.dataset.supplier}`]: box.checked ? 'on' : 'off'}, {replace: true});
});
mount({defaultRoute: QUOTES, render});
