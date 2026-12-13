// Customer exchanges: flow 45 (owner, 25 Nov 2026; design system 27 Nov). Store-driven: find the sale by its receipt, choose the units coming
// back (with their condition) and the reason, choose the products the customer takes instead, and settle the difference. The returned units are
// credited at what they were sold for; the new products are sold at today's prices from the batches that expire first; only the difference moves
// money: the customer pays it (cash, card or both) or gets it back on the original payment. One record ties the return and the new sale
// together; both show on the original sale's history. The list of exchanges is on the Returns tab (returns.js).
import {mount} from '../../components/app.js';
import {esc, button, dropdown, formField, notice} from '../../components/ui.js';
import {pageHead, moreMenu, part, wide, totals, facts} from '../../components/retail-parts.js';
import {loadCtx, buildFrame, missingPage, productCell, pagedTable, textCell, numCell, factsPanel, recordHead, recordPage, textLink, card, editable, setToast, showMain, ready, goTo, statusChip} from './pos-frame.js';
import {lineAmountOf, CURRENT_USER, showDate, money, cents, saleOf, returnableOf, returnedOf, exchangeProblems, exchangeFigures, createExchange, exchangeOf,
  withinWindow, daysSince, RETURN_DAYS, RETURN_REASONS, CONDITIONS, saleableUnits, unitsLeftToReturn, refundSplit, MONEY} from '../../components/sales-data.js';

const HOME = 'f45.exch-home';
const BACK = {label: 'Returns', route: 'f45.ret-home'};
const noun = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const by = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});
const when = x => `${showDate(x.date)}, ${x.time}`;
const MAX_ROWS = 5;
const PAY = [{value: 'cash', label: 'Cash'}, {value: 'card', label: 'Card'}, {value: 'split', label: 'Card and cash'}];
const conditionWord = value => CONDITIONS.find(c => c.value === value).label.split(':')[0];

// ---------- find the sale ----------
function findPage(ctx, params) {
  const S = ctx.S;
  const ref = (params.get('ref') || '').trim();
  const sale = ref ? saleOf(S, ref.toUpperCase()) : null;
  const err = ref && !sale ? `No sale at this branch has the reference ${ref}.` : '';
  const field = editable(formField({id: 'f-ref', label: 'Receipt or sale reference', value: params.get('ref') || '', helper: err ? '' : 'For example: R-023', error: err}), 'f-ref', 'ref');
  let found = '', note = '', ok = false;
  if (sale) {
    const left = unitsLeftToReturn(S, sale), inWin = withinWindow(sale);
    ok = left > 0 && inWin;
    found = card('Sale found', facts([['Sale', `${esc(sale.id)} · receipt ${esc(sale.receipt)}`], ['Date', `${esc(when(sale))} · ${noun(daysSince(sale), 'day', 'days')} ago`], ['Total', money(sale.total)],
      ['Status', statusChip(S, sale)], ['Units still returnable', String(left)]]));
    note = !inWin ? notice({title: 'Outside the exchange window', text: `Exchanges are accepted within ${RETURN_DAYS} days of the sale.`, tone: 'warning'}) : left === 0 ? notice({title: 'Nothing left to exchange', text: 'Every unit of this sale has already been returned or exchanged.', tone: 'warning'}) : '';
  }
  return pageHead({back: BACK, title: 'New exchange', lead: 'Find the sale by its receipt.'}) + note + `<div class="stack">${card('Receipt', `<div class="form-grid">${field}</div>`)}${found}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: BACK.route})}${button({label: 'Continue', variant: 'primary', route: 'f45.exch-form', query: {sale: sale ? sale.id : ''}, disabled: !ok, title: ok ? '' : sale ? 'Nothing on this sale can be exchanged' : 'Find the sale first'})}</div>`;
}

