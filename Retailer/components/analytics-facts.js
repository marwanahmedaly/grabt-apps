// What Home and Analytics read from the saved sales (S: components/sales-data.js, the live sales and the two earlier months): amounts for a
// period, how they moved against the period before, and the days between. Money is whole cents.
import {change} from './retail-parts.js';
import {allSales} from './sales-data.js';

const dayOf = iso => new Date(iso + 'T00:00:00Z');
export const addDays = (iso, n) => new Date(dayOf(iso).getTime() + n * 86400000).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((dayOf(to) - dayOf(from)) / 86400000) + 1;
export const dayName = (iso, style = 'long') => new Intl.DateTimeFormat('en-GB', {weekday: style, timeZone: 'UTC'}).format(dayOf(iso));
export const dayMonth = (iso, month = 'short') => new Intl.DateTimeFormat('en-GB', {day: 'numeric', month, timeZone: 'UTC'}).format(dayOf(iso));
export const longDate = iso => `${dayName(iso)}, ${dayMonth(iso, 'long')}`;

export const sum = (list, of = x => x) => list.reduce((n, x) => n + of(x), 0);
// until: a time such as "11:00", to count only what happened by then on each day.
const inside = (from, to, until) => x => x.date >= from && x.date <= to && (!until || x.time <= until);
export const salesBetween = (S, from, to, until = '') => allSales(S).filter(inside(from, to, until));
export const returnsBetween = (S, from, to, until = '') => (S.returns || []).filter(inside(from, to, until));
// What came in: sales less refunds.
export const netBetween = (S, from, to, until = '') => sum(salesBetween(S, from, to, until), x => x.total - (x.service || 0)) - sum(returnsBetween(S, from, to, until), x => x.amount);

// A change against an earlier amount. better: which direction is good for the shop. unit: '%' for a share of the earlier amount, ' points'
// for the difference of two percentages, '' for a count.
export function moved(now, before, {better = 'up', unit = '%', suffix = ''} = {}) {
  if (unit === '%' && !(before > 0)) return change('plain', '', now > 0 ? 'New' : 'No change');
  const by = unit === '%' ? Math.round((now - before) / before * 100) : Math.round((now - before) * 10) / 10;
  if (!by) return change('plain', '', 'No change');
  const way = by > 0 ? 'up' : 'down';
  return change(way === better ? 'good' : 'bad', way, `${Math.abs(by)}${unit}${suffix}`);
}
