// How a business pays for Grabt (flow 65, states f65.*; 13 Dec 2026): one fee a year, and a commission on marketplace sales.
// Samples: system/look/?s=plans. Two screens: Plan and fees (in the menu) and the card payment (also what opens when the app is closed).
// Card details never go to the address or the store; only the last four digits are kept. Nothing is charged.
import {mount, goTo, routeUrl} from '../../components/app.js';
import {authPage, authField, setFieldError} from '../../components/auth.js';
import {esc, button, linkAction, notice,} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {pageHead, part, wide, ask} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, actCell, factsPanel, recordPage, money} from '../../components/list-parts.js';
import {loadCtx, buildFrame, showMain, setToast, ready} from '../team/team-frame.js';
import {CURRENT_USER} from '../../components/demo-data.js';
import {loadTeam} from '../../components/team-data.js';
import {loadSales} from '../../components/sales-data.js';
import {loadMarket, saveMarket, payOwed} from '../../components/market-store.js';
import {daysOf} from '../../components/market-ops.js';
import {showDate, TODAY_ISO} from '../../components/finance-data.js';
import {acts} from '../../components/access.js';
import * as ST from '../../components/settings-data.js';
import {serviceFeeRate, serviceLimitsOf} from '../../components/grabt-link.js';

const HOME = 'f65.subscription';
const PAY = 'f65.pay';
const DECLINES = '4000000000000002'; // the test card number a bank always refuses
const PAID = {paid: ['success', 'Paid'], failed: ['danger', 'Failed']};

const price = ST.priceText;
const yearly = () => price(ST.yearlyPrice());
// What the yearly fee is made of, in one line.
const billText = () => { const b = ST.billNow(); return `${b.places} branches and warehouses, ${b.users} users`; };
// What is not settled yet between the store and Grabt: above 0 Grabt owes the store, below 0 the store owes Grabt.
const openDays = () => daysOf(loadMarket(), loadSales()).filter(d => d.status !== 'paid');
const balance = () => openDays().reduce((n, d) => n + d.bank, 0);
const bare = html => { document.getElementById('app').innerHTML = html; ready(); };
const owner = () => loadTeam().members.find(m => m.role === 'owner')?.name || 'The owner';

