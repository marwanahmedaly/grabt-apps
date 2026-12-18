// Sales store (owner standard, 25 Nov 2026: stored journeys, no fixed values). Registers and their sessions, the baskets being rung up and the
// sales that were paid. A sale reads its price from the catalog and its units from Inventory, takes the units from the batches that expire first
// (the same first-expiring, first-sold rule as the replenishment need), and puts the cash it takes into the register session, so the closing count
// has a real expected figure. Kept in this tab (sessionStorage) like the other stores; the clock is the fixed 18 Oct 2026. Money is whole cents.
import {grabtDrives, serviceFeeRate, serviceFeeFor} from './grabt-link.js';
import {isWarehouse} from './place.js';
import {TODAY, CURRENT_USER, showDate, saveDemo, daysUntil, available, addBatch} from './demo-data.js';
import {approvedOffersOf} from './discount.js';
import {salesHistory, pastSales} from './sales-seed.js';
import {rulesOf as settingsRules} from './settings-data.js';
import {loadTeam, can, permOf, cashiersOf, roleOf, memberByName, recordOf, approvedLeave} from './team-data.js';
import {placeStore} from './place.js';
import {hereName} from './place.js';
import {HERE} from './place.js';
import {loadOrg, activeBranches} from './org-data.js';

const KEY = 'grabt.demo.sales.v18';
export const TODAY_ISO = '2026-10-18';
export const TAX_PERCENT = settingsRules().vat;     // company settings (Settings > Rules), read when the page loads
export {CURRENT_USER, showDate};

let cache = null;
import {balanceOf, usableOn, valueOf, earnFor, addPoints, SEED_POINTS} from './loyalty-data.js';
// Kept per place (place.js); the customers belong to the whole business.
const store = placeStore(KEY, {store: 'sales', make: seedAll, shared: ['customers'], seqs: ['cust']});
const {read, write} = store;
export const peekSalesAt = store.peekAt;

