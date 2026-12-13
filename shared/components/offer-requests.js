// Ask a pharmacy or store for offers (owner, 13 Dec 2026): any shopper asks from the store's page, the store answers with one of its live
// offers or says there is none, and the answer reaches the shopper as a notification. Shared by the shop and the store app (the same tab).
const KEY = 'grabt-offer-requests';
export const TODAY = '2026-10-18';
export const SHOPPER = 'Marwan';
export const REQUEST_STAGE = {waiting: ['warning', 'Waiting'], answered: ['success', 'Answered'], none: ['neutral', 'No offer'], expired: ['neutral', 'Expired']};
const WAIT_DAYS = 3;
const seed = () => [
  {id: 'OR-5', store: 'OLY', storeName: 'Al Olaya branch', name: 'Huda Salem', mine: false, note: 'Anything for children?', on: '2026-10-18', status: 'waiting'},
  {id: 'OR-4', store: 'OLY', storeName: 'Al Olaya branch', name: 'Fahad Nasser', mine: false, note: '', on: '2026-10-16', status: 'answered', offer: {code: 'YOG-018', name: 'Greek yoghurt', rate: 20}, by: 'Layla Haddad', answeredOn: '2026-10-16'},
  {id: 'OR-3', store: 'OLY', storeName: 'Al Olaya branch', name: SHOPPER, mine: true, note: 'Looking for breakfast items.', on: '2026-10-17', status: 'answered', offer: {code: 'EGG-012', name: 'Eggs', rate: 20}, by: 'Layla Haddad', answeredOn: '2026-10-17'},
  {id: 'OR-2', store: 'OLY', storeName: 'Al Olaya branch', name: 'Reem Adel', mine: false, note: 'Vitamins?', on: '2026-10-15', status: 'none', by: 'Omar Khaled', answeredOn: '2026-10-15'},
  {id: 'OR-1', store: 'OLY', storeName: 'Al Olaya branch', name: 'Sami Yusuf', mine: false, note: '', on: '2026-10-09', status: 'waiting'},
];
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const write = list => { try { sessionStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* storage blocked */ } };
// A request nobody answered in three days has expired.
export const requests = () => (read() || seed()).map(r => (r.status === 'waiting' && days(r.on, TODAY) > WAIT_DAYS ? {...r, status: 'expired'} : r));
export const myRequest = store => requests().find(r => r.mine && r.store === store);
export function ask(store, storeName, note) {
  if (requests().some(r => r.mine && r.store === store && r.status === 'waiting')) return false;
  const list = requests();
  const n = Math.max(0, ...list.map(r => Number(r.id.slice(3)))) + 1;
  write([{id: 'OR-' + n, store, storeName, name: SHOPPER, mine: true, note: String(note || '').trim().slice(0, 160), on: TODAY, status: 'waiting'}, ...list]);
  return true;
}
export function answer(id, offer, by) {
  const list = requests(), r = list.find(x => x.id === id);
  if (!r || r.status !== 'waiting') return false;
  Object.assign(r, offer ? {status: 'answered', offer} : {status: 'none'}, {by, answeredOn: TODAY, now: true});
  write(list);
  return true;
}