// ---------- the card payment ----------
// What is being paid: what the store owes on its cash orders, or the yearly fee.
function paying(params) {
  const p = ST.planOf();
  if (params.has('due')) return {kind: 'due', amount: -balance() / 100, title: 'Pay what you owe', text: 'Commission and service fees on your cash orders.', back: ['f64.listings', {tab: 'money'}, 'Back to Money']};
  const owed = ST.dueNow(p), shut = !!ST.planGate();
  if (['grace', 'closed'].includes(p.status) && owed) return {kind: 'renew', amount: owed.amount, title: shut ? 'Grabt is closed for now' : 'Pay the yearly fee', text: `${owed.lapsed ? `Your paid time ended on ${owed.on}.` : `The payment of ${owed.on} did not go through.`} Everything you entered is kept.`, back: shut ? null : ['f11.dashboard', null, 'Back']};
  if (p.status === 'ended') return {kind: 'start', amount: ST.yearlyPrice(), title: 'Your free trial has ended', text: 'Pay the yearly fee to open Grabt. Everything you entered is kept.', back: null};
  if (p.status === 'trial') return {kind: 'early', amount: ST.yearlyPrice(), title: 'Add your card', text: `Nothing is taken today. The yearly fee is paid on ${ST.trialEnds().label}.`, back: [HOME, null, 'Back to Plan and fees']};
  return null;
}
const RULES = {
  holder: v => (v ? '' : 'Enter the name on the card.'),
  card: v => (/^\d{16}$/.test(v.replace(/\s/g, '')) ? '' : 'Enter the 16 digits.'),
  until: v => (/^(0[1-9]|1[0-2])\/\d{2}$/.test(v) ? '' : 'Use MM/YY.'),
  code: v => (/^\d{3,4}$/.test(v) ? '' : 'Enter 3 digits.'),
};
function payPage(params) {
  const gate = ST.planGate();
  if (gate && !acts('settings.change')) {
    return bare(authPage({wide: true, title: gate === 'closed' ? 'Grabt is closed for now' : 'Your free trial has ended',
      text: `${owner()}, the owner, has to pay the yearly fee. Grabt opens again after that.`, footer: button({label: 'Sign out', variant: 'secondary', route: 'f19.sign-in'})}));
  }
  const what = paying(params);
  if (!what || !acts('settings.change') || (what.kind === 'due' && what.amount <= 0)) return goTo(HOME);
  const label = what.kind === 'early' ? 'Save card' : `Pay ${what.kind === 'due' ? money(what.amount) : price(what.amount)}`;
  bare(authPage({wide: true, title: what.title, text: what.text,
    body: '<div id="pay-banner"></div>' + (what.kind === 'due' ? '' : factsPanel([['Yearly fee', price(what.amount)], ['For', billText()], ['It covers', 'Setup, updates and support']])) +
      authField({id: 'holder', label: 'Name on the card', autocomplete: 'cc-name'}) +
      authField({id: 'card', label: 'Card number', autocomplete: 'cc-number', inputmode: 'numeric'}) +
      `<div class="auth-pair">${authField({id: 'until', label: 'Expiry (MM/YY)', autocomplete: 'cc-exp'})}${authField({id: 'code', label: 'Security code', autocomplete: 'cc-csc', inputmode: 'numeric', helper: '3 digits on the back'})}</div>`,
    footer: button({label, variant: 'primary', id: 'pay-now'}) + `<p class="auth-line">${what.back ? linkAction({route: what.back[0], query: what.back[1] || {}, label: what.back[2]}) : linkAction({route: 'f19.sign-in', label: 'Sign out'})}</p>`}));
  document.getElementById('pay-now').addEventListener('click', () => {
    const value = id => document.getElementById(id).value.trim();
    const bad = Object.entries(RULES).filter(([id, rule]) => { const m = rule(value(id)); setFieldError(id, m); return m; });
    if (bad.length) { document.getElementById(bad[0][0]).focus(); return; }
    const number = value('card').replace(/\s/g, ''), banner = document.getElementById('pay-banner');
    if (number === DECLINES) { banner.innerHTML = notice({title: 'The card was declined', text: 'Nothing was taken. Try again or use another card.', tone: 'danger'}); return; }
    const last4 = number.slice(-4);
    if (what.kind === 'due') { payOwed(loadMarket(), openDays()); return goTo('f64.listings', {tab: 'money', saved: 'feepaid'}); }
    ST.payYearly({amount: what.amount, last4});
    if (what.kind === 'early') return goTo(HOME, {saved: 'card'});
    goTo('f11.dashboard', {welcome: 'year'});
  });
}

