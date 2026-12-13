// One activity log for the whole business (owner, 25 Nov 2026): a read-only view over what each module already records on its own records (who and when).
// Nothing is copied or stored here, so the log can never disagree with the module. Each event: {on, at, by, what, module, ref, route, query}, newest first.
import {loadOffers} from './offers-data.js';
import {loadFinance} from './finance-data.js';
import {loadPurchasing} from './purchasing-data.js';
import {loadTeam} from './team-data.js';
import {loadOrg} from './org-data.js';
import {loadSales} from './sales-data.js';
import {loadSettings} from './settings-data.js';
import {peekDemo} from './demo-data.js';
import {activityOf, ERP_STORE} from './brain-data.js';

// Inventory keeps its dates as shown text (14 Oct 2026); the log sorts on ISO dates.
const MON = {Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12'};
const isoOf = text => { const m = /^(\d{1,2}) ([A-Z][a-z]{2}) (\d{4})$/.exec(String(text || '').trim()); return m && MON[m[2]] ? `${m[3]}-${MON[m[2]]}-${m[1].padStart(2, '0')}` : ''; };

export const MODULES = ['Sales', 'Inventory', 'Marketplace', 'Purchasing', 'Finance', 'Team', 'Branches', 'Settings', 'Grabt'];
export function eventsOf() {
  const out = [], add = (module, on, by, what, ref, route, query = {}, at = '') => { if (on && by && what) out.push({on, at, by, what, module, ref, route, query}); };
  const S = loadSales(), I = peekDemo() || {}, O = loadOffers(), F = loadFinance(), P = loadPurchasing(), T = loadTeam(), R = loadOrg(), St = loadSettings();
  for (const s of S.sales) add('Sales', s.date, s.cashier, s.exchange ? `Recorded the new sale of exchange ${s.exchange}` : `Sold ${s.lines.reduce((n, l) => n + l.qty, 0)} units`, s.receipt, 'f42.sale-view', {sale: s.id}, s.time);
  for (const r of S.returns || []) add('Sales', r.date, r.by, r.exchange ? `Took back units in exchange ${r.exchange}` : `Refunded SAR ${((r.amount + (r.service || 0)) / 100).toFixed(2)}: ${r.reason}`, r.id, 'f42.sale-view', {sale: r.sale}, r.time);
  for (const x of S.sessions || []) { add('Sales', x.openedOn, x.openedBy, `Opened register session ${x.id}`, x.id, 'f43.registers-home'); if (x.closedOn) add('Sales', x.closedOn, x.closedBy, `Closed register session ${x.id}`, x.id, 'f43.registers-home', {}, x.closedAt); }
  // Inventory: each record keeps who and when on itself (counts, transfers, losses, putaway, shelf refills, movements, holds, recalls).
  const n = (q, w) => `${q} ${q === 1 ? 'unit' : 'units'}${w ? ' ' + w : ''}`;
  for (const c of I.counts || []) { add('Inventory', isoOf(c.createdOn), c.createdBy, `Started ${String(c.type || 'stock count').toLowerCase()}${c.where ? ' of ' + c.where : ''}`, c.id, 'f38.count-home'); if (c.postedOn) add('Inventory', isoOf(c.postedOn), c.postedBy, 'Posted the count', c.id, 'f38.count-home'); }
  for (const t of I.transfers || []) add('Inventory', isoOf(t.requestedOn), t.requestedBy, `Requested a transfer of ${n(t.qty, 'of ' + t.product)}: ${t.reason}`, t.id, 'f36.transfer-home');
  for (const w of I.writeoffs || []) { add('Inventory', isoOf(w.requestedOn), w.requestedBy, `Asked to write off ${n(w.qty, 'of ' + w.product)}: ${w.reason}`, w.id, 'f40.loss-home'); if (w.postedOn) add('Inventory', isoOf(w.postedOn), w.postedBy, `Posted the write-off of ${n(w.qty, 'of ' + w.product)}`, w.id, 'f40.loss-home'); }
  for (const t of I.tasks || []) if (t.status === 'done') add('Inventory', isoOf(t.when), t.by, `Put away ${n(t.qty, 'of ' + t.product)} in ${t.to || 'its place'}`, t.id, 'f34.putaway-queue');
  for (const r of I.refills || []) if (r.when) add('Inventory', isoOf(r.when), r.by, `Refilled ${r.shelf || 'a shelf'} with ${r.product}`, r.id, 'f37.refill-home');
  for (const m of I.moves || []) add('Inventory', isoOf(m.when), m.by, `Moved ${n(m.qty, 'of ' + m.product)} from ${m.from} to ${m.to}`, m.id, 'f35.move-stock');
  for (const h of I.holds || []) add('Inventory', isoOf(h.date), h.by, `Put ${n(h.qty, 'of ' + h.product)} on hold: ${h.reason}`, h.id, 'f41.condition-home');
  for (const r of I.recalls || []) add('Inventory', isoOf(r.date), r.by, `Recorded a supplier recall of ${r.product}`, r.id, 'f41.condition-home');
  for (const o of O.offers) for (const h of o.history || []) add('Marketplace', h.on, h.by, h.what, o.id, 'f8.discount-detail', {offer: o.id});
  for (const o of P.orders) for (const h of o.history || []) add('Purchasing', h.when, h.by, h.what, o.id, 'f31.po-record', {po: o.id});
  for (const x of F.expenses) for (const h of x.history || []) add('Finance', h.on, h.by, h.what, x.id, 'f57.expense-view', {x: x.id});
  for (const x of F.payments) for (const h of x.history || []) add('Finance', h.on, h.by, h.what, x.id, 'f56.payment-view', {pay: x.id});
  for (const x of F.credits) for (const h of x.history || []) add('Finance', h.on, h.by, h.what, x.id, 'f55.bill-view', {bill: x.bill});
  for (const m of T.members) for (const h of m.history || []) add('Team', h.on, h.by, h.text, m.name, 'f25.team-home', {}, h.at);
  for (const l of T.roleLog || []) add('Team', l.on, l.by, `Changed ${l.perm} for ${l.role}: ${l.from} to ${l.to}`, l.role, 'f26.roles-home', {}, l.at);
  for (const b of R.branches) for (const h of b.history || []) add('Branches', h.on, h.by, h.what, b.name, 'f23.branch-record', {branch: b.id});
  for (const h of St.history || []) add('Settings', h.on, h.by, h.what, 'Settings', 'f16.settings-home');
  // What Grabt's own team did in this business, with the reason (owner, 11 Dec 2026). Grabt's private notes stay with Grabt.
  for (const a of activityOf(ERP_STORE)) if (!/note/i.test(a.what)) add('Grabt', a.on, `${a.by}, Grabt`, a.reason ? `${a.what}: ${a.reason}` : a.what, 'Grabt support', 'f16.settings-home', {}, a.at);
  return out.sort((a, b) => b.on.localeCompare(a.on) || String(b.at).localeCompare(String(a.at)));
}
