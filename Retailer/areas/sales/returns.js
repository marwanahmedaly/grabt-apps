// Customer returns: flow 45 (owner, 25 Nov 2026; design system 27 Nov). The Returns tab holds the returns and the exchanges. A return: find
// the sale by its receipt, choose the units and their condition, give the reason, and refund. Only what was sold can come back (the units sold
// less those already returned) and only within the return window. The refund goes to the original payment: the card part first, then cash from
// an open register. Resellable units go back on the shelf in the batch they were sold from; damaged and expired units are not put back on sale.
// The sale shows its refund status and the record of each return.
import {mount} from '../../components/app.js';
import {esc, button, dropdown, formField, notice} from '../../components/ui.js';
import {pageHead, moreMenu, nameCell, part, wide, totals, facts} from '../../components/retail-parts.js';
import {loadCtx, buildFrame, statusChip, salesList, missingPage, productCell, filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, linkCell, factsPanel, recordHead, recordPage, textLink, subOf, card, editable, setToast, showMain, ready, goTo} from './pos-frame.js';
import {CURRENT_USER, showDate, money, saleOf, returnOf, returnableOf, returnedOf, returnProblems, refundRightProblem, refundFor, refundSplit, serviceBackFor, createReturn,
  withinWindow, daysSince, RETURN_DAYS, RETURN_REASONS, CONDITIONS, METHOD_LABEL, methodOf, unitsLeftToReturn, unitsOf} from '../../components/sales-data.js';
import {loadTeam, requestRefund, refundPlace} from '../../components/team-data.js';
import {HERE} from '../../components/place.js';

const HOME = 'f45.ret-home';
const BACK = {label: 'Returns', route: HOME};
const noun = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const by = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});
const when = x => `${showDate(x.date)}, ${x.time}`;
const asLabel = r => (r.cardRefund && r.cashRefund ? 'Card and cash' : r.cardRefund ? 'Card' : !r.cashRefund && r.pointsRefund ? 'Loyalty points' : 'Cash');
const conditionWord = value => CONDITIONS.find(c => c.value === value).label.split(':')[0];
const diffText = x => (x.diff > 0 ? `Customer paid ${money(x.diff)}` : x.diff < 0 ? `Refunded ${money(-x.diff)}` : 'Even exchange');