// ---------- Plan and fees ----------
function planPage(T) {
  const p = ST.planOf(), owns = acts('settings.change'), trial = p.status === 'trial', rate = ST.commissionNow();
  const owed = ST.dueNow(p);
  const mainHtml = !owns ? '' : trial ? button({label: p.early ? 'Change the card' : 'Add your card', variant: 'primary', route: PAY}) : p.status === 'grace' ? button({label: 'Pay now', variant: 'primary', route: PAY}) : '';
  const banner = p.status === 'grace' && owed ? notice({title: owed.lapsed ? 'Pay to keep Grabt open' : 'Your yearly fee was not paid',
    text: owed.lapsed ? `Your paid time ended. Pay ${price(owed.amount)} by ${owed.by} to keep Grabt open.` : `${price(owed.amount)} was not taken. Pay by ${owed.by} to keep Grabt open.`, tone: 'danger'}) : '';
  const month = daysOf(loadMarket(), loadSales()).filter(d => d.date.slice(0, 7) === TODAY_ISO.slice(0, 7)).reduce((n, d) => n + d.fee, 0);
  const left = Math.round((Date.parse(ST.trialEnds().on) - Date.parse(TODAY_ISO)) / 864e5);
  const facts = trial ? [['You pay', 'Nothing yet: free trial'], ['Trial', `${ST.trialEnds().days} days free`], ['Ends on', ST.trialEnds().label], ['Days left', String(left)], ['Then', `${yearly()} a year`], ['Card', p.card ? `Ending ${p.card}` : 'None']]
    : [['Yearly fee', `${yearly()} a year`], [p.auto ? 'Renews on' : 'Ends on', p.status === 'grace' ? 'Now' : p.renews ? showDate(p.renews) : '—'], ['Renew automatically', p.auto ? 'On' : 'Off'], ['Card', p.card ? `Ending ${p.card}` : 'None'], ['Since', ST.paidSince(p) ? showDate(ST.paidSince(p)) : '—']];
  const lead = trial ? 'No payment card is needed during the trial.' : p.auto ? 'We renew on the date below and remind you first.' : 'Nothing is taken on the date below. We remind you to pay.';
  const renewal = !trial && owns && p.status === 'active' ? button({label: p.auto ? 'Turn renewal off' : 'Turn renewal on', id: 'ask-renew'}) : '';
  const now = part('now', trial ? 'Your free trial' : 'Yearly fee', lead, factsPanel(facts), renewal);
  const commission = part('commission', 'Marketplace commission', trial ? 'Nothing during the trial.' : 'Taken from your marketplace sales. Register sales are free.',
    factsPanel([...(ST.tiersNow().length && !ST.customNow() ? ST.tiersNow().map(r => [r.label, `${r.rate}% commission`]) : [['Commission', `${rate}% of marketplace sales (your own deal)`]]), ['Delivery fees', 'No commission'], ['Your shoppers pay', `${serviceFeeRate()}% service fee, at least ${money(serviceLimitsOf('SA').min)} and at most ${money(serviceLimitsOf('SA').max)}`], ['This month, this branch', money(month / 100)], ['Balance', linkAction({route: 'f64.listings', query: {tab: 'money'}, label: 'See it'}), 'html']]));
  const b = ST.billNow();
  const bill = wide('bill', trial ? 'What you will pay each year' : 'What makes up your yearly fee', `${price(b.total)} a year on today’s count. A branch or user added during the year is counted at the next renewal.`, pagedTable({label: 'Yearly fee', noun: ['line', 'lines'],
    cols: [['For', 'minmax(0,1.6fr)'], ['How many', 'minmax(0,1fr)'], ['Each, a year', 'minmax(0,1fr)'], ['A year', 'minmax(0,1fr)']],
    rows: [{cells: [textCell('Branches and warehouses', `Each includes ${b.included / (b.places || 1)} user${b.listPerPlace > b.perPlace ? `. Launch price, was ${price(b.listPerPlace)}` : ''}`), textCell(String(b.places)), numCell(price(b.perPlace)), numCell(price(b.placesTotal))]},
      {cells: [textCell('Extra users', `${b.users} users, ${b.included} included${b.listPerUser > b.perUser ? `. Launch price, was ${price(b.listPerUser)}` : ''}`), textCell(String(b.extra)), numCell(price(b.perUser)), numCell(price(b.usersTotal))]}]}));
  const soon = ST.renewalReminders(p);
  const reminders = !soon.length ? '' : wide('reminders', 'Renewal reminders', 'When each reminder arrives in the bell.', pagedTable({label: 'Renewal reminders', noun: ['reminder', 'reminders'],
    cols: [['When', 'minmax(0,1.2fr)'], ['Reminder', 'minmax(0,2.4fr)']], rows: soon.map(r => ({cells: [textCell(showDate(r.on), r.before), textCell(`${r.title}. ${r.text}`)]}))}));
  const payments = !p.payments.length ? '' : wide('payments', 'Payments', 'What the card was charged.', pagedTable({label: 'Payments', noun: ['payment', 'payments'],
    cols: [['Date', 'minmax(0,1.2fr)'], ['For', 'minmax(0,1.4fr)'], ['Amount', 'minmax(0,1fr)'], ['Status', 'minmax(0,1fr)']],
    rows: p.payments.map(x => ({cells: [textCell(showDate(x.on)), textCell(x.what), numCell(price(x.amount)), statusCell(PAID[x.state])]}))}));
  const renews = p.renews ? showDate(p.renews) : '';
  const dialogs = ask({id: 'renew-off', title: 'Turn automatic renewal off?', text: `Nothing is taken on ${renews}. We remind you to pay.`, no: 'Keep it on', yes: {label: 'Turn it off', route: 'f65.renew-off', query: {run: 1}}}) +
    ask({id: 'renew-on', title: 'Turn automatic renewal on?', text: `The card ending ${p.card} is charged ${yearly()} on ${renews}.`, yes: {label: 'Turn it on', route: 'f65.renew-on', query: {run: 1}}});
  showMain(recordPage(pageHead({title: 'Plan and fees', lead: 'For every branch', mainHtml}), banner, now, bill, commission, reminders, payments) + dialogs);
  document.getElementById('ask-renew')?.addEventListener('click', () => openDialogById(p.auto ? 'renew-off' : 'renew-on'));
}

