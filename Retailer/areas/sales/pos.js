// Checkout and register sessions: flows 44 and 46 (owner, 25 Nov 2026; design system 27 Nov). Store-driven journey: a sale needs an open
// register session; the cashier builds the basket from the catalog (the price is the price in force, the units are limited by the saleable
// stock), takes payment (cash with change, card, or both), and the paid sale is numbered by the system, takes its units from the batches that
// expire first, puts its cash into the session and appears in Sales history. Closing the register counts the cash against what the session
// should hold.
import {setParams} from '../../components/app.js';
import {mount} from '../../components/app.js';
import {esc, button, dropdown, formField, notice, emptyBlock} from '../../components/ui.js';
import {balanceOf, usableOn, valueOf} from '../../components/loyalty-data.js';
import {loyaltyRule} from '../../components/settings-data.js';
import {openDialogById} from '../../components/interactions.js';
import {pageHead, moreMenu, nameCell, ask, wide, totals, facts} from '../../components/retail-parts.js';
import {loadCtx, buildFrame, salesList, missingPage, productCell, pagedTable, textCell, numCell, statusCell, menuCell, actCell, recordPage, subOf, card, editable, setToast, showMain, ready, goTo} from './pos-frame.js';
import {lineAmountOf, taxLabelOf, refreshOffers, saveSales, CURRENT_USER, showDate, money, plain, MONEY, WHOLE, totalsOf, unitsOf, registerOf, sessionOf, openSessionOf, openSessions, openableRegisters,
  expectedCash, cashTaken, deviceOf, registerState, REG_STATE_LABEL, staffList, customerOf, setBasketCustomer, maskPhone, salesOfSession, basketsOfSession, closeProblem, openSession, closeSession, savedCount, saveCount, basketOf, newBasket, addLine, removeLine, cancelBasket, saleableUnits, leftToAdd,
  inBasket, payOf, completeSale, cents} from '../../components/sales-data.js';
import {cashRows} from './handin-table.js';
import {sees} from '../../components/access.js';
const seesExpected = ses => sees('expectedCash') && ses.openedBy !== CURRENT_USER.name; // never the person counting (plan, Q4)

const HOME = 'f44.pos-home';
const TOASTS = {opened: 'Register opened', closed: 'Register closed', review: 'Register closed. The cash difference waits for a manager review', cancelled: 'Sale cancelled', added: 'Product added to the sale'};
const noun = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const by = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});
const when = (date, time) => `${showDate(date)}, ${time}`;
const TONE = {open: 'success', ready: 'success', setup: 'warning', offline: 'warning', archived: 'neutral'};
const CHECKOUT = {label: 'Checkout', route: HOME};

