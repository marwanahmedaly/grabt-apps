// What Grabt has done to the sample business (Al Noor Markets). The Brain writes it; the store app and the shopper app read it, in the same tab.
// It imports nothing, so any of the three apps can read it.
const KEY = 'grabt.demo.link.v3';
const seed = () => ({
  suspended: null,
  // Who delivers the store's marketplace orders ('own' or 'grabt'), and what Grabt charges when it does (SAR).
  drivers: 'own', rates: {fee: 12, minOrder: 50},
  // What Grabt charges (13 Dec 2026). A changed commission counts from its day on; `custom` is a deal for this store (rate null ends it).
  terms: {yearly: {SA: 100, EG: 1000}, commission: [{rate: 10, from: '2026-01-01'}], custom: [], serviceFee: [{rate: 5, from: '2026-01-01'}], officeShare: 20},
  // Refunds Grabt gave that come out of the store's next payout: the payout day, halalas, the shop order.
  refunds: [{date: '2026-10-17', amount: 350, order: 'EX-1007'}],
  // Messages Grabt has sent: to the store, to shoppers.
  messages: [{id: 'N-09', to: 'store', title: 'Your yearly invoice is ready', text: 'Find it in Plan and fees.', on: '2026-09-28'},
    {id: 'N-10', to: 'shopper', title: 'Weekend offers near you', text: 'Food at a lower price from the stores around you.', on: '2026-10-05'}],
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
export const grabtTerms = () => read().terms || seed().terms;
export const grabtRank = () => read().rank;
export const setRank = rank => { if (JSON.stringify(read().rank || null) !== JSON.stringify(rank)) write(d => { d.rank = rank; }); };
export const grabtMoves = () => read().moves || [];
export const setMove = move => write(d => { d.moves = [move]; });
export const setGrabtTerms = change => write(d => { d.terms = {...seed().terms, ...d.terms, ...change}; });
const rateOn = (list, date) => list.filter(x => x.from <= date).pop();
export function commissionRate(date = '9999') {
  const t = grabtTerms(), own = rateOn(t.custom, date);
  return own && own.rate !== null ? own.rate : (rateOn(t.commission, date) || t.commission[0]).rate;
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