function seed() {
  const H = salesHistory();
  return {
    devices: [
      {id: 'POS-001', name: 'Counter terminal 1', status: 'connected'},
      {id: 'POS-002', name: 'Counter terminal 2', status: 'connected'},
      {id: 'POS-003', name: 'Handheld terminal', status: 'offline'},
      {id: 'POS-004', name: 'Counter terminal 4', status: 'connected'},
    ],
    registers: [
      {id: 'RG-001', name: 'Front counter 01', device: 'POS-001', status: 'active', createdOn: '2026-09-01'},
      {id: 'RG-002', name: 'Front counter 02', device: null, status: 'active', createdOn: '2026-09-01'},
      {id: 'RG-003', name: 'Back counter 03', device: 'POS-004', status: 'active', createdOn: '2026-09-15'},
      // one whose terminal is offline, and one that was retired
      {id: 'RG-004', name: 'Pickup desk 04', device: 'POS-003', status: 'active', createdOn: '2026-09-20'},
      {id: 'RG-005', name: 'Old counter 05', device: null, status: 'archived', createdOn: '2026-09-01', archivedOn: '2026-10-01'},
    ],
    sessions: [
      {id: 'SES-024', register: 'RG-001', openedBy: 'Mona Hassan Ali', openedOn: '2026-10-17', openedAt: '09:00', opening: 10000, status: 'open'},
      {id: 'SES-023', register: 'RG-001', openedBy: 'Mona Hassan Ali', openedOn: '2026-10-16', openedAt: '09:00', opening: 10000, status: 'closed', closedBy: 'Mona Hassan Ali', closedOn: '2026-10-16', closedAt: '18:10',
        counted: 15040, expected: 15190, difference: -150, reason: 'Change given twice at the end of the day', review: {state: 'pending'}},
      {id: 'SES-022', register: 'RG-002', openedBy: 'Omar Khaled', openedOn: '2026-10-15', openedAt: '09:05', opening: 10000, status: 'closed', closedBy: 'Omar Khaled', closedOn: '2026-10-15', closedAt: '18:00',
        counted: 11475, expected: 11275, difference: 200, reason: 'A customer left a tip in the till', review: {state: 'approved', by: 'Layla Haddad', on: '2026-10-16', at: '09:15', note: 'Tip confirmed with the cashier', history: [{state: 'pending'}]}},
      {id: 'SES-021', register: 'RG-001', openedBy: 'Mona Hassan Ali', openedOn: '2026-10-14', openedAt: '09:00', opening: 10000, status: 'closed', closedBy: 'Mona Hassan Ali', closedOn: '2026-10-14', closedAt: '18:05',
        counted: 5250, expected: 5250, difference: 0, reason: ''},
      {id: 'SES-020', register: 'RG-002', openedBy: 'Omar Khaled', openedOn: '2026-10-13', openedAt: '09:10', opening: 10000, status: 'closed', closedBy: 'Omar Khaled', closedOn: '2026-10-13', closedAt: '17:55',
        counted: 16300, expected: 16400, difference: -100, reason: 'Short by one note', review: {state: 'queried', by: 'Sara Ali', on: '2026-10-14', at: '10:20', note: 'Count the till again and send the result', history: [{state: 'pending'}]}},
      {id: 'SES-019', register: 'RG-003', openedBy: 'Omar Khaled', openedOn: '2026-10-13', openedAt: '09:30', opening: 10000, status: 'closed', closedBy: 'Omar Khaled', closedOn: '2026-10-13', closedAt: '17:40',
        counted: 10000, expected: 10000, difference: 0, reason: ''},
      {id: 'SES-018', register: 'RG-004', openedBy: 'Omar Khaled', openedOn: '2026-10-02', openedAt: '09:00', opening: 5000, status: 'closed', closedBy: 'Omar Khaled', closedOn: '2026-10-02', closedAt: '17:00', counted: 5000, expected: 5000, difference: 0, reason: ''},
      {id: 'SES-017', register: 'RG-005', openedBy: 'Omar Khaled', openedOn: '2026-09-30', openedAt: '09:00', opening: 5000, status: 'closed', closedBy: 'Omar Khaled', closedOn: '2026-09-30', closedAt: '17:00', counted: 5000, expected: 5000, difference: 0, reason: ''},
    ],
    baskets: [
      {id: 'S-026', register: 'RG-001', session: 'SES-024', by: 'Mona Hassan Ali', date: '2026-10-18', customer: 'C-005', lines: [{product: 'P-006', name: 'Apples', unit: 'Kilogram', qty: 2, price: 700, off: 0}, {product: 'P-010', name: 'Chocolate', unit: 'Piece', qty: 1, price: 900, off: 0}]},
      {id: 'S-025', register: 'RG-001', session: 'SES-024', by: 'Mona Hassan Ali', date: '2026-10-18', customer: '', lines: [{product: 'P-008', name: 'Eggs', unit: 'Pack', qty: 3, price: 1400, off: 0}]},
    ],
    sales: [...H.sales, {id: 'S-023', receipt: 'R-023', register: 'RG-001', session: 'SES-024', cashier: 'Mona Hassan Ali', date: '2026-10-17', time: '10:00',
      lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', qty: 2, price: 500, off: 300, lots: [{lot: 'YOG-018', qty: 2, iso: '2026-10-21', location: 'Cold room'}]}],
      customer: 'C-001',
      subtotal: 609, tax: 91, total: 700, payments: [{method: 'cash', amount: 700, tendered: 700, change: 0}], status: 'paid'}].sort((x, y) => (y.date + y.time).localeCompare(x.date + x.time)),
    past: pastSales(),
    returns: H.returns,
    exchanges: H.exchanges,
    customers: [
      {id: 'C-001', name: 'Salma Adel', phone: '0551231234', marketing: true, consentOn: '2026-10-17', createdOn: '2026-10-17', lastVisit: '2026-10-17'},
      {id: 'C-002', name: 'Samir Nabil', phone: '0554334321', marketing: false, consentOn: '', createdOn: '2026-10-15', lastVisit: '2026-10-16'},
      {id: 'C-003', name: 'Huda Karim', phone: '0553216540', marketing: true, consentOn: '2026-10-12', createdOn: '2026-10-12', lastVisit: '2026-10-17'},
      {id: 'C-004', name: 'Fahad Omar', phone: '0558889900', marketing: false, consentOn: '', createdOn: '2026-10-10', lastVisit: '2026-10-15'},
      {id: 'C-005', name: 'Reem Bassam', phone: '0557001122', marketing: true, consentOn: '2026-10-09', createdOn: '2026-10-09', lastVisit: '2026-10-13'},
      // added today, nothing bought yet
      {id: 'C-006', name: 'Maha Saad', phone: '0556102030', marketing: false, consentOn: '', createdOn: '2026-10-18', lastVisit: ''},
      // the person who uses the Grabt shop in this prototype (the same phone number)
      {id: 'C-050', name: 'Sara Al-Qahtani', phone: '0550000000', marketing: false, consentOn: '', createdOn: '2026-10-05', lastVisit: ''},
      {id: 'C-051', name: 'Yousef Anwar', phone: '0551112001', marketing: true, consentOn: '2026-01-10', createdOn: '2026-01-10', lastVisit: '2026-05-02'},
      {id: 'C-052', name: 'Dana Mubarak', phone: '0551112002', marketing: false, consentOn: '', createdOn: '2026-01-10', lastVisit: '2026-06-14'},
      {id: 'C-053', name: 'Hessa Qasim', phone: '0551112003', marketing: true, consentOn: '2026-01-10', createdOn: '2026-01-10', lastVisit: '2026-06-29'},
      {id: 'C-054', name: 'Noura Abdullah', phone: '0551112004', marketing: true, consentOn: '2026-01-10', createdOn: '2026-01-10', lastVisit: '2026-07-04'},
    ].map(c => ({...c, points: [...(SEED_POINTS[c.id] || []), ...H.sales.filter(x => x.customer === c.id && x.pointsEarned !== undefined).flatMap(x => [
      ...x.payments.filter(p => p.method === 'points').map(p => ({on: x.date, kind: 'spend', points: -p.points, ref: x.receipt})), {on: x.date, kind: 'earn', points: x.pointsEarned, ref: x.receipt}].filter(e => e.points))]})),
    orders: [
      // Marketplace deliveries, one in each status (the customer's own choices are kept: address, phone, fee, payment, the promised minutes).
      {id: 'ORD-096', customer: '', who: 'Marketplace customer · EX-0975', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0975', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'pending', byGrabt: true, address: 'Flat 4, Al Wurud, Olaya', window: '', attempts: []}, mk: {code: '2961', pay: 'card', fee: 1200, minutes: '25-35 min', at: '10:45', phone: '0550001122'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 2, reserved: 2, picked: 2}]},
      {id: 'ORD-095', customer: '', who: 'Marketplace customer · EX-0974', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0974', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'assigned', byGrabt: true, address: 'Villa 2, Al Sulimaniyah', window: '', driver: 'Bilal Karim (Grabt)', driverId: 'DR-07', attempts: [], assignedBy: 'Grabt', assignedOn: '2026-10-18', assignedAt: '10:55'}, mk: {code: '2924', pay: 'cash', fee: 1200, minutes: '25-35 min', at: '10:45', phone: '0550001122'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 3, reserved: 3, picked: 3}]},
      {id: 'ORD-094', customer: '', who: 'Marketplace customer · EX-0973', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0973', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'assigned', byGrabt: true, address: 'Building 8, Olaya', window: '', driver: 'Hatem Salem (Grabt)', driverId: 'DR-08', attempts: [], assignedBy: 'Grabt', assignedOn: '2026-10-18', assignedAt: '10:56'}, mk: {code: '2887', pay: 'card', fee: 1200, minutes: '25-35 min', at: '10:45', phone: '0550001122'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 1, reserved: 1, picked: 1}]},
      {id: 'ORD-093', customer: '', who: 'Marketplace customer · EX-0972', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0972', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'out', byGrabt: true, address: 'Villa 11, Al Yasmin', window: '', driver: 'Bilal Karim (Grabt)', driverId: 'DR-07', attempts: [], assignedBy: 'Grabt', assignedOn: '2026-10-18', assignedAt: '10:45', outOn: '2026-10-18', outAt: '10:52', handover: {by: 'Mona Hassan Ali', on: '2026-10-18', at: '10:52', paid: 1540}}, mk: {code: '2850', pay: 'cash', fee: 1200, minutes: '25-35 min', at: '10:45', phone: '0550001122'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 4, reserved: 4, picked: 4}]},
      {id: 'ORD-092', customer: '', who: 'Marketplace customer · EX-0971', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0971', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'failed', byGrabt: true, address: 'Flat 7, Al Murabba', window: '', driver: 'Hatem Salem (Grabt)', driverId: 'DR-08', attempts: [{n: 1, on: '2026-10-18', at: '10:58', driver: 'Hatem Salem (Grabt)', reason: 'Customer not available', note: '', by: 'Grabt'}], assignedBy: 'Grabt', assignedOn: '2026-10-18', assignedAt: '10:45', outOn: '2026-10-18', outAt: '10:52', handover: {by: 'Mona Hassan Ali', on: '2026-10-18', at: '10:52', paid: 1122}}, mk: {code: '2813', pay: 'cash', fee: 1200, minutes: '25-35 min', at: '10:45', phone: '0550001122'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 3, reserved: 3, picked: 3}]},
      {id: 'ORD-137', customer: '', who: 'Marketplace customer · EX-0987', channel: 'Online', pickup: '2026-10-17', note: 'Marketplace order EX-0987', status: 'cancelled', createdOn: '2026-10-17', by: 'Marketplace', cancelReason: 'The customer cancelled in the shop', cancelledOn: '2026-10-17', method: 'delivery',
        delivery: {state: 'pending', address: 'Flat 2, Al Wurud, Olaya', window: '', attempts: []}, mk: {code: '1519', pay: 'card', fee: 500, minutes: '25-35 min', at: '17:05', phone: '0556667788'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 6, reserved: 6, picked: 0}]},
      {id: 'ORD-136', customer: '', who: 'Marketplace customer · EX-0986', channel: 'Online', pickup: '2026-10-16', note: 'Marketplace order EX-0986', status: 'handed', createdOn: '2026-10-16', by: 'Marketplace', method: 'delivery', handedOn: '2026-10-16', handedBy: 'Mona Hassan Ali', recipient: 'Marketplace customer', evidence: 'Code given by the customer', sale: 'S-010',
        delivery: {state: 'delivered', byGrabt: true, deliveredOn: '2026-10-16', address: 'Villa 18, Al Mohammadiyah', window: '', driver: 'Bilal Karim (Grabt)', driverId: 'DR-07', attempts: []}, mk: {code: '1482', pay: 'card', fee: 500, minutes: '25-35 min', at: '14:20', phone: '0554445566'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 6, reserved: 6, picked: 6}]},
      {id: 'ORD-135', customer: '', who: 'Marketplace customer · EX-0985', channel: 'Online', pickup: '2026-10-17', note: 'Marketplace order EX-0985', status: 'open', createdOn: '2026-10-17', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'failed', address: 'Building 9, Al Sulimaniyah', window: '', driver: 'Faisal Amer', attempts: [{n: 1, on: '2026-10-17', at: '18:40', driver: 'Faisal Amer', reason: 'Customer not available', note: '', by: 'Mona Hassan Ali'}]}, mk: {code: '1445', pay: 'card', fee: 500, minutes: '25-35 min', at: '17:50', phone: '0553334455'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 6, reserved: 6, picked: 6}]},
      {id: 'ORD-134', customer: '', who: 'Marketplace customer · EX-0984', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0984', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'out', address: 'Flat 11, Al Murabba', window: '', driver: 'Faisal Amer', outAt: '10:48', attempts: []}, mk: {code: '1408', pay: 'cash', fee: 500, minutes: '25-35 min', at: '10:25', phone: '0552223344'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 6, reserved: 6, picked: 6}]},
      {id: 'ORD-133', customer: '', who: 'Marketplace customer · EX-0983', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0983', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'pending', address: 'Building 3, King Abdullah Road', window: '', attempts: []}, mk: {code: '1371', pay: 'card', fee: 0, feeNote: 'on the first order', minutes: '25-35 min', at: '10:15', phone: '0551112233'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 6, reserved: 6, picked: 6}]},
      {id: 'ORD-132', customer: '', who: 'Marketplace customer · EX-0982', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0982', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'pending', address: 'Villa 7, Al Izdihar', window: '', attempts: []}, mk: {code: '1334', pay: 'cash', fee: 500, minutes: '25-35 min', at: '10:45', phone: '0559990011'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 6, reserved: 6, picked: 3}]},
      {id: 'ORD-131', customer: '', who: 'Marketplace customer · EX-0981', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0981', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'pending', address: 'Flat 5, Tahlia Street, Olaya', window: '', attempts: []}, mk: {code: '1297', pay: 'card', fee: 500, minutes: '25-35 min', at: '10:55', phone: '0557778899'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 6, reserved: 6, picked: 0}]},
      {id: 'ORD-130', customer: '', who: 'Marketplace customer · EX-1016', channel: 'Online', pickup: '2026-10-17', note: 'Marketplace order EX-1016', status: 'open', createdOn: '2026-10-17', by: 'Marketplace', mk: {window: 'morning', code: '2592'},
        lines: [{product: 'P-002', name: 'Fresh milk', unit: 'Bottle', price: 520, ordered: 1, reserved: 1, picked: 0}]},
      {id: 'ORD-129', customer: '', who: 'Marketplace customer · EX-1015', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-1015', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', mk: {window: 'midday', code: '2555'},
        lines: [{product: 'P-002', name: 'Fresh milk', unit: 'Bottle', price: 520, ordered: 4, reserved: 2, picked: 0}]},
      {id: 'ORD-128', customer: '', who: 'Marketplace customer · EX-1014', channel: 'Online', pickup: '2026-10-17', note: 'Marketplace order EX-1014', status: 'cancelled', createdOn: '2026-10-17', by: 'Marketplace', cancelReason: 'It was not collected in its pickup window', cancelledOn: '2026-10-17', mk: {window: 'midday', code: '2518', missed: true, missedBy: 'Layla Haddad', missedOn: '2026-10-17'},
        lines: [{product: 'P-002', name: 'Fresh milk', unit: 'Bottle', price: 520, ordered: 1, reserved: 1, picked: 0}]},
      {id: 'ORD-127', customer: '', who: 'Marketplace customer · EX-1013', channel: 'Online', pickup: '2026-10-17', note: 'Marketplace order EX-1013', status: 'handed', createdOn: '2026-10-17', by: 'Marketplace', handedOn: '2026-10-17', handedBy: 'Mona Hassan Ali', recipient: 'Marketplace customer', evidence: 'Pickup code from the phone', sale: 'S-011', mk: {window: 'morning', code: '2481'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 3, reserved: 3, picked: 3}]},
      {id: 'ORD-126', customer: '', who: 'Marketplace customer · EX-1012', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-1012', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', mk: {window: 'afternoon', code: '2444'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 350, was: 500, ordered: 1, reserved: 1, picked: 1}]},
      {id: 'ORD-125', customer: '', who: 'Marketplace customer · EX-1011', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-1011', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', mk: {window: 'afternoon', code: '2407'},
        lines: [{product: 'P-006', name: 'Apples', unit: 'Kilogram', price: 630, ordered: 2, reserved: 2, picked: 1}]},
      {id: 'ORD-124', customer: '', who: 'Marketplace customer · EX-1010', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-1010', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', mk: {window: 'midday', code: '2370'},
        lines: [{product: 'P-002', name: 'Fresh milk', unit: 'Bottle', price: 520, ordered: 2, reserved: 2, picked: 0}]},
      {id: 'ORD-111', customer: '', who: 'Marketplace customer · EX-0979', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0979', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'pending', address: 'Flat 9, Mousa Bin Nusair Street, Olaya', window: '', attempts: []}, mk: {code: '3213', pay: 'wallet', fee: 500, minutes: '25-35 min', at: '10:38', phone: '0556630912'},
        lines: [{product: 'P-006', name: 'Apples', unit: 'Kilogram', price: 630, ordered: 1, reserved: 1, picked: 0}]},
      {id: 'ORD-110', customer: '', who: 'Marketplace customer · EX-0978', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0978', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'pending', address: 'Building 15, Musa Street, Olaya', window: '', attempts: []}, mk: {code: '3176', pay: 'wallet', fee: 500, minutes: '25-35 min', at: '10:36', phone: '0539904412'},
        lines: [{product: 'P-006', name: 'Apples', unit: 'Kilogram', price: 630, ordered: 1, reserved: 1, picked: 0}]},
      {id: 'ORD-109', customer: '', who: 'Marketplace customer · EX-0977', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0977', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'pending', address: 'Villa 40, Al Sulimaniyah', window: '', attempts: []}, mk: {code: '3139', pay: 'card', fee: 500, minutes: '25-35 min', at: '10:34', phone: '0502276638'},
        lines: [{product: 'P-006', name: 'Apples', unit: 'Kilogram', price: 630, ordered: 2, reserved: 2, picked: 1}]},
      {id: 'ORD-108', customer: '', who: 'Marketplace customer · EX-0976', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0976', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'pending', address: 'Flat 2, Al Ahsa Street, Al Wurud', window: '', attempts: []}, mk: {code: '3102', pay: 'card', fee: 500, minutes: '25-35 min', at: '10:32', phone: '0554419027'},
        lines: [{product: 'P-006', name: 'Apples', unit: 'Kilogram', price: 630, ordered: 1, reserved: 1, picked: 1}]},
      {id: 'ORD-118', customer: 'C-001', who: 'Salma Adel', channel: 'Phone', pickup: '2026-10-18', note: '', status: 'open', createdOn: '2026-10-17', by: 'Mona Hassan Ali',
        lines: [{product: 'P-002', name: 'Fresh milk', unit: 'Bottle', price: 650, ordered: 2, reserved: 2, picked: 2}, {product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 500, ordered: 1, reserved: 1, picked: 0}]},
      {id: 'ORD-119', customer: '', who: 'Walk-in pickup', channel: 'Walk-in', pickup: '2026-10-18', note: '', status: 'open', createdOn: '2026-10-17', by: 'Mona Hassan Ali',
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 425, ordered: 3, reserved: 1, picked: 1}]},
      {id: 'ORD-120', customer: 'C-002', who: 'Samir Nabil', channel: 'Online', pickup: '2026-10-18', note: '', status: 'open', createdOn: '2026-10-16', by: 'Mona Hassan Ali',
        lines: [{product: 'P-007', name: 'Cheddar cheese', unit: 'Piece', price: 1800, ordered: 2, reserved: 2, picked: 2}]},
      {id: 'ORD-123', customer: '', who: 'Marketplace customer · EX-1003', channel: 'Online', pickup: '2026-10-15', note: 'Marketplace order EX-1003', status: 'cancelled', createdOn: '2026-10-15', by: 'Marketplace', cancelReason: 'The customer cancelled in the shop', cancelledOn: '2026-10-15', mk: {window: 'afternoon', code: '2111'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 2, reserved: 2, picked: 0}]},
      {id: 'ORD-122', customer: '', who: 'Marketplace customer · EX-1002', channel: 'Online', pickup: '2026-10-16', note: 'Marketplace order EX-1002', status: 'handed', createdOn: '2026-10-16', by: 'Marketplace', handedOn: '2026-10-16', handedBy: 'Mona Hassan Ali', recipient: 'Marketplace customer', evidence: 'Pickup code from the phone', sale: 'S-012', mk: {window: 'afternoon', code: '2074'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 1, reserved: 1, picked: 1}]},
      {id: 'ORD-121', customer: '', who: 'Marketplace customer · EX-1001', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-1001', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', mk: {window: 'morning', code: '4821'},
        lines: [{product: 'P-001', name: 'Fresh yogurt', unit: 'Cup', price: 450, ordered: 2, reserved: 2, picked: 2}]},
      {id: 'ORD-117', customer: 'C-003', who: 'Huda Karim', channel: 'Phone', pickup: '2026-10-17', note: '', status: 'handed', createdOn: '2026-10-16', by: 'Mona Hassan Ali', handedOn: '2026-10-17', handedBy: 'Mona Hassan Ali', recipient: 'Huda Karim', evidence: 'ID checked', sale: 'S-022',
        lines: [{product: 'P-008', name: 'Eggs', unit: 'Pack', price: 1400, ordered: 2, reserved: 2, picked: 2}, {product: 'P-006', name: 'Apples', unit: 'Kilogram', price: 700, ordered: 1, reserved: 1, picked: 1}]},
      {id: 'ORD-116', customer: 'C-004', who: 'Fahad Omar', channel: 'Phone', pickup: '2026-10-16', note: '', status: 'cancelled', createdOn: '2026-10-15', by: 'Mona Hassan Ali', cancelReason: 'The customer changed the plan', cancelledOn: '2026-10-16',
        lines: [{product: 'P-009', name: 'Pasta', unit: 'Pack', price: 850, ordered: 5, reserved: 5, picked: 0}]},
      {id: 'ORD-115', customer: '', who: 'Walk-in pickup', channel: 'Walk-in', pickup: '2026-10-18', note: 'Waiting for the next delivery', status: 'open', createdOn: '2026-10-17', by: 'Mona Hassan Ali',
        lines: [{product: 'P-005', name: 'Oranges', unit: 'Kilogram', price: 500, ordered: 4, reserved: 0, picked: 0}]},
      {id: 'ORD-114', customer: 'C-005', who: 'Reem Bassam', channel: 'Phone', pickup: '2026-10-18', note: '', status: 'open', createdOn: '2026-10-16', by: 'Mona Hassan Ali', method: 'delivery',
        delivery: {state: 'assigned', address: 'Building 12, Olaya Street', window: 'Afternoon, 12 to 4', driver: 'Faisal Amer', assignedBy: 'Huda Qasim', assignedOn: '2026-10-18', assignedAt: '10:40', attempts: []},
        lines: [{product: 'P-010', name: 'Chocolate', unit: 'Piece', price: 900, ordered: 1, reserved: 1, picked: 1, from: 'WH-001'}, {product: 'P-009', name: 'Pasta', unit: 'Pack', price: 850, ordered: 2, reserved: 2, picked: 2}]},
      {id: 'ORD-113', customer: 'C-002', who: 'Samir Nabil', channel: 'Online', pickup: '2026-10-17', note: '', status: 'open', createdOn: '2026-10-15', by: 'Mona Hassan Ali', method: 'delivery',
        delivery: {state: 'failed', address: 'Villa 4, Al Nakheel', window: 'Morning, 9 to 12', driver: 'Faisal Amer', attempts: [{n: 1, on: '2026-10-17', at: '10:30', driver: 'Faisal Amer', reason: 'Customer not available', note: '', by: 'Mona Hassan Ali'}]},
        lines: [{product: 'P-002', name: 'Fresh milk', unit: 'Bottle', price: 650, ordered: 2, reserved: 2, picked: 2, from: 'WH-001'}]},
      {id: 'ORD-138', customer: 'C-004', who: 'Fahad Omar', channel: 'Phone', pickup: '2026-10-19', note: 'For an event', status: 'open', createdOn: '2026-10-18', by: 'Mona Hassan Ali', method: 'delivery',
        delivery: {state: 'pending', address: 'Hall 2, Al Wurud', window: 'Afternoon, 12 to 4', attempts: []},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 120, reserved: 90, picked: 0, from: 'WH-001'}]},
      {id: 'ORD-107', customer: 'C-003', who: 'Huda Karim', channel: 'Phone', pickup: '2026-10-17', note: '', status: 'handed', createdOn: '2026-10-17', by: 'Layla Haddad', method: 'delivery', handedOn: '2026-10-17', handedBy: 'Faisal Amer', recipient: 'Huda Karim', evidence: 'Code given by the customer', sale: 'S-009',
        delivery: {state: 'delivered', deliveredOn: '2026-10-17', deliveredAt: '18:20', address: 'Villa 3, Al Yasmin', window: 'Evening, 4 to 8', driver: 'Faisal Amer', attempts: [], cash: {amount: 850, handedIn: null}},
        lines: [{product: 'P-009', name: 'Pasta', unit: 'Pack', price: 850, ordered: 1, reserved: 1, picked: 1}]},
      {id: 'ORD-106', customer: 'C-004', who: 'Fahad Omar', channel: 'Phone', pickup: '2026-10-17', note: '', status: 'handed', createdOn: '2026-10-17', by: 'Layla Haddad', method: 'delivery', handedOn: '2026-10-17', handedBy: 'Sami Rashed', recipient: 'Fahad Omar', evidence: 'Code given by the customer', sale: 'S-008',
        delivery: {state: 'delivered', deliveredOn: '2026-10-17', deliveredAt: '17:40', address: 'Building 6, Al Sahafa', window: 'Evening, 4 to 8', driver: 'Sami Rashed', attempts: [], cash: {amount: 1800, handedIn: {id: 'HND-001', by: 'Mona Hassan Ali', on: '2026-10-17', at: '19:05'}}},
        lines: [{product: 'P-010', name: 'Chocolate', unit: 'Piece', price: 900, ordered: 2, reserved: 2, picked: 2}]},
      // two deliveries paid at the door and counted in: one short, one over
      {id: 'ORD-104', customer: 'C-003', who: 'Huda Karim', channel: 'Phone', pickup: '2026-10-17', note: '', status: 'handed', createdOn: '2026-10-17', by: 'Layla Haddad', method: 'delivery', handedOn: '2026-10-17', handedBy: 'Faisal Amer', recipient: 'Huda Karim', evidence: 'Code given by the customer', sale: 'S-007',
        delivery: {state: 'delivered', deliveredOn: '2026-10-17', deliveredAt: '16:10', address: 'Villa 3, Al Yasmin', window: 'Evening, 4 to 8', driver: 'Faisal Amer', attempts: [], cash: {amount: 850, handedIn: {id: 'HND-002', by: 'Mona Hassan Ali', on: '2026-10-17', at: '17:15'}}},
        lines: [{product: 'P-009', name: 'Pasta', unit: 'Pack', price: 850, ordered: 1, reserved: 1, picked: 1}]},
      {id: 'ORD-103', customer: 'C-004', who: 'Fahad Omar', channel: 'Phone', pickup: '2026-10-17', note: '', status: 'handed', createdOn: '2026-10-17', by: 'Layla Haddad', method: 'delivery', handedOn: '2026-10-17', handedBy: 'Sami Rashed', recipient: 'Fahad Omar', evidence: 'Code given by the customer', sale: 'S-006',
        delivery: {state: 'delivered', deliveredOn: '2026-10-17', deliveredAt: '15:30', address: 'Building 6, Al Sahafa', window: 'Afternoon, 12 to 4', driver: 'Sami Rashed', attempts: [], cash: {amount: 700, handedIn: {id: 'HND-003', by: 'Mona Hassan Ali', on: '2026-10-17', at: '16:30'}}},
        lines: [{product: 'P-006', name: 'Apples', unit: 'Kilogram', price: 700, ordered: 1, reserved: 1, picked: 1}]},
      // a shop delivery that is picked and has no driver yet
      {id: 'ORD-105', customer: 'C-005', who: 'Reem Bassam', channel: 'Phone', pickup: '2026-10-18', note: '', status: 'open', createdOn: '2026-10-18', by: 'Mona Hassan Ali', method: 'delivery',
        delivery: {state: 'pending', address: 'Building 12, Olaya Street', window: 'Evening, 4 to 8', attempts: []},
        lines: [{product: 'P-009', name: 'Pasta', unit: 'Pack', price: 850, ordered: 1, reserved: 1, picked: 1}]},
      // a marketplace delivery with a driver who has not started, and pickups in the evening windows
      {id: 'ORD-102', customer: '', who: 'Marketplace customer · EX-0977', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0977', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', method: 'delivery',
        delivery: {state: 'assigned', address: 'Villa 21, Al Wurud', window: '', driver: 'Sami Rashed', assignedBy: 'Huda Qasim', assignedOn: '2026-10-18', assignedAt: '10:50', attempts: []}, mk: {code: '3065', pay: 'card', fee: 500, minutes: '25-35 min', at: '10:30', phone: '0554002210'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 1, reserved: 1, picked: 1}]},
      {id: 'ORD-101', customer: '', who: 'Marketplace customer · EX-0980', channel: 'Online', pickup: '2026-10-18', note: 'Marketplace order EX-0980', status: 'open', createdOn: '2026-10-18', by: 'Marketplace', mk: {window: 'evening', code: '2629'},
        lines: [{product: 'P-009', name: 'Pasta', unit: 'Pack', price: 680, ordered: 2, reserved: 2, picked: 0}]},
      {id: 'ORD-100', customer: '', who: 'Marketplace customer · EX-1000', channel: 'Online', pickup: '2026-10-16', note: 'Marketplace order EX-1000', status: 'cancelled', createdOn: '2026-10-16', by: 'Marketplace', cancelReason: 'The customer cancelled in the shop', cancelledOn: '2026-10-16', mk: {window: 'W-5', code: '2037'},
        lines: [{product: 'P-003', name: 'Bananas', unit: 'Kilogram', price: 340, was: 425, ordered: 1, reserved: 1, picked: 0}]},
      {id: 'ORD-112', customer: 'C-001', who: 'Salma Adel', channel: 'Phone', pickup: '2026-10-16', note: '', status: 'handed', createdOn: '2026-10-14', by: 'Mona Hassan Ali', method: 'delivery', handedOn: '2026-10-16', handedBy: 'Mona Hassan Ali', recipient: 'Salma Adel', evidence: 'Code given by the customer', sale: 'S-019',
        delivery: {state: 'delivered', deliveredOn: '2026-10-16', address: 'Flat 7, King Fahd Road', window: 'Evening, 4 to 8', driver: 'Faisal Amer', attempts: []},
        lines: [{product: 'P-009', name: 'Pasta', unit: 'Pack', price: 850, ordered: 3, reserved: 3, picked: 3}, {product: 'P-010', name: 'Chocolate', unit: 'Piece', price: 900, ordered: 1, reserved: 1, picked: 1}]},
    ],
    handins: [{id: 'HND-002', driver: 'Faisal Amer', session: 'SES-024', register: 'RG-001', orders: ['ORD-104'], owed: 850, counted: 800, difference: -50, note: 'The customer paid SAR 0.50 less than the total', by: 'Mona Hassan Ali', on: '2026-10-17', at: '17:15'},
      {id: 'HND-003', driver: 'Sami Rashed', session: 'SES-024', register: 'RG-001', orders: ['ORD-103'], owed: 700, counted: 750, difference: 50, note: 'The customer did not wait for the change', by: 'Mona Hassan Ali', on: '2026-10-17', at: '16:30'},
      {id: 'HND-001', driver: 'Sami Rashed', session: 'SES-024', register: 'RG-001', orders: ['ORD-106'], owed: 1800, counted: 1800, difference: 0, note: '', by: 'Mona Hassan Ali', on: '2026-10-17', at: '19:05'}],
    handinCounts: {},
    seq: {sale: 28, receipt: 28, session: 24, ret: 5, exc: 1, cust: 6, order: 137, reg: 5, handin: 3},
    clock: 11 * 60,
  };
}
// The sample with the delivery apps' orders added.
function seedAll() { const s = seed(); return {...s, sales: [...s.sales, appSampleSale()], appOrders: appSample()}; }

