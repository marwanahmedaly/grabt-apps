// Customers: flow 61 (owner, 25 Nov 2026; design system 27 Nov). Store-driven journey: the directory of customers (search, filters, paging),
// a new or edited customer with the phone checked and a duplicate found by its number, marketing consent recorded with the date it was given,
// and the customer's page with the sales, orders, spend and last visit that belong to them. A customer is optional on a sale; the sale is then
// linked to the record.
import {mount} from '../../components/app.js';
import {balanceOf, nextLapse, historyOf, valueOf, earnFor, usableOn} from '../../components/loyalty-data.js';
import {loyaltyRule, saveLoyalty, loyaltyProblems} from '../../components/settings-data.js';
import {loadTeam} from '../../components/team-data.js';
import {totals} from '../../components/retail-parts.js';
import {acts} from '../../components/access.js';
import {esc, button, dropdown, formField, notice} from '../../components/ui.js';
import {pageHead, moreMenu, nameCell, part, wide, facts} from '../../components/retail-parts.js';
import {loadCtx, buildFrame, customersList, missingPage, filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, factsPanel, recordHead, recordPage, card, editable, setToast, showMain, ready, goTo} from './pos-frame.js';
import {showDate, money, customerOf, duplicateOf, customerProblems, saveCustomer, maskPhone, salesOfCustomer, ordersOfCustomer, spendOf, lastVisitOf, orderStage, possibleDuplicates, mergedInto, mergeProblem, mergeEffect, mergeCustomers, orderedOf, CURRENT_USER} from '../../components/sales-data.js';

const HOME = 'f61.customers';
const BACK = {label: 'Customers', route: HOME};
const noun = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const consent = c => (c.marketing ? `Yes · since ${showDate(c.consentOn)}` : 'No');
const gone = () => missingPage({back: BACK, title: 'Customer not found', text: 'Open it from Customers.'});

function listPage(ctx, params) {
  const S = ctx.S;
  const view = {q: params.get('q') || '', mk: params.get('mk') || 'all', buy: params.get('buy') || 'all', ord: params.get('ord') || 'all'};
  if (!S.customers.length) return customersList(ctx, 'customers', pagedTable({label: 'Customers', cols: [], rows: [], empty: {title: 'No customer yet', text: 'A sale can be linked to a customer.', action: button({label: 'New customer', variant: 'primary', route: 'f61.customer-form', lead: 'user'}), lead: 'user'}}));
  const rows = S.customers.map(c => {
    const last = lastVisitOf(S, c), open = ordersOfCustomer(S, c).some(o => o.status === 'open');
    return {text: [c.id, c.name, c.phone, maskPhone(c.phone)].join(' '), f: {mk: c.marketing ? 'yes' : 'no', buy: salesOfCustomer(S, c).length ? 'yes' : 'no', ord: open ? 'open' : 'none'}, cells: [
      nameCell({title: c.name, sub: c.id, route: 'f61.customer-detail', query: {cust: c.id}}), textCell(maskPhone(c.phone)), textCell(c.marketing ? 'Yes' : 'No'), textCell(last ? showDate(last) : '—'), numCell(money(spendOf(S, c))), numCell(String(balanceOf(c))),
      menuCell(`cust-${c.id}`, `Actions for ${c.name}`, [{label: 'New customer order', icon: 'bag', route: 'f62.order-form', query: {cust: c.id}}, {label: 'Edit customer', icon: 'pencil', route: 'f61.customer-form', query: {cust: c.id}}])]};
  });
  const bar = filterBar({q: view.q, search: 'Search name, phone or customer number', filters: [
    {id: 'mk', label: 'Marketing', value: view.mk, options: optionsOf('All marketing', [{value: 'yes', label: 'Agreed to marketing'}, {value: 'no', label: 'No marketing'}])},
    {id: 'buy', label: 'Purchases', value: view.buy, options: optionsOf('All purchases', [{value: 'yes', label: 'Has bought'}, {value: 'no', label: 'No purchase'}])},
    {id: 'ord', label: 'Orders', value: view.ord, options: optionsOf('All orders', [{value: 'open', label: 'Has an open order'}, {value: 'none', label: 'No open order'}])},
  ]});
  const add = button({label: 'New customer', variant: 'primary', route: 'f61.customer-form', lead: 'plus'});
  return customersList(ctx, 'customers', bar + pagedTable({label: 'Customers', page: params.get('page'), noun: ['customer', 'customers'], empty: noMatch(HOME),
    cols: [['Customer', 'minmax(0,1.8fr)'], ['Phone', 'minmax(0,1.1fr)'], ['Marketing', 'minmax(0,0.8fr)'], ['Last visit', 'minmax(0,1fr)'], ['Spent', 'minmax(0,1fr)'], ['Points', 'minmax(0,0.7fr)'], ['Action', 'var(--rt-control)']],
    rows: shownRows(rows, {q: view.q, picked: {mk: view.mk, buy: view.buy, ord: view.ord}})}), {main: add});
}

