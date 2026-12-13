// The categories, units and warning days of this business, by its type (owner, 12 Dec 2026). One place, read by Inventory, Home, Offers, Analytics,
// Products and the bell. A batch shows Expiring from the early day and Urgent from the urgent day. Read straight from the settings store, so that the
// stock helpers can use it without a cycle.
import {READY, typeFrom} from './business-types.js';

export const DEFAULT_ALERT_DAYS = 5;
export const DEFAULT_URGENT_DAYS = 2;
export const ALERT_DAYS_MAX = 365;
const KEY = 'grabt.demo.settings.v1';

function store() {
  try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; }
}
export const businessType = () => typeFrom(store().business?.type || 'Market');
// A Custom business that skipped its setup uses the Market lists.
const ready = () => READY[businessType()] || READY.Market;

// [{name, early, urgent}]: the saved list, or the ready list of the type. A tab saved before 12 Dec kept one number for each category.
export function categoryRules() {
  const s = store(), saved = s.catalog?.categories;
  if (saved && saved.length) return saved.map(c => ({...c}));
  const old = (s.rules || {}).alertDays || {};
  return ready().categories.map(([name, early, urgent]) => { const e = Number(old[name] ?? early); return {name, early: e, urgent: Math.min(urgent, Math.max(0, e - 1))}; });
}
export const categoryNames = () => categoryRules().map(c => c.name);
export const unitNames = () => { const u = store().catalog?.units; return u && u.length ? [...u] : [...ready().units]; };
const ruleOf = category => categoryRules().find(c => c.name === category);
export const alertDaysOf = category => ruleOf(category)?.early ?? DEFAULT_ALERT_DAYS;
export const urgentDaysOf = category => ruleOf(category)?.urgent ?? DEFAULT_URGENT_DAYS;
export const alertDaysList = () => categoryRules().map(c => [c.name, c.early]);
// The one number when every category has the same, otherwise null.
export const sameAlertDays = () => { const all = new Set(alertDaysList().map(([, n]) => n)); return all.size === 1 ? [...all][0] : null; };
// The name of the figure that counts what is expiring.
export const expiringName = () => (sameAlertDays() === null ? 'Expiring' : `Expiring in ${sameAlertDays()} ${sameAlertDays() === 1 ? 'day' : 'days'}`);
