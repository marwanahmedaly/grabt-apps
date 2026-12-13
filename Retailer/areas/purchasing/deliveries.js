// Incoming and receipts: flow 32 (owner, 25 Nov 2026; design system 27 Nov, sample system/look/ putaway). The list is the approved and dispatched orders with units still to come, and the
// replacements a supplier owes for returned stock. Receive delivery: choose the product line (an order can have several), count what arrived, inspect
// it (supplier lot, expiry, accepted, on hold, rejected: the three must add up to the count; a reason is required for held and rejected units),
// review, post. Posting saves the receipt on the order (or on the return, for a replacement), puts the accepted and held units in the Inventory
// receiving bay with a putaway task, and records an inspection hold for units on hold (they then appear under Holds and can be returned).
import {mount, goTo} from '../../components/app.js';
import {esc, button, dropdown, formField, dateField, emptyBlock, alert, checkedMark} from '../../components/ui.js';
import {loadCtx, buildFrame, editable, subOf, setToast, showMain, ready, productOf, purchasingList, missingPage, wordOf as word,
  filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, actCell, factsPanel, recordPage, textLink} from './frame.js';
import {pageHead, nameCell, part, wide} from '../../components/retail-parts.js';
import {mayOpen} from '../../components/access.js';
import {RECEIPT_REASONS, actorOf, supplierOf, orderOf, returnOf, returnHost, isReplacement, canReceive, receiveDelivery, lineUnits, unitsOf, outstandingOf, outstandingOfLine, toleranceOf, unitPrice, STAGE, WHOLE, TODAY_ISO, showDate, money, savePurchasing} from '../../components/purchasing-data.js';
import {seesCost} from '../../components/access.js';

const HOME = 'f32.deliveries';
const NUM = /^\d{1,6}$/;

// What can be received: an order, or the replacement owed for a returned batch. The key is its address parameter.
function hostOf(ctx, params) {
  if (params.get('rtn')) {
    const r = returnOf(ctx.P, params.get('rtn'));
    if (!r || !isReplacement(r) || r.status !== 'dispatched') return null;
    const h = returnHost(r);
    return outstandingOf(h) > 0 ? h : null;
  }
  const o = orderOf(ctx.P, params.get('po'));
  return o && canReceive(o) ? o : null;
}
const hkey = h => (h.isReturn ? {rtn: h.ret.id} : {po: h.id});
const hroute = h => (h.isReturn ? {route: 'f33.return-record', query: {return: h.ret.id}} : {route: 'f31.po-record', query: {po: h.id}});

