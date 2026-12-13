// Cash from deliveries (roles plan section 9.3, step 13; samples system/look/ deliver-cash, receive-cash and receive-cash-locked). The Cash tab
// shows what drivers hold and what was handed in. A cashier with an open register counts a driver's cash in. The count is blind: what is owed
// shows only after the count is saved, and then the count is kept.
import {goTo} from '../../components/app.js';
import {esc, button, notice, emptyBlock, formField} from '../../components/ui.js';
import {pageHead, nameCell, figures, facts, change} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, missingPage} from '../../components/list-parts.js';
import {showDate, CURRENT_USER} from '../../components/demo-data.js';
import {loadSales, registerOf, cents, MONEY, TODAY_ISO} from '../../components/sales-data.js';
import {holders, cashOrdersOf, owedBy, ownSessionOf, receiveProblem, receiveCash, countOf, differenceText} from '../../components/delivery-ops.js';
import {acts, sees, mayOpen} from '../../components/access.js';
import {money, n1, actor, entryPart, entryForm, saveButton, say, typed} from './bits.js';

// The person who counts must not see what is owed before the count is saved (decision Q4).
export const blindCount = () => acts('delivery.cashin') && !sees('expectedCash');
const when = (day, at) => (day === TODAY_ISO ? at : `${showDate(day)}, ${at}`);

