// Purchase orders: flow 31 (owner, 25 Nov 2026; design system 27 Nov, samples system/look/ inventory and order). Store-driven journey: the list shows every order with its status and what needs attention;
// New purchase order chooses a supplier and one or more of its products (the pack and the price come from the supplier's reference), the quantity
// in whole packs for each and the delivery date; the system numbers the order and fills the requester. An order is saved as a draft or submitted;
// one under the approval limit is approved on submit, any other is approved or returned by a different person, then sent to the supplier,
// dispatched by the supplier, received (flow 32) and matched with the supplier invoice.
import {mount, goTo} from '../../components/app.js';
import {can as mayDo} from '../../components/team-data.js';
import {CURRENT_USER} from '../../components/demo-data.js';
import {esc, button, chip, dropdown, formField, dateField, emptyBlock, notice, checkedMark} from '../../components/ui.js';
import {acts} from '../../components/access.js';
import {openDialogById} from '../../components/interactions.js';
import {deciderOf, switchLabel} from '../../components/deciders.js';
import {loadCtx, buildFrame, editable, subOf, setToast, showMain, ready, productOf, productCell, purchasingList, missingPage, documentsPart, showDocProblem, wordOf as word,
  filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, factsPanel, historyTable, recordHead, recordPage, textLink} from './frame.js';
import {pageHead, moreMenu, nameCell, figures, part, wide, totals, ask} from '../../components/retail-parts.js';
import {actorOf, supplierOf, refOf, activeSuppliers, orderOf, createOrder, reviseOrder, deleteDraft, decideOrder, cancelOrder, closeOrder, canClose, canSend, canDispatch, sendOrder, dispatchOrder,
  addInvoice, canInvoice, matchOf, payableOf, invoicedOf, invoiceUsed, dueOf, priceChanges, autoApproves, rulesOf,
  lineUnits, lineValue, unitsOf, valueOf, vatOf, totalOf, packsOf, receivedOf, receivedOfLine, outstandingOf, OPEN, STAGE, money, MONEY, WHOLE, TODAY_ISO, addDaysIso, showDate, savePurchasing} from '../../components/purchasing-data.js';

const HOME = 'f31.purchasing-home';
const BACK = {label: 'Purchasing', route: HOME};
const backTo = o => ({label: o.id, route: 'f31.po-record', query: {po: o.id}});
const canReceiveNow = o => ['approved', 'dispatched', 'partial'].includes(o.status);
const isLate = o => canReceiveNow(o) && o.delivery < TODAY_ISO;
const TOASTS = {approved: 'Order approved', returned: 'Order returned for changes', cancelled: 'Order cancelled', dispatched: 'Supplier dispatch recorded', revised: 'Order changed and sent for approval', closed: 'Order closed short',
  drafted: 'Draft saved', deleted: 'Draft deleted', sent: 'Order sent to the supplier', invoiced: 'Supplier invoice recorded'};
const noun = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// The lines of an order as address parameters (n, p0, c0, p1, c1 ...), so a form opened from a record, a need or a past order starts filled.
export const linesParams = lines => ({n: String(lines.length), ...Object.fromEntries(lines.flatMap((l, i) => [['p' + i, l.product], ['c' + i, String(l.cases)]]))});
const orderParams = o => ({supplier: o.supplier, delivery: o.delivery, note: o.note || '', ...linesParams(o.lines), po: o.id});

// ---- what can be done with an order ----
// The next step is the one orange button on the order's page; the rest sit behind the three dots, there and on its row.
// Who decides a waiting order: the owner or the store manager, never the person who asked (components/deciders.js).
const choose = (o, asStandIn = false) => deciderOf('po.decide', o.requestedBy, asStandIn);
function steps(ctx, o, asStandIn = false) {
  const sup = supplierOf(ctx.P, o.supplier), q = {po: o.id}, who = o.status === 'pending' ? choose(o, asStandIn) : null, as = asStandIn ? {as: 'approver'} : {};
  const edit = label => ({label, icon: 'pencil', route: 'f31.po-edit', query: orderParams(o)});
  const receive = {label: 'Receive delivery', icon: 'box', route: 'f32.receipt-start', query: q};
  const cancel = {label: 'Cancel order', icon: 'x', route: 'f31.po-cancel', query: q, danger: true};
  const invoice = canInvoice(o) ? {label: 'Record invoice', icon: 'file', route: 'f31.po-invoice', query: q} : null;
  const lines = sup && sup.active ? o.lines.filter(l => refOf(sup, l.product)) : [];
  const copy = lines.length ? {label: 'Copy as a new order', icon: 'copy', route: 'f31.po-new', query: {supplier: o.supplier, ...linesParams(lines)}} : null;
  let main = null, more = [];
  if (o.status === 'draft') {
    main = {label: 'Review and send', icon: 'send', route: 'f31.po-review', query: orderParams(o)};
    more = [edit('Edit order'), copy, {label: 'Delete draft', icon: 'trash', route: 'f31.po-delete', query: q, danger: true}];
  } else if (o.status === 'pending') {
    if (who.by) {
      main = {label: 'Approve order', icon: 'check', route: 'f31.po-approving', query: {...q, ...as, run: '1'}};
      more = [{label: 'Return for changes', icon: 'undo', route: 'f31.po-return-form', query: {...q, ...as}}, copy, cancel];
    } else {
      if (who.standIn) main = {label: switchLabel(who.standIn), route: 'f31.po-record', query: {...q, as: 'approver'}, quiet: true};
      more = [edit('Edit order'), copy, cancel];
    }
  } else if (o.status === 'returned') {
    main = edit('Edit and send again');
    more = [copy, cancel];
  } else if (o.status === 'approved') {
    main = canSend(o) ? {label: 'Send to supplier', icon: 'send', route: 'f31.po-send', query: q} : {label: 'Record dispatch', icon: 'truck', route: 'f31.po-dispatch', query: q};
    more = [receive, copy, cancel];
  } else if (o.status === 'dispatched') {
    main = receive;
    more = [copy, cancel];
  } else if (o.status === 'partial') {
    main = receive;
    more = [invoice, canClose(o) ? {label: 'Close order short', icon: 'x', route: 'f31.po-close', query: q} : null, copy];
  } else {
    if (invoice && !(o.invoices || []).length) main = invoice;
    more = [main ? null : invoice, copy];
  }
  return {main, more: more.filter(Boolean)};
}

