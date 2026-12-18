// The Brain: Grabt's own app to run the business and to help its stores (owner, 11 Dec 2026; reports/brain-plan-20261211.md).
// One store of its own data in the tab, starting from the sample below. The sample business of the retailer app (Al Noor Markets) is one of
// the stores: its plan and balance are READ from the retailer app's own data, so the two apps can never disagree, and an
// answer given here shows there. Every action returns {ok} or {error} and is written to the activity log with who, what and why.
import * as ST from './settings-data.js';
import {loadMarket, saveMarket, payOwed, basketPhase, basketBlock, basketFigures, promoPhase, membersOf, unitsIn, roundValue, inventoryCodeOf} from './market-store.js';
import {daysOf, queueStage} from './market-ops.js';
import {loadSales, totalsOf, handoverLines, deliveryFeeOf, pointsOffOf, marketPayOf, serviceFeeOf, withGrabt, canDispatch, saveSales, sellAtDoor, timeNow, isMarketOrder, isDelivery, deliveryLate, MAX_ATTEMPTS} from './sales-data.js';
import * as TM from './team-data.js';
import {loadPricing, applyStored, catalogOf} from './pricing-data.js';
import {loadJson} from './data.js';

export const TODAY_ISO = '2026-10-18';
export const ERP_STORE = 'S-101';
import * as OF from './offers-data.js';
import {peekDemo, loadDemo} from './demo-data.js';
import {grabtSuspended, grabtHolds, suspendByGrabt, reopenByGrabt, holdOffer, releaseOffer, deliverMessage, takeRefund, grabtDrives, setDriversBy, setGrabtRates, grabtTerms, setGrabtTerms, yearlyBill, commissionRate, commissionText, tiersOn, tierLabel, serviceFeeRate, serviceLimitsOf, hiddenVotes, hideVote, showVote, chatsAll, grabtSays, closeChat, noteChat, takeChat, reopenChat} from './grabt-link.js';
import {marketReports} from './market-feedback.js';
import {shopOrderIdOf, pushShopStatus, groupCodeOf, buyerOf} from './market-data.js';
import {resolveReport, allVotesOf, voteDetail, allOrders} from './shop-data.js';
import {loadMessaging, BUNDLES} from './messaging-data.js';
import {loadChannels, APPS, APP_STATUS} from './channels-data.js';
import * as OG from './org-data.js';
import {TYPES, READY, typeFrom} from './business-types.js';
const KEY = 'grabt.demo.brain.v7', WHO = 'grabt.demo.brain.who', WHERE = 'grabt.demo.brain.country';

/* ---------- words ---------- */
export const COUNTRIES = {SA: {name: 'Saudi Arabia', currency: 'SAR'}, EG: {name: 'Egypt', currency: 'EGP'}};
export {TYPES};
// What each Custom business chose at setup: [name, early, urgent] and its units. One that is not here skipped the setup and uses the Market lists.
const CUSTOM_LISTS = {
  'S-103': {categories: [['Bread', 2, 1], ['Pastry', 3, 1], ['Cakes', 3, 1]], units: ['Loaf', 'Piece', 'Box', 'Kilogram']},
  'S-106': {categories: [['Cakes', 3, 1], ['Pastry', 3, 1], ['Drinks', 30, 7]], units: ['Piece', 'Box', 'Bottle']},
  'S-107': {categories: [['Household', 90, 30], ['Drinks', 30, 7], ['Sweets', 14, 5]], units: ['Piece', 'Pack', 'Bottle']},
  'S-203': {categories: [['Bread', 2, 1], ['Cakes', 3, 1], ['Dairy', 5, 2]], units: ['Loaf', 'Piece', 'Kilogram']},
};
const readyLists = t => ({categories: READY[t].categories, units: READY[t].units});
// The lists a store works with now, and where they came from.
export function listsFor(s) {
  if (s.id === ERP_STORE) { const l = ST.listsOf(); return {categories: l.categories.map(c => [c.name, c.early, c.urgent]), units: l.units, from: s.type, done: !ST.setupPending()}; }
  if (s.type === 'Custom') return CUSTOM_LISTS[s.id] ? {...CUSTOM_LISTS[s.id], from: 'Custom', done: true} : {...readyLists('Market'), from: 'Market', done: false};
  return {...readyLists(s.type), from: s.type, done: true};
}
export const setStoreType = (id, type) => done('store.edit', () => {
  const s = rawStore(id), was = storeOf(id).type;
  if (!TYPES.includes(type) || type === was) return {error: 'Choose a different type.'};
  s.type = type;
  if (id === ERP_STORE) {
    ST.setBusinessType(type);
    deliverMessage({id: `TYPE-${TODAY_ISO}-${type}`, to: 'store', title: `Grabt changed your business type to ${type}`, text: 'Your products and your own categories stay. New ones start from the new type.', on: TODAY_ISO, now: true});
  }
  log(`Changed ${storeOf(id).name} from ${was} to ${type}`, id, 'Stores');
});
export const money = (n, country = 'SA') => `${n < -0.004 ? '−' : ''}${COUNTRIES[country].currency} ${Math.abs(Number(n)).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const day = iso => (iso ? `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '—');
export const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const daysFrom = iso => Math.round((new Date(iso + 'T00:00:00Z') - new Date(TODAY_ISO + 'T00:00:00Z')) / 86400000);
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const cents = n => Math.round(n * 100) / 100;

/* ---------- the team and what each role may do ---------- */
export const ROLES = {
  owner: {name: 'Owner', does: 'Everything.'},
  finance: {name: 'Finance', does: 'Payouts, money owed, invoices and delivery closings.'},
  support: {name: 'Support', does: 'Stores, requests and shoppers, and helping inside a store.'},
  operations: {name: 'Operations', does: 'Marketplace and delivery.'},
  growth: {name: 'Growth', does: 'Ads, messages and analytics.'},
};
const AREAS = {
  owner: ['home', 'stores', 'requests', 'market', 'delivery', 'shoppers', 'money', 'ads', 'analytics', 'team', 'messages', 'settings', 'activity'],
  finance: ['home', 'stores', 'requests', 'money', 'analytics', 'activity'],
  support: ['home', 'stores', 'requests', 'market', 'shoppers', 'activity'],
  operations: ['home', 'stores', 'market', 'delivery', 'activity'],
  growth: ['home', 'ads', 'analytics', 'messages', 'activity'],
};
const ACTIONS = {
  'store.edit': ['owner', 'support'], 'store.enter': ['owner', 'support'], 'store.suspend': ['owner'], 'money.pay': ['owner', 'finance'],
  'requests.handle': ['owner', 'support'], 'market.moderate': ['owner', 'operations', 'support'], 'delivery.manage': ['owner', 'operations'], 'shopper.manage': ['owner', 'support'],
  'ads.sell': ['owner', 'growth'], 'message.send': ['owner', 'growth'], 'team.manage': ['owner'], 'settings.edit': ['owner'],
};

/* ---------- the sample ---------- */
const store = (id, name, type, country, city, owner, joined, plan, more = {}) => ({id, name, type, country, city, owner, phone: more.phone || '', email: `owner@${name.toLowerCase().replace(/[^a-z]+/g, '')}.example`, joined, plan, suspended: null, drivers: 'grabt', products: 0, branches: [], team: [], account: null, notes: [], ...more});
const paidSince = (from, renews) => ({status: 'active', model: 'year', since: from, renews});
const branch = (name, city, kind = 'Branch', status = 'open') => ({name, city, kind, status});
const person = (name, role, status = 'active') => ({name, role, status});
const bank = (holder, last4, changedOn = '2026-02-11') => ({method: 'Bank account', holder, last4, changedOn});