// ---------- the exchange form ----------
function formState(ctx, params) {
  const S = ctx.S;
  const sale = saleOf(S, params.get('sale') || '');
  if (!sale) return {sale: null};
  const lines = sale.lines.map(l => {
    const txt = (params.get('q_' + l.product) || '').trim();
    return {product: l.product, name: l.name, txt, qty: txt === '' ? 0 : /^\d+$/.test(txt) ? Number(txt) : NaN, condition: CONDITIONS.some(c => c.value === params.get('c_' + l.product)) ? params.get('c_' + l.product) : 'resell'};
  });
  const reason = params.get('reason') || '';
  const n = Math.min(MAX_ROWS, Math.max(1, parseInt(params.get('n') || '1', 10) || 1));
  const rowsIn = [];
  for (let i = 1; i <= n; i++) {
    const code = params.get('tp' + i) || '';
    const p = ctx.products.find(x => x.code === code && !x.archived) || null;
    const txt = (params.get('tq' + i) || '').trim();
    rowsIn.push({i, code, p, txt, qty: txt === '' ? NaN : /^\d+$/.test(txt) ? Number(txt) : NaN});
  }
  const take = rowsIn.filter(r => r.p).map(r => ({product: r.p.code, name: r.p.name, unit: r.p.unit, price: cents(r.p.price), qty: r.qty}));
  const pay = {method: PAY.some(x => x.value === params.get('pm')) ? params.get('pm') : 'cash', tendered: params.get('td') || '', card: params.get('cd') || ''};
  const e = exchangeProblems(S, ctx.demo, sale, {lines, reason, take, pay}, by());
  const chosen = lines.filter(l => l.qty > 0 && !e[l.product]);
  const f = exchangeFigures(S, sale, chosen, take.filter(l => l.qty > 0), ctx.demo);
  const show = params.get('check') === '1' || lines.some(l => l.txt !== '') || rowsIn.some(r => r.code || r.txt);
  return {sale, lines, reason, n, rowsIn, take, pay, e, chosen, f, show, ok: !Object.keys(e).length};
}
function formPage(ctx, params) {
  const st = formState(ctx, params);
  if (!st.sale) return missingPage({back: BACK, title: 'Sale not found', text: 'An exchange starts from the sale it came from.'});
  const S = ctx.S, sale = st.sale;
  const head = pageHead({back: BACK, title: `Exchange from ${sale.receipt}`, lead: `${sale.id} · ${showDate(sale.date)}`});
  if (!withinWindow(sale)) return head + notice({title: 'Outside the exchange window', text: `Exchanges are accepted within ${RETURN_DAYS} days of the sale.`, tone: 'warning'});
  const back = st.lines.map(l => {
    const left = returnableOf(S, sale, l.product), sold = sale.lines.find(x => x.product === l.product), returned = returnedOf(S, sale, l.product);
    const qty = editable(formField({id: 'f-q-' + l.product, label: `Units coming back (up to ${left})`, value: l.txt, error: st.show ? st.e[l.product] || '' : ''}), 'f-q-' + l.product, 'q_' + l.product);
    const cond = `<div class="form-field"><p class="field-label">Condition of the units</p>${dropdown({id: 'c-' + l.product, label: 'Condition', param: 'c_' + l.product, value: l.condition, options: CONDITIONS, fullWidth: true})}</div>`;
    return card(l.name, `<p class="card-text">${sold.qty} sold at ${money(sold.price)}${returned ? ` · ${returned} returned` : ''}${left ? '' : ' · nothing left to bring back'}</p>` + (left ? `<div class="form-grid">${qty}${cond}</div>` : ''));
  }).join('');
  const reason = `<div class="form-field${st.show && st.e.reason ? ' has-error' : ''}"><p class="field-label">Reason for the exchange (required)</p>${dropdown({id: 'reason', label: 'Reason', param: 'reason', value: st.reason, placeholder: 'Choose a reason', fullWidth: true, options: RETURN_REASONS.map(r => ({value: r, label: r}))})}${st.show && st.e.reason ? `<p class="field-error">${esc(st.e.reason)}</p>` : ''}</div>`;
  const options = ctx.products.filter(p => !p.archived).map(p => ({value: p.code, label: `${p.name} · ${money(cents(p.price))} · ${saleableUnits(ctx.demo, p.code)} saleable`, disabled: saleableUnits(ctx.demo, p.code) === 0}));
  const rowsHtml = st.rowsIn.map(r => {
    const err = st.show ? st.e['t_' + (r.code || '')] || '' : '';
    return `<div class="form-grid"><div class="form-field"><p class="field-label">Product ${r.i}</p>${dropdown({id: 'tp' + r.i, label: 'Product ' + r.i, param: 'tp' + r.i, value: r.code, placeholder: 'Choose a product', fullWidth: true, search: true, options})}</div>` +
      editable(formField({id: 'f-tq-' + r.i, label: r.p ? `Units (up to ${saleableUnits(ctx.demo, r.p.code)})` : 'Units', value: r.txt, error: err}), 'f-tq-' + r.i, 'tq' + r.i) + '</div>';
  }).join('');
  const rowActions = `<div class="btn-row">${st.n < MAX_ROWS ? button({label: 'Add another product', variant: 'secondary', set: `n=${st.n + 1}`, lead: 'plus'}) : ''}${st.n > 1 ? button({label: 'Remove the last product', variant: 'secondary', set: `n=${st.n - 1}&tp${st.n}=&tq${st.n}=`}) : ''}</div>`;
  const takeCard = card('Products the customer takes', rowsHtml + (st.show && st.e.take ? `<p class="field-error">${esc(st.e.take)}</p>` : ''), rowActions);
  const f = st.f, hasBoth = st.chosen.length > 0 && st.take.some(l => l.qty > 0);
  let settle = '';
  if (hasBoth && f.diff > 0) {
    const split = st.pay.method === 'split';
    const cashDue = split && MONEY.test(st.pay.card) && cents(st.pay.card) > 0 && cents(st.pay.card) < f.diff ? f.diff - cents(st.pay.card) : f.diff;
    settle = card('The customer pays the difference', `<div class="form-grid"><div class="form-field"><p class="field-label">Paid by</p>${dropdown({id: 'pm', label: 'Paid by', param: 'pm', value: st.pay.method, fullWidth: true, options: PAY})}</div>` +
      (split ? editable(formField({id: 'f-cd', label: 'Amount paid by card (SAR)', value: st.pay.card}), 'f-cd', 'cd') : '') +
      (st.pay.method !== 'card' ? editable(formField({id: 'f-td', label: `Cash handed over for ${money(cashDue)} (SAR)`, value: st.pay.tendered, error: st.show && st.e.pay ? st.e.pay : ''}), 'f-td', 'td') : (st.show && st.e.pay ? `<p class="field-error">${esc(st.e.pay)}</p>` : '')) + '</div>');
  }
  const refundNote = hasBoth && f.diff < 0 ? (() => { const sp = refundSplit(S, sale, -f.diff); return `Back to the original payment: ${money(sp.card)} to the card, ${money(sp.cash)} in cash${sp.points ? `, ${money(sp.points)} as loyalty points,` : ''} from the register.`; })() : '';
  const result = !hasBoth ? ['Difference', '—'] : f.diff > 0 ? ['Customer pays', money(f.diff)] : f.diff < 0 ? ['Customer gets back', money(-f.diff)] : ['Even exchange, no money moves', money(0)];
  const summary = totals([['Credit for the units coming back', f.credit ? money(f.credit) : '—'], ['Products taken including tax', f.newTotal ? money(f.newTotal) : '—'], [...result, 'total']]) +
    (refundNote ? `<p class="card-text">${esc(refundNote)}</p>` : '') + (st.show && st.e.general ? `<p class="field-error">${esc(st.e.general)}</p>` : '');
  const keep = Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'v', 'check'].includes(k)));
  return head + `<div class="stack">${back}${card('Reason', `<div class="form-grid">${reason}</div>`)}${takeCard}${settle}${card('The exchange', summary)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f42.sale-view', query: {sale: sale.id}})}${button({label: 'Complete exchange', variant: 'primary', route: 'f45.exch-saving', query: {...keep, v: String((S.exchanges || []).length), run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.e.general || 'Complete the highlighted fields'})}</div>`;
}