// ---------- what an address changes, only with run=1 ----------
// The screen list's examples put the sample business into one state, so the whole app can be tried in it.
const EXAMPLES = {
  'f65.example-trial': () => ST.startTrial(),
  'f65.example-ended': () => ST.examplePlan('ended'),
  'f65.example-paid': () => ST.examplePlan('active'),
  'f65.example-failed': () => { ST.examplePlan('active'); ST.failRenewal({amount: ST.yearlyPrice()}); },
  'f65.example-lapsed': () => { ST.examplePlan('active'); ST.endPaidTime({amount: ST.yearlyPrice()}); },
  'f65.example-closed': () => { ST.examplePlan('active'); ST.failRenewal({amount: ST.yearlyPrice()}); ST.closeUnpaid(); },
  'f65.example-trial-over': () => ST.endTrial(),
  // Only cash days are left open, so the store owes Grabt.
  'f65.example-owes': () => {
    ST.examplePlan('active');
    const M = loadMarket();
    for (const d of openDays().filter(x => x.bank > 0)) {
      const at = M.payouts.findIndex(p => p.date === d.date), row = {date: d.date, orders: d.orders, sales: d.sales, delivery: d.delivery, cash: d.cash, status: 'paid', paidOn: TODAY_ISO};
      if (at < 0) M.payouts.push(row); else M.payouts[at] = {...M.payouts[at], ...row};
    }
    saveMarket(M);
  },
};
const WRITES = {
  'f65.renew-off': () => { ST.setRenewal(false); goTo(HOME, {saved: 'off'}); },
  'f65.renew-on': () => { ST.setRenewal(true); goTo(HOME, {saved: 'on'}); },
};

function render({route, params}) {
  return loadCtx().then(ctx => {
    const run = params.get('run') === '1';
    if (run && EXAMPLES[route]) { EXAMPLES[route](); location.replace(routeUrl(ST.planGate() ? PAY : route === 'f65.example-owes' ? 'f64.listings' : HOME, route === 'f65.example-owes' ? {tab: 'money'} : {})); return; }
    if (run && WRITES[route] && acts('settings.change')) return WRITES[route](params);
    if (route === PAY || ST.planGate()) return payPage(params);
    buildFrame(ctx, route);
    planPage(ctx.T);
    setToast({card: 'Card saved', off: 'Automatic renewal is off', on: 'Automatic renewal is on'}[params.get('saved')] || '');
    ready();
  });
}

mount({defaultRoute: HOME, render});