// ---- the list ----
function listPage(ctx, params) {
  const all = ctx.P.orders;
  if (!all.length) return purchasingList(ctx, 'orders', pagedTable({label: 'Purchase orders', cols: [], rows: [], empty: {title: 'No purchase order yet', text: 'An order you start shows here until the stock arrives.', action: button({label: 'New order', variant: 'primary', route: 'f31.po-new', lead: 'plus'}), lead: 'truck'}}), {main: false});
  const view = {q: params.get('q') || '', stage: params.get('stage') || 'all', sup: params.get('sup') || 'all'};
  const open = all.filter(o => OPEN.includes(o.status)), pending = all.filter(o => o.status === 'pending'), late = all.filter(isLate);
  const soon = all.filter(o => canReceiveNow(o) && o.delivery >= TODAY_ISO && o.delivery <= addDaysIso(TODAY_ISO, 6));
  const top = figures('Purchase orders today', [
    {name: 'Open orders', value: String(open.length), note: money(open.reduce((n, o) => n + valueOf(o), 0)) + ' before VAT', route: HOME, query: {stage: 'open'}},
    {name: 'To approve', value: String(pending.length), note: pending.length ? 'waiting for a second person' : 'nothing is waiting', route: HOME, query: {stage: 'pending'}},
    {name: 'Arriving', value: String(soon.length), note: 'in the next 7 days', route: 'f32.deliveries'},
    {name: 'Late', value: String(late.length), note: late.length ? 'past the expected date' : 'every order is on time', route: 'f32.deliveries', query: {when: 'late'}},
  ]);
  const rows = all.map(o => {
    const names = o.lines.map(l => productOf(ctx, l.product).name), sup = supplierOf(ctx.P, o.supplier);
    return {text: [o.id, sup.name, ...names].join(' '), f: {stage: [o.status, ...(OPEN.includes(o.status) ? ['open'] : [])], sup: o.supplier}, cells: [
      nameCell({title: o.id, sub: `Asked by ${o.requestedBy}`, route: 'f31.po-record', query: {po: o.id}}),
      textCell(sup.name), textCell(names[0], names.length > 1 ? `+ ${names.length - 1} more` : ''),
      numCell(String(packsOf(o)), `${unitsOf(o)} units`), numCell(money(valueOf(o))), textCell(showDate(o.delivery), isLate(o) ? 'Late' : ''), statusCell(STAGE[o.status]),
      menuCell(`po-${o.id}`, `Actions for ${o.id}`, [steps(ctx, o).main, ...steps(ctx, o).more].filter(x => x && !x.quiet && x.route !== 'f31.po-approving'))]};
  });
  const bar = filterBar({q: view.q, search: 'Search order, supplier or product', filters: [
    {id: 'stage', label: 'Status', value: view.stage, options: [{value: 'all', label: 'All statuses'}, {value: 'open', label: 'Open orders'}, ...Object.entries(STAGE).map(([value, [, label]]) => ({value, label}))]},
    {id: 'sup', label: 'Supplier', value: view.sup, options: optionsOf('All suppliers', ctx.P.suppliers.map(s => ({value: s.code, label: s.name})))},
  ]});
  return purchasingList(ctx, 'orders', top + bar + pagedTable({label: 'Purchase orders', page: params.get('page'), noun: ['order', 'orders'], empty: noMatch(HOME),
    cols: [['Order', 'minmax(0,1.3fr)'], ['Supplier', 'minmax(0,1.3fr)'], ['Products', 'minmax(0,1.2fr)'], ['Packs', 'minmax(0,0.6fr)'], ['Value', 'minmax(0,0.9fr)'], ['Expected', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q: view.q, picked: {stage: view.stage, sup: view.sup}})}));
}

