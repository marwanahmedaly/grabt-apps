// Grabt's own pages: Team, Messages, Settings (countries, cities, pricing rules, job openings) and Activity.
import {button, notice} from '../../components/ui.js';
import {nameCell, part, panel, wide, moreMenu} from '../../components/retail-parts.js';
import {textCell, numCell, statusCell, menuCell, factsPanel, pagedTable, recordHead, recordPage, missingPage} from '../../components/list-parts.js';
import * as B from '../../components/brain-data.js';
import {head, section, tabRow, listOf, mainButton, textLink, toForm, cannot, confirmWindow} from './frame.js';

const MEMBER = {active: ['success', 'Active'], invited: ['neutral', 'Invited'], inactive: ['neutral', 'Inactive']};
const SEND = {sent: ['success', 'Done'], scheduled: ['neutral', 'Scheduled'], draft: ['neutral', 'Draft']};
const JOB = {published: ['success', 'Published'], draft: ['neutral', 'Draft'], closed: ['neutral', 'Closed']};

export function teamPage(params) {
  const tab = params.get('tab') === 'roles' ? 'roles' : 'members', D = B.load(), may = B.may('team.manage'), me = B.me();
  const body = tab === 'members'
    ? listOf({params, route: 'b.team', query: {tab}, label: 'Members', search: 'Search name or email', noun: ['member', 'members'],
      filters: [{id: 'st', label: 'Status', all: 'All statuses', options: Object.entries(MEMBER).map(([k, v]) => [k, v[1]])}, {id: 'r', label: 'Role', all: 'All roles', options: Object.entries(B.ROLES).map(([k, v]) => [k, v.name])}],
      cols: [['Name', 'minmax(0,1.8fr)'], ['Role', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: D.team.map(t => ({text: `${t.name} ${t.email}`, f: {st: t.status, r: t.role}, cells: [textCell(t.name, t.email), textCell(B.ROLES[t.role].name), statusCell(MEMBER[t.status]),
        menuCell(`member-${t.id}`, `Actions for ${t.name}`, !may || t.id === me.id ? [] : [{label: 'Change role', icon: 'pencil', ...toForm('role', {id: t.id})}, t.status === 'inactive' ? {label: 'Give access back', icon: 'undo', route: 'b.team', query: {do: 'member', id: t.id, to: 'active'}} : {label: 'Remove access', icon: 'x', route: 'b.team', query: {do: 'member', id: t.id, to: 'inactive'}, danger: true}])]})),
      empty: {title: 'No member yet', text: 'Invite the first person.', lead: 'users'}})
    : pagedTable({label: 'Roles', noun: ['role', 'roles'], cols: [['Role', 'minmax(0,1fr)'], ['May do', 'minmax(0,3fr)'], ['People', 'minmax(0,0.6fr)']],
      rows: Object.entries(B.ROLES).map(([k, r]) => ({cells: [textCell(r.name), textCell(r.does), numCell(D.team.filter(t => t.role === k && t.status === 'active').length)]}))});
  return section(head('Team', {lead: 'People of Grabt', main: may ? mainButton('Invite', 'b.form', {f: 'member'}, 'plus') : ''}) + tabRow('Team sections', 'b.team', [['members', 'Members', 0], ['roles', 'Roles', 0]], tab) + (may ? '' : cannot('team.manage')) + body);
}

export function messagesPage(params) {
  const tab = params.get('tab') === 'planned' ? 'planned' : 'sent', D = B.load(), may = B.may('message.send');
  const list = D.sends.filter(m => (tab === 'sent' ? m.status === 'sent' : m.status !== 'sent'));
  const body = listOf({params, route: 'b.messages', query: {tab}, label: 'Messages', search: 'Search title', noun: ['message', 'messages'], filters: tab === 'planned' ? [{id: 'st', label: 'Status', all: 'All statuses', options: [['scheduled', 'Scheduled'], ['draft', 'Draft']]}] : [],
    cols: [['Message', 'minmax(0,2fr)'], ['To', 'minmax(0,1.8fr)'], ['Day', 'minmax(0,0.9fr)'], ['People', 'minmax(0,0.6fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
    rows: list.map(m => ({text: `${m.title} ${m.audience}`, f: {st: m.status}, cells: [textCell(m.title, m.text), textCell(m.audience), textCell(m.on ? B.day(m.on) : 'Not set'), numCell(m.status === 'draft' ? '—' : m.count), statusCell(SEND[m.status]),
      menuCell(`send-${m.id}`, `Actions for ${m.title}`, !may ? [] : m.status === 'sent' ? [{label: 'Use again', icon: 'copy', ...toForm('send', {v_audience: m.audience, v_title: m.title, v_text: m.text})}] : [{label: 'Edit', icon: 'pencil', ...toForm('send', {id: m.id})}, {label: 'Remove', icon: 'trash', route: 'b.messages', query: {tab, do: 'drop', id: m.id}, danger: true}])]})),
    empty: tab === 'sent' ? {title: 'Nothing sent yet', text: 'Messages you send to stores or shoppers show here.', lead: 'send'} : {title: 'Nothing planned', text: 'Drafts and planned messages show here.', lead: 'calendar'}});
  return section(head('Messages', {lead: 'Notifications to stores and shoppers', main: may ? mainButton('New message', 'b.form', {f: 'send'}, 'send') : ''}) + tabRow('Message sections', 'b.messages', [['sent', 'Sent', 0], ['planned', 'Planned', 0]], tab) + (may ? '' : cannot('message.send')) + body);
}

const SET_TABS = [['countries', 'Countries'], ['places', 'Cities and areas'], ['pricing', 'Automatic price drops'], ['jobs', 'Job openings']];
export function settingsPage(params) {
  const tab = SET_TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'countries', D = B.load(), may = B.may('settings.edit');
  let body = '', main = '';
  if (tab === 'countries') {
    const c = B.country() === 'all' ? (params.get('c') === 'EG' ? 'EG' : 'SA') : B.country(), s = D.settings[c], money = v => B.money(v, c), lim = B.feeTerms().serviceLimits[c], launch = (now, list) => (list > now ? `${money(now)} (was ${money(list)})` : money(now));
    const edit = part_ => (may ? button({label: 'Edit', route: 'b.form', query: {f: part_, id: c}, lead: 'pencil', aria: `Edit ${({tiers: 'the commission', share: 'the delivery office share', service: 'the shopper service fee', fees: 'VAT and ads', plans: 'the yearly fee', delivery: 'orders and delivery', payments: 'payments and payouts'})[part_]}`}) : '');
    const pick = B.country() === 'all' ? `<div class="toolbar">${button({label: 'Saudi Arabia', set: 'c=SA'})}${button({label: 'Egypt', set: 'c=EG'})}</div>` : '';
    body = pick +
      part('plans', `1. Yearly fee in ${B.COUNTRIES[c].name}`, 'Paid once a year for every branch and warehouse. The launch price is shown with its list price.', factsPanel([['Each branch or warehouse', launch(B.priceOf(c), B.feeTerms().listYearly[c])], ['Each extra user', launch(B.feeTerms().extraUser[c], B.feeTerms().listExtraUser[c])], ['Users included in each', String(B.feeTerms().freeUsers[c])], ['Launch discount', `${B.feeTerms().discount[c]}%`], ['Free trial', B.plural(s.trial, 'day')], ['To pay after a failed payment', B.plural(s.grace, 'day')]]), edit('plans')) +
      part('tiers', '2. Commission', 'What a store pays on a marketplace sale, by how much the product is discounted. The same in both countries. A store may have its own deal.', factsPanel(B.feeTerms().tiers.map(r => [r.label, `${r.rate}%`])), edit('tiers')) +
      part('office', '3. Delivery office share', 'What Grabt takes from each delivery an office makes. An office may have its own share.', factsPanel([['Share of each delivery', `${B.feeTerms().officeShare}%`]]), edit('share')) +
      part('service', '4. Shopper service fee', 'Paid by the shopper on each order.', factsPanel([['Service fee', `${B.feeTerms().serviceFee}% of the order`], ['Least on one order', money(lim.min)], ['Most on one order', money(lim.max)]]), edit('service')) +
      part('fees', 'VAT and ads', '', factsPanel([['VAT', `${s.vat}%`], ['Ad plan a month', money(s.adPrice)]]), edit('fees')) +
      part('delivery', 'Orders and delivery', '', factsPanel([['Delivery fee', money(s.delivery)], ['Smallest order', money(s.minOrder)]]), edit('delivery')) +
      part('payments', 'Payments and payouts', '', factsPanel([['Shoppers pay by', s.methods.join(', ')], ['Payout approval', 'One person']]), edit('payments'));
  } else if (tab === 'places') {
    main = may ? mainButton('Add city', 'b.form', {f: 'city'}, 'plus') : '';
    body = listOf({params, route: 'b.settings', query: {tab}, label: 'Cities', search: 'Search city', noun: ['city', 'cities'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: [['on', 'Open'], ['off', 'Closed']]}, {id: 'c', label: 'Country', all: 'All countries', options: Object.entries(B.COUNTRIES).map(([k, v]) => [k, v.name])}],
      cols: [['City', 'minmax(0,2fr)'], ['Country', 'minmax(0,1fr)'], ['Areas', 'minmax(0,0.7fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: D.cities.filter(c => B.here(c.country)).map(c => ({text: c.name, f: {st: c.active ? 'on' : 'off', c: c.country}, cells: [textCell(c.name), textCell(B.COUNTRIES[c.country].name), numCell(c.areas), statusCell(c.active ? ['success', 'Open'] : ['neutral', 'Closed']),
        menuCell(`city-${c.id}`, `Actions for ${c.name}`, may ? [{label: c.active ? 'Close to shoppers' : 'Open to shoppers', icon: c.active ? 'pause' : 'check', route: 'b.settings', query: {tab, do: 'city', id: c.id, to: c.active ? 'off' : 'on'}}] : [])]})),
      empty: {title: 'No city yet', text: 'Add a city for shoppers to choose.', lead: 'pin'}});
  } else if (tab === 'pricing') {
    const p = D.pricing;
    body = part('pricing', 'Automatic price drops', 'How Grabt lowers a price as the date comes closer, for stores that turn it on.', factsPanel([['Highest discount', `${p.maxDiscount}%`], ['Looks again every', B.plural(p.stepMinutes, 'minute')], ['Fire offer in the last', B.plural(p.fireHours, 'hour')], ['Margin kept above cost', `${p.safetyMargin}%`]]), may ? button({label: 'Edit', route: 'b.form', query: {f: 'pricing'}, lead: 'pencil', aria: 'Edit pricing rules'}) : '') +
      part('alerts', 'Deal alerts', 'Who is told about a new low price.', factsPanel([['People told about one offer', String(p.likelyBuyers)], ['Alerts to one person a day', String(p.dailyAlerts)]]));
  } else {
    main = may ? mainButton('New opening', 'b.form', {f: 'job'}, 'plus') : '';
    body = listOf({params, route: 'b.settings', query: {tab}, label: 'Job openings', search: 'Search job', noun: ['opening', 'openings'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: Object.entries(JOB).map(([k, v]) => [k, v[1]])}],
      cols: [['Job', 'minmax(0,2fr)'], ['Department', 'minmax(0,1.3fr)'], ['Place', 'minmax(0,1fr)'], ['Applications', 'minmax(0,0.8fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
      rows: D.jobs.map(j => ({text: `${j.title} ${j.department}`, f: {st: j.status}, cells: [textCell(j.title), textCell(j.department), textCell(j.place), numCell(D.applications.filter(a => a.job === j.id).length), statusCell(JOB[j.status]), menuCell(`job-${j.id}`, `Actions for ${j.title}`, may ? [{label: 'Edit', icon: 'pencil', ...toForm('job', {id: j.id})}] : [])]})),
      empty: {title: 'No job opening', text: 'Openings you publish show on the website.', lead: 'users'}});
  }
  // Parts one under the other are spaced as on a record page.
  if (tab === 'countries' || tab === 'pricing') body = `<div class="record-page">${body}</div>`;
  return section(head('Settings', {lead: 'How Grabt works in each country', main}) + tabRow('Settings sections', 'b.settings', SET_TABS.map(([k, l]) => [k, l, 0]), tab) + (may ? '' : cannot('settings.edit')) + body);
}

export function activityPage(params) {
  const D = B.load(), all = B.activityOf().filter(a => !a.store || B.here(B.storeOf(a.store).country));
  const modules = [...new Set(all.map(a => a.module))].sort();
  return section(head('Activity', {lead: 'Every change made by Grabt’s team'}) +
    listOf({params, route: 'b.activity', label: 'Activity', search: 'Search what, store or reason', noun: ['entry', 'entries'],
      filters: [{id: 'm', label: 'Area', all: 'All areas', options: modules}, {id: 'p', label: 'Person', all: 'Everyone', options: [...new Set(all.map(a => a.by))]}],
      cols: [['What happened', 'minmax(0,2.4fr)'], ['Store', 'minmax(0,1.3fr)'], ['Area', 'minmax(0,0.9fr)'], ['When', 'minmax(0,1fr)'], ['By', 'minmax(0,1fr)']],
      rows: all.map(a => ({text: `${a.what} ${a.store ? B.nameOfStore(a.store) : ''} ${a.reason}`, f: {m: a.module, p: a.by}, cells: [textCell(a.what, a.reason), a.store ? nameCell({title: B.nameOfStore(a.store), route: 'b.store', query: {id: a.store}}) : textCell('—'), textCell(a.module), textCell(B.day(a.on), a.at), textCell(a.by)]})),
      empty: {title: 'Nothing recorded yet', text: 'Each change shows here with who made it.', lead: 'history'}}));
}