export function loadSales() {
  if (!cache) { cache = read() || store.seed(); write(cache); }
  return cache;
}
export const saveSales = (s = cache) => { cache = s; write(s); return s; };
export function resetSales() { cache = store.seed(); write(cache); return cache; }
export const peekSales = () => cache || read();

// ---- money ----
export const cents = text => Math.round(parseFloat(text) * 100);
// Cents as the design system writes money: SAR 1,880.25 and −SAR 2.50.
export const money = c => (c < 0 ? '−' : '') + 'SAR ' + (Math.abs(c) / 100).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2});
export const plain = c => (c / 100).toFixed(2);
export const MONEY = /^\d{1,6}(\.\d{1,2})?$/;
export const WHOLE = /^[1-9]\d{0,3}$/;
// Every price includes VAT: at the till since 26 Nov 2026 (owner) and in the marketplace. VAT is taken out of a price, never added on top. A till line
// loses the share an approved offer takes off the units that come from a discounted batch (l.off). l.vat keeps the rate of the day it was sold.
const grossOf = l => l.qty * l.price - (l.off || 0);
export const vatRateOf = l => l.vat ?? TAX_PERCENT;
// What a line is worth before tax.
export const netOf = l => Math.round((grossOf(l) * 100) / (100 + vatRateOf(l)));
// The figure shown beside a line: what the customer pays for it.
export const lineAmountOf = grossOf;
export const taxLabelOf = lines => `VAT (${vatRateOf(lines[0] || {})}%), included in the prices`;
export const totalsOf = lines => {
  const total = lines.reduce((n, l) => n + grossOf(l), 0), subtotal = lines.reduce((n, l) => n + netOf(l), 0);
  return {subtotal, tax: total - subtotal, total};
};
export const unitsOf = lines => lines.reduce((n, l) => n + l.qty, 0);

const nextId = (s, kind, prefix, width = 3) => { s.seq[kind] += 1; return prefix + String(s.seq[kind]).padStart(width, '0'); };
export const timeNow = s => { s.clock += 2; return `${String(Math.floor(s.clock / 60)).padStart(2, '0')}:${String(s.clock % 60).padStart(2, '0')}`; };

// ---- registers and their sessions ----
export const registerOf = (s, id) => s.registers.find(r => r.id === id);
export const sessionOf = (s, id) => s.sessions.find(x => x.id === id);
export const openSessionOf = (s, register) => s.sessions.find(x => x.register === register && x.status === 'open');
export const openSessions = s => s.sessions.filter(x => x.status === 'open');
// The people who can run a register come from the Team store: active members whose role may process sales.
export const staffList = () => cashiersOf(loadTeam());
export const deviceOf = (s, id) => (s.devices || []).find(d => d.id === id);
// Registers that can open a session now: active, a device that is connected, and no session open on it.
export const openableRegisters = s => s.registers.filter(r => r.status !== 'archived' && r.device && deviceOf(s, r.device) && deviceOf(s, r.device).status !== 'offline' && !openSessionOf(s, r.id));
// Cash in the drawer: the cash portions of the sales, less the cash handed back for returns made in this session.
export const cashTaken = (s, session) => s.sales.filter(x => x.session === session.id).reduce((n, x) => n + x.payments.filter(p => p.method === 'cash').reduce((m, p) => m + p.amount, 0), 0)
  - (s.returns || []).filter(r => r.session === session.id).reduce((n, r) => n + r.cashRefund, 0)
  // Driver cash counted into this register: it should hold what the driver owed. A short or over count shows when the register is closed.
  + handinsOfSession(s, session).reduce((n, h) => n + h.owed, 0);
export const handinsOfSession = (s, session) => (s.handins || []).filter(h => h.session === session.id);
export const expectedCash = (s, session) => session.opening + cashTaken(s, session);
export const salesOfSession = (s, session) => s.sales.filter(x => x.session === session.id);

export function openSession(s, {register, opening, cashier}, by) {
  const r = registerOf(s, register);
  if (!r) return {error: 'Choose a register.'};
  if (r.status === 'archived') return {error: 'This register is archived.'};
  if (!r.device) return {error: 'This register has no device assigned.'};
  if (deviceOf(s, r.device) && deviceOf(s, r.device).status === 'offline') return {error: `The device ${r.device} is offline.`};
  if (openSessionOf(s, register)) return {error: 'A session is already open on this register.'};
  if (!MONEY.test(String(opening))) return {error: 'Enter the opening cash as an amount, such as 100.00.'};
  const session = {id: nextId(s, 'session', 'SES-'), register, openedBy: staffList().some(x => x.name === cashier) ? cashier : by.name, openedOn: TODAY_ISO, openedAt: timeNow(s), opening: cents(opening), status: 'open'};
  s.sessions.unshift(session);
  saveSales(s);
  return {session};
}

// Closing counts the cash against what the session should hold. A difference needs a reason, and an unpaid basket on the register blocks closing.
export const basketsOfSession = (s, session) => s.baskets.filter(b => b.session === session.id);
export function closeProblem(s, session, counted, reason) {
  if (basketsOfSession(s, session).length) return 'Finish or cancel the open sales on this register first.';
  if (!MONEY.test(String(counted))) return 'Enter the counted cash as an amount, such as 111.50.';
  if (cents(counted) !== expectedCash(s, session) && !String(reason || '').trim()) return 'The count differs from the expected cash. Say why.';
  return '';
}
// The cash is counted blind (plan, Q4): the count is saved first, and only then is it compared with what the session should hold. A saved count
// cannot be changed. If cash moved after it was saved, it no longer counts and the drawer is counted again.
export const savedCount = (s, session) => (session.count && session.count.expected === expectedCash(s, session) ? session.count : null);
export function saveCount(s, session, counted, by) {
  if (session.status !== 'open' || savedCount(s, session) || basketsOfSession(s, session).length || !MONEY.test(String(counted))) return null;
  session.count = {counted: cents(counted), expected: expectedCash(s, session), by: by.name, at: timeNow(s)};
  saveSales(s);
  return session.count;
}
export function closeSession(s, session, {counted, reason}, by) {
  if (session.status !== 'open' || closeProblem(s, session, counted, reason)) return false;
  const expected = expectedCash(s, session);
  Object.assign(session, {status: 'closed', closedBy: by.name, closedOn: TODAY_ISO, closedAt: timeNow(s), counted: cents(counted), expected, difference: cents(counted) - expected, reason: String(reason || '').trim()});
  // A count that differs from the expected cash waits for a manager other than the cashier.
  session.review = session.difference ? {state: 'pending'} : null;
  saveSales(s);
  return true;
}

