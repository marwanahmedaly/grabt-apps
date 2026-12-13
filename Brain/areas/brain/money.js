// Money (samples system/look/ sales and order): payouts, what stores owe, yearly fees, commission, service fees and invoices; and the page of one payout.
// Also Ads (what Grabt sells) and Analytics (sample ?s=analytics).
import {button, notice} from '../../components/ui.js';
import {nameCell, figures, part, panel, wide, moreMenu, totals, columns, bars, split} from '../../components/retail-parts.js';
import {textCell, numCell, statusCell, menuCell, factsPanel, historyTable, pagedTable, recordHead, recordPage, missingPage} from '../../components/list-parts.js';
import * as B from '../../components/brain-data.js';
import {head, section, tabRow, listOf, mainButton, textLink, confirmWindow, toForm, cannot} from './frame.js';
import {moneyFigure} from './home.js';
import {balanceText} from './stores.js';

const storeCell = (id, sub = '') => { const s = B.storeOf(id); return nameCell({title: s.name, sub: sub || s.city, route: 'b.store', query: {id}}); };
const countryFilter = {id: 'c', label: 'Country', all: 'All countries', options: Object.entries(B.COUNTRIES).map(([k, v]) => [k, v.name])};
const sumOf = (list, c, of) => list.filter(x => B.storeOf(x.store || x.id).country === c).reduce((n, x) => n + of(x), 0);
const TABS = [['payouts', 'Payouts'], ['owed', 'Owed to us'], ['subs', 'Yearly fees'], ['fees', 'Commission'], ['service', 'Service fees'], ['credits', 'Message credits'], ['invoices', 'Invoices']];

