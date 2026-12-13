// Team store (owner standard, 25 Nov 2026: stored journeys, no fixed values). The people of the business and what they may do: members and their
// invitations, roles with permissions the other areas read, the weekly roster with checks, check-ins, requests (leave, corrections, swaps) with leave
// balances, tasks and shift handovers. Kept in this tab (sessionStorage) like the other stores; the clock is the fixed 18 Oct 2026 (a Sunday).
import {skin} from './workspace.js';
import {branchNames} from './org-data.js';
import {CURRENT_USER, showDate} from './demo-data.js';
import {MAIN, HERE} from './place.js';

const KEY = 'grabt.demo.team.v8';
export const TODAY_ISO = '2026-10-18';
export {CURRENT_USER, showDate};
// The places come from the Branches store, so a branch added there can be given to a member, a shift or a task.
export const LOCATIONS = branchNames();
export const ALL_LOCATIONS = 'All locations';

let cache = null;
const read = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const write = s => { try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* storage blocked: the state lives for this page only */ } };

// ---- dates and times (ISO dates, 24-hour times) ----
const dayMs = 86400000;
export const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * dayMs).toISOString().slice(0, 10);
export const weekStart = iso => { const d = new Date(Date.parse(iso + 'T00:00:00Z')); return addDays(iso, -((d.getUTCDay() + 6) % 7)); };
export const dayName = iso => ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(Date.parse(iso + 'T00:00:00Z')).getUTCDay()];
export const dayLabel = iso => `${dayName(iso)} ${showDate(iso).replace(/ 2026$/, '')}`;
export const daysBetween = (from, to) => Math.round((Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / dayMs);
export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
export const mins = t => parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3), 10);
export const hoursText = m => `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`;
export const timeNow = T => { T.clock += 2; return `${String(Math.floor(T.clock / 60)).padStart(2, '0')}:${String(T.clock % 60).padStart(2, '0')}`; };
export const isIso = t => /^\d{4}-\d{2}-\d{2}$/.test(String(t)) && !Number.isNaN(Date.parse(t + 'T00:00:00Z'));

// ---- the permissions a role can hold, and the roles ----
// tri: the permission can also be "approval" (allowed once a manager approves).
export const PERMS = [
  {key: 'sales.sell', label: 'Process sales', area: 'Sales'},
  {key: 'sales.refund', label: 'Refund customers', area: 'Sales', tri: true},
  {key: 'sales.discount', label: 'Apply custom discounts', area: 'Sales', tri: true},
  {key: 'sales.cashreview', label: 'Review cash differences', area: 'Sales'},
  {key: 'market.orders', label: 'Handle marketplace orders', area: 'Marketplace'},
  {key: 'market.manage', label: 'Run the marketplace', area: 'Marketplace'},
  {key: 'delivery.manage', label: 'Assign and follow deliveries', area: 'Delivery'},
  {key: 'delivery.drive', label: 'Deliver orders', area: 'Delivery'},
  {key: 'inventory.count', label: 'Record stock counts', area: 'Inventory'},
  {key: 'inventory.approve', label: 'Approve stock requests', area: 'Inventory'},
  {key: 'purchasing.prepare', label: 'Prepare purchase requests', area: 'Purchasing'},
  {key: 'purchasing.approve', label: 'Approve purchase requests', area: 'Purchasing'},
  {key: 'costs.view', label: 'View purchase costs', area: 'Purchasing'},
  {key: 'team.manage', label: 'Manage team and schedule', area: 'Team'},
  {key: 'team.approve', label: 'Decide team requests', area: 'Team'},
  {key: 'branches.manage', label: 'Add and change branches and warehouses', area: 'Branches'},
  {key: 'finance.view', label: 'See bills, payments, expenses and cash', area: 'Finance'},
  {key: 'finance.approve', label: 'Approve expenses', area: 'Finance'},
  {key: 'finance.pay', label: 'Pay supplier bills and move money', area: 'Finance'},
];
export const PERM_VALUE_LABEL = {allowed: 'Allowed', approval: 'Approval required', denied: 'Denied'};
const grant = (...keys) => Object.fromEntries(PERMS.map(p => [p.key, keys.includes(p.key) ? 'allowed' : 'denied']));
const withValue = (perms, key, v) => ({...perms, [key]: v});