// ---- stock: what can be sold, and which batches the units come from ----
// Sold units come from saleable batches: not in the receiving bay, with an expiry date that has not passed, not on hold.
const sellable = b => b.location !== 'Receiving bay' && b.iso !== '' && b.status !== 'Expired' && daysUntil(b.iso) >= 0 && available(b) > 0;
export const rawSaleable = (demo, product) => demo.stock.filter(b => b.productCode === product && sellable(b)).reduce((n, b) => n + available(b), 0);
// Units held for open customer orders are not sold to anyone else.
export const reservedFor = (product, s = cache || read()) => (s && s.orders ? s.orders.filter(o => o.status === 'open').reduce((n, o) => n + o.lines.filter(l => l.product === product && !l.from).reduce((m, l) => m + l.reserved, 0), 0) + heldByApps(s, product) : 0);
export const saleableUnits = (demo, product) => Math.max(0, rawSaleable(demo, product) - reservedFor(product));
export const inBasket = (basket, product) => (basket.lines.find(l => l.product === product) || {qty: 0}).qty;
// The units still to add: what is saleable less what this basket already holds.
export const leftToAdd = (demo, basket, product) => Math.max(0, saleableUnits(demo, product) - inBasket(basket, product));
// Takes the units from the batches that expire first. Returns the lots used, or null when the stock is not there.
function takeStock(demo, product, qty) {
  const batches = demo.stock.filter(b => b.productCode === product && sellable(b)).sort((a, b) => a.iso.localeCompare(b.iso));
  if (batches.reduce((n, b) => n + available(b), 0) < qty) return null;
  const lots = [];
  let need = qty;
  for (const b of batches) {
    if (need <= 0) break;
    const take = Math.min(need, available(b));
    b.onHand -= take;
    need -= take;
    lots.push({lot: b.code, qty: take, iso: b.iso, location: b.location, cost: b.cost});
  }
  return lots;
}

// The offer on a line: the units come from the batches that expire first, and each batch with an approved offer (Offers) sells at its rate off.
// Read-only: it works out what takeStock will take. Returns cents without tax.
export function offerOff(demo, product, qty, price) {
  const rates = approvedOffersOf();
  let need = qty, off = 0;
  const batches = demo.stock.filter(b => b.productCode === product && sellable(b)).sort((a, b) => a.iso.localeCompare(b.iso));
  for (const b of batches) {
    if (need <= 0) break;
    const take = Math.min(need, available(b));
    need -= take;
    const r = Number(rates[b.code]) || 0;
    if (r > 0) off += Math.round(take * price * r / 100);
  }
  return off;
}
// A line marked `priced` already carries the price the customer was shown in the marketplace, so no discount is taken off it again.
export const withOffers = (demo, lines) => lines.map(l => ({...l, off: l.priced ? 0 : offerOff(demo, l.product, l.qty, l.price)}));
// Brings the offers on a basket's lines up to date (an offer may be approved while the basket is open).
export const refreshOffers = (demo, basket) => { basket.lines.forEach(l => { l.off = l.priced ? 0 : offerOff(demo, l.product, l.qty, l.price); }); };

// ---- baskets ----
export const basketOf = (s, id) => s.baskets.find(b => b.id === id);
export function newBasket(s, register, by) {
  const session = openSessionOf(s, register);
  if (!session) return {error: 'Open the register first: a sale needs an open session.'};
  const basket = {id: nextId(s, 'sale', 'S-'), register, session: session.id, by: by.name, date: TODAY_ISO, customer: '', lines: []};
  s.baskets.unshift(basket);
  saveSales(s);
  return {basket};
}
export function addLine(s, demo, basket, product, qty) {
  if (!WHOLE.test(String(qty))) return 'Enter a whole number of units, at least 1.';
  const q = Number(qty);
  const left = leftToAdd(demo, basket, product.code);
  if (q > left) return left ? `Only ${left} more ${left === 1 ? 'unit' : 'units'} can be sold: ${saleableUnits(demo, product.code)} saleable, ${inBasket(basket, product.code)} already in this sale.` : `${product.name} has no saleable stock left for this sale.`;
  const line = basket.lines.find(l => l.product === product.code);
  if (line) line.qty += q; else basket.lines.push({product: product.code, name: product.name, unit: product.unit, qty: q, price: product.price});
  refreshOffers(demo, basket);
  saveSales(s);
  return '';
}
export function setLineQty(s, demo, basket, product, qty) {
  const line = basket.lines.find(l => l.product === product);
  if (!line) return '';
  if (!WHOLE.test(String(qty))) return 'Enter a whole number of units, at least 1.';
  if (Number(qty) > saleableUnits(demo, product)) return `Only ${saleableUnits(demo, product)} saleable.`;
  line.qty = Number(qty);
  refreshOffers(demo, basket);
  saveSales(s);
  return '';
}
export function removeLine(s, basket, product) {
  basket.lines = basket.lines.filter(l => l.product !== product);
  saveSales(s);
}
export function cancelBasket(s, basket) {
  s.baskets = s.baskets.filter(b => b.id !== basket.id);
  saveSales(s);
}

// ---- payment ----
// pay: {method: 'cash' | 'card' | 'split', tendered (cash handed over, SAR text), card (the card part of a split, SAR text)}
export function payOf(total, pay) {
  const method = pay.method || 'cash';
  const t = MONEY.test(String(pay.tendered || '')) ? cents(pay.tendered) : null;
  if (method === 'card') return {ok: total > 0, payments: [{method: 'card', amount: total}], change: 0, due: 0};
  if (method === 'split') {
    const c = MONEY.test(String(pay.card || '')) ? cents(pay.card) : null;
    if (c === null) return {ok: false, error: 'Enter the amount paid by card.'};
    if (c <= 0 || c >= total) return {ok: false, error: 'The card part must be more than zero and less than the total.'};
    const rest = total - c;
    if (t === null) return {ok: false, error: `Enter the cash handed over for the other ${money(rest)}.`, due: rest};
    if (t < rest) return {ok: false, error: `${money(rest - t)} short of the cash due.`, due: rest};
    return {ok: true, payments: [{method: 'card', amount: c}, {method: 'cash', amount: rest, tendered: t, change: t - rest}], change: t - rest, due: rest};
  }
  if (t === null) return {ok: false, error: 'Enter the cash handed over.', due: total};
  if (t < total) return {ok: false, error: `${money(total - t)} short of the total.`, due: total};
  return {ok: true, payments: [{method: 'cash', amount: total, tendered: t, change: t - total}], change: t - total, due: total};
}

// Settles a sale from a basket or a customer order: re-checks the session and the stock, takes the units from the first-expiring batches, records the payment and the sale.
// ignoreReserved: the units are the ones held for this very order.
function settle(s, demo, b, pay, by, ignoreReserved = false) {
  // A delivery paid at the door (b.door) is not sold at a register: its cash stays with the driver until a cashier counts it in.
  const session = sessionOf(s, b.session);
  if (!b.door && (!session || session.status !== 'open')) return {error: 'The register session is closed.'};
  if (!b.lines.length) return {error: 'The sale has no products.'};
  refreshOffers(demo, b);
  const t = totalsOf(b.lines);
  // A marketplace delivery's fee is added as the customer saw it: no tax is worked out on top of it.
  const fee = b.fee || 0, service = b.serviceRate ? Math.round(serviceFeeFor(t.total, 'SA', '', 100, {rate: b.serviceRate, limits: b.serviceLimits || {min: null, max: null}})) : 0, total = t.total + fee + service;
  // Loyalty points pay part (or all) of the total; the rest is paid as usual.
  const member = b.customer ? customerOf(s, b.customer) : null;
  const used = member ? Number(b.points || (pay || {}).pts || 0) : 0;
  if (used && !b.taken && (used > usableOn(member, total) || valueOf(used) <= 0)) return {error: 'Those points cannot be used on this sale.'};
  const off = used ? Math.min(valueOf(used), total) : 0, due = total - off;
  const p = due <= 0 ? {ok: true, payments: []} : b.door ? {ok: true, payments: [{...b.door, amount: due}]} : payOf(due, pay);
  if (!p.ok) return {error: p.error};
  const own = ignoreReserved && b.order ? (orderOf(s, b.order) || {lines: []}) : {lines: []};
  const has = l => (ignoreReserved ? rawSaleable(demo, l.product) - reservedFor(l.product, s) + reservedOfOrder(own, l.product) : saleableUnits(demo, l.product));
  for (const l of b.lines) if ((l.from ? warehouseUnits(demo, l.product) : has(l)) < l.qty) return {error: `${l.name}: only ${l.from ? warehouseUnits(demo, l.product) : has(l)} saleable now.`};
  const lines = b.lines.map(l => ({...l, vat: vatRateOf(l), lots: l.from ? takeFromWarehouse(demo, l.product, l.qty) : takeStock(demo, l.product, l.qty)}));
  const sale = {id: b.id, receipt: nextId(s, 'receipt', 'R-'), register: b.register, session: b.session, cashier: by.name, date: TODAY_ISO, time: timeNow(s),
    lines, ...t, total, ...(fee ? {fee} : {}), ...(service ? {service} : {}), payments: [...(off ? [{method: 'points', amount: off, points: used}] : []), ...p.payments], status: 'paid', customer: b.customer || '', ...(b.order ? {order: b.order} : {})};
  // Points are earned on what was paid with money, and not on a delivery fee.
  if (member) {
    // Points taken when a shop order was placed are not taken again; what a smaller handover does not need goes back.
    if (!b.taken) addPoints(member, 'spend', -used, sale.receipt);
    else if (valueOf(used) > off) addPoints(member, 'back', Math.round(used * (valueOf(used) - off) / valueOf(used)), sale.receipt);
    sale.pointsEarned = earnFor(due - fee - service);
    addPoints(member, 'earn', sale.pointsEarned, sale.receipt);
  }
  s.sales.unshift(sale);
  return {sale};
}
export function completeSale(s, demo, basket, pay, by) {
  const r = settle(s, demo, basket, pay, by);
  if (!r.sale) return r;
  s.baskets = s.baskets.filter(x => x.id !== basket.id);
  saveSales(s);
  saveDemo(demo);
  return r;
}
export function setBasketCustomer(s, basket, customer) {
  basket.customer = customer || '';
  saveSales(s);
}

// ---- history ----
export const saleOf = (s, id) => allSales(s).find(x => x.id === id || x.receipt === id);
// Every sale there is, newest first: the live ones, then the two earlier months (S.past; see components/sales-seed.js).
export const allSales = s => (s.past && s.past.length ? s.sales.concat(s.past) : s.sales);
export const methodOf = sale => {
  const real = sale.payments.filter(p => p.method !== 'points');
  return !real.length ? 'points' : real.some(p => p.method === 'credit') ? 'exchange' : real.length > 1 ? 'split' : real[0].method;
};
export const METHOD_LABEL = {cash: 'Cash', card: 'Card', split: 'Card and cash', cod: 'Cash to driver', exchange: 'Exchange', points: 'Loyalty points', app: 'Paid in the app'};
// Where a sale was made: the register's name, or the customer's door for a delivery a driver handed over.
export const registerNameOf = (s, id) => (id ? (registerOf(s, id) || {}).name || id : 'At the door');