// ---- the form (new, edit): supplier, lines, delivery, note ----
function formState(ctx, params, isEdit) {
  const o = isEdit ? orderOf(ctx.P, params.get('po')) : null;
  const v = {supplier: o ? o.supplier : '', delivery: o ? o.delivery : '', note: o ? o.note || '' : ''};
  for (const k of ['supplier', 'delivery', 'note']) if (params.has(k)) v[k] = params.get(k);
  const sup = supplierOf(ctx.P, v.supplier);
  const keys = [...params.keys()].filter(k => /^[pc]\d+$/.test(k)).map(k => parseInt(k.slice(1), 10));
  let rows;
  if (keys.length || params.has('n')) {
    const n = Math.max(1, Math.min(8, Math.max(parseInt(params.get('n') || '1', 10) || 1, keys.length ? Math.max(...keys) + 1 : 1)));
    rows = Array.from({length: n}, (_, i) => ({p: params.get('p' + i) || '', c: params.get('c' + i) || ''}));
  } else if (o) rows = o.lines.map(l => ({p: l.product, c: String(l.cases)}));
  else if (params.has('product') || params.has('cases')) rows = [{p: params.get('product') || '', c: params.get('cases') || ''}];
  else rows = [{p: '', c: ''}];
  rows = rows.map(r => ({...r, p: sup && refOf(sup, r.p) ? r.p : ''}));
  if (!v.delivery && sup && rows.some(r => r.p)) v.delivery = addDaysIso(TODAY_ISO, sup.lead);
  const show = params.get('check') === '1';
  const e = {};
  if (!sup) { if (show) e.supplier = 'Choose the supplier.'; }
  else if (!isEdit && !sup.active) e.supplier = `${sup.name} is inactive. Choose an active supplier.`;
  rows.forEach((r, i) => {
    if (sup && !r.p && show) e['p' + i] = 'Choose the product.';
    else if (r.p && rows.findIndex(x => x.p === r.p) !== i) e['p' + i] = 'This product is already on the order. Change its quantity instead.';
    if (r.c !== '' ? !WHOLE.test(r.c) : show) e['c' + i] = r.c === '' ? 'Enter the number of packs.' : 'Enter a whole number of packs, such as 10. A pack cannot be split.';
  });
  if (v.delivery && v.delivery < TODAY_ISO) e.delivery = 'The delivery cannot be before today. Choose today or a later date.';
  if (!v.delivery && show) e.delivery = 'Choose the expected delivery date.';
  const bad = rows.findIndex(r => !r.p || !WHOLE.test(r.c));
  const missing = !sup ? 'Choose the supplier' : bad >= 0 ? (!rows[bad].p ? `Choose the product on line ${bad + 1}` : `Enter the packs on line ${bad + 1}`) : !v.delivery ? 'Choose the delivery date' : '';
  const lines = rows.filter(r => r.p && WHOLE.test(r.c)).map(r => ({product: r.p, cases: Number(r.c)}));
  return {o, v, sup, rows, lines, e, show, ok: !missing && !Object.keys(e).length, missing};
}
const orderQuery = (s, extra = {}) => ({supplier: s.v.supplier, delivery: s.v.delivery, note: s.v.note, ...linesParams(s.rows.map(r => ({product: r.p, cases: r.c}))), ...(s.o ? {po: s.o.id} : {}), ...extra});
const totalsFacts = (ctx, sup, lines) => {
  const value = lines.reduce((n, l) => n + l.cases * Number(refOf(sup, l.product).price), 0);
  const units = lines.reduce((n, l) => n + l.cases * refOf(sup, l.product).perCase, 0), vat = value * rulesOf(ctx.P).vat / 100;
  return {value, units, vat, rows: [['Units', String(units)], ['Before VAT', money(value)], [`VAT ${rulesOf(ctx.P).vat}%`, money(vat)], ['Total', money(value + vat), 'total']]};
};

function formPage(ctx, params, isEdit) {
  const s = formState(ctx, params, isEdit);
  if (isEdit && !s.o) return orderPage(ctx, params);
  const {o, v, sup, rows, e, show} = s;
  const supOptions = activeSuppliers(ctx.P).filter(x => x.refs.length).map(x => ({value: x.code, label: `${x.name} · ${x.code}`}));
  const supField = isEdit ? formField({id: 'f-sup', label: 'Supplier', value: sup.name + ' · ' + sup.code, readonly: true})
    : `<div class="form-field${e.supplier ? ' has-error' : ''}"><p class="field-label">Supplier (required)</p>${dropdown({id: 'supplier', label: 'Supplier (required)', options: supOptions, value: v.supplier, param: 'supplier', placeholder: 'Choose supplier', invalid: !!e.supplier, fullWidth: true})}${e.supplier ? `<p class="field-error">${esc(e.supplier)}</p>` : ''}</div>`;
  const live = sup ? sup.refs.filter(r => !productOf(ctx, r.product).archived) : [];
  const lineCards = rows.map((r, i) => {
    const ref = r.p ? refOf(sup, r.p) : null, p = ref ? productOf(ctx, r.p) : null;
    const chosen = rows.filter((x, j) => j !== i).map(x => x.p);
    const options = live.filter(x => !chosen.includes(x.product)).map(x => ({value: x.product, label: `${productOf(ctx, x.product).name} · ${x.product}`}));
    const prodField = `<div class="form-field${e['p' + i] ? ' has-error' : ''}"><p class="field-label">Product (required)</p>${dropdown({id: 'line-p' + i, label: `Product, line ${i + 1}`, options, value: r.p, param: 'p' + i, placeholder: sup ? 'Choose product' : 'Choose a supplier first', invalid: !!e['p' + i], fullWidth: true})}${e['p' + i] ? `<p class="field-error">${esc(e['p' + i])}</p>` : ''}</div>`;
    const help = ref && WHOLE.test(r.c) ? `${Number(r.c) * ref.perCase} ${word(p)} · ${money(Number(r.c) * Number(ref.price))}` : 'Whole packs only';
    const qty = editable(formField({id: 'f-c' + i, label: 'Quantity (packs)', value: r.c, helper: e['c' + i] ? '' : help, error: e['c' + i] || ''}), 'f-c' + i, 'c' + i);
    const info = formField({id: 'f-i' + i, label: 'Pack and price before tax', value: ref ? `${ref.perCase} ${word(p)} per pack · ${money(ref.price)} · ${ref.code}` : 'Chosen with the product', readonly: true});
    const shift = {};
    for (let k = i; k < rows.length - 1; k++) { shift['p' + k] = rows[k + 1].p; shift['c' + k] = rows[k + 1].c; }
    shift['p' + (rows.length - 1)] = ''; shift['c' + (rows.length - 1)] = ''; shift.n = String(rows.length - 1);
    const remove = rows.length > 1 ? `<div class="btn-row"><button class="btn btn-secondary" type="button" data-set="${Object.entries(shift).map(([k, x]) => k + '=' + encodeURIComponent(x)).join('&')}" aria-label="Remove line ${i + 1}">Remove line ${i + 1}</button></div>` : '';
    return `<section class="form-card"><h2 class="card-title">${rows.length > 1 ? `Line ${i + 1}` : 'Product'}</h2><div class="form-grid">${prodField}${qty}<div class="span-all">${info}</div></div>${remove}</section>`;
  }).join('');
  const canAdd = sup && rows.length < Math.min(8, live.length);
  const addBtn = `<div class="btn-row">${button({label: 'Add another product', lead: 'plus', ...(canAdd ? {set: `n=${rows.length + 1}`} : {disabled: true, title: sup ? 'Every product of this supplier is already on the order' : 'Choose a supplier first'})})}</div>`;
  const deliveryHelp = sup ? `${sup.name} delivers in ${noun(sup.lead, 'day', 'days')}.` : '';
  const details = [supField, dateField({id: 'delivery', label: 'Expected delivery', value: v.delivery, helper: e.delivery ? '' : deliveryHelp, error: e.delivery || ''}),
    formField({id: 'f-recv', label: 'Receive at', value: 'Receiving bay · ' + ctx.branch, readonly: true}),
    `<div class="span-all">${editable(formField({id: 'f-note', label: 'Note to the supplier (optional)', value: v.note, helper: 'Printed on the order'}), 'f-note', 'note')}</div>`].join('');
  const t = sup && s.lines.length ? totalsFacts(ctx, sup, s.lines) : null;
  const total = t ? `<section class="form-card"><h2 class="card-title">Order value</h2>${totals(t.rows)}<p class="field-help">${autoApproves(ctx.P, {lines: s.lines.map(l => ({...l, price: refOf(sup, l.product).price}))}) ? `Within the approval limit of ${money(rulesOf(ctx.P).approvalLimit)}: no second person is needed.` : 'A different person must approve this order.'}</p></section>` : '';
  const banner = show && Object.keys(e).length ? checkedMark(true) : '';
  const review = button({label: 'Review order', variant: 'primary', route: 'f31.po-review', query: orderQuery(s), disabled: !s.ok, title: s.ok ? '' : (s.missing || 'Fix the highlighted fields')});
  const pastNote = isEdit && o.status === 'returned' ? notice({title: 'Returned for changes', text: o.returnReason}) : '';
  return pageHead({back: isEdit ? backTo(o) : BACK, title: isEdit ? `Edit ${o.id}` : 'New order', lead: subOf(ctx)}) + banner + pastNote +
    `<div class="stack"><section class="form-card"><h2 class="card-title">Order details</h2><div class="form-grid">${details}</div></section>${lineCards}${addBtn}${total}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: isEdit ? 'f31.po-record' : HOME, query: isEdit ? {po: o.id} : null})}${review}</div>`;
}