// ---------- one exchange ----------
function viewPage(ctx, params) {
  const S = ctx.S;
  const x = exchangeOf(S, params.get('exc') || '');
  if (!x) return missingPage({back: BACK, title: 'Exchange not found', text: 'Open it from Returns.'});
  const head = recordHead({back: BACK, title: x.id, state: ['success', 'Done'], line: `${when(x)} · ${x.by}`,
    menuHtml: moreMenu('page-more', 'Exchange actions', [{label: 'View the original sale', icon: 'receipt', route: 'f42.sale-view', query: {sale: x.sale}}, {label: 'View the new sale', icon: 'receipt', route: 'f42.sale-view', query: {sale: x.newSale}}, {label: 'Print this page', icon: 'printer', print: true}])});
  const pays = x.diff > 0 ? x.paid.map(p => `${p.method === 'card' ? 'Card' : 'Cash'} ${money(p.amount)}`).join(' · ') : x.diff < 0 ? `Refunded: ${money(x.refund.card)} card, ${money(x.refund.cash)} cash` : 'None';
  const about = part('exchange', 'Exchange', 'Both sales, and why.', factsPanel([
    ['Original sale', textLink(`${x.sale} · ${x.receipt}`, 'f42.sale-view', {sale: x.sale}), 'html'], ['New sale', textLink(`${x.newSale} · ${x.newReceipt}`, 'f42.sale-view', {sale: x.newSale}), 'html'],
    ['Reason', x.reason], ['Recorded by', x.by], ['Money moved', pays], ['Register session', x.session]]));
  const inT = wide('back', 'Units that came back', '', pagedTable({label: 'Units that came back', page: params.get('page'), noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.6fr)'], ['Credit each', 'minmax(0,0.9fr)'], ['Condition', 'minmax(0,1.1fr)'], ['Back on the shelf', 'minmax(0,1fr)']],
    rows: x.returned.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, sub: l.product}), numCell(String(l.qty)), numCell(money(l.price)), textCell(conditionWord(l.condition)), numCell(String(l.back))]}))}));
  const outT = wide('taken', 'Products taken', '', pagedTable({label: 'Products taken', totalled: true, page: params.get('tpg'), param: 'tpg', noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.6fr)'], ['Price each', 'minmax(0,0.9fr)'], ['Total', 'minmax(0,1fr)']],
    rows: x.taken.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, sub: l.product}), numCell(String(l.qty)), numCell(money(l.price)), numCell(money(lineAmountOf(l)), l.off ? `Offer −${money(l.off)}` : '')]}))}) +
    totals([['Products taken including tax', money(x.newTotal)], ['Credit for the units', money(x.credit)], [x.diff > 0 ? 'Customer paid' : x.diff < 0 ? 'Customer got back' : 'Even exchange', money(Math.abs(x.diff)), 'total']]));
  return recordPage(head, about, inT, outT);
}

