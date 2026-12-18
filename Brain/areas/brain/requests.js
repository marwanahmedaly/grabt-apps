// Requests: website messages, demo requests and job applications, each with its own page and the answer on it.
import {notice} from '../../components/ui.js';
import {nameCell, part, panel, wide, moreMenu} from '../../components/retail-parts.js';
import {textCell, numCell, statusCell, factsPanel, historyTable, recordHead, recordPage, missingPage} from '../../components/list-parts.js';
import * as B from '../../components/brain-data.js';
import {linkTabs} from '../../components/ui.js';
import {head, section, listOf, mainButton, textLink, confirmWindow, toForm, cannot} from './frame.js';

export const MESSAGE = {new: ['warning', 'To answer'], answered: ['success', 'Handled'], closed: ['neutral', 'Closed']};
export const DEMO = {new: ['warning', 'To answer'], scheduled: ['neutral', 'Scheduled'], done: ['success', 'Done'], cancelled: ['neutral', 'Cancelled']};
export const APPLICATION = {new: ['warning', 'To review'], interview: ['neutral', 'Scheduled'], hired: ['success', 'Done'], rejected: ['neutral', 'Rejected']};
const options = map => Object.entries(map).map(([k, v]) => [k, v[1]]);
const TABS = [['messages', 'Messages'], ['chats', 'Chats'], ['demos', 'Demos'], ['jobs', 'Job applications']];
// The tabs of Requests; Chats is its own page (the console), the others are lists on b.requests.
export const requestTabs = (active, badge) => `<div id="sections">${linkTabs({label: 'Request sections', active, items: TABS.map(([key, label]) => ({key, label, route: key === 'chats' ? 'b.chats' : 'b.requests', query: key === 'chats' ? {} : {tab: key}, badge: badge[key] || 0}))})}</div>`;
export const requestBadges = () => { const D = B.load(); return {messages: B.allMessages().filter(m => m.status === 'new').length, chats: B.chatsToAnswer(), demos: D.demos.filter(d => d.status === 'new' && B.here(d.country)).length, jobs: D.applications.filter(a => a.status === 'new').length}; };
const jobTitle = id => B.load().jobs.find(j => j.id === id)?.title || '—';