// ---------- the Checkout tab: the sales still being rung up, then the registers ----------
function homePage(ctx, params) {
  const S = ctx.S;
  const open = wide('open', 'Open sales', 'Not paid yet.', pagedTable({label: 'Open sales', page: params.get('op'), param: 'op', noun: ['open sale', 'open sales'],
    cols: [['Sale', 'minmax(0,1.5fr)'], ['Register', 'minmax(0,1.3fr)'], ['Units', 'minmax(0,0.7fr)'], ['Total', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']],
    rows: S.baskets.map(b => {
      refreshOffers(ctx.demo, b);
      return {cells: [nameCell({title: b.id, sub: b.by, route: 'f44.pos-basket', query: {sale: b.id}}), textCell(registerOf(S, b.register).name), numCell(String(unitsOf(b.lines))), numCell(money(totalsOf(b.lines).total)),
        actCell({label: 'Continue', route: 'f44.pos-basket', query: {sale: b.id}, aria: `Continue sale ${b.id}`})]};
    }),
    empty: {title: 'No sale is open', text: openSessions(S).length ? 'Start one with New sale.' : 'Open a register to start selling.', lead: 'till'}}));
  const registers = wide('tills', 'Registers', '', pagedTable({label: 'Registers', page: params.get('page'), noun: ['register', 'registers'],
    cols: [['Register', 'minmax(0,1.5fr)'], ['Device', 'minmax(0,1fr)'], ['In use by', 'minmax(0,1.4fr)'], ...(sees('expectedCash') ? [['Cash expected', 'minmax(0,1fr)']] : []), ['Status', 'minmax(0,0.9fr)'], ['Action', 'var(--rt-control)']],
    rows: S.registers.filter(r => r.status !== 'archived').map(r => {
      const ses = openSessionOf(S, r.id), k = registerState(S, r);
      return {cells: [nameCell({title: r.name, sub: r.id, route: 'f43.register-detail', query: {reg: r.id}}), textCell(r.device || 'Not linked'),
        textCell(ses ? ses.openedBy : 'Nobody', ses ? `${ses.id} since ${when(ses.openedOn, ses.openedAt)}` : ''), ...(sees('expectedCash') ? [numCell(!ses ? '—' : seesExpected(ses) ? money(expectedCash(S, ses)) : 'After counting')] : []), statusCell([TONE[k], REG_STATE_LABEL[k]]),
        menuCell(`till-${r.id}`, `Actions for ${r.name}`, [
          k === 'open' ? {label: 'New sale', icon: 'plus', route: 'f44.pos-start', query: {reg: r.id}} : null,
          ses ? {label: 'Close the session', icon: 'check', route: 'f46.session-close', query: {session: ses.id}} : null,
          k === 'ready' ? {label: 'Open the register', icon: 'till', route: 'f46.session-open', query: {reg: r.id}} : null,
          {label: 'Edit register', icon: 'pencil', route: 'f43.register-form', query: {reg: r.id}},
        ])]};
    }),
    empty: {title: 'No register yet', text: 'Add one under Registers.', lead: 'till'}}));
  return salesList(ctx, 'checkout', open + registers);
}

// ---------- the basket ----------
function basketState(ctx, params) {
  const b = basketOf(ctx.S, params.get('sale'));
  if (!b) return {b: null};
  const prod = params.get('prod') || '';
  const qty = params.has('qty') ? params.get('qty') : prod ? '1' : '';
  const p = prod ? ctx.products.find(x => x.code === prod) : null;
  let err = '';
  if (p) {
    if (!WHOLE.test(qty.trim())) err = 'Enter a whole number of units, at least 1.';
    else {
      const left = leftToAdd(ctx.demo, b, p.code);
      if (Number(qty) > left) err = left ? `Only ${left} more ${left === 1 ? 'unit' : 'units'} can be added: ${saleableUnits(ctx.demo, p.code)} saleable, ${inBasket(b, p.code)} already in this sale.` : `${p.name} has no saleable stock left for this sale.`;
    }
  }
  return {b, prod, qty, p, err, ok: !!p && !err};
}
const goneSale = () => missingPage({back: CHECKOUT, title: 'Sale not found', text: 'It was paid or cancelled. Start a new sale from Checkout.'});
function basketPage(ctx, params) {
  const st = basketState(ctx, params);
  const b = st.b;
  if (!b) return goneSale();
  const session = sessionOf(ctx.S, b.session);
  refreshOffers(ctx.demo, b);
  const t = totalsOf(b.lines);
  const head = pageHead({back: CHECKOUT, title: `Sale ${b.id}`, lead: `${registerOf(ctx.S, b.register).name} · session ${session.id} · ${b.by}`,
    mainHtml: button({label: 'Take payment', variant: 'primary', route: 'f44.pos-pay', query: {sale: b.id}, disabled: !b.lines.length, title: b.lines.length ? '' : 'Add a product first', lead: 'card'}),
    menuHtml: moreMenu('page-more', 'Sale actions', [{label: 'Cancel sale', icon: 'trash', route: 'f44.pos-cancel', query: {sale: b.id}, danger: true}])});
  const options = ctx.products.filter(p => !p.archived).map(p => ({value: p.code, label: `${p.name} · ${money(cents(p.price))} · ${saleableUnits(ctx.demo, p.code)} saleable`, disabled: saleableUnits(ctx.demo, p.code) === 0}));
  const pick = `<div class="form-field"><p class="field-label">Product</p>${dropdown({id: 'prod', label: 'Product', options, value: st.prod, param: 'prod', placeholder: 'Choose a product', search: true, searchLabel: 'Search product', searchPlaceholder: 'Search name or code', fullWidth: true})}</div>`;
  till = {b, products: ctx.products, demo: ctx.demo};
  const miss = params.get('scan') || '', hit = miss && ctx.products.find(x => !x.archived && x.barcode === miss);
  const scan = formField({id: 'f-scan', label: 'Scan a barcode', value: miss, error: !miss ? '' : hit ? `${hit.name} has no saleable stock left for this sale.` : 'No product has this barcode.', helper: miss ? '' : 'Scan, or type it and press Enter.'}).replace('<input ', '<input data-till-scan ') +
    (miss && !hit ? button({label: 'Add this product', route: 'f13.add-a-product', query: {barcode: miss}, lead: 'plus'}) : '');
  const qtyField = editable(formField({id: 'f-qty', label: 'Quantity (units)', value: st.qty, error: st.p ? st.err : '', helper: st.p && !st.err ? `${leftToAdd(ctx.demo, b, st.p.code)} more can be added` : ''}), 'f-qty', 'qty');
  const cust = `<div class="form-field"><p class="field-label">Customer (optional)</p>${dropdown({id: 'cust', label: 'Customer', param: 'cust', value: b.customer || 'none', options: [{value: 'none', label: 'No customer'}, ...ctx.S.customers.map(c => ({value: c.id, label: `${c.name} · ${maskPhone(c.phone)}`}))], search: true, searchLabel: 'Search customer', searchPlaceholder: 'Search name or phone', fullWidth: true})}<p class="field-help">${esc(b.customer && memberOf(ctx, b) ? `${balanceOf(memberOf(ctx, b))} points. Linked to their record when paid.` : 'Linked to their record when paid.')}</p></div>`;
  const form = `<div class="stack">${card('Add a product', `<div class="form-grid"><div class="form-field is-wide">${scan}</div>${pick}${qtyField}</div>`)}${card('Customer', `<div class="form-grid">${cust}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Add to sale', variant: 'secondary', route: 'f44.pos-adding', query: {sale: b.id, prod: st.prod, qty: st.qty, v: String(b.ops || 0), run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.p ? 'Fix the quantity' : 'Choose a product'})}</div>`;
  const lines = wide('lines', 'In this sale', '', pagedTable({label: 'Sale lines', totalled: true, page: params.get('lp'), param: 'lp', noun: ['product', 'products'],
    cols: [['Product', 'minmax(0,2.2fr)'], ['Units', 'minmax(0,0.6fr)'], ['Price', 'minmax(0,0.9fr)'], ['Total', 'minmax(0,1fr)'], ['Action', 'var(--size-160)']],
    rows: b.lines.map(l => ({cells: [productCell(ctx, {product: l.product, name: l.name, sub: `${leftToAdd(ctx.demo, b, l.product)} more saleable`}), numCell(String(l.qty)), numCell(money(l.price)), numCell(money(lineAmountOf(l)), l.off ? `Offer −${money(l.off)}` : ''),
      actCell({label: 'Remove', route: 'f44.pos-removing', query: {sale: b.id, prod: l.product}, aria: `Remove ${l.name}`})]})),
    empty: {title: 'No product yet', text: 'Add a product to take payment.', lead: 'cart'}}) +
    (b.lines.length ? totals([['Subtotal before tax', money(t.subtotal)], [taxLabelOf(b.lines), money(t.tax)], ['Customer total', money(t.total), 'total']]) : ''));
  return recordPage(head, `<div>${form}</div>`, lines);
}
const cancelDialog = b => ask({id: 'cancel', title: `Cancel sale ${b.id}?`, text: `It has ${noun(unitsOf(b.lines), 'unit', 'units')} and no payment. No stock is taken and nothing is recorded.`,
  no: {label: 'Keep sale', route: 'f44.pos-basket', query: {sale: b.id}}, yes: {label: 'Cancel sale', route: 'f44.pos-cancelled', query: {sale: b.id}}, danger: true});

// ---------- payment ----------
const memberOf = (ctx, b) => ctx.S.customers.find(c => c.id === b.customer) || null;
function payState(ctx, params) {
  const b = basketOf(ctx.S, params.get('sale'));
  if (!b || !b.lines.length) return {b: null};
  refreshOffers(ctx.demo, b);
  const t = totalsOf(b.lines);
  const method = ['cash', 'card', 'split'].includes(params.get('method')) ? params.get('method') : 'cash';
  // Loyalty points of the customer on the sale: whole steps, never more than the total.
  const member = memberOf(ctx, b), most = member ? usableOn(member, t.total) : 0, step = loyaltyRule().chunk;
  const pts = Math.min(most, Math.floor((Number(params.get('pts')) || 0) / step) * step);
  const off = pts ? valueOf(pts) : 0, due = t.total - off;
  const v = {method, tendered: params.get('tendered') || '', card: params.get('card') || '', pts};
  const p = due > 0 ? payOf(due, v) : {ok: true, change: 0, payments: []};
  return {b, t, v, p, member, most, step, pts, off, due};
}
function payPage(ctx, params) {
  const st = payState(ctx, params);
  if (!st.b) return basketPage(ctx, params);
  const {b, t, v, p, member, most, step, pts, off, due} = st;
  const back = {label: `Sale ${b.id}`, route: 'f44.pos-basket', query: {sale: b.id}};
  const touched = params.get('check') === '1' || v.tendered !== '' || v.card !== '';
  const method = dropdown({id: 'method', label: 'Payment method', param: 'method', value: v.method, options: [{value: 'cash', label: 'Cash'}, {value: 'card', label: 'Card terminal'}, {value: 'split', label: 'Card and cash'}], fullWidth: true});
  const cashDue = v.method === 'split' && MONEY.test(v.card) && cents(v.card) > 0 && cents(v.card) < due ? due - cents(v.card) : due;
  const points = !member ? '' : `<div class="form-field"><p class="field-label">Loyalty points</p>${dropdown({id: 'pts', label: 'Loyalty points', param: 'pts', value: String(pts), fullWidth: true, options: [{value: '0', label: 'Do not use points'},
    ...Array.from({length: most / step}, (_, i) => (i + 1) * step).map(n => ({value: String(n), label: `Use ${n} points · ${money(valueOf(n))} off`}))]})}<p class="field-help">${esc(`${member.name} has ${balanceOf(member)} points.${most ? '' : ` ${step} are needed to use them.`}`)}</p></div>`;
  const tendered = editable(formField({id: 'f-tend', label: `Cash handed over (SAR${v.method === 'split' ? `, for ${plain(cashDue)}` : ''})`, value: v.tendered, error: v.method !== 'card' && touched && v.tendered !== '' && !p.ok && !(v.method === 'split' && p.error && /card/i.test(p.error)) ? p.error || '' : ''}), 'f-tend', 'tendered');
  const cardAmt = editable(formField({id: 'f-card', label: 'Paid by card (SAR)', value: v.card, error: v.card !== '' && p.error && /card/i.test(p.error) ? p.error : ''}), 'f-card', 'card');
  const fields = v.method === 'card' ? `<p class="card-text span-all">The customer pays ${money(due)} on the card terminal. Complete the sale when the terminal approves.</p>`
    : v.method === 'split' ? cardAmt + tendered : tendered;
  const exact = v.method === 'cash' ? `<div class="btn-row"><button class="btn btn-secondary" type="button" data-set="tendered=${plain(due)}">Exact amount</button></div>` : '';
  const summary = totals([...(v.method !== 'card' ? [['Change due', p.ok ? money(p.change) : 'Not worked out yet']] : []), ...(off ? [['Sale total', money(t.total)], ['Loyalty points', `−${money(off)}`], ['To pay', money(due), 'total']] : [['Customer total', money(t.total), 'total']])]);
  return pageHead({back, title: 'Take payment', lead: `${registerOf(ctx.S, b.register).name} · ${b.id}`}) +
    `<div class="stack">${card('Payment', `<div class="form-grid"><div class="form-field"><p class="field-label">Payment method</p>${method}</div>${points}${due > 0 ? fields : '<p class="card-text span-all">The points pay the whole sale.</p>'}</div>`, exact)}${card('Summary', summary)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: back.route, query: back.query})}${button({label: 'Complete sale', variant: 'primary', route: 'f44.pos-paying', query: {sale: b.id, pts: String(pts), method: v.method, tendered: v.tendered, card: v.card, run: '1'}, disabled: !p.ok, title: p.ok ? '' : p.error || 'Enter the payment'})}</div>`;
}

// ---------- opening and closing a register ----------
function openState(ctx, params) {
  const list = openableRegisters(ctx.S);
  const reg = params.has('reg') ? params.get('reg') : list.length === 1 ? list[0].id : '';
  const cash = params.get('cash') || '';
  const who = staffList().some(x => x.name === params.get('who')) ? params.get('who') : CURRENT_USER.name;
  const show = params.get('check') === '1' || cash !== '';
  const e = {};
  if (!list.some(r => r.id === reg)) e.reg = 'Choose a register.';
  if (!MONEY.test(cash)) e.cash = cash ? 'Enter the cash as an amount, such as 100.00.' : 'Count the cash in the drawer and enter it.';
  return {list, reg, cash, who, e, ok: !Object.keys(e).length, show};
}
function openPage(ctx, params) {
  const s = openState(ctx, params);
  if (!s.list.length) return recordPage(pageHead({back: CHECKOUT, title: 'Open register'}), emptyBlock({title: 'No register can be opened', text: 'Each one with a device is already open, or has no device yet.', action: button({label: 'Back to checkout', variant: 'secondary', route: HOME}), lead: 'till'}));
  const reg = `<div class="form-field${s.e.reg && s.show ? ' has-error' : ''}"><p class="field-label">Register (required)</p>${dropdown({id: 'reg', label: 'Register (required)', param: 'reg', value: s.reg, placeholder: 'Choose a register', fullWidth: true, options: s.list.map(r => ({value: r.id, label: `${r.name} · ${r.device}`}))})}${s.e.reg && s.show ? `<p class="field-error">${esc(s.e.reg)}</p>` : ''}</div>`;
  const cash = editable(formField({id: 'f-open', label: 'Opening cash counted (SAR, required)', value: s.cash, helper: s.e.cash && !s.show ? '' : 'The cash in the drawer now', error: s.show ? s.e.cash || '' : ''}), 'f-open', 'cash');
  const cashier = `<div class="form-field"><p class="field-label">Cashier</p>${dropdown({id: 'who', label: 'Cashier', param: 'who', value: s.who, fullWidth: true, options: staffList().map(x => ({value: x.name, label: `${x.name} · ${x.role}`}))})}<p class="field-help">The person who runs this register</p></div>`;
  return pageHead({back: CHECKOUT, title: 'Open register', lead: subOf(ctx)}) +
    `<div class="stack">${card('Opening count', `<p class="card-text">Another manager reviews a cashier’s cash differences.</p><div class="form-grid">${reg}${cashier}${cash}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: HOME})}${button({label: 'Open register', variant: 'primary', route: 'f46.session-opening', query: {reg: s.reg, cash: s.cash, who: s.who, run: '1'}, disabled: !s.ok, title: s.ok ? '' : 'Complete the highlighted fields'})}</div>`;
}
function closeState(ctx, params) {
  const ses = sessionOf(ctx.S, params.get('session'));
  if (!ses || ses.status !== 'open') return {ses: null};
  const saved = savedCount(ctx.S, ses);
  const counted = saved ? (saved.counted / 100).toFixed(2) : params.get('counted') || '';
  const reason = params.get('reason') || '';
  const expected = expectedCash(ctx.S, ses);
  const diff = MONEY.test(counted) ? cents(counted) - expected : null;
  const problem = closeProblem(ctx.S, ses, counted, reason);
  return {ses, saved, counted, reason, expected, diff, problem, ok: !problem};
}
function closePage(ctx, params) {
  const s = closeState(ctx, params);
  if (!s.ses) return homePage(ctx, params);
  const S = ctx.S, ses = s.ses;
  const sales = salesOfSession(S, ses);
  const baskets = basketsOfSession(S, ses);
  // Until the count is saved, nothing on this page says what the drawer should hold.
  const about = facts([['Opened', `${esc(when(ses.openedOn, ses.openedAt))} · ${esc(ses.openedBy)}`], ['Sales', `${noun(sales.length, 'sale', 'sales')} · card payments are not cash`]]);
  const expected = totals([['Opening cash', money(ses.opening)], ...cashRows(S, ses, cashTaken(S, ses)), ['Counted', money(s.saved ? s.saved.counted : 0)], ['Cash expected', money(s.expected), 'total']]);
  const block = baskets.length ? notice({title: `${noun(baskets.length, 'sale is', 'sales are')} still open`, text: 'Finish or cancel them before the register is closed.', tone: 'warning', action: button({label: 'View open sales', variant: 'secondary', route: HOME})}) : '';
  const counted = s.saved ? formField({id: 'f-cnt', label: 'Closing cash counted (SAR)', value: s.counted, readonly: true, helper: `Saved at ${s.saved.at} by ${s.saved.by}. It cannot be changed.`})
    : editable(formField({id: 'f-cnt', label: 'Closing cash counted (SAR, required)', value: s.counted, helper: 'Count the drawer. What it should hold shows after you save the count.', error: s.counted !== '' && !MONEY.test(s.counted) ? 'Enter the cash as an amount, such as 111.50.' : ''}), 'f-cnt', 'counted');
  const diffLine = !s.saved ? '' : s.diff === 0 ? `<p class="field-help span-all">The count matches the expected cash.</p>` : `<p class="field-help span-all"><strong>${s.diff > 0 ? 'Over' : 'Short'} by ${money(Math.abs(s.diff))}.</strong> Say why; a manager reviews the difference.</p>`;
  const reason = s.saved && s.diff !== 0 ? `<div class="span-all">${editable(formField({id: 'f-why', label: 'Reason for the difference (required)', value: s.reason, error: params.get('check') === '1' && !s.reason.trim() ? 'Say why the count differs.' : ''}), 'f-why', 'reason')}</div>` : '';
  return pageHead({back: CHECKOUT, title: 'Close register', lead: `${registerOf(S, ses.register).name} · ${ses.id}`}) + block +
    `<div class="stack">${card('Session', about)}${card('Closing count', `<div class="form-grid">${counted}${diffLine}${reason}</div>`)}${s.saved ? card('Compared with the till', expected) : ''}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: HOME})}${s.saved ? button({label: 'Close register', variant: 'primary', route: 'f46.session-closing', query: {session: ses.id, reason: s.reason, run: '1'}, disabled: !s.ok, title: s.ok ? '' : s.problem})
      : button({label: 'Save count', variant: 'primary', route: 'f46.session-closing', query: {session: ses.id, counted: s.counted, run: '1'}, disabled: baskets.length > 0 || !MONEY.test(s.counted), title: baskets.length ? 'Finish or cancel the open sales first' : MONEY.test(s.counted) ? '' : 'Enter the counted cash'})}</div>`;
}

// A barcode scanner types the code and Enter where the cursor is: the product goes into the sale.
let till = null;
document.addEventListener('keydown', e => {
  const input = e.key === 'Enter' && e.target.closest?.('[data-till-scan]');
  if (!input || !till) return;
  e.preventDefault();
  const code = input.value.trim(), p = till.products.find(x => !x.archived && x.barcode === code);
  if (!code) return;
  if (p && leftToAdd(till.demo, till.b, p.code) > 0) goTo('f44.pos-adding', {sale: till.b.id, prod: p.code, qty: '1', v: String(till.b.ops || 0), run: '1'});
  else setParams({scan: code}, {replace: true});
});
function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    const S = ctx.S;
    const sale = params.get('sale') || '';
    const b = basketOf(S, sale);
    let html = '', toastText = '', dialogId = '';
    switch (route) {
      case 'f44.pos-start': {
        // The same address opened again must not start a second sale.
        const last = S.lastStart;
        if (last && last.reg === params.get('reg') && basketOf(S, last.id) && !basketOf(S, last.id).lines.length) { goTo('f44.pos-basket', {sale: last.id}); return; }
        const r = newBasket(S, params.get('reg') || '', by());
        if (r.basket) { S.lastStart = {reg: r.basket.register, id: r.basket.id}; saveSales(S); goTo('f44.pos-basket', {sale: r.basket.id}); } else goTo(HOME, {});
        return;
      }
      case 'f44.pos-adding': {
        const st = basketState(ctx, params);
        if (st.b && st.ok && params.get('run') === '1') {
          // The address carries the basket's edit count, so the same address opened again (Back) adds nothing twice.
          if (params.get('v') === String(st.b.ops || 0)) { st.b.ops = (st.b.ops || 0) + 1; addLine(S, ctx.demo, st.b, {code: st.p.code, name: st.p.name, unit: st.p.unit, price: cents(st.p.price)}, st.qty); }
        }
        goTo('f44.pos-basket', {sale});
        return;
      }
      case 'f44.pos-removing': if (b) removeLine(S, b, params.get('prod') || ''); goTo('f44.pos-basket', {sale}); return;
      case 'f44.pos-cancelled': if (b) cancelBasket(S, b); goTo(HOME, {saved: 'cancelled'}); return;
      case 'f44.pos-paying': {
        const st = payState(ctx, params);
        if (!st.b || !st.p.ok || params.get('run') !== '1') { goTo('f44.pos-pay', {sale, method: params.get('method') || '', tendered: params.get('tendered') || '', card: params.get('card') || '', check: '1'}); return; }
        const r = completeSale(S, ctx.demo, st.b, st.v, by());
        if (r.sale) goTo('f42.sale-view', {sale: r.sale.id, saved: 'paid'}); else goTo('f44.pos-basket', {sale});
        return;
      }
      case 'f46.session-opening': {
        const s = openState(ctx, params);
        if (!s.ok || params.get('run') !== '1') { goTo('f46.session-open', {reg: params.get('reg') || '', cash: params.get('cash') || '', who: s.who, check: '1'}); return; }
        if (!openSessionOf(S, s.reg)) openSession(S, {register: s.reg, opening: s.cash, cashier: s.who}, by());
        goTo(HOME, {saved: 'opened'});
        return;
      }
      case 'f46.session-closing': {
        let s = closeState(ctx, params);
        // The first save keeps the count; a count that matches closes the register at once.
        if (s.ses && !s.saved && params.get('run') === '1' && saveCount(S, s.ses, s.counted, by())) {
          s = closeState(ctx, params);
          if (s.diff !== 0) { goTo('f46.session-close', {session: s.ses.id}); return; }
        }
        if (!s.ses || !s.ok || params.get('run') !== '1') { goTo(s.ses ? 'f46.session-close' : HOME, s.ses ? {session: s.ses.id, counted: params.get('counted') || '', reason: params.get('reason') || '', check: '1'} : {}); return; }
        closeSession(S, s.ses, {counted: s.counted, reason: s.reason}, by());
        goTo(HOME, {saved: s.ses.review ? 'review' : 'closed'});
        return;
      }
      case 'f44.pos-basket':
        // The customer chosen in the list is stored on the sale, then the address is cleaned.
        if (b && params.has('cust')) { const c = params.get('cust'); setBasketCustomer(S, b, c === 'none' || !customerOf(S, c) ? '' : c); goTo('f44.pos-basket', {sale}); return; }
        html = basketPage(ctx, params); break;
      case 'f44.pos-cancel': html = basketPage(ctx, params); dialogId = b ? 'cancel' : ''; if (b) html += cancelDialog(b); break;
      case 'f44.pos-pay': html = payPage(ctx, params); break;
      case 'f46.session-open': html = openPage(ctx, params); break;
      case 'f46.session-close': html = closePage(ctx, params); break;
      default: html = homePage(ctx, params); toastText = TOASTS[params.get('saved')] || '';
    }
    showMain(html);
    setToast(toastText);
    if (dialogId) openDialogById(dialogId);
    ready();
  });
}

mount({defaultRoute: HOME, render});
