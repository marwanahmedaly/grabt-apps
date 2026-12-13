// Customers and messages (owner, 12 Dec 2026, package 4): insights and groups, a new message checked before it goes, the messages sent and what
// came of them, and how they are sent (Integrations) with the credits that pay for it.
import {mount, goTo} from '../../components/app.js';
import {button, formField, emptyBlock, notice} from '../../components/ui.js';
import {loadCtx, buildFrame, customersList, editable, setToast, showMain, ready, missingPage, productOf} from './pos-frame.js';
import {figures, pageHead, moreMenu, nameCell, part, wide, ask} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell, factsPanel, recordPage, formCard, choiceField, formShell, dayText, formFooter} from '../../components/list-parts.js';
import {money, spendOf, lastVisitOf, salesOfCustomer, maskPhone, showDate, TODAY_ISO} from '../../components/sales-data.js';
import {acts} from '../../components/access.js';
import * as M from '../../components/messaging-data.js';
import {requests, answer, REQUEST_STAGE} from '../../components/offer-requests.js';
import {OWN_STORE, inventoryCodeOf, SHOP_ITEMS} from '../../components/market-store.js';
import {loadOffers, isLive, batchOf} from '../../components/offers-data.js';
import {CURRENT_USER} from '../../components/sales-data.js';
import {menuCell} from '../../components/list-parts.js';

const INSIGHTS = {label: 'Customer groups', route: 'f76.insights'}, OFFERS = {label: 'Offers', route: 'f64.listings', query: {tab: 'offers'}};
const TOASTS = {answered: 'Answer sent to the customer', sent: 'Message sent', scheduled: 'Message scheduled', draft: 'Draft saved', bought: 'Credits added', setup: 'Saved', tested: 'Test message delivered'};
const may = () => acts('market.manage');
const owns = () => acts('settings.change');
const grid = html => `<div class="form-grid">${html}</div>`;
const val = (params, key, value) => (params.has(key) ? params.get(key) : String(value));
const text = (params, key, label, value, extra = {}) => editable(formField({id: `f-${key}`, label, value: val(params, key, value), ...extra}), `f-${key}`, key);
const newButton = group => (may() ? button({label: 'New message', variant: 'primary', route: 'f76.new', query: group ? {g: group} : {}, lead: 'send'}) : '');

function insightsPage(ctx) {
  const S = ctx.S, all = S.customers, yes = M.agreed(all), back = M.membersOf(S, 'returning').length, lost = M.membersOf(S, 'lost').length;
  const pct = n => (all.length ? Math.round(n / all.length * 100) : 0);
  const rows = M.GROUPS.map(g => {
    const list = M.membersOf(S, g.id);
    return {cells: [nameCell({title: g.name, sub: g.how, route: 'f76.group', query: {g: g.id}}), numCell(String(list.length)), numCell(String(M.agreed(list).length)), numCell(money(list.reduce((n, c) => n + spendOf(S, c), 0)))]};
  });
  return customersList(ctx, 'groups',
    figures('Customers', [{name: 'Customers', value: String(all.length), note: 'on the list'}, {name: 'Came back', value: `${pct(back)}%`, note: 'bought more than once'},
      {name: 'Lost', value: String(lost), note: 'no visit for 90 days'}, {name: 'Agreed to messages', value: String(yes.length), note: `${pct(yes.length)}% of customers`}]) +
    wide('groups', 'Groups', '', pagedTable({label: 'Customer groups', cols: [['Group', 'minmax(0,1.8fr)'], ['Customers', 'minmax(0,0.7fr)'], ['Can be messaged', 'minmax(0,0.8fr)'], ['Spent', 'minmax(0,1fr)']], rows, noun: ['group', 'groups'], empty: {title: 'No group', text: ''}})), {main: newButton('')});
}
function groupPage(ctx, params) {
  const S = ctx.S, g = M.groupOf(params.get('g'));
  if (!g) return insightsPage(ctx);
  const list = M.membersOf(S, g.id), can = M.agreed(list).length;
  const rows = list.map(c => ({cells: [nameCell({title: c.name, sub: maskPhone(c.phone), route: 'f61.customer-detail', query: {cust: c.id}}), textCell(lastVisitOf(S, c) ? showDate(lastVisitOf(S, c)) : '—'),
    numCell(String(salesOfCustomer(S, c).length)), numCell(money(spendOf(S, c))), textCell(c.marketing ? 'Yes' : 'No')]}));
  return recordPage(pageHead({back: INSIGHTS, title: g.name, lead: `${g.how} · ${list.length} customers, ${can} can be messaged`, mainHtml: can ? newButton(g.id) : ''}),
    wide('people', 'Customers', '', pagedTable({label: g.name, page: params.get('page'), noun: ['customer', 'customers'], cols: [['Customer', 'minmax(0,1.6fr)'], ['Last visit', 'minmax(0,1fr)'], ['Sales', 'minmax(0,0.6fr)'], ['Spent', 'minmax(0,1fr)'], ['Marketing', 'minmax(0,0.7fr)']],
      rows, empty: {title: 'Nobody is in this group', text: 'It fills by itself as people buy.'}})));
}