// ---------- the Returns tab: returns and exchanges ----------
function listPage(ctx, params) {
  const S = ctx.S, swaps = S.exchanges || [];
  if (!S.returns.length && !swaps.length) return salesList(ctx, 'returns', pagedTable({label: 'Customer returns', cols: [], rows: [], empty: {title: 'No return yet', text: 'Find the sale by its receipt to refund a customer.', action: button({label: 'Start a return', variant: 'primary', route: 'f45.ret-find', lead: 'undo'}), lead: 'inbox'}}), {main: false});
  const view = {q: params.get('q') || '', why: params.get('why') || 'all', as: params.get('as') || 'all'};
  const picked = {why: view.why, as: view.as};
  const returns = shownRows(S.returns.map(r => ({text: [r.id, r.sale, r.receipt, r.by, r.reason, ...r.lines.map(l => l.name)].join(' '), f: {why: r.reason, as: asLabel(r)}, cells: [
    nameCell({title: r.id, sub: `${r.reason} · ${r.by}`, route: 'f45.ret-view', query: {ret: r.id}}), linkCell(r.receipt, 'f42.sale-view', {sale: r.sale}, `of ${r.id}`),
    numCell(String(unitsOf(r.lines))), numCell(money(r.amount)), textCell(asLabel(r)), textCell(when(r))]})), {q: view.q, picked});
  const exchanges = shownRows(swaps.map(x => ({text: [x.id, x.sale, x.receipt, x.newReceipt, x.by, x.reason, ...x.returned.map(l => l.name), ...x.taken.map(l => l.name)].join(' '),
    f: {why: x.reason, as: x.refund && x.diff < 0 ? asLabel({cardRefund: x.refund.card, cashRefund: x.refund.cash}) : ''}, cells: [
      nameCell({title: x.id, sub: `${x.reason} · ${x.by}`, route: 'f45.exch-view', query: {exc: x.id}}), linkCell(x.receipt, 'f42.sale-view', {sale: x.sale}, `of ${x.id}`),
      numCell(`${unitsOf(x.returned)} back · ${unitsOf(x.taken)} out`), textCell(diffText(x)), textCell(when(x))]})), {q: view.q, picked});
  const bar = filterBar({q: view.q, search: 'Search return, receipt or product', filters: [
    {id: 'why', label: 'Reason', value: view.why, options: optionsOf('All reasons', RETURN_REASONS)},
    {id: 'as', label: 'Paid back as', value: view.as, options: optionsOf('All refund types', ['Card', 'Cash', 'Card and cash'])},
  ]});
  const filtered = view.q || view.why !== 'all' || view.as !== 'all';
  return salesList(ctx, 'returns', bar + wide('returns', 'Returns', '', pagedTable({label: 'Customer returns', page: params.get('page'), noun: ['return', 'returns'], rows: returns,
    cols: [['Return', 'minmax(0,2fr)'], ['Receipt', 'minmax(0,0.8fr)'], ['Units', 'minmax(0,0.6fr)'], ['Refund', 'minmax(0,0.9fr)'], ['Paid back as', 'minmax(0,1fr)'], ['Date', 'minmax(0,1.2fr)']],
    empty: filtered ? noMatch(HOME) : {title: 'No return yet', text: 'A refund shows here.', lead: 'inbox'}})) +
    wide('exchanges', 'Exchanges', '', pagedTable({label: 'Customer exchanges', page: params.get('ep'), param: 'ep', noun: ['exchange', 'exchanges'], rows: exchanges,
      cols: [['Exchange', 'minmax(0,2fr)'], ['Receipt', 'minmax(0,0.8fr)'], ['Units', 'minmax(0,1fr)'], ['Difference', 'minmax(0,1.4fr)'], ['Date', 'minmax(0,1.2fr)']],
      empty: filtered ? noMatch(HOME) : {title: 'No exchange yet', text: 'An exchange starts from the sale’s receipt.', lead: 'move'}})));
}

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
    found = card('Sale found', facts([['Sale', `${esc(sale.id)} · receipt ${esc(sale.receipt)}`], ['Date', `${esc(when(sale))} · ${noun(daysSince(sale), 'day', 'days')} ago`], ['Total', money(sale.total)], ['Paid', esc(METHOD_LABEL[methodOf(sale)])],
      ['Status', statusChip(S, sale)], ['Units still returnable', String(left)]]));
    note = !inWin ? notice({title: 'Outside the return window', text: `Returns are accepted within ${RETURN_DAYS} days of the sale.`, tone: 'warning'}) : left === 0 ? notice({title: 'Everything on this sale has been returned', tone: 'warning'}) : '';
  }
  return pageHead({back: BACK, title: 'New return', lead: 'Find the sale by its receipt.'}) + note + `<div class="stack">${card('Receipt', `<div class="form-grid">${field}</div>`)}${found}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: HOME})}${button({label: 'Continue', variant: 'primary', route: 'f45.ret-form', query: {sale: sale ? sale.id : ''}, disabled: !ok, title: ok ? '' : sale ? 'Nothing on this sale can be returned' : 'Find the sale first'})}</div>`;
}