// ---- customer returns: against a stored sale, within the return window, to the original payment ----
export const RETURN_DAYS = settingsRules().returnDays;
export const RETURN_REASONS = ['Changed their mind', 'Faulty or damaged', 'Wrong item', 'Expired or near expiry'];
export const CONDITIONS = [{value: 'resell', label: 'Resellable: back on the shelf'}, {value: 'damaged', label: 'Damaged: not resold'}, {value: 'expired', label: 'Expired or unsafe: not resold'}];
export const returnOf = (s, id) => (s.returns || []).find(r => r.id === id);
export const returnsOfSale = (s, sale) => (s.returns || []).filter(r => r.sale === sale.id);
export const returnedOf = (s, sale, product) => returnsOfSale(s, sale).reduce((n, r) => n + r.lines.filter(l => l.product === product).reduce((m, l) => m + l.qty, 0), 0);
// A delivery app's sale is refunded in the app, not at the store.
export const returnableOf = (s, sale, product) => sale.app ? 0 : Math.max(0, (sale.lines.find(l => l.product === product) || {qty: 0}).qty - returnedOf(s, sale, product));
export const refundedOf = (s, sale) => returnsOfSale(s, sale).reduce((n, r) => n + r.amount, 0);
export const cardPaid = sale => sale.payments.filter(p => p.method === 'card').reduce((n, p) => n + p.amount, 0);
export const cardRefunded = (s, sale) => returnsOfSale(s, sale).reduce((n, r) => n + r.cardRefund, 0);
export const unitsLeftToReturn = (s, sale) => sale.lines.reduce((n, l) => n + returnableOf(s, sale, l.product), 0);
export function saleStatus(s, sale) {
  if (!returnsOfSale(s, sale).length) return 'paid';
  return unitsLeftToReturn(s, sale) === 0 ? 'refunded' : 'partly refunded';
}
export const daysSince = sale => -daysUntil(sale.date);
export const withinWindow = sale => daysSince(sale) <= RETURN_DAYS;
// The refund for the units chosen is what was paid for them. The last units of a sale take whatever is left of what was paid, so the refunds add up to
// the sale.
export function refundFor(s, sale, lines) {
  const amount = lines.reduce((n, l) => { const x = sale.lines.find(y => y.product === l.product); return n + (x ? Math.round(l.qty * lineAmountOf(x) / x.qty) : 0); }, 0);
  const leftAfter = sale.lines.reduce((n, l) => n + returnableOf(s, sale, l.product) - (lines.find(x => x.product === l.product) || {qty: 0}).qty, 0);
  // A delivery that was made is not paid back: only the goods are.
  const rest = sale.total - (sale.fee || 0) - (sale.service || 0) - refundedOf(s, sale);
  return leftAfter === 0 ? rest : Math.min(amount, rest);
}
// Returned items give their share of Grabt's service fee back (owner, 13 Dec). The last units take what is left of it.
export const serviceGivenBack = (s, sale) => returnsOfSale(s, sale).reduce((n, r) => n + (r.service || 0), 0);
export function serviceBackFor(s, sale, amount) {
  if (!sale.service || !amount) return 0;
  const goods = sale.total - (sale.fee || 0) - sale.service, left = sale.service - serviceGivenBack(s, sale);
  return amount >= goods - refundedOf(s, sale) ? left : Math.min(left, Math.round(sale.service * amount / goods));
}
// The refund goes back to the original payment: the card part first, up to what was paid by card, the rest in cash.
export function refundSplit(s, sale, amount, service = 0) {
  const paid = sale.payments.filter(p => p.method === 'points').reduce((n, p) => n + p.amount, 0);
  const given = returnsOfSale(s, sale).reduce((n, r) => n + (r.pointsRefund || 0), 0);
  const left = sale.total - (sale.fee || 0) - (sale.service || 0) - refundedOf(s, sale);
  const points = !paid ? 0 : amount >= left ? Math.max(0, Math.min(amount, paid - given)) : Math.min(paid - given, Math.round(amount * paid / (sale.total - (sale.fee || 0) - (sale.service || 0))));
  const card = Math.min(amount - points + service, Math.max(0, cardPaid(sale) - cardRefunded(s, sale)));
  return {card, cash: amount - points - card + service, points, service};
}
// A return gives back the points that were spent on those goods, and takes back the points they earned.
function pointsOnReturn(s, sale, ret, value, pointsValue) {
  const member = sale.customer ? customerOf(s, sale.customer) : null;
  if (!member) return;
  const spent = sale.payments.filter(p => p.method === 'points');
  const spentValue = spent.reduce((n, p) => n + p.amount, 0), spentPoints = spent.reduce((n, p) => n + p.points, 0);
  const back = spentValue && pointsValue ? Math.round(spentPoints * pointsValue / spentValue) : 0;
  const undo = Math.min(sale.pointsEarned || 0, Math.round((sale.pointsEarned || 0) * value / (sale.total - (sale.fee || 0) - (sale.service || 0))));
  addPoints(member, 'back', back, ret.id);
  addPoints(member, 'undo', -undo, ret.id);
  Object.assign(ret, {...(pointsValue ? {pointsRefund: pointsValue, pointsBack: back} : {}), ...(undo ? {pointsUndone: undo} : {})});
}
// The register session that pays out the cash: the sale's register when it is open, otherwise any open one.
export const payoutSession = (s, sale) => openSessionOf(s, sale.register) || openSessions(s)[0] || null;

// lines: [{product, qty (a number), condition}]. Returns the problems found, keyed by product, plus reason and general ones.
// A refund needs the right to refund, and an amount above the limit needs the owner (Team: roles and the refund limit).
export function refundRightProblem(by, amount = 0) {
  const T = loadTeam();
  const p = permOf(T, by.name, 'sales.refund');
  if (p === 'denied') return 'Your role is not allowed to refund customers.';
  if (p === 'approval') return 'Refunds by your role need a manager to record them.';
  const m = memberByName(T, by.name);
  if (amount > T.refundLimit && !(m && m.role === 'owner')) return `Refunds above ${'SAR ' + (T.refundLimit / 100).toFixed(2)} need the owner.`;
  return '';
}
export function returnProblems(s, sale, lines, reason, by) {
  const e = lineProblems(s, sale, lines, reason);
  if (!Object.keys(e).length) {
    const chosen = lines.filter(l => l.qty > 0);
    const back = refundFor(s, sale, chosen), sp = refundSplit(s, sale, back, serviceBackFor(s, sale, back));
    if (sp.cash > 0 && !payoutSession(s, sale)) e.general = 'The cash refund needs a register. Open a register first.';
    if (by && !e.general) { const rp = refundRightProblem(by, refundFor(s, sale, chosen)); if (rp) e.general = rp; }
  }
  return e;
}
// The rules of the sale for the units coming back (a refund and an exchange share them): the window, the units left, the reason.
export function lineProblems(s, sale, lines, reason) {
  const e = {};
  if (!sale) return {general: 'Find the sale first.'};
  if (!withinWindow(sale)) return {general: `Returns are accepted within ${RETURN_DAYS} days of the sale. This sale is ${daysSince(sale)} days old.`};
  const chosen = lines.filter(l => l.qty > 0);
  for (const l of lines) {
    const left = returnableOf(s, sale, l.product);
    if (!Number.isInteger(l.qty) || l.qty < 0) e[l.product] = 'Enter a whole number of units.';
    else if (l.qty > left) e[l.product] = left ? `Only ${left} can still be returned.` : 'Every unit of this product has been returned.';
  }
  if (!chosen.length) e.general = 'Choose at least one unit to return.';
  else if (!RETURN_REASONS.includes(reason)) e.reason = 'Choose the reason for the return.';
  return e;
}
// A returned line keeps the price paid for each unit, VAT included, and the rate of the day of the sale.
function returnRow(sale, l) {
  const sold = sale.lines.find(x => x.product === l.product);
  return {product: l.product, name: sold.name, qty: l.qty, price: Math.round(lineAmountOf(sold) / sold.qty), vat: vatRateOf(sold), condition: l.condition || 'resell', back: 0};
}
export function createReturn(s, demo, sale, {lines, reason}, by, extra = {}) {
  const chosen = lines.filter(l => l.qty > 0);
  if (Object.keys(returnProblems(s, sale, lines, reason, by)).length) return {error: 'The return cannot be recorded.'};
  const amount = refundFor(s, sale, chosen);
  const sp = refundSplit(s, sale, amount, serviceBackFor(s, sale, amount));
  const session = sp.cash > 0 ? payoutSession(s, sale) : openSessionOf(s, sale.register) || openSessions(s)[0] || null;
  s.seq.ret += 1;
  const rows = chosen.map(l => returnRow(sale, l));
  restockRows(demo, sale, rows);
  const ret = {id: 'RET-' + String(s.seq.ret).padStart(3, '0'), sale: sale.id, receipt: sale.receipt, date: TODAY_ISO, time: timeNow(s), by: by.name, reason, lines: rows, amount,
    cardRefund: sp.card, cashRefund: sp.cash, ...(sp.service ? {service: sp.service} : {}), session: session ? session.id : null, register: session ? session.register : sale.register, ...extra};
  pointsOnReturn(s, sale, ret, amount, sp.points);
  s.returns.unshift(ret);
  saveSales(s);
  saveDemo(demo);
  return {ret};
}
// Resellable units go back to the batch they were sold from; the others are not put back on sale.
function restockRows(demo, sale, rows) {
  for (const row of rows) {
    if (row.condition !== 'resell') continue;
    const sold = sale.lines.find(x => x.product === row.product);
    let left = row.qty;
    for (const lot of sold.lots || []) {
      if (left <= 0) break;
      const back = Math.min(left, lot.qty);
      const line = demo.stock.find(b => b.productCode === row.product && b.code === lot.lot);
      if (line && line.iso && daysUntil(line.iso) >= 0) line.onHand += back;
      else if (!line && lot.iso && daysUntil(lot.iso) >= 0) addBatch(demo, {product: sold.name, productCode: row.product, category: '', ref: lot.lot, qty: back, iso: lot.iso, location: lot.location || 'Shelf A-01', cost: ''});
      else continue;
      row.back += back;
      left -= back;
    }
  }
}

// ---- customers: optional on a sale; the phone is the key to find a duplicate; marketing consent is recorded with its date ----
export const PHONE = /^(05\d{8}|\+9665\d{8}|9665\d{8})$/;
export const normPhone = t => { const d = String(t).replace(/[\s-]/g, ''); return d.startsWith('+966') ? '0' + d.slice(4) : d.startsWith('966') ? '0' + d.slice(3) : d; };
export const maskPhone = p => `+966 5• ••• ${String(p).slice(-4)}`;
export const customerOf = (s, id) => (s.customers || []).find(c => c.id === id);
export const duplicateOf = (s, phone, exceptId = '') => (s.customers || []).find(c => (c.phone === normPhone(phone) || (c.altPhones || []).includes(normPhone(phone))) && c.id !== exceptId);
export const salesOfCustomer = (s, c) => s.sales.filter(x => x.customer === c.id);
export const ordersOfCustomer = (s, c) => (s.orders || []).filter(o => o.customer === c.id);
// What the customer spent, less what was refunded to them.
export const spendOf = (s, c) => salesOfCustomer(s, c).reduce((n, x) => n + x.total - refundedOf(s, x) - serviceGivenBack(s, x), 0);
export const lastVisitOf = (s, c) => [c.lastVisit || '', ...salesOfCustomer(s, c).map(x => x.date)].sort().pop();
export function customerProblems(s, {name, phone}) {
  const e = {};
  if (String(name || '').trim().length < 2) e.name = 'Enter the name of the customer.';
  if (!PHONE.test(String(phone || '').replace(/[\s-]/g, ''))) e.phone = 'Enter a Saudi mobile number, such as 0551234567 or +966551234567.';
  return e;
}
export function saveCustomer(s, {id, name, phone, marketing}) {
  if (Object.keys(customerProblems(s, {name, phone})).length) return {error: 'The customer cannot be saved.'};
  let c = id ? customerOf(s, id) : null;
  if (!c) {
    s.seq.cust += 1;
    c = {id: 'C-' + String(s.seq.cust).padStart(3, '0'), createdOn: TODAY_ISO, lastVisit: '', marketing: false, consentOn: ''};
    s.customers.unshift(c);
  }
  Object.assign(c, {name: String(name).trim(), phone: normPhone(phone)});
  // The consent is recorded with the date it was given, and kept when it does not change.
  if (!!marketing !== c.marketing) { c.marketing = !!marketing; c.consentOn = marketing ? TODAY_ISO : ''; }
  saveSales(s);
  return {customer: c};
}