function seed() {
  const stores = [
    store(ERP_STORE, 'Al Noor Markets', 'Market', 'SA', 'Riyadh', 'Sara Ali', '2026-08-18', null, {drivers: 'own', account: bank('Al Noor Markets Co.', '4410'),
      branches: [branch('Al Olaya branch', 'Riyadh'), branch('Al Malaz branch', 'Riyadh'), branch('Dammam branch', 'Dammam'), branch('Central warehouse', 'Riyadh', 'Warehouse'), branch('Dammam warehouse', 'Dammam', 'Warehouse')]}),
    store('S-102', 'Wadi Fresh', 'Market', 'SA', 'Jeddah', 'Faisal Nasser', '2026-07-02', paidSince('2026-07-16', '2027-07-16'), {products: 412, account: bank('Wadi Fresh Est.', '7781', '2026-10-12'),
      branches: [branch('Al Rawdah', 'Jeddah'), branch('Al Safa', 'Jeddah')], team: [person('Faisal Nasser', 'Owner'), person('Huda Salem', 'Store manager'), person('Yara Fahd', 'Cashier', 'invited')]}),
    store('S-103', 'Sunrise Bakery', 'Custom', 'SA', 'Riyadh', 'Mona Saleh', '2026-05-20', paidSince('2026-06-03', '2027-06-03'), {drivers: 'own', products: 86, account: bank('Sunrise Bakery', '2093'),
      branches: [branch('Al Nakheel', 'Riyadh')], team: [person('Mona Saleh', 'Owner'), person('Karim Adel', 'Cashier')]}),
    store('S-104', 'Palm Pharmacy', 'Pharmacy', 'SA', 'Dammam', 'Dr. Nabil Omar', '2026-06-11', {status: 'grace', model: 'year', since: '2025-10-14', renews: '2026-10-14', due: {amount: 300, on: '2026-10-14'}}, {products: 1240, account: bank('Palm Pharmacy', '5520'),
      branches: [branch('Al Faisaliyah', 'Dammam')], team: [person('Dr. Nabil Omar', 'Owner'), person('Reem Hassan', 'Store manager')]}),
    store('S-105', 'Najd Grocers', 'Market', 'SA', 'Riyadh', 'Turki Majed', '2026-04-08', paidSince('2026-04-22', '2027-04-22'), {drivers: 'own', products: 530, account: bank('Najd Grocers Est.', '9034'),
      branches: [branch('Al Wurud', 'Riyadh'), branch('Al Yarmuk', 'Riyadh', 'Branch', 'closed')], team: [person('Turki Majed', 'Owner')]}),
    store('S-106', 'Marsa Café', 'Custom', 'SA', 'Jeddah', 'Lina Tariq', '2026-10-09', {status: 'trial', model: '', trialEnds: '2026-10-23'}, {products: 24,
      branches: [branch('Corniche', 'Jeddah')], team: [person('Lina Tariq', 'Owner')]}),
    store('S-107', 'Corniche Foods', 'Custom', 'SA', 'Jeddah', 'Sami Adnan', '2026-03-15', paidSince('2026-03-29', '2027-03-29'), {products: 61, account: bank('Corniche Foods', '1175'), suspended: {on: '2026-10-11', by: 'Nora Aziz', reason: 'Three reports of food sold past its date.'},
      branches: [branch('Al Hamra', 'Jeddah')], team: [person('Sami Adnan', 'Owner')]}),
    store('S-108', 'Oasis Sweets', 'Custom', 'SA', 'Riyadh', 'Abeer Zaid', '2026-09-20', {status: 'ended', model: '', trialEnds: '2026-10-04'}, {products: 12,
      branches: [branch('Al Sulay', 'Riyadh')], team: [person('Abeer Zaid', 'Owner')]}),
    store('S-201', 'Nile Basket', 'Market', 'EG', 'Cairo', 'Ahmed Fathy', '2026-06-01', paidSince('2026-06-15', '2027-06-15'), {products: 960, account: bank('Nile Basket SAE', '3308'),
      branches: [branch('Nasr City', 'Cairo'), branch('Maadi', 'Cairo')], team: [person('Ahmed Fathy', 'Owner'), person('Salma Gamal', 'Store manager')]}),
    store('S-202', 'Delta Dairy', 'Market', 'EG', 'Alexandria', 'Mariam Adly', '2026-05-12', paidSince('2026-05-26', '2027-05-26'), {drivers: 'own', products: 143, account: {method: 'Wallet', holder: 'Mariam Adly', last4: '6612', changedOn: '2026-05-12'},
      branches: [branch('Smouha', 'Alexandria')], team: [person('Mariam Adly', 'Owner')]}),
    store('S-203', 'Zamalek Bites', 'Custom', 'EG', 'Cairo', 'Hany Lotfy', '2026-07-19', {status: 'closed', model: 'year', since: '2025-10-02', renews: '2026-10-02', due: {amount: 2500, on: '2026-10-02'}}, {products: 37, account: bank('Zamalek Bites', '8841'),
      branches: [branch('Zamalek', 'Cairo')], team: [person('Hany Lotfy', 'Owner')]}),
    store('S-204', 'Heliopolis Mart', 'Market', 'EG', 'Cairo', 'Dina Samir', '2026-10-15', {status: 'trial', model: '', trialEnds: '2026-10-29'}, {products: 0,
      branches: [branch('Korba', 'Cairo')], team: [person('Dina Samir', 'Owner', 'invited')]}),
  ];

  // Money between Grabt and a store: above 0 Grabt owes the store, below 0 the store owes Grabt.
  const ledger = [];
  const led = (storeId, on, kind, amount, what, ref = '') => ledger.push({id: `L-${1000 + ledger.length}`, store: storeId, on, kind, amount, what, ref});
  led('S-102', '2026-10-12', 'sales', 3860, 'Online orders paid by card', '5 orders');
  led('S-102', '2026-10-12', 'fee', -386, '10% commission, 20% to under 30% off', '5 orders');
  led('S-102', '2026-10-15', 'sales', 1420.5, 'Online orders paid by card', '3 orders');
  led('S-102', '2026-10-15', 'fee', -142.05, '7% commission, 10% to under 20% off', '3 orders');
  led('S-102', '2026-10-04', 'sales', 2200, 'Online orders paid by card', '4 orders');
  led('S-102', '2026-10-04', 'fee', -220, '10% commission, 20% to under 30% off', '4 orders');
  led('S-102', '2026-10-16', 'sales', 600, 'Online orders paid by card', '2 orders');
  led('S-102', '2026-10-16', 'fee', -30, '5% commission, less than 10% off', '2 orders');
  led('S-102', '2026-10-06', 'payout', -1980, 'Payout sent to the bank', 'GP-1040');
  led('S-103', '2026-10-13', 'sales', 980, 'Online orders paid by card', '11 orders');
  led('S-103', '2026-10-13', 'fee', -98, '12% commission, 30% to under 50% off', '11 orders');
  led('S-104', '2026-10-09', 'sales', 640, 'Online orders paid by card', '6 orders');
  led('S-104', '2026-10-09', 'fee', -64, '10% commission, 20% to under 30% off', '6 orders');
  led('S-105', '2026-10-08', 'fee', -429, '10% commission, 20% to under 30% off', '9 orders');
  led('S-105', '2026-10-16', 'fee', -192.5, '10% commission, 20% to under 30% off', '4 orders');
  led('S-201', '2026-10-10', 'sales', 18400, 'Online orders paid by card', '31 orders');
  led('S-201', '2026-10-10', 'fee', -1840, '10% commission, 20% to under 30% off', '31 orders');
  led('S-201', '2026-10-16', 'sales', 7600, 'Online orders paid by card', '12 orders');
  led('S-201', '2026-10-16', 'fee', -760, '15% commission, 50% off or more', '12 orders');
  led('S-202', '2026-10-07', 'sales', 2300, 'Online orders paid by card', '9 orders');
  led('S-202', '2026-10-07', 'fee', -230, '10% commission, 20% to under 30% off', '9 orders');
  led('S-202', '2026-10-09', 'payout', -2070, 'Payout sent to the wallet', 'GP-1041');
  led('S-107', '2026-10-09', 'sales', 410, 'Online orders paid by card', '2 orders');
  led('S-107', '2026-10-09', 'fee', -41, '10% commission, 20% to under 30% off', '2 orders');

  const payouts = [
    {id: 'GP-1044', store: 'S-102', amount: 4542.45, status: 'approve', on: '2026-10-17', what: '8 card orders, less the commission'},
    {id: 'GP-1045', store: 'S-201', amount: 23400, status: 'approve', on: '2026-10-17', what: '43 card orders, less the commission'},
    {id: 'GP-1043', store: 'S-103', amount: 882, status: 'approved', on: '2026-10-16', what: '11 card orders, less the commission', approvedBy: 'Huda Karam', approvedOn: '2026-10-17'},
    {id: 'GP-1042', store: 'S-104', amount: 576, status: 'failed', on: '2026-10-11', what: '6 card orders, less the commission', approvedBy: 'Huda Karam', approvedOn: '2026-10-12', reason: 'The bank returned it: the account name does not match.'},
    {id: 'GP-1041', store: 'S-202', amount: 2070, status: 'paid', on: '2026-10-08', what: '9 card orders, less the commission', approvedBy: 'Huda Karam', approvedOn: '2026-10-08', paidOn: '2026-10-09', ref: 'WLT-99213'},
    {id: 'GP-1040', store: 'S-102', amount: 1980, status: 'paid', on: '2026-10-05', what: '4 card orders, less the commission', approvedBy: 'Nora Aziz', approvedOn: '2026-10-05', paidOn: '2026-10-06', ref: 'TRF-55810'},
    {id: 'GP-1039', store: 'S-107', amount: 369, status: 'rejected', on: '2026-10-11', what: '2 card orders, less the commission', reason: 'The store is suspended while the reports are checked.'},
  ];

  const invoices = [
    ['INV-2609-01', 'S-102', '2026-10-01', 'September', 748.05, 'paid', 'fee'], ['INV-2606-02', 'S-103', '2026-06-03', '2026–2027', 300, 'paid', 'sub'],
    ['INV-2610-03', 'S-104', '2026-10-14', '2026–2027', 300, 'failed', 'sub'], ['INV-2609-04', 'S-105', '2026-10-01', 'September', 621.5, 'topay', 'fee'],
    ['INV-2609-05', 'S-201', '2026-10-01', 'September', 2600, 'paid', 'fee'], ['INV-2610-06', 'S-203', '2026-10-02', '2026–2027', 2500, 'failed', 'sub'],
    ['INV-2610-07', 'S-106', '2026-10-09', '2026–2027', 250, 'topay', 'sub'], ['INV-2610-08', 'S-102', '2026-10-04', '2026–2027', 500, 'paid', 'sub'],
  ].map(([id, storeId, on, period, amount, status, kind]) => ({id, store: storeId, on, period, amount, status, kind}));

  const messages = [
    {id: 'M-31', name: 'Reem Hassan', from: 'Palm Pharmacy', topic: 'Store', on: '2026-10-17', text: 'Our payment failed but the card is fine. Can you take it again?', status: 'new', replies: []},
    {id: 'M-30', name: 'Walid Samy', from: 'Giza Fruits', topic: 'Partner', on: '2026-10-16', text: 'We deliver fruit to 40 shops and want to list with you.', status: 'new', replies: []},
    {id: 'M-29', name: 'Karim Adel', from: 'Sunrise Bakery', topic: 'Store', on: '2026-10-12', text: 'How do I add a second pickup time?', status: 'answered', replies: [{by: 'Nora Aziz', on: '2026-10-12', text: 'Open Marketplace, then Pickup times, and add one.'}]},
    {id: 'M-28', name: 'Nada Ihab', from: '', topic: 'Other', on: '2026-10-05', text: 'Do you plan to open in Mansoura?', status: 'closed', replies: []},
  ];
  const demos = [
    {id: 'D-15', name: 'Maha Sultan', company: 'Sultan Stores', country: 'SA', branches: 6, role: 'Operations', on: '2026-10-17', status: 'new', note: ''},
    {id: 'D-14', name: 'Tarek Nour', company: 'Nour Pharmacies', country: 'EG', branches: 12, role: 'Owner', on: '2026-10-14', status: 'scheduled', when: '2026-10-21', note: 'Wants to see expiry alerts.'},
    {id: 'D-13', name: 'Yousef Hamad', company: 'Hamad Bakeries', country: 'SA', branches: 3, role: 'Owner', on: '2026-10-02', status: 'done', when: '2026-10-08', note: 'Starting a trial next month.'},
    {id: 'D-12', name: 'Iman Reda', company: 'Reda Mart', country: 'EG', branches: 1, role: 'Manager', on: '2026-09-27', status: 'cancelled', note: 'Asked us to stop.'},
  ];
  const jobs = [
    {id: 'J-4', title: 'Delivery lead', department: 'Operations', place: 'Cairo', status: 'published'},
    {id: 'J-3', title: 'Support specialist', department: 'Customer success', place: 'Riyadh', status: 'published'},
    {id: 'J-2', title: 'Product designer', department: 'Design', place: 'Remote', status: 'draft'},
    {id: 'J-1', title: 'Sales representative', department: 'Sales', place: 'Jeddah', status: 'closed'},
  ];
  const applications = [
    {id: 'A-22', name: 'Mostafa Emad', job: 'J-4', on: '2026-10-17', status: 'new', note: ''},
    {id: 'A-21', name: 'Ghada Fouad', job: 'J-3', on: '2026-10-11', status: 'interview', note: 'Interview on 20 Oct.'},
    {id: 'A-20', name: 'Bandar Saud', job: 'J-1', on: '2026-09-18', status: 'hired', note: 'Starts 1 Nov.'},
    {id: 'A-19', name: 'Rawan Ali', job: 'J-3', on: '2026-09-09', status: 'rejected', note: 'No Arabic.'},
  ];

  const listing = (id, storeId, product, image, branchName, was, price, qty, useBy, status, flag = null) => ({id, store: storeId, product, image, branch: branchName, was, price, qty, useBy, status, flag});
  const listings = [
    listing('LS-501', 'S-102', 'Greek yogurt 500 g', 'yogurt', 'Al Rawdah', 9, 6, 14, '2026-10-21', 'showing'),
    listing('LS-502', 'S-102', 'Fresh milk 1 L', 'milk', 'Al Safa', 7, 4.5, 20, '2026-10-20', 'showing', {score: 'High', reason: 'The date on the photo does not match the date typed.'}),
    listing('LS-503', 'S-103', 'Brown bread', 'bread', 'Al Nakheel', 6, 3, 0, '2026-10-19', 'soldout'),
    listing('LS-504', 'S-105', 'Cheddar cheese 200 g', 'cheese', 'Al Wurud', 14, 9, 8, '2026-10-26', 'paused'),
    listing('LS-505', 'S-201', 'Bananas 1 kg', 'bananas', 'Maadi', 35, 22, 30, '2026-10-20', 'showing', {score: 'Medium', reason: 'The same photo was used by another listing.'}),
    listing('LS-506', 'S-201', 'Eggs, 12', 'eggs', 'Nasr City', 80, 62, 18, '2026-10-24', 'showing', {score: 'Medium', reason: 'The photo is too dark to read the date.'}),
    listing('LS-507', 'S-107', 'Chicken wrap', 'bread', 'Al Hamra', 18, 10, 5, '2026-10-12', 'removed'),
    listing('LS-508', 'S-104', 'Vitamin C tablets', 'chocolate', 'Al Faisaliyah', 40, 28, 25, '2026-11-02', 'showing'),
  ];

  const order = (id, storeId, shopper, on, type, subtotal, pay, status, more = {}) => {
    const delivery = type === 'pickup' ? 0 : storeId.startsWith('S-2') ? 30 : type === 'group' ? 8 : 12;
    const service = cents(subtotal * 0.10);
    return {id, store: storeId, shopper, on, type, subtotal, delivery, service, total: cents(subtotal + delivery + service), pay, status, driver: '', by: 'grabt', late: false, ...more};
  };
  const orders = [
    order('GO-7120', 'S-102', 'C-301', '2026-10-18', 'delivery', 64, 'card', 'toassign'),
    order('GO-7119', 'S-201', 'C-304', '2026-10-18', 'group', 240, 'cash', 'toassign', {late: true}),
    order('GO-7118', 'S-102', 'C-302', '2026-10-18', 'delivery', 38.5, 'cash', 'road', {driver: 'DR-01'}),
    order('GO-7117', 'S-201', 'C-305', '2026-10-18', 'delivery', 410, 'cash', 'road', {driver: 'DR-03', late: true}),
    order('GO-7116', 'S-103', 'C-301', '2026-10-18', 'delivery', 22, 'card', 'road', {by: 'store'}),
    order('GO-7115', 'S-102', 'C-303', '2026-10-17', 'delivery', 91, 'cash', 'delivered', {driver: 'DR-01'}),
    order('GO-7114', 'S-102', 'C-302', '2026-10-17', 'delivery', 57, 'cash', 'delivered', {driver: 'DR-02'}),
    order('GO-7113', 'S-201', 'C-304', '2026-10-17', 'delivery', 325, 'cash', 'failed', {driver: 'DR-03', reason: 'The shopper did not answer.'}),
    order('GO-7112', 'S-103', 'C-306', '2026-10-17', 'pickup', 18, 'card', 'collected'),
    order('GO-7111', 'S-105', 'C-303', '2026-10-16', 'pickup', 46, 'cash', 'collected'),
    order('GO-7110', 'S-202', 'C-305', '2026-10-18', 'pickup', 150, 'card', 'ready'),
    order('GO-7109', 'S-105', 'C-302', '2026-10-15', 'delivery', 33, 'card', 'cancelled', {by: 'store', reason: 'The item was no longer on the shelf.'}),
    order('GO-7108', 'S-104', 'C-306', '2026-10-18', 'pickup', 56, 'card', 'new'),
  ];

  // The week before, so the week's chart and the analytics count real orders.
  const past = [['2026-10-12', 3], ['2026-10-13', 5], ['2026-10-14', 4], ['2026-10-15', 6], ['2026-10-16', 7]];
  const sellers = ['S-102', 'S-103', 'S-201', 'S-105', 'S-102', 'S-201', 'S-202'];
  let n = 7080;
  past.forEach(([on, count]) => { for (let i = 0; i < count; i++) { const id = sellers[(n + i) % sellers.length]; orders.push(order(`GO-${n++}`, id, `C-30${1 + (n % 5)}`, on, i % 3 === 0 ? 'delivery' : 'pickup', (id.startsWith('S-2') ? 120 : 24) + (n % 7) * (id.startsWith('S-2') ? 35 : 9), 'card', i % 3 === 0 ? 'delivered' : 'collected', {by: i % 3 === 0 ? 'store' : 'grabt'})); } });

  const offers = [
    {id: 'OF-81', store: 'S-102', kind: 'Fire offer', title: 'Yogurt, tonight only', price: 4, sold: 6, qty: 10, ends: '2026-10-18', status: 'showing'},
    {id: 'OF-80', store: 'S-201', kind: 'Bundle', title: 'Breakfast for four', price: 140, sold: 9, qty: 20, ends: '2026-10-22', status: 'showing'},
    {id: 'OF-79', store: 'S-103', kind: 'Bundle', title: 'Weekend bread box', price: 20, sold: 0, qty: 15, ends: '2026-10-25', status: 'scheduled'},
    {id: 'OF-78', store: 'S-105', kind: 'Fire offer', title: 'Cheese, last hours', price: 7, sold: 2, qty: 8, ends: '2026-10-18', status: 'paused'},
    {id: 'OF-77', store: 'S-102', kind: 'Group order', title: 'Fruit box together', price: 25, sold: 12, qty: 12, ends: '2026-10-10', status: 'ended'},
  ];
  // The shop asks for 1 to 5 stars after an order.
  const ratings = [
    {id: 'R-64', store: 'S-102', shopper: 'C-303', on: '2026-10-17', product: 'Greek yogurt 500 g', stars: 5, status: 'showing'},
    {id: 'R-63', store: 'S-105', shopper: 'C-303', on: '2026-10-16', product: 'Cheddar cheese 200 g', stars: 2, status: 'showing'},
    {id: 'R-62', store: 'S-201', shopper: 'C-304', on: '2026-10-15', product: 'Bananas 1 kg', stars: 4, status: 'showing'},
    {id: 'R-61', store: 'S-107', shopper: 'C-302', on: '2026-10-09', product: 'Chicken wrap', stars: 1, status: 'hidden'},
    {id: 'R-60', store: 'S-102', shopper: 'C-301', on: '2026-10-07', product: 'Fresh milk 1 L', stars: 3, status: 'showing'},
  ];

  const drivers = [
    {id: 'DR-01', name: 'Majid Anwar', country: 'SA', city: 'Jeddah', start: 'SP-1', office: 'OFC-1', status: 'on', phone: '+966 50 000 0101'},
    {id: 'DR-02', name: 'Saeed Hamdan', country: 'SA', city: 'Jeddah', start: 'SP-1', office: 'OFC-1', status: 'on', phone: '+966 50 000 0102'},
    {id: 'DR-03', name: 'Ramy Sherif', country: 'EG', city: 'Cairo', start: 'SP-3', office: 'OFC-3', status: 'on', phone: '+20 10 0000 0103'},
    {id: 'DR-04', name: 'Fahad Rashed', country: 'SA', city: 'Riyadh', start: 'SP-2', office: 'OFC-2', status: 'off', phone: '+966 50 000 0104'},
    {id: 'DR-05', name: 'Eslam Nabil', country: 'EG', city: 'Alexandria', start: 'SP-4', office: 'OFC-4', status: 'invited', phone: '+20 10 0000 0105'},
    {id: 'DR-06', name: 'Nasser Obaid', country: 'SA', city: 'Riyadh', start: 'SP-2', office: 'OFC-2', status: 'suspended', phone: '+966 50 000 0106'},
  ];
  drivers.push({id: 'DR-07', name: 'Bilal Karim', country: 'SA', city: 'Riyadh', start: 'SP-2', office: 'OFC-2', status: 'on', phone: '+966 50 000 0107'},
    {id: 'DR-08', name: 'Hatem Salem', country: 'SA', city: 'Riyadh', start: 'SP-2', office: 'OFC-5', status: 'on', phone: '+966 50 000 0108'});
  // The contracted offices that deliver for Grabt, and their weeks: the current one is added up from the orders.
  const office = (id, name, country, city, contact, phone, status = 'active') => ({id, name, country, city, contact, phone, status, share: null});
  const offices = [office('OFC-1', 'Rawabi Delivery Office', 'SA', 'Jeddah', 'Hassan Qadri', '+966 50 000 0201'), office('OFC-2', 'Sahm Express Office', 'SA', 'Riyadh', 'Muna Saif', '+966 50 000 0202'),
    office('OFC-3', 'Nile Riders Office', 'EG', 'Cairo', 'Karim Fawzy', '+20 10 0000 0203'), office('OFC-4', 'Delta Couriers Office', 'EG', 'Alexandria', 'Hala Mansour', '+20 10 0000 0204', 'suspended'),
    office('OFC-5', 'Najd Riders Office', 'SA', 'Riyadh', 'Turki Faleh', '+966 50 000 0205')];
  const closing = (id, officeId, from, to, deliveries, fees, cash, share, status, more = {}) => ({id, office: officeId, from, to, deliveries, fees, cash, share, status, ...more});
  const closings = [
    closing('CL-106', 'OFC-2', '2026-10-05', '2026-10-11', 9, 108, 0, 20, 'topay', {due: '2026-10-21'}),
    closing('CL-105', 'OFC-3', '2026-10-05', '2026-10-11', 31, 930, 800, 20, 'topay', {due: '2026-10-14'}),
    closing('CL-104', 'OFC-1', '2026-10-05', '2026-10-11', 18, 216, 144, 20, 'paid', {due: '2026-10-14', paidOn: '2026-10-13', ref: 'TRF-55902', by: 'Huda Karam'}),
  ];
  const starts = [
    {id: 'SP-1', name: 'Al Rawdah corner', country: 'SA', city: 'Jeddah', active: true}, {id: 'SP-2', name: 'Olaya car park', country: 'SA', city: 'Riyadh', active: true},
    {id: 'SP-3', name: 'Maadi square', country: 'EG', city: 'Cairo', active: true}, {id: 'SP-4', name: 'Smouha station', country: 'EG', city: 'Alexandria', active: false},
  ];

  const shoppers = [
    {id: 'C-301', name: 'Amal Rayan', country: 'SA', city: 'Jeddah', joined: '2026-05-04', orders: 14, spent: 812, status: 'active'},
    {id: 'C-302', name: 'Badr Waleed', country: 'SA', city: 'Jeddah', joined: '2026-06-19', orders: 9, spent: 455.5, status: 'active'},
    {id: 'C-303', name: 'Joud Hisham', country: 'SA', city: 'Riyadh', joined: '2026-07-01', orders: 6, spent: 301, status: 'active'},
    {id: 'C-304', name: 'Nour Magdy', country: 'EG', city: 'Cairo', joined: '2026-06-22', orders: 11, spent: 3140, status: 'active'},
    {id: 'C-305', name: 'Omar Ashraf', country: 'EG', city: 'Alexandria', joined: '2026-08-03', orders: 4, spent: 990, status: 'active'},
    {id: 'C-306', name: 'Shahd Ziad', country: 'SA', city: 'Dammam', joined: '2026-09-30', orders: 2, spent: 74, status: 'blocked', blocked: 'Three orders were not collected.'},
  ];
  const complaints = [
    {id: 'CM-19', shopper: 'C-303', order: 'GO-7111', on: '2026-10-17', text: 'The cheese expires tomorrow and I was not told.', status: 'new'},
    {id: 'CM-18', shopper: 'C-302', order: 'GO-7114', on: '2026-10-17', text: 'One bottle was broken.', status: 'new'},
    {id: 'CM-17', shopper: 'C-301', order: 'GO-7116', on: '2026-10-14', text: 'I was charged delivery twice.', status: 'refunded', amount: 12, answer: 'We returned the second charge.', by: 'Nora Aziz'},
    {id: 'CM-16', shopper: 'C-306', order: 'GO-7108', on: '2026-10-10', text: 'I want my fee back for the order I did not collect.', status: 'refused', answer: 'The order was ready and waited all day.', by: 'Nora Aziz'},
    {id: 'CM-15', shopper: 'C-304', order: 'GO-7113', on: '2026-10-06', text: 'The app showed the wrong pickup time.', status: 'answered', answer: 'The store has corrected its times.', by: 'Nora Aziz'},
  ];

  const ads = [
    {id: 'AD-44', title: 'Wadi Fresh weekend', slot: 'Home banner', store: 'S-102', from: '2026-10-15', to: '2026-10-22', price: 900, views: 18400, clicks: 612, status: 'showing'},
    {id: 'AD-43', title: 'Greek yogurt, sponsored', slot: 'Sponsored product', store: 'S-102', from: '2026-10-12', to: '2026-11-11', price: 300, views: 5200, clicks: 190, status: 'showing'},
    {id: 'AD-45', title: 'Nile Basket opening week', slot: 'Home banner', store: 'S-201', from: '2026-10-24', to: '2026-10-31', price: 6000, views: 0, clicks: 0, status: 'scheduled'},
    {id: 'AD-42', title: 'Bread after six', slot: 'Fire banner', store: 'S-103', from: '2026-09-20', to: '2026-09-27', price: 450, views: 7300, clicks: 244, status: 'ended'},
    {id: 'AD-41', title: 'Cheese week', slot: 'Fire banner', store: 'S-105', from: '2026-10-10', to: '2026-10-24', price: 450, views: 2100, clicks: 31, status: 'off'},
  ];
  const adPlans = [
    {store: 'S-102', price: 300, status: 'active', renews: '2026-11-12'}, {store: 'S-201', price: 3000, status: 'active', renews: '2026-11-03'},
    {store: 'S-105', price: 300, status: 'cancelled', renews: '2026-10-30'},
  ];

  // Message credits sold to stores. Al Noor's are read from its own Messaging.
  const credits = [
    {id: 'CR-12', store: 'S-104', on: '2026-10-14', credits: 500, price: 500}, {id: 'CR-11', store: 'S-201', on: '2026-10-08', credits: 2000, price: 19000},
    {id: 'CR-10', store: 'S-102', on: '2026-10-05', credits: 2000, price: 1900}, {id: 'CR-09', store: 'S-102', on: '2026-09-02', credits: 500, price: 500},
  ];

  const sends = [
    {id: 'N-12', audience: 'Shoppers who have not ordered for 30 days', title: 'Your area has new offers', text: 'Food at a lower price is waiting near you.', on: '2026-10-15', status: 'sent', count: 214},
    {id: 'N-13', audience: 'Every store', title: 'When payouts are sent', text: 'From November, each day’s payout is sent the next morning, once approved.', on: '2026-10-21', status: 'scheduled', count: 12},
    {id: 'N-14', audience: 'Shoppers in Egypt', title: 'Ramadan boxes', text: 'Order early and collect on your way home.', on: '', status: 'draft', count: 0},
    {id: 'N-10', audience: 'Shoppers in Saudi Arabia', title: 'Weekend offers near you', text: 'Food at a lower price from the stores around you.', on: '2026-10-05', status: 'sent', count: 5},
    {id: 'N-09', audience: 'Every store', title: 'Your yearly invoice is ready', text: 'Find it in Plan and fees.', on: '2026-09-28', status: 'sent', count: 12},
    {id: 'N-11', audience: 'Stores in a trial', title: 'Your trial ends soon', text: 'Pay the yearly fee to keep selling.', on: '2026-10-08', status: 'sent', count: 3},
  ];

  const team = [
    {id: 'T-1', name: 'Nora Aziz', role: 'owner', email: 'nora@grabt.example', status: 'active'},
    {id: 'T-2', name: 'Huda Karam', role: 'finance', email: 'huda@grabt.example', status: 'active'},
    {id: 'T-3', name: 'Adam Fares', role: 'support', email: 'adam@grabt.example', status: 'active'},
    {id: 'T-4', name: 'Basma Idris', role: 'operations', email: 'basma@grabt.example', status: 'active'},
    {id: 'T-5', name: 'Ziad Kamal', role: 'growth', email: 'ziad@grabt.example', status: 'active'},
    {id: 'T-6', name: 'Farah Nabil', role: 'support', email: 'farah@grabt.example', status: 'invited'},
    {id: 'T-7', name: 'Hatem Sobhy', role: 'operations', email: 'hatem@grabt.example', status: 'inactive'},
  ];

  const settings = {
    SA: {vat: 15, trial: 14, grace: 7, delivery: 12, minOrder: 50, adPrice: 300, methods: ['Mada', 'Apple Pay', 'Card', 'Cash on pickup', 'Cash on delivery']},
    EG: {vat: 14, trial: 14, grace: 7, delivery: 30, minOrder: 150, adPrice: 3000, methods: ['Vodafone Cash', 'Cash on pickup', 'Cash on delivery']},
  };
  const cities = [
    {id: 'CT-1', name: 'Riyadh', country: 'SA', areas: 48, active: true}, {id: 'CT-2', name: 'Jeddah', country: 'SA', areas: 39, active: true}, {id: 'CT-3', name: 'Dammam', country: 'SA', areas: 21, active: true},
    {id: 'CT-4', name: 'Cairo', country: 'EG', areas: 76, active: true}, {id: 'CT-5', name: 'Alexandria', country: 'EG', areas: 42, active: true}, {id: 'CT-6', name: 'Mansoura', country: 'EG', areas: 0, active: false},
  ];
  const pricing = {maxDiscount: 60, stepMinutes: 60, fireHours: 6, likelyBuyers: 50, dailyAlerts: 3, safetyMargin: 5};

  const activity = [
    ['2026-10-17', '16:40', 'Huda Karam', 'Approved payout GP-1043', 'S-103', 'Money', ''],
    ['2026-10-13', '12:05', 'Huda Karam', 'Recorded the money for Rawabi Delivery Office (TRF-55902)', null, 'Delivery', ''],
    ['2026-10-17', '11:05', 'Nora Aziz', 'Paused the listing Pasta', 'S-101', 'Marketplace', 'The photo shows another brand of pasta.'],
    ['2026-10-17', '15:30', 'Nora Aziz', 'Refunded SAR 3.50 to a shopper', 'S-101', 'Shoppers', 'Sorry. SAR 3.50 is on its way back to you.'],
    ['2026-10-14', '09:20', 'Nora Aziz', 'Refunded SAR 12.00 to a shopper', 'S-103', 'Shoppers', 'Charged delivery twice.'],
    ['2026-10-13', '11:00', 'Adam Fares', 'Opened the store and left', 'S-104', 'Stores', 'Help with product import.'],
    ['2026-10-12', '10:10', 'Nora Aziz', 'Answered a message', 'S-103', 'Requests', ''],
    ['2026-10-11', '18:30', 'Nora Aziz', 'Suspended the store', 'S-107', 'Stores', 'Three reports of food sold past its date.'],
    ['2026-10-15', '11:20', 'Adam Fares', 'Added the store and invited the owner', 'S-204', 'Stores', ''],
    ['2026-10-12', '15:30', 'Huda Karam', 'Checked a changed payout account', 'S-102', 'Money', ''],
    ['2026-10-10', '09:45', 'Huda Karam', 'Sent a payment reminder', 'S-105', 'Money', ''],
    ['2026-10-09', '17:00', 'Adam Fares', 'Added the store and invited the owner', 'S-106', 'Stores', ''],
    ['2026-10-09', '14:32', 'Adam Fares', 'Left the store', 'S-101', 'Stores', 'Help with a barcode that would not scan.'],
    ['2026-10-09', '14:15', 'Adam Fares', 'Opened the store', 'S-101', 'Stores', 'Help with a barcode that would not scan.'],
    ['2026-10-06', '10:00', 'Adam Fares', 'Opened the store and left', 'S-201', 'Stores', 'Help with a delivery setting.'],
    ['2026-10-05', '08:00', 'Grabt', 'Closed the store: the trial ended', 'S-108', 'Stores', 'No way of paying was chosen.'],
    ['2026-10-03', '08:00', 'Grabt', 'Closed the store: the yearly fee was not paid', 'S-203', 'Stores', ''],
    ['2026-09-27', '13:10', 'Basma Idris', 'Opened the store and left', 'S-202', 'Stores', 'Help with the wallet account.'],
  ].map(([on, at, by, what, storeId, module, reason]) => ({on, at, by, what, store: storeId, module, reason}));

  // What Grabt earned in the months already closed. October is added up from the records.
  const months = [['May', 3180, 21400], ['June', 4420, 29800], ['July', 5610, 33100], ['August', 6890, 41500], ['September', 7740, 46200]];
  return {months, stores, ledger, payouts, invoices, offices, closings, messages, demos, jobs, applications, listings, orders, offers, ratings, drivers, starts, shoppers, complaints, ads, adPlans, credits, sends, team, settings, cities, pricing, activity, seq: 400};
}

