// What Grabt has done to the sample business (Al Noor Markets). The Brain writes it; the store app and the shopper app read it, in the same tab.
// It imports nothing, so any of the three apps can read it.
const KEY = 'grabt.demo.link.v4';
const seed = () => ({
  suspended: null,
  // Who delivers the store's marketplace orders ('own' or 'grabt'), and what Grabt charges when it does (SAR).
  drivers: 'own', rates: {fee: 12, minOrder: 50},
  // What Grabt charges (13 Dec 2026). A changed commission counts from its day on; `custom` is a deal for this store (rate null ends it).
  // yearly: a year for each branch or warehouse; freeUsers: users each one includes; extraUser: a year for each user above them.
  // listYearly and listExtraUser: the price before the launch discount, struck through next to the price now.
  terms: {yearly: {SA: 250, EG: 2500}, listYearly: {SA: 500, EG: 5000}, freeUsers: {SA: 1, EG: 1}, extraUser: {SA: 50, EG: 500}, listExtraUser: {SA: 100, EG: 1000},
    // tiers: the commission by how much the product was discounted, one list per day a change was made (rows: from this percent off, the rate).
    tiers: [{from: '2026-01-01', rows: [{min: 0, rate: 5}, {min: 10, rate: 7}, {min: 20, rate: 10}, {min: 30, rate: 12}, {min: 50, rate: 15}]}], custom: [],
    // serviceFee: the shopper's share of the order; serviceLimits: the least and the most it can be per order, in each country's money (an order from before the limits has none).
    serviceFee: [{rate: 10, from: '2026-01-01'}], serviceLimits: {SA: {min: 1, max: 5}, EG: {min: 2, max: 20}}, officeShare: 20},
  // Refunds Grabt gave that come out of the store's next payout: the payout day, halalas, the shop order.
  refunds: [{date: '2026-10-17', amount: 350, order: 'EX-1007'}],
  // Messages Grabt has sent: to the store, to shoppers.
  messages: [{id: 'N-09', to: 'store', title: 'Your yearly invoice is ready', text: 'Find it in Plan and fees.', on: '2026-09-28'},
    {id: 'N-10', to: 'shopper', title: 'Weekend offers near you', text: 'Food at a lower price from the stores around you.', on: '2026-10-05'}],
  // Chats between shoppers and Grabt (18 Dec 2026): the shopper writes in the shop (Account, Chat), Grabt answers in the Brain (Requests, Messages).
  // status: new (the shopper wrote last), answered, closed. owner: the person of Grabt who has the chat ('' = waiting for someone to take it).
  // A thread line is from 'shopper', 'grabt' or 'note' (an internal note the shopper never sees). seen: how many shopper-visible lines the shopper has read.
  chats: [
    {id: 'CH-5', who: 'Omar Khaled', country: 'EG', status: 'new', owner: '', seen: 0, thread: [{from: 'shopper', on: '2026-10-18', time: '10:02', text: 'Can I pay cash on delivery for a group order?'}]},
    {id: 'CH-4', who: 'Lina Omar', country: 'SA', status: 'new', owner: '', seen: 1, thread: [{from: 'shopper', on: '2026-10-18', time: '09:40', text: 'My order was marked delivered yesterday but I never received it.'}]},
    {id: 'CH-3', who: 'Sara Al-Qahtani', country: 'SA', status: 'new', owner: 'Nora Aziz', seen: 2, thread: [
      {from: 'shopper', on: '2026-10-16', time: '18:20', text: 'Can I change the address on an order after I paid?'},
      {from: 'grabt', by: 'Nora Aziz', on: '2026-10-16', time: '18:45', text: 'Not once the store has started picking. If it has not, ask the store from your order page.'},
      {from: 'shopper', on: '2026-10-18', time: '09:51', text: 'Thanks. The store has not started picking, so how do I ask them?'},
      {from: 'note', by: 'Nora Aziz', on: '2026-10-18', time: '09:53', text: 'EX-1007 is with Al Noor Markets, Malaz branch. The store is open.'}]},
    {id: 'CH-2', who: 'Sami Adel', country: 'EG', status: 'answered', owner: 'Nora Aziz', seen: 2, thread: [
      {from: 'shopper', on: '2026-10-14', time: '13:05', text: 'Where do I type a promo code?'},
      {from: 'grabt', by: 'Nora Aziz', on: '2026-10-14', time: '13:30', text: 'In your cart, under the items. Tap Have a promo code.'}]},
    {id: 'CH-1', who: 'Mona Fathy', country: 'EG', status: 'closed', owner: 'Nora Aziz', seen: 2, thread: [
      {from: 'shopper', on: '2026-10-08', time: '10:15', text: 'Do you deliver to Maadi?'},
      {from: 'grabt', by: 'Nora Aziz', on: '2026-10-08', time: '10:40', text: 'Yes, to most of Maadi. Enter your address to see the stores that reach you.'},
      {from: 'note', by: 'Nora Aziz', on: '2026-10-08', time: '10:41', text: 'Closed.'}]},
  ],
  // Offers Grabt has taken out of the shop, by offer number.
  holds: {'DSC-009': {reason: 'The photo shows another brand of pasta.', by: 'Nora Aziz', on: '2026-10-17'}},
});
function read() {
  try { const v = sessionStorage.getItem(KEY); if (v) return JSON.parse(v); } catch (e) { /* the seed below */ }
  return seed();
}
function write(change) {
  const d = read();
  change(d);
  try { sessionStorage.setItem(KEY, JSON.stringify(d)); } catch (e) { /* nothing is kept */ }
}