function seed() {
  return {
    roles: [
      {id: 'owner', name: 'Owner', scope: 'Business-wide', text: 'Protected ownership and administration', protected: true, perms: grant(...PERMS.map(p => p.key))},
      {id: 'manager', name: 'Store manager', scope: 'Assigned branches', text: 'Branch operations and the team of the branch', perms: grant('sales.sell', 'sales.refund', 'sales.discount', 'sales.cashreview', 'market.orders', 'market.manage', 'delivery.manage', 'inventory.count', 'costs.view', 'team.manage', 'team.approve', 'finance.view', 'finance.approve', 'branches.manage')},
      {id: 'cashier', name: 'Cashier', scope: 'Assigned branches', text: 'Sales and marketplace orders; refunds and custom discounts require approval', perms: withValue(withValue(grant('sales.sell', 'market.orders'), 'sales.refund', 'approval'), 'sales.discount', 'approval')},
      {id: 'marketer', name: 'Marketplace manager', scope: 'Assigned branches', text: 'Runs the marketplace; an offer still needs a manager or the owner to approve it', perms: grant('market.orders', 'market.manage')},
      {id: 'finance', name: 'Finance officer', scope: 'Business-wide', text: 'Bills, expenses, cash and money coming in', perms: grant('finance.view', 'finance.approve', 'finance.pay')},
      {id: 'receiver', name: 'Warehouse receiver', scope: 'Assigned warehouses', text: 'Receiving, placement and assigned stock tasks', perms: grant('inventory.count')},
      {id: 'buyer', name: 'Buyer', scope: 'Central warehouse', text: 'Prepare purchasing requests; no self-approval', perms: grant('purchasing.prepare', 'costs.view')},
      {id: 'returns', name: 'Returns approver', scope: 'Central warehouse', text: 'Approve supplier returns made by others', perms: grant('purchasing.approve', 'costs.view')},
      {id: 'invapprover', name: 'Inventory approver', scope: 'Warehouse and Al Olaya', text: 'Exact stock requests; no self-approval', perms: grant('inventory.approve', 'inventory.count')},
      {id: 'dispatcher', name: 'Dispatcher', scope: 'Assigned branches', text: 'Gets every delivery assigned and followed', perms: grant('delivery.manage')},
      {id: 'driver', name: 'Delivery driver', scope: 'Assigned branches', text: 'Delivers orders and hands in the cash collected', perms: grant('delivery.drive')},
    ],
    refundLimit: 10000,
    members: [
      {id: 'M-001', name: 'Sara Ali', email: 'sara.ali@alnoor.example', phone: '0551110001', role: 'owner', locations: [ALL_LOCATIONS], status: 'active', since: '2025-03-01', history: []},
      {id: 'M-002', pay: {type: 'monthly', amount: '9500', from: '2026-01-01'}, name: 'Omar Khaled', email: 'omar.khaled@alnoor.example', phone: '0551110002', role: 'manager', locations: ['Al Olaya branch', 'Al Malaz branch', 'Dammam branch', 'Dammam warehouse'], status: 'active', since: '2025-06-15', history: []},
      {id: 'M-003', pay: {type: 'monthly', amount: '9000', from: '2026-01-01'}, name: 'Layla Haddad', email: 'layla.haddad@alnoor.example', phone: '0551110003', role: 'manager', locations: ['Al Olaya branch', 'Central warehouse'], status: 'active', since: '2025-09-01', history: []},
      {id: 'M-004', pay: {type: 'hourly', amount: '28', from: '2026-01-01'}, name: 'Mona Hassan Ali', email: 'mona.hassan@alnoor.example', phone: '0551110004', role: 'cashier', locations: ['Al Olaya branch'], status: 'active', since: '2026-01-10', history: []},
      {id: 'M-005', pay: {type: 'monthly', amount: '4800', from: '2026-01-01'}, name: 'Youssef Samir', email: 'youssef.samir@alnoor.example', phone: '0551110005', role: 'receiver', locations: ['Central warehouse', 'Al Olaya branch'], status: 'active', since: '2026-02-01', history: []},
      {id: 'M-006', pay: {type: 'monthly', amount: '6200', from: '2026-01-01'}, name: 'Layla Mansour', email: 'layla.mansour@alnoor.example', phone: '0551110006', role: 'buyer', locations: ['Central warehouse', 'Al Olaya branch'], status: 'active', since: '2026-03-01', history: []},
      {id: 'M-007', pay: {type: 'hourly', amount: '30', from: '2026-01-01'}, name: 'Amina Saleh', email: 'amina.saleh@alnoor.example', phone: '0551110007', role: 'returns', locations: ['Central warehouse', 'Al Olaya branch'], status: 'active', since: '2026-04-01', history: []},
      {id: 'M-008', pay: {type: 'monthly', amount: '6800', from: '2026-01-01'}, name: 'Rana Adel', email: 'rana.adel@alnoor.example', phone: '0551110008', role: 'invapprover', locations: ['Central warehouse', 'Al Olaya branch'], status: 'active', since: '2026-04-15', history: []},
      {id: 'M-009', pay: {type: 'hourly', amount: '26', from: '2026-01-01'}, name: 'Khaled Nasser', email: 'khaled.nasser@alnoor.example', phone: '', role: 'cashier', locations: ['Al Olaya branch'], status: 'pending', invitedOn: '2026-10-15', expires: '2026-10-22', since: '', history: []},
      {id: 'M-010', pay: {type: 'monthly', amount: '4500', from: '2026-01-01'}, name: 'Noura Aziz', email: 'noura.aziz@alnoor.example', phone: '0551110010', role: 'cashier', locations: ['Al Malaz branch'], status: 'inactive', since: '2025-11-01', endedOn: '2026-08-31', history: []},
      {id: 'M-011', pay: {type: 'monthly', amount: '4200', from: '2026-01-01'}, name: 'Hessa Mansour', email: 'hessa.mansour@alnoor.example', phone: '', role: 'cashier', locations: ['Al Olaya branch'], status: 'revoked', invitedOn: '2026-10-08', expires: '2026-10-15', since: '', history: [{on: '2026-10-12', by: 'Sara Ali', what: 'Invitation revoked'}]},
      {id: 'M-012', pay: {type: 'monthly', amount: '5800', from: '2026-01-01'}, name: 'Dana Fahad', email: 'dana.fahad@alnoor.example', phone: '0551110012', role: 'marketer', locations: ['Al Olaya branch'], status: 'active', since: '2026-05-01', history: []},
      {id: 'M-013', pay: {type: 'monthly', amount: '7400', from: '2026-01-01'}, name: 'Majed Saud', email: 'majed.saud@alnoor.example', phone: '0551110013', role: 'finance', locations: [ALL_LOCATIONS], status: 'active', since: '2026-05-15', history: []},
      {id: 'M-014', name: 'Huda Qasim', email: 'huda.qasim@alnoor.example', phone: '0551110014', role: 'dispatcher', locations: ['Al Olaya branch'], status: 'active', since: '2026-06-01', history: []},
      {id: 'M-015', name: 'Faisal Amer', email: 'faisal.amer@alnoor.example', phone: '0553001001', role: 'driver', locations: ['Al Olaya branch'], status: 'active', since: '2026-06-01', history: []},
      {id: 'M-016', name: 'Sami Rashed', email: 'sami.rashed@alnoor.example', phone: '0553001002', role: 'driver', locations: ['Al Olaya branch'], status: 'active', since: '2026-06-01', history: []},
      {id: 'M-017', name: 'Majid Saleh', email: 'majid.saleh@alnoor.example', phone: '0553001003', role: 'driver', locations: ['Al Olaya branch'], status: 'active', since: '2026-06-01', history: []},
      {id: 'M-018', name: 'Nasser Omar', email: 'nasser.omar@alnoor.example', phone: '0553001004', role: 'driver', locations: ['Al Olaya branch'], status: 'active', since: '2026-06-01', history: []},
      {id: 'M-019', name: 'Karim Fares', email: 'karim.fares@alnoor.example', phone: '0553001005', role: 'driver', locations: ['Al Malaz branch'], status: 'active', since: '2026-06-01', history: []},
      {id: 'M-020', name: 'Tariq Hamdan', email: 'tariq.hamdan@alnoor.example', phone: '0553001006', role: 'driver', locations: ['Dammam branch'], status: 'active', since: '2026-06-01', history: []},
    ],
    shifts: [
      {id: 'SH-001', member: 'M-005', date: '2026-10-19', start: '08:00', end: '16:00', location: 'Central warehouse', status: 'published'},
      {id: 'SH-002', member: 'M-004', date: '2026-10-19', start: '10:00', end: '18:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-003', member: 'M-002', date: '2026-10-19', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-004', member: 'M-004', date: '2026-10-20', start: '10:00', end: '18:00', location: 'Al Olaya branch', status: 'draft'},
      {id: 'SH-005', member: 'M-002', date: '2026-10-20', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'draft'},
      {id: 'SH-006', member: 'M-005', date: '2026-10-18', start: '08:00', end: '16:00', location: 'Central warehouse', status: 'published'},
      {id: 'SH-007', member: 'M-004', date: '2026-10-18', start: '09:30', end: '17:30', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-008', member: 'M-002', date: '2026-10-18', start: '08:30', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-009', member: 'M-015', date: '2026-10-18', start: '08:00', end: '16:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-010', member: 'M-016', date: '2026-10-18', start: '08:00', end: '16:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-011', member: 'M-017', date: '2026-10-18', start: '08:00', end: '16:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-012', member: 'M-014', date: '2026-10-18', start: '08:00', end: '16:00', location: 'Al Olaya branch', status: 'published'},
      // every role has shifts, and each branch and warehouse has some
      {id: 'SH-036', member: 'M-001', date: '2026-10-18', start: '09:00', end: '13:00', location: 'Dammam warehouse', status: 'published'},
      {id: 'SH-013', member: 'M-012', date: '2026-10-19', start: '10:00', end: '18:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-014', member: 'M-012', date: '2026-10-18', start: '10:00', end: '18:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-015', member: 'M-013', date: '2026-10-19', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-016', member: 'M-013', date: '2026-10-18', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-017', member: 'M-006', date: '2026-10-20', start: '09:00', end: '17:00', location: 'Central warehouse', status: 'published'},
      {id: 'SH-018', member: 'M-006', date: '2026-10-18', start: '09:00', end: '17:00', location: 'Central warehouse', status: 'published'},
      {id: 'SH-019', member: 'M-007', date: '2026-10-19', start: '09:00', end: '17:00', location: 'Central warehouse', status: 'published'},
      {id: 'SH-020', member: 'M-007', date: '2026-10-18', start: '09:00', end: '17:00', location: 'Central warehouse', status: 'published'},
      {id: 'SH-021', member: 'M-008', date: '2026-10-19', start: '09:00', end: '17:00', location: 'Central warehouse', status: 'published'},
      {id: 'SH-022', member: 'M-008', date: '2026-10-18', start: '14:00', end: '22:00', location: 'Central warehouse', status: 'published'},
      {id: 'SH-023', member: 'M-014', date: '2026-10-19', start: '08:00', end: '16:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-024', member: 'M-015', date: '2026-10-19', start: '08:00', end: '16:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-025', member: 'M-019', date: '2026-10-19', start: '08:00', end: '16:00', location: 'Al Malaz branch', status: 'published'},
      {id: 'SH-026', member: 'M-020', date: '2026-10-19', start: '08:00', end: '16:00', location: 'Dammam branch', status: 'published'},
      {id: 'SH-027', member: 'M-002', date: '2026-10-22', start: '09:00', end: '17:00', location: 'Dammam warehouse', status: 'published'},
      {id: 'SH-028', member: 'M-019', date: '2026-10-18', start: '08:00', end: '16:00', location: 'Al Malaz branch', status: 'published'},
      {id: 'SH-029', member: 'M-020', date: '2026-10-18', start: '12:00', end: '20:00', location: 'Dammam branch', status: 'published'},
      {id: 'SH-030', member: 'M-006', date: '2026-10-17', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-031', member: 'M-007', date: '2026-10-17', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-032', member: 'M-008', date: '2026-10-17', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-033', member: 'M-012', date: '2026-10-17', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-034', member: 'M-013', date: '2026-10-17', start: '09:00', end: '17:00', location: 'Al Olaya branch', status: 'published'},
      {id: 'SH-035', member: 'M-002', date: '2026-10-15', start: '09:00', end: '17:00', location: 'Dammam warehouse', status: 'published'},
    ],
    attendance: [
      {id: 'AT-024', member: 'M-001', date: '2026-10-18', in: '08:58', out: ''},
      {id: 'AT-013', member: 'M-012', date: '2026-10-18', in: '09:58', out: ''},
      {id: 'AT-014', member: 'M-013', date: '2026-10-18', in: '09:20', out: ''},
      {id: 'AT-015', member: 'M-006', date: '2026-10-18', in: '08:56', out: ''},
      {id: 'AT-016', member: 'M-007', date: '2026-10-18', in: '08:59', out: ''},
      {id: 'AT-017', member: 'M-019', date: '2026-10-18', in: '07:55', out: ''},
      {id: 'AT-018', member: 'M-006', date: '2026-10-17', in: '08:58', out: '17:05'},
      {id: 'AT-019', member: 'M-007', date: '2026-10-17', in: '08:58', out: '17:05'},
      {id: 'AT-020', member: 'M-008', date: '2026-10-17', in: '08:58', out: '17:05'},
      {id: 'AT-021', member: 'M-012', date: '2026-10-17', in: '09:55', out: '18:02'},
      {id: 'AT-022', member: 'M-013', date: '2026-10-17', in: '08:58', out: '17:05'},
      {id: 'AT-023', member: 'M-002', date: '2026-10-15', in: '08:57', out: '17:01'},
      {id: 'AT-010', member: 'M-014', date: '2026-10-18', in: '07:52', out: ''},
      {id: 'AT-011', member: 'M-015', date: '2026-10-18', in: '07:57', out: ''},
      {id: 'AT-012', member: 'M-016', date: '2026-10-18', in: '08:03', out: ''},
      {id: 'AT-001', member: 'M-005', date: '2026-10-18', in: '07:58', out: ''},
      {id: 'AT-002', member: 'M-004', date: '2026-10-18', in: '09:55', out: ''},
      {id: 'AT-003', member: 'M-002', date: '2026-10-18', in: '08:55', out: '17:04'},
      {id: 'AT-004', member: 'M-004', date: '2026-10-17', in: '09:02', out: '18:05'},
      {id: 'AT-005', member: 'M-002', date: '2026-10-17', in: '08:50', out: '17:10'},
      {id: 'AT-006', member: 'M-005', date: '2026-10-17', in: '08:10', out: '16:02'},
      {id: 'AT-007', member: 'M-004', date: '2026-10-16', in: '09:00', out: '18:10'},
      {id: 'AT-008', member: 'M-002', date: '2026-10-16', in: '08:45', out: '17:00'},
      {id: 'AT-009', member: 'M-005', date: '2026-10-16', in: '08:00', out: '16:00'},
    ],
    requests: [
      {id: 'RQ-018', type: 'leave', member: 'M-012', by: 'M-012', createdOn: '2026-10-17', status: 'pending', kind: 'annual', from: '2026-11-02', to: '2026-11-03', days: 2, note: ''},
      {id: 'RQ-017', type: 'leave', member: 'M-013', by: 'M-013', createdOn: '2026-10-07', status: 'approved', kind: 'annual', from: '2026-11-08', to: '2026-11-09', days: 2, note: '', decidedBy: 'Sara Ali', decidedOn: '2026-10-08', decidedAt: '09:15'},
      {id: 'RQ-016', type: 'leave', member: 'M-006', by: 'M-006', createdOn: '2026-10-15', status: 'pending', kind: 'sick', from: '2026-10-20', to: '2026-10-20', days: 1, note: 'Medical appointment'},
      {id: 'RQ-015', type: 'leave', member: 'M-007', by: 'M-007', createdOn: '2026-10-05', status: 'declined', kind: 'annual', from: '2026-10-21', to: '2026-10-22', days: 2, note: '', decidedBy: 'Sara Ali', decidedOn: '2026-10-06', decidedAt: '10:30'},
      {id: 'RQ-014', type: 'leave', member: 'M-014', by: 'M-014', createdOn: '2026-10-16', status: 'pending', kind: 'annual', from: '2026-11-01', to: '2026-11-01', days: 1, note: ''},
      {id: 'RQ-013', type: 'correction', member: 'M-015', by: 'M-015', createdOn: '2026-10-17', status: 'pending', date: '2026-10-18', field: 'in', recorded: '07:57', time: '07:45', reason: 'I was loading the van before I checked in'},
      {id: 'RQ-012', type: 'leave', member: 'M-018', by: 'M-018', createdOn: '2026-10-12', status: 'approved', kind: 'annual', from: '2026-10-18', to: '2026-10-19', days: 2, note: '', decidedBy: 'Omar Khaled', decidedOn: '2026-10-13', decidedAt: '09:20'},
      {id: 'RQ-011', type: 'refund', member: 'M-004', by: 'M-004', createdOn: '2026-10-17', status: 'pending', sale: 'S-022', receipt: 'R-022', lines: [{product: 'P-008', name: 'Eggs', qty: 1, condition: 'resell'}], reason: 'Wrong item', amount: 1400},
      {id: 'RQ-010', type: 'refund', member: 'M-004', by: 'M-004', createdOn: '2026-10-16', status: 'approved', sale: 'S-018', receipt: 'R-018', lines: [{product: 'P-008', name: 'Eggs', qty: 1, condition: 'resell'}], reason: 'Wrong item', amount: 1400, decidedBy: 'Layla Haddad', decidedOn: '2026-10-16', decidedAt: '09:35', note: 'Checked the pack, refund to the card'},
      {id: 'RQ-009', type: 'refund', member: 'M-004', by: 'M-004', createdOn: '2026-10-14', status: 'declined', sale: 'S-013', receipt: 'R-013', lines: [{product: 'P-009', name: 'Pasta', qty: 2, condition: 'resell'}], reason: 'Changed their mind', amount: 1700, decidedBy: 'Omar Khaled', decidedOn: '2026-10-14', decidedAt: '16:10', note: 'The pack was opened'},
      {id: 'RQ-008', type: 'leave', member: 'M-004', by: 'M-004', createdOn: '2026-10-10', status: 'declined', kind: 'annual', from: '2026-10-18', to: '2026-10-20', days: 3, note: '', decidedBy: 'Omar Khaled', decidedOn: '2026-10-11', decidedAt: '10:00'},
      {id: 'RQ-007', type: 'leave', member: 'M-005', by: 'M-005', createdOn: '2026-10-09', status: 'approved', kind: 'sick', from: '2026-10-12', to: '2026-10-13', days: 2, note: 'Flu', decidedBy: 'Sara Ali', decidedOn: '2026-10-10', decidedAt: '08:45'},
      {id: 'RQ-006', type: 'swap', member: 'M-002', by: 'M-002', createdOn: '2026-10-08', status: 'approved', shift: 'SH-003', with: 'M-004', reason: 'Doctor appointment', decidedBy: 'Layla Haddad', decidedOn: '2026-10-09', decidedAt: '11:20'},
      {id: 'RQ-005', type: 'correction', member: 'M-002', by: 'M-002', createdOn: '2026-10-12', status: 'approved', date: '2026-10-12', field: 'out', recorded: '16:40', time: '17:05', reason: 'Stayed to receive a late delivery', decidedBy: 'Layla Haddad', decidedOn: '2026-10-13', decidedAt: '09:10'},
      {id: 'RQ-004', type: 'correction', member: 'M-004', by: 'M-004', createdOn: '2026-10-11', status: 'declined', date: '2026-10-11', field: 'in', recorded: '10:20', time: '09:30', reason: 'I forgot to tap in', decidedBy: 'Omar Khaled', decidedOn: '2026-10-12', decidedAt: '09:00', note: 'The camera shows the later time'},
      {id: 'RQ-003', type: 'correction', member: 'M-004', by: 'M-004', createdOn: '2026-10-16', status: 'pending', date: '2026-10-18', field: 'in', recorded: '09:55', time: '09:30', reason: 'The terminal was slow, I arrived before 09:30'},
      {id: 'RQ-002', type: 'leave', member: 'M-008', by: 'M-008', createdOn: '2026-10-15', status: 'pending', kind: 'annual', from: '2026-10-26', to: '2026-10-27', days: 2, note: ''},
      {id: 'RQ-001', type: 'swap', member: 'M-005', by: 'M-005', createdOn: '2026-10-14', status: 'pending', shift: 'SH-001', with: 'M-006', reason: 'Family appointment in the morning'},
    ],
    allowance: {annual: 14, sick: 5},
    // A person's own days a year, in place of the days for every employee.
    balances: {'M-003': {annual: 30, sick: 5}, 'M-013': {annual: 2, sick: 5}, 'M-018': {annual: 4, sick: 5}},
    // The opening and closing checklists: the items are the same for every branch; today's ticks and the days that passed are per branch.
    checkItems: [
      {id: 'CK-001', list: 'opening', text: 'Check the cold room temperature', due: '07:45'},
      {id: 'CK-002', list: 'opening', text: 'Take yesterday’s bread off the shelf', due: '08:00'},
      {id: 'CK-003', list: 'opening', text: 'Count the opening cash', due: '08:00'},
      {id: 'CK-004', list: 'opening', text: 'Remove expired items', due: '09:00'},
      {id: 'CK-005', list: 'opening', text: 'Put today’s offers on the shelf', due: '12:00'},
      {id: 'CK-006', list: 'opening', text: 'Check the card terminal', due: '12:00'},
      {id: 'CK-007', list: 'closing', text: 'Count the cash and close the register', due: '22:15'},
      {id: 'CK-008', list: 'closing', text: 'Put chilled items back in the cold room', due: '22:00'},
      {id: 'CK-009', list: 'closing', text: 'Record today’s write-offs', due: '22:00'},
      {id: 'CK-010', list: 'closing', text: 'Lock the back door', due: '22:30'},
    ],
    ticks: [
      {item: 'CK-001', date: '2026-10-18', location: 'Al Olaya branch', by: 'Omar Khaled', at: '07:40'},
      {item: 'CK-002', date: '2026-10-18', location: 'Al Olaya branch', by: 'Mona Hassan Ali', at: '07:52'},
      {item: 'CK-003', date: '2026-10-18', location: 'Al Olaya branch', by: 'Mona Hassan Ali', at: '07:55'},
    ],
    checkDays: LOCATIONS.flatMap(location => [
      {date: '2026-10-17', list: 'opening', location, done: 6, total: 6, by: 'Omar Khaled', at: '09:05'},
      {date: '2026-10-17', list: 'closing', location, done: 4, total: 4, by: 'Layla Haddad', at: '22:20'},
      {date: '2026-10-16', list: 'opening', location, done: 5, total: 6, by: '', at: ''},
      {date: '2026-10-16', list: 'closing', location, done: 4, total: 4, by: 'Omar Khaled', at: '22:12'},
    ]),
    // Shifts the roster needs that were opened without a person. member and shift are filled when someone takes one.
    openShifts: [
      {id: 'OS-001', role: 'cashier', date: '2026-10-18', start: '14:00', end: '22:00', location: 'Al Olaya branch', member: '', shift: ''},
      {id: 'OS-002', role: 'receiver', date: '2026-10-19', start: '12:00', end: '20:00', location: 'Al Olaya branch', member: '', shift: ''},
      {id: 'OS-003', role: 'driver', date: '2026-10-22', start: '14:00', end: '22:00', location: 'Al Olaya branch', member: '', shift: ''},
      {id: 'OS-004', role: 'cashier', date: '2026-10-19', start: '10:00', end: '18:00', location: 'Al Olaya branch', member: 'M-004', shift: 'SH-002'},
    ],
    tasks: [
      {id: 'TK-017', title: 'Check the cold store seals', who: 'M-002', due: '2026-10-22', location: 'Dammam warehouse', status: 'open', createdBy: 'M-001', createdOn: '2026-10-17'},
      {id: 'TK-016', title: 'Check the van before the first run', who: 'M-020', due: '2026-10-18', location: 'Dammam branch', status: 'open', createdBy: 'M-002', createdOn: '2026-10-17'},
      {id: 'TK-015', title: 'Tidy the pickup shelf', who: 'M-019', due: '2026-10-19', location: 'Al Malaz branch', status: 'open', createdBy: 'M-002', createdOn: '2026-10-17'},
      {id: 'TK-014', title: 'Clear the receiving bay', who: 'M-005', due: '2026-10-18', location: 'Central warehouse', status: 'open', createdBy: 'M-003', createdOn: '2026-10-17'},
      {id: 'TK-013', title: 'Check the delivery bags', who: 'M-015', due: '2026-10-19', location: 'Al Olaya branch', status: 'open', createdBy: 'M-002', createdOn: '2026-10-17'},
      {id: 'TK-012', title: 'Plan tomorrow delivery runs', who: 'M-014', due: '2026-10-18', location: 'Al Olaya branch', status: 'open', createdBy: 'M-002', createdOn: '2026-10-17'},
      {id: 'TK-011', title: 'Review the stock count of the backroom', who: 'M-008', due: '2026-10-19', location: 'Central warehouse', status: 'open', createdBy: 'M-003', createdOn: '2026-10-17'},
      {id: 'TK-010', title: 'Check the open supplier returns', who: 'M-007', due: '2026-10-18', location: 'Central warehouse', status: 'open', createdBy: 'M-003', createdOn: '2026-10-17'},
      {id: 'TK-009', title: 'Ask Al Safi for the milk price list', who: 'M-006', due: '2026-10-20', location: 'Central warehouse', status: 'open', createdBy: 'M-003', createdOn: '2026-10-17'},
      {id: 'TK-008', title: 'Match the card settlement of 16 Oct', who: 'M-013', due: '2026-10-18', location: 'Al Olaya branch', status: 'open', createdBy: 'M-001', createdOn: '2026-10-17'},
      {id: 'TK-007', title: 'Write the weekend offer text', who: 'M-012', due: '2026-10-19', location: 'Al Olaya branch', status: 'open', createdBy: 'M-002', createdOn: '2026-10-17'},
      {id: 'TK-006', insight: 'P-008', title: 'Refill the egg shelf', who: 'M-004', due: '2026-10-17', location: 'Al Olaya branch', status: 'done', createdBy: 'M-002', createdOn: '2026-10-16', doneBy: 'Mona Hassan Ali', doneOn: '2026-10-17', doneAt: '15:20'},
      {id: 'TK-005', title: 'Check the cold room temperature log', who: 'M-002', due: '2026-10-16', location: 'Al Olaya branch', status: 'done', createdBy: 'M-003', createdOn: '2026-10-15', doneBy: 'Omar Khaled', doneOn: '2026-10-16', doneAt: '10:05'},
      {id: 'TK-004', title: 'Print new shelf labels for apples', who: 'M-004', due: '2026-10-16', location: 'Al Olaya branch', status: 'open', createdBy: 'M-002', createdOn: '2026-10-15'},
      {id: 'TK-003', title: 'Count chiller shelves', who: 'M-002', due: '2026-10-18', location: 'Al Olaya branch', status: 'open', createdBy: 'M-003', createdOn: '2026-10-17'},
      {id: 'TK-002', insight: 'P-001', title: 'Check expiry labels on the yogurt shelf', who: 'M-004', due: '2026-10-18', location: 'Al Olaya branch', status: 'open', createdBy: 'M-002', createdOn: '2026-10-17'},
      {id: 'TK-001', title: 'Confirm the banana delivery', who: 'M-001', due: '2026-10-19', location: 'Central warehouse', status: 'open', createdBy: 'M-003', createdOn: '2026-10-16'},
    ],
    handovers: [
      {id: 'HO-002', date: '2026-10-17', shift: 'evening', by: 'M-002', note: 'Chiller door closed late; yogurt shelf restocked.', ack: null},
      {id: 'HO-001', date: '2026-10-17', shift: 'morning', by: 'M-001', note: 'Bread delivery checked; two trays set aside.', ack: {by: 'M-002', on: '2026-10-17', at: '14:05'}},
    ],
    roleLog: [
      {role: 'policy', perm: 'refund limit', from: 5000, to: 10000, by: 'Sara Ali', on: '2026-10-05', at: '09:40'},
      {role: 'cashier', perm: 'sales.discount', from: 'denied', to: 'approval', by: 'Sara Ali', on: '2026-09-28', at: '14:10'},
    ],
    seq: {member: 20, shift: 36, att: 24, req: 18, task: 17, ho: 2, open: 4, check: 10},
    clock: 11 * 60 + 10,
  };
}

export function loadTeam() {
  if (!cache) { cache = read() || skin(seed()); write(cache); }
  return cache;
}
export const peekTeam = () => cache || read();
export const saveTeam = (T = cache) => { cache = T; write(T); return T; };
export function resetTeam() { cache = skin(seed()); write(cache); return cache; }
const nextId = (T, key, prefix) => { T.seq[key] += 1; return prefix + String(T.seq[key]).padStart(3, '0'); };

// ---- people ----
export const memberOf = (T, id) => T.members.find(m => m.id === id);
export const memberByName = (T, name) => T.members.find(m => m.name === name && m.status === 'active');
export const roleOf = (T, id) => T.roles.find(r => r.id === id);
export const roleName = (T, m) => (roleOf(T, m.role) || {name: m.role}).name;
export const nameOf = (T, id) => (memberOf(T, id) || {name: id}).name;
export const activeMembers = T => T.members.filter(m => m.status === 'active');
export const membersOfRole = (T, roleId) => T.members.filter(m => m.role === roleId && m.status === 'active');
export const atLocation = (m, loc) => m.locations.includes(ALL_LOCATIONS) || m.locations.includes(loc);
export const MEMBER_STATE_LABEL = {active: 'Active', pending: 'Invitation pending', inactive: 'Inactive', revoked: 'Invitation revoked'};

// What each role may do is fixed (roles plan, decision A5): editing a role on Team changes what its page shows, never what a screen or an action allows.
// The refund limit and the expense limits are business rules, held apart, and keep working.
let fixedRoles = null;
const fixedPerm = (roleId, key) => { fixedRoles ||= Object.fromEntries(seed().roles.map(r => [r.id, r.perms])); return (fixedRoles[roleId] || {})[key] || 'denied'; };
// Permission of a person by name: 'allowed' | 'approval' | 'denied'. A person who is not an active member holds nothing.
export function permOf(T, name, key) {
  const m = memberByName(T, name);
  return m ? fixedPerm(m.role, key) : 'denied';
}
export const can = (name, key, T = peekTeam() || loadTeam()) => permOf(T, name, key) === 'allowed';
export const staffWith = (T, key) => activeMembers(T).filter(m => fixedPerm(m.role, key) !== 'denied');
export const cashiersOf = T => staffWith(T, 'sales.sell').map(m => ({name: m.name, role: roleName(T, m)}));

// Who may change what. team.manage: invite, edit, deactivate, the roster, tasks for others, and a request for someone else. Everyone may act for themselves.
// by.grabt: a person of Grabt acting for the business from the Brain (the history names them).
export const manageProblem = (T, by, what) => (by.grabt || can(by.name, 'team.manage', T) ? '' : `Only a person who can manage the team can ${what}.`);
export const selfOrManageProblem = (T, by, memberId, what) => { const me = memberByName(T, by.name); return (me && me.id === memberId) || can(by.name, 'team.manage', T) ? '' : `You can only ${what} for yourself.`; };
const log = (T, m, by, text) => { m.history.unshift({on: TODAY_ISO, at: timeNow(T), by: by.name, text}); };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^05\d{8}$/;

// A member: name 2 to 60 characters, a valid email that no other live record uses, a role, at least one location the role can work in.
export function memberProblems(T, {id, name, email, role, locations, phone}) {
  const e = {};
  const n = String(name || '').trim(), em = String(email || '').trim().toLowerCase();
  if (n.length < 2) e.name = 'Enter a name of at least 2 characters.';
  else if (n.length > 60) e.name = 'Keep the name to 60 characters.';
  if (!em) e.email = 'Enter an email address.';
  else if (!EMAIL_RE.test(em)) e.email = 'Enter a valid email address.';
  else if (T.members.some(m => m.id !== id && m.email.toLowerCase() === em && m.status !== 'revoked')) e.email = 'This email already belongs to another member or invitation.';
  if (!roleOf(T, role)) e.role = 'Choose a role.';
  else if (role === 'owner' && !(memberOf(T, id) || {}).role) e.role = 'A new owner cannot be invited. Ownership is protected.';
  const locs = Array.isArray(locations) ? locations : [];
  if (!locs.length) e.locations = 'Choose where this person works.';
  else if (locs.some(l => ![...LOCATIONS, ALL_LOCATIONS].includes(l))) e.locations = 'Choose a location from the list.';
  if (phone && !PHONE_RE.test(String(phone).replace(/[\s-]/g, ''))) e.phone = 'Use a Saudi mobile number such as 055 123 4567.';
  const cur = id ? memberOf(T, id) : null;
  if (cur && cur.role === 'owner' && role !== 'owner' && ownersLeft(T, cur.id) === 0) e.role = 'The last owner cannot be changed. Make another person owner first.';
  return e;
}
const ownersLeft = (T, exceptId) => T.members.filter(m => m.role === 'owner' && m.status === 'active' && m.id !== exceptId).length;

export function inviteMember(T, {name, email, role, locations}, by) {
  if (manageProblem(T, by, 'invite someone')) return {error: manageProblem(T, by, 'invite someone')};
  if (Object.keys(memberProblems(T, {name, email, role, locations})).length) return {error: 'The invitation cannot be sent.'};
  const m = {id: nextId(T, 'member', 'M-'), name: String(name).trim(), email: String(email).trim().toLowerCase(), phone: '', role, locations: [...locations], status: 'pending', invitedOn: TODAY_ISO, expires: addDays(TODAY_ISO, 7), since: '', history: []};
  log(T, m, by, `Invited as ${roleName(T, m)}`);
  T.members.unshift(m);
  saveTeam(T);
  return {member: m};
}
export const inviteExpired = m => m.status === 'pending' && m.expires < TODAY_ISO;
export function resendInvite(T, m, by) {
  if (m.status !== 'pending' || manageProblem(T, by, 'send an invitation')) return false;
  m.invitedOn = TODAY_ISO; m.expires = addDays(TODAY_ISO, 7);
  log(T, m, by, 'Invitation sent again');
  saveTeam(T);
  return true;
}
export function revokeInvite(T, m, by) {
  if (m.status !== 'pending' || manageProblem(T, by, 'revoke an invitation')) return false;
  m.status = 'revoked';
  log(T, m, by, 'Invitation revoked');
  saveTeam(T);
  return true;
}
// The invited person joins (the prototype stands in for the employee opening the link): an expired link is refused.
export function acceptInvite(T, m, by) {
  if (m.status !== 'pending' || inviteExpired(m)) return false;
  m.status = 'active'; m.since = TODAY_ISO; delete m.expires;
  log(T, m, by, 'Joined the business');
  saveTeam(T);
  return true;
}
// pay is given only when the owner saves (owner, 12 Dec 2026, package 6): {type: 'monthly' | 'hourly', amount, from}.
export function saveMember(T, {id, name, email, role, locations, phone, pay}, by, extra = {}) {
  if (manageProblem(T, by, 'change a member')) return {error: manageProblem(T, by, 'change a member')};
  const m = memberOf(T, id);
  if (!m || Object.keys(memberProblems(T, {id, name, email, role, locations, phone})).length) return {error: 'The member cannot be saved.'};
  const moved = Object.values(moveProblems(m, {role, locations}, extra))[0];
  if (moved) return {error: moved};
  const changes = [];
  if (m.name !== String(name).trim()) changes.push('name');
  if (m.role !== role) changes.push(`role to ${(roleOf(T, role) || {}).name}`);
  if (m.locations.join('|') !== locations.join('|')) changes.push('locations');
  if (m.email !== String(email).trim().toLowerCase()) changes.push('email');
  if ((m.phone || '') !== String(phone || '').replace(/[\s-]/g, '')) changes.push('phone');
  if (pay && JSON.stringify(pay) !== JSON.stringify(m.pay || null)) { m.pay = pay; changes.push('pay'); }
  Object.assign(m, {name: String(name).trim(), email: String(email).trim().toLowerCase(), role, locations: [...locations], phone: String(phone || '').replace(/[\s-]/g, '')});
  if (changes.length) log(T, m, by, `Changed ${changes.join(', ')}`);
  saveTeam(T);
  return {member: m};
}
// extra: what other areas hold for this person: {openSession: bool, deliveries: [order ids a driver still has], cash: the money a driver holds, as text}.
function holdingProblem(m, {deliveries = [], cash = ''}) {
  if (deliveries.length) return `${m.name} still has ${deliveries.length === 1 ? 'a delivery' : deliveries.length + ' deliveries'}: ${deliveries.join(', ')}. Give ${deliveries.length === 1 ? 'it' : 'them'} to another driver or finish ${deliveries.length === 1 ? 'it' : 'them'} first.`;
  return cash ? `${m.name} holds ${cash} in cash from deliveries. A cashier counts it in first.` : '';
}
// A driver with open deliveries or cash cannot change role or leave a branch: {role} or {locations} with the reason.
export function moveProblems(m, {role, locations}, extra = {}) {
  const why = holdingProblem(m, extra);
  if (!why) return {};
  if (role !== m.role) return {role: why};
  return m.locations.some(l => !locations.includes(l)) ? {locations: why} : {};
}
export function deactivateProblem(T, m, by, extra = {}) {
  if (manageProblem(T, by, 'deactivate a member')) return manageProblem(T, by, 'deactivate a member');
  if (m.status !== 'active') return 'Only an active member can be deactivated.';
  if (m.name === by.name) return 'You cannot deactivate yourself.';
  if (m.role === 'owner' && ownersLeft(T, m.id) === 0) return 'The last owner cannot be deactivated.';
  if (extra.openSession) return `${m.name} has an open register session. Close it first.`;
  const held = holdingProblem(m, extra);
  if (held) return held;
  const tasks = T.tasks.filter(t => t.who === m.id && t.status === 'open').length;
  if (tasks) return `${m.name} has ${tasks === 1 ? 'an open task' : tasks + ' open tasks'}. Reassign ${tasks === 1 ? 'it' : 'them'} first.`;
  const shifts = T.shifts.filter(s => s.member === m.id && s.date >= TODAY_ISO).length;
  if (shifts) return `${m.name} has ${shifts === 1 ? 'a shift' : shifts + ' shifts'} still on the roster. Remove or reassign ${shifts === 1 ? 'it' : 'them'} first.`;
  return '';
}
export function deactivateMember(T, m, by, extra = {}) {
  if (deactivateProblem(T, m, by, extra)) return false;
  m.status = 'inactive'; m.endedOn = TODAY_ISO;
  T.requests.filter(r => r.member === m.id && r.status === 'pending').forEach(r => { r.status = 'declined'; r.decidedBy = by.name; r.decidedOn = TODAY_ISO; r.note = 'The member was deactivated'; });
  log(T, m, by, 'Deactivated');
  saveTeam(T);
  return true;
}
export function reactivateMember(T, m, by) {
  if (m.status !== 'inactive' || manageProblem(T, by, 'reactivate a member')) return false;
  m.status = 'active'; delete m.endedOn;
  log(T, m, by, 'Reactivated');
  saveTeam(T);
  return true;
}

// ---- roles ----
export const ROLE_SERIES_MAX = 100;
export function roleProblem(T, role, by) {
  if (role.protected) return 'The owner role is protected and cannot be changed.';
  if (!can(by.name, 'team.manage', T)) return 'Only a person who can manage the team can change a role.';
  return '';
}
export function editRole(T, roleId, perms, by) {
  const role = roleOf(T, roleId);
  if (!role || roleProblem(T, role, by)) return false;
  const diffs = PERMS.filter(p => perms[p.key] && perms[p.key] !== role.perms[p.key] && (perms[p.key] !== 'approval' || p.tri));
  if (!diffs.length) return false;
  // A change that takes team management away from the person making it, with no other active manager left, is refused.
  const next = {...role.perms, ...Object.fromEntries(diffs.map(p => [p.key, perms[p.key]]))};
  const holders = activeMembers(T).filter(m => (m.role === roleId ? next : (roleOf(T, m.role) || {perms: {}}).perms)['team.manage'] === 'allowed');
  if (!holders.length) return false;
  diffs.forEach(p => T.roleLog.unshift({role: role.id, perm: p.key, from: role.perms[p.key], to: perms[p.key], by: by.name, on: TODAY_ISO, at: timeNow(T)}));
  role.perms = next;
  saveTeam(T);
  return true;
}
export function roleChangeProblem(T, roleId, perms, by) {
  const role = roleOf(T, roleId);
  if (!role) return 'This role does not exist.';
  const p = roleProblem(T, role, by);
  if (p) return p;
  const diffs = PERMS.filter(x => perms[x.key] && perms[x.key] !== role.perms[x.key]);
  if (!diffs.length) return 'Change at least one permission.';
  if (diffs.some(x => perms[x.key] === 'approval' && !x.tri)) return 'This permission is either allowed or denied.';
  const next = {...role.perms, ...Object.fromEntries(diffs.map(x => [x.key, perms[x.key]]))};
  const holders = activeMembers(T).filter(m => (m.role === roleId ? next : (roleOf(T, m.role) || {perms: {}}).perms)['team.manage'] === 'allowed');
  if (!holders.length) return 'At least one active person must keep the right to manage the team.';
  return '';
}
export const REFUND_LIMIT_CEILING = 50000;
export function limitProblem(T, value, by) {
  if (!can(by.name, 'team.manage', T)) return 'Only a person who can manage the team can change the limit.';
  const n = Math.round(parseFloat(value) * 100);
  if (value === '' || Number.isNaN(n)) return 'Enter an amount in SAR.';
  if (n < 0) return 'The limit cannot be negative.';
  if (n > REFUND_LIMIT_CEILING) return 'The limit cannot be above SAR 500.00, the most a manager may grant.';
  if (!staffWith(T, 'sales.refund').some(m => fixedPerm(m.role, 'sales.refund') === 'allowed')) return 'No active person is allowed to approve refunds, so a limit would stop every refund.';
  return '';
}
export function setRefundLimit(T, value, by) {
  if (limitProblem(T, value, by)) return false;
  T.roleLog.unshift({role: 'policy', perm: 'refund limit', from: T.refundLimit, to: Math.round(parseFloat(value) * 100), by: by.name, on: TODAY_ISO, at: timeNow(T)});
  T.refundLimit = Math.round(parseFloat(value) * 100);
  saveTeam(T);
  return true;
}

// ---- the roster ----
export const MIN_REST = 10 * 60, MAX_WEEK = 48 * 60;
export const shiftOf = (T, id) => T.shifts.find(s => s.id === id);
export const shiftsOfWeek = (T, wk) => T.shifts.filter(s => s.date >= wk && s.date <= addDays(wk, 6)).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
export const shiftMins = s => mins(s.end) - mins(s.start);
export const weeklyMins = (T, memberId, wk, exceptId = '') => T.shifts.filter(s => s.member === memberId && s.id !== exceptId && s.date >= wk && s.date <= addDays(wk, 6)).reduce((t, s) => t + shiftMins(s), 0);
export const approvedLeave = (T, memberId, date) => T.requests.find(r => r.type === 'leave' && r.member === memberId && r.status === 'approved' && r.from <= date && date <= r.to);
// Checks a shift against the roster: employee active, times valid, no overlap, a rest period of 10 hours, 48 hours a week, a place the person works, no approved leave.
export function shiftProblems(T, {id, member, date, start, end, location}) {
  const e = {};
  const m = memberOf(T, member);
  if (!m || m.status !== 'active') e.member = 'Choose an active team member.';
  if (!isIso(date)) e.date = 'Choose a day.';
  else if (date < TODAY_ISO) e.date = 'A shift cannot be set for a day that has passed.';
  if (!TIME_RE.test(start || '')) e.start = 'Use 24-hour time, for example 08:00.';
  if (!TIME_RE.test(end || '')) e.end = 'Use 24-hour time, for example 16:00.';
  else if (TIME_RE.test(start || '') && mins(end) <= mins(start)) e.end = 'The end must be after the start.';
  if (!LOCATIONS.includes(location)) e.location = 'Choose a location.';
  else if (m && !atLocation(m, location)) e.location = `${m.name} does not work at ${location}.`;
  if (!Object.keys(e).length) {
    const s0 = mins(start), e0 = mins(end);
    const mine = T.shifts.filter(s => s.member === member && s.id !== id);
    const clash = mine.find(s => s.date === date && mins(s.start) < e0 && s0 < mins(s.end));
    if (clash) e.start = `Clashes with ${clash.start}–${clash.end} the same day.`;
    else {
      const before = mine.find(s => s.date === addDays(date, -1) && (24 * 60 - mins(s.end)) + s0 < MIN_REST);
      const after = mine.find(s => s.date === addDays(date, 1) && (24 * 60 - e0) + mins(s.start) < MIN_REST);
      if (before) e.start = `Less than 10 hours of rest after the shift ending ${before.end} the day before.`;
      else if (after) e.end = `Less than 10 hours of rest before the shift starting ${after.start} the next day.`;
    }
    if (!e.start && !e.end && approvedLeave(T, member, date)) e.date = `${m.name} is on approved leave that day.`;
    if (!Object.keys(e).length && weeklyMins(T, member, weekStart(date), id) + (e0 - s0) > MAX_WEEK) e.end = 'This would take the week above 48 hours.';
  }
  return e;
}
export function saveShift(T, {id, member, date, start, end, location, reason}, by) {
  if (manageProblem(T, by, 'change the roster')) return {error: manageProblem(T, by, 'change the roster')};
  const cur = id ? shiftOf(T, id) : null;
  if (id && !cur) return {error: 'This shift does not exist.'};
  if (Object.keys(shiftProblems(T, {id, member, date, start, end, location})).length) return {error: 'The shift cannot be saved.'};
  if (cur && cur.status === 'published' && String(reason || '').trim().length < 3) return {error: 'A published shift needs a reason to change.', reason: true};
  if (cur) { Object.assign(cur, {member, date, start, end, location}); if (cur.status === 'published') cur.edited = {by: by.name, on: TODAY_ISO, reason: String(reason).trim()}; saveTeam(T); return {shift: cur}; }
  const s = {id: nextId(T, 'shift', 'SH-'), member, date, start, end, location, status: 'draft'};
  T.shifts.push(s);
  saveTeam(T);
  return {shift: s};
}
export const removeShiftProblem = (T, s, by) => (!can(by.name, 'team.manage', T) ? 'Only a person who can manage the schedule can remove a shift.' : T.requests.some(r => r.type === 'swap' && r.shift === s.id && r.status === 'pending') ? 'A swap request is waiting on this shift. Decide it first.' : '');
export function removeShift(T, s, by) {
  if (removeShiftProblem(T, s, by)) return false;
  T.shifts = T.shifts.filter(x => x.id !== s.id);
  saveTeam(T);
  return true;
}
// Publishing locks the week's drafts and tells each person who has one.
export const shiftsInRange = (T, from, to) => T.shifts.filter(s => s.date >= from && s.date <= to).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
export const publishWeek = (T, wk, by) => publishRange(T, wk, addDays(wk, 6), by);
export function publishRange(T, from, to, by) {
  if (!can(by.name, 'team.manage', T)) return {error: 'Only a person who can manage the schedule can publish.'};
  const drafts = shiftsInRange(T, from, to).filter(s => s.status === 'draft');
  if (!drafts.length) return {error: 'There are no drafts to publish in this period.'};
  drafts.forEach(s => { s.status = 'published'; s.publishedOn = TODAY_ISO; });
  saveTeam(T);
  return {count: drafts.length, people: new Set(drafts.map(s => s.member)).size};
}

// ---- open shifts: a shift the roster needs that has no person yet ----
export const openShiftOf = (T, id) => (T.openShifts || []).find(o => o.id === id);
export const openShiftsFrom = (T, from = TODAY_ISO) => (T.openShifts || []).filter(o => o.date >= from).sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
export const openShiftState = o => (o.member ? 'covered' : o.date === TODAY_ISO ? 'none' : 'fill');
export function openShiftProblems(T, {role, date, start, end, location}) {
  const e = {};
  if (!roleOf(T, role) || role === 'owner') e.role = 'Choose a role.';
  if (!isIso(date)) e.date = 'Choose a day.';
  else if (date < TODAY_ISO) e.date = 'A shift cannot be set for a day that has passed.';
  if (!TIME_RE.test(start || '')) e.start = 'Use 24-hour time, for example 08:00.';
  if (!TIME_RE.test(end || '')) e.end = 'Use 24-hour time, for example 16:00.';
  else if (TIME_RE.test(start || '') && mins(end) <= mins(start)) e.end = 'The end must be after the start.';
  if (!LOCATIONS.includes(location)) e.location = 'Choose a location.';
  return e;
}
export function addOpenShift(T, v, by) {
  if (manageProblem(T, by, 'change the roster')) return {error: manageProblem(T, by, 'change the roster')};
  if (Object.keys(openShiftProblems(T, v)).length) return {error: 'The shift cannot be saved.'};
  const o = {id: nextId(T, 'open', 'OS-'), role: v.role, date: v.date, start: v.start, end: v.end, location: v.location, member: '', shift: ''};
  T.openShifts.push(o);
  saveTeam(T);
  return {open: o};
}
export function removeOpenShift(T, id, by) {
  const o = openShiftOf(T, id);
  if (!o || o.member || manageProblem(T, by, 'change the roster')) return false;
  T.openShifts = T.openShifts.filter(x => x !== o);
  saveTeam(T);
  return true;
}
// Who could take it: people of that role (and store managers) who work there, with why a person cannot.
export function candidatesFor(T, o) {
  return activeMembers(T).filter(m => (m.role === o.role || m.role === 'manager') && atLocation(m, o.location))
    .map(m => ({m, problem: Object.values(shiftProblems(T, {member: m.id, date: o.date, start: o.start, end: o.end, location: o.location}))[0] || '', mins: weeklyMins(T, m.id, weekStart(o.date))}))
    .sort((a, b) => Number(!!a.problem) - Number(!!b.problem) || Number(a.m.role !== o.role) - Number(b.m.role !== o.role) || a.mins - b.mins);
}
// The person gets a published shift on the roster.
export function assignOpenShift(T, id, member, by) {
  if (manageProblem(T, by, 'change the roster')) return {error: manageProblem(T, by, 'change the roster')};
  const o = openShiftOf(T, id);
  if (!o || o.member || !candidatesFor(T, o).some(c => c.m.id === member && !c.problem)) return {error: 'This person cannot take the shift.'};
  const s = {id: nextId(T, 'shift', 'SH-'), member, date: o.date, start: o.start, end: o.end, location: o.location, status: 'published', publishedOn: TODAY_ISO};
  T.shifts.push(s);
  Object.assign(o, {member, shift: s.id});
  saveTeam(T);
  return {open: o, shift: s};
}

// ---- opening and closing checklists ----
export const CHECK_LISTS = [{value: 'opening', label: 'Opening'}, {value: 'closing', label: 'Closing'}];
export const nowTime = T => `${String(Math.floor(T.clock / 60)).padStart(2, '0')}:${String(T.clock % 60).padStart(2, '0')}`;
export const checkItems = (T, list) => T.checkItems.filter(i => i.list === list).sort((a, b) => a.due.localeCompare(b.due));
export const checkItemOf = (T, id) => T.checkItems.find(i => i.id === id);
export const tickOf = (T, item, location) => T.ticks.find(t => t.item === item && t.location === location && t.date === TODAY_ISO);
export const checkState = (T, item, location) => (tickOf(T, item.id, location) ? 'done' : mins(item.due) < T.clock ? 'late' : 'todo');
export const finishedOf = (T, list, location) => T.checkDays.find(d => d.date === TODAY_ISO && d.list === list && d.location === location);
export function setTick(T, item, location, on, by) {
  const it = checkItemOf(T, item);
  if (!it || finishedOf(T, it.list, location)) return false;
  T.ticks = T.ticks.filter(t => !(t.item === item && t.location === location && t.date === TODAY_ISO));
  if (on) T.ticks.push({item, date: TODAY_ISO, location, by: by.name, at: timeNow(T)});
  saveTeam(T);
  return true;
}
export function finishList(T, list, location, by) {
  const items = checkItems(T, list);
  if (!items.length || finishedOf(T, list, location) || items.some(i => !tickOf(T, i.id, location))) return false;
  T.checkDays.unshift({date: TODAY_ISO, list, location, done: items.length, total: items.length, by: by.name, at: timeNow(T)});
  saveTeam(T);
  return true;
}
export const checkDays = (T, location) => T.checkDays.filter(d => d.location === location && d.date < TODAY_ISO).sort((a, b) => b.date.localeCompare(a.date) || b.list.localeCompare(a.list));
export function checkItemProblems(T, {list, text, due}) {
  const e = {};
  if (!CHECK_LISTS.some(l => l.value === list)) e.list = 'Choose a list.';
  if (String(text || '').trim().length < 3) e.text = 'Write what to check, in at least 3 characters.';
  else if (String(text).trim().length > 60) e.text = 'Keep it to 60 characters.';
  if (!TIME_RE.test(due || '')) e.due = 'Use 24-hour time, for example 08:00.';
  return e;
}
export function saveCheckItem(T, {id, list, text, due}, by) {
  if (manageProblem(T, by, 'change the checklists') || Object.keys(checkItemProblems(T, {list, text, due})).length) return false;
  const cur = id ? checkItemOf(T, id) : null;
  if (cur) Object.assign(cur, {list, text: text.trim(), due});
  else T.checkItems.push({id: nextId(T, 'check', 'CK-'), list, text: text.trim(), due});
  saveTeam(T);
  return true;
}
export function removeCheckItem(T, id, by) {
  if (manageProblem(T, by, 'change the checklists') || !checkItemOf(T, id)) return false;
  T.checkItems = T.checkItems.filter(i => i.id !== id);
  T.ticks = T.ticks.filter(t => t.item !== id);
  saveTeam(T);
  return true;
}

// ---- attendance ----
export const recordOf = (T, memberId, date) => T.attendance.find(a => a.member === memberId && a.date === date);
export const LATE_AFTER = 10;
export function lateBy(T, a) {
  const s = T.shifts.find(x => x.member === a.member && x.date === a.date && x.status === 'published');
  return s && mins(a.in) > mins(s.start) + LATE_AFTER ? mins(a.in) - mins(s.start) : 0;
}
export const workedMins = a => (a.in && a.out ? mins(a.out) - mins(a.in) : 0);
export function checkProblem(T, memberId, dir) {
  const m = memberOf(T, memberId);
  if (!m || m.status !== 'active') return 'Only an active member can check in.';
  const a = recordOf(T, memberId, TODAY_ISO);
  if (dir === 'in' && a) return a.out ? 'Already checked out today.' : 'Already checked in today.';
  if (dir === 'out' && !a) return 'Check in first.';
  if (dir === 'out' && a.out) return 'Already checked out today.';
  return '';
}
export function checkInOut(T, memberId, dir) {
  if (checkProblem(T, memberId, dir)) return false;
  const t = timeNow(T);
  if (dir === 'in') T.attendance.push({id: nextId(T, 'att', 'AT-'), member: memberId, date: TODAY_ISO, in: t, out: ''});
  else recordOf(T, memberId, TODAY_ISO).out = t;
  saveTeam(T);
  return true;
}
export function correctionProblems(T, {member, date, field, time, reason}) {
  const e = {};
  const a = recordOf(T, member, date);
  if (!a && (field !== 'in' || date > TODAY_ISO)) e.date = 'There is no check-in record for that person on that day.';
  if (!['in', 'out'].includes(field)) e.field = 'Choose which time to correct.';
  else if (a && field === 'out' && !a.out) e.field = 'There is no check-out time to correct yet.';
  if (!TIME_RE.test(time || '')) e.time = 'Use 24-hour time, for example 09:30.';
  else if (a && field === 'in' && a.out && mins(time) >= mins(a.out)) e.time = 'The check-in must be before the check-out.';
  else if (a && field === 'out' && mins(time) <= mins(a.in)) e.time = 'The check-out must be after the check-in.';
  if (String(reason || '').trim().length < 5) e.reason = 'Say why, in at least 5 characters.';
  if (!Object.keys(e).length && T.requests.some(r => r.type === 'correction' && r.status === 'pending' && r.member === member && r.date === date && r.field === field)) e.field = 'A correction for this time is already waiting.';
  return e;
}
export function requestCorrection(T, {member, date, field, time, reason}, by) {
  if (selfOrManageProblem(T, by, member, 'ask for a correction')) return {error: selfOrManageProblem(T, by, member, 'ask for a correction')};
  if (Object.keys(correctionProblems(T, {member, date, field, time, reason})).length) return {error: 'The correction cannot be sent.'};
  const a = recordOf(T, member, date);
  const r = {id: nextId(T, 'req', 'RQ-'), type: 'correction', member, by: (memberByName(T, by.name) || {}).id || member, createdOn: TODAY_ISO, status: 'pending', date, field, recorded: a ? a[field] : '—', time, reason: String(reason).trim()};
  T.requests.unshift(r);
  saveTeam(T);
  return {request: r};
}

// ---- leave ----
export const LEAVE_KINDS = [{value: 'annual', label: 'Annual leave'}, {value: 'sick', label: 'Sick leave'}, {value: 'unpaid', label: 'Unpaid leave'}];
export const leaveDays = (from, to) => daysBetween(from, to) + 1;
export const leaveUsed = (T, memberId, kind) => T.requests.filter(r => r.type === 'leave' && r.member === memberId && r.kind === kind && r.status === 'approved').reduce((t, r) => t + r.days, 0);
export const leaveWaiting = (T, memberId, kind) => T.requests.filter(r => r.type === 'leave' && r.member === memberId && r.kind === kind && r.status === 'pending').reduce((t, r) => t + r.days, 0);
export const leaveAllowed = (T, memberId, kind) => ((T.balances || {})[memberId] || {})[kind] ?? T.allowance[kind];
export const leaveLeft = (T, memberId, kind) => (leaveAllowed(T, memberId, kind) === undefined ? null : leaveAllowed(T, memberId, kind) - leaveUsed(T, memberId, kind));
export const hasOwnBalance = (T, memberId) => !!(T.balances || {})[memberId];
export const LOW_LEAVE = 3;
// Where a person's annual leave stands: 'used', 'low' or 'good'.
export const leaveState = (T, memberId) => { const left = leaveLeft(T, memberId, 'annual'); return left <= 0 ? 'used' : left <= LOW_LEAVE ? 'low' : 'good'; };
export const DAYS_MAX = 90;
export function balanceProblems(T, {member, annual, sick}) {
  const e = {};
  for (const [kind, value] of [['annual', annual], ['sick', sick]]) {
    const n = Number(value);
    if (!/^\d+$/.test(String(value).trim()) || n > DAYS_MAX) e[kind] = `Enter whole days from 0 to ${DAYS_MAX}.`;
    else if (member && n < leaveUsed(T, member, kind)) e[kind] = `${leaveUsed(T, member, kind)} days are already approved this year.`;
  }
  return e;
}
// member '' sets the days for every employee who has no own balance.
export function saveBalance(T, {member, annual, sick}, by) {
  if (manageProblem(T, by, 'change leave balances')) return {error: manageProblem(T, by, 'change leave balances')};
  if (Object.keys(balanceProblems(T, {member, annual, sick})).length) return {error: 'The balance cannot be saved.'};
  const days = {annual: Number(annual), sick: Number(sick)};
  if (member) { T.balances = {...T.balances, [member]: days}; log(T, memberOf(T, member), by, `Leave balance set to ${days.annual} annual and ${days.sick} sick days`); }
  else T.allowance = days;
  saveTeam(T);
  return {days};
}
export function clearBalance(T, member, by) {
  if (manageProblem(T, by, 'change leave balances') || !hasOwnBalance(T, member)) return false;
  if (leaveUsed(T, member, 'annual') > T.allowance.annual || leaveUsed(T, member, 'sick') > T.allowance.sick) return false;
  delete T.balances[member];
  log(T, memberOf(T, member), by, 'Leave balance set back to the days for every employee');
  saveTeam(T);
  return true;
}
export function leaveProblems(T, {member, kind, from, to}) {
  const e = {};
  const m = memberOf(T, member);
  if (!m || m.status !== 'active') e.member = 'Choose an active team member.';
  if (!LEAVE_KINDS.some(k => k.value === kind)) e.kind = 'Choose a leave type.';
  if (!isIso(from)) e.from = 'Choose the first day.';
  else if (from < TODAY_ISO && kind !== 'sick') e.from = 'Leave cannot start in the past, except sick leave.';
  if (!isIso(to)) e.to = 'Choose the last day.';
  else if (isIso(from) && to < from) e.to = 'The last day must be on or after the first day.';
  if (!Object.keys(e).length) {
    const days = leaveDays(from, to);
    if (days > 30) e.to = 'A request can cover up to 30 days.';
    const left = leaveLeft(T, member, kind);
    if (left !== null && days > left - leaveWaiting(T, member, kind)) e.to = `${days} days is more than the ${Math.max(0, left - leaveWaiting(T, member, kind))} left${leaveWaiting(T, member, kind) ? ' after the requests waiting' : ''}.`;
    const clash = T.requests.find(r => r.type === 'leave' && r.member === member && ['pending', 'approved'].includes(r.status) && r.from <= to && from <= r.to);
    if (!e.to && clash) e.from = `Overlaps leave already ${clash.status === 'approved' ? 'approved' : 'requested'} for ${showDate(clash.from)}–${showDate(clash.to)}.`;
  }
  return e;
}
// Who else is scheduled on the days: a rough view of the cover while someone is away.
export function coverage(T, member, from, to) {
  const m = memberOf(T, member);
  const days = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  const peers = activeMembers(T).filter(x => x.id !== member && m && x.locations.some(l => m.locations.includes(l) || l === ALL_LOCATIONS));
  const rows = days.map(d => ({d, away: T.shifts.filter(s => s.member === member && s.date === d).length, others: new Set(T.shifts.filter(s => s.date === d && s.member !== member && peers.some(p => p.id === s.member)).map(s => s.member)).size}));
  return {shiftsMissed: rows.reduce((t, r) => t + r.away, 0), thinnest: rows.length ? Math.min(...rows.map(r => r.others)) : 0};
}
export function requestLeave(T, {member, kind, from, to, note}, by) {
  if (selfOrManageProblem(T, by, member, 'ask for leave')) return {error: selfOrManageProblem(T, by, member, 'ask for leave')};
  if (Object.keys(leaveProblems(T, {member, kind, from, to})).length) return {error: 'The leave request cannot be sent.'};
  const r = {id: nextId(T, 'req', 'RQ-'), type: 'leave', member, by: (memberByName(T, by.name) || {}).id || member, createdOn: TODAY_ISO, status: 'pending', kind, from, to, days: leaveDays(from, to), note: String(note || '').trim()};
  T.requests.unshift(r);
  saveTeam(T);
  return {request: r};
}

// ---- swaps ----
export function swapProblems(T, {shift, with: other, reason}) {
  const e = {};
  const s = shiftOf(T, shift);
  if (!s) { e.shift = 'This shift does not exist.'; return e; }
  if (s.date < TODAY_ISO) e.shift = 'A shift that has passed cannot be swapped.';
  if (T.requests.some(r => r.type === 'swap' && r.shift === shift && r.status === 'pending')) e.shift = 'A swap for this shift is already waiting.';
  const o = memberOf(T, other);
  if (!o || o.status !== 'active') e.with = 'Choose who takes the shift.';
  else if (o.id === s.member) e.with = 'Choose someone else.';
  else {
    const p = shiftProblems(T, {id: '', member: o.id, date: s.date, start: s.start, end: s.end, location: s.location});
    const first = p.member || p.location || p.start || p.end || p.date;
    if (first) e.with = first;
  }
  if (String(reason || '').trim().length < 5) e.reason = 'Say why, in at least 5 characters.';
  return e;
}
export function requestSwap(T, {shift, with: other, reason}, by) {
  const sh = shiftOf(T, shift);
  if (sh && selfOrManageProblem(T, by, sh.member, 'ask for a swap')) return {error: selfOrManageProblem(T, by, sh.member, 'ask for a swap')};
  if (Object.keys(swapProblems(T, {shift, with: other, reason})).length) return {error: 'The swap cannot be sent.'};
  const s = shiftOf(T, shift);
  const r = {id: nextId(T, 'req', 'RQ-'), type: 'swap', member: s.member, by: (memberByName(T, by.name) || {}).id || s.member, createdOn: TODAY_ISO, status: 'pending', shift, with: other, reason: String(reason).trim()};
  T.requests.unshift(r);
  saveTeam(T);
  return {request: r};
}

// ---- the requests list ----
export const requestOf = (T, id) => T.requests.find(r => r.id === id);
// A refund the person cannot record themselves (their role needs approval, or the amount is above the limit) is filed from the Sales return screen.
// Who may approve: a role allowed to refund, and above the refund limit only the owner. The return itself is recorded by Sales when it is approved.
export const refundApproverProblem = (T, by, amount) => {
  if (permOf(T, by.name, 'sales.refund') !== 'allowed') return 'Your role cannot approve refunds.';
  const m = memberByName(T, by.name);
  if (amount > T.refundLimit && !(m && m.role === 'owner')) return `Refunds above SAR ${(T.refundLimit / 100).toFixed(2)} need the owner to approve.`;
  return '';
};
// The branch whose sale a refund request is about: the return is recorded there (a request without one is the main branch's).
export const refundPlace = r => r.place || MAIN;
export function requestRefund(T, {sale, receipt, lines, reason, amount}, by) {
  const me = memberByName(T, by.name);
  if (!me) return {error: 'Only a team member can ask for approval.'};
  if (permOf(T, by.name, 'sales.refund') === 'denied') return {error: 'Your role is not allowed to refund customers.'};
  if (T.requests.some(r => r.type === 'refund' && refundPlace(r) === HERE && r.sale === sale && r.status === 'pending')) return {error: 'An approval for this sale is already waiting.'};
  const r = {id: nextId(T, 'req', 'RQ-'), type: 'refund', member: me.id, by: me.id, createdOn: TODAY_ISO, status: 'pending', place: HERE, sale, receipt, lines: lines.map(l => ({product: l.product, name: l.name, qty: l.qty, condition: l.condition})), reason, amount};
  T.requests.unshift(r);
  saveTeam(T);
  return {request: r};
}
export const REQUEST_LABEL = {correction: 'Correction', leave: 'Leave', swap: 'Swap', refund: 'Refund'};
export const REQUEST_STATUS_LABEL = {pending: 'Waiting', approved: 'Approved', declined: 'Rejected'};
export const pendingRequests = T => T.requests.filter(r => r.status === 'pending');
export function decideProblem(T, r, by, {decision, note}) {
  if (r.status !== 'pending') return `This request has already been ${REQUEST_STATUS_LABEL[r.status].toLowerCase()}.`;
  const me = memberByName(T, by.name);
  if (me && (me.id === r.member || me.id === r.by)) return 'You cannot decide your own request. Another manager must.';
  if (!can(by.name, 'team.approve', T)) return 'Only a person who can decide team requests can decide this.';
  if (!['approved', 'declined'].includes(decision)) return 'Choose a decision.';
  if (decision === 'declined' && String(note || '').trim().length < 3) return 'Say why it is rejected.';
  if (decision === 'approved') {
    if (r.type === 'leave') {
      const left = leaveLeft(T, r.member, r.kind);
      if (left !== null && r.days > left) return `${nameOf(T, r.member)} has only ${left} days left.`;
    }
    if (r.type === 'swap') {
      const s = shiftOf(T, r.shift);
      if (!s) return 'The shift is no longer on the roster.';
      const p = shiftProblems(T, {id: '', member: r.with, date: s.date, start: s.start, end: s.end, location: s.location});
      const first = p.member || p.location || p.start || p.end || p.date;
      if (first) return `The swap no longer works: ${first}`;
    }
    if (r.type === 'refund') { const p = refundApproverProblem(T, by, r.amount); if (p) return p; }
    if (r.type === 'correction') {
      const p = correctionProblems({...T, requests: T.requests.filter(x => x.id !== r.id)}, {member: r.member, date: r.date, field: r.field, time: r.time, reason: r.reason || 'ok ok'});
      const first = p.date || p.field || p.time;
      if (first) return `The correction no longer works: ${first}`;
    }
  }
  return '';
}
export function decideRequest(T, r, {decision, note}, by) {
  if (decideProblem(T, r, by, {decision, note})) return false;
  if (decision === 'approved') {
    if (r.type === 'correction') {
      let a = recordOf(T, r.member, r.date);
      if (!a) { a = {id: nextId(T, 'att', 'AT-'), member: r.member, date: r.date, in: r.time, out: ''}; T.attendance.push(a); }
      a[r.field] = r.time; a.source = 'correction';
    }
    if (r.type === 'swap') { const s = shiftOf(T, r.shift); s.member = r.with; s.edited = {by: by.name, on: TODAY_ISO, reason: 'Swap approved'}; }
  }
  Object.assign(r, {status: decision, decidedBy: by.name, decidedOn: TODAY_ISO, decidedAt: timeNow(T), note: String(note || '').trim()});
  saveTeam(T);
  return true;
}

// ---- tasks ----
export const taskOf = (T, id) => T.tasks.find(t => t.id === id);
export const dueText = iso => (iso === TODAY_ISO ? 'Today' : iso === addDays(TODAY_ISO, 1) ? 'Tomorrow' : showDate(iso));
export const openTasksOf = (T, memberId) => T.tasks.filter(t => t.who === memberId && t.status === 'open');
export function taskProblems(T, {title, who, due, location}) {
  const e = {};
  const t = String(title || '').trim();
  if (t.length < 3) e.title = 'Describe the task in at least 3 characters.';
  else if (t.length > 80) e.title = 'Keep the task to 80 characters.';
  const m = memberOf(T, who);
  if (!m || m.status !== 'active') e.who = 'Choose who does the task.';
  if (!isIso(due)) e.due = 'Choose a due date.';
  else if (due < TODAY_ISO) e.due = 'The due date cannot be in the past.';
  if (!LOCATIONS.includes(location)) e.location = 'Choose where the task is done.';
  else if (m && !atLocation(m, location)) e.location = `${m.name} does not work at ${location}.`;
  return e;
}
export function addTask(T, {title, who, due, location}, by) {
  if (manageProblem(T, by, 'give out tasks')) return {error: manageProblem(T, by, 'give out tasks')};
  if (Object.keys(taskProblems(T, {title, who, due, location})).length) return {error: 'The task cannot be saved.'};
  const t = {id: nextId(T, 'task', 'TK-'), title: String(title).trim(), who, due, location, status: 'open', createdBy: (memberByName(T, by.name) || {}).id || '', createdOn: TODAY_ISO};
  T.tasks.unshift(t);
  saveTeam(T);
  return {task: t};
}
export const taskActionProblem = (T, t, by) => selfOrManageProblem(T, by, t.who, 'change a task');
export function setTaskDone(T, t, done, by) {
  if (done === (t.status === 'done') || taskActionProblem(T, t, by)) return false;
  if (done) { t.status = 'done'; t.doneBy = by.name; t.doneOn = TODAY_ISO; t.doneAt = timeNow(T); }
  else { t.status = 'open'; delete t.doneBy; delete t.doneOn; delete t.doneAt; }
  saveTeam(T);
  return true;
}

// ---- handovers ----
export const SHIFT_NAMES = [{value: 'morning', label: 'Morning'}, {value: 'evening', label: 'Evening'}];
export const handoverOf = (T, id) => T.handovers.find(h => h.id === id);
export function handoverProblems(T, {shift, note}, by) {
  const e = {};
  if (!SHIFT_NAMES.some(s => s.value === shift)) e.shift = 'Choose the shift you are handing over.';
  else if (T.handovers.some(h => h.date === TODAY_ISO && h.shift === shift)) e.shift = 'A handover for this shift is already signed today.';
  if (String(note || '').trim().length < 5) e.note = 'Write a note of at least 5 characters for the next shift.';
  if (!memberByName(T, by.name)) e.shift = 'Only an active member can sign a handover.';
  return e;
}
export function addHandover(T, {shift, note}, by) {
  if (Object.keys(handoverProblems(T, {shift, note}, by)).length) return {error: 'The handover cannot be signed.'};
  const h = {id: nextId(T, 'ho', 'HO-'), date: TODAY_ISO, shift, by: memberByName(T, by.name).id, note: String(note).trim(), ack: null};
  T.handovers.unshift(h);
  saveTeam(T);
  return {handover: h};
}
export function acknowledgeProblem(T, h, by) {
  if (h.ack) return 'This handover has already been acknowledged.';
  const me = memberByName(T, by.name);
  if (!me) return 'Only an active member can acknowledge a handover.';
  if (me.id === h.by) return 'The person who wrote the handover cannot acknowledge it. The next shift does.';
  return '';
}
export function acknowledgeHandover(T, h, by) {
  if (acknowledgeProblem(T, h, by)) return false;
  h.ack = {by: memberByName(T, by.name).id, on: TODAY_ISO, at: timeNow(T)};
  saveTeam(T);
  return true;
}