let cache = null;
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
export function load() { if (!cache) { cache = read() || seed(); save(); } return cache; }
export function save() { try { sessionStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) { /* storage blocked */ } }
export function reset() { cache = seed(); save(); return cache; }

/* ---------- who is signed in, and where they look ---------- */
export const me = () => { const B = load(); let id = ''; try { id = sessionStorage.getItem(WHO) || ''; } catch (e) { /* none */ } return B.team.find(t => t.id === id && t.status === 'active') || B.team[0]; };
export const setMe = id => { try { sessionStorage.setItem(WHO, id); } catch (e) { /* storage blocked */ } };
export const areas = () => AREAS[me().role];
export const may = action => ACTIONS[action].includes(me().role);
export const whoMay = action => ACTIONS[action].map(r => ROLES[r].name).join(' or ');
export const country = () => { try { const c = sessionStorage.getItem(WHERE); return COUNTRIES[c] ? c : 'all'; } catch (e) { return 'all'; } };
export const setCountry = c => { try { sessionStorage.setItem(WHERE, c); } catch (e) { /* storage blocked */ } };
export const here = c => country() === 'all' || c === country();

/* ---------- stores ---------- */
export const rawStore = id => load().stores.find(s => s.id === id);
// The retailer app's own figures, for the sample business: its products, people, plan and balance.
const erpDays = () => daysOf(loadMarket(), loadSales());
const erpOpenDays = () => erpDays().filter(d => d.status !== 'paid' && d.status !== 'held'); // what a payout can send now
let catalog = null;
// The catalog is a file, so it is read once before the first page is drawn.
let shopOrders = [];
export const loadStoreCatalog = () => Promise.all([loadJson('catalog.json'), loadPricing(), loadDemo(), loadJson('shop-orders.json')]).then(([file, stored, , orders]) => { catalog = {file, stored}; shopOrders = orders.orders; });
const erpProducts = () => (catalog ? catalogOf(catalog.stored, catalog.file.products).filter(p => !applyStored(catalog.stored, p).archived).length : 0);
const erpOwner = () => { const m = TM.loadTeam().members.find(x => x.role === 'owner' && x.status === 'active'); return m ? {owner: m.name, email: m.email} : {}; };
const erpTeam = () => {
  const T = TM.loadTeam();
  return T.members.filter(m => m.status !== 'revoked').map(m => ({name: m.name, role: TM.roleName(T, m), status: m.status === 'pending' ? 'invited' : m.status}));
};
const erpBranches = () => OG.loadOrg().branches.map(b => branch(b.name, b.city, b.kind, b.status === 'active' ? 'open' : 'closed'));
function erpPlan() {
  const p = ST.planOf(), due = p.due;
  return {status: p.status, model: ST.paidSince(p) ? 'year' : '', since: ST.paidSince(p), renews: p.renews, due: due ? {amount: due.amount, on: due.on} : null, trialEnds: ST.trialEnds().on};
}
export function storeOf(id) {
  const s = rawStore(id);
  if (!s) return null;
  if (id !== ERP_STORE) return {...s, type: typeFrom(s.type)};
  return {...s, type: ST.businessOf().type, name: ST.businessOf().name, plan: erpPlan(), products: erpProducts(), team: erpTeam(), branches: erpBranches(), drivers: grabtDrives() ? 'grabt' : 'own', ...erpOwner()};
}
export const allStores = () => load().stores.map(s => storeOf(s.id));
export const stores = () => allStores().filter(s => here(s.country));
// Al Noor's ratings are the votes of its own shop orders; the other stores' are the Brain's records.
function ownRatings() {
  const demo = peekDemo(), hidden = hiddenVotes(), list = allOrders(shopOrders);
  return Object.entries(allVotesOf()).map(([key, vote]) => {
    const [orderId, code] = key.split(':'), o = list.find(x => x.id === orderId), b = demo && OF.batchOf(demo, inventoryCodeOf(code));
    return o && o.status === 'collected' ? {id: key, own: true, store: ERP_STORE, shopper: '', on: isoOf(o.date), product: b ? b.product : code, order: orderId, stars: voteDetail(key, vote).stars, status: hidden.includes(key) ? 'hidden' : 'showing'} : null;
  }).filter(Boolean);
}
const isoOf = text => { const m = /^(\d+) (\w{3}) (\d{4})$/.exec(text || ''); return m ? `${m[3]}-${String(MON.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}` : text; };
// A record kept from before stars (liked or not) reads as 5 or 2 stars.
export const ratings = () => [...ownRatings(), ...load().ratings].map(r => (r.stars ? r : {...r, stars: r.liked ? 5 : 2})).sort((a, b) => b.on.localeCompare(a.on));
export const ratingsOf = id => ratings().filter(r => r.store === id && r.status === 'showing');
export const nameOfStore = id => storeOf(id)?.name || '—';
export function balanceOf(id) {
  // As the store reads it: every day not settled yet, money the bank holds included.
  if (id === ERP_STORE) return cents(erpDays().filter(d => d.status !== 'paid').reduce((n, d) => n + d.bank, 0) / 100);
  return cents(load().ledger.filter(l => l.store === id).reduce((n, l) => n + l.amount, 0));
}
export const heldOf = id => (id === ERP_STORE ? cents(erpDays().filter(d => d.status === 'held').reduce((n, d) => n + d.bank, 0) / 100) : 0);
export function ledgerOf(id) {
  if (id !== ERP_STORE) return load().ledger.filter(l => l.store === id).slice().sort((a, b) => b.on.localeCompare(a.on));
  return daysOf(loadMarket(), loadSales()).map(d => ({id: d.date, on: d.date, kind: 'day', amount: d.bank / 100, what: d.status === 'paid' ? 'Settled' : d.status === 'held' ? 'Held by the bank' : d.bank < 0 ? 'Commission owed on cash orders' : 'Online orders, less the commission', ref: plural(d.orders, 'order'), status: d.status, fee: d.fee / 100}));
}
// What a store owes Grabt: a negative balance, or a yearly fee not taken.
export const owedBy = s => cents(Math.max(0, -balanceOf(s.id)) + (s.plan.due ? s.plan.due.amount : 0));
export function statusOf(s) {
  if (s.suspended) return 'suspended';
  if (['closed', 'ended'].includes(s.plan.status)) return 'closed';
  if (s.plan.status === 'grace') return 'failed';
  if (balanceOf(s.id) < 0) return 'owes';
  return s.plan.status === 'trial' ? 'trial' : 'active';
}
export const STORE_STATUS = {active: ['success', 'Active'], trial: ['neutral', 'Trial'], owes: ['warning', 'Owes'], failed: ['danger', 'Failed'], closed: ['neutral', 'Closed'], suspended: ['danger', 'Suspended']};
export const rateOf = id => (id === ERP_STORE ? commissionText(TODAY_ISO) : rawStore(id).commission?.rate != null ? `${rawStore(id).commission.rate}%` : commissionText(TODAY_ISO));
export const paysText = s => (s.plan.model === 'year' ? `Yearly fee and ${rateOf(s.id)} commission` : s.plan.status === 'trial' ? 'Free trial' : 'Not paid');
export const lastOrderOf = id => (id === ERP_STORE ? ownOrders().map(o => o.on) : load().orders.filter(o => o.store === id).map(o => o.on)).sort().pop() || '';
export const priceOf = c => grabtTerms().yearly[c];
// A store's yearly fee: its open branches and warehouses, and its users above the ones they include.
export const billOf = s => (s.id === ERP_STORE ? yearlyBill(s.country, OG.activeBranches(OG.loadOrg()).length, TM.activeMembers(TM.loadTeam()).length)
  : yearlyBill(s.country, s.branches.filter(b => b.status === 'open').length, s.team.filter(m => m.status === 'active').length));