function render({route, found, params}) {
  // The list of exchanges is on the Returns tab.
  if (route === HOME) { goTo(BACK.route, Object.fromEntries([...params].filter(([k]) => k !== 'state'))); return Promise.resolve(); }
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    const S = ctx.S;
    let html = '', toastText = '';
    switch (route) {
      case 'f45.exch-saving': {
        const st = formState(ctx, params);
        if (!st.sale) { goTo('f45.exch-find', {}); return; }
        // The same saved address opened again must not record the exchange twice: the count of exchanges has moved on, and the units left have changed.
        if (!st.ok || params.get('run') !== '1' || params.get('v') !== String((S.exchanges || []).length)) { goTo('f45.exch-form', {...Object.fromEntries([...params].filter(([k]) => k !== 'state' && k !== 'run' && k !== 'v')), sale: st.sale.id, check: '1'}); return; }
        const r = createExchange(S, ctx.demo, st.sale, {lines: st.lines, reason: st.reason, take: st.take, pay: st.pay}, by());
        goTo(r.exchange ? 'f45.exch-view' : 'f45.exch-form', r.exchange ? {exc: r.exchange.id, saved: 'done'} : {sale: st.sale.id, check: '1'});
        return;
      }
      case 'f45.exch-form': html = formPage(ctx, params); break;
      case 'f45.exch-view': html = viewPage(ctx, params); toastText = params.get('saved') === 'done' ? 'Exchange recorded' : ''; break;
      default: html = findPage(ctx, params);
    }
    showMain(html);
    setToast(toastText);
    ready();
  });
}

mount({defaultRoute: HOME, render});