// ---- customer orders: units are reserved for the order (never more than are available), picked, then handed over and paid ----
export const ORDER_CHANNELS = ['Phone', 'Online', 'Walk-in'];
export const EVIDENCE = ['Order number shown', 'ID checked', 'Pickup code from the phone'];
// Delivery (owner, 25 Nov 2026): an order can be delivered to the customer's address in a time window. It is sent out with a driver, then delivered and paid, or the
// attempt fails with a reason and is rescheduled (three attempts at most) or cancelled. The reserved units stay reserved, and no stock moves, until it is delivered.
// A dispatcher may assign the driver first: the delivery is then Assigned until it leaves the store (roles plan section 9).
export const DELIVERY_WINDOWS = ['Morning, 9 to 12', 'Afternoon, 12 to 4', 'Evening, 4 to 8'];
export const DELIVERY_REASONS = ['Customer not available', 'Wrong or incomplete address', 'Customer refused the order', 'Could not reach the customer', 'Vehicle or road problem'];
export const DELIVERY_EVIDENCE = ['Signature on the driver\'s phone', 'Code given by the customer', 'Photo at the door'];
export const MAX_ATTEMPTS = 3;
export const isDelivery = o => o.method === 'delivery';
export const deliveryOf = o => (isDelivery(o) ? o.delivery : null);
export const driversOf = () => loadTeam().members.filter(m => m.status === 'active' && m.role === 'driver' && m.locations.some(l => l === 'All locations' || l === hereName())).map(m => m.name);
export const orderOf = (s, id) => (s.orders || []).find(o => o.id === id);
export const openOrders = s => (s.orders || []).filter(o => o.status === 'open');
// The open orders Sales itself works on: shop orders are handled, and counted, in Marketplace.
export const storeOrdersOpen = s => openOrders(s).filter(o => !isMarketOrder(o));
// Units that open shop orders hold, by batch: counted from the batches that expire first, which is where the hand-over takes them from.
export function shopWaitingByBatch(demo, s = loadSales()) {
  const want = {}, out = {};
  for (const o of openOrders(s).filter(isMarketOrder)) for (const l of o.lines) want[l.product] = (want[l.product] || 0) + l.reserved;
  for (const [product, n] of Object.entries(want)) {
    let rest = n;
    for (const b of demo.stock.filter(x => x.productCode === product && sellable(x)).sort((a, b) => a.iso.localeCompare(b.iso))) {
      const take = Math.min(rest, available(b));
      if (take > 0) { out[b.code] = (out[b.code] || 0) + take; rest -= take; }
    }
  }
  return out;
}
const sum = (o, k) => o.lines.reduce((n, l) => n + l[k], 0);
export const orderedOf = o => sum(o, 'ordered');
export const reservedOfOrder = (o, product) => o.lines.filter(l => !product || l.product === product).reduce((n, l) => n + l.reserved, 0);
export const pickedOf = o => sum(o, 'picked');
// The status of an order: [tone, one or two words, the detail for the order's own page].
export function orderStage(o) {
  if (o.status === 'handed') return ['success', isDelivery(o) ? 'Delivered' : isMarketOrder(o) ? 'Collected' : 'Handed over', ''];
  if (o.status === 'cancelled') return o.mk && o.mk.missed ? ['danger', 'Not collected', ''] : ['neutral', 'Cancelled', ''];
  const ordered = sum(o, 'ordered'), reserved = sum(o, 'reserved'), picked = sum(o, 'picked');
  if (isDelivery(o) && o.delivery.state === 'out') return ['neutral', 'Delivering', `With ${o.delivery.driver}`];
  if (isDelivery(o) && o.delivery.state === 'assigned') return ['neutral', 'Assigned', `${o.delivery.driver}, not started yet`];
  if (isDelivery(o) && o.delivery.state === 'failed') return ['danger', 'Delivery failed', `Attempt ${o.delivery.attempts.length} of ${MAX_ATTEMPTS}`];
  if (isDelivery(o) && isMarketOrder(o) && reserved > 0 && picked === 0) return ['warning', 'Waiting', 'Nothing picked yet'];
  if (reserved === 0) return ['warning', 'Unavailable', 'Nothing reserved'];
  if (picked === reserved && reserved === ordered) return isDelivery(o) ? ['warning', 'To send', 'Picked, ready to leave'] : ['success', 'Ready', 'Ready for pickup'];
  if (picked === reserved) return ['warning', 'Partial', `${ordered - reserved} ${ordered - reserved === 1 ? 'unit' : 'units'} unavailable`];
  return ['neutral', 'Picking', `${picked} of ${reserved} picked`];
}
export const stockLabel = o => (sum(o, 'reserved') === sum(o, 'ordered') ? `Reserved ${sum(o, 'reserved')}` : `Reserved ${sum(o, 'reserved')} of ${sum(o, 'ordered')}`);
export const readyToGo = o => o.status === 'open' && sum(o, 'picked') > 0 && sum(o, 'picked') === sum(o, 'reserved');
// A pickup is handed over once everything is picked; a delivery is confirmed once it has been sent out.
export const canHandOver = o => readyToGo(o) && (!isDelivery(o) || o.delivery.state === 'out');
export const canDispatch = o => readyToGo(o) && isDelivery(o) && o.delivery.state === 'pending';
// A delivery has left the store, or failed after leaving. Until then its picking can change and the customer may cancel.
export const hasLeft = o => isDelivery(o) && !['pending', 'assigned'].includes(o.delivery.state);
// Orders that came from the marketplace: placed in the shop, or made when a group was closed. Their line prices are the marketplace prices, VAT included.
export const isMarketOrder = o => !!o && (String(o.note || '').startsWith('Marketplace order') || !!(o.mk && o.mk.group));
// Where a sale came from: the till, a marketplace order or an order the store took. The order may name the sale without the sale naming the order.
export const SALE_SOURCE = {till: 'Till', market: 'Marketplace', order: isWarehouse() ? 'Customer order' : 'Store order', ...(isWarehouse() ? {} : {talabat: 'Talabat', hunger: 'HungerStation', jahez: 'Jahez', careem: 'Careem'})};
export const orderOfSale = (s, x) => s.orders.find(o => o.id === x.order || o.sale === x.id) || null;
export const saleSource = (s, x) => { if (x.app) return x.app; const o = orderOfSale(s, x); return !o ? (x.channel === 'market' || x.channel === 'group' ? 'market' : 'till') : isMarketOrder(o) ? 'market' : 'order'; };
export const handoverLines = o => o.lines.filter(l => l.picked > 0).map(l => ({product: l.product, name: l.name, unit: l.unit, price: l.price, qty: l.picked, ...(l.from ? {from: l.from} : {}), ...(l.was ? {was: l.was} : {}), ...(isMarketOrder(o) ? {priced: true, vat: TAX_PERCENT} : {})}));
// What a marketplace customer chose when ordering, kept on mk: how they pay, and for a delivery the fee, the phone, the promised minutes and the time the
// order came in. A Sales delivery has a window instead; a marketplace delivery gets one only when a new try is planned after a failed one.
export const MARKET_PAY = {card: 'Card', wallet: 'Wallet', cash: 'Cash'};
export const marketPayOf = o => (o.mk && MARKET_PAY[o.mk.pay] ? o.mk.pay : 'card');
export const marketPayText = o => (marketPayOf(o) === 'cash' ? (isDelivery(o) ? 'Cash at the door' : 'Cash at pickup') : `${MARKET_PAY[marketPayOf(o)]}, paid in the shop`);
export const deliveryFeeOf = o => (isDelivery(o) && o.mk ? o.mk.fee || 0 : 0);
export const deliveryFeeText = o => (deliveryFeeOf(o) ? money(deliveryFeeOf(o)) : `Free${o.mk && o.mk.feeNote ? ` ${o.mk.feeNote}` : ''}`);
// What the customer pays when an order is handed over or delivered: the goods, tax included, and the delivery fee.
export const pointsOffOf = o => (o && o.mk && o.mk.points ? valueOf(o.mk.points) : 0);
// The customer's service fee on a marketplace order (Grabt's, not the store's): a share of the goods after discounts.
export const serviceRateOf = o => (isMarketOrder(o) ? o.serviceRate ?? serviceFeeRate(o.createdOn) : 0);
export const serviceFeeOf = (demo, o) => { const total = totalsOf(withOffers(demo, handoverLines(o))).total; return Math.round(!isMarketOrder(o) ? 0 : serviceFeeFor(total, 'SA', o.createdOn, 100, {rate: o.serviceRate ?? undefined, limits: o.serviceLimits || {min: null, max: null}})); };
export const handoverTotal = (demo, o) => Math.max(0, totalsOf(withOffers(demo, handoverLines(o))).total + deliveryFeeOf(o) + serviceFeeOf(demo, o) - pointsOffOf(o));
const pointsOfOrder = o => ({customer: o.customer || o.member || '', ...(o.mk && o.mk.points ? {points: o.mk.points, taken: true} : {})});
export const deliveryDue = o => (!isDelivery(o) ? '' : o.delivery.window || (o.mk && o.mk.minutes ? `${o.mk.minutes} from ${o.mk.at}` : ''));
// A delivery is late when its promised day has passed, or today its promised minutes (or the window of a new try) are over, and it has not been delivered.
// A failed one is not late: it waits for a new time. A window's end is the hour after "to": 12, 4 (16:00) or 8 (20:00).
export function deliveryLate(s, o) {
  if (!isDelivery(o) || o.status !== 'open' || o.delivery.state === 'failed') return false;
  if (o.pickup !== TODAY_ISO) return o.pickup < TODAY_ISO;
  const end = /to (\d+)/.exec(o.delivery.window || '');
  if (end) return s.clock > (Number(end[1]) <= 8 ? Number(end[1]) + 12 : Number(end[1])) * 60;
  const at = /^(\d\d):(\d\d)$/.exec((o.mk && o.mk.at) || ''), most = /(\d+)\D*$/.exec((o.mk && o.mk.minutes) || '');
  return !!(at && most) && s.clock > Number(at[1]) * 60 + Number(at[2]) + Number(most[1]);
}
export const PICKUP_DAYS = [0, 1, 2, 3];
export const dayIso = n => { const [y, m, d] = TODAY_ISO.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };

// market: an order the shop placed. The customer has no record here (the shop holds their address and phone) and the time is promised in minutes.
export function orderProblems(s, {customer, walkin, lines, pickup, method = 'pickup', address = '', window: win = '', market = false}) {
  const e = {};
  if (!customer && String(walkin || '').trim().length < 2) e.who = 'Choose a customer, or enter the name for a walk-in.';
  if (method === 'delivery' && market) { if (!String(address).trim()) e.address = 'The order has no delivery address.'; }
  else if (method === 'delivery') {
    if (!customer) e.who = 'A delivery needs a customer record: the driver calls this number.';
    if (String(address).trim().length < 10) e.address = 'Enter the delivery address: street, district and city.';
    if (!DELIVERY_WINDOWS.includes(win)) e.window = 'Choose the delivery window.';
  }
  if (customer && !customerOf(s, customer)) e.who = 'Choose a customer from the list.';
  if (!lines.length) e.lines = 'Add at least one product.';
  if (!PICKUP_DAYS.some(n => dayIso(n) === pickup)) e.pickup = 'Choose the pickup day.';
  return e;
}
// Reserves what is available now for each line, never more than ordered: the rest is shown as unavailable and is not promised.
export function createOrder(s, demo, {customer, walkin, channel, pickup, note, lines, method = 'pickup', address = '', window: win = '', market = false}, by) {
  if (Object.keys(orderProblems(s, {customer, walkin, lines, pickup, method, address, window: win, market})).length) return {error: 'The order cannot be created.'};
  const c = customer ? customerOf(s, customer) : null;
  s.seq.order += 1;
  const order = {id: 'ORD-' + s.seq.order, customer: c ? c.id : '', who: c ? c.name : String(walkin).trim(), channel: ORDER_CHANNELS.includes(channel) ? channel : 'Phone', pickup, note: String(note || '').trim(), status: 'open', createdOn: TODAY_ISO, by: by.name, lines: [], ...(method === 'delivery' ? {method: 'delivery', delivery: {state: 'pending', address: String(address).trim(), window: win, attempts: []}} : {})};
  s.orders.unshift(order);
  for (const l of lines) {
    const qty = Number(l.qty);
    order.lines.push({product: l.product, name: l.name, unit: l.unit, price: l.price, ...(l.was ? {was: l.was} : {}), ordered: qty, reserved: Math.min(qty, saleableUnits(demo, l.product)), picked: 0});
  }
  saveSales(s);
  return {order};
}
export function setPicked(s, order, product, picked) {
  const l = order.lines.find(x => x.product === product);
  if (!l || order.status !== 'open' || hasLeft(order)) return false;      // a delivery that has left keeps its picking
  l.picked = Math.max(0, Math.min(l.reserved, picked));
  if (!readyToGo(order)) unassign(order, 'A picked unit was taken back');
  saveSales(s);
  return true;
}
export function cancelOrder(s, order, reason = '') {
  if (order.status !== 'open') return false;
  // The points used on the order go back to the customer.
  if (order.member && order.mk && order.mk.points) addPoints(customerOf(s, order.member), 'back', order.mk.points, order.id);
  order.status = 'cancelled';
  if (reason) order.cancelReason = reason;
  order.cancelledOn = TODAY_ISO;
  saveSales(s);
  return true;
}
// Hand-over: the recipient and the evidence are recorded, the picked units are sold and paid at a register, and the order is closed.
export function handoverProblem(order, {recipient, evidence}) {
  if (isDelivery(order) && readyToGo(order) && order.delivery.state !== 'out') return 'Send the order out for delivery first.';
  if (!canHandOver(order)) return 'Pick every reserved unit before the handover.';
  if (String(recipient || '').trim().length < 2) return isDelivery(order) ? 'Enter who received the order.' : 'Enter who collects the order.';
  if (!(isDelivery(order) ? DELIVERY_EVIDENCE : EVIDENCE).includes(evidence)) return 'Choose the evidence you checked.';
  return '';
}
export function handOver(s, demo, order, {recipient, evidence, pay}, by) {
  const problem = handoverProblem(order, {recipient, evidence});
  if (problem) return {error: problem};
  if (!openSessions(s).length) return {error: 'Open a register first: the handover is paid at a register.'};
  const session = openSessions(s)[0];
  const basket = {id: nextId(s, 'sale', 'S-'), register: session.register, session: session.id, ...pointsOfOrder(order), order: order.id, lines: handoverLines(order), fee: deliveryFeeOf(order), serviceRate: serviceRateOf(order)};
  const r = settle(s, demo, basket, pay, by, true);
  if (r.error) return r;
  Object.assign(order, {status: 'handed', handedOn: TODAY_ISO, handedBy: by.name, recipient: String(recipient).trim(), evidence, sale: r.sale.id});
  if (isDelivery(order)) Object.assign(order.delivery, {state: 'delivered', deliveredOn: TODAY_ISO});
  saveSales(s);
  saveDemo(demo);
  return r;
}
// A driver hands the order over at the door: the picked units are sold there. Cash at the door ('cod') is with the driver until it is counted into a
// register; an order paid in the shop ('card') has no money step. components/delivery-ops.js checks who may, and the code.
export function sellAtDoor(s, demo, order, {method, recipient, evidence}) {
  if (!order || order.status !== 'open' || !isDelivery(order) || order.delivery.state !== 'out') return {error: 'Only an order that is out for delivery can be delivered.'};
  const driver = order.delivery.driver;
  const basket = {id: nextId(s, 'sale', 'S-'), register: '', session: '', ...pointsOfOrder(order), order: order.id, lines: handoverLines(order), fee: deliveryFeeOf(order), serviceRate: serviceRateOf(order), serviceLimits: order.serviceLimits, door: method === 'cod' ? {method, driver} : {method}};
  const r = settle(s, demo, basket, {}, {name: driver}, true);
  if (r.error) return r;
  Object.assign(order, {status: 'handed', handedOn: TODAY_ISO, handedBy: driver, recipient, evidence, sale: r.sale.id});
  Object.assign(order.delivery, {state: 'delivered', deliveredOn: TODAY_ISO, deliveredAt: r.sale.time, ...(method === 'cod' ? {cash: {amount: r.sale.total, handedIn: null}} : {})});
  saveSales(s);
  saveDemo(demo);
  return r;
}
// Reserves again what has become available since the order was taken (a delivery arrived, another order was cancelled).
export function topUp(s, demo, order) {
  if (order.status !== 'open') return 0;
  let added = 0;
  for (const l of order.lines) {
    const more = Math.min(l.ordered - l.reserved, saleableUnits(demo, l.product));
    if (more > 0) { l.reserved += more; added += more; }
  }
  if (added) saveSales(s);
  return added;
}