/* ---------- what Grabt earns ---------- */
// October from the records: commission booked, yearly fees taken, Grabt's share of the offices' delivery fees, service fees and ads.
export function earned(c, month = '2026-10') {
  const D = load(), mine = id => storeOf(id).country === c;
  const own = mine(ERP_STORE) ? erpDays().filter(d => d.date.startsWith(month)).reduce((n, d) => n + d.fee, 0) / 100 : 0;
  const fees = own + D.ledger.filter(l => l.kind === 'fee' && l.on.startsWith(month) && mine(l.store)).reduce((n, l) => n - l.amount, 0);
  const subs = invoices().filter(i => i.kind === 'sub' && i.status === 'paid' && i.on.startsWith(month) && mine(i.store)).reduce((n, i) => n + i.amount, 0);
  const delivery = closings().filter(x => x.to.startsWith(month) && officeOf(x.office).country === c).reduce((n, x) => n + shareOf(x), 0);
  const service = marketOrders().filter(o => o.on.startsWith(month) && !['cancelled', 'failed'].includes(o.status) && mine(o.store)).reduce((n, o) => n + (o.service || 0), 0);
  const credits = creditSales().filter(x => x.on.startsWith(month) && mine(x.store)).reduce((n, x) => n + x.price, 0);
  const ads = D.ads.filter(a => a.from.startsWith(month) && a.status !== 'scheduled' && mine(a.store)).reduce((n, a) => n + a.price, 0);
  return {fees: cents(fees), subs: cents(subs), delivery: cents(delivery), service: cents(service), ads: cents(ads), credits: cents(credits), total: cents(fees + subs + delivery + service + ads + credits)};
}
// Al Noor's invoices are the payments on its own Plan and fees page.
export const invoices = () => [...ST.planOf().payments.map((p, i, all) => ({id: `INV-${p.on.slice(2, 4)}${p.on.slice(5, 7)}-A${all.length - i}`, store: ERP_STORE, on: p.on, period: `${p.on.slice(0, 4)}–${Number(p.on.slice(0, 4)) + 1}`, amount: p.amount, status: p.state, kind: 'sub'})), ...load().invoices]
  .sort((a, b) => b.on.localeCompare(a.on));
// Message credits: what each store bought, and what it has left.
export const creditSales = () => [...loadMessaging().log.filter(x => x.credits > 0).map((x, i, all) => ({id: `CR-A${all.length - i}`, store: ERP_STORE, on: x.on, credits: x.credits, price: (BUNDLES.find(b => b.credits === x.credits) || {price: x.credits}).price})), ...load().credits].sort((a, b) => b.on.localeCompare(a.on));
const CREDITS_LEFT = {'S-102': 1340, 'S-104': 480, 'S-201': 1120};
export const creditsOf = id => (id === ERP_STORE ? loadMessaging().credits : CREDITS_LEFT[id] || 0);
// The delivery apps a store sells on: [name, status].
const SAMPLE_APPS = {'S-102': [['Talabat', 'connected'], ['Jahez', 'failed']], 'S-105': [['HungerStation', 'connected']], 'S-201': [['Talabat', 'paused']]};
export const APP_STATE = APP_STATUS;
export const appsOf = id => (id === ERP_STORE ? APPS.map(([k, name]) => [name, loadChannels().apps[k].status]).filter(a => a[1] !== 'off') : SAMPLE_APPS[id] || []);