// ---------- the points rule: one for every branch, changed by the owner ----------
const RULE = 'f61.points';
const sar = halalas => (halalas / 100).toFixed(2);
function ruleState(params) {
  const r = loyaltyRule();
  const v = {per: params.has('per') ? params.get('per') : String(r.per), months: params.has('months') ? params.get('months') : String(r.months),
    chunk: params.has('chunk') ? params.get('chunk') : String(r.chunk), worth: params.has('worth') ? params.get('worth') : sar(r.worth)};
  return {v, e: loyaltyProblems(v)};
}
function rulePage(params) {
  const {v, e} = ruleState(params), owns = acts('settings.change'), ok = !Object.keys(e).length;
  const field = (key, label, helper) => editable(formField({id: 'f-' + key, label, value: v[key], helper: e[key] ? '' : helper, error: e[key] || '', readonly: !owns}), 'f-' + key, key);
  // An example with the numbers on the page, so the owner sees what the rule gives back.
  const example = !ok ? '' : totals([[`A sale of SAR 84.00 earns`, `${Math.floor(84 / Number(v.per))} points`], [`${v.chunk} points take off`, `SAR ${Number(v.worth).toFixed(2)}`],
    ['Given back to customers', `${(Number(v.worth) / (Number(v.chunk) * Number(v.per)) * 100).toFixed(1)}% of sales`, 'total']]);
  return pageHead({back: BACK, title: 'Loyalty points', lead: owns ? 'For every branch' : 'For every branch. Only the owner changes it.'}) +
    `<div class="stack">${card('Earning', `<div class="form-grid">${field('per', 'One point for every (SAR)', 'Counted when a sale is paid')}${field('months', 'Points last (months)', '')}</div>`)}` +
    `${card('Spending', `<div class="form-grid">${field('chunk', 'Points used at a time', '')}${field('worth', 'They take off (SAR)', 'Taken off the total at payment')}</div>`)}${example ? card('Example', example) : ''}</div>` +
    (owns ? `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: HOME})}${button({label: 'Save changes', variant: 'primary', route: 'f61.points-saving', query: {...v, run: '1'}, disabled: !ok})}</div>` : '');
}
// The customer's points: what they hold, what it is worth and how it got there.
const POINT_WORDS = {earn: 'Earned', spend: 'Used', back: 'Given back', undo: 'Taken back after a return', lapsed: 'Lapsed'};
function pointsParts(c, params) {
  const rule = loyaltyRule(), has = balanceOf(c), lapse = nextLapse(c);
  const summary = part('points', 'Loyalty points', `${rule.chunk} points take off ${money(rule.worth)}.`, factsPanel([['Balance', `${has} points`], ['Can use now', money(valueOf(has))], ['Next to lapse', lapse ? `${lapse.left} on ${showDate(lapse.until)}` : 'None']]),
    button({label: 'The rule', variant: 'ghost', compact: true, route: RULE}));
  const table = wide('point-history', 'Points history', '', pagedTable({label: 'Points history', page: params.get('pp'), param: 'pp', noun: ['entry', 'entries'],
    cols: [['What', 'minmax(0,2fr)'], ['Date', 'minmax(0,1.4fr)'], ['Points', 'minmax(0,0.8fr)']],
    rows: historyOf(c).map(x => ({cells: [textCell(POINT_WORDS[x.kind], x.ref), textCell(showDate(x.on)), numCell(x.points > 0 ? `+${x.points}` : `−${-x.points}`)]})),
    empty: {title: 'No points yet', text: 'Choose the customer on a sale to give points.', lead: 'receipt'}}));
  return [summary, table];
}

