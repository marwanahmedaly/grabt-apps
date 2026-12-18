// Company settings store (owner, 25 Nov 2026). The one place the facts every module needs are kept: the business name and contact, the VAT rate, the return
// window, the receipt text and which areas raise alerts. Sales reads the VAT rate and return window, Purchasing reads the VAT rate, the receipt shows the name
// and the text, the bell reads the alerts. Kept in this tab (sessionStorage) as grabt.demo.settings.v1; a change is kept with who and when.
import {commissionRate, commissionText, tiersOn, tierLabel, yearlyBill, ownRateOn} from './grabt-link.js';
import {permOf, TODAY_ISO, loadTeam, activeMembers} from './team-data.js';
import {loadOrg, activeBranches} from './org-data.js';

import {ALERT_DAYS_MAX, categoryRules, categoryNames, unitNames, alertDaysOf} from './alert-days.js';
import {TYPES, READY, typeFrom} from './business-types.js';
import {startSample} from './workspace.js';

const KEY = 'grabt.demo.settings.v1';
export const ALERT_AREAS = ['Inventory', 'Purchasing', 'Team', 'Sales', 'Marketplace', 'Delivery'];
export const TIMEZONES = ['Asia/Riyadh', 'Asia/Dubai', 'Asia/Bahrain'];
export const CURRENCIES = ['SAR', 'AED', 'USD'];
export const LOYALTY = {per: 10, months: 12, chunk: 100, worth: 500}; // one point for every SAR 10; 100 points take off SAR 5.00 (halalas)
export const loyaltyRule = () => ({...LOYALTY, ...(loadSettings().rules || {}).loyalty});
export const BUSINESS_TYPES = TYPES;
const seed = () => ({
  business: {name: 'Al Noor Markets', type: 'Market', tz: 'Asia/Riyadh', currency: 'SAR', email: 'owner@alnoor.example', logo: 'sample', vatNo: '300123456700003'},
  rules: {vat: 15, returnDays: 14, footer: 'Thank you for shopping with us.', alerts: {Inventory: true, Purchasing: true, Team: true, Sales: true, Marketplace: true, Delivery: true}},
  history: [],
});
let cache = null;
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
export function loadSettings() { if (!cache) cache = read() || seed(); return cache; }
export function saveSettings(s = cache) { cache = s; try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked */ } return s; }
export function resetSettings() { cache = seed(); saveSettings(cache); return cache; }
export const businessOf = () => { const b = {...seed().business, ...loadSettings().business}; return {...b, type: typeFrom(b.type)}; };
export const rulesOf = () => { const r = loadSettings().rules, d = seed().rules; return {...d, ...r, alerts: {...d.alerts, ...(r || {}).alerts}, alertDays: Object.fromEntries(categoryNames().map(c => [c, alertDaysOf(c)]))}; };
export const companyName = () => businessOf().name;
// A Custom business that has not made its own lists yet.
export const setupPending = () => businessOf().setup === 'pending';
// The three setup steps of a Custom business: categories, units and the two warning days.
export function saveSetup({categories, units, early, urgent}) {
  const s = loadSettings();
  s.catalog = {categories: categories.map(name => ({name, early, urgent})), units: [...units]};
  s.business = {...businessOf(), setup: 'done'}; saveSettings(s);
}
// Each person's own choice of which areas show in their bell. An area the business has off stays off for everyone.
export const myAlertsOf = name => ({...((loadSettings().mine || {})[name] || {})});
export function saveMyAlerts(name, alerts) { const s = loadSettings(); s.mine = {...(s.mine || {}), [name]: alerts}; saveSettings(s); }
const log = (s, by, what) => { s.history = [{on: TODAY_ISO, by: by.name, what}, ...(s.history || [])]; };

// who may change what: the owner. The store manager reads the settings (roles plan, section 5)
export const mayChangeBusiness = (T, by) => permOf(T, by.name, 'finance.pay') === 'allowed';
export const mayChangeRules = (T, by) => permOf(T, by.name, 'finance.pay') === 'allowed';