/* ---------- delivery offices: Grabt takes a share of every delivery, and the money is closed by week ---------- */
export const officeOf = id => load().offices.find(o => o.id === id) || null;
export const offices = () => load().offices.filter(o => here(o.country));
export const shareRateOf = id => officeOf(id).share ?? grabtTerms().officeShare;
export const driversOf = id => load().drivers.filter(d => d.office === id);
export const shareOf = x => cents(x.fees * x.share / 100);
// The store was paid for the goods at the counter, so its drivers hold only the delivery fees of cash orders; it keeps its part of the delivery fees. Above zero it owes Grabt the rest; below zero Grabt pays it.
export const netOfClosing = x => cents(x.cash - (x.fees - shareOf(x)));
export const CLOSING_STATUS = {toclose: ['warning', 'To close'], topay: ['warning', 'To pay'], late: ['danger', 'Late'], paid: ['success', 'Paid']};
export const closingState = x => (x.status === 'topay' && x.due < TODAY_ISO ? 'late' : x.status);
// This week's delivered orders of an office that are not in a closing yet.
function openWeek(officeId) {
  const taken = new Set(load().closings.flatMap(x => x.orders || []));
  const list = marketOrders().filter(o => o.status === 'delivered' && o.by === 'grabt' && o.on >= '2026-10-12' && driverOf(o.driver)?.office === officeId && !taken.has(o.id));
  if (!list.length) return null;
  return {id: `CL-${officeId}`, office: officeId, from: '2026-10-12', to: '2026-10-18', deliveries: list.length, fees: cents(list.reduce((n, o) => n + o.delivery, 0)),
    cash: cents(list.filter(o => o.pay === 'cash').reduce((n, o) => n + o.delivery, 0)), share: shareRateOf(officeId), status: 'toclose', orders: list.map(o => o.id)};
}
export function closings() {
  const live = load().offices.map(o => openWeek(o.id)).filter(Boolean);
  const order = x => ['late', 'toclose', 'topay', 'paid'].indexOf(closingState(x));
  return [...live, ...load().closings].sort((a, b) => order(a) - order(b) || b.to.localeCompare(a.to));
}
export const closingOf = id => closings().find(x => x.id === id) || null;
export const closeWeek = id => done('money.pay', () => {
  const x = closingOf(id);
  if (!x || x.status !== 'toclose') return {error: 'This week is already closed.'};
  const kept = load().closings.find(c => c.id === id), newId = kept ? id : next('CL');
  const row = {...x, id: newId, status: 'topay', due: addDays(TODAY_ISO, 3)};
  if (kept) Object.assign(kept, row); else load().closings.unshift(row);
  log(`Closed the week of ${officeOf(x.office).name}`, null, 'Delivery');
  return {id: newId};
});
export const settleClosing = (id, ref) => done('money.pay', () => {
  const x = load().closings.find(c => c.id === id);
  if (!x || x.status !== 'topay') return {error: 'This closing is not waiting for money.'};
  if (need(ref, 'x')) return {error: 'Enter the payment reference.'};
  Object.assign(x, {status: 'paid', paidOn: TODAY_ISO, ref: ref.trim(), by: me().name});
  log(`Recorded the money for ${officeOf(x.office).name} (${ref.trim()})`, null, 'Delivery');
});
export const setOffice = (id, status) => done('delivery.manage', () => {
  const o = officeOf(id);
  o.status = status; log(`${status === 'suspended' ? 'Suspended' : 'Let back'} ${o.name}`, null, 'Delivery');
});
export const setOfficeShare = (id, rate, reason) => done('settings.edit', () => {
  const o = officeOf(id), own = String(rate).trim() === '' ? null : Number(rate);
  if (own !== null && !(own >= 0 && own <= 100)) return {error: 'Enter a share from 0 to 100, or leave it empty.'};
  o.share = own; log(`Set ${o.name}’s share to ${own === null ? 'the standard' : own + '%'}`, null, 'Delivery', String(reason || '').trim());
});
export const setStoreCommission = (id, rate, reason) => done('settings.edit', () => {
  const own = String(rate).trim() === '' ? null : Number(rate);
  if (own !== null && !(own >= 0 && own <= 100)) return {error: 'Enter a commission from 0 to 100, or leave it empty.'};
  if (need(reason, 'x')) return {error: 'Enter why the commission changes.'};
  rawStore(id).commission = own === null ? null : {rate: own, reason: reason.trim()};
  if (id === ERP_STORE) setGrabtTerms({custom: [...grabtTerms().custom, {rate: own, from: TODAY_ISO}]});
  log(`Set the commission to ${own === null ? 'the standard' : own + '%'}`, id, 'Stores', reason.trim());
});
export const feeTerms = () => { const t = grabtTerms(); return {tiers: tiersOn(TODAY_ISO).map((r, i) => ({...r, label: tierLabel(i, TODAY_ISO)})), commissionText: commissionText(TODAY_ISO), serviceFee: serviceFeeRate(), serviceLimits: {SA: serviceLimitsOf('SA'), EG: serviceLimitsOf('EG')}, officeShare: t.officeShare, yearly: t.yearly, listYearly: t.listYearly, extraUser: t.extraUser, listExtraUser: t.listExtraUser, freeUsers: t.freeUsers, discount: Object.fromEntries(['SA', 'EG'].map(c => [c, t.listYearly[c] > t.yearly[c] ? Math.round((1 - t.yearly[c] / t.listYearly[c]) * 100) : 0]))}; };