// ---------- the form: new, or edit when ?cust= is given. What is typed lives in the address; before anything is typed the record's own values show. ----------
function formState(ctx, params) {
  const S = ctx.S;
  const id = params.get('cust') || '';
  const rec = id ? customerOf(S, id) : null;
  const pick = (k, d) => (params.has(k) ? params.get(k) : d);
  const v = {name: pick('name', rec ? rec.name : ''), phone: pick('phone', rec ? rec.phone : ''), marketing: pick('mk', rec ? (rec.marketing ? 'yes' : 'no') : 'no')};
  const e = customerProblems(S, v);
  const dup = !e.phone ? duplicateOf(S, v.phone, id) : null;
  const touched = params.get('check') === '1' || params.has('name') || params.has('phone');
  return {id, rec, v, e, dup, touched, ok: !Object.keys(e).length && !dup};
}
function formPage(ctx, params) {
  const st = formState(ctx, params);
  const title = st.rec ? 'Edit customer' : 'New customer';
  if (st.id && !st.rec) return gone();
  const back = st.rec ? {label: st.rec.name, route: 'f61.customer-detail', query: {cust: st.id}} : BACK;
  const name = editable(formField({id: 'f-name', label: 'Full name (required)', value: st.v.name, error: st.touched ? st.e.name || '' : ''}), 'f-name', 'name');
  const phone = editable(formField({id: 'f-phone', label: 'Mobile phone (required)', value: st.v.phone, helper: 'For example: 0551234567', error: st.touched ? st.e.phone || '' : ''}), 'f-phone', 'phone');
  const mk = `<div class="form-field"><p class="field-label">Agrees to marketing messages</p>${dropdown({id: 'mk', label: 'Marketing', param: 'mk', value: st.v.marketing, fullWidth: true, options: [{value: 'no', label: 'No'}, {value: 'yes', label: 'Yes'}]})}<p class="field-help">${st.v.marketing === 'yes' ? (st.rec && st.rec.marketing ? `Consent given on ${esc(showDate(st.rec.consentOn))}` : 'The date is recorded when you save') : 'No marketing messages are sent'}</p></div>`;
  const dup = st.dup ? notice({title: `${st.dup.name} already has this number`, text: `${st.dup.id} · ${maskPhone(st.dup.phone)}. Open that customer instead of adding another record.`, tone: 'warning', action: button({label: 'View customer', variant: 'secondary', route: 'f61.customer-detail', query: {cust: st.dup.id}})}) : '';
  const keep = Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'check'].includes(k)));
  return pageHead({back, title}) + dup + `<div class="stack">${card('Customer', `<div class="form-grid">${name}${phone}${mk}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: back.route, query: back.query})}${button({label: 'Save customer', variant: 'primary', route: 'f61.customer-saving', query: {...keep, name: st.v.name, phone: st.v.phone, mk: st.v.marketing, run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.dup ? 'This number belongs to another customer' : 'Complete the highlighted fields'})}</div>`;
}

// ---------- merge a duplicate into this customer ----------
function mergePage(ctx, params) {
  const S = ctx.S;
  const keep = customerOf(S, params.get('cust') || '');
  if (!keep) return gone();
  const drop = customerOf(S, params.get('dup') || '');
  const suggested = possibleDuplicates(S, keep).map(x => x.id);
  const options = S.customers.filter(x => x.id !== keep.id).sort((a, b) => (suggested.includes(b.id) ? 1 : 0) - (suggested.includes(a.id) ? 1 : 0)).map(x => ({value: x.id, label: `${x.name} · ${x.id} · ${maskPhone(x.phone)}${suggested.includes(x.id) ? ' · possible duplicate' : ''}`}));
  const pick = `<div class="form-field"><p class="field-label">Duplicate to merge in (required)</p>${dropdown({id: 'dup', label: 'Duplicate to merge in', param: 'dup', value: drop ? drop.id : '', placeholder: 'Choose the duplicate', fullWidth: true, search: true, options})}</div>`;
  let compare = '', ok = false;
  if (drop) {
    const fx = mergeEffect(S, keep, drop);
    ok = !mergeProblem(S, keep, drop);
    const row = c => facts([['Customer', `${esc(c.name)} · ${esc(c.id)}`], ['Phone', esc(maskPhone(c.phone))], ['Marketing messages', esc(consent(c))], ['Sales', String(salesOfCustomer(S, c).length)], ['Orders', String(ordersOfCustomer(S, c).length)]]);
    compare = card(`Kept: ${keep.name}`, row(keep)) + card(`Merged in and removed: ${drop.name}`, row(drop)) +
      card('What happens', facts([['Moves to the kept customer', `${fx.sales} ${fx.sales === 1 ? 'sale' : 'sales'} and ${fx.orders} ${fx.orders === 1 ? 'order' : 'orders'}${fx.openOrders ? ` (${fx.openOrders} still to fulfil)` : ''}`],
        ['Phone', drop.phone === keep.phone ? 'The same number' : `${esc(maskPhone(drop.phone))} is kept as another number of ${esc(keep.name)}`], ['Marketing messages', fx.marketing ? 'Yes, both records agreed' : 'No: a customer who refused on either record is not messaged'],
        ['After the merge', `${esc(drop.id)} is no longer listed; its address shows where it went`]]));
  }
  const back = {label: keep.name, route: 'f61.customer-detail', query: {cust: keep.id}};
  return pageHead({back, title: 'Merge a duplicate', lead: `Into ${keep.name}`}) +
    `<div class="stack">${card('Choose the duplicate', `<div class="form-grid">${pick}</div>`)}${compare}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: back.route, query: back.query})}${button({label: 'Merge customers', variant: 'primary', route: 'f61.customer-merging', query: {cust: keep.id, dup: drop ? drop.id : '', v: String((S.merged || []).length), run: '1'}, disabled: !ok})}</div>`;
}

// ---------- one customer ----------
function detailPage(ctx, params) {
  const S = ctx.S;
  const c = customerOf(S, params.get('cust') || '');
  const merged = !c ? mergedInto(S, params.get('cust') || '') : null;
  if (merged) return recordPage(pageHead({back: BACK, title: `${merged.name} was merged`}), notice({title: `${merged.id} was merged into ${merged.into}`, text: `Merged by ${merged.by} on ${showDate(merged.on)}. Its sales and orders now belong to the record that was kept.`, tone: 'info', action: button({label: 'View the kept customer', variant: 'secondary', route: 'f61.customer-detail', query: {cust: merged.into}})}));
  if (!c) return gone();
  const sales = salesOfCustomer(S, c), orders = ordersOfCustomer(S, c), last = lastVisitOf(S, c);
  const head = recordHead({back: BACK, title: c.name, line: `${c.id} · customer since ${showDate(c.createdOn)}`,
    mainHtml: button({label: 'New customer order', variant: 'primary', route: 'f62.order-form', query: {cust: c.id}, lead: 'plus'}),
    menuHtml: moreMenu('page-more', 'Customer actions', [{label: 'Edit customer', icon: 'pencil', route: 'f61.customer-form', query: {cust: c.id}},
      S.customers.length > 1 ? {label: 'Merge a duplicate', icon: 'users', route: 'f61.customer-merge', query: {cust: c.id, dup: ''}} : null])});
  const dups = possibleDuplicates(S, c);
  const dup = dups.length ? notice({title: dups.length === 1 ? 'This customer may be a duplicate' : `${dups.length} customers may be duplicates`, text: dups.map(x => `${x.name} · ${x.id} · ${maskPhone(x.phone)}`).join('; ') + '. Merge them when they are the same person.', tone: 'warning',
    action: button({label: 'Review the merge', variant: 'secondary', route: 'f61.customer-merge', query: {cust: c.id, dup: dups[0].id}})}) : '';
  const profile = part('profile', 'Profile', 'How to reach them.', factsPanel([
    ['Phone', c.phone.replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3')], ['Marketing messages', consent(c)], ['Last visit', last ? showDate(last) : 'None yet'],
    ['Spent, after refunds', money(spendOf(S, c))], ['Sales', String(sales.length)], ['Owed from the old program', c.openingOwed ? money(Math.round(c.openingOwed * 100)) : '']]));
  const others = (c.altPhones || []).length || (c.mergedFrom || []).length ? part('merged', 'Merged records', 'Records joined into this one.', factsPanel([
    ['Other numbers', (c.altPhones || []).map(maskPhone).join(', ')],
    ...(c.mergedFrom || []).map(m => [`Merged ${m.id}`, `${m.name} · ${noun(m.sales, 'sale', 'sales')}, ${noun(m.orders, 'order', 'orders')} moved · ${m.by}, ${showDate(m.on)}`])])) : '';
  const salesTable = wide('sales', 'Sales', '', pagedTable({label: 'Sales of this customer', page: params.get('sp'), param: 'sp', noun: ['sale', 'sales'],
    cols: [['Receipt', 'minmax(0,2fr)'], ['Date', 'minmax(0,1.4fr)'], ['Total', 'minmax(0,1fr)']],
    rows: sales.map(x => ({cells: [nameCell({title: x.receipt, sub: x.id, route: 'f42.sale-view', query: {sale: x.id}}), textCell(`${showDate(x.date)}, ${x.time}`), numCell(money(x.total))]})),
    empty: {title: 'No sale yet', text: 'Choose the customer on a sale at Checkout.', lead: 'receipt'}}));
  const ordersTable = wide('orders', 'Orders', '', pagedTable({label: 'Orders of this customer', page: params.get('op'), param: 'op', noun: ['order', 'orders'],
    cols: [['Order', 'minmax(0,2fr)'], ['Pickup or delivery', 'minmax(0,1.4fr)'], ['Units', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,1fr)']],
    rows: orders.map(o => { const [tone, word] = orderStage(o); return {cells: [nameCell({title: o.id, sub: o.channel, route: 'f62.order-view', query: {order: o.id}}), textCell(showDate(o.pickup)), numCell(String(orderedOf(o))), statusCell([tone, word])]}; }),
    empty: {title: 'No order yet', text: 'Take one with New order.', lead: 'bag'}}));
  return recordPage(head, dup, profile, ...pointsParts(c, params), others, salesTable, ordersTable);
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    const S = ctx.S;
    let html = '', toastText = '';
    switch (route) {
      case 'f61.customer-saving': {
        const st = formState(ctx, params);
        const back = Object.fromEntries([...params].filter(([k]) => !['state', 'run'].includes(k)));
        if (!st.ok || params.get('run') !== '1') { goTo('f61.customer-form', {...back, check: '1'}); return; }
        // Opened again (Back): the number now belongs to the record just saved, so it is not added twice.
        const r = saveCustomer(S, {id: st.id, name: st.v.name, phone: st.v.phone, marketing: st.v.marketing === 'yes'});
        goTo(r.customer ? 'f61.customer-detail' : 'f61.customer-form', r.customer ? {cust: r.customer.id, saved: st.id ? 'edited' : 'added'} : {...back, check: '1'});
        return;
      }
      case 'f61.customer-merging': {
        // Opened again, the duplicate is already gone: nothing is merged twice.
        const keep = customerOf(S, params.get('cust') || ''), drop = customerOf(S, params.get('dup') || '');
        if (params.get('run') !== '1' || params.get('v') !== String((S.merged || []).length) || mergeProblem(S, keep, drop)) { goTo('f61.customer-merge', {cust: params.get('cust') || '', dup: params.get('dup') || ''}); return; }
        const r = mergeCustomers(S, keep.id, drop.id, {name: CURRENT_USER.name});
        goTo(r.keep ? 'f61.customer-detail' : 'f61.customer-merge', r.keep ? {cust: r.keep.id, saved: 'merged', from: drop.id, mv: `${r.sales}-${r.orders}`} : {cust: keep.id, dup: drop.id});
        return;
      }
      case 'f61.points-saving': {
        const {v} = ruleState(params);
        const r = params.get('run') === '1' ? saveLoyalty(v, {name: CURRENT_USER.name}, loadTeam()) : {error: 'Not saved'};
        goTo(r.ok ? HOME : RULE, r.ok ? {saved: 'points'} : v);
        return;
      }
      case RULE: html = rulePage(params); break;
      case 'f61.customer-merge': html = mergePage(ctx, params); break;
      case 'f61.customer-form': html = formPage(ctx, params); break;
      case 'f61.customer-detail': html = detailPage(ctx, params); toastText = {added: 'Customer added', edited: 'Customer saved', merged: (() => { const [a, b] = (params.get('mv') || '0-0').split('-').map(Number); return `Merged ${params.get('from') || ''}: ${noun(a, 'sale', 'sales')} and ${noun(b, 'order', 'orders')} moved`; })()}[params.get('saved')] || ''; break;
      default: html = listPage(ctx, params); toastText = params.get('saved') === 'points' ? 'Points rule saved' : '';
    }
    showMain(html);
    setToast(toastText);
    ready();
  });
}

mount({defaultRoute: HOME, render});