export function businessProblems(v) {
  const e = {};
  if (!String(v.name || '').trim()) e.name = 'Enter the trading name.';
  else if (String(v.name).trim().length > 60) e.name = 'Keep the name under 60 characters.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v.email || '').trim())) e.email = 'Enter an email address such as name@company.com.';
  if (!TIMEZONES.includes(v.tz)) e.tz = 'Choose a time zone.';
  if (!CURRENCIES.includes(v.currency)) e.currency = 'Choose a currency.';
  return e;
}
export function saveBusiness(v, by, T) {
  if (!mayChangeBusiness(T, by)) return {error: 'Your role cannot change the business details.'};
  const e = businessProblems(v); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const s = loadSettings(), old = businessOf();
  s.business = {name: v.name.trim(), type: old.type, tz: v.tz, currency: v.currency, email: v.email.trim(), logo: v.logo || old.logo, vatNo: old.vatNo};
  const changed = Object.keys(s.business).filter(k => s.business[k] !== old[k]);
  if (changed.length) log(s, by, `Changed the business details: ${changed.join(', ')}`);
  saveSettings(s);
  return {ok: true};
}
export function rulesProblems(v) {
  const e = {};
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(String(v.vat)) || Number(v.vat) > 30) e.vat = 'Enter the VAT rate as a percentage from 0 to 30, with at most two decimals.';
  if (!/^\d{1,3}$/.test(String(v.returnDays)) || Number(v.returnDays) < 1 || Number(v.returnDays) > 365) e.returnDays = 'Enter the return window as a whole number of days, from 1 to 365.';
  if (v.vatNo && !/^3\d{14}$/.test(String(v.vatNo).trim())) e.vatNo = 'A Saudi VAT number has 15 digits and starts with 3.';
  if (String(v.footer || '').length > 120) e.footer = 'Keep the receipt text under 120 characters.';
  return e;
}
export function saveRules(v, by, T) {
  if (!mayChangeRules(T, by)) return {error: 'Only the owner changes the tax and returns rules.'};
  const e = rulesProblems(v); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const s = loadSettings(), old = rulesOf(), oldVat = businessOf().vatNo;
  s.business = {...businessOf(), vatNo: String(v.vatNo || '').trim()};
  const vatNoChanged = s.business.vatNo !== oldVat;
  s.rules = {...s.rules, vat: Number(v.vat), returnDays: Number(v.returnDays), footer: String(v.footer || '').trim(), alerts: {...old.alerts, ...(v.alerts || {})}};
  const changed = []; if (vatNoChanged) changed.push('VAT number');
  if (s.rules.vat !== old.vat) changed.push(`VAT ${old.vat}% to ${s.rules.vat}%`);
  if (s.rules.returnDays !== old.returnDays) changed.push(`return window ${old.returnDays} to ${s.rules.returnDays} days`);
  if (s.rules.footer !== old.footer) changed.push('receipt text');
  for (const a of ALERT_AREAS) if (s.rules.alerts[a] !== old.alerts[a]) changed.push(`${a} alerts ${s.rules.alerts[a] ? 'on' : 'off'}`);
  if (changed.length) log(s, by, 'Changed the rules: ' + changed.join(', '));
  saveSettings(s);
  return {ok: true};
}

// ---------- how early a batch counts as expiring, for each category ----------
export function alertDaysProblems(v) {
  const e = {};
  for (const c of categoryNames()) if (!/^\d+$/.test(String(v[c]).trim()) || Number(v[c]) < 1 || Number(v[c]) > ALERT_DAYS_MAX) e[c] = `Enter whole days from 1 to ${ALERT_DAYS_MAX}.`;
  return e;
}
export function saveAlertDays(v, by, T) {
  if (!mayChangeRules(T, by)) return {error: 'Only the owner changes the alert days.'};
  const e = alertDaysProblems(v); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const s = loadSettings(), old = rulesOf().alertDays;
  s.rules = {...rulesOf(), alertDays: Object.fromEntries(categoryNames().map(c => [c, Number(v[c])]))};
  s.catalog = {...s.catalog, categories: categoryRules().map(c => ({name: c.name, early: Number(v[c.name]), urgent: Math.min(c.urgent, Math.max(0, Number(v[c.name]) - 1))}))};
  const changed = categoryNames().filter(c => Number(v[c]) !== old[c]).map(c => `${c} ${old[c]} to ${Number(v[c])} days`);
  if (changed.length) log(s, by, 'Changed the expiry alerts: ' + changed.join(', '));
  saveSettings(s);
  return {ok: true};
}

