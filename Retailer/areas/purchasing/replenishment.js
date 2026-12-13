// Replenishment planning: flow 30 (owner, 25 Nov 2026; design system 27 Nov, samples system/look/ products and item). The need is worked out from the real stores: the stock plan of each product (target,
// reorder point, average daily sales), the Inventory stock that can still be sold before it expires, the units in the receiving bay, and the units
// still to come on approved and dispatched orders. The proposed packs are the net need divided by the units in the supplier's pack, rounded up.
// Prepare purchase order opens the order form for one product; Prepare orders for all makes one draft order per supplier with every product that
// needs stock (the cheapest active supplier for each), skipping products already on a draft.
import {mount, goTo} from '../../components/app.js';
import {button, dropdown, formField, emptyBlock, notice} from '../../components/ui.js';
import {loadCtx, buildFrame, editable, subOf, setToast, showMain, ready, productOf, liveProducts, productCell, purchasingList, missingPage, wordOf as word,
  filterBar, optionsOf, shownRows, pagedTable, noMatch, numCell, statusCell, menuCell, factsPanel, recordHead, recordPage} from './frame.js';
import {pageHead, moreMenu, part, wide, totals, ask} from '../../components/retail-parts.js';
import {openDialogById} from '../../components/interactions.js';
import {pauseOrdering, resumeOrdering} from '../../components/advice-data.js';
import {CURRENT_USER} from '../../components/demo-data.js';
import {actorOf, supplierOf, refOf, activeSuppliers, suppliersFor, needOf, setPlan, draftOf, createDraftOrders, money, savePurchasing} from '../../components/purchasing-data.js';

const HOME = 'f30.reorder-home';
const ZERO_OR_WHOLE = /^(0|[1-9]\d{0,5})$/;
const packs = (n, ref) => (n > 0 ? Math.ceil(n / ref.perCase) : 0);
const plural = n => (n === 1 ? 'pack' : 'packs');

// The active supplier with the lowest price per unit for a product.
const cheapest = (ctx, code) => suppliersFor(ctx.P, code).slice().sort((a, b) => Number(refOf(a, code).price) / refOf(a, code).perCase - Number(refOf(b, code).price) / refOf(b, code).perCase)[0];

// The products that can be bought (an active supplier has a reference), with their need.
function rows(ctx) {
  return liveProducts(ctx).filter(p => suppliersFor(ctx.P, p.code).length).map(p => {
    const sup = cheapest(ctx, p.code);
    const ref = refOf(sup, p.code);
    const n = needOf(ctx.P, ctx.demo, p.code);
    return {p, n, ref, sup, cases: packs(n.net, ref), draft: draftOf(ctx.P, p.code)};
  });
}
const kindOf = r => (r.n.paused ? 'paused' : r.n.target === 0 ? 'none' : r.n.net > 0 ? (r.draft ? 'draft' : 'order') : 'covered');
const STATE = {order: ['warning', 'To order'], draft: ['info', 'On draft'], covered: ['success', 'Covered'], paused: ['warning', 'Paused'], none: ['neutral', 'No target']};
const coverText = n => (n.cover === null ? '—' : `${n.cover} ${n.cover === 1 ? 'day' : 'days'}`);
// The order form, filled with one product and the packs it needs.
const prepareQuery = r => ({supplier: r.sup.code, n: '1', p0: r.p.code, c0: String(r.cases)});