// ---- chats between a shopper and Grabt ----
export const LINK_TODAY = '2026-10-18';
const chatsOf = d => d.chats || (d.chats = seed().chats);
export const chatsAll = () => read().chats || seed().chats;
export const chatById = id => chatsAll().find(c => c.id === id) || null;
// What the shopper may see: the lines that are not internal notes.
const visible = c => ({...c, thread: c.thread.filter(l => l.from !== 'note')});
// The shopper's latest chat (open or closed), or null before the first message. Notes are left out.
export const chatOfShopper = who => { const c = chatsAll().find(x => x.who === who); return c ? visible(c) : null; };
export const shopperSays = (who, country, text, on, time) => write(d => {
  const list = chatsOf(d); let c = list.find(x => x.who === who && x.status !== 'closed');
  if (!c) { c = {id: `CH-${list.reduce((n, x) => Math.max(n, Number(x.id.slice(3))), 0) + 1}`, who, country, status: 'new', owner: '', seen: 0, thread: []}; list.unshift(c); }
  c.thread.push({from: 'shopper', on, time, text}); c.status = 'new';
});
const find = (d, id) => chatsOf(d).find(x => x.id === id);
export const grabtSays = (id, by, text, on, time) => write(d => { const c = find(d, id); c.thread.push({from: 'grabt', by, on, time, text}); c.status = 'answered'; if (!c.owner) c.owner = by; });
export const noteChat = (id, by, text, on, time) => write(d => { const c = find(d, id); c.thread.push({from: 'note', by, on, time, text}); if (!c.owner) c.owner = by; });
export const takeChat = (id, by) => write(d => { find(d, id).owner = by; });
export const closeChat = (id, by, on, time) => write(d => { const c = find(d, id); c.status = 'closed'; if (by) c.thread.push({from: 'note', by, on, time, text: 'Closed.'}); });
// A chat opened again is answered when Grabt spoke last, otherwise it waits for an answer.
export const reopenChat = (id, by, on, time) => write(d => { const c = find(d, id); const last = [...c.thread].reverse().find(l => l.from !== 'note'); c.status = last && last.from === 'grabt' ? 'answered' : 'new'; if (!c.owner) c.owner = by; c.thread.push({from: 'note', by, on, time, text: 'Opened again.'}); });
export const chatSeen = id => write(d => { const c = find(d, id); if (c) c.seen = c.thread.filter(l => l.from !== 'note').length; });