function reviewPage(ctx, params, isSaving) {
  const o0 = params.get('po') ? orderOf(ctx.P, params.get('po')) : null;
  const s = formState(ctx, params, !!o0);
  if (!s.ok) { return formPage(ctx, new URLSearchParams({...Object.fromEntries(params), check: '1'}), !!o0); }
  const {v, sup} = s;
  const by = actorOf(ctx.P);
  const q = orderQuery(s);
  const t = totalsFacts(ctx, sup, s.lines);
  const auto = autoApproves(ctx.P, {lines: s.lines.map(l => ({...l, price: refOf(sup, l.product).price}))});
  const submit = isSaving ? button({label: 'Saving…', variant: 'primary', disabled: true, busy: true}) : button({label: auto ? 'Approve order' : 'Send for approval', variant: 'primary', route: 'f31.po-submitting', query: {...q, run: '1'}});
  const draft = isSaving ? '' : button({label: 'Save as draft', variant: 'secondary', route: 'f31.po-submitting', query: {...q, run: '1', draft: '1'}});
  const details = factsPanel([['Supplier', sup.name], ['Receive at', 'Receiving bay'], ['Branch', ctx.branch], ['Expected', showDate(v.delivery)], ['Asked by', by.name], ['Note to the supplier', v.note || ''],
    ['Approval', auto ? `Within the limit of ${money(rulesOf(ctx.P).approvalLimit)}: no second person is needed` : 'A different person approves it before the supplier is told']]);
  const lines = s.lines.map(l => { const ref = refOf(sup, l.product); return {...l, perCase: ref.perCase, price: ref.price, ref: ref.code}; });
  return pageHead({back: {label: o0 ? o0.id : 'New order', route: o0 ? 'f31.po-edit' : 'f31.po-new', query: q}, title: 'Review the order', lead: subOf(ctx)}) +
    `<div class="record-page">${part('order', 'Order', 'Check it before it is sent.', details)}${linesPart(ctx, params, lines, t)}</div>` +
    `<div class="form-footer">${button({label: 'Back', variant: 'secondary', route: o0 ? 'f31.po-edit' : 'f31.po-new', query: q})}${draft}${submit}</div>`;
}

// The products of an order: photo, name and the supplier's code, the packs and prices, and the sums under them.
function linesPart(ctx, params, lines, sums, received = null) {
  return wide('lines', 'Products', 'What you are ordering.', pagedTable({label: 'Order lines', totalled: true, page: params.get('lp'), param: 'lp', noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Packs', 'minmax(0,0.6fr)'], ['In a pack', 'minmax(0,0.8fr)'], ['Price per pack', 'minmax(0,0.9fr)'], ['Total', 'minmax(0,0.9fr)'], ...(received ? [['Received', 'minmax(0,0.8fr)']] : [])],
    rows: lines.map(l => ({cells: [productCell(ctx, {product: l.product, sub: `Supplier code ${l.ref}`}), numCell(String(l.cases)), numCell(`${l.perCase} ${word(productOf(ctx, l.product))}`), numCell(money(l.price)), numCell(money(lineValue(l))),
      ...(received ? [numCell(`${receivedOfLine(received, l)} of ${lineUnits(l)}`)] : [])]}))}) + totals(sums.rows.filter(r => r[0] !== 'Units')));
}
const sumsOf = (ctx, o) => ({rows: [['Before VAT', money(valueOf(o))], [`VAT ${rulesOf(ctx.P).vat}%`, money(vatOf(ctx.P, o))], ['Total', money(totalOf(ctx.P, o)), 'total']]});