// ---- registers and devices: add, edit, assign a device, archive; a closing difference is reviewed by a manager ----
export const REG_STATE_LABEL = {open: 'Open', ready: 'Ready', setup: 'Set up', offline: 'Offline', archived: 'Archived'};
export const registerState = (s, r) => (r.status === 'archived' ? 'archived' : !r.device ? 'setup' : (deviceOf(s, r.device) || {}).status === 'offline' ? 'offline' : openSessionOf(s, r.id) ? 'open' : 'ready');
export const registerOfDevice = (s, device, exceptId = '') => s.registers.find(r => r.device === device && r.id !== exceptId);
export const freeDevices = (s, exceptId = '') => s.devices.filter(d => !registerOfDevice(s, d.id, exceptId));
export const sessionsOfRegister = (s, r) => s.sessions.filter(x => x.register === r.id);
export const REG_NAME_MAX = 40;
export function registerProblems(s, {id, name, device}) {
  const e = {};
  const n = String(name || '').trim();
  if (n.length < 2) e.name = 'Enter a register name of at least 2 characters.';
  else if (n.length > REG_NAME_MAX) e.name = `Keep the name to ${REG_NAME_MAX} characters.`;
  else if (s.registers.some(r => r.id !== id && r.name.toLowerCase() === n.toLowerCase())) e.name = 'Another register already has this name.';
  if (device) {
    if (!deviceOf(s, device)) e.device = 'Choose a device from the list.';
    else if (registerOfDevice(s, device, id)) e.device = `${device} is already assigned to ${registerOfDevice(s, device, id).name}.`;
  }
  const rec = id ? registerOf(s, id) : null;
  if (rec && openSessionOf(s, rec.id) && (device || null) !== rec.device) e.device = 'The device cannot change while a session is open. Close the register first.';
  if (rec && rec.status === 'archived') e.name = 'An archived register cannot be edited. Restore it first.';
  return e;
}
export function saveRegister(s, {id, name, device}) {
  if (Object.keys(registerProblems(s, {id, name, device})).length) return {error: 'The register cannot be saved.'};
  let r = id ? registerOf(s, id) : null;
  if (!r) {
    s.seq.reg += 1;
    r = {id: 'RG-' + String(s.seq.reg).padStart(3, '0'), status: 'active', createdOn: TODAY_ISO};
    s.registers.push(r);
  }
  Object.assign(r, {name: String(name).trim(), device: device || null});
  saveSales(s);
  return {register: r};
}
export function archiveProblem(s, r) {
  if (r.status === 'archived') return 'This register is already archived.';
  if (openSessionOf(s, r.id)) return 'A session is open on this register. Close it first.';
  if (s.baskets.some(b => b.register === r.id)) return 'A sale is still open on this register. Finish or cancel it first.';
  return '';
}
// Archiving keeps the history, releases the device, and takes the register off Checkout.
export function archiveRegister(s, r) {
  if (archiveProblem(s, r)) return false;
  Object.assign(r, {status: 'archived', archivedOn: TODAY_ISO, device: null});
  saveSales(s);
  return true;
}
export function restoreRegister(s, r) {
  if (r.status !== 'archived') return false;
  r.status = 'active'; delete r.archivedOn;
  saveSales(s);
  return true;
}

// Cash difference review: the count and the reason are on the session; a manager who was not the cashier approves it or queries it.
export const needsReview = s => s.sessions.filter(x => x.review && (x.review.state === 'pending' || x.review.state === 'queried'));
export const REVIEW_LABEL = {pending: 'To review', queried: 'Queried', approved: 'Approved'};
export function reviewProblem(session, by, {decision, note}) {
  if (!session.review || !['pending', 'queried'].includes(session.review.state)) return 'This difference has already been approved.';
  if (by.name === session.openedBy) return 'The cashier of the session cannot review their own difference. Another manager must decide.';
  if (!can(by.name, 'sales.cashreview')) return 'Only a person whose role may review cash differences can review this.';
  if (!['approved', 'queried'].includes(decision)) return 'Choose a decision.';
  if (decision === 'queried' && String(note || '').trim().length < 3) return 'Say what is queried.';
  return '';
}
export function reviewDifference(s, session, {decision, note}, by) {
  if (reviewProblem(session, by, {decision, note})) return false;
  session.review = {state: decision, by: by.name, on: TODAY_ISO, at: timeNow(s), note: String(note || '').trim(), history: [...(session.review.history || []), {state: session.review.state}]};
  saveSales(s);
  return true;
}


// ---- exchanges: units come back and other products go out in one step. The returned units are credited at what they were sold for, the new products are
// sold at today's prices, and only the difference moves money: the customer pays it (cash, card or both) or gets it back on the original payment. ----
export const exchangeOf = (s, id) => (s.exchanges || []).find(x => x.id === id);
export const exchangesOfSale = (s, sale) => (s.exchanges || []).filter(x => x.sale === sale.id);
export const exchangeSession = (s, sale) => openSessionOf(s, sale.register) || openSessions(s)[0] || null;
// take: [{product, name, unit, price, qty}] (qty a number). The figures: the credit for the returned units, the new total, and the difference (positive: the customer pays).
export function exchangeFigures(s, sale, chosen, take, demo) {
  const credit = chosen.length ? refundFor(s, sale, chosen) : 0;
  const t = totalsOf((demo ? withOffers(demo, take) : take).filter(l => l.qty > 0));
  return {credit, newTotal: t.total, subtotal: t.subtotal, tax: t.tax, diff: t.total - credit};
}
export function exchangeProblems(s, demo, sale, {lines, reason, take, pay}, by) {
  const e = lineProblems(s, sale, lines, reason);
  const taken = take.filter(l => l.product);
  const seen = new Set();
  for (const l of taken) {
    const key = 't_' + l.product;
    if (seen.has(l.product)) { e[key] = 'This product is already on the list. Change its units instead.'; continue; }
    seen.add(l.product);
    const left = saleableUnits(demo, l.product);
    if (!Number.isInteger(l.qty) || l.qty < 1) e[key] = 'Enter a whole number of units, at least 1.';
    else if (l.qty > left) e[key] = left ? `Only ${left} saleable now.` : 'No saleable stock left.';
  }
  if (!taken.length) e.take = 'Choose the product the customer takes.';
  if (!Object.keys(e).length) {
    const chosen = lines.filter(l => l.qty > 0);
    const f = exchangeFigures(s, sale, chosen, taken, demo);
    if (!exchangeSession(s, sale)) e.general = 'An exchange needs a register. Open a register first.';
    else if (f.diff > 0) { const p = payOf(f.diff, pay || {}); if (!p.ok) e.pay = p.error; }
    else if (f.diff < 0) { const rp = refundRightProblem(by, -f.diff); if (rp) e.general = rp; }
  }
  return e;
}
export function createExchange(s, demo, sale, {lines, reason, take, pay}, by) {
  const taken = take.filter(l => l.product);
  if (Object.keys(exchangeProblems(s, demo, sale, {lines, reason, take: taken, pay}, by)).length) return {error: 'The exchange cannot be recorded.'};
  const chosen = lines.filter(l => l.qty > 0);
  const f = exchangeFigures(s, sale, chosen, taken, demo);
  const session = exchangeSession(s, sale);
  s.exchanges = s.exchanges || [];
  s.seq.exc = (s.seq.exc || 0) + 1;
  const exId = 'EXC-' + String(s.seq.exc).padStart(3, '0');
  // 1. the units coming back
  s.seq.ret += 1;
  const rows = chosen.map(l => returnRow(sale, l));
  restockRows(demo, sale, rows);
  const refund = f.diff < 0 ? -f.diff : 0;
  const sp = refundSplit(s, sale, refund);
  const ret = {id: 'RET-' + String(s.seq.ret).padStart(3, '0'), sale: sale.id, receipt: sale.receipt, date: TODAY_ISO, time: timeNow(s), by: by.name, reason, lines: rows, amount: f.credit,
    cardRefund: sp.card, cashRefund: sp.cash, session: session.id, register: session.register, exchange: exId};
  pointsOnReturn(s, sale, ret, f.credit, sp.points);
  s.returns.unshift(ret);
  // 2. the products going out, from the batches that expire first, at today's prices
  const out = taken.map(l => ({product: l.product, name: l.name, unit: l.unit, qty: l.qty, price: l.price, off: offerOff(demo, l.product, l.qty, l.price), vat: TAX_PERCENT, lots: takeStock(demo, l.product, l.qty)}));
  if (out.some(l => !l.lots)) { s.returns.shift(); s.seq.ret -= 1; s.seq.exc -= 1; return {error: 'The stock changed. Check the products and try again.'}; }
  const payments = [];
  if (Math.min(f.credit, f.newTotal) > 0) payments.push({method: 'credit', amount: Math.min(f.credit, f.newTotal)});
  if (f.diff > 0) payments.push(...payOf(f.diff, pay || {}).payments);
  const newSale = {id: nextId(s, 'sale', 'S-'), receipt: nextId(s, 'receipt', 'R-'), register: session.register, session: session.id, cashier: by.name, date: TODAY_ISO, time: timeNow(s), lines: out,
    subtotal: f.subtotal, tax: f.tax, total: f.newTotal, payments, status: 'paid', customer: sale.customer || '', exchange: exId};
  if (sale.customer && customerOf(s, sale.customer)) { newSale.pointsEarned = earnFor(f.newTotal); addPoints(customerOf(s, sale.customer), 'earn', newSale.pointsEarned, newSale.receipt); }
  s.sales.unshift(newSale);
  const ex = {id: exId, sale: sale.id, receipt: sale.receipt, newSale: newSale.id, newReceipt: newSale.receipt, ret: ret.id, date: TODAY_ISO, time: newSale.time, by: by.name, reason, returned: rows, taken: out.map(({lots, ...l}) => l),
    credit: f.credit, newTotal: f.newTotal, diff: f.diff, session: session.id, paid: f.diff > 0 ? payOf(f.diff, pay || {}).payments : [], refund: {card: sp.card, cash: sp.cash}};
  s.exchanges.unshift(ex);
  saveSales(s);
  saveDemo(demo);
  return {exchange: ex};
}


// ---- merging two records of the same person: everything of the duplicate moves to the record that is kept, and the duplicate is not listed any more ----
const nameKey = n => String(n || '').toLowerCase().replace(/[^a-z\u0600-\u06ff ]/g, '').split(/\s+/).filter(Boolean).sort().join(' ');
// Records that look like the same person: the same name in any order, or the same last seven digits of the phone.
export const possibleDuplicates = (s, c) => (s.customers || []).filter(o => o.id !== c.id && (nameKey(o.name) === nameKey(c.name) || String(o.phone).slice(-7) === String(c.phone).slice(-7)));
export const mergedInto = (s, id) => (s.merged || []).find(m => m.id === id) || null;
export function mergeProblem(s, keep, drop) {
  if (!keep || !drop) return 'Choose the customer to merge in.';
  if (keep.id === drop.id) return 'A customer cannot be merged into itself.';
  return '';
}
export const mergeEffect = (s, keep, drop) => ({sales: salesOfCustomer(s, drop).length, orders: ordersOfCustomer(s, drop).length, openOrders: ordersOfCustomer(s, drop).filter(o => o.status === 'open').length,
  marketing: keep.marketing && drop.marketing});
export function mergeCustomers(s, keepId, dropId, by) {
  const keep = customerOf(s, keepId), drop = customerOf(s, dropId);
  if (mergeProblem(s, keep, drop)) return {error: mergeProblem(s, keep, drop)};
  const fx = mergeEffect(s, keep, drop);
  for (const x of s.sales) if (x.customer === drop.id) x.customer = keep.id;
  for (const o of s.orders || []) if (o.customer === drop.id) { o.customer = keep.id; o.who = keep.name; }
  for (const b of s.baskets || []) if (b.customer === drop.id) b.customer = keep.id;
  // Marketing is kept only when both records agreed: a refusal is never overwritten.
  keep.marketing = fx.marketing;
  keep.consentOn = fx.marketing ? [keep.consentOn, drop.consentOn].sort().pop() : '';
  if (drop.phone !== keep.phone) keep.altPhones = [...new Set([...(keep.altPhones || []), drop.phone, ...(drop.altPhones || [])])];
  if ((drop.points || []).length) keep.points = [...(keep.points || []), ...drop.points];
  keep.createdOn = [keep.createdOn, drop.createdOn].filter(Boolean).sort()[0];
  keep.lastVisit = [keep.lastVisit || '', drop.lastVisit || ''].sort().pop();
  keep.mergedFrom = [...(keep.mergedFrom || []), {id: drop.id, name: drop.name, phone: drop.phone, on: TODAY_ISO, by: by.name, sales: fx.sales, orders: fx.orders}];
  s.merged = [...(s.merged || []), {id: drop.id, name: drop.name, into: keep.id, on: TODAY_ISO, by: by.name}];
  s.customers = s.customers.filter(c => c.id !== drop.id);
  saveSales(s);
  return {keep, drop, ...fx};
}