export const grabtSuspended = () => read().suspended;
export const grabtHold = id => read().holds[id] || null;
export const grabtHolds = () => read().holds;
export const suspendByGrabt = (reason, by, on) => write(d => { d.suspended = {reason, by, on}; });
export const reopenByGrabt = () => write(d => { d.suspended = null; });
export const holdOffer = (id, hold) => write(d => { d.holds[id] = hold; });
export const releaseOffer = id => write(d => { delete d.holds[id]; });
export const grabtDrives = () => read().drivers === 'grabt';
export const grabtRates = () => read().rates || {fee: 12, minOrder: 50};
export const setDriversBy = who => write(d => { d.drivers = who === 'grabt' ? 'grabt' : 'own'; });
export const setGrabtRates = (fee, minOrder) => write(d => { d.rates = {fee: Number(fee), minOrder: Number(minOrder)}; });
export const grabtTerms = () => ({...seed().terms, ...(read().terms || {})});
export const grabtRank = () => read().rank;
export const setRank = rank => { if (JSON.stringify(read().rank || null) !== JSON.stringify(rank)) write(d => { d.rank = rank; }); };
export const grabtMoves = () => read().moves || [];
export const setMove = move => write(d => { d.moves = [move]; });
export const setGrabtTerms = change => write(d => { d.terms = {...seed().terms, ...d.terms, ...change}; });
const rateOn = (list, date) => list.filter(x => x.from <= date).pop();
// The commission rows in force on a date, lowest discount first.
export const tiersOn = (date = '9999') => { const t = grabtTerms(); return (rateOn(t.tiers, date) || t.tiers[0]).rows; };
// The rate a store pays on a product discounted by `off` percent. A store's own deal replaces every row.
export function rateFor(off, date = '9999') {
  const own = rateOn(grabtTerms().custom, date);
  if (own && own.rate !== null) return own.rate;
  return tiersOn(date).filter(r => off >= r.min).pop().rate;
}
// The row number a discount falls in, and the discount of a line (`was` is the price before; none means full price).
export const tierIndex = (off, date = '9999') => tiersOn(date).filter(r => off >= r.min).length - 1;
export const discountOf = (was, price) => (was && was > price ? (was - price) * 100 / was : 0);
// A store's own deal on a date, or null.
export const ownRateOn = (date = '9999') => { const own = rateOn(grabtTerms().custom, date); return own && own.rate !== null ? own.rate : null; };
// The highest rate, or the store's own deal: what counts as "paying a commission".
export function commissionRate(date = '9999') {
  const own = rateOn(grabtTerms().custom, date);
  return own && own.rate !== null ? own.rate : Math.max(...tiersOn(date).map(r => r.rate));
}
// "5% to 15%", or the store's own deal.
export function commissionText(date = '9999') {
  const own = rateOn(grabtTerms().custom, date), r = tiersOn(date).map(x => x.rate);
  return own && own.rate !== null ? `${own.rate}%` : `${Math.min(...r)}% to ${Math.max(...r)}%`;
}
// What one row says: "Less than 10% off", "10% to under 20% off", "50% off or more".
export function tierLabel(i, date = '9999') {
  const rows = tiersOn(date), a = rows[i].min, b = rows[i + 1]?.min;
  return i === 0 ? `Less than ${b}% off` : b === undefined ? `${a}% off or more` : `${a}% to under ${b}% off`;
}
// The commission on goods sold per row: `by` holds the goods of each row (a number is all goods in row `rest`).
export function commissionOn(goods, by = [], date = '9999') {
  const rows = tiersOn(date), own = rateOn(grabtTerms().custom, date), flat = own && own.rate !== null ? own.rate : null;
  const parts = rows.map((r, i) => Math.max(0, Number(by[i]) || 0)), tiered = parts.reduce((n, x) => n + x, 0), rest = Math.max(0, goods - tiered);
  const base = rows.findIndex(r => r.min >= 20) < 0 ? rows.length - 1 : rows.findIndex(r => r.min >= 20);
  return Math.round((parts.reduce((n, x, i) => n + x * (flat ?? rows[i].rate), 0) + rest * (flat ?? rows[base].rate)) / 100);
}
// A business's yearly fee: every branch and warehouse, and the users above the ones they include.
export function yearlyBill(country, places, users) {
  const t = grabtTerms(), perPlace = t.yearly[country], perUser = t.extraUser[country], included = places * t.freeUsers[country], extra = Math.max(0, users - included);
  return {places, users, included, extra, perPlace, perUser, listPerPlace: t.listYearly[country], listPerUser: t.listExtraUser[country], placesTotal: places * perPlace, usersTotal: extra * perUser, total: places * perPlace + extra * perUser};
}
// Without a date: the rate for a new order. With the day of an order already placed: the rate it was placed under
// (a change made on a day starts after that day's orders).
export const serviceFeeRate = date => { const list = grabtTerms().serviceFee; return (date ? list.findLast(h => h.from < date) || list[0] : list.at(-1)).rate; };
export const grabtRefunds = () => read().refunds || [];
export const takeRefund = r => write(d => { d.refunds = [...(d.refunds || []), r]; });
// Ratings Grabt has hidden from the shop, by 'order:item'.
export const hiddenVotes = () => read().votes || [];
export const hideVote = key => write(d => { d.votes = [...new Set([...(d.votes || []), key])]; });
export const showVote = key => write(d => { d.votes = (d.votes || []).filter(k => k !== key); });
export const grabtMessages = to => (read().messages || []).filter(m => m.to === to);
export const deliverMessage = m => write(d => { d.messages = [m, ...(d.messages || []).filter(x => !(x.id === m.id && x.to === m.to))]; });
// The shopper's service fee on `amount` (any unit), within the country's least and most. `unit` is how many smallest units make one (100 for halalas).
export function serviceFeeFor(amount, country = 'SA', date, unit = 1, kept = {}) {
  // `kept`: the rate and limits an order was placed with; without them, today's.
  const lim = kept.limits || serviceLimitsOf(country), raw = amount * (kept.rate ?? serviceFeeRate(date)) / 100;
  let fee = raw; if (amount > 0) { if (lim.min != null && fee < lim.min * unit) fee = lim.min * unit; if (lim.max != null && fee > lim.max * unit) fee = lim.max * unit; }
  return fee;
}
export const serviceLimitsOf = country => (grabtTerms().serviceLimits || {})[country] || {min: null, max: null};