// ---------- the return form ----------
function formState(ctx, params) {
  const S = ctx.S;
  const sale = saleOf(S, params.get('sale') || '');
  if (!sale) return {sale: null};
  const lines = sale.lines.map(l => {
    const txt = (params.get('q_' + l.product) || '').trim();
    return {product: l.product, name: l.name, txt, qty: txt === '' ? 0 : /^\d+$/.test(txt) ? Number(txt) : NaN, condition: CONDITIONS.some(c => c.value === params.get('c_' + l.product)) ? params.get('c_' + l.product) : 'resell'};
  });
  const reason = params.get('reason') || '';
  // The rules of the sale first (units, reason, register); then the right to refund: a person who cannot record this refund can ask for approval instead.
  const e = returnProblems(S, sale, lines, reason, null);
  const chosen = lines.filter(l => l.qty > 0 && !e[l.product]);
  const amount = chosen.length ? refundFor(S, sale, chosen) : 0;
  const sp = refundSplit(S, sale, amount, serviceBackFor(S, sale, amount));
  const right = !Object.keys(e).length && amount ? refundRightProblem(by(), amount) : '';
  const ask = !!right && !/not allowed/.test(right);
  if (right && !ask) e.general = right;
  const waiting = loadTeam().requests.find(r => r.type === 'refund' && refundPlace(r) === HERE && r.sale === sale.id && r.status === 'pending') || null;
  return {sale, lines, reason, e, chosen, amount, sp, right, ask, waiting, ok: !Object.keys(e).length && !right, askOk: ask && !Object.keys(e).length && !waiting, show: params.get('check') === '1' || lines.some(l => l.txt !== '') || reason !== ''};
}
const noSale = () => missingPage({back: BACK, title: 'Sale not found', text: 'A return starts from the sale it came from.'});
function formPage(ctx, params) {
  const st = formState(ctx, params);
  if (!st.sale) return noSale();
  const S = ctx.S, sale = st.sale;
  const head = pageHead({back: BACK, title: `Return from ${sale.receipt}`, lead: `${sale.id} · ${showDate(sale.date)} · paid ${METHOD_LABEL[methodOf(sale)].toLowerCase()}`});
  if (!withinWindow(sale)) return head + notice({title: 'Outside the return window', text: `Returns are accepted within ${RETURN_DAYS} days of the sale.`, tone: 'warning'});
  const cards = st.lines.map(l => {
    const left = returnableOf(S, sale, l.product), sold = sale.lines.find(x => x.product === l.product), back = returnedOf(S, sale, l.product);
    const qty = editable(formField({id: 'f-q-' + l.product, label: `Units to return (up to ${left})`, value: l.txt, error: st.show ? st.e[l.product] || '' : ''}), 'f-q-' + l.product, 'q_' + l.product);
    const cond = `<div class="form-field"><p class="field-label">Condition of the units</p>${dropdown({id: 'c-' + l.product, label: 'Condition', param: 'c_' + l.product, value: l.condition, options: CONDITIONS, fullWidth: true})}</div>`;
    return card(l.name, `<p class="card-text">${sold.qty} sold at ${money(sold.price)}${back ? ` · ${back} returned` : ''}${left ? '' : ' · nothing left to return'}</p>` + (left ? `<div class="form-grid">${qty}${cond}</div>` : ''));
  }).join('');
  const reason = `<div class="form-field${st.show && st.e.reason ? ' has-error' : ''}"><p class="field-label">Reason for the return (required)</p>${dropdown({id: 'reason', label: 'Reason', param: 'reason', value: st.reason, placeholder: 'Choose a reason', fullWidth: true, options: RETURN_REASONS.map(r => ({value: r, label: r}))})}${st.show && st.e.reason ? `<p class="field-error">${esc(st.e.reason)}</p>` : ''}</div>`;
  const back = st.chosen.filter(l => l.condition === 'resell').reduce((n, l) => n + l.qty, 0);
  const sum = v => (st.amount ? money(v) : '—');
  const summary = totals([['Back to the card', sum(st.sp.card)], ['Cash from the register', sum(st.sp.cash)], ...(st.sp.points ? [['Back as loyalty points', money(st.sp.points)]] : []), ['Units back on the shelf', st.amount ? String(back) : '—'], ...(st.sp.service ? [['Service fee given back', money(st.sp.service)]] : []), ['Refund including tax', sum(st.amount + st.sp.service), 'total']]) +
    (st.show && st.e.general ? `<p class="field-error">${esc(st.e.general)}</p>` : '');
  const askNote = st.waiting ? notice({title: `Approval ${st.waiting.id} is waiting`, text: 'A refund for this sale was already sent for approval. It can be decided in Team requests.', tone: 'warning'})
    : st.ask ? notice({title: 'This refund needs approval', text: `${st.right} Send it for approval and a person who can decide refunds will record it.`, tone: 'info'}) : '';
  const keep = Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'v', 'check'].includes(k)));
  return head + askNote + `<div class="stack">${cards}${card('Reason', `<div class="form-grid">${reason}</div>`)}${card('Refund', summary)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: 'f42.sale-view', query: {sale: sale.id}})}${st.ask || st.waiting ? button({label: 'Ask for approval', variant: 'primary', route: 'f45.ret-asking', query: {...keep, v: String(loadTeam().seq.req), run: '1'}, disabled: !st.askOk, title: st.askOk ? '' : st.waiting ? 'An approval is already waiting' : st.e.general || 'Complete the highlighted fields'})
      : button({label: 'Refund customer', variant: 'primary', route: 'f45.ret-saving', query: {...keep, v: String(S.returns.length), run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.e.general || 'Complete the highlighted fields'})}</div>`;
}