// ---- delivery steps ----
// A delivery waiting for its driver, and one that is assigned, started or failed.
// With a Grabt delivery office, marketplace deliveries are given out by Grabt (the Brain), not here.
export const withGrabt = o => isMarketOrder(o) && isDelivery(o) && (!!o.delivery.byGrabt || (grabtDrives() && o.delivery.state === 'pending'));
export const toAssignOrders = s => openOrders(s).filter(o => canDispatch(o) && !withGrabt(o));
export const onRoadOrders = s => openOrders(s).filter(o => isDelivery(o) && !o.delivery.byGrabt && ['assigned', 'out', 'failed'].includes(o.delivery.state));
// The cash a driver was given at the door and has not handed in.
export const cashWith = (s, driver) => (s.orders || []).filter(o => isDelivery(o) && o.delivery.cash && !o.delivery.cash.handedIn && o.delivery.driver === driver).reduce((n, o) => n + o.delivery.cash.amount, 0);
// The drivers of this branch today: on leave, checked in or not, the stops left, what was delivered today and the cash held.
export function driverDay(s, T = loadTeam()) {
  return driversOf().map(name => {
    const m = T.members.find(x => x.name === name), here = recordOf(T, m.id, TODAY_ISO), leave = approvedLeave(T, m.id, TODAY_ISO);
    const mine = (s.orders || []).filter(o => isDelivery(o) && o.delivery.driver === name);
    const today = leave ? 'leave' : here && here.in && !here.out ? 'in' : 'away';
    return {name, phone: m.phone, today, left: mine.filter(o => o.status === 'open' && ['assigned', 'out'].includes(o.delivery.state)).length,
      done: mine.filter(o => o.status === 'handed' && o.delivery.deliveredOn === TODAY_ISO).length, cash: cashWith(s, name)};
  });
}
export const DRIVER_TODAY = {in: ['success', 'Checked in'], away: ['danger', 'No check-in'], leave: ['danger', 'On leave']};
export function assignProblem(orders, driver, s, T = loadTeam()) {
  if (!orders.length) return 'Choose at least one order.';
  if (orders.some(o => o && withGrabt(o))) return 'Grabt delivers marketplace orders. It gives them to its own drivers.';
  if (orders.some(o => !o || !canDispatch(o))) return 'One of these orders is no longer waiting for a driver. Look at its status.';
  const d = driverDay(s, T).find(x => x.name === driver);
  if (!d) return 'Choose the driver.';
  if (d.today === 'leave') return `${driver} is on leave today and cannot take deliveries.`;
  return '';
}
export function assignDeliveries(s, orders, driver, by) {
  const p = assignProblem(orders, driver, s);
  if (p) return {error: p};
  const at = timeNow(s);
  for (const o of orders) { delete o.delivery.unassigned; Object.assign(o.delivery, {state: 'assigned', driver, assignedBy: by.name, assignedOn: TODAY_ISO, assignedAt: at}); }
  saveSales(s);
  return {orders};
}
// An assigned order that is no longer complete goes back to the dispatcher, and says why.
export function unassign(order, why) {
  if (!isDelivery(order) || order.delivery.state !== 'assigned') return false;
  order.delivery.unassigned = {driver: order.delivery.driver, why, on: TODAY_ISO};
  Object.assign(order.delivery, {state: 'pending', driver: ''});
  return true;
}
// After a failed try the goods come back to the store before anything else happens with them.
export function goodsBack(s, order, by) {
  if (!order || !isDelivery(order) || order.status !== 'open' || order.delivery.state !== 'failed') return {error: 'Only a failed delivery brings goods back.'};
  if (order.delivery.goodsBack) return {error: 'The goods are already confirmed back.'};
  order.delivery.goodsBack = {by: by.name, on: TODAY_ISO, at: timeNow(s)};
  saveSales(s);
  return {order};
}

// ---------- a delivery office's order ----------
// On a cash order the driver pays the store the customer's total less the delivery fee, which he collects and keeps (owner, 13 Dec 2026).
export const officeDue = (demo, o) => (o.mk && o.mk.pay === 'cash' ? handoverTotal(demo, o) - deliveryFeeOf(o) : 0);
// Money from the driver into the open register of the person at the counter, or back out of it (owed below zero).
function driverMoney(s, order, owed, by) {
  const session = s.sessions.find(x => x.status === 'open' && x.openedBy === by.name);
  if (!session) return {error: 'Open a register first.'};
  s.handins = s.handins || [];
  s.handins.unshift({id: 'HND-' + String(s.handins.length + 3).padStart(3, '0'), driver: order.delivery.driver, session: session.id, register: session.register, orders: [order.id], owed, counted: owed, difference: 0, note: '', by: by.name, on: TODAY_ISO, at: timeNow(s), office: true});
  return {};
}
export function handToOffice(s, order, demo, by) {
  if (!order || order.status !== 'open' || !order.delivery.byGrabt || order.delivery.state !== 'assigned') return {error: 'This order is not waiting for its driver.'};
  const paid = officeDue(demo, order);
  if (paid) { const r = driverMoney(s, order, paid, by); if (r.error) return r; }
  Object.assign(order.delivery, {state: 'out', outOn: TODAY_ISO, outAt: timeNow(s), handover: {by: by.name, on: TODAY_ISO, at: timeNow(s), paid}});
  saveSales(s);
  return {order};
}
export function officeGoodsBack(s, order, by) {
  if (!order || order.status !== 'open' || !order.delivery.byGrabt || order.delivery.state !== 'failed' || order.delivery.goodsBack) return {error: 'Only a failed delivery brings goods back.'};
  const paid = (order.delivery.handover || {}).paid || 0;
  if (paid) { const r = driverMoney(s, order, -paid, by); if (r.error) return r; }
  return goodsBack(s, order, by);
}

export function dispatchProblem(order, driver) {
  if (!isDelivery(order)) return 'Only a delivery order is sent out.';
  if (!canDispatch(order)) return order.delivery.state === 'out' ? 'This order is already out for delivery.' : 'Pick every reserved unit before sending the order out.';
  if (!driversOf().includes(driver)) return 'Choose the driver.';
  return '';
}
export function dispatchDelivery(s, order, driver, by) {
  const p = dispatchProblem(order, driver);
  if (p) return {error: p};
  Object.assign(order.delivery, {state: 'out', driver, outOn: TODAY_ISO, outAt: timeNow(s), outBy: by.name});
  saveSales(s);
  return {order};
}
export function failProblem(order, reason, note) {
  if (!isDelivery(order) || order.delivery.state !== 'out') return 'Only an order that is out for delivery can fail.';
  if (!DELIVERY_REASONS.includes(reason)) return 'Choose why the delivery failed.';
  if (reason === 'Vehicle or road problem' && String(note || '').trim().length < 3) return 'Add a note for this reason.';
  return '';
}
export function failDelivery(s, order, {reason, note}, by) {
  const p = failProblem(order, reason, note);
  if (p) return {error: p};
  delete order.delivery.goodsBack;
  order.delivery.attempts.push({n: order.delivery.attempts.length + 1, on: TODAY_ISO, at: timeNow(s), driver: order.delivery.driver, reason, note: String(note || '').trim(), by: by.name});
  order.delivery.state = 'failed';
  saveSales(s);
  return {order};
}
export function reschedProblem(order, day, win) {
  if (!isDelivery(order) || order.delivery.state !== 'failed') return 'Only a failed delivery is rescheduled.';
  if (order.delivery.attempts.length >= MAX_ATTEMPTS) return `Three attempts have failed. Cancel the order.`;
  if (!order.delivery.goodsBack) return 'Confirm in Delivery that the goods are back at the store first.';
  if (!PICKUP_DAYS.some(n => dayIso(n) === day)) return 'Choose the new delivery day.';
  if (!DELIVERY_WINDOWS.includes(win)) return 'Choose the delivery window.';
  return '';
}
export function rescheduleDelivery(s, order, {day, window: win}, by) {
  const p = reschedProblem(order, day, win);
  if (p) return {error: p};
  Object.assign(order, {pickup: day});
  Object.assign(order.delivery, {state: 'pending', window: win, driver: '', rescheduledBy: by.name});
  saveSales(s);
  return {order};
}

// ---- orders from delivery apps (owner, 12 Dec 2026, package 1): they wait for an answer, hold stock until they are answered or picked up, and become a sale ----
export const APP_WAIT = 5;   // minutes to answer before the app cancels the order
export const APP_STAGE = {waiting: ['warning', 'Waiting'], picking: ['info', 'Picking'], ready: ['success', 'Ready'], delivered: ['success', 'Delivered'], rejected: ['neutral', 'Rejected'],
  missed: ['danger', 'Not answered'], cancelled: ['neutral', 'Cancelled']};
export const appOrders = s => (isWarehouse() ? [] : s.appOrders || []);
export const appStatus = (s, o) => (o.status === 'waiting' && s.clock >= o.at + APP_WAIT ? 'missed' : o.status);
export const minutesLeft = (s, o) => Math.max(0, Math.min(APP_WAIT, o.at + APP_WAIT - s.clock));
export const appOrderOf = (s, id) => appOrders(s).find(o => o.id === id);
const holds = (s, o) => ['waiting', 'picking', 'ready'].includes(appStatus(s, o));
// The delivery app orders that still have to be packed or handed to a rider.
export const appOrdersOpen = s => appOrders(s).filter(o => ['picking', 'ready'].includes(appStatus(s, o)));
export const appTotal = o => o.lines.reduce((n, l) => n + l.price * l.qty, 0);
const heldByApps = (s, product) => appOrders(s).filter(o => holds(s, o)).reduce((n, o) => n + o.lines.filter(l => l.product === product).reduce((m, l) => m + l.qty, 0), 0);
function appMove(s, o, from, change) {
  if (!from.includes(appStatus(s, o))) return false;
  timeNow(s);
  Object.assign(o, change);
  saveSales(s);
  return true;
}
export const acceptApp = (s, o, by) => appMove(s, o, ['waiting'], {status: 'picking', by: by.name});
export const rejectApp = (s, o, why, by) => appMove(s, o, ['waiting'], {status: 'rejected', why, by: by.name});
export const readyApp = (s, o) => appMove(s, o, ['picking'], {status: 'ready'});
export const cancelApp = (s, o, why) => appMove(s, o, ['picking', 'ready'], {status: 'cancelled', why});
// The rider took it: the units leave the stock and the sale is recorded, paid in the app.
export function handApp(s, demo, o, by) {
  if (appStatus(s, o) !== 'ready') return {error: 'Mark the order ready first.'};
  const short = o.lines.find(l => rawSaleable(demo, l.product) < l.qty);
  if (short) return {error: `${short.name}: only ${rawSaleable(demo, short.product)} saleable now.`};
  const lines = o.lines.map(l => ({...l, off: 0, priced: true, vat: TAX_PERCENT, lots: takeStock(demo, l.product, l.qty)}));
  const t = totalsOf(lines);
  const sale = {id: nextId(s, 'sale', 'S-'), receipt: nextId(s, 'receipt', 'R-'), register: '', session: '', cashier: by.name, date: TODAY_ISO, time: timeNow(s), lines, ...t,
    payments: [{method: 'app', amount: t.total}], status: 'paid', customer: '', app: o.app, appOrder: o.id};
  s.sales.unshift(sale);
  Object.assign(o, {status: 'delivered', sale: sale.id});
  saveSales(s);
  saveDemo(demo);
  return {sale};
}
const appLine = (product, name, unit, price, qty) => ({product, name, unit, price, qty});
function appSample() {
  const yogurt = q => appLine('P-001', 'Fresh yogurt', 'Cup', 550, q), milk = q => appLine('P-002', 'Fresh milk', 'Bottle', 700, q), bread = q => appLine('P-004', 'White bread', 'Loaf', 400, q),
    eggs = q => appLine('P-008', 'Eggs', 'Pack', 1500, q), pasta = q => appLine('P-009', 'Pasta', 'Pack', 900, q);
  const o = (id, app, who, at, status, lines, more = {}) => ({id, app, who, at, date: '2026-10-18', status, lines, ...more});
  return [
    o('TLB-48213', 'talabat', 'Noura A.', 660, 'waiting', [yogurt(2), milk(1)]),
    o('HGR-3310', 'hunger', 'Sara M.', 657, 'waiting', [pasta(2)]),
    o('TLB-48207', 'talabat', 'Omar K.', 640, 'picking', [milk(2), bread(1)], {by: 'Layla Haddad'}),
    o('TLB-48190', 'talabat', 'Reem S.', 532, 'ready', [eggs(1), yogurt(3)], {by: 'Layla Haddad'}),
    o('HGR-3301', 'hunger', 'Fahad R.', 500, 'delivered', [pasta(1), bread(2)], {by: 'Layla Haddad', sale: 'S-APP-1'}),
    o('HGR-3304', 'hunger', 'Lina T.', 510, 'rejected', [eggs(2)], {why: 'We are too busy right now', by: 'Layla Haddad'}),
    o('JHZ-9897', 'jahez', 'Dana M.', 491, 'waiting', [yogurt(4)]),
  ];
}
// The delivered sample order as a sale, so Sales history shows where it came from.
function appSampleSale() {
  const lines = [{product: 'P-009', name: 'Pasta', unit: 'Pack', price: 900, qty: 1, off: 0, priced: true, vat: 15, lots: []}, {product: 'P-004', name: 'White bread', unit: 'Loaf', price: 400, qty: 2, off: 0, priced: true, vat: 15, lots: []}];
  return {id: 'S-APP-1', receipt: 'R-APP-1', register: '', session: '', cashier: 'Layla Haddad', date: '2026-10-17', time: '18:20', lines, ...totalsOf(lines), payments: [{method: 'app', amount: 1700}], status: 'paid', customer: '', app: 'hunger', appOrder: 'HGR-3301'}
};

// ---- picking from the central warehouse (owner, 12 Dec 2026, package 8): a delivery line can come from there, and the driver takes it to the customer ----
export const WAREHOUSE = 'WH-001';
const warehouseRow = (demo, product) => (demo.warehouse || []).find(w => w.productCode === product);
export const warehouseUnits = (demo, product) => { const w = warehouseRow(demo, product); return w ? Math.max(0, w.onHand - (w.reserved || 0)) : 0; };
function takeFromWarehouse(demo, product, qty) {
  const w = warehouseRow(demo, product);
  w.onHand -= qty;
  return [{lot: w.code, qty, iso: w.iso || '', location: 'Central warehouse', cost: w.cost || ''}];
}
// The orders of every selling branch, each with its branch (the warehouse serves them all).
export const branchOrders = s => activeBranches(loadOrg()).filter(b => b.kind !== 'Warehouse').flatMap(b => (b.id === HERE ? s.orders : peekSalesAt(b.id).orders).map(o => ({o, branch: b})));
// What the warehouse has left for this order: its stock less what other open orders, here and at the other branches, already take from it.
export const warehouseFree = (s, demo, order, product) => Math.max(0, warehouseUnits(demo, product) -
  branchOrders(s).map(x => x.o).filter(o => o.status === 'open' && o.id !== order.id).reduce((n, o) => n + o.lines.filter(l => l.from && l.product === product).reduce((m, l) => m + l.reserved, 0), 0));
// sources: {product: '' | WAREHOUSE}. A line that moves is reserved again at its new place and picked again.
export function setSources(s, demo, order, sources) {
  for (const l of order.lines) {
    const next = sources[l.product] || '';
    if ((l.from || '') === next) continue;
    l.picked = 0; l.reserved = 0;
    if (next) { l.from = next; l.reserved = Math.min(l.ordered, warehouseFree(s, demo, order, l.product)); }
    else { delete l.from; l.reserved = Math.min(l.ordered, saleableUnits(demo, l.product)); }
  }
  saveSales(s);
}