export function cashParts(ctx, params) {
  const S = ctx.S, blind = blindCount(), me = CURRENT_USER.name, q = params.get('q') || '', st = params.get('c') || 'all';
  const held = holders(S), handins = S.handins || [], today = handins.filter(h => h.on === TODAY_ISO);
  if (!held.length && !handins.length) return emptyBlock({title: 'No cash is with a driver', text: 'Cash a driver collects at the door shows here until a cashier counts it in.', lead: 'wallet'});
  const net = today.reduce((n, h) => n + h.difference, 0), differ = today.filter(h => h.difference);
  const withNow = held.reduce((n, d) => n + owedBy(S, d), 0);
  const figs = figures('Cash from deliveries', [
    blind ? {name: 'Drivers to count in', value: String(held.length), note: held.length ? 'count before the amount shows' : 'nothing held'}
      : {name: 'With drivers now', value: money(withNow), note: n1(held.length, 'driver', 'drivers')},
    {name: 'Handed in today', value: money(today.reduce((n, h) => n + h.counted, 0)), note: n1(today.reduce((n, h) => n + h.orders.length, 0), 'delivery', 'deliveries')},
    {name: 'Differences today', value: money(Math.abs(net)), ...(differ.length ? {move: change('bad', '', net < 0 ? 'Short' : net > 0 ? 'Over' : 'Short and over')} : {}), note: differ.length ? 'noted for the cash review' : 'none'},
  ]);
  const canTake = d => acts('delivery.cashin') && d !== me;
  const rows = [
    ...held.map(d => {
      const orders = cashOrdersOf(S, d), first = orders[0].delivery;
      return {text: `${d} ${orders.map(o => o.id).join(' ')}`, f: {c: 'With driver'}, cells: [
        nameCell({title: d, sub: `since ${when(first.deliveredOn, first.deliveredAt)}`}), numCell(String(orders.length)), numCell(blind ? 'Count first' : money(owedBy(S, d))), numCell('Not yet'), textCell('Not yet'), statusCell(['warning', 'With driver']),
        menuCell(`c-${d.replace(/\W+/g, '-')}`, `Actions for ${d}`, [canTake(d) ? {label: 'Receive cash', icon: 'wallet', route: 'f68.cash-receive', query: {driver: d}} : null])]};
    }),
    ...handins.map(h => ({text: `${h.driver} ${h.orders.join(' ')} ${h.id}`, f: {c: 'Handed in'}, cells: [
      nameCell({title: h.driver, sub: `${h.id} · ${when(h.on, h.at)}`}), numCell(String(h.orders.length)), numCell(money(h.owed)), numCell(money(h.counted)), textCell(h.by),
      statusCell(['success', 'Handed in'], h.owed < 0 ? 'Given back to the driver' : h.difference ? `${differenceText(h.difference)}: ${h.note}` : ''),
      menuCell(`h-${h.id}`, `Actions for ${h.id}`, [mayOpen('f43.session-view', {session: h.session}) ? {label: 'View the register session', icon: 'till', route: 'f43.session-view', query: {session: h.session}} : null])]}))];
  const bar = filterBar({q, search: 'Search driver or order', filters: [{id: 'c', label: 'Status', value: st, options: optionsOf('All statuses', ['With driver', 'Handed in'])}]});
  return figs + bar + pagedTable({label: 'Delivery cash', page: params.get('page'), noun: ['entry', 'entries'], empty: noMatch('f68.cash'),
    cols: [['Hand-in', 'minmax(0,1.5fr)'], ['Orders', 'minmax(0,0.6fr)'], ['Owed', 'minmax(0,0.9fr)'], ['Counted', 'minmax(0,0.9fr)'], ['Received by', 'minmax(0,1.2fr)'], ['Status', 'minmax(0,1fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {c: st}})});
}

// The summary beside the count: before it is saved, only what was typed and where it goes; after a count that differs, what is owed.
const summaryHtml = (counted, shown, register) => {
  const value = counted === null ? 'Not yet' : money(counted);
  const rows = shown ? [['You counted', value], ['Owed', money(shown.owed)], ['Difference', differenceText(shown.counted - shown.owed)]] : [['You counted', value], ['Goes into', register]];
  return `<h2 class="card-title">${shown ? 'Your count differs' : 'After you save'}</h2><dl>${rows.map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` +
    `<p class="entry-warn">${shown ? 'Add a note and save. The difference goes to the cash review.' : 'Count first. What is owed shows after you save.'}</p>`;
};
export function receivePage(ctx, params) {
  const S = ctx.S, driver = params.get('driver') || '', orders = cashOrdersOf(S, driver), by = actor();
  const back = {label: 'Cash', route: 'f68.cash'};
  if (!orders.length) return missingPage(back, 'No cash to receive', driver ? `${driver} holds no cash now.` : 'Choose a driver on the Cash tab.');
  const who = facts([['Driver', esc(driver)], ['Cash orders', String(orders.length)], ['Orders', esc(orders.map(o => o.id).join(', '))]]);
  const session = ownSessionOf(S, by.name), problem = receiveProblem(S, driver, by);
  const cancel = button({label: 'Cancel', variant: 'secondary', route: back.route});
  if (!session && driver !== by.name) {
    return pageHead({back, title: 'Receive driver cash', lead: 'No register is open in your name'}) +
      notice({title: 'Open a register to receive cash', text: 'Driver cash goes into the register you have open.', tone: 'warning', action: button({label: 'Open a register', variant: 'secondary', route: 'f43.registers-home'})}) +
      entryForm('cash-form', `<div class="entry-part"><h2 class="card-title">The driver</h2>${who}</div>`, cancel + saveButton('cash', 'Save the cash', true));
  }
  if (problem) return missingPage(back, 'You cannot receive this cash', problem);
  const register = registerOf(S, session.register).name, kept = countOf(S, driver, by);
  const counted = formField({id: 'counted', label: 'Cash counted', value: kept ? (kept.counted / 100).toFixed(2) : '', placeholder: '0.00', readonly: !!kept})
    .replace(/<input class="input"[^>]*>/, input => `<span class="affix"><span class="affix-pre" id="counted-unit">SAR</span>${input.replace('<input ', '<input inputmode="decimal" autocomplete="off" aria-describedby="counted-unit counted-error" ')}</span>`)
    .replace(/<\/div>$/, '<p class="field-error" id="counted-error" role="alert"></p></div>');
  const why = formField({id: 'why', label: 'Note (needed if the count differs)', placeholder: 'For example: no change at the door'}).replace(/<\/div>$/, '<p class="field-error" id="why-error" role="alert"></p></div>');
  return pageHead({back, title: 'Receive driver cash', lead: `Into ${register}, opened by ${session.openedBy}`}) +
    entryForm('cash-form', `<div class="entry-part"><h2 class="card-title">The driver</h2>${who}</div>${entryPart('Your count', counted + why)}`, cancel + saveButton('cash', 'Save the cash'),
      summaryHtml(kept ? kept.counted : null, kept, register));
}
// While the count is typed, the summary beside it follows.
export function followCount(input) {
  const dd = document.querySelector('#summary dd');
  if (dd) dd.textContent = MONEY.test(input.value.trim()) ? money(cents(input.value.trim())) : 'Not yet';
}
export function cashSave(params) {
  const S = loadSales(), driver = params.get('driver') || '';
  const r = receiveCash(S, driver, {counted: typed('counted'), note: typed('why')}, actor());
  say('counted', ''); say('why', '');
  if (r.waiting) {
    // The count is kept; the page now shows what is owed and asks for the note.
    const note = typed('why');
    window.dispatchEvent(new Event('grabt:state'));
    setTimeout(() => { const el = document.getElementById('why'); if (el) { el.value = note; say('why', 'Say why the count differs.'); el.focus(); } }, 150);
    return;
  }
  if (r.error) { say(r.field || 'counted', r.error); return; }
  goTo('f68.cash', {did: 'cash', id: r.handin.id});
}
export const cashToast = (S, id) => { const h = (S.handins || []).find(x => x.id === id); return h ? `${money(h.counted)} received from ${h.driver}${h.difference ? `, ${differenceText(h.difference)}` : ''}` : ''; };
