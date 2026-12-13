// Messages to customers (owner, 12 Dec 2026, package 4): the groups worked out from how people buy, the messages sent, and the credits Grabt's
// sending is paid from. Only customers who agreed to marketing messages are ever reached. Sending is simulated.
import {salesOfCustomer, lastVisitOf, spendOf, TODAY_ISO} from './sales-data.js';

const KEY = 'grabt.demo.messaging.v1';
export const COST = {app: 0, sms: 0.12, wa: 0.3};
export const CHANNEL = {app: 'Grabt app', sms: 'Text message', wa: 'WhatsApp'};
export const BUNDLES = [{id: '500', credits: 500, price: 500}, {id: '2000', credits: 2000, price: 1900}, {id: '5000', credits: 5000, price: 4500}];
export const MESSAGE_STAGE = {sent: ['success', 'Sent'], partial: ['warning', 'Partial'], scheduled: ['info', 'Scheduled'], draft: ['neutral', 'Draft']};

const seed = () => ({
  credits: 640,
  log: [{on: '2026-10-16', what: 'Message “New this week”: 340 texts', credits: -41}, {on: '2026-10-01', what: 'Bought 2,000 credits', credits: 2000}],
  messages: [
    {id: 'MSG-4', text: 'Flu season: ask us about vitamins.', at: '2026-10-20', time: '10:00', group: 'returning', channels: ['app', 'sms'], reached: 0, of: 0, orders: 0, status: 'scheduled'},
    {id: 'MSG-3', text: 'Weekend offer for our regular customers.', at: '', time: '', group: 'top', channels: ['app'], reached: 0, of: 0, orders: 0, status: 'draft'},
    {id: 'MSG-2', text: 'New this week at the store.', at: '2026-10-16', time: '18:00', group: 'top', channels: ['app', 'sms', 'wa'], reached: 301, of: 340, orders: 22, status: 'partial'},
    {id: 'MSG-1', text: 'We miss you. 15% off until Friday.', at: '2026-10-14', time: '09:30', group: 'lost', channels: ['app', 'sms'], reached: 3, of: 3, orders: 1, status: 'sent'},
  ],
  sms: {mode: 'grabt', provider: '', sender: ''},
  wa: {mode: 'own', sender: '+966 55 000 4412'},
});
export function loadMessaging() {
  try { const got = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (got) return got; } catch (e) { /* storage blocked */ }
  return seed();
}
export const saveMessaging = m => { try { sessionStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { /* storage blocked */ } return m; };

const days = iso => Math.round((Date.parse(TODAY_ISO) - Date.parse(iso)) / 86400000);
export const GROUPS = [
  {id: 'top', name: 'Top customers', how: 'Spent the most', test: (s, c) => spendOf(s, c) >= 2000},
  {id: 'returning', name: 'Returning customers', how: 'Bought more than once', test: (s, c) => salesOfCustomer(s, c).length >= 2},
  {id: 'new', name: 'New this month', how: 'Added in the last 30 days', test: (s, c) => days(c.createdOn) <= 30},
  {id: 'lost', name: 'Lost customers', how: 'No visit for 90 days', test: (s, c) => { const last = lastVisitOf(s, c); return !!last && days(last) > 90; }},
  {id: 'none', name: 'Not agreed to messages', how: 'Cannot be messaged', test: (s, c) => !c.marketing},
];
export const groupOf = id => GROUPS.find(g => g.id === id);
export const membersOf = (s, id) => s.customers.filter(c => groupOf(id).test(s, c));
export const agreed = list => list.filter(c => c.marketing);
export const costOf = (m, people, channels) => Math.ceil(channels.reduce((n, ch) => n + ((ch === 'sms' && m.sms.mode === 'grabt') || (ch === 'wa' && m.wa.mode === 'grabt') ? COST[ch] * people : 0), 0));
export function send(m, {text, group, channels, people, later, when, draft}) {
  const id = 'MSG-' + (Math.max(0, ...m.messages.map(x => Number(x.id.slice(4)))) + 1);
  const status = draft ? 'draft' : later ? 'scheduled' : 'sent';
  const msg = {id, text, group, channels, at: draft ? '' : later ? when : TODAY_ISO, time: draft ? '' : later ? '10:00' : '12:00', reached: status === 'sent' ? people : 0, of: status === 'sent' ? people : 0, orders: 0, status};
  m.messages.unshift(msg);
  const cost = status === 'sent' ? costOf(m, people, channels) : 0;
  if (cost) { m.credits -= cost; m.log.unshift({on: TODAY_ISO, what: `Message ${id}: ${people} people`, credits: -cost}); }
  saveMessaging(m);
  return msg;
}
export function buy(m, bundle) {
  const b = BUNDLES.find(x => x.id === bundle);
  if (!b) return false;
  m.credits += b.credits; m.log.unshift({on: TODAY_ISO, what: `Bought ${b.credits.toLocaleString('en-US')} credits`, credits: b.credits});
  saveMessaging(m);
  return true;
}