// ---- the order ----
// What the order's status means, in the line under the part's name.
function orderText(o) {
  return {draft: 'Not sent yet. It does not count as stock on the way.', pending: 'Waiting for approval. It does not count as stock on the way.', returned: 'Back with the person who asked.',
    approved: 'Approved. It counts as stock on the way.', dispatched: 'On the way from the supplier.', partial: `${outstandingOf(o)} units are still to come.`,
    received: 'Complete. A change means a new order.', closed: 'Closed short. A change means a new order.', cancelled: 'Cancelled. A change means a new order.'}[o.status];
}
function orderPage(ctx, params) {
  const o = orderOf(ctx.P, params.get('po'));
  if (!o) return missingPage({back: BACK, title: 'Order not found', text: 'Open it from Purchase orders.'});
  const asStandIn = params.get('as') === 'approver', who = o.status === 'pending' ? choose(o, asStandIn) : null;
  const sup = supplierOf(ctx.P, o.supplier);
  const s = steps(ctx, o, asStandIn);
  const [edit] = s.more.filter(x => x.route === 'f31.po-edit');
  const head = recordHead({back: BACK, title: o.id, state: STAGE[o.status], line: `${sup.name} · started ${showDate(o.requestedOn)} by ${o.requestedBy}`,
    mainHtml: s.main ? button({label: s.main.label, route: s.main.route, query: s.main.query, lead: s.main.icon, variant: s.main.quiet ? 'secondary' : 'primary'}) : '',
    menuHtml: moreMenu('page-more', 'Order actions', [...s.more.slice(0, -1), {label: 'Print order', icon: 'printer', print: true}, ...s.more.slice(-1)])});
  // One message, the most important.
  const changes = priceChanges(ctx.P, o);
  const message = o.status === 'returned' ? notice({title: 'Returned for changes', text: o.returnReason, tone: 'warning'})
    : o.status === 'pending' && o.requestedBy === actorOf().name ? notice({title: 'A different person must approve this order', text: 'You asked for it, so you cannot approve it.', tone: 'warning'})
      : changes.length ? notice({title: 'The supplier price has changed since this order', text: changes.map(c => `${productOf(ctx, c.product).name}: ordered at ${money(c.ordered)} a pack, ${money(c.now)} now.`).join(' ') + ' Receipts and the invoice use the ordered price.'}) : '';
  const rec = o.receipts;
  const details = factsPanel([['Supplier', textLink(sup.name, 'f29.supplier-detail', {supplier: sup.code}), 'html'], ['Expected', showDate(o.delivery)], ['Receive at', 'Receiving bay'], ['Branch', ctx.branch],
    ['Asked by', o.requestedBy], ['Approved by', o.approvedBy ? `${o.approvedBy}, ${showDate(o.approvedOn)}` : ''], ['Sent to', o.sentOn ? `${o.sentTo}, ${showDate(o.sentOn)}` : ''],
    ['Supplier dispatch', o.dispatchRef ? `${o.dispatchRef}, ${showDate(o.dispatchedOn)}` : ''], ['Received', rec.length ? `${receivedOf(o)} of ${unitsOf(o)} units` : ''],
    ['Closed short', o.status === 'closed' ? `${o.closedUnits} units will not come: ${o.closedReason}` : ''], ['Note to the supplier', o.note || '']]);
  const order = part('order', 'Order', orderText(o), details, edit ? button({label: 'Edit', variant: 'ghost', route: edit.route, query: edit.query, lead: 'pencil'}) : '');
  const receipts = rec.length ? wide('receipts', 'Deliveries received', 'Each count of what arrived.', pagedTable({label: 'Receipts', page: params.get('rp'), param: 'rp', noun: ['receipt', 'receipts'],
    cols: [['Receipt', 'minmax(0,1.3fr)'], ['Product', 'minmax(0,1.4fr)'], ['Counted', 'minmax(0,0.6fr)'], ['Accepted', 'minmax(0,0.6fr)'], ['On hold', 'minmax(0,0.9fr)'], ['Rejected', 'minmax(0,0.9fr)'], ['Batch', 'minmax(0,0.8fr)']],
    rows: rec.map(r => ({cells: [textCell(r.id, [showDate(r.on), r.ref, r.note].filter(Boolean).join(' · ')), textCell(productOf(ctx, r.product || o.lines[0].product).name), numCell(String(r.counted)), numCell(String(r.accepted)),
      numCell(String(r.hold), r.holdReason || ''), numCell(String(r.rejected), r.rejectReason || ''), r.batch ? `<div>${textLink(r.batch, 'f2.batch-record', {batch: r.batch})}</div>` : textCell('—')]}))})) : '';
  const history = historyTable(o.history.slice().reverse(), {label: 'Order history', text: 'Who did what.', units: false, page: params.get('hp')});
  return recordPage(head, message, order, linesPart(ctx, params, o.lines, sumsOf(ctx, o), rec.length || canReceiveNow(o) ? o : null), receipts, ...invoiceParts(ctx, params, o), documentsPart(o, 'order', acts('po.make') && !['cancelled'].includes(o.status)), history) +
    cancelDialog(o) + deleteDialog(o);
}
// The supplier's invoices against what was ordered and received.
function invoiceParts(ctx, params, o) {
  const invs = o.invoices || [];
  if (!canInvoice(o) && !invs.length) return [];
  const m = matchOf(o);
  const state = m.status === 'none' ? ['neutral', 'No invoice'] : m.status === 'match' ? ['success', 'Matched'] : m.status === 'over' ? ['danger', 'Over invoiced'] : ['warning', 'Partly invoiced'];
  const sums = factsPanel([['Match', chip(...state), 'html'], ['Ordered', money(m.ordered)], ['Received, to pay', money(m.received)], ['Invoiced', money(m.invoiced)],
    ['Difference', m.status === 'over' ? `${money(m.diff)} too much` : m.status === 'under' ? `${money(-m.diff)} still to be invoiced` : '']]);
  const money_ = invs.length && mayDo(CURRENT_USER.name, 'finance.view');
  const list = invs.length ? wide('invoices', 'Invoices recorded', money_ ? 'The number opens the bill in Finance.' : '', pagedTable({label: 'Supplier invoices', page: params.get('ip'), param: 'ip', noun: ['invoice', 'invoices'],
    cols: [['Invoice', 'minmax(0,2fr)'], ['Date', 'minmax(0,1fr)'], ['Amount before VAT', 'minmax(0,1fr)'], ['Due', 'minmax(0,1fr)']],
    rows: invs.map(i => { const due = dueOf(ctx.P, o, i); return {cells: [nameCell({title: i.number, sub: `Recorded by ${i.by}`, ...(money_ ? {route: 'f55.bill-view', query: {bill: `${o.id}/${i.number}`}} : {})}),
      textCell(showDate(i.date)), numCell(money(i.amount)), textCell(showDate(due), due < TODAY_ISO ? 'Overdue' : '')]}; })})) : '';
  return [part('invoice', 'Supplier invoice', 'Compared with what was received.', sums, canInvoice(o) ? button({label: 'Record invoice', variant: 'ghost', route: 'f31.po-invoice', query: {po: o.id}, lead: 'file'}) : ''), list];
}
const cancelDialog = o => ask({id: 'cancel', title: `Cancel order ${o.id}?`, danger: true,
  text: `The supplier is not asked to deliver. This cannot be undone.${o.status === 'dispatched' || o.sentOn ? ` The supplier already has this order${o.status === 'dispatched' ? ' and has dispatched it' : ''}: tell them first.` : ''}`,
  no: {label: 'Keep order', route: 'f31.po-record', query: {po: o.id}}, yes: {label: 'Cancel order', route: 'f31.po-cancelled', query: {po: o.id}}});