// ---------- the business's own categories and units (12 Dec 2026) ----------
// The type gives the starting list; the owner changes it. A category or unit that products use cannot be renamed or removed.
export const listsOf = () => ({categories: categoryRules(), units: unitNames()});
const keepLists = (s, lists) => { s.catalog = {categories: lists.categories.map(c => ({...c})), units: [...lists.units]}; };
const nameProblem = (name, list, old) => (!name ? 'Enter a name.' : name.length > 30 ? 'Keep the name under 30 characters.' : list.some(x => x !== old && x.toLowerCase() === name.toLowerCase()) ? 'That name is already in your list.' : '');
export function categoryProblems(v, old = '') {
  const e = {}, name = String(v.name || '').trim(), whole = x => /^\d{1,3}$/.test(String(x).trim()) && Number(x) > 0 && Number(x) <= ALERT_DAYS_MAX;
  const n = nameProblem(name, categoryNames(), old); if (n) e.name = n;
  if (!whole(v.early)) e.early = `Enter whole days from 1 to ${ALERT_DAYS_MAX}.`;
  if (!whole(v.urgent)) e.urgent = `Enter whole days from 1 to ${ALERT_DAYS_MAX}.`;
  else if (!e.early && Number(v.urgent) >= Number(v.early)) e.urgent = 'A smaller number than the early one.';
  return e;
}
export function saveCategory(old, v, by, T) {
  if (!mayChangeRules(T, by)) return {error: 'Only the owner changes the categories.'};
  const e = categoryProblems(v, old); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const s = loadSettings(), lists = listsOf(), row = {name: String(v.name).trim(), early: Number(v.early), urgent: Number(v.urgent)};
  const at = lists.categories.findIndex(c => c.name === old);
  if (at >= 0) lists.categories[at] = row; else lists.categories.push(row);
  keepLists(s, lists);
  log(s, by, at >= 0 ? `Changed the category ${row.name}: warns ${row.early} and ${row.urgent} days before` : `Added the category ${row.name}`);
  saveSettings(s);
  return {ok: true};
}
export function removeCategory(name, by, T) {
  if (!mayChangeRules(T, by)) return {error: 'Only the owner changes the categories.'};
  const s = loadSettings(), lists = listsOf();
  if (lists.categories.length < 2) return {error: 'Keep at least one category.'};
  lists.categories = lists.categories.filter(c => c.name !== name);
  keepLists(s, lists); log(s, by, `Removed the category ${name}`); saveSettings(s);
  return {ok: true};
}
export const unitProblems = (name, old = '') => nameProblem(String(name || '').trim(), unitNames(), old);
export function saveUnit(old, name, by, T) {
  if (!mayChangeRules(T, by)) return {error: 'Only the owner changes the units.'};
  const bad = unitProblems(name, old); if (bad) return {error: bad};
  const s = loadSettings(), lists = listsOf(), value = String(name).trim(), at = lists.units.indexOf(old);
  if (at >= 0) lists.units[at] = value; else lists.units.push(value);
  keepLists(s, lists); log(s, by, at >= 0 ? `Renamed the unit ${old} to ${value}` : `Added the unit ${value}`); saveSettings(s);
  return {ok: true};
}
export function removeUnit(name, by, T) {
  if (!mayChangeRules(T, by)) return {error: 'Only the owner changes the units.'};
  const s = loadSettings(), lists = listsOf();
  if (lists.units.length < 2) return {error: 'Keep at least one unit.'};
  lists.units = lists.units.filter(u => u !== name);
  keepLists(s, lists); log(s, by, `Removed the unit ${name}`); saveSettings(s);
  return {ok: true};
}

// Only Grabt changes a business's type (from the Brain). Their lists stay; the new type only adds what is missing.
export function setBusinessType(type) {
  if (!BUSINESS_TYPES.includes(type)) return;
  const s = loadSettings(), lists = listsOf(), ready = READY[type] || {categories: [], units: []};
  keepLists(s, {categories: [...lists.categories, ...ready.categories.filter(c => !lists.categories.some(x => x.name === c[0])).map(([name, early, urgent]) => ({name, early, urgent}))],
    units: [...lists.units, ...ready.units.filter(u => !lists.units.includes(u))]});
  s.business = {...businessOf(), type, setup: 'done'}; saveSettings(s);
}