function listPage(ctx, params) {
  const all = rows(ctx);
  const view = {q: params.get('q') || '', status: params.get('status') || 'all', sup: params.get('sup') || 'all'};
  const todo = all.filter(r => r.cases > 0 && !r.draft);
  const list = all.map(r => {
    const kind = kindOf(r), sups = suppliersFor(ctx.P, r.p.code);
    return {text: [r.p.name, r.p.code, ...sups.map(s => s.name)].join(' '), f: {status: kind, sup: sups.map(s => s.code)}, cells: [
      productCell(ctx, {product: r.p.code, name: r.p.name, sub: r.sup.name, route: 'f30.reorder-detail', query: {product: r.p.code}}),
      numCell(`${r.n.target}`, r.n.point ? `order at ${r.n.point}` : ''),
      numCell(`${r.n.usable}`, r.n.receiving ? `+ ${r.n.receiving} in receiving` : r.n.atRisk ? `${r.n.atRisk} would expire` : ''),
      numCell(String(r.n.inbound)), numCell(coverText(r.n)), numCell(String(r.n.net), kind === 'order' ? `${r.cases} ${plural(r.cases)}` : ''),
      statusCell(STATE[kind]),
      menuCell(`need-${r.p.code}`, `Actions for ${r.p.name}`, [
        kind === 'order' ? {label: 'Prepare purchase order', icon: 'bag', route: 'f31.po-new', query: prepareQuery(r)} : null,
        r.draft ? {label: `View draft ${r.draft.id}`, icon: 'file', route: 'f31.po-record', query: {po: r.draft.id}} : null,
        {label: 'Edit stock plan', icon: 'pencil', route: 'f30.reorder-detail', query: {product: r.p.code}},
        r.n.paused ? {label: 'Resume ordering', icon: 'undo', route: 'f30.resume', query: {product: r.p.code, run: '1'}} : {label: 'Pause ordering', icon: 'pause', route: 'f30.pause', query: {product: r.p.code}}])]};
  });
  const bar = filterBar({q: view.q, search: 'Search product, code or supplier', filters: [
    {id: 'status', label: 'Status', value: view.status, options: [{value: 'all', label: 'All statuses'}, ...Object.entries(STATE).map(([value, [, label]]) => ({value, label}))]},
    {id: 'sup', label: 'Supplier', value: view.sup, options: optionsOf('All suppliers', activeSuppliers(ctx.P).map(s => ({value: s.code, label: s.name})))},
  ]});
  const message = todo.length ? notice({title: `${todo.length} ${todo.length === 1 ? 'product needs' : 'products need'} an order`, text: 'One draft is made for each supplier, at the lowest price.', tone: 'warning',
    action: button({label: 'Prepare drafts', route: 'f30.order-all', lead: 'bag'})}) : '';
  const body = all.length ? message + bar + pagedTable({label: 'Replenishment planning', page: params.get('page'), noun: ['product', 'products'], empty: noMatch(HOME),
    cols: [['Product', 'minmax(0,1.9fr)'], ['Target', 'minmax(0,0.8fr)'], ['Can sell', 'minmax(0,1fr)'], ['On the way', 'minmax(0,0.8fr)'], ['Cover', 'minmax(0,0.7fr)'], ['Need', 'minmax(0,0.8fr)'], ['Status', 'minmax(0,0.9fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(list, {q: view.q, picked: {status: view.status, sup: view.sup}})})
    : emptyBlock({title: 'Nothing can be planned yet', text: 'Link a product to a supplier with its pack and price, then set a target here.', action: button({label: 'View suppliers', route: 'f29.suppliers-home'}), lead: 'box'});
  return purchasingList(ctx, 'replenishment', body);
}

// ---- prepare orders for all: one draft per supplier ----
function plansOf(ctx) {
  const todo = rows(ctx).filter(r => r.cases > 0 && !r.draft);
  const by = new Map();
  for (const r of todo) { if (!by.has(r.sup.code)) by.set(r.sup.code, []); by.get(r.sup.code).push(r); }
  return {todo, skipped: rows(ctx).filter(r => r.n.net > 0 && r.draft), groups: [...by.entries()].map(([code, rs]) => ({supplier: code, rows: rs, lines: rs.map(r => ({product: r.p.code, cases: r.cases}))}))};
}
function orderAllPage(ctx, params) {
  const {todo, skipped, groups} = plansOf(ctx);
  const back = {label: 'Replenishment', route: HOME};
  if (!todo.length) return missingPage({back, title: 'Nothing to order', text: skipped.length ? 'Every product that needs stock is already on a draft order.' : 'Stock and the orders on the way cover every target.'});
  const parts = groups.map((g, i) => {
    const sup = supplierOf(ctx.P, g.supplier);
    const value = g.rows.reduce((n, r) => n + r.cases * Number(r.ref.price), 0);
    return wide(`g-${g.supplier}`, sup.name, `${g.rows.length} ${g.rows.length === 1 ? 'product' : 'products'} · delivers in ${sup.lead} ${sup.lead === 1 ? 'day' : 'days'}`, pagedTable({label: `Lines for ${sup.name}`, totalled: true, page: params.get(`g${i}`), param: `g${i}`, noun: ['product', 'products'],
      cols: [['Product', 'minmax(0,2.2fr)'], ['Need', 'minmax(0,0.8fr)'], ['Packs', 'minmax(0,0.6fr)'], ['Price per pack', 'minmax(0,0.9fr)'], ['Total', 'minmax(0,0.9fr)']],
      rows: g.rows.map(r => ({cells: [productCell(ctx, {product: r.p.code, name: r.p.name, sub: `${r.ref.perCase} ${word(r.p)} in a pack`}), numCell(`${r.n.net} ${word(r.p)}`), numCell(String(r.cases)), numCell(money(r.ref.price)), numCell(money(r.cases * Number(r.ref.price)))]}))}) +
      totals([['Value before VAT', money(value), 'total']]));
  });
  const message = notice({title: `${groups.length} ${groups.length === 1 ? 'draft order' : 'draft orders'} will be made`, text: `A draft is not sent. You check each one, then send it.${skipped.length ? ` Already on a draft: ${skipped.map(r => `${r.p.name} (${r.draft.id})`).join(', ')}.` : ''}`});
  return recordPage(pageHead({back, title: 'Prepare orders from the need', lead: subOf(ctx)}), message, ...parts) +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: HOME})}${button({label: `Make ${groups.length} ${groups.length === 1 ? 'draft' : 'drafts'}`, variant: 'primary', route: 'f30.order-all-creating', query: {run: '1'}})}</div>`;
}

function detailPage(ctx, params) {
  const back = {label: 'Replenishment', route: HOME};
  const p = productOf(ctx, params.get('product'));
  const sups = suppliersFor(ctx.P, p.code);
  if (!sups.length) return missingPage({back, title: 'Product not found', text: 'Only a product with a supplier is planned. Open it from Replenishment.'});
  const sup = sups.find(s => s.code === params.get('supplier')) || cheapest(ctx, p.code);
  const ref = refOf(sup, p.code);
  const n = needOf(ctx.P, ctx.demo, p.code);
  const cases = packs(n.net, ref);
  const t = params.has('target') ? params.get('target') : String(n.target), pt = params.has('point') ? params.get('point') : String(n.point), d = params.has('daily') ? params.get('daily') : String(n.daily);
  const e = {};
  if (!ZERO_OR_WHOLE.test(t)) e.target = 'Enter whole units, such as 120.';
  if (!ZERO_OR_WHOLE.test(pt)) e.point = 'Enter whole units, such as 60, or 0.';
  else if (!e.target && Number(pt) > Number(t)) e.point = 'The reorder point cannot be above the target.';
  if (!ZERO_OR_WHOLE.test(d)) e.daily = 'Enter whole units a day, such as 12, or 0.';
  const planOk = !Object.keys(e).length;
  const changed = t !== String(n.target) || pt !== String(n.point) || d !== String(n.daily);
  const supplierPicker = `<div class="form-field"><p class="field-label">Supplier</p>${dropdown({id: 'supplier', label: 'Supplier', options: sups.map(s => ({value: s.code, label: `${s.name} · ${money(refOf(s, p.code).price)} per pack`})), value: sup.code, param: 'supplier', fullWidth: true})}</div>`;
  const fields = editable(formField({id: 'f-target', label: `Target stock (${word(p)})`, value: t, helper: 'Order up to this much', error: e.target || ''}), 'f-target', 'target') +
    editable(formField({id: 'f-point', label: `Reorder point (${word(p)})`, value: pt, helper: '0 orders whenever under target', error: e.point || ''}), 'f-point', 'point') +
    editable(formField({id: 'f-daily', label: `Average daily sales (${word(p)})`, value: d, helper: '0 if not known', error: e.daily || ''}), 'f-daily', 'daily');
  const draft = draftOf(ctx.P, p.code);
  const state = STATE[kindOf({n, draft})];
  const head = recordHead({back, title: p.name, image: p.image || '', state, line: `${p.code} · ${subOf(ctx)}`,
    mainHtml: cases && !draft ? button({label: 'Prepare purchase order', variant: 'primary', lead: 'bag', route: 'f31.po-new', query: {supplier: sup.code, n: '1', p0: p.code, c0: String(cases)}}) : '',
    menuHtml: moreMenu('page-more', 'Product actions', [cases && draft ? {label: 'Prepare another order', icon: 'bag', route: 'f31.po-new', query: {supplier: sup.code, n: '1', p0: p.code, c0: String(cases)}} : null,
      {label: 'View product', icon: 'box', route: 'f12.view-product-details', query: {product: p.code}}, {label: 'View supplier', icon: 'truck', route: 'f29.supplier-detail', query: {supplier: sup.code}}])});
  // One message, the most important.
  const message = draft ? notice({title: `${p.name} is already on draft ${draft.id}`, text: 'Change or send that draft, so the product is not ordered twice.', tone: 'warning', action: button({label: `View ${draft.id}`, route: 'f31.po-record', query: {po: draft.id}})})
    : n.atRisk > 0 ? notice({title: `${n.atRisk} ${word(p)} would expire unsold`, text: `At ${n.daily} a day they pass their expiry date before they sell, so they do not count as cover.`, tone: 'warning'}) : '';
  const why = n.target === 0 ? 'Set a target to work out the need.' : cases === 0 ? (n.point > 0 && n.projected > n.point && n.projected < n.target ? `Above the reorder point of ${n.point}: no order yet.` : 'Stock and the orders on the way cover the target.') : 'What to order today.';
  const facts = factsPanel([['Target stock', `${n.target} ${word(p)}`], ['Reorder point', n.point ? `${n.point} ${word(p)}` : 'Whenever under the target'], ['Can be sold', `${n.saleable} ${word(p)}${n.atRisk ? `, ${n.atRisk} would expire unsold` : ''}`], ['In the receiving bay', `${n.receiving} ${word(p)}`],
    ['On the way', `${n.inbound} ${word(p)}`], ['Days of cover', n.cover === null ? 'Set the daily sales' : `${n.cover} ${n.cover === 1 ? 'day' : 'days'} at ${n.daily} a day`], ['Need', `${n.net} ${word(p)}`], ['Pack', `${ref.perCase} ${word(p)} (${ref.code})`], ['To order', `${cases} ${plural(cases)} at ${money(ref.price)}`]]);
  return recordPage(head, message, part('need', 'Purchase need', why, facts)) +
    `<div class="stack"><section class="form-card"><h2 class="card-title">Stock plan</h2><div class="form-grid">${supplierPicker}${fields}</div></section></div>` +
    `<div class="form-footer">${button({label: 'Save plan', variant: 'secondary', route: 'f30.target-saving', query: {product: p.code, supplier: sup.code, target: t, point: pt, daily: d, run: '1'}, disabled: !planOk || !changed, title: changed ? '' : 'Change the plan first'})}</div>`;
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (route === 'f30.target-saving') {
      const p = params.get('product');
      const t = params.get('target') || '', pt = params.get('point') || '0', d = params.get('daily') || '0';
      if (p && ZERO_OR_WHOLE.test(t) && ZERO_OR_WHOLE.test(pt) && ZERO_OR_WHOLE.test(d) && Number(pt) <= Number(t)) { setPlan(ctx.P, p, {target: t, point: pt, daily: d}); goTo('f30.reorder-detail', {product: p, supplier: params.get('supplier') || '', saved: 'plan'}); return; }
      goTo('f30.reorder-detail', {product: p || ''});
      return;
    }
    if (route === 'f30.order-all-creating') {
      if (params.get('run') !== '1') { goTo('f30.order-all'); return; }
      const plan = plansOf(ctx);
      if (plan.groups.length) {
        const made = createDraftOrders(ctx.P, plan.groups.map(g => ({supplier: g.supplier, lines: g.lines})), actorOf(ctx.P));
        savePurchasing(ctx.P);
        goTo('f31.purchasing-home', {stage: 'draft', saved: 'draftsall', count: String(made.length)});
        return;
      }
      goTo(HOME);
      return;
    }
    if (route === 'f30.resume') { if (params.get('run') === '1') resumeOrdering(ctx.P, params.get('product')); goTo(HOME, params.get('run') === '1' ? {saved: 'resumed'} : {}); return; }
    if (route === 'f30.pause-saving') { if (params.get('run') === '1') pauseOrdering(ctx.P, params.get('product'), {name: CURRENT_USER.name}); goTo(HOME, {saved: 'paused'}); return; }
    if (route === 'f30.pause') {
      const p = liveProducts(ctx).find(x => x.code === params.get('product'));
      showMain(listPage(ctx, new URLSearchParams()) + (p ? ask({id: 'pause', title: `Pause ordering ${p.name}?`, text: 'It leaves the replenishment drafts until you resume it. Stock does not change.',
        yes: {label: 'Pause ordering', route: 'f30.pause-saving', query: {product: p.code, run: '1'}}, no: {label: 'Cancel', route: HOME}}) : ''));
      if (p) openDialogById('pause');
      ready();
      return;
    }
    showMain(route === 'f30.reorder-detail' ? detailPage(ctx, params) : route === 'f30.order-all' ? orderAllPage(ctx, params) : listPage(ctx, params));
    setToast({plan: 'Stock plan saved', paused: 'Ordering paused', resumed: 'Ordering resumed'}[params.get('saved')] || '');
    ready();
  });
}

mount({defaultRoute: HOME, render});