const deleteDialog = o => ask({id: 'delete', title: `Delete draft ${o.id}?`, danger: true, text: 'The order and its documents are removed. Nobody has been told about it. This cannot be undone.',
  no: {label: 'Keep draft', route: 'f31.po-record', query: {po: o.id}}, yes: {label: 'Delete draft', route: 'f31.po-deleted', query: {po: o.id}}});

// The head of a page for one step of an order: the link above the title goes back to the order.
const stepHead = (ctx, o, title) => pageHead({back: backTo(o), title, lead: `${supplierOf(ctx.P, o.supplier).name} · ${subOf(ctx)}`});

function returnPage(ctx, params) {
  const o = orderOf(ctx.P, params.get('po'));
  if (!o) return orderPage(ctx, params);
  const reason = params.get('reason') || '';
  const show = params.get('check') === '1';
  const err = !reason.trim() && show ? 'Enter what the requester must change.' : '';
  return stepHead(ctx, o, `Return ${o.id} for changes`) +
    `<section class="form-card"><h2 class="card-title">Reason</h2><div class="form-grid">${editable(formField({id: 'f-reason', label: 'What must change (required)', value: reason, error: err}), 'f-reason', 'reason')}</div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f31.po-record', query: {po: o.id}})}${button({label: 'Return order', variant: 'primary', route: 'f31.po-returning', query: {po: o.id, reason, run: '1', ...(params.get('as') === 'approver' ? {as: 'approver'} : {})}, disabled: !reason.trim(), title: reason.trim() ? '' : 'Enter the reason first'})}</div>`;
}
function closePage(ctx, params) {
  const o = orderOf(ctx.P, params.get('po'));
  if (!o || !canClose(o)) return orderPage(ctx, params);
  const reason = params.get('reason') || '';
  const show = params.get('check') === '1';
  const err = !reason.trim() && show ? 'Enter why the rest will not be delivered.' : '';
  const left = outstandingOf(o);
  return stepHead(ctx, o, `Close ${o.id} short`) +
    notice({title: `${left} units will not be delivered`, text: `${receivedOf(o)} of ${unitsOf(o)} units were received. Closing stops the order waiting for the rest, and the replenishment need counts those units again.`, tone: 'warning'}) +
    `<section class="form-card"><h2 class="card-title">Reason</h2><div class="form-grid">${editable(formField({id: 'f-reason', label: 'Why will the rest not come (required)', value: reason, helper: 'For example, out of stock', error: err}), 'f-reason', 'reason')}</div></section>` +
    `<div class="form-footer">${button({label: 'Keep order open', variant: 'secondary', route: 'f31.po-record', query: {po: o.id}})}${button({label: 'Close order', variant: 'primary', route: 'f31.po-closing', query: {po: o.id, reason, run: '1'}, disabled: !reason.trim(), title: reason.trim() ? '' : 'Enter the reason first'})}</div>`;
}
function sendPage(ctx, params) {
  const o = orderOf(ctx.P, params.get('po'));
  if (!o || !canSend(o)) return orderPage(ctx, params);
  const sup = supplierOf(ctx.P, o.supplier);
  const mail = factsPanel([['To', `${sup.contact} · ${sup.email}`], ['Subject', `Purchase order ${o.id} from Grabt, ${ctx.branch}`], ['Deliver to', `Receiving bay · ${ctx.branch}`], ['Expected', showDate(o.delivery)],
    ['Payment terms', `${sup.terms} days from the invoice`], ['Note', o.note || '']]);
  return stepHead(ctx, o, `Send ${o.id} to the supplier`) +
    `<div class="record-page">${part('email', 'Email to the supplier', 'In this prototype, no email is sent.', mail)}${linesPart(ctx, params, o.lines, sumsOf(ctx, o))}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f31.po-record', query: {po: o.id}})}${button({label: 'Print or save as PDF', lead: 'printer', print: true})}${button({label: 'Send order', variant: 'primary', lead: 'send', route: 'f31.po-sending', query: {po: o.id, run: '1'}})}</div>`;
}
function dispatchPage(ctx, params) {
  const o = orderOf(ctx.P, params.get('po'));
  if (!o || !canDispatch(o)) return orderPage(ctx, params);
  const ref = params.get('dref') || '';
  const show = params.get('check') === '1';
  const err = !ref.trim() && show ? 'Enter the supplier\'s dispatch or delivery note reference.' : '';
  return stepHead(ctx, o, `Record supplier dispatch for ${o.id}`) +
    `<section class="form-card"><h2 class="card-title">Dispatch</h2><div class="form-grid">${editable(formField({id: 'f-dref', label: 'Dispatch reference (required)', value: ref, helper: 'The delivery note number', error: err}), 'f-dref', 'dref')}</div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f31.po-record', query: {po: o.id}})}${button({label: 'Record dispatch', variant: 'primary', route: 'f31.po-dispatching', query: {po: o.id, dref: ref, run: '1'}, disabled: !ref.trim(), title: ref.trim() ? '' : 'Enter the dispatch reference first'})}</div>`;
}
function invoiceState(ctx, params) {
  const o = orderOf(ctx.P, params.get('po'));
  if (!o || !canInvoice(o)) return {o: null};
  const v = {number: params.get('inum') || '', date: params.get('idate') || '', amount: params.get('iamt') || ''};
  const show = params.get('check') === '1';
  const e = {};
  const used = v.number.trim() ? invoiceUsed(ctx.P, o.supplier, v.number, null) : null;
  if (!v.number.trim()) { if (show) e.number = 'Enter the invoice number printed on the supplier invoice.'; }
  else if (used) e.number = `Invoice ${used.number} is already recorded for this supplier. Enter a different number.`;
  if (!v.date) { if (show) e.date = 'Choose the invoice date.'; }
  else if (v.date > TODAY_ISO) e.date = 'The invoice date cannot be after today.';
  if (v.amount !== '' ? !(MONEY.test(v.amount) && Number(v.amount) > 0) : show) e.amount = v.amount === '' ? 'Enter the invoice amount before tax.' : 'Enter an amount above zero with up to two decimals, such as 66.00.';
  return {o, v, e, show, ok: v.number.trim() && v.date && v.amount !== '' && !Object.keys(e).length};
}
function invoicePage(ctx, params) {
  const s = invoiceState(ctx, params);
  if (!s.o) return missingPage({back: BACK, title: 'Invoice cannot be recorded', text: 'Receive the delivery first, then record the supplier invoice.'});
  const {o, v, e, show} = s;
  const sup = supplierOf(ctx.P, o.supplier);
  const payable = payableOf(o), already = invoicedOf(o);
  const help = e.amount ? '' : v.amount !== '' && MONEY.test(v.amount) ? (() => { const d = Math.round((already + Number(v.amount) - payable) * 100) / 100; return d === 0 ? 'Matches what was received.' : d > 0 ? `${money(d)} more than received.` : `${money(-d)} less than received.`; })() : `To pay: ${money(payable - already)}`;
  const due = v.date ? `Due ${showDate(addDaysIso(v.date, sup.terms))} (${sup.terms} days).` : '';
  const banner = show && Object.keys(e).length ? checkedMark(true) : '';
  const q = {po: o.id, inum: v.number, idate: v.date, iamt: v.amount};
  return stepHead(ctx, o, `Record supplier invoice for ${o.id}`) + banner +
    `<section class="form-card"><h2 class="card-title">Invoice</h2><div class="form-grid">${formField({id: 'f-os', label: 'Supplier', value: `${sup.name} · ${sup.code}`, readonly: true})}${formField({id: 'f-ov', label: 'Ordered before tax', value: money(valueOf(o)), readonly: true})}` +
    `${editable(formField({id: 'f-inum', label: 'Invoice number (required)', value: v.number, error: e.number || ''}), 'f-inum', 'inum')}${dateField({id: 'idate', label: 'Invoice date (required)', value: v.date, helper: e.date ? '' : due, error: e.date || ''})}` +
    `${editable(formField({id: 'f-iamt', label: 'Amount before tax (SAR, required)', value: v.amount, helper: help, error: e.amount || ''}), 'f-iamt', 'iamt')}</div></section>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f31.po-record', query: {po: o.id}})}${button({label: 'Record invoice', variant: 'primary', route: 'f31.po-invoicing', query: {...q, run: '1'}, disabled: !s.ok, title: s.ok ? '' : 'Complete the invoice number, date and amount'})}</div>`;
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    const waiting = params.get('po') ? orderOf(ctx.P, params.get('po')) : null;
    buildFrame(ctx, route, params.get('as') === 'approver' && waiting && waiting.status === 'pending' ? choose(waiting, true).by : null);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const by = actorOf(ctx.P);
    const o = orderOf(ctx.P, params.get('po'));
    let html = '', toastText = '', dialogId = '';
    switch (route) {
      case 'f31.po-submitting': {
        const o0 = o;
        const s = formState(ctx, params, !!o0);
        if (!s.ok) { goTo(o0 ? 'f31.po-edit' : 'f31.po-new', {...orderQuery(s), check: '1'}); return; }
        if (params.get('run') !== '1') { html = reviewPage(ctx, params, true); break; }
        const asDraft = params.get('draft') === '1';
        // The same saved address opened again must not create a second order.
        const key = JSON.stringify(orderQuery(s)) + (asDraft ? 'd' : '') + (o0 ? o0.history.length : ctx.P.orders.length);
        if (ctx.P.lastKey !== key) {
          ctx.P.lastKey = key;
          ctx.P.lastKind = asDraft ? 'drafted' : o0 && o0.status !== 'draft' ? 'revised' : 'submitted';
          if (o0) { reviseOrder(ctx.P, o0, {lines: s.lines, delivery: s.v.delivery, note: s.v.note.trim()}, by, {asDraft}); ctx.P.lastId = o0.id; }
          else ctx.P.lastId = createOrder(ctx.P, {supplier: s.v.supplier, lines: s.lines, delivery: s.v.delivery, note: s.v.note.trim()}, by, {draft: asDraft}).id;
          savePurchasing(ctx.P);
        }
        const made = orderOf(ctx.P, ctx.P.lastId);
        goTo(HOME, {saved: !asDraft && made && made.status === 'approved' ? 'autoapproved' : ctx.P.lastKind, po: ctx.P.lastId});
        return;
      }
      case 'f31.po-approving': {
        const decider = o && o.status === 'pending' ? choose(o, params.get('as') === 'approver').by : null;
        if (decider) decideOrder(ctx.P, o, 'approve', decider);
        goTo('f31.po-record', {po: params.get('po') || '', saved: o && o.status === 'approved' ? 'approved' : ''});
        return;
      }
      case 'f31.po-returning': {
        const reason = (params.get('reason') || '').trim();
        const decider = o && o.status === 'pending' ? choose(o, params.get('as') === 'approver').by : null;
        if (decider && reason) decideOrder(ctx.P, o, 'return', decider, reason);
        goTo('f31.po-record', {po: params.get('po') || '', saved: reason ? 'returned' : ''});
        return;
      }
      case 'f31.po-cancelled': {
        if (o && ['pending', 'returned', 'approved', 'dispatched'].includes(o.status) && !o.receipts.length) cancelOrder(ctx.P, o, by);
        goTo('f31.po-record', {po: params.get('po') || '', saved: 'cancelled'});
        return;
      }
      case 'f31.po-deleted': {
        if (o && o.status === 'draft') { deleteDraft(ctx.P, o); goTo(HOME, {saved: 'deleted'}); return; }
        goTo('f31.po-record', {po: params.get('po') || ''});
        return;
      }
      case 'f31.po-closing': {
        const reason = (params.get('reason') || '').trim();
        if (o && canClose(o) && reason) closeOrder(ctx.P, o, reason, by);
        goTo('f31.po-record', {po: params.get('po') || '', saved: reason ? 'closed' : ''});
        return;
      }
      case 'f31.po-sending': {
        if (o && canSend(o)) sendOrder(ctx.P, o, by);
        goTo('f31.po-record', {po: params.get('po') || '', saved: o && o.sentOn ? 'sent' : ''});
        return;
      }
      case 'f31.po-dispatching': {
        const dref = (params.get('dref') || '').trim();
        if (o && canDispatch(o) && dref) dispatchOrder(ctx.P, o, dref, by);
        goTo('f31.po-record', {po: params.get('po') || '', saved: dref ? 'dispatched' : ''});
        return;
      }
      case 'f31.po-invoicing': {
        const s = invoiceState(ctx, params);
        if (!s.o || !s.ok) { goTo('f31.po-invoice', {po: params.get('po') || '', inum: params.get('inum') || '', idate: params.get('idate') || '', iamt: params.get('iamt') || '', check: '1'}); return; }
        const key = `${s.o.id}|${s.v.number}|${(s.o.invoices || []).length}`;
        if (ctx.P.lastInv !== key) { ctx.P.lastInv = key; addInvoice(ctx.P, s.o, {number: s.v.number, date: s.v.date, amount: s.v.amount}, by); }
        goTo('f31.po-record', {po: s.o.id, saved: 'invoiced'});
        return;
      }
      case 'f31.po-new': html = formPage(ctx, params, false); break;
      case 'f31.po-edit': html = formPage(ctx, params, true); break;
      case 'f31.po-review': html = reviewPage(ctx, params, false); break;
      case 'f31.po-return-form': html = returnPage(ctx, params); break;
      case 'f31.po-dispatch': html = dispatchPage(ctx, params); break;
      case 'f31.po-close': html = closePage(ctx, params); break;
      case 'f31.po-send': html = sendPage(ctx, params); break;
      case 'f31.po-invoice': html = invoicePage(ctx, params); break;
      case 'f31.po-record': case 'f31.po-cancel': case 'f31.po-delete': html = orderPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; dialogId = route === 'f31.po-cancel' && o ? 'cancel' : route === 'f31.po-delete' && o && o.status === 'draft' ? 'delete' : ''; break;
      default: {
        html = listPage(ctx, params);
        const sv = params.get('saved');
        toastText = sv === 'submitted' ? `${params.get('po') || ''} sent for approval` : sv === 'autoapproved' ? `${params.get('po') || ''} approved: it is within the limit` : sv === 'draftsall' ? `${params.get('count') || ''} draft ${params.get('count') === '1' ? 'order' : 'orders'} prepared from the replenishment need` : TOASTS[sv] || '';
      }
    }
    showMain(html);
    showDocProblem();
    setToast(toastText);
    if (dialogId) openDialogById(dialogId);
    for (const id of ['delivery', 'idate']) {
      const dd = document.getElementById(id);
      if (dd && !dd.dataset.bound) { dd.dataset.bound = '1'; dd.addEventListener('change', e => { if (e.target === dd) { const u = new URL(location.href); u.searchParams.set(id, dd.dataset.value || ''); history.replaceState(null, '', u); window.dispatchEvent(new Event('grabt:state')); } }); }
    }
    ready();
  });
}

mount({defaultRoute: HOME, render});