function draftState(ctx, params) {
  const S = ctx.S, m = M.loadMessaging(), sendable = M.GROUPS.filter(g => g.id !== 'none');
  const group = val(params, 'g', 'returning') || 'returning', people = M.groupOf(group) ? M.agreed(M.membersOf(S, group)).length : 0;
  const s = {m, sendable, group, people, text: val(params, 'msg', ''), how: val(params, 'how', 'app'), when: val(params, 'when', 'now'), day: val(params, 'day', '2026-10-20')};
  s.channels = s.how.split('+');
  s.cost = M.costOf(m, people, s.channels);
  s.error = s.text.length > 160 ? '160 letters at most.' : '';
  s.ok = s.text.trim().length >= 4 && !s.error && people > 0 && (s.when === 'now' || s.day > TODAY_ISO);
  s.enough = s.cost <= m.credits;
  return s;
}
const keep = s => ({g: s.group, msg: s.text, how: s.how, when: s.when, day: s.day});
const HOW = [{value: 'app', label: 'Grabt app, free'}, {value: 'app+sms', label: 'Grabt app and text message'}, {value: 'app+wa', label: 'Grabt app and WhatsApp'}, {value: 'app+sms+wa', label: 'App, text and WhatsApp'}];
function newPage(ctx, params) {
  const s = draftState(ctx, params);
  return formShell({back: INSIGHTS, title: 'New message', lead: 'Only customers who agreed to messages get it.',
    cards: formCard('Who', grid(choiceField({id: 'g', label: 'Audience', value: s.group, options: s.sendable.map(g => ({value: g.id, label: `${g.name} · ${M.agreed(M.membersOf(ctx.S, g.id)).length} agreed`}))}))) +
      formCard('What and how', grid(text(params, 'msg', 'Message', '', {helper: s.error ? '' : '160 letters. The business name is added.', error: s.error}) + choiceField({id: 'how', label: 'Send by', value: s.how, options: HOW}))) +
      formCard('When', grid(choiceField({id: 'when', label: 'Send', value: s.when, options: [{value: 'now', label: 'Now'}, {value: 'later', label: 'Later'}]}) +
        (s.when === 'later' ? choiceField({id: 'day', label: 'On', value: s.day, options: ['2026-10-19', '2026-10-20', '2026-10-22', '2026-10-25'].map(d => ({value: d, label: showDate(d)}))}) : ''))),
    main: button({label: 'Preview', variant: 'primary', route: 'f76.preview', query: keep(s), disabled: !s.ok || !may()})});
}
function previewPage(ctx, params) {
  const s = draftState(ctx, params);
  if (!s.ok) return newPage(ctx, params);
  const all = M.membersOf(ctx.S, s.group).length;
  return recordPage(pageHead({back: {label: 'New message', route: 'f76.new', query: keep(s)}, title: 'Check before sending', lead: 'Nothing is sent until you press Send.',
    mainHtml: button({label: s.when === 'now' ? 'Send now' : 'Schedule it', variant: 'primary', route: 'f76.send-saving', query: {...keep(s), run: '1'}, disabled: !may() || !s.enough, lead: 'send'}),
    menuHtml: moreMenu('page-more', 'Message actions', [{label: 'Save as a draft', icon: 'file', route: 'f76.send-saving', query: {...keep(s), run: '1', draft: '1'}}])}),
    s.enough ? '' : notice({title: `This needs ${s.cost} ${s.cost === 1 ? 'credit' : 'credits'} and you have ${s.m.credits}.`, action: button({label: 'Buy credits', variant: 'secondary', compact: true, route: 'f76.credits'})}),
    part('reads', 'How it reads', '', factsPanel([['Message', `Al Noor Markets: ${s.text}`]])),
    part('cost', 'Who and what it costs', '', factsPanel([['To', `${s.people} customers who agreed`], ['Send by', HOW.find(h => h.value === s.how).label], ['Credits used', String(s.cost)], ['Credits after', s.enough ? `${s.m.credits - s.cost}` : 'Not enough'],
      ['Not reached', `${all - s.people} did not agree`], ['When', s.when === 'now' ? 'Now' : showDate(s.day)]])));
}
function messagesPage(ctx, params) {
  const m = M.loadMessaging();
  const rows = m.messages.map(x => ({cells: [nameCell({title: x.text, sub: `${x.channels.map(c => M.CHANNEL[c]).join(', ')} · to ${M.groupOf(x.group).name}`}), textCell(x.at ? `${showDate(x.at)}, ${x.time}` : '—'),
    numCell(x.of ? `${x.reached} of ${x.of}` : '—'), numCell(x.of ? String(x.orders) : '—'), statusCell(M.MESSAGE_STAGE[x.status])]}));
  return customersList(ctx, 'messages',
    wide('msgs', 'Messages', '', pagedTable({label: 'Messages', page: params.get('page'), noun: ['message', 'messages'], cols: [['Message', 'minmax(0,1.8fr)'], ['Sent', 'minmax(0,1fr)'], ['Reached', 'minmax(0,0.7fr)'], ['Orders after', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,0.9fr)']],
      rows, empty: {title: 'No message yet', text: 'Send one to a group of customers.', lead: 'bell'}})), {main: newButton(''), dots: [{label: 'Message credits', icon: 'card', route: 'f76.credits'}]});
}
function requestsPage(ctx, params) {
  return recordPage(pageHead({back: OFFERS, title: 'Requests for offers', lead: 'Shoppers who asked from your store page. Answer with one of your offers.'}),
    wide('asks', 'Requests', '', requestsTable(params)));
}

// ---------- customers asking for offers ----------
const mine = () => requests().filter(r => r.store === OWN_STORE);
// The offers a shopper can buy now from this store.
const liveNow = ctx => {
  const O = loadOffers();
  return SHOP_ITEMS.map(code => ({code, o: O.offers.find(o => o.batch === inventoryCodeOf(code) && isLive(o, ctx.demo))})).filter(x => x.o)
    .map(x => ({code: x.code, rate: x.o.rate, name: (batchOf(ctx.demo, inventoryCodeOf(x.code)) || {}).product || productOf(ctx, inventoryCodeOf(x.code)).name}));
};
function requestsTable(params) {
  const rows = mine().map(r => ({cells: [nameCell({title: r.name, sub: r.note || 'No note'}), textCell(showDate(r.on)), textCell(r.offer ? `${r.offer.name}, ${r.offer.rate}% off` : '—'), statusCell(REQUEST_STAGE[r.status]),
    menuCell(`or-${r.id}`, `Actions for ${r.name}`, r.status === 'waiting' && may() ? [{label: 'Answer', icon: 'send', route: 'f76.answer', query: {r: r.id}}] : [])]}));
  return pagedTable({label: 'Requests for offers', page: params.get('rp'), param: 'rp', noun: ['request', 'requests'], cols: [['Customer', 'minmax(0,1.6fr)'], ['Asked', 'minmax(0,0.9fr)'], ['Answer', 'minmax(0,1.3fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
    rows, empty: {title: 'Nobody has asked', text: 'Requests from your store page show here.', lead: 'bell'}});
}
const ASKS_BACK = {label: 'Requests for offers', route: 'f76.requests'};
function answerPage(ctx, params) {
  const r = mine().find(x => x.id === params.get('r'));
  if (!r || r.status !== 'waiting') return missingPage({back: ASKS_BACK, title: 'Nothing to answer', text: 'This request was answered or has expired.'});
  const offers = liveNow(ctx), pick = params.get('offer') || '';
  const field = choiceField({id: 'offer', label: 'Your answer', value: pick, placeholder: 'Choose an offer', search: true, searchLabel: 'Search offers',
    options: [...offers.map(o => ({value: o.code, label: `${o.name} · ${o.rate}% off`})), {value: 'none', label: 'We have no offer now'}]});
  return formShell({back: ASKS_BACK, title: `Answer ${r.name}`, lead: r.note || 'Asked for offers.', cards: formCard('Offer', grid(field), 'The customer gets one notification with your answer.'),
    main: button({label: 'Send answer', variant: 'primary', route: 'f76.answer-saving', query: {r: r.id, offer: pick, run: '1'}, disabled: !pick || !may()})});
}

// ---------- how messages are sent (Settings, Integrations) ----------
const INTEGRATIONS = {label: 'Connections', route: 'f60.integrations-home'};
function messagingPage(ctx) {
  const m = M.loadMessaging();
  const rows = [['Grabt app notifications', 'Always on', 'Included', ''], ['Text messages', m.sms.mode === 'grabt' ? 'Sent through Grabt credits' : `Your own account: ${m.sms.provider}`, m.sms.mode === 'grabt' ? `${m.credits} credits left` : m.sms.sender, 'sms'],
    ['WhatsApp', m.wa.mode === 'grabt' ? 'Sent through Grabt credits' : 'Your own WhatsApp Business account', m.wa.mode === 'grabt' ? `${m.credits} credits left` : maskPhone(m.wa.sender), 'wa']]
    .map(([name, how, account, c]) => ({cells: [nameCell({title: name, sub: how, ...(c ? {route: 'f76.setup', query: {c}} : {})}), statusCell(['success', 'Connected']), textCell(account)]}));
  return recordPage(pageHead({back: INTEGRATIONS, title: 'Messaging', lead: 'How your messages to customers are sent.', mainHtml: owns() ? button({label: 'Buy credits', variant: 'primary', route: 'f76.credits', lead: 'card'}) : ''}),
    wide('messaging', 'Channels', 'Choose Grabt or your own account for each.', pagedTable({label: 'Messaging', cols: [['Channel', 'minmax(0,1.8fr)'], ['Status', 'minmax(0,0.8fr)'], ['Account', 'minmax(0,1.2fr)']], rows, noun: ['channel', 'channels'], empty: {title: 'No channel', text: ''}})));
}
function setupState(params) {
  const c = params.get('c') === 'wa' ? 'wa' : 'sms', m = M.loadMessaging(), now = m[c];
  const s = {c, m, mode: val(params, 'mode', now.mode), provider: val(params, 'prov', now.provider || 'Unifonic'), sender: val(params, 'sender', now.sender || ''), key: val(params, 'key', '')};
  s.ok = s.mode === 'grabt' || (s.sender.trim().length >= 3 && s.key.trim().length >= 6);
  return s;
}
function setupPage(ctx, params) {
  const s = setupState(params), name = s.c === 'wa' ? 'WhatsApp' : 'Text messages';
  const own = s.mode !== 'own' ? '' : formCard('Your account', grid((s.c === 'sms' ? choiceField({id: 'prov', label: 'Provider', value: s.provider, options: ['Unifonic', 'Twilio', 'Another provider'].map(v => ({value: v, label: v}))}) : '') +
    text(params, 'sender', s.c === 'wa' ? 'WhatsApp Business number' : 'Sender name', s.sender, {helper: s.c === 'wa' ? 'From your Meta Business account.' : 'What customers see as the sender.'}) + text(params, 'key', s.c === 'wa' ? 'Access token' : 'Key', '', {helper: 'It is kept safe and never shown again.'})));
  return formShell({back: {label: 'Messaging', route: 'f76.messaging'}, title: `Set up ${name}`, lead: 'A test message goes to your own phone when you save.',
    cards: formCard('Who sends', grid(choiceField({id: 'mode', label: 'Sent by', value: s.mode, options: [{value: 'grabt', label: 'Grabt, paid from credits'}, {value: 'own', label: 'Your own account'}]}))) + own,
    main: button({label: 'Save changes', variant: 'primary', route: 'f76.setup-saving', query: {c: s.c, mode: s.mode, prov: s.provider, sender: s.sender, key: s.key, run: '1'}, disabled: !s.ok || !owns()})});
}
function creditsPage(ctx, params) {
  const m = M.loadMessaging(), pick = M.BUNDLES.find(b => b.id === val(params, 'bundle', '2000')) || M.BUNDLES[1];
  const rows = m.log.map(x => ({cells: [textCell(showDate(x.on)), textCell(x.what), numCell(x.credits > 0 ? `+${x.credits.toLocaleString('en-US')}` : `−${-x.credits}`)]}));
  return recordPage(pageHead({back: {label: 'Messaging', route: 'f76.messaging'}, title: 'Messaging credits', lead: 'Used when Grabt sends messages for you.'}),
    factsPanel([['Credits left', m.credits.toLocaleString('en-US')], ['Text message', 'SAR 0.12'], ['WhatsApp through Grabt', 'SAR 0.30'], ['Grabt app notification', 'Free']]),
    owns() ? formCard('Bundle to buy', grid(choiceField({id: 'bundle', label: 'Bundle', value: pick.id, options: M.BUNDLES.map(b => ({value: b.id, label: `${b.credits.toLocaleString('en-US')} credits · SAR ${b.price.toLocaleString('en-US')}`}))}))) + formFooter({route: 'f76.messaging'}, button({label: 'Buy credits', variant: 'primary', open: 'buy', lead: 'card'})) : '',
    wide('log', 'Credits history', 'Bought and used.', pagedTable({label: 'Credits history', page: params.get('page'), noun: ['entry', 'entries'], cols: [['Date', 'minmax(0,1fr)'], ['What', 'minmax(0,2fr)'], ['Credits', 'minmax(0,0.7fr)']], rows, empty: {title: 'Nothing yet', text: ''}})),
    ask({id: 'buy', title: `Buy ${pick.credits.toLocaleString('en-US')} credits?`, text: `SAR ${pick.price.toLocaleString('en-US')} is charged to the card on your plan.`, yes: {label: 'Buy credits', route: 'f76.buy-saving', query: {bundle: pick.id, run: '1'}}}));
}

// ---------- the writes ----------
const WRITES = {
  'f76.answer-saving': (ctx, params) => {
    const pick = params.get('offer'), o = pick === 'none' ? null : liveNow(ctx).find(x => x.code === pick);
    if (params.get('run') !== '1' || !may() || !(o || pick === 'none')) { goTo('f76.answer', {r: params.get('r') || ''}); return; }
    answer(params.get('r'), o ? {code: o.code, name: o.name, rate: o.rate} : null, CURRENT_USER.name);
    goTo('f76.requests', {saved: 'answered'});
  },
  'f76.send-saving': (ctx, params) => {
    const s = draftState(ctx, params), draft = params.get('draft') === '1';
    if (params.get('run') !== '1' || !may() || !s.ok || (!draft && !s.enough)) { goTo('f76.new', keep(s)); return; }
    const msg = M.send(s.m, {text: s.text.trim(), group: s.group, channels: s.channels, people: s.people, later: s.when === 'later', when: s.day, draft});
    goTo('f76.messages', {saved: msg.status});
  },
  'f76.setup-saving': (ctx, params) => {
    const s = setupState(params);
    // The key is never kept: only that the account is connected.
    if (params.get('run') === '1' && owns() && s.ok) { s.m[s.c] = s.mode === 'grabt' ? {mode: 'grabt', provider: '', sender: ''} : {mode: 'own', provider: s.provider, sender: s.sender.trim()}; M.saveMessaging(s.m); }
    goTo('f76.messaging', {saved: 'setup'});
  },
  'f76.buy-saving': (ctx, params) => { if (params.get('run') === '1' && owns()) M.buy(M.loadMessaging(), params.get('bundle')); goTo('f76.credits', {saved: 'bought'}); },
};
const PAGES = {'f76.answer': answerPage, 'f76.requests': requestsPage, 'f76.insights': insightsPage, 'f76.group': groupPage, 'f76.new': newPage, 'f76.preview': previewPage, 'f76.messages': messagesPage, 'f76.messaging': messagingPage, 'f76.setup': setupPage, 'f76.credits': creditsPage};
function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (WRITES[route]) { WRITES[route](ctx, params); return; }
    showMain((PAGES[route] || insightsPage)(ctx, params));
    setToast(TOASTS[params.get('saved')] || '');
    ready();
  });
}
mount({defaultRoute: 'f76.insights', render});