export function moneyPage(params) {
  const tab = TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'payouts';
  const payouts = B.payouts(), open = payouts.filter(p => ['approve', 'approved', 'failed'].includes(p.status)), owing = B.stores().filter(s => B.owedBy(s) > 0);
  const sum = figures('Money in short', [
    moneyFigure('To send to stores', c => sumOf(open, c, p => p.amount), {route: 'b.money', query: {tab: 'payouts'}}),
    moneyFigure('Stores owe us', c => sumOf(owing, c, B.owedBy), {route: 'b.money', query: {tab: 'owed'}}),
    moneyFigure('Earned in October', c => B.earned(c).total),
    {name: 'To approve', value: String(payouts.filter(p => p.status === 'approve').length), note: `${payouts.filter(p => p.status === 'failed').length} failed`},
  ]);
  const badge = {payouts: payouts.filter(p => ['approve', 'failed'].includes(p.status)).length, owed: owing.length};
  let body = '';
  if (tab === 'payouts') {
    body = listOf({params, route: 'b.money', query: {tab}, label: 'Payouts', search: 'Search store or payout', noun: ['payout', 'payouts'],
      filters: [{id: 'st', label: 'Status', all: 'All statuses', options: Object.entries(B.PAYOUT_STATUS).map(([k, v]) => [k, v[1]])}, countryFilter],
      cols: [['Payout', 'minmax(0,1.1fr)'], ['Store', 'minmax(0,1.6fr)'], ['Asked', 'minmax(0,0.9fr)'], ['Amount', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.9fr)']],
      rows: payouts.map(p => { const s = B.storeOf(p.store); return {text: `${p.id} ${s.name}`, f: {st: p.status, c: s.country}, cells: [nameCell({title: p.id, sub: p.what, route: 'b.payout', query: {id: p.id}}), textCell(s.name), textCell(B.day(p.on)), numCell(B.money(p.amount, s.country)), statusCell(B.PAYOUT_STATUS[p.status])]}; }),
      empty: {title: 'No payout yet', text: 'A payout shows here when a store has money to receive.', lead: 'wallet'}});
  } else if (tab === 'owed') {
    body = listOf({params, route: 'b.money', query: {tab}, label: 'Owed to us', search: 'Search store', noun: ['store', 'stores'], filters: [countryFilter],
      cols: [['Store', 'minmax(0,1.8fr)'], ['Why', 'minmax(0,1.6fr)'], ['Owes', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: owing.map(s => ({text: s.name, f: {c: s.country}, cells: [storeCell(s.id), textCell(s.plan.due ? 'Yearly fee not paid' : 'Commission on cash orders'), numCell(B.money(B.owedBy(s), s.country)), statusCell(B.STORE_STATUS[B.statusOf(s)]),
        menuCell(`owed-${s.id}`, `Actions for ${s.name}`, B.may('money.pay') ? [{label: 'Record payment', icon: 'cash', ...toForm('payment', {id: s.id, back: 'owed'})}, {label: 'Send a reminder', icon: 'send', route: 'b.money', query: {tab: 'owed', do: 'remind', id: s.id}}] : [])]})),
      empty: {title: 'No store owes Grabt', text: 'A store shows here when it owes commission or its yearly fee.', lead: 'checkCircle'}});
  } else if (tab === 'subs') {
    const list = B.stores().filter(s => s.plan.model === 'year');
    body = listOf({params, route: 'b.money', query: {tab}, label: 'Yearly fees', search: 'Search store', noun: ['store', 'stores'], filters: [countryFilter],
      cols: [['Store', 'minmax(0,1.8fr)'], ['A year', 'minmax(0,1fr)'], ['Since', 'minmax(0,1fr)'], ['Renews', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows: list.map(s => ({text: s.name, f: {c: s.country}, cells: [storeCell(s.id), numCell(B.money(B.priceOf(s.country), s.country)), textCell(B.day(s.plan.since)), textCell(B.day(s.plan.renews)), statusCell(B.STORE_STATUS[B.statusOf(s)])]})),
      empty: {title: 'No yearly fee yet', text: 'Stores that paid their year show here.', lead: 'file'}});
  } else if (tab === 'fees') {
    const list = B.stores().filter(s => s.plan.model === 'year').flatMap(s => B.ledgerOf(s.id).filter(l => l.kind === 'fee' || (l.kind === 'day' && l.fee > 0)).slice(0, 3).map(l => ({s, l})));
    body = listOf({params, route: 'b.money', query: {tab}, label: 'Commission', search: 'Search store', noun: ['line', 'lines'], filters: [countryFilter],
      cols: [['Store', 'minmax(0,1.8fr)'], ['What', 'minmax(0,2fr)'], ['Day', 'minmax(0,1fr)'], ['Amount', 'minmax(0,1fr)']],
      rows: list.sort((a, b) => b.l.on.localeCompare(a.l.on)).map(({s, l}) => ({text: s.name, f: {c: s.country}, cells: [storeCell(s.id), textCell(l.fee ? `${B.rateOf(s.id)}% commission on online orders` : l.what, l.ref), textCell(B.day(l.on)), numCell(B.money(l.fee ?? Math.abs(l.amount), s.country))]})),
      empty: {title: 'No commission yet', text: 'Commission on marketplace sales shows here.', lead: 'percent'}});
  } else if (tab === 'service') {
    const list = B.marketOrders().filter(o => o.service && !['cancelled', 'failed'].includes(o.status) && B.here(B.storeOf(o.store).country)).sort((a, b) => b.on.localeCompare(a.on));
    body = listOf({params, route: 'b.money', query: {tab}, label: 'Service fees', search: 'Search order or store', noun: ['order', 'orders'], filters: [countryFilter],
      cols: [['Order', 'minmax(0,1fr)'], ['Store', 'minmax(0,1.8fr)'], ['Day', 'minmax(0,1fr)'], ['Order total', 'minmax(0,1fr)'], ['Service fee', 'minmax(0,1fr)']],
      rows: list.map(o => { const s = B.storeOf(o.store); return {text: `${o.id} ${s.name}`, f: {c: s.country}, cells: [nameCell({title: o.id, sub: o.pay === 'cash' ? 'Cash' : 'Card', route: 'b.order', query: {id: o.id}}), textCell(s.name), textCell(B.day(o.on)), numCell(B.money(o.total, s.country)), numCell(B.money(o.service, s.country))]}; }),
      empty: {title: 'No service fee yet', text: 'Each marketplace order adds its service fee here.', lead: 'receipt'}});
  } else if (tab === 'credits') {
    const list = B.creditSales().filter(x => B.here(B.storeOf(x.store).country));
    body = listOf({params, route: 'b.money', query: {tab}, label: 'Message credits', search: 'Search store', noun: ['sale', 'sales'], filters: [countryFilter],
      cols: [['Store', 'minmax(0,1.8fr)'], ['Day', 'minmax(0,1fr)'], ['Credits', 'minmax(0,0.8fr)'], ['Paid', 'minmax(0,1fr)'], ['Left now', 'minmax(0,0.8fr)']],
      rows: list.map(x => { const s = B.storeOf(x.store); return {text: s.name, f: {c: s.country}, cells: [storeCell(s.id), textCell(B.day(x.on)), numCell(x.credits.toLocaleString('en-US')), numCell(B.money(x.price, s.country)), numCell(B.creditsOf(s.id).toLocaleString('en-US'))]}; }),
      empty: {title: 'No credits sold yet', text: 'Credits stores buy to send text and WhatsApp messages show here.', lead: 'send'}});
  } else {
    const list = B.invoices().filter(i => B.here(B.storeOf(i.store).country));
    const STATE = {paid: ['success', 'Paid'], topay: ['warning', 'To pay'], failed: ['danger', 'Failed']};
    body = listOf({params, route: 'b.money', query: {tab}, label: 'Invoices', search: 'Search store or invoice', noun: ['invoice', 'invoices'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: Object.entries(STATE).map(([k, v]) => [k, v[1]])}, countryFilter],
      cols: [['Invoice', 'minmax(0,1.1fr)'], ['Store', 'minmax(0,1.6fr)'], ['For', 'minmax(0,1.4fr)'], ['Total', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows: list.map(i => { const s = B.storeOf(i.store); return {text: `${i.id} ${s.name}`, f: {st: i.status, c: s.country}, cells: [textCell(i.id, B.day(i.on)), textCell(s.name), textCell(i.kind === 'sub' ? 'Yearly fee' : 'Commission', i.period), numCell(B.money(i.amount, s.country)), statusCell(STATE[i.status])]}; }),
      empty: {title: 'No invoice yet', text: 'Grabt’s invoices to stores show here.', lead: 'receipt'}});
  }
  return section(head('Money', {menu: [{label: 'Open Analytics', icon: 'chart', route: 'b.analytics'}]}) + tabRow('Money sections', 'b.money', TABS.map(([k, l]) => [k, l, badge[k]]), tab) + (B.may('money.pay') ? '' : cannot('money.pay')) + sum + body);
}

export function payoutPage(params) {
  const p = B.payoutOf(params.get('id'));
  const back = {label: 'Money', route: 'b.money'};
  if (!p) return missingPage(back, 'Payout not found', 'Open it from Money.');
  const s = B.storeOf(p.store), may = B.may('money.pay');
  const next = !may ? '' : p.status === 'approve' ? `<button type="button" class="btn btn-primary" data-dialog-open="approve"${s.suspended ? ' disabled' : ''}>Approve payout</button>`
    : p.status === 'approved' ? mainButton('Mark as paid', 'b.form', {f: 'paid', id: p.id}) : p.status === 'failed' ? mainButton('Send again', 'b.payout', {id: p.id, do: 'retry'}, 'send') : '';
  const menu = !may ? [] : [p.status === 'approved' && {label: 'The bank returned it', icon: 'alert', ...toForm('failed', {id: p.id})},
    ['approve', 'failed'].includes(p.status) && {label: 'Refuse payout', icon: 'x', ...toForm('reject', {id: p.id}), danger: true}];
  const top = recordHead({back, title: p.id, state: B.PAYOUT_STATUS[p.status], line: `${s.name} · asked on ${B.day(p.on)}`, mainHtml: next, menuHtml: moreMenu('page-more', 'Payout actions', [...menu, {label: 'Open the store', icon: 'store', route: 'b.store', query: {id: s.id}}])});
  const warn = s.suspended && p.status === 'approve' ? notice({tone: 'danger', title: 'The store is suspended', text: 'It cannot be paid until it is reopened. Refuse the payout, or reopen the store.'})
    : B.accountChanged(s) && ['approve', 'approved'].includes(p.status) ? notice({tone: 'warning', title: `The account changed on ${B.day(s.account.changedOn)}`, text: 'Check with the owner that the change is theirs before you send money.'})
      : p.status === 'failed' ? notice({tone: 'danger', title: 'The payment failed', text: p.reason})
        : p.status === 'rejected' ? notice({title: 'Refused', text: p.reason}) : '';
  const amount = part('amount', 'Amount', 'What is sent and what it is made of.', factsPanel([['To send', B.money(p.amount, s.country)], ['Made of', p.what], ['Balance now', balanceText(s)]]));
  const to = part('to', 'Where it goes', 'The account the store added.', factsPanel(s.account ? [['Store', textLink(s.name, 'b.store', {id: s.id}), 'html'], ['Method', s.account.method], ['Account name', s.account.holder], ['Number', `Ends ${s.account.last4}`]] : [['Account', 'Not added yet']]));
  const steps = [{what: 'Asked', when: p.on, by: s.name}, p.approvedOn && {what: 'Approved', when: p.approvedOn, by: p.approvedBy}, p.paidOn && {what: 'Paid', note: `Reference ${p.ref}`, when: p.paidOn, by: p.approvedBy}, ...B.activityOf(p.store).filter(a => a.what.includes(p.id)).map(a => ({what: a.what, note: a.reason, when: a.on, by: a.by}))].filter(Boolean);
  const history = historyTable(steps.filter((x, i) => steps.findIndex(y => y.when === x.when && y.what.startsWith(x.what.split(' ')[0])) === i), {units: false, page: params.get('hp')});
  const ok = confirmWindow('approve', `Approve ${B.money(p.amount, s.country)} to ${s.name}?`, `It can then be sent to the ${s.account?.method.toLowerCase() || 'account'} ending ${s.account?.last4 || ''}. Your name is recorded.`, ['Approve payout', 'b.payout', {id: p.id, do: 'approve'}]);
  return recordPage(top, may ? '' : cannot('money.pay'), warn, amount, to, history) + ok;
}

/* ---------- Ads ---------- */
const AD_TABS = [['placements', 'Placements'], ['plans', 'Store ad plans'], ['results', 'Results']];
export function adsPage(params) {
  const tab = AD_TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'placements';
  const D = B.load(), ads = D.ads.filter(a => B.here(B.storeOf(a.store).country)), plans = D.adPlans.filter(a => B.here(B.storeOf(a.store).country));
  const may = B.may('ads.sell'), views = ads.reduce((n, a) => n + a.views, 0), clicks = ads.reduce((n, a) => n + a.clicks, 0);
  const sum = figures('Ads in short', [
    {name: 'Showing now', value: String(ads.filter(a => a.status === 'showing').length)},
    moneyFigure('Sold this month', c => B.earned(c).ads),
    {name: 'Views', value: views.toLocaleString('en-US')},
    {name: 'Clicks', value: clicks.toLocaleString('en-US'), note: views ? `${(clicks / views * 100).toFixed(1)}% of views` : ''},
  ]);
  let body = '';
  if (tab === 'placements') {
    body = listOf({params, route: 'b.ads', query: {tab}, label: 'Placements', search: 'Search ad or store', noun: ['placement', 'placements'],
      filters: [{id: 'st', label: 'Status', all: 'All statuses', options: Object.entries(B.AD_STATUS).map(([k, v]) => [k, v[1]])}, {id: 'slot', label: 'Place', all: 'All places', options: B.SLOTS}, countryFilter],
      cols: [['Ad', 'minmax(0,1.8fr)'], ['Place', 'minmax(0,1.1fr)'], ['Days', 'minmax(0,1.4fr)'], ['Price', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: ads.map(a => { const s = B.storeOf(a.store); return {text: `${a.title} ${s.name}`, f: {st: a.status, slot: a.slot, c: s.country}, cells: [textCell(a.title, s.name), textCell(a.slot), textCell(`${B.day(a.from)} – ${B.day(a.to)}`), numCell(B.money(a.price, s.country)), statusCell(B.AD_STATUS[a.status]),
        menuCell(`ad-${a.id}`, `Actions for ${a.title}`, !may || a.status === 'ended' ? [] : a.status === 'off' ? [{label: 'Turn on', icon: 'check', route: 'b.ads', query: {tab, do: 'ad', id: a.id, to: 'showing'}}] : [{label: 'Turn off', icon: 'pause', route: 'b.ads', query: {tab, do: 'ad', id: a.id, to: 'off'}}, {label: 'End now', icon: 'x', route: 'b.ads', query: {tab, do: 'ad', id: a.id, to: 'ended'}, danger: true}])]}; }),
      empty: {title: 'No placement sold yet', text: 'Sell a banner or a sponsored product to a store.', lead: 'chart'}});
  } else if (tab === 'plans') {
    body = listOf({params, route: 'b.ads', query: {tab}, label: 'Store ad plans', search: 'Search store', noun: ['plan', 'plans'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: [['active', 'Active'], ['cancelled', 'Cancelled']]}, countryFilter],
      cols: [['Store', 'minmax(0,1.8fr)'], ['A month', 'minmax(0,1fr)'], ['Renews or ends', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: plans.map(a => { const s = B.storeOf(a.store); return {text: s.name, f: {st: a.status, c: s.country}, cells: [storeCell(s.id), numCell(B.money(a.price, s.country)), textCell(B.day(a.renews)), statusCell(a.status === 'active' ? ['success', 'Active'] : ['neutral', 'Cancelled']),
        menuCell(`adplan-${s.id}`, `Actions for ${s.name}`, may ? [{label: a.status === 'active' ? 'Cancel plan' : 'Start plan again', icon: a.status === 'active' ? 'x' : 'undo', route: 'b.ads', query: {tab, do: 'adplan', id: s.id, to: a.status === 'active' ? 'cancelled' : 'active'}}] : [])]}; }),
      empty: {title: 'No ad plan yet', text: 'Stores that pay for ads monthly show here.', lead: 'chart'}});
  } else {
    const shown = ads.filter(a => a.views);
    body = shown.length ? `<div class="home-columns">${panel(`<h2>Views</h2>${bars('Views by ad', shown.map(a => ({name: a.title, value: a.views, text: a.views.toLocaleString('en-US')})))}`)}${panel(`<h2>Clicks</h2>${bars('Clicks by ad', shown.map(a => ({name: a.title, value: a.clicks, text: a.clicks.toLocaleString('en-US')})))}`)}</div>` : '';
  }
  return section(head('Ads', {main: may ? mainButton('Sell a placement', 'b.form', {f: 'ad'}, 'plus') : ''}) + tabRow('Ads sections', 'b.ads', AD_TABS, tab) + (may ? '' : cannot('ads.sell')) + sum + body);
}

/* ---------- Analytics ---------- */
const AN_TABS = [['overview', 'Overview'], ['revenue', 'Revenue'], ['growth', 'Growth']];
export function analyticsPage(params) {
  const tab = AN_TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'overview';
  const D = B.load(), c = B.country() === 'EG' ? 'EG' : 'SA', e = B.earned(c), money = v => B.money(v, c);
  const stores = B.stores(), orders = B.marketOrders().filter(o => B.here(B.storeOf(o.store).country));
  const months = [...D.months.map(m => ({short: m[0].slice(0, 3), long: `${m[0]} 2026`, values: [m[c === 'SA' ? 1 : 2]]})), {short: 'Oct', long: 'October 2026, to the 18th', values: [e.total]}];
  const chart = columns({id: 'chart-earned', label: 'What Grabt earned each month', total: money(e.total), totalLabel: `Earned in October so far, ${B.COUNTRIES[c].name}`, format: money, strong: months.length - 1, data: months});
  const count = list => k => list.filter(k).length;
  let body = '';
  if (tab === 'overview') {
    body = figures('The business', [moneyFigure('Earned in October', x => B.earned(x).total), {name: 'Stores', value: String(stores.length)}, {name: 'Online orders, 7 days', value: String(orders.filter(o => o.on >= '2026-10-12').length)}, {name: 'Shoppers', value: String(D.shoppers.filter(s => B.here(s.country)).length)}]) +
      `<div class="home-columns">${panel(`<h2>Earned by month</h2>${chart}`)}${panel(`<h2>Stores</h2>${split('Stores by plan', [
        {name: 'Paid the year', value: count(stores)(s => s.plan.model === 'year'), text: String(count(stores)(s => s.plan.model === 'year')), tone: 'orange'},
        {name: 'In a trial', value: count(stores)(s => s.plan.status === 'trial'), text: String(count(stores)(s => s.plan.status === 'trial')), tone: 'plain'},
        {name: 'Not paid', value: count(stores)(s => !s.plan.model && s.plan.status !== 'trial'), text: String(count(stores)(s => !s.plan.model && s.plan.status !== 'trial')), tone: 'soft'}])}`)}</div>`;
  } else if (tab === 'revenue') {
    body = figures(`October, ${B.COUNTRIES[c].name}`, [{name: 'Commission', value: money(e.fees)}, {name: 'Yearly fees', value: money(e.subs)}, {name: 'Delivery share', value: money(e.delivery)}, {name: 'Service fees', value: money(e.service)}]) +
      figures('Also', [{name: 'Ads', value: money(e.ads)}, {name: 'Message credits', value: money(e.credits)}, {name: 'In all', value: money(e.total)}]) +
      panel(`<h2>Earned by month</h2>${chart}`) +
      (B.country() === 'all' ? notice({title: 'One currency at a time', text: 'This shows Saudi Arabia. Choose Egypt at the top to see it.'}) : '');
  } else {
    const by = list => Object.entries(list.reduce((m, s) => ({...m, [s]: (m[s] || 0) + 1}), {})).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({name, value: n, text: String(n)}));
    body = figures('Growth', [{name: 'New stores in October', value: String(stores.filter(s => s.joined.startsWith('2026-10')).length)}, {name: 'In a trial', value: String(stores.filter(s => B.statusOf(s) === 'trial').length)}, {name: 'Closed or suspended', value: String(stores.filter(s => ['closed', 'suspended'].includes(B.statusOf(s))).length)}, {name: 'Demo requests', value: String(D.demos.filter(d => B.here(d.country)).length)}]) +
      `<div class="home-columns">${panel(`<h2>Stores by city</h2>${bars('Stores by city', by(stores.map(s => s.city)))}`)}${panel(`<h2>Stores by type</h2>${bars('Stores by type', by(stores.map(s => s.type)))}`)}</div>`;
  }
  return section(head('Analytics') + tabRow('Analytics sections', 'b.analytics', AN_TABS, tab) + body);
}