// ---------- low stock and spike alerts (12 Dec 2026) ----------
const STOCK_RULES = {when: 'reorder', receiver: true, manager: true, owner: false, stopApps: true, factor: 2, days: 2, usual: 28};
export const stockRules = () => ({...STOCK_RULES, ...(loadSettings().stockRules || {})});
export function saveStockRules(v, by) {
  const s = loadSettings(); s.stockRules = {...stockRules(), ...v}; log(s, by, 'Changed the stock alerts'); saveSettings(s);
}

// ---------- how the business pays for Grabt (13 Dec 2026) ----------
// A free trial of 14 days, then one fee a year, and a commission on everything sold on the marketplace. Register sales are never charged.
// status: 'trial'; 'ended' (the trial ended unpaid: only the payment opens); 'active'; 'grace' (a payment failed: 7 days to pay);
// 'closed' (not paid in time: only the payment opens). history: the day the paid time began, so trial days carry no commission.
export const TRIAL_ENDS = {on: '2026-11-01', label: '1 Nov 2026', days: 14};
export const trialEnds = () => { const to = planOf().trialTo; return to ? {on: to, label: `${shortDay(to)} ${to.slice(0, 4)}`, days: TRIAL_ENDS.days + Math.round((Date.parse(to) - Date.parse(TRIAL_ENDS.on)) / 864e5)} : TRIAL_ENDS; };
const blankPlan = status => ({status, history: [], auto: true, renews: '', due: null, early: false, payments: [], card: ''});
// The price is shown in the business's own currency; Grabt sets it for each country.
const PRICE_COUNTRY = {SAR: 'SA', EGP: 'EG'};
export const priceMarket = () => { const c = businessOf().currency, id = PRICE_COUNTRY[c]; return id ? {id, currency: c} : {id: 'SA', currency: 'SAR'}; };
export const priceText = n => `${priceMarket().currency} ${Number(n).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
// The yearly fee of this business: its branches and warehouses, and its users above the ones they include.
export const billNow = () => yearlyBill(priceMarket().id, activeBranches(loadOrg()).length, activeMembers(loadTeam()).length);
export const yearlyPrice = () => billNow().total;
const later = (iso, months = 0, days = 0) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + months); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const shortDay = iso => { const d = new Date(iso + 'T00:00:00Z'); return `${d.getUTCDate()} ${d.toLocaleString('en-US', {month: 'short', timeZone: 'UTC'})}`; };
// The sample business paid its first year in September: 5 branches and warehouses, and 12 users above the 5 they include.
const SEPTEMBER = {SA: 1850, EG: 18500};
const samplePlan = () => ({...blankPlan('active'), history: [{from: '2026-09-01'}], renews: '2027-09-01', card: '4242', payments: [{on: '2026-09-01', what: 'Yearly fee', amount: SEPTEMBER[priceMarket().id], state: 'paid'}]});
export function planOf() {
  const p = loadSettings().plan;
  if (!p) return samplePlan();
  // A tab kept from before the yearly fee starts from the sample.
  return p.history && !p.requests ? p : samplePlan();
}
export const paidSince = (p = planOf()) => (p.history.length ? p.history[0].from : '');
export const commissionNow = () => commissionRate(TODAY_ISO);
export const customNow = () => ownRateOn(TODAY_ISO) !== null;
export const commissionTextNow = () => commissionText(TODAY_ISO);
export const tiersNow = () => tiersOn(TODAY_ISO).map((r, i) => ({...r, label: tierLabel(i, TODAY_ISO)}));
export const feeRateOn = date => (paidSince() && paidSince() <= date ? commissionRate(date) : 0);
// Why the app is closed, or ''.
export const planGate = () => (['ended', 'closed'].includes(planOf().status) ? planOf().status : '');
// What is owed on the yearly fee (a payment that did not go through, or paid time that ended with renewal off), and the last day to pay it
// before Grabt closes.
export function dueNow(p = planOf()) {
  const x = p.due;
  if (!x) return null;
  return {amount: x.amount, lapsed: !!x.lapsed, on: shortDay(x.on), by: shortDay(later(x.on, 0, 7))};
}
// The two reminders before the year renews or ends.
export function renewalReminders(p = planOf()) {
  if (p.status !== 'active' || !p.renews) return [];
  return [[30, '30 days before'], [7, '7 days before']].map(([days, before]) => ({id: 'renew-' + days, on: later(p.renews, 0, -days), before,
    title: `Your Grabt year ${p.auto ? 'renews' : 'ends'} soon`, text: p.auto ? 'It renews automatically.' : 'Pay to keep it.'}));
}

function change(fn) { const s = loadSettings(), p = planOf(); fn(p); s.plan = p; saveSettings(s); return p; }
const paid = (p, amount) => { p.status = 'active'; p.due = null; p.early = false; if (!p.history.length) p.history.push({from: TODAY_ISO}); p.payments.unshift({on: TODAY_ISO, what: 'Yearly fee', amount, state: 'paid'}); p.renews = later(TODAY_ISO, 12); };

export function startTrial({type, name} = {}) {
  const s = loadSettings();
  s.business = {...businessOf(), ...(BUSINESS_TYPES.includes(type) ? {type} : {}), ...(String(name || '').trim() ? {name: String(name).trim()} : {})};
  // A new business starts with the lists of its type; a Custom one is asked for its own.
  delete s.catalog; if (s.rules) delete s.rules.alertDays;
  s.business.setup = s.business.type === 'Custom' ? 'pending' : 'done';
  if (type) { if (s.business.type === 'Pharmacy') s.business.workspace = 'pharmacy'; else delete s.business.workspace; startSample(); }
  s.plan = blankPlan('trial'); saveSettings(s); return s.plan;
}
// A card for the yearly fee. Only its last four digits are kept. During the trial nothing is taken.
export const payYearly = ({amount, last4}) => change(p => { p.card = last4; if (p.status === 'trial') { p.early = true; return; } paid(p, amount); });
// Grabt gives a longer trial; a trial that ended unpaid opens again.
export const extendTrial = to => change(p => { if (['trial', 'ended'].includes(p.status)) { p.status = 'trial'; p.trialTo = to; } });
export const setRenewal = auto => change(p => { p.auto = !!auto; });
export const endTrial = ({amount = yearlyPrice()} = {}) => change(p => { if (!p.early) { p.status = 'ended'; return; } paid(p, amount); });
export const failRenewal = ({amount}) => change(p => { p.status = 'grace'; p.payments.unshift({on: TODAY_ISO, what: 'Yearly fee', amount, state: 'failed'}); p.due = {on: TODAY_ISO, amount}; });
export const endPaidTime = ({amount}) => change(p => { p.status = 'grace'; p.auto = false; p.due = {on: TODAY_ISO, amount, lapsed: true}; });
export const closeUnpaid = () => change(p => { p.status = 'closed'; });
export const examplePlan = status => { const s = loadSettings(); s.plan = status === 'active' ? samplePlan() : blankPlan(status); saveSettings(s); };

export function loyaltyProblems(v) {
  const e = {}, whole = (x, max) => /^\d{1,5}$/.test(String(x)) && Number(x) >= 1 && Number(x) <= max;
  if (!whole(v.per, 1000)) e.per = 'Enter a whole amount in SAR, from 1 to 1,000.';
  if (!whole(v.months, 60)) e.months = 'Enter whole months, from 1 to 60.';
  if (!whole(v.chunk, 10000)) e.chunk = 'Enter a whole number of points, from 1 to 10,000.';
  if (!/^\d{1,4}(\.\d{1,2})?$/.test(String(v.worth)) || Number(v.worth) <= 0) e.worth = 'Enter an amount in SAR, such as 5.00.';
  return e;
}
export function saveLoyalty(v, by, T) {
  if (!mayChangeRules(T, by)) return {error: 'Only the owner changes the points rule.'};
  const e = loyaltyProblems(v); if (Object.keys(e).length) return {error: Object.values(e)[0], errors: e};
  const s = loadSettings();
  s.rules = {...s.rules, loyalty: {per: Number(v.per), months: Number(v.months), chunk: Number(v.chunk), worth: Math.round(Number(v.worth) * 100)}};
  log(s, by, 'Changed the loyalty points rule');
  saveSettings(s);
  return {ok: true};
}