// ---------- one return ----------
function viewPage(ctx, params) {
  const S = ctx.S;
  const r = returnOf(S, params.get('ret') || '');
  if (!r) return missingPage({back: BACK, title: 'Return not found', text: 'Open it from Returns.'});
  const head = recordHead({back: BACK, title: r.id, state: ['neutral', 'Refunded'], line: `${when(r)} · ${r.by}`,
    menuHtml: moreMenu('page-more', 'Return actions', [{label: 'View the sale', icon: 'receipt', route: 'f42.sale-view', query: {sale: r.sale}}, {label: 'Print this page', icon: 'printer', print: true}])});
  const about = part('return', 'Return', 'Which sale, and why.', factsPanel([
    ['Sale', textLink(`${r.sale} · ${r.receipt}`, 'f42.sale-view', {sale: r.sale}), 'html'], ['Reason', r.reason], ['Recorded by', r.by],
    ['Asked by', r.requestedBy ? `${esc(r.requestedBy)} · ${textLink(r.request, 'f63.request-view', {r: r.request})}` : '', 'html'],
    ['Register session', r.session || '']]));
  const units = wide('units', 'Units', 'What came back.', pagedTable({label: 'Returned units', totalled: true, page: params.get('page'), noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.6fr)'], ['Price', 'minmax(0,0.9fr)'], ['Condition', 'minmax(0,1.1fr)'], ['Back on the shelf', 'minmax(0,1fr)']],
    rows: r.lines.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, sub: l.product}), numCell(String(l.qty)), numCell(money(l.price)), textCell(conditionWord(l.condition)), numCell(String(l.back))]}))}) +
    totals([['Back to the card', money(r.cardRefund)], ['Cash from the register', money(r.cashRefund || 0)], ...(r.pointsRefund ? [['Back as loyalty points', `${money(r.pointsRefund)} · ${r.pointsBack} points`]] : []), ...(r.service ? [['Service fee given back', money(r.service)]] : []), ['Refund including tax', money(r.amount + (r.service || 0)), 'total']]));
  return recordPage(head, about, units);
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    const S = ctx.S;
    let html = '', toastText = '';
    switch (route) {
      case 'f45.ret-saving': {
        const st = formState(ctx, params);
        if (!st.sale) { goTo('f45.ret-find', {}); return; }
        if (!st.ok || params.get('run') !== '1' || params.get('v') !== String(S.returns.length)) { goTo('f45.ret-form', {...Object.fromEntries([...params].filter(([k]) => k !== 'state' && k !== 'run')), sale: st.sale.id, check: '1'}); return; }
        // The same saved address opened again must not record the return twice: the sale's returnable units changed, so it no longer passes.
        const r = createReturn(S, ctx.demo, st.sale, {lines: st.lines, reason: st.reason}, by());
        goTo(r.ret ? 'f45.ret-view' : 'f45.ret-form', r.ret ? {ret: r.ret.id, saved: 'done'} : {sale: st.sale.id, check: '1'});
        return;
      }
      case 'f45.ret-asking': {
        const st = formState(ctx, params);
        if (!st.sale) { goTo('f45.ret-find', {}); return; }
        const T = loadTeam();
        if (!st.askOk || params.get('run') !== '1' || params.get('v') !== String(T.seq.req)) { goTo('f45.ret-form', {...Object.fromEntries([...params].filter(([k]) => k !== 'state' && k !== 'run')), sale: st.sale.id, check: '1'}); return; }
        const r = requestRefund(T, {sale: st.sale.id, receipt: st.sale.receipt, lines: st.chosen, reason: st.reason, amount: st.amount}, by());
        goTo(r.request ? HOME : 'f45.ret-form', r.request ? {saved: 'asked', rq: r.request.id} : {sale: st.sale.id, check: '1'});
        return;
      }
      case 'f45.ret-find': html = findPage(ctx, params); break;
      case 'f45.ret-form': html = formPage(ctx, params); break;
      case 'f45.ret-view': html = viewPage(ctx, params); toastText = params.get('saved') === 'done' ? 'Return recorded and customer refunded' : ''; break;
      default: html = listPage(ctx, params); toastText = params.get('saved') === 'asked' ? `Approval ${params.get('rq') || ''} sent` : '';
    }
    showMain(html);
    setToast(toastText);
    ready();
  });
}

mount({defaultRoute: HOME, render});