function listPage(ctx, params) {
  const view = {q: params.get('q') || '', sup: params.get('sup') || 'all', when: params.get('when') || 'all'};
  const orders = ctx.P.orders.filter(canReceive);
  const repl = ctx.P.returns.filter(r => isReplacement(r) && r.status === 'dispatched').map(returnHost).filter(h => outstandingOf(h) > 0);
  const open = [...orders, ...repl];
  const recs = [...ctx.P.orders, ...ctx.P.returns.map(returnHost).filter(h => h.receipts.length)].flatMap(o => o.receipts.map(r => ({o, r}))).sort((a, b) => b.r.id.localeCompare(a.r.id));
  const nameOf = code => supplierOf(ctx.P, code).name;
  const waiting = open.map(o => {
    const late = !o.isReturn && o.delivery < TODAY_ISO, names = o.lines.map(l => productOf(ctx, l.product).name), to = hroute(o);
    return {text: [o.id, nameOf(o.supplier), ...names].join(' '), f: {sup: o.supplier, when: [late ? 'late' : 'due', ...(!o.isReturn && o.delivery === TODAY_ISO ? ['today'] : [])]}, cells: [
      nameCell({title: o.id, sub: nameOf(o.supplier), route: to.route, query: to.query}),
      textCell(names[0], names.length > 1 ? `+ ${names.length - 1} more` : ''),
      textCell(o.isReturn ? 'When it is sent' : showDate(o.delivery)), numCell(`${outstandingOf(o)} of ${unitsOf(o)}`),
      statusCell(o.isReturn ? ['info', 'Replacement due'] : late ? ['danger', 'Late'] : STAGE[o.status]),
      actCell({label: 'Receive', lead: 'box', route: 'f32.receipt-start', query: hkey(o), aria: `Receive delivery, ${o.id}`})]};
  });
  const done = recs.map(({o, r}) => {
    const p = productOf(ctx, r.product), to = hroute(o);
    return {text: [r.id, o.id, nameOf(o.supplier), p.name, r.batch || '', r.ref || ''].join(' '), f: {sup: o.supplier}, cells: [
      textCell(r.id, `${showDate(r.on)} · ${r.by}`), `<div>${textLink(o.id, to.route, to.query)}</div>`, textCell(p.name),
      numCell(String(r.counted)), numCell(String(r.accepted)), numCell(String(r.hold)), numCell(String(r.rejected)),
      r.batch ? `<div>${textLink(r.batch, 'f2.batch-record', {batch: r.batch})}</div>` : textCell('—')]};
  });
  const bar = filterBar({q: view.q, search: 'Search order, supplier, product or receipt', filters: [
    {id: 'sup', label: 'Supplier', value: view.sup, options: optionsOf('All suppliers', ctx.P.suppliers.map(s => ({value: s.code, label: s.name})))},
    {id: 'when', label: 'Expected', value: view.when, options: [{value: 'all', label: 'Any date'}, {value: 'today', label: 'Today'}, {value: 'late', label: 'Late only'}]},
  ]});
  const first = wide('waiting', 'Waiting to arrive', 'Approved orders and replacements with units still to come.', pagedTable({label: 'Incoming', page: params.get('page'), noun: ['delivery', 'deliveries'],
    cols: [['Order', 'minmax(0,1.4fr)'], ['Product', 'minmax(0,1.3fr)'], ['Expected', 'minmax(0,1fr)'], ['Units to come', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1.1fr)'], ['Action', 'var(--size-160)']],
    rows: shownRows(waiting, {q: view.q, picked: {sup: view.sup, when: view.when}}),
    empty: open.length ? noMatch(HOME) : {title: 'No delivery is expected', text: 'An approved order shows here until it has all arrived.', action: button({label: 'View purchase orders', route: 'f31.purchasing-home'}), lead: 'truck'}}));
  const second = recs.length ? wide('received', 'Already received', 'Newest first.', pagedTable({label: 'Recent receipts', page: params.get('rpage'), param: 'rpage', noun: ['receipt', 'receipts'],
    cols: [['Receipt', 'minmax(0,1.5fr)'], ['Order', 'minmax(0,0.8fr)'], ['Product', 'minmax(0,1.2fr)'], ['Counted', 'minmax(0,0.6fr)'], ['Accepted', 'minmax(0,0.6fr)'], ['On hold', 'minmax(0,0.6fr)'], ['Rejected', 'minmax(0,0.6fr)'], ['Batch', 'minmax(0,0.8fr)']],
    rows: shownRows(done, {q: view.q, picked: {sup: view.sup}}), empty: noMatch(HOME)})) : '';
  const photo = mayOpen('f32.photo-start', '') && orders.length ? button({label: 'Receive from a photo', variant: 'primary', route: 'f32.photo-start', lead: 'upload'}) : '';
  return purchasingList(ctx, 'deliveries', bar + first + second, {action: photo});
}

// ---- the receipt: count, then inspection ----
function receiptState(ctx, params, step) {
  const o = hostOf(ctx, params);
  if (!o) return {o: null};
  const open = o.lines.filter(l => outstandingOfLine(o, l) > 0);
  const line = open.find(l => l.product === params.get('prod')) || open[0];
  const p = productOf(ctx, line.product);
  const out = outstandingOfLine(o, line);
  const allow = o.isReturn ? out : out + toleranceOf(ctx.P, line);
  const v = {dref: params.get('dref') || '', counted: params.get('counted') || '', lot: params.get('lot') || '', expiry: params.get('expiry') || '', acc: params.get('acc') || '', hold: params.get('hold') || '0', rej: params.get('rej') || '0',
    holdr: params.get('holdr') || '', rejr: params.get('rejr') || '', note: params.get('note') || ''};
  const show = params.get('check') === '1';
  const used = [...ctx.P.orders.flatMap(x => x.receipts), ...ctx.P.returns.flatMap(x => x.receipts || [])].find(r => r.ref.toLowerCase() === v.dref.trim().toLowerCase());
  const e = {};
  if (!v.dref.trim()) { if (show) e.dref = 'Enter the delivery reference printed on the delivery note.'; }
  else if (used) e.dref = `Delivery ${used.ref} is already received (${used.id}). Enter a different reference.`;
  if (v.counted !== '' ? !WHOLE.test(v.counted) : show) e.counted = v.counted === '' ? 'Enter the units you counted.' : 'Enter a whole number of units, such as 60.';
  else if (WHOLE.test(v.counted) && Number(v.counted) > allow) e.counted = `${v.counted} units counted against ${out} outstanding${allow > out ? ` (the supplier may over-deliver by ${allow - out})` : ''}. Count again, or ask the supplier about the extra units.`;
  const counted = WHOLE.test(v.counted) ? Number(v.counted) : 0;
  const acc = v.acc === '' ? counted : Number(v.acc), hold = Number(v.hold || 0), rej = Number(v.rej || 0);
  const ie = {};
  if (step === 'inspection') {
    if (!v.lot.trim() && show) ie.lot = 'Enter the supplier lot.';
    if (!v.expiry) { if (show) ie.expiry = 'Choose the expiry date printed on the batch.'; }
    else if (v.expiry < TODAY_ISO) ie.expiry = 'This batch is already expired. Reject it at the door or enter the correct date.';
    for (const [k, val] of [['acc', v.acc === '' ? String(counted) : v.acc], ['hold', v.hold], ['rej', v.rej]]) if (!NUM.test(val || '0')) ie[k] = 'Enter whole units, zero or more.';
    if (hold > 0 && !v.holdr && show) ie.holdr = 'Choose why the units are on hold.';
    if (rej > 0 && !v.rejr && show) ie.rejr = 'Choose why the units are rejected.';
    if (!Object.keys(ie).some(k => ['acc', 'hold', 'rej'].includes(k)) && acc + hold + rej !== counted) ie.split = `Accepted, on hold and rejected total ${acc + hold + rej} units against ${counted} counted. They must add up.`;
  }
  const reasonsOk = (hold === 0 || !!v.holdr) && (rej === 0 || !!v.rejr);
  return {o, line, open, p, out, allow, v, e, ie, show, counted, acc, hold, rej, reasonsOk};
}
const rq = (s, extra = {}) => ({...hkey(s.o), prod: s.line.product, dref: s.v.dref, counted: s.v.counted, lot: s.v.lot, expiry: s.v.expiry, acc: String(s.acc), hold: String(s.hold), rej: String(s.rej), ...(s.hold > 0 ? {holdr: s.v.holdr} : {}), ...(s.rej > 0 ? {rejr: s.v.rejr} : {}), ...(s.v.note ? {note: s.v.note} : {}), ...extra});

const missingOrder = () => missingPage({back: {label: 'Incoming', route: HOME}, title: 'Delivery not found', text: 'It is complete, cancelled or not yet approved. Open it from Incoming.'});
// The head of a receipt's page: the link above the title goes back to what is being received.
const receiptHead = (ctx, o, title) => pageHead({back: mayOpen(hroute(o).route, new URLSearchParams(hroute(o).query).toString()) ? {label: o.id, ...hroute(o)} : {label: 'Incoming', route: HOME}, title, lead: `${supplierOf(ctx.P, o.supplier).name} · ${subOf(ctx)}`});

function startPage(ctx, params) {
  const s = receiptState(ctx, params, 'count');
  if (!s.o) return missingOrder();
  const {o, line, open, p, out, v, e, show} = s;
  const banner = show && Object.keys(e).length ? checkedMark(true) : '';
  const ok = v.dref.trim() && WHOLE.test(v.counted) && !Object.keys(e).length;
  const prodField = open.length > 1
    ? `<div class="form-field"><p class="field-label">Product on this order</p>${dropdown({id: 'prod', label: 'Product on this order', options: open.map(l => ({value: l.product, label: `${productOf(ctx, l.product).name} · ${outstandingOfLine(o, l)} of ${lineUnits(l)} outstanding`})), value: line.product, param: 'prod', fullWidth: true})}</div>`
    : formField({id: 'f-prod', label: 'Product', value: `${p.name} · ${p.code}`, readonly: true});
  const label = o.isReturn ? `Replacement for ${o.ret.id} · ${supplierOf(ctx.P, o.supplier).name}` : `${o.id} · ${supplierOf(ctx.P, o.supplier).name}`;
  return receiptHead(ctx, o, 'Receive delivery') + banner +
    `<section class="form-card"><h2 class="card-title">Count this delivery</h2><div class="form-grid">${formField({id: 'f-po', label: o.isReturn ? 'Return' : 'Purchase order', value: label, readonly: true})}${prodField}` +
    `${formField({id: 'f-at', label: 'Receive at', value: 'Receiving bay · ' + ctx.branch, readonly: true})}${formField({id: 'f-out', label: 'Outstanding on this line', value: `${out} of ${lineUnits(line)} ${word(p)}`, readonly: true})}` +
    `${editable(formField({id: 'f-dref', label: 'Delivery reference (required)', value: v.dref, helper: 'The delivery note number', error: e.dref || ''}), 'f-dref', 'dref')}` +
    `${editable(formField({id: 'f-counted', label: `Counted quantity (${word(p)})`, value: v.counted, helper: e.counted ? '' : s.allow > out ? `Up to ${s.allow - out} extra units are accepted` : 'Count the pallet, not the note', error: e.counted || ''}), 'f-counted', 'counted')}</div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: HOME})}${button({label: 'Inspect received stock', variant: 'primary', route: 'f32.receipt-inspection', query: {...hkey(o), prod: line.product, dref: v.dref, counted: v.counted}, disabled: !ok, title: ok ? '' : (!v.dref.trim() ? 'Enter the delivery reference' : 'Enter the counted quantity')})}</div>`;
}

function inspectionPage(ctx, params) {
  const s = receiptState(ctx, params, 'inspection');
  if (!s.o) return missingOrder();
  const {o, line, p, v, e, ie, show, counted, acc, hold, rej} = s;
  if (Object.keys(e).length || !v.dref.trim() || !counted) return startPage(ctx, new URLSearchParams({...hkey(o), prod: line.product, dref: v.dref, counted: v.counted, check: '1'}));
  const ok = !Object.keys(ie).length && v.lot.trim() && v.expiry && s.reasonsOk;
  const banner = ie.split ? alert({title: 'The units do not add up', text: ie.split}) : show && Object.keys(ie).length ? checkedMark(true) : '';
  const reasonField = (id, label, key, value) => `<div class="form-field${ie[key] ? ' has-error' : ''}"><p class="field-label">${label}</p>${dropdown({id, label, options: RECEIPT_REASONS.map(x => ({value: x, label: x})), value, param: key, placeholder: 'Choose reason', invalid: !!ie[key], fullWidth: true})}${ie[key] ? `<p class="field-error">${esc(ie[key])}</p>` : ''}</div>`;
  const n = (id, label, val, key, helper = '') => editable(formField({id, label, value: String(val), helper, error: ie[key] || ''}), id, key);
  return receiptHead(ctx, o, 'Inspect received stock') + banner +
    `<section class="form-card"><h2 class="card-title">Batch and inspection</h2><div class="form-grid">${formField({id: 'f-po', label: o.isReturn ? 'Return' : 'Purchase order', value: o.id, readonly: true})}${formField({id: 'f-prod', label: 'Product', value: `${p.name} · ${p.code}`, readonly: true})}` +
    `${formField({id: 'f-cnt', label: `Counted quantity (${word(p)})`, value: String(counted), readonly: true})}${formField({id: 'f-dr', label: 'Delivery reference', value: v.dref, readonly: true})}` +
    `${editable(formField({id: 'f-lot', label: 'Supplier lot (required)', value: v.lot, error: ie.lot || ''}), 'f-lot', 'lot')}${dateField({id: 'expiry', label: 'Expiry date (required)', value: v.expiry, error: ie.expiry || ''})}` +
    `${n('f-acc', `Accepted (${word(p)})`, v.acc === '' ? counted : v.acc, 'acc', 'Goes to the receiving bay for putaway')}${n('f-hold', `Inspection hold (${word(p)})`, v.hold, 'hold', 'Not sold; can go back to the supplier')}${n('f-rej', `Rejected at receipt (${word(p)})`, v.rej, 'rej', 'Not taken into stock')}` +
    `${hold > 0 ? reasonField('holdr', 'Reason for the hold (required)', 'holdr', v.holdr) : ''}${rej > 0 ? reasonField('rejr', 'Reason for the rejection (required)', 'rejr', v.rejr) : ''}` +
    `<div class="span-all">${editable(formField({id: 'f-note', label: 'Note on the delivery (optional)', value: v.note, helper: 'Driver, pallet condition, missing papers'}), 'f-note', 'note')}</div></div></section>` +
    `<div class="form-footer">${button({label: 'Back', variant: 'secondary', route: 'f32.receipt-start', query: {...hkey(o), prod: line.product, dref: v.dref, counted: v.counted}})}${button({label: 'Review receipt', variant: 'primary', route: 'f32.receipt-review', query: rq(s), disabled: !ok, title: ok ? '' : (ie.split || (s.reasonsOk ? 'Enter the lot and expiry date first' : 'Choose the reason first'))})}</div>`;
}

function reviewPage(ctx, params, saving) {
  const s = receiptState(ctx, params, 'inspection');
  if (!s.o) return missingOrder();
  if (Object.keys(s.e).length || Object.keys(s.ie).length || !s.v.lot.trim() || !s.v.expiry || !s.reasonsOk) return inspectionPage(ctx, new URLSearchParams({...rq(s), check: '1'}));
  const {o, line, p, v, counted, acc, hold, rej} = s;
  const out = outstandingOf(o) - counted;
  const unit = unitPrice(line);
  const submit = saving ? button({label: 'Saving…', variant: 'primary', disabled: true, busy: true}) : button({label: 'Post receipt', variant: 'primary', route: 'f32.receipt-saving', query: {...rq(s), run: '1'}});
  const receipt = factsPanel([[o.isReturn ? 'Return' : 'Purchase order', o.id], ['Product', `${p.name} · ${p.code}`], ['Delivery reference', v.dref], ['Supplier lot', v.lot], ['Expiry date', showDate(v.expiry)], ['Counted', `${counted} ${word(p)}`],
    ['Accepted', `${acc} ${word(p)}`], ['Inspection hold', `${hold} ${word(p)}${hold ? ` · ${v.holdr}` : ''}`], ['Rejected', `${rej} ${word(p)}${rej ? ` · ${v.rejr}` : ''}`], ['Note', v.note || ''], ...(seesCost() ? [['Value received', `${money((acc + hold) * unit)} at ${money(unit)} a unit`]] : [])]);
  const effect = factsPanel([['Stock', `${acc + hold} ${word(p)} go to the receiving bay${acc ? `, with a put-away task for ${acc}` : ''}`], ['Inspection hold', hold ? `${hold} ${word(p)} are held, under Holds` : ''],
    [o.isReturn ? 'The replacement' : 'The order', out > 0 ? `${out} ${word(p)} still to come` : 'The delivery is complete']]);
  return receiptHead(ctx, o, 'Review receipt') +
    recordPage('', part('receipt', 'Receipt', 'Check it before it is posted.', receipt), part('effect', 'What posting does', '', effect)) +
    `<div class="form-footer">${button({label: 'Back', variant: 'secondary', route: 'f32.receipt-inspection', query: rq(s)})}${submit}</div>`;
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const by = actorOf(ctx.P);
    let html = '', toastText = '';
    switch (route) {
      case 'f32.receipt-saving': {
        const s = receiptState(ctx, params, 'inspection');
        if (!s.o) { goTo(HOME); return; }
        if (Object.keys(s.e).length || Object.keys(s.ie).length || !s.v.lot.trim() || !s.v.expiry || !s.reasonsOk) { goTo('f32.receipt-inspection', {...rq(s), check: '1'}); return; }
        if (params.get('run') !== '1') { html = reviewPage(ctx, params, true); break; }
        const key = JSON.stringify(rq(s)) + s.o.receipts.length;
        if (ctx.P.lastRec !== key) {
          ctx.P.lastRec = key;
          const rec = receiveDelivery(ctx.P, ctx.demo, s.o, s.p, {ref: s.v.dref.trim(), counted: s.counted, lot: s.v.lot.trim(), expiry: s.v.expiry, accepted: s.acc, hold: s.hold, rejected: s.rej, holdReason: s.v.holdr, rejectReason: s.v.rejr, note: s.v.note}, by);
          ctx.P.lastRecId = rec.id;
          savePurchasing(ctx.P);
        }
        goTo(HOME, {saved: 'posted', rec: ctx.P.lastRecId, ...hkey(s.o)});
        return;
      }
      case 'f32.receipt-start': html = startPage(ctx, params); break;
      case 'f32.receipt-inspection': html = inspectionPage(ctx, params); break;
      case 'f32.receipt-review': html = reviewPage(ctx, params, false); break;
      default: {
        html = listPage(ctx, params);
        if (params.get('saved') === 'posted') {
          const o = params.get('rtn') ? (returnOf(ctx.P, params.get('rtn')) ? returnHost(returnOf(ctx.P, params.get('rtn'))) : null) : orderOf(ctx.P, params.get('po'));
          const r = o ? o.receipts.find(x => x.id === params.get('rec')) : null;
          toastText = r ? `Receipt ${r.id} posted: ${r.accepted + r.hold} units are in the receiving bay` : 'Receipt posted';
        }
      }
    }
    showMain(html);
    setToast(toastText);
    const ex = document.getElementById('expiry');
    if (ex && !ex.dataset.bound) { ex.dataset.bound = '1'; ex.addEventListener('change', e => { if (e.target === ex) { const u = new URL(location.href); u.searchParams.set('expiry', ex.dataset.value || ''); history.replaceState(null, '', u); window.dispatchEvent(new Event('grabt:state')); } }); }
    ready();
  });
}

mount({defaultRoute: HOME, render});