export function requestsPage(params) {
  const tab = ['messages', 'demos', 'jobs'].includes(params.get('tab')) ? params.get('tab') : 'messages', D = B.load();
  const demos = D.demos.filter(d => B.here(d.country));
  const base = {params, route: 'b.requests', query: {tab}};
  let body = '';
  if (tab === 'messages') {
    body = listOf({...base, label: 'Messages', search: 'Search name or words', noun: ['message', 'messages'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(MESSAGE)}, {id: 'k', label: 'From', all: 'Everyone', options: ['Store', 'Partner', 'Other']}],
      cols: [['From', 'minmax(0,1.4fr)'], ['Message', 'minmax(0,2.6fr)'], ['Day', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows: B.allMessages().map(m => ({text: `${m.name} ${m.from} ${m.text}`, f: {st: m.status, k: m.topic}, cells: [nameCell({title: m.name, sub: m.from || m.topic, route: 'b.message', query: {id: m.id}}), textCell(m.text), textCell(B.day(m.on)), statusCell(MESSAGE[m.status])]})),
      empty: {title: 'No message', text: 'Messages from the website show here. Shoppers write in Chats.', lead: 'inbox'}});
  } else if (tab === 'demos') {
    body = listOf({...base, label: 'Demo requests', search: 'Search company or name', noun: ['request', 'requests'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(DEMO)}],
      cols: [['Company', 'minmax(0,1.8fr)'], ['Country', 'minmax(0,1fr)'], ['Branches', 'minmax(0,0.7fr)'], ['Asked', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows: demos.map(d => ({text: `${d.company} ${d.name}`, f: {st: d.status}, cells: [nameCell({title: d.company, sub: `${d.name}, ${d.role.toLowerCase()}`, route: 'b.demo', query: {id: d.id}}), textCell(B.COUNTRIES[d.country].name), numCell(d.branches), textCell(B.day(d.on)), statusCell(DEMO[d.status])]})),
      empty: {title: 'No demo request', text: 'Requests for a demo show here.', lead: 'calendar'}});
  } else {
    body = listOf({...base, label: 'Job applications', search: 'Search name or job', noun: ['application', 'applications'], filters: [{id: 'st', label: 'Status', all: 'All statuses', options: options(APPLICATION)}, {id: 'job', label: 'Job', all: 'All jobs', options: D.jobs.filter(j => D.applications.some(a => a.job === j.id)).map(j => [j.id, j.title])}],
      cols: [['Name', 'minmax(0,1.8fr)'], ['Job', 'minmax(0,1.8fr)'], ['Applied', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.8fr)']],
      rows: D.applications.map(a => ({text: `${a.name} ${jobTitle(a.job)}`, f: {st: a.status, job: a.job}, cells: [nameCell({title: a.name, sub: a.id, route: 'b.application', query: {id: a.id}}), textCell(jobTitle(a.job)), textCell(B.day(a.on)), statusCell(APPLICATION[a.status])]})),
      empty: {title: 'No application', text: 'Applications for a job opening show here.', lead: 'users'}});
  }
  return section(head('Requests', {menu: [{label: 'Job openings', icon: 'file', route: 'b.settings', query: {tab: 'jobs'}}].filter(() => B.areas().includes('settings'))}) + requestTabs(tab, requestBadges()) + body);
}

const back = tab => ({label: 'Requests', route: 'b.requests', query: {tab}});

export function messagePage(params) {
  const m = B.messageOf(params.get('id'));
  if (!m) return missingPage(back('messages'), 'Message not found', 'Open it from Requests.');
  const may = B.may('requests.handle'), store = B.allStores().find(s => s.name === m.from);
  const top = recordHead({back: back('messages'), title: m.name, state: MESSAGE[m.status], line: `${m.from || m.topic} · ${B.day(m.on)}`,
    mainHtml: may && m.status !== 'closed' ? mainButton('Answer', 'b.form', {f: 'reply', id: m.id}, 'send') : '',
    menuHtml: moreMenu('page-more', 'Message actions', [store && {label: 'Open the store', icon: 'store', route: 'b.store', query: {id: store.id}}, may && m.status !== 'closed' && {label: 'Close without answering', icon: 'x', route: 'b.message', query: {id: m.id, do: 'close'}}])});
  const said = part('said', 'Message', 'Sent from the website or the app.', factsPanel([['From', m.name], ['Business', m.from || 'None given'], ['What they wrote', m.text]]));
  return recordPage(top, may ? '' : cannot('requests.handle'), said, m.replies.length ? historyTable(m.replies.map(r => ({what: r.text, when: r.on, by: r.by})), {title: 'Answers', text: 'What was sent back.', units: false}) : '');
}

export function demoPage(params) {
  const d = B.load().demos.find(x => x.id === params.get('id'));
  if (!d) return missingPage(back('demos'), 'Demo request not found', 'Open it from Requests.');
  const may = B.may('requests.handle');
  const main = !may ? '' : d.status === 'new' ? mainButton('Book the demo', 'b.form', {f: 'demo', id: d.id}, 'calendar') : d.status === 'scheduled' ? mainButton('Mark as done', 'b.demo', {id: d.id, do: 'demo', to: 'done'}) : '';
  const top = recordHead({back: back('demos'), title: d.company, state: DEMO[d.status], line: `${d.name} · ${B.day(d.on)}`, mainHtml: main,
    menuHtml: moreMenu('page-more', 'Demo actions', !may ? [] : [d.status === 'scheduled' && {label: 'Change the day', icon: 'calendar', ...toForm('demo', {id: d.id})}, d.status === 'done' && {label: 'Add store', icon: 'plus', ...toForm('store', {v_name: d.company, v_country: d.country})}, ['new', 'scheduled'].includes(d.status) && {label: 'Cancel request', icon: 'x', route: 'b.demo', query: {id: d.id, do: 'demo', to: 'cancelled'}, danger: true}])});
  const about = part('about', 'Who asked', '', factsPanel([['Name', d.name], ['Role', d.role], ['Country', B.COUNTRIES[d.country].name], ['Branches', String(d.branches)], ['Demo day', d.when ? B.day(d.when) : 'Not booked'], ['Note', d.note || 'None']]));
  return recordPage(top, may ? '' : cannot('requests.handle'), about);
}

export function applicationPage(params) {
  const a = B.load().applications.find(x => x.id === params.get('id'));
  if (!a) return missingPage(back('jobs'), 'Application not found', 'Open it from Requests.');
  const may = B.may('requests.handle');
  const main = !may ? '' : a.status === 'new' ? mainButton('Invite to interview', 'b.application', {id: a.id, do: 'app', to: 'interview'}, 'send') : a.status === 'interview' ? mainButton('Mark as hired', 'b.application', {id: a.id, do: 'app', to: 'hired'}) : '';
  const top = recordHead({back: back('jobs'), title: a.name, state: APPLICATION[a.status], line: `${jobTitle(a.job)} · ${B.day(a.on)}`, mainHtml: main,
    menuHtml: moreMenu('page-more', 'Application actions', !may ? [] : [{label: 'Add note', icon: 'file', ...toForm('appnote', {id: a.id})}, ['new', 'interview'].includes(a.status) && {label: 'Reject', icon: 'x', route: 'b.application', query: {id: a.id, do: 'app', to: 'rejected'}, danger: true}])});
  const about = part('about', 'Application', 'What they sent. In this prototype, no file is kept.', factsPanel([['Job', jobTitle(a.job)], ['Applied', B.day(a.on)], ['Note', a.note || 'None']]));
  return recordPage(top, may ? '' : cannot('requests.handle'), about);
}