/* ---------- the log ---------- */
function log(what, storeId, module, reason = '') {
  // The sample day goes on a minute with each change, so entries keep their order after a reload.
  const n = load().activity.filter(a => a.on === TODAY_ISO).length;
  const at = `${String(14 + Math.floor(n / 60) % 9).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  load().activity.unshift({on: TODAY_ISO, at, by: me().name, what, store: storeId || null, module, reason});
}
export const activityOf = id => load().activity.filter(a => !id || a.store === id);
const next = prefix => `${prefix}-${++load().seq}`;
const no = action => (may(action) ? '' : `Only ${whoMay(action)} can do this.`);
const done = (action, fn) => { const why = no(action); if (why) return {error: why}; const r = fn(); if (r && r.error) return r; save(); return {ok: true, ...r}; };
const need = (value, words) => (String(value || '').trim() ? '' : words);

/* ---------- actions on a store ---------- */
export const addStore = v => done('store.edit', () => {
  const s = store(next('S'), v.name.trim(), v.type, v.country, v.city, v.owner.trim(), TODAY_ISO, {status: 'trial', model: '', trialEnds: addDays(TODAY_ISO, load().settings[v.country].trial)},
    {phone: v.phone.trim(), email: v.email.trim(), branches: [branch(v.branch.trim(), v.city)], team: [person(v.owner.trim(), 'Owner', 'invited')]});
  load().stores.push(s); log(`Added the store ${s.name} and invited ${s.owner}`, s.id, 'Stores'); return {id: s.id};
});
export const editStore = (id, v) => done('store.edit', () => {
  const s = rawStore(id);
  Object.assign(s, {type: v.type, city: v.city, drivers: v.drivers}, id === ERP_STORE ? {} : {owner: v.owner.trim(), email: v.email.trim()});
  if (s.id === ERP_STORE) setDriversBy(v.drivers);
  log('Changed the store details', id, 'Stores', v.reason);
});
export const branchCities = id => (id === ERP_STORE ? OG.CITIES : load().cities.filter(c => c.country === rawStore(id).country).map(c => c.name));
export const addBranch = (id, v) => done('store.edit', () => {
  if (id === ERP_STORE) { // into the store's own Branches
    const o = OG.loadOrg(), d = {...v, code: OG.nextBranchCode(o, v.kind)}, [field, error] = Object.entries(OG.branchProblems(o, d, ''))[0] || [];
    if (error) return {field, error};
    OG.addBranch(o, d, {name: `${me().name}, Grabt`});
    log(`Added the ${v.kind.toLowerCase()} ${v.name.trim()}`, id, 'Stores', v.reason);
    return {};
  }
  const s = rawStore(id);
  if (s.branches.some(b => b.name.toLowerCase() === v.name.trim().toLowerCase())) return {error: 'This store already has a branch with that name.'};
  s.branches.push(branch(v.name.trim(), v.city, v.kind)); log(`Added the ${v.kind.toLowerCase()} ${v.name.trim()}`, id, 'Stores', v.reason);
});
export const setBranch = (id, name, status) => done('store.edit', () => { const b = rawStore(id).branches.find(x => x.name === name); b.status = status; log(`${status === 'open' ? 'Opened' : 'Closed'} the branch ${name}`, id, 'Stores'); });
export const invitePerson = (id, v) => done('store.edit', () => {
  if (id !== ERP_STORE) { rawStore(id).team.push(person(v.name.trim(), v.role, 'invited')); log(`Invited ${v.name.trim()} as ${v.role}`, id, 'Stores', v.reason); return; }
  // The sample business: the invitation goes into its own Team.
  const T = TM.loadTeam(), d = {name: v.name, email: v.email, role: v.role, locations: [v.place]};
  const bad = Object.values(TM.memberProblems(T, d))[0];
  if (bad) return {error: bad};
  const out = TM.inviteMember(T, d, {name: `${me().name}, Grabt`, grabt: true});
  if (out.error) return out;
  log(`Invited ${out.member.name} as ${TM.roleName(T, out.member)}`, id, 'Stores', v.reason);
});
export const storeRoles = () => TM.loadTeam().roles.filter(r => r.id !== 'owner').map(r => [r.id, r.name]);
export const storePlaces = () => [TM.ALL_LOCATIONS, ...TM.LOCATIONS];
export const setPerson = (id, name, status) => done('store.edit', () => {
  const t = rawStore(id).team.find(x => x.name === name);
  if (status === 'again') { log(`Sent the invitation to ${name} again`, id, 'Stores'); return; }
  t.status = status; log(`${status === 'inactive' ? 'Removed access for' : 'Gave access back to'} ${name}`, id, 'Stores');
});
export const suspendStore = (id, reason) => done('store.suspend', () => {
  if (need(reason, 'x')) return {error: 'Enter why the store is suspended.'};
  rawStore(id).suspended = {on: TODAY_ISO, by: me().name, reason: reason.trim()};
  if (id === ERP_STORE) suspendByGrabt(reason.trim(), me().name, TODAY_ISO);
  load().listings.filter(l => l.store === id && l.status === 'showing').forEach(l => { l.status = 'paused'; l.bySuspend = true; });
  log('Suspended the store', id, 'Stores', reason.trim());
});
export const reopenStore = id => done('store.suspend', () => {
  rawStore(id).suspended = null;
  if (id === ERP_STORE) reopenByGrabt();
  load().listings.filter(l => l.store === id && l.bySuspend).forEach(l => { l.status = 'showing'; delete l.bySuspend; });
  log('Reopened the store', id, 'Stores');
});
export const extendTrial = (id, days, reason) => done('store.edit', () => {
  if (id === ERP_STORE) {
    const was = ST.trialEnds().on, to = addDays(was > TODAY_ISO ? was : TODAY_ISO, Number(days));
    ST.extendTrial(to);
    deliverMessage({id: `TRIAL-${to}`, to: 'store', title: 'Your free trial is longer', text: `It now ends on ${day(to)}.`, on: TODAY_ISO, now: true});
    log(`Extended the trial to ${day(to)}`, id, 'Stores', reason);
    return {};
  }
  const s = rawStore(id), from = s.plan.trialEnds > TODAY_ISO ? s.plan.trialEnds : TODAY_ISO;
  s.plan = {status: 'trial', model: '', trialEnds: addDays(from, Number(days))};
  log(`Extended the trial to ${day(s.plan.trialEnds)}`, id, 'Stores', reason);
});
export const addNote = (id, text) => done('store.edit', () => { rawStore(id).notes.unshift({on: TODAY_ISO, by: me().name, text: text.trim()}); log('Added a note', id, 'Stores'); });
export const remind = id => done('money.pay', () => {
  const owed = owedBy(storeOf(id)), text = money(owed, rawStore(id).country);
  if (!(owed > 0)) return {error: 'This store owes nothing.'};
  if (id === ERP_STORE) deliverMessage({id: next('PAY'), to: 'store', title: `You owe Grabt ${text}`, text: 'Pay it now, or it is taken from your next payout.', on: TODAY_ISO, now: true});
  log(`Sent a payment reminder: ${money(owedBy(storeOf(id)), rawStore(id).country)}`, id, 'Money');
});
export const recordPayment = (id, amount, ref) => done('money.pay', () => {
  const s = storeOf(id), owed = owedBy(s), paid = cents(Number(amount));
  if (!(paid > 0)) return {error: 'Enter an amount greater than zero.'};
  if (paid > owed + 0.004) return {error: `Enter no more than ${money(owed, s.country)}, what the store owes.`};
  if (need(ref, 'x')) return {error: 'Enter the payment reference.'};
  if (id === ERP_STORE) {
    if (paid + 0.004 < owed) return {error: `In this prototype, ${s.name} pays the whole amount.`};
    if (balanceOf(id) < 0) payOwed(loadMarket(), erpDays().filter(d => d.status !== 'paid')); // as the store's own Pay now does
    if (s.plan.due) ST.payDue({amount: s.plan.due.amount, last4: ''});
  } else {
    const raw = rawStore(id);
    let rest = paid;
    if (raw.plan.due) {
      if (rest + 0.004 < raw.plan.due.amount) return {error: `Enter at least ${money(raw.plan.due.amount, s.country)}, the yearly fee.`};
      rest = cents(rest - raw.plan.due.amount);
      load().invoices.filter(i => i.store === id && i.status === 'failed').forEach(i => { i.status = 'paid'; });
      raw.plan = {...raw.plan, status: 'active', due: null, renews: addDays(TODAY_ISO, 365)};
    }
    if (rest > 0) load().ledger.push({id: next('L'), store: id, on: TODAY_ISO, kind: 'payment', amount: rest, what: 'Payment from the store', ref: ref.trim()});
    if (balanceOf(id) >= 0) load().invoices.filter(i => i.store === id && i.status === 'topay').forEach(i => { i.status = 'paid'; });
  }
  log(`Recorded a payment of ${money(paid, s.country)} (${ref.trim()})`, id, 'Money');
});
export const adjustBalance = (id, direction, amount, reason) => done('money.pay', () => {
  const s = storeOf(id), n = cents(Number(amount));
  if (!(n > 0)) return {error: 'Enter an amount greater than zero.'};
  if (need(reason, 'x')) return {error: 'Enter why the balance changes.'};
  if (id === ERP_STORE) return {error: `In this prototype, the balance of ${s.name} comes from its own orders.`};
  load().ledger.push({id: next('L'), store: id, on: TODAY_ISO, kind: 'adjust', amount: direction === 'add' ? n : -n, what: `Correction: ${reason.trim()}`, ref: me().name});
  log(`Corrected the balance by ${money(direction === 'add' ? n : -n, s.country)}`, id, 'Money', reason.trim());
});

/* ---------- payouts ---------- */
export const PAYOUT_STATUS = {approve: ['warning', 'To approve'], approved: ['warning', 'To pay'], paid: ['success', 'Paid'], failed: ['danger', 'Failed'], rejected: ['neutral', 'Rejected']};
// The sample business has one payout to approve while its balance is above zero; the money is its own open days.
export function payouts() {
  const B = load(), list = B.payouts.slice(), owed = cents(balanceOf(ERP_STORE) - heldOf(ERP_STORE));
  if (owed > 0 && !list.some(p => p.store === ERP_STORE && ['approve', 'approved', 'failed'].includes(p.status))) {
    const days = erpOpenDays();
    list.push({id: 'GP-1046', store: ERP_STORE, amount: owed, status: 'approve', on: TODAY_ISO, what: `${plural(days.reduce((n, d) => n + d.orders, 0), 'order')}, less the commission`, live: true});
  }
  const rank = {approve: 0, failed: 1, approved: 2, paid: 3, rejected: 4};
  return list.filter(p => here(storeOf(p.store).country)).sort((a, b) => rank[a.status] - rank[b.status] || b.on.localeCompare(a.on));
}
export const payoutOf = id => payouts().find(p => p.id === id) || null;
const held = id => { let p = load().payouts.find(x => x.id === id); if (!p) { const live = payoutOf(id); if (!live) return null; p = {...live, live: true}; load().payouts.push(p); } return p; };
export const approvePayout = id => done('money.pay', () => {
  const p = held(id), s = storeOf(p.store);
  if (p.status !== 'approve') return {error: 'This payout is not waiting for approval.'};
  if (s.suspended) return {error: 'The store is suspended. Reopen it or refuse the payout.'};
  Object.assign(p, {status: 'approved', approvedBy: me().name, approvedOn: TODAY_ISO});
  log(`Approved payout ${id} of ${money(p.amount, s.country)}`, p.store, 'Money');
});
export const rejectPayout = (id, reason) => done('money.pay', () => {
  if (need(reason, 'x')) return {error: 'Enter why it is refused.'};
  const p = held(id);
  Object.assign(p, {status: 'rejected', reason: reason.trim()});
  log(`Refused payout ${id}`, p.store, 'Money', reason.trim());
});
export const markPaid = (id, ref) => done('money.pay', () => {
  if (need(ref, 'x')) return {error: 'Enter the bank or wallet reference.'};
  const p = held(id), s = storeOf(p.store);
  if (p.status !== 'approved') return {error: 'Approve the payout first.'};
  Object.assign(p, {status: 'paid', paidOn: TODAY_ISO, ref: ref.trim()});
  if (p.store === ERP_STORE) payOwed(loadMarket(), erpOpenDays());
  else load().ledger.push({id: next('L'), store: p.store, on: TODAY_ISO, kind: 'payout', amount: -p.amount, what: `Payout sent to the ${s.account?.method === 'Wallet' ? 'wallet' : 'bank'}`, ref: id});
  log(`Marked payout ${id} paid (${ref.trim()})`, p.store, 'Money');
});
export const markFailed = (id, reason) => done('money.pay', () => {
  if (need(reason, 'x')) return {error: 'Enter what the bank said.'};
  const p = held(id);
  Object.assign(p, {status: 'failed', reason: reason.trim()});
  log(`Marked payout ${id} failed`, p.store, 'Money', reason.trim());
});
export const retryPayout = id => done('money.pay', () => { const p = held(id); Object.assign(p, {status: 'approved', reason: ''}); log(`Set payout ${id} to be sent again`, p.store, 'Money'); });
export const accountChanged = s => !!s.account && daysFrom(s.account.changedOn) > -14;

/* ---------- requests ---------- */
// Messages from the website and the app. Chats from shoppers are separate (Requests, Chats).
export const allMessages = () => load().messages.slice().sort((a, b) => b.on.localeCompare(a.on) || b.id.localeCompare(a.id, 'en', {numeric: true}));
export const messageOf = id => load().messages.find(m => m.id === id) || null;
export const replyMessage = (id, text) => done('requests.handle', () => {
  if (need(text, 'x')) return {error: 'Enter your answer.'};
  const m = messageOf(id);
  m.replies.push({by: me().name, on: TODAY_ISO, text: text.trim()}); m.status = 'answered';
  log(`Answered ${m.name}`, null, 'Requests');
});
export const closeMessage = id => done('requests.handle', () => { const m = messageOf(id); m.status = 'closed'; log(`Closed the message from ${m.name}`, null, 'Requests'); });

/* ---------- live chat with shoppers (Requests, Chats) ---------- */
const hhmm = () => new Date().toTimeString().slice(0, 5);
// A chat as the console shows it. state: waiting (nobody has it), mine, theirs (another person has it), closed.
export const chatList = () => chatsAll().filter(c => here(c.country)).map(c => {
  const last = [...c.thread].reverse().find(l => l.from !== 'note'), line = last || c.thread[0];
  return {...c, last: line.text, lastBy: line.from, on: c.thread[c.thread.length - 1].on, time: c.thread[c.thread.length - 1].time, waits: c.status === 'new', visible: c.thread.filter(l => l.from !== 'note').length};
});
export const chatOf = id => chatList().find(c => c.id === id) || null;
export const chatView = (c, name) => (c.status === 'closed' ? 'closed' : !c.owner ? 'waiting' : c.owner === name ? 'mine' : 'theirs');
export const chatsWaiting = () => chatList().filter(c => c.status === 'new' && !c.owner).length;
export const chatsToAnswer = () => chatList().filter(c => c.status === 'new').length;
const chatCheck = id => { const c = chatOf(id); return c || null; };
export const takeChatBy = id => done('requests.handle', () => { if (!chatCheck(id)) return {error: 'Chat not found.'}; takeChat(id, me().name); log(`Took the chat with ${chatOf(id).who}`, null, 'Requests'); });
export const sayInChat = (id, mode, text) => done('requests.handle', () => {
  const c = chatCheck(id); if (!c) return {error: 'Chat not found.'};
  if (c.status === 'closed') return {error: 'This chat is closed. Open it again to answer.'};
  if (c.owner && c.owner !== me().name) return {error: `${c.owner} has this chat. Take it over first.`};
  if (need(text, 'x')) return {error: mode === 'note' ? 'Write the note.' : 'Write your answer.'};
  if (mode === 'note') noteChat(id, me().name, text.trim(), TODAY_ISO, hhmm());
  else { grabtSays(id, me().name, text.trim(), TODAY_ISO, hhmm()); log(`Answered ${c.who} in chat`, null, 'Requests'); }
});
export const closeChatBy = id => done('requests.handle', () => { const c = chatCheck(id); if (!c) return {error: 'Chat not found.'}; closeChat(id, me().name, TODAY_ISO, hhmm()); log(`Closed the chat with ${c.who}`, null, 'Requests'); });
export const reopenChatBy = id => done('requests.handle', () => { const c = chatCheck(id); if (!c) return {error: 'Chat not found.'}; reopenChat(id, me().name, TODAY_ISO, hhmm()); log(`Opened the chat with ${c.who} again`, null, 'Requests'); });
export const passChat = (id, to) => done('requests.handle', () => { const c = chatCheck(id); if (!c) return {error: 'Chat not found.'}; if (!to) return {error: 'Choose who gets the chat.'}; takeChat(id, to); noteChat(id, me().name, `Passed to ${to}.`, TODAY_ISO, hhmm()); log(`Passed the chat with ${c.who} to ${to}`, null, 'Requests'); });
export const SAVED_REPLIES = [{label: 'Checking now', text: 'Thank you for writing to Grabt. I am checking this now.'}, {label: 'Send order number', text: 'Please send the order number and I will look into it.'}, {label: 'Refund on its way', text: 'Your refund is on its way. It can take a few days to show.'}, {label: 'Store told', text: 'The store has been told. They will contact you shortly.'}];
export const salesPeople = () => load().team.filter(t => t.status === 'active').map(t => t.name);

export const setDemo = (id, status, v = {}) => done('requests.handle', () => {
  const d = load().demos.find(x => x.id === id);
  if (status === 'scheduled' && !v.when) return {error: 'Choose the day of the demo.'};
  if (status === 'scheduled' && v.when < TODAY_ISO) return {error: 'Choose today or a later day.'};
  Object.assign(d, {status, ...(v.when ? {when: v.when} : {}), ...(v.note !== undefined ? {note: v.note.trim()} : {})});
  log(`${status === 'scheduled' ? 'Booked' : status === 'done' ? 'Finished' : 'Cancelled'} the demo for ${d.company}`, null, 'Requests');
});
export const setApplication = (id, status, note) => done('requests.handle', () => {
  const a = load().applications.find(x => x.id === id);
  a.status = status; if (note !== undefined) a.note = note.trim(); log(`Moved ${a.name}’s application to ${status}`, null, 'Requests');
});

/* ---------- marketplace ---------- */
// Al Noor's listings are its own live offers; the other stores' are the Brain's records.
function ownListings() {
  const demo = peekDemo(), O = OF.loadOffers(), held = grabtHolds(), stopped = grabtSuspended(), own = OF.marketOf(O).paused;
  if (!demo) return [];
  return O.offers.filter(o => held[o.id] || (o.listed && OF.isLive(o, demo))).map(o => {
    const b = OF.batchOf(demo, o.batch), hold = held[o.id], qty = b ? OF.shopUnitsOf(o, demo) : 0;
    const status = hold ? (hold.removed ? 'removed' : 'paused') : stopped || own ? 'paused' : qty ? 'showing' : 'soldout';
    return {id: o.id, store: ERP_STORE, product: o.product, image: catalog?.file.products.find(p => p.code === o.productCode)?.image || '', branch: storeOf(ERP_STORE).branches[0]?.name || '',
      was: o.original / 100, price: OF.priceAt(o.original, o.rate) / 100, qty, useBy: b?.iso || '', status, flag: null, own: true,
      why: hold ? hold.reason : stopped ? 'Grabt suspended the store.' : own ? 'The store paused its marketplace.' : '', byStore: !hold && !stopped && own};
  });
}
export const listings = () => [...ownListings(), ...load().listings];
export const listingOf = id => listings().find(x => x.id === id);

export const setListing = (id, status, reason = '') => done('market.moderate', () => {
  const l = load().listings.find(x => x.id === id) || listingOf(id);
  if (status === 'showing' && storeOf(l.store).suspended) return {error: 'The store is suspended.'};
  if (status !== 'showing' && need(reason, 'x')) return {error: 'Enter why.'};
  if (l.own) {
    if (status === 'showing') releaseOffer(id); else holdOffer(id, {reason: reason.trim(), by: me().name, on: TODAY_ISO, ...(status === 'removed' ? {removed: true} : {})});
  } else {
    l.status = status; l.why = status === 'showing' ? '' : reason.trim(); delete l.bySuspend; if (status === 'removed') l.flag = null;
  }
  log(`${status === 'showing' ? 'Showed' : status === 'paused' ? 'Paused' : 'Removed'} the listing ${l.product}`, l.store, 'Marketplace', reason);
});
export const clearFlag = id => done('market.moderate', () => { const l = load().listings.find(x => x.id === id); l.flag = null; log(`Checked the photo of ${l.product}: fine`, l.store, 'Marketplace'); });
// Bundles, group orders and promotion codes. Al Noor's are the ones on its own Marketplace; the others are the Brain's records.
function ownOffers() {
  const demo = peekDemo(), M = loadMarket(), O = OF.loadOffers(), stopped = grabtSuspended();
  if (!demo) return [];
  const baskets = M.baskets.map(b => {
    const phase = basketPhase(b), why = b.withdrawn ? `Withdrawn by ${b.withdrawnBy}` : stopped ? 'Grabt suspended the store' : basketBlock(M, b, demo, O);
    const f = basketFigures(M, b.items, b.rate, demo, O);
    return {id: b.id, kind: 'Bundle', title: b.title, price: f.missing.length ? null : f.price / 100, ends: b.to, why, mayStop: ['live', 'scheduled'].includes(phase), mayShow: !!b.byGrabt && b.to >= TODAY_ISO,
      status: phase === 'ended' ? 'ended' : b.withdrawn || (phase === 'live' && why) ? 'paused' : phase === 'scheduled' ? 'scheduled' : 'showing'};
  });
  const groups = M.rounds.map(r => ({id: r.id, kind: 'Group order', title: `Group ${r.id}`, price: roundValue(M, r, demo, O) / 100, ends: r.closes.date, why: r.why || '', sold: `${plural(unitsIn(r), 'unit')}, ${plural(membersOf(r), 'person', 'people')}`, status: r.state === 'open' ? 'showing' : 'ended'}));
  const codes = M.promos.map(p => { const phase = promoPhase(p); return {id: p.id, kind: 'Promotion code', title: `Code ${p.code}`, off: p.rate, ends: p.to, why: p.why || '', status: phase === 'live' ? 'showing' : phase === 'scheduled' ? 'scheduled' : 'ended'}; });
  return [...baskets, ...groups, ...codes].map(o => ({...o, store: ERP_STORE, own: true}));
}
export const offers = () => [...load().offers, ...ownOffers()];
export const setOffer = (id, status) => done('market.moderate', () => {
  const o = offers().find(x => x.id === id), words = `${status === 'showing' ? 'Showed' : status === 'paused' ? 'Paused' : 'Ended'} the offer ${o.title}`;
  if (o.own) { // a basket: the store sees who stopped it, and only Grabt puts it back
    const M = loadMarket(), b = M.baskets.find(x => x.id === id);
    if (status === 'showing') { b.withdrawn = false; delete b.byGrabt; delete b.withdrawnBy; delete b.withdrawnOn; }
    else Object.assign(b, {withdrawn: true, byGrabt: true, withdrawnBy: `${me().name}, Grabt`, withdrawnOn: TODAY_ISO});
    saveMarket(M);
  } else o.status = status;
  log(words, o.store, 'Marketplace');
});
export const setRating = (id, status) => done('market.moderate', () => {
  const r = ratings().find(x => x.id === id);
  if (r.own) { if (status === 'hidden') hideVote(id); else showVote(id); } else r.status = status;
  log(`${status === 'hidden' ? 'Hid' : 'Showed'} a rating of ${r.product}`, r.store, 'Marketplace');
});

/* ---------- delivery ---------- */
export const driverOf = id => load().drivers.find(d => d.id === id) || null;
// Every marketplace order of the sample business, read from its own sales: pickups, its own drivers' deliveries and the ones Grabt carries.
const STAGE = {waiting: 'new', picking: 'new', ready: 'ready', assigned: 'assigned', out: 'road', failed: 'failed', collected: 'collected', delivered: 'delivered', missed: 'cancelled', cancelled: 'cancelled'};
function ownOrders() {
  const S = loadSales(), demo = peekDemo();
  return S.orders.filter(isMarketOrder).map(o => {
    const sale = o.sale && S.sales.find(x => x.id === o.sale), go = isDelivery(o), d = go ? o.delivery : {attempts: []}, stage = queueStage(o), grabt = go && withGrabt(o);
    const total = (sale ? sale.total : totalsOf(handoverLines({...o, lines: o.lines.map(l => ({...l, picked: l.picked || l.ordered}))})).total + deliveryFeeOf(o) + serviceFeeOf(demo, o) - pointsOffOf(o)) / 100, fee = deliveryFeeOf(o) / 100;
    const service = (sale ? sale.service || 0 : serviceFeeOf(demo, o)) / 100, status = stage === 'send' ? (canDispatch(o) ? 'toassign' : 'new') : STAGE[stage];
    return {id: o.id, own: true, store: ERP_STORE, shopper: '', who: String(o.who || '').startsWith('Marketplace customer') ? '' : buyerOf(o), on: o.handedOn || o.createdOn, type: !go ? 'pickup' : groupCodeOf(o) ? 'group' : 'delivery', subtotal: cents(total - fee - service), delivery: fee, service, total,
      pay: marketPayOf(o) === 'cash' ? 'cash' : 'card', status, driver: grabt ? d.driverId || '' : '', by: grabt ? 'grabt' : 'store', late: deliveryLate(S, o), address: d.address || '', handover: d.handover || null, goodsBack: d.goodsBack || null, tries: d.attempts.length,
      storeDriver: grabt ? '' : d.driver || '', ...(status === 'failed' ? {reason: d.attempts.slice(-1)[0]?.reason || ''} : status === 'cancelled' ? {reason: o.cancelReason || ''} : {})};
  });
}
// Every marketplace order Grabt knows: Al Noor's own and the other stores'.
export const marketOrders = () => [...ownOrders(), ...load().orders];
export const buyerName = o => o.who || shopperOf(o.shopper).name;
export const orderOf = id => marketOrders().find(o => o.id === id) || null;
// Changes the store's own order behind one of ownOrders().
function onSale(id, change) {
  const S = loadSales(), o = S.orders.find(x => x.id === id);
  const r = change(S, o);
  if (!r?.error) saveSales(S);
  return r;
}
// Only the orders Grabt's drivers carry. A store's own drivers are seen inside that store.
export const grabtOrders = () => marketOrders().filter(o => o.type !== 'pickup' && o.by === 'grabt' && here(storeOf(o.store).country));
export const ORDER_STATUS = {new: ['warning', 'Waiting'], ready: ['success', 'Ready'], toassign: ['warning', 'To send'], assigned: ['neutral', 'Assigned'], road: ['neutral', 'Delivering'], delivered: ['success', 'Delivered'], collected: ['success', 'Collected'], failed: ['danger', 'Delivery failed'], cancelled: ['neutral', 'Cancelled']};
// The drivers who can take an order: the ones working in the store's city, or in its country when that city has none. The least busy first.
export const ordersNow = id => marketOrders().filter(o => o.driver === id && ['assigned', 'road'].includes(o.status)).length;
export function driversFor(o) {
  const s = storeOf(o.store), free = load().drivers.filter(d => d.status === 'on' && d.id !== o.driver && d.country === s.country && officeOf(d.office)?.status === 'active'), near = free.filter(d => d.city === s.city);
  return (near.length ? near : free).sort((a, b) => ordersNow(a.id) - ordersNow(b.id));
}
// Why an order that failed cannot go out again yet, or ''.
export const resendBlock = o => (o.status !== 'failed' || !o.own ? '' : o.tries >= MAX_ATTEMPTS ? `It was tried ${MAX_ATTEMPTS} times. The store can only cancel it.` : !o.goodsBack ? 'The driver still has the goods. It can go out again when the store confirms they are back.' : '');
export const assignDriver = (orderId, driverId) => done('delivery.manage', () => {
  const o = orderOf(orderId), d = driverOf(driverId);
  if (!d) return {error: 'Choose a driver.'};
  if (!['toassign', 'assigned', 'road', 'failed'].includes(o.status) || (o.own && o.status === 'road')) return {error: 'This order is not waiting for a driver.'};
  if (resendBlock(o)) return {error: resendBlock(o)};
  if (o.own) onSale(orderId, (S, so) => {
    Object.assign(so.delivery, {state: 'assigned', byGrabt: true, driver: `${d.name} (Grabt)`, driverId: d.id, assignedBy: me().name, assignedOn: TODAY_ISO, assignedAt: timeNow(S), handover: null, goodsBack: null});
  });
  else { o.driver = d.id; o.status = 'road'; o.late = false; delete o.reason; }
  log(`Gave order ${o.id} to ${d.name}`, o.store, 'Delivery');
});
export const setDelivered = (orderId, ok, reason = '') => done('delivery.manage', () => {
  const o = orderOf(orderId);
  if (o.status !== 'road') return {error: o.status === 'assigned' ? 'The store has not handed this order to the driver yet.' : 'This order is not on the road.'};
  if (!ok && need(reason, 'x')) return {error: 'Enter what happened.'};
  if (o.own) {
    const r = onSale(orderId, (S, so) => {
      if (!ok) { so.delivery.attempts.push({n: so.delivery.attempts.length + 1, on: TODAY_ISO, at: timeNow(S), driver: so.delivery.driver, reason: reason.trim(), note: '', by: me().name}); so.delivery.state = 'failed'; pushShopStatus(so, 'failed', reason.trim()); return {}; }
      const sold = sellAtDoor(S, peekDemo(), so, {method: o.pay === 'cash' ? 'cod' : 'card', recipient: 'Marketplace customer', evidence: 'Delivered by Grabt'});
      // The driver paid the store at the counter, so nothing is owed in the store's Delivery.
      if (!sold.error) { delete so.delivery.cash; pushShopStatus(so, 'collected'); }
      return sold;
    });
    if (r?.error) return r;
  } else { o.status = ok ? 'delivered' : 'failed'; o.late = false; o.on = TODAY_ISO; if (!ok) o.reason = reason.trim(); }
  log(`Order ${o.id}: ${ok ? 'delivered' : 'delivery failed'}`, o.store, 'Delivery', reason.trim());
});
export const cancelOrder = (orderId, reason) => done('delivery.manage', () => {
  if (need(reason, 'x')) return {error: 'Enter why it is cancelled.'};
  const o = orderOf(orderId); o.status = 'cancelled'; o.reason = reason.trim(); log(`Cancelled order ${o.id}`, o.store, 'Delivery', reason.trim());
});
// The driver pays the store for the goods at the counter and keeps the delivery fee of a cash order. Grabt settles with the office each week.
export const feesKept = id => cents(marketOrders().filter(o => o.driver === id && o.status === 'delivered' && o.pay === 'cash' && o.on >= '2026-10-12').reduce((n, o) => n + o.delivery, 0));
export const addOffice = v => done('delivery.manage', () => {
  const name = v.name.trim();
  if (load().offices.some(o => o.name.toLowerCase() === name.toLowerCase())) return {field: 'name', error: 'An office already has this name.'};
  const o = {id: next('OFC'), name, country: load().cities.find(c => c.name === v.city).country, city: v.city, contact: v.contact.trim(), phone: v.phone.trim(), share: null, status: 'active'};
  load().offices.push(o); log(`Added the delivery office ${name}`, null, 'Delivery'); return {id: o.id};
});
export const addDriver = v => done('delivery.manage', () => {
  if (load().drivers.some(d => d.phone.replace(/\s/g, '') === v.phone.replace(/\s/g, ''))) return {error: 'A driver already has this phone number.'};
  const point = load().starts.find(p => p.id === v.start);
  if (officeOf(v.office).country !== point.country) return {field: 'start', error: 'Choose a start point in the office’s country.'};
  const d = {id: next('DR'), name: v.name.trim(), country: point.country, city: point.city, start: point.id, office: v.office, status: 'invited', phone: v.phone.trim()};
  load().drivers.push(d); log(`Added the driver ${d.name}`, null, 'Delivery'); return {id: d.id};
});
export const setDriver = (id, status) => done('delivery.manage', () => {
  const d = driverOf(id);
  if (status === 'suspended' && ordersNow(id)) return {error: 'Give the driver’s orders to another driver first.'};
  if (status === 'suspended' && load().orders.some(o => o.driver === id && o.status === 'road')) return {error: 'The driver has an order on the road.'};
  d.status = status; log(`${status === 'suspended' ? 'Suspended' : 'Let back'} the driver ${d.name}`, null, 'Delivery');
});
export const addStart = v => done('delivery.manage', () => { load().starts.push({id: next('SP'), name: v.name.trim(), city: v.city, country: load().cities.find(c => c.name === v.city).country, active: true}); log(`Added the start point ${v.name.trim()}`, null, 'Delivery'); });
export const setStart = (id, active) => done('delivery.manage', () => { const p = load().starts.find(x => x.id === id); p.active = active; log(`${active ? 'Turned on' : 'Turned off'} the start point ${p.name}`, null, 'Delivery'); });

/* ---------- shoppers ---------- */
// A shopper of the app who is not one of the Brain's sample shoppers (an order of the sample business).
export const shopperOf = id => load().shoppers.find(c => c.id === id) || (id === '' ? {id: '', name: 'Marketplace customer', city: 'Riyadh', country: 'SA', status: 'active'} : null);
// A complaint with who wrote it and what the order was. Al Noor's are the reports shoppers send from the shopper app; the store answers them
// too, and Grabt may answer until it has.
function ownComplaints() {
  const S = loadSales();
  return marketReports(S).map(r => {
    const order = S.orders.find(o => shopOrderIdOf(o) === r.order), sale = order.sale && S.sales.find(x => x.id === order.sale);
    // Before it is collected, an order is worth everything the shopper asked for.
    const total = sale ? sale.total : totalsOf(handoverLines({...order, lines: order.lines.map(l => ({...l, picked: l.ordered}))})).total + deliveryFeeOf(order) - pointsOffOf(order);
    return {id: r.id, own: true, order: r.order, on: r.on, text: r.text, storeId: ERP_STORE, who: 'Marketplace customer', total: Math.max(0, total) / 100,
      pay: marketPayOf(order) === 'cash' ? 'cash' : 'card',
      status: r.status === 'open' ? 'new' : r.outcome || 'answered', answer: r.note || '', by: r.handledBy || '', amount: r.refund, paidBy: r.paidBy,
      open: !r.grabt, storeBy: r.grabt ? r.storeBy : r.handledBy};
  });
}
export const complaints = () => [...ownComplaints(), ...load().complaints.map(c => {
  const o = orderOf(c.order);
  return {...c, storeId: o.store, who: shopperOf(c.shopper).name, total: o.total, pay: o.pay, open: c.status === 'new'};
})];
export const complaintOf = id => complaints().find(c => c.id === id) || null;
export const answerComplaint = (id, how, v) => done('shopper.manage', () => {
  const c = complaintOf(id), s = storeOf(c.storeId);
  if (!c.open) return {error: 'This complaint is already answered.'};
  if (need(v.answer, 'x')) return {error: 'Enter what to tell the shopper.'};
  const amount = cents(Number(v.amount));
  if (how === 'refunded') {
    if (!(amount > 0)) return {error: 'Enter an amount greater than zero.'};
    if (amount > c.total + 0.004) return {error: `Enter no more than ${money(c.total, s.country)}, the order total.`};
    if (!['store', 'grabt'].includes(v.paidBy)) return {error: 'Choose who pays the refund.'};
  }
  const refund = how === 'refunded' ? {amount, paidBy: v.paidBy} : {};
  if (how === 'refunded' && v.paidBy === 'store') {
    if (c.own) takeRefund({date: erpOpenDays().map(d => d.date).sort()[0] || TODAY_ISO, amount: Math.round(amount * 100), order: c.order});
    else load().ledger.push({id: next('L'), store: c.storeId, on: TODAY_ISO, kind: 'adjust', amount: -amount, what: `Refund to a shopper, order ${c.order}`, ref: me().name});
  }
  if (c.own) resolveReport(c.id, `${me().name}, Grabt`, v.answer, {grabt: true, outcome: how, ...(how === 'refunded' ? {refund: amount, paidBy: v.paidBy} : {})});
  else Object.assign(load().complaints.find(x => x.id === id), {status: how, answer: v.answer.trim(), by: me().name, ...refund});
  log(how === 'refunded' ? `Refunded ${money(amount, s.country)} to a shopper` : how === 'refused' ? 'Refused a refund' : 'Answered a complaint', c.storeId, 'Shoppers', v.answer.trim());
});
export const setShopper = (id, status, reason = '') => done('shopper.manage', () => {
  const c = shopperOf(id);
  if (status === 'blocked' && need(reason, 'x')) return {error: 'Enter why the shopper is blocked.'};
  c.status = status; c.blocked = reason.trim(); log(`${status === 'blocked' ? 'Blocked' : 'Unblocked'} ${c.name}`, null, 'Shoppers', reason.trim());
});

/* ---------- ads ---------- */
export const SLOTS = ['Home banner', 'Fire banner', 'Sponsored product'];
export const AD_STATUS = {showing: ['success', 'Showing'], scheduled: ['neutral', 'Scheduled'], ended: ['neutral', 'Ended'], off: ['neutral', 'Off']};
export const adOf = id => load().ads.find(a => a.id === id) || null;
export const sellAd = v => done('ads.sell', () => {
  const price = cents(Number(v.price));
  if (!(price > 0)) return {error: 'Enter a price greater than zero.'};
  if (v.to < v.from) return {error: 'Choose an end on or after the start.'};
  if (v.from < TODAY_ISO) return {error: 'Choose today or a later day.'};
  if (v.slot !== 'Sponsored product' && load().ads.some(a => a.slot === v.slot && ['showing', 'scheduled'].includes(a.status) && storeOf(a.store).country === storeOf(v.store).country && !(v.to < a.from || v.from > a.to))) return {error: `The ${v.slot.toLowerCase()} is already sold for those days.`};
  const a = {id: next('AD'), title: v.title.trim(), slot: v.slot, store: v.store, from: v.from, to: v.to, price, views: 0, clicks: 0, status: v.from > TODAY_ISO ? 'scheduled' : 'showing'};
  load().ads.unshift(a); log(`Sold the ${v.slot.toLowerCase()} “${a.title}”`, v.store, 'Ads'); return {id: a.id};
});
export const setAd = (id, status) => done('ads.sell', () => { const a = adOf(id); a.status = status; log(`${status === 'off' ? 'Turned off' : status === 'ended' ? 'Ended' : 'Turned on'} the ad “${a.title}”`, a.store, 'Ads'); });
export const setAdPlan = (storeId, status) => done('ads.sell', () => { const p = load().adPlans.find(x => x.store === storeId); p.status = status; log(`${status === 'active' ? 'Started' : 'Cancelled'} the ad plan`, storeId, 'Ads'); });

/* ---------- messages to people ---------- */
export const AUDIENCES = ['Every store', 'Stores in a trial', 'Stores that owe', 'Every shopper', 'Shoppers in Saudi Arabia', 'Shoppers in Egypt', 'Shoppers who have not ordered for 30 days'];
export function audienceCount(a) {
  const B = load();
  if (a === 'Every store') return B.stores.length;
  if (a === 'Stores in a trial') return allStores().filter(s => statusOf(s) === 'trial').length;
  if (a === 'Stores that owe') return allStores().filter(s => owedBy(s) > 0).length;
  if (a === 'Shoppers in Saudi Arabia') return B.shoppers.filter(c => c.country === 'SA' && c.status === 'active').length;
  if (a === 'Shoppers in Egypt') return B.shoppers.filter(c => c.country === 'EG' && c.status === 'active').length;
  if (a === 'Shoppers who have not ordered for 30 days') return 2;
  return B.shoppers.filter(c => c.status === 'active').length;
}
// A sent message arrives in the sample business's bell and in the shopper app, when its audience includes them (the sample shopper is in Saudi Arabia).
function reach(m) {
  const s = storeOf(ERP_STORE), to = m.audience === 'Every store' || (m.audience === 'Stores in a trial' && statusOf(s) === 'trial') || (m.audience === 'Stores that owe' && owedBy(s) > 0) ? 'store'
    : ['Every shopper', 'Shoppers in Saudi Arabia'].includes(m.audience) ? 'shopper' : '';
  if (to) deliverMessage({id: m.id, to, title: m.title, text: m.text, on: m.on, now: true});
}
export const sendMessage = v => done('message.send', () => {
  if (v.when === 'later' && !(v.on > TODAY_ISO)) return {error: 'Choose a day after today.'};
  const old = v.id && load().sends.find(x => x.id === v.id);
  const m = {id: old ? old.id : next('N'), audience: v.audience, title: v.title.trim(), text: v.text.trim(), on: v.when === 'later' ? v.on : v.when === 'draft' ? '' : TODAY_ISO, status: v.when === 'later' ? 'scheduled' : v.when === 'draft' ? 'draft' : 'sent', count: audienceCount(v.audience)};
  if (old) Object.assign(old, m); else load().sends.unshift(m);
  if (m.status === 'sent') reach(m);
  log(`${m.status === 'sent' ? 'Sent' : m.status === 'scheduled' ? 'Planned' : 'Saved a draft of'} the message “${m.title}”`, null, 'Messages');
});
export const dropMessage = id => done('message.send', () => { const B = load(), m = B.sends.find(x => x.id === id); B.sends = B.sends.filter(x => x.id !== id); log(`Removed the message “${m.title}”`, null, 'Messages'); });

/* ---------- team and settings ---------- */
export const inviteMember = v => done('team.manage', () => {
  if (load().team.some(t => t.email.toLowerCase() === v.email.trim().toLowerCase())) return {error: 'Someone with this email is already on the team.'};
  load().team.push({id: next('T'), name: v.name.trim(), role: v.role, email: v.email.trim(), status: 'invited'}); log(`Invited ${v.name.trim()} as ${ROLES[v.role].name}`, null, 'Team');
});
export const setMember = (id, change) => done('team.manage', () => {
  const t = load().team.find(x => x.id === id), owners = load().team.filter(x => x.role === 'owner' && x.status === 'active');
  if (t.role === 'owner' && owners.length === 1 && (change.status === 'inactive' || (change.role && change.role !== 'owner'))) return {error: 'The team needs one owner.'};
  Object.assign(t, change); log(change.role ? `Changed ${t.name} to ${ROLES[change.role].name}` : `${change.status === 'inactive' ? 'Removed' : 'Gave back'} ${t.name}’s access`, null, 'Team');
});
export const saveSettings = (c, part, v) => done('settings.edit', () => {
  // What Grabt charges is kept where the store app and the shop read it.
  const t = grabtTerms(), pct = x => String(x).trim() !== '' && Number(x) >= 0 && Number(x) <= 100;
  const rates = ['serviceFee', 'officeShare', 'discount', 'vat'].concat(part === 'tiers' ? [0, 1, 2, 3, 4].map(i => `r${i}`) : []);
  if (rates.some(k => k in v && !pct(v[k]))) return {error: 'Enter each percentage from 0 to 100.'};
  const bad = Object.entries(v).find(([k, x]) => k !== 'methods' && !(Number(x) >= 0 && String(x).trim() !== ''));
  if (bad) return {error: 'Enter a number in every field.'};
  const s = load().settings[c];
  if (part === 'tiers') {
    // The bands stay as they are; each row's commission is changed.
    const last = t.tiers.at(-1), rows = last.rows.map((r, i) => ({min: r.min, rate: Number(v[`r${i}`])}));
    if (JSON.stringify(rows) !== JSON.stringify(last.rows)) setGrabtTerms({tiers: [...t.tiers.filter(h => h.from !== TODAY_ISO), {from: TODAY_ISO, rows}]});
  }
  if (part === 'share') setGrabtTerms({officeShare: Number(v.officeShare)});
  if (part === 'service') {
    if (Number(v.serviceMin) > Number(v.serviceMax)) return {error: 'The least cannot be more than the most.'};
    setGrabtTerms({...(Number(v.serviceFee) !== serviceFeeRate() ? {serviceFee: [...t.serviceFee, {rate: Number(v.serviceFee), from: TODAY_ISO}]} : {}), serviceLimits: {...t.serviceLimits, [c]: {min: Number(v.serviceMin), max: Number(v.serviceMax)}}});
  }
  if (part === 'yearly') {
    // The launch price is the price before the discount, less the launch discount (0 ends the offer).
    const off = 1 - Number(v.discount) / 100, round2 = n => Math.round(n * 100) / 100;
    setGrabtTerms({listYearly: {...t.listYearly, [c]: Number(v.listYearly)}, yearly: {...t.yearly, [c]: round2(Number(v.listYearly) * off)}, listExtraUser: {...t.listExtraUser, [c]: Number(v.listExtraUser)}, extraUser: {...t.extraUser, [c]: round2(Number(v.listExtraUser) * off)}, freeUsers: {...t.freeUsers, [c]: Number(v.freeUsers)}});
  }
  Object.entries(v).filter(([k]) => !/^(r[0-4]|serviceFee|serviceMin|serviceMax|officeShare|discount|listYearly|listExtraUser|freeUsers)$/.test(k)).forEach(([k, x]) => { s[k] = k === 'methods' ? x : Number(x); });
  if (c === 'SA') setGrabtRates(s.delivery, s.minOrder);
  log(`Changed ${({tiers: 'the commission', share: 'the delivery office share', service: 'the service fee', yearly: 'the yearly fee'})[part] || part} for ${COUNTRIES[c].name}`, null, 'Settings');
});
export const savePricing = v => done('settings.edit', () => {
  if (Object.values(v).some(x => !(Number(x) >= 0 && String(x).trim() !== ''))) return {error: 'Enter a number in every field.'};
  if (Number(v.maxDiscount) > 100) return {error: 'The highest discount is at most 100%.'};
  Object.entries(v).forEach(([k, x]) => { load().pricing[k] = Number(x); }); log('Changed the pricing rules', null, 'Settings');
});
export const addCity = v => done('settings.edit', () => {
  if (load().cities.some(c => c.name.toLowerCase() === v.name.trim().toLowerCase())) return {error: 'This city is already there.'};
  load().cities.push({id: next('CT'), name: v.name.trim(), country: v.country, areas: 0, active: false}); log(`Added the city ${v.name.trim()}`, null, 'Settings');
});
export const setCity = (id, active) => done('settings.edit', () => { const c = load().cities.find(x => x.id === id); c.active = active; log(`${active ? 'Opened' : 'Closed'} ${c.name} to shoppers`, null, 'Settings'); });
export const saveJob = v => done('settings.edit', () => {
  const old = v.id && load().jobs.find(j => j.id === v.id);
  const j = {id: old ? old.id : next('J'), title: v.title.trim(), department: v.department, place: v.place.trim(), status: v.status};
  if (old) Object.assign(old, j); else load().jobs.unshift(j);
  log(`Saved the job opening ${j.title}`, null, 'Settings');
});

/* ---------- inside a client's store (the strip itself is components/inside.js) ---------- */
export const enterStore = (id, reason) => done('store.enter', () => {
  if (need(reason, 'x')) return {error: 'Enter why you are opening this store.'};
  log('Opened the store', id, 'Stores', reason.trim());
});
export const leaveStore = (id, reason) => { log('Left the store', id, 'Stores', reason); save(); };
