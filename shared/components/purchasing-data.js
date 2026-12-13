// Purchasing store: the one place the Purchasing prototype keeps what the user does (suppliers and their product references with price history,
// purchase orders with several lines and their stages, receipts, supplier invoices, supplier returns, stock plans, purchasing rules). Kept in this
// browser tab (sessionStorage) like the inventory store (demo-data.js) and the catalog store (pricing-data.js), and it reads and writes both: a
// receipt puts stock in the Inventory receiving bay (with a putaway task and a hold for units on inspection hold), a return takes held units out of
// stock, and the replenishment need is worked out from Inventory stock, the units still to come and how fast the product sells. Example data only;
// the clock is the fixed 18 Oct 2026.
import {rulesOf as settingsRules} from './settings-data.js';
import {TODAY, CURRENT_USER, showDate, saveDemo, receiveIntoBay, daysUntil} from './demo-data.js';
import {placeStore} from './place.js';

const KEY = 'grabt.demo.purchasing.v5';
export const TODAY_ISO = '2026-10-18';
// The people of the example records: team members whose role may do that step (components/role-table.js).
const BUYER = 'Layla Mansour', MANAGER = 'Sara Ali', STORE = 'Layla Haddad', RETURNS = 'Amina Saleh';
export {CURRENT_USER, showDate};

let cache = null;
// Kept per place (place.js); the suppliers and the buying rules belong to the whole business.
const store = placeStore(KEY, {store: 'purchasing', make: seed, shared: ['suppliers', 'rules'], seqs: ['sup']});
const {read, write} = store;

const ref = (product, code, perCase, price) => ({product, code, perCase, price, history: [{when: '2026-09-01', price}]});
const ln = (product, cases, perCase, price, code) => ({product, cases, perCase, price, ref: code});
function seed() {
  return {
    seq: {po: 30, sup: 6, ret: 28, rec: 27},
    rules: {approvalLimit: 500, tolerance: 5, vat: 15},
    suppliers: [
      {code: 'SUP-001', name: 'Al Safi Dairy', contact: 'Khalid Al Otaibi', email: 'orders@alsafi.example', lead: 2, terms: 14, active: true,
        refs: [ref('P-001', 'ASD-YOG-12', 12, '30.00'), ref('P-002', 'ASD-MLK-12', 12, '21.60'), ref('P-007', 'ASD-CHD-05', 5, '90.00')],
        lists: [{id: 'PL-004', name: 'al-safi-november.csv', on: '2026-10-18', by: 'Sara Ali', per: 'unit', rows: [{code: '', name: 'Fresh yogurt', price: '2.50'}, {code: '', name: 'Fresh milk', price: '1.80'}, {code: '', name: 'Cheddar cheese', price: '18.00'}], applied: {on: '2026-10-18', by: 'Sara Ali', effective: '2026-10-18', bought: 3, sold: 2, what: 'both', log: [{product: 'P-001', buyingWas: '2.40', buying: '2.50'}, {product: 'P-002', buyingWas: '1.70', buying: '1.80'}, {product: 'P-007', buyingWas: '17.20', buying: '18.00'}]}},
          {id: 'PL-001', name: 'al-safi-september.csv', on: '2026-09-12', by: 'Layla Haddad', per: 'pack', rows: [{code: '', name: 'Fresh yogurt', price: '28.80'}, {code: '', name: 'Fresh milk', price: '20.40'}], applied: {on: '2026-09-12', by: 'Layla Haddad', effective: '', bought: 2, sold: 0, what: 'buying', log: [{product: 'P-001', buyingWas: '2.30', buying: '2.40'}, {product: 'P-002', buyingWas: '1.65', buying: '1.70'}]}}]},
      {code: 'SUP-002', name: 'Gulf Fresh Produce', contact: 'Huda Mansour', email: 'sales@gulffresh.example', lead: 1, terms: 7, active: true,
        refs: [ref('P-003', 'GFP-BAN-20', 20, '22.00'), ref('P-005', 'GFP-ORA-10', 10, '22.00'), ref('P-006', 'GFP-APP-10', 10, '45.00')],
        lists: [{id: 'PL-003', name: 'gulf-fresh-week-43.csv', on: '2026-10-17', by: 'Layla Mansour', per: 'unit', rows: [{code: '', name: 'Bananas', price: '1.20'}, {code: '', name: 'Oranges', price: '2.40'}, {code: '', name: 'Apples', price: '7.40'}, {code: '', name: 'Dragon fruit', price: '9.00'}, {code: '', name: 'Fresh milk', price: '1.90'}], applied: null}]},
      {code: 'SUP-003', name: 'Riyadh Bakeries', contact: 'Saad Al Qahtani', email: 'wholesale@riyadhbakeries.example', lead: 1, terms: 7, active: true,
        refs: [ref('P-004', 'RBK-BRD-20', 20, '56.00')]},
      {code: 'SUP-004', name: 'Sunrise Farms', contact: 'Maha Al Harbi', email: 'trade@sunrise.example', lead: 3, terms: 30, active: true,
        refs: [ref('P-008', 'SUN-EGG-12', 12, '108.00')]},
      {code: 'SUP-005', name: 'Najd Pantry Supply', contact: 'Fahad Al Dosari', email: 'accounts@najdpantry.example', lead: 5, terms: 30, active: true,
        refs: [ref('P-009', 'NPS-PAS-25', 25, '115.00'), ref('P-010', 'NPS-CHO-10', 10, '52.00')]},
      {code: 'SUP-006', name: 'Old Orchard Imports', contact: 'Tariq Al Mutairi', email: 'sales@oldorchard.example', lead: 7, terms: 30, active: false, refs: [ref('P-006', 'OOI-APP-10', 10, '48.00')]},
    ],
    // Ordering that was paused: one still is, one was resumed.
    pauses: [{product: 'P-007', on: '2026-10-12', by: 'Layla Haddad', resumedOn: ''}, {product: 'P-006', on: '2026-10-02', by: 'Layla Haddad', resumedOn: '2026-10-09'}],
    targets: {'P-001': 120, 'P-002': 100, 'P-003': 60, 'P-004': 40, 'P-008': 48, 'P-010': 50},
    points: {'P-001': 60, 'P-002': 50, 'P-003': 30, 'P-004': 20, 'P-008': 24, 'P-010': 25},
    daily: {'P-001': 12, 'P-002': 10, 'P-003': 15, 'P-004': 10, 'P-008': 6, 'P-010': 3},
    orders: [
      {id: 'PO-030', supplier: 'SUP-003', lines: [ln('P-004', 3, 20, '56.00', 'RBK-BRD-20')], delivery: '2026-10-24', status: 'draft', note: 'Check the weekend demand first',
        requestedBy: BUYER, requestedOn: '2026-10-18', receipts: [], invoices: [], history: [{when: '2026-10-18', by: BUYER, what: 'Started the order'}]},
      {id: 'PO-029', supplier: 'SUP-004', lines: [ln('P-008', 6, 12, '108.00', 'SUN-EGG-12')], delivery: '2026-10-26', status: 'returned', note: '', returnReason: 'Six cases is too many for the stock on hand. Order four.',
        requestedBy: BUYER, requestedOn: '2026-10-16', receipts: [], invoices: [], history: [{when: '2026-10-16', by: BUYER, what: 'Requested the order'}, {when: '2026-10-17', by: MANAGER, what: 'Returned the order for changes: Six cases is too many for the stock on hand. Order four.'}]},
      {id: 'PO-028', supplier: 'SUP-005', lines: [ln('P-010', 10, 10, '52.00', 'NPS-CHO-10')], delivery: '2026-10-28', status: 'approved', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-16', approvedBy: MANAGER, approvedOn: '2026-10-17', receipts: [], invoices: [], history: [{when: '2026-10-16', by: BUYER, what: 'Requested the order'}, {when: '2026-10-17', by: MANAGER, what: 'Approved the order'}]},
      {id: 'PO-027', supplier: 'SUP-002', lines: [ln('P-005', 10, 10, '22.00', 'GFP-ORA-10')], delivery: '2026-10-16', status: 'partial', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-12', approvedBy: STORE, approvedOn: '2026-10-12', sentOn: '2026-10-12', sentTo: 'sales@gulffresh.example', dispatchRef: 'GFP-DN-0931', dispatchedOn: '2026-10-15',
        receipts: [{id: 'REC-026', product: 'P-005', ref: 'GFP-DN-0931', counted: 60, accepted: 60, hold: 0, rejected: 0, lot: 'GFP-1015', expiry: '2026-10-24', batch: 'ORA-008', by: 'Layla Haddad', on: '2026-10-16'}], invoices: [],
        history: [{when: '2026-10-12', by: BUYER, what: 'Requested the order'}, {when: '2026-10-12', by: STORE, what: 'Approved the order'}, {when: '2026-10-15', by: BUYER, what: 'Recorded the supplier dispatch GFP-DN-0931'}, {when: '2026-10-16', by: 'Layla Haddad', what: 'Received 60 units (REC-026)'}]},
      {id: 'PO-026', supplier: 'SUP-004', lines: [ln('P-008', 4, 12, '108.00', 'SUN-EGG-12')], delivery: '2026-10-09', status: 'closed', note: '', closedReason: 'The supplier could not send the rest', closedUnits: 24, closedOn: '2026-10-12',
        requestedBy: BUYER, requestedOn: '2026-10-03', approvedBy: STORE, approvedOn: '2026-10-03', sentOn: '2026-10-03', sentTo: 'trade@sunrise.example', dispatchRef: 'SUN-DN-0442', dispatchedOn: '2026-10-08',
        receipts: [{id: 'REC-025', product: 'P-008', ref: 'SUN-DN-0442', counted: 24, accepted: 24, hold: 0, rejected: 0, lot: 'SUN-1008', expiry: '2026-10-26', batch: 'EGG-022', by: 'Layla Haddad', on: '2026-10-09'}],
        invoices: [{number: 'SUN-INV-2201', date: '2026-10-10', amount: '216.00', by: 'Layla Haddad', on: '2026-10-10'}],
        history: [{when: '2026-10-03', by: BUYER, what: 'Requested the order'}, {when: '2026-10-09', by: 'Layla Haddad', what: 'Received 24 units (REC-025)'}, {when: '2026-10-10', by: 'Layla Haddad', what: 'Recorded the supplier invoice SUN-INV-2201 for SAR 216.00'}, {when: '2026-10-12', by: 'Layla Haddad', what: 'Closed the order: The supplier could not send the rest'}]},
      {id: 'PO-025', supplier: 'SUP-004', lines: [ln('P-008', 4, 12, '108.00', 'SUN-EGG-12')], delivery: '2026-10-14', status: 'received', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-08', approvedBy: STORE, approvedOn: '2026-10-08', sentOn: '2026-10-08', sentTo: 'trade@sunrise.example', dispatchRef: 'SUN-DN-0460', dispatchedOn: '2026-10-13',
        receipts: [{id: 'REC-024', product: 'P-008', ref: 'SUN-DN-0460', counted: 48, accepted: 48, hold: 0, rejected: 0, lot: 'SUN-1014', expiry: '2026-10-28', batch: 'EGG-023', by: 'Layla Haddad', on: '2026-10-14'}],
        invoices: [{number: 'SUN-INV-2208', date: '2026-10-14', amount: '432.00', by: 'Layla Haddad', on: '2026-10-14'}],
        history: [{when: '2026-10-08', by: BUYER, what: 'Requested the order'}, {when: '2026-10-14', by: 'Layla Haddad', what: 'Received 48 units (REC-024)'}, {when: '2026-10-14', by: 'Layla Haddad', what: 'Recorded the supplier invoice SUN-INV-2208 for SAR 432.00'}]},
      {id: 'PO-018', supplier: 'SUP-001', lines: [ln('P-001', 5, 12, '30.00', 'ASD-YOG-12')], delivery: '2026-10-15', status: 'received', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-10', approvedBy: STORE, approvedOn: '2026-10-10', sentOn: '2026-10-10', sentTo: 'orders@alsafi.example', dispatchRef: 'ASD-DN-3340', dispatchedOn: '2026-10-14',
        receipts: [{id: 'REC-023', product: 'P-001', ref: 'ASD-DN-3340', counted: 60, accepted: 60, hold: 0, rejected: 0, lot: 'ASD-1015', expiry: '2026-10-23', batch: 'YOG-1023', by: 'Layla Haddad', on: '2026-10-15'}],
        invoices: [{number: 'ASD-INV-7790', date: '2026-10-16', amount: '150.00', by: 'Layla Haddad', on: '2026-10-16'}],
        history: [{when: '2026-10-10', by: BUYER, what: 'Requested the order'}, {when: '2026-10-15', by: 'Layla Haddad', what: 'Received 60 units (REC-023)'}, {when: '2026-10-16', by: 'Layla Haddad', what: 'Recorded the supplier invoice ASD-INV-7790 for SAR 150.00'}]},
      {id: 'PO-020', supplier: 'SUP-005', lines: [ln('P-010', 3, 10, '52.00', 'NPS-CHO-10')], delivery: '2026-10-06', status: 'received', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-01', approvedBy: STORE, approvedOn: '2026-10-01', sentOn: '2026-10-01', sentTo: 'accounts@najdpantry.example', dispatchRef: 'NPS-DN-0210', dispatchedOn: '2026-10-05',
        receipts: [{id: 'REC-020', product: 'P-010', ref: 'NPS-DN-0210', counted: 30, accepted: 30, hold: 0, rejected: 0, lot: 'NPS-1005', expiry: '2026-11-18', batch: 'CHO-018', by: 'Layla Haddad', on: '2026-10-06'}],
        invoices: [{number: 'NPS-INV-9041', date: '2026-10-07', amount: '168.00', by: 'Layla Haddad', on: '2026-10-07'}],
        history: [{when: '2026-10-01', by: BUYER, what: 'Requested the order'}, {when: '2026-10-06', by: 'Layla Haddad', what: 'Received 30 units (REC-020)'}, {when: '2026-10-07', by: 'Layla Haddad', what: 'Recorded the supplier invoice NPS-INV-9041 for SAR 168.00'}]},
      {id: 'PO-019', supplier: 'SUP-003', lines: [ln('P-004', 2, 20, '56.00', 'RBK-BRD-20')], delivery: '2026-10-04', status: 'received', note: '',
        requestedBy: BUYER, requestedOn: '2026-09-30', approvedBy: STORE, approvedOn: '2026-09-30', sentOn: '2026-09-30', sentTo: 'wholesale@riyadhbakeries.example', dispatchRef: 'RBK-DN-0118', dispatchedOn: '2026-10-03',
        receipts: [{id: 'REC-019', product: 'P-004', ref: 'RBK-DN-0118', counted: 40, accepted: 40, hold: 0, rejected: 0, lot: 'RBK-1004', expiry: '2026-10-08', batch: 'BRD-012', by: 'Layla Haddad', on: '2026-10-04'}],
        invoices: [{number: 'RBK-INV-3302', date: '2026-10-05', amount: '120.00', by: 'Layla Haddad', on: '2026-10-05'}],
        history: [{when: '2026-09-30', by: BUYER, what: 'Requested the order'}, {when: '2026-10-04', by: 'Layla Haddad', what: 'Received 40 units (REC-019)'}, {when: '2026-10-05', by: 'Layla Haddad', what: 'Recorded the supplier invoice RBK-INV-3302 for SAR 120.00'}]},
      {id: 'PO-024', supplier: 'SUP-001', lines: [ln('P-001', 10, 12, '30.00', 'ASD-YOG-12')], delivery: '2026-10-25', status: 'pending', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-17', receipts: [], invoices: [], history: [{when: '2026-10-17', by: BUYER, what: 'Requested the order'}]},
      {id: 'PO-023', supplier: 'SUP-001', lines: [ln('P-002', 8, 12, '21.60', 'ASD-MLK-12')], delivery: '2026-10-21', status: 'dispatched', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-14', approvedBy: STORE, approvedOn: '2026-10-15', sentOn: '2026-10-15', sentTo: 'orders@alsafi.example', dispatchRef: 'ASD-DN-3321', dispatchedOn: '2026-10-17', receipts: [], invoices: [],
        history: [{when: '2026-10-14', by: BUYER, what: 'Requested the order'}, {when: '2026-10-15', by: STORE, what: 'Approved the order'}, {when: '2026-10-15', by: STORE, what: 'Sent the order to orders@alsafi.example'}, {when: '2026-10-17', by: BUYER, what: 'Recorded the supplier dispatch ASD-DN-3321'}]},
      {id: 'PO-022', supplier: 'SUP-002', lines: [ln('P-003', 3, 20, '22.00', 'GFP-BAN-20')], delivery: '2026-10-13', status: 'received', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-10', approvedBy: STORE, approvedOn: '2026-10-10', sentOn: '2026-10-10', sentTo: 'sales@gulffresh.example', dispatchRef: 'GFP-DN-0912', dispatchedOn: '2026-10-12',
        receipts: [{id: 'REC-022', product: 'P-003', ref: 'GFP-DN-0912', counted: 60, accepted: 60, hold: 0, rejected: 0, lot: 'GFP-1012', expiry: '2026-10-21', batch: 'BAN-009', by: 'Layla Haddad', on: '2026-10-13'}],
        invoices: [{number: 'GFP-INV-5530', date: '2026-10-14', amount: '66.00', by: 'Layla Haddad', on: '2026-10-14'}],
        history: [{when: '2026-10-10', by: BUYER, what: 'Requested the order'}, {when: '2026-10-10', by: STORE, what: 'Approved the order'}, {when: '2026-10-10', by: STORE, what: 'Sent the order to sales@gulffresh.example'}, {when: '2026-10-12', by: BUYER, what: 'Recorded the supplier dispatch GFP-DN-0912'}, {when: '2026-10-13', by: 'Layla Haddad', what: 'Received 60 units (REC-022)'}, {when: '2026-10-14', by: 'Layla Haddad', what: 'Recorded the supplier invoice GFP-INV-5530 for SAR 66.00'}]},
      {id: 'PO-021', supplier: 'SUP-001', lines: [ln('P-002', 8, 12, '21.60', 'ASD-MLK-12')], delivery: '2026-10-02', status: 'received', note: '',
        requestedBy: BUYER, requestedOn: '2026-09-28', approvedBy: STORE, approvedOn: '2026-09-28', sentOn: '2026-09-28', sentTo: 'orders@alsafi.example', dispatchRef: 'ASD-DN-3102', dispatchedOn: '2026-10-01',
        receipts: [{id: 'REC-021', product: 'P-002', ref: 'ASD-DN-3102', counted: 96, accepted: 96, hold: 0, rejected: 0, lot: 'ASD-1002', expiry: '2026-10-16', batch: 'MLK-004', by: 'Layla Haddad', on: '2026-10-02'}],
        invoices: [{number: 'ASD-INV-7718', date: '2026-10-02', amount: '187.20', by: 'Layla Haddad', on: '2026-10-03'}],
        history: [{when: '2026-09-28', by: BUYER, what: 'Requested the order'}, {when: '2026-09-28', by: STORE, what: 'Approved the order'}, {when: '2026-09-28', by: STORE, what: 'Sent the order to orders@alsafi.example'}, {when: '2026-10-01', by: BUYER, what: 'Recorded the supplier dispatch ASD-DN-3102'}, {when: '2026-10-02', by: 'Layla Haddad', what: 'Received 96 units (REC-021)'}, {when: '2026-10-03', by: 'Layla Haddad', what: 'Recorded the supplier invoice ASD-INV-7718 for SAR 187.20'}]},
      // due today, one that was cancelled, and the last order from a supplier that is no longer used
      {id: 'PO-017', supplier: 'SUP-005', lines: [ln('P-009', 2, 25, '115.00', 'NPS-PAS-25')], delivery: '2026-10-18', status: 'dispatched', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-11', approvedBy: STORE, approvedOn: '2026-10-11', sentOn: '2026-10-11', sentTo: 'accounts@najdpantry.example', dispatchRef: 'NPS-DN-0233', dispatchedOn: '2026-10-16', receipts: [], invoices: [],
        history: [{when: '2026-10-11', by: BUYER, what: 'Requested the order'}, {when: '2026-10-11', by: STORE, what: 'Approved the order'}, {when: '2026-10-11', by: STORE, what: 'Sent the order to accounts@najdpantry.example'}, {when: '2026-10-16', by: BUYER, what: 'Recorded the supplier dispatch NPS-DN-0233'}]},
      // approved and sent, waiting for the supplier to send the delivery note
      {id: 'PO-014', supplier: 'SUP-005', lines: [ln('P-009', 1, 25, '115.00', 'NPS-PAS-25')], delivery: '2026-10-22', status: 'approved', note: '',
        requestedBy: BUYER, requestedOn: '2026-10-15', approvedBy: STORE, approvedOn: '2026-10-15', sentOn: '2026-10-16', sentTo: 'accounts@najdpantry.example', receipts: [], invoices: [],
        history: [{when: '2026-10-15', by: BUYER, what: 'Requested the order'}, {when: '2026-10-15', by: STORE, what: 'Approved the order'}, {when: '2026-10-16', by: STORE, what: 'Sent the order to accounts@najdpantry.example'}]},
      {id: 'PO-016', supplier: 'SUP-003', lines: [ln('P-004', 1, 20, '56.00', 'RBK-BRD-20')], delivery: '2026-09-24', status: 'cancelled', note: '',
        requestedBy: BUYER, requestedOn: '2026-09-21', receipts: [], invoices: [], history: [{when: '2026-09-21', by: BUYER, what: 'Requested the order'}, {when: '2026-09-22', by: BUYER, what: 'Cancelled the order'}]},
      {id: 'PO-015', supplier: 'SUP-006', lines: [ln('P-006', 4, 10, '48.00', 'OOI-APP-10')], delivery: '2026-09-12', status: 'received', note: '',
        requestedBy: BUYER, requestedOn: '2026-09-05', approvedBy: STORE, approvedOn: '2026-09-05', sentOn: '2026-09-05', sentTo: 'sales@oldorchard.example', dispatchRef: 'OOI-DN-0071', dispatchedOn: '2026-09-10',
        receipts: [{id: 'REC-018', product: 'P-006', ref: 'OOI-DN-0071', counted: 40, accepted: 40, hold: 0, rejected: 0, lot: 'OOI-0912', expiry: '2026-09-30', batch: '', by: 'Layla Haddad', on: '2026-09-12'}],
        invoices: [{number: 'OOI-INV-118', date: '2026-09-13', amount: '192.00', by: 'Layla Haddad', on: '2026-09-13'}],
        history: [{when: '2026-09-05', by: BUYER, what: 'Requested the order'}, {when: '2026-09-12', by: 'Layla Haddad', what: 'Received 40 units (REC-018)'}, {when: '2026-09-13', by: 'Layla Haddad', what: 'Recorded the supplier invoice OOI-INV-118 for SAR 192.00'}]},
    ],
    returns: [
      {id: 'RTN-028', hold: 'HOL-023', batch: 'APP-025', product: 'Apples', productCode: 'P-006', supplier: 'SUP-002', qty: 4, reason: 'Bruised on arrival', remedy: 'Credit', unitCost: 2.5, credit: 10, status: 'pending', requestedBy: 'Layla Haddad', requestedOn: '2026-10-17', receipts: [], history: [{when: '2026-10-17', by: 'Layla Haddad', what: 'Requested the return'}]},
      {id: 'RTN-027', hold: 'HOL-018', batch: 'EGG-022', product: 'Eggs', productCode: 'P-008', supplier: 'SUP-004', qty: 2, reason: 'Broken eggs inside', remedy: 'Credit', unitCost: 9, credit: 18, status: 'approved', requestedBy: 'Omar Khaled', requestedOn: '2026-10-16', approvedBy: RETURNS, receipts: [], history: [{when: '2026-10-16', by: 'Omar Khaled', what: 'Requested the return'}, {when: '2026-10-17', by: RETURNS, what: 'Approved the return'}]},
      {id: 'RTN-026', hold: 'HOL-017', batch: 'MIL-1019', product: 'Fresh milk', productCode: 'P-002', supplier: 'SUP-001', qty: 6, reason: 'Cartons leaking', remedy: 'Replacement', unitCost: 1.7, credit: 0, status: 'dispatched', requestedBy: 'Layla Haddad', requestedOn: '2026-10-12', approvedBy: RETURNS, dispatchRef: 'ASD-RT-0031', dispatchedOn: '2026-10-14', receipts: [], history: [{when: '2026-10-12', by: 'Layla Haddad', what: 'Requested the return'}, {when: '2026-10-13', by: RETURNS, what: 'Approved the return'}, {when: '2026-10-14', by: 'Layla Haddad', what: 'Dispatched 6 units, reference ASD-RT-0031'}]},
      {id: 'RTN-025', hold: 'HOL-016', batch: 'YOG-1001', product: 'Fresh yogurt', productCode: 'P-001', supplier: 'SUP-001', qty: 10, reason: 'Fermented taste', remedy: 'Credit', unitCost: 1.8, credit: 18, status: 'credited', requestedBy: 'Layla Haddad', requestedOn: '2026-10-08', approvedBy: RETURNS, dispatchRef: 'ASD-RT-0027', dispatchedOn: '2026-10-10', creditRef: 'CN-5508', creditAmount: 18, receipts: [], history: [{when: '2026-10-08', by: 'Layla Haddad', what: 'Requested the return'}, {when: '2026-10-09', by: RETURNS, what: 'Approved the return'}, {when: '2026-10-10', by: 'Layla Haddad', what: 'Dispatched 10 units, reference ASD-RT-0027'}, {when: '2026-10-12', by: 'Layla Haddad', what: 'Recorded credit note CN-5508 for SAR 18.00 (expected SAR 18.00)'}]},
      {id: 'RTN-023', hold: 'HOL-012', batch: 'BRD-012', product: 'White bread', productCode: 'P-004', supplier: 'SUP-003', qty: 4, reason: 'Mould on the crust', remedy: 'Credit', unitCost: 2.8, credit: 11.2, status: 'credited', requestedBy: 'Layla Haddad', requestedOn: '2026-10-05', approvedBy: RETURNS, dispatchRef: 'RBK-RT-0009', dispatchedOn: '2026-10-06', creditRef: 'RBK-CN-114', creditAmount: 11.2, receipts: [], history: [{when: '2026-10-05', by: 'Layla Haddad', what: 'Requested the return'}, {when: '2026-10-05', by: RETURNS, what: 'Approved the return'}, {when: '2026-10-06', by: 'Layla Haddad', what: 'Dispatched 4 units, reference RBK-RT-0009'}, {when: '2026-10-08', by: 'Layla Haddad', what: 'Recorded credit note RBK-CN-114 for SAR 11.20 (expected SAR 11.20)'}]},
      {id: 'RTN-022', hold: 'HOL-011', batch: 'CHO-018', product: 'Chocolate', productCode: 'P-010', supplier: 'SUP-005', qty: 5, reason: 'Wrappers marked', remedy: 'Replacement', unitCost: 5.2, credit: 0, status: 'cancelled', requestedBy: 'Omar Khaled', requestedOn: '2026-10-07', receipts: [], history: [{when: '2026-10-07', by: 'Omar Khaled', what: 'Requested the return'}, {when: '2026-10-08', by: RETURNS, what: 'Rejected the return'}]},
      {id: 'RTN-021', hold: 'HOL-010', batch: 'APP-010', product: 'Apples', productCode: 'P-006', supplier: 'SUP-006', qty: 3, reason: 'Soft fruit in the crate', remedy: 'Credit', unitCost: 4.8, credit: 14.4, status: 'credited', requestedBy: 'Layla Haddad', requestedOn: '2026-09-13', approvedBy: RETURNS, dispatchRef: 'OOI-RT-0004', dispatchedOn: '2026-09-15', creditRef: 'OOI-CN-21', creditAmount: 14.4, receipts: [], history: [{when: '2026-09-13', by: 'Layla Haddad', what: 'Requested the return'}, {when: '2026-09-13', by: RETURNS, what: 'Approved the return'}, {when: '2026-09-15', by: 'Layla Haddad', what: 'Dispatched 3 units, reference OOI-RT-0004'}, {when: '2026-09-18', by: 'Layla Haddad', what: 'Recorded credit note OOI-CN-21 for SAR 14.40 (expected SAR 14.40)'}]},
      {id: 'RTN-024', hold: 'HOL-015', batch: 'BAN-1001', product: 'Bananas', productCode: 'P-003', supplier: 'SUP-002', qty: 8, reason: 'Overripe on delivery', remedy: 'Credit', unitCost: 1.1, credit: 8.8, status: 'cancelled', requestedBy: 'Omar Khaled', requestedOn: '2026-10-05', receipts: [], history: [{when: '2026-10-05', by: 'Omar Khaled', what: 'Requested the return'}, {when: '2026-10-06', by: RETURNS, what: 'Rejected the return'}]},
    ],
  };
}

export function loadPurchasing() {
  if (!cache) { cache = read() || store.seed(); write(cache); }
  return cache;
}
export const savePurchasing = (s = cache) => { cache = s; write(s); return s; };
export function resetPurchasing() { cache = store.seed(); write(cache); return cache; }
export const peekPurchasing = () => cache || read();

// ---- who is signed in. A step another person must do is offered through components/deciders.js ----
export const actorOf = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});

export const money = n => `${Number(n) < 0 ? '−' : ''}SAR ${Math.abs(Number(n)).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}`;
export const MONEY = /^\d{1,6}(\.\d{1,2})?$/;
export const WHOLE = /^[1-9]\d{0,5}$/;
export const PERCENT = /^\d{1,2}(\.\d)?$/;
const addDaysIso = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export {addDaysIso};

// ---- purchasing rules: the approval limit, the over-receipt tolerance and the VAT rate ----
export const rulesOf = s => ({approvalLimit: 500, tolerance: 5, ...(s.rules || {}), vat: settingsRules().vat});
export function saveRules(s, {approvalLimit, tolerance, vat}) {
  s.rules = {approvalLimit: Number(approvalLimit), tolerance: Number(tolerance), vat: Number(vat)};
  savePurchasing(s);
  return s.rules;
}

// ---- suppliers ----
export const supplierOf = (s, code) => s.suppliers.find(x => x.code === code);
export const activeSuppliers = s => s.suppliers.filter(x => x.active);
export const refOf = (sup, product) => (sup ? sup.refs.find(r => r.product === product) : null);
export const suppliersFor = (s, product) => activeSuppliers(s).filter(x => refOf(x, product));
// The names of the active suppliers that have a product reference for this product (the product page and the bulk price scope read this).
export const supplierNamesOf = (s, product) => suppliersFor(s, product).map(x => x.name);
export const OPEN = ['pending', 'returned', 'approved', 'dispatched', 'partial'];
export const openOrdersOf = (s, supplierCode) => s.orders.filter(o => o.supplier === supplierCode && OPEN.includes(o.status));
export const nextSupplierCode = s => 'SUP-' + String(Math.max(0, ...s.suppliers.map(x => parseInt(x.code.slice(4), 10) || 0), s.seq.sup) + 1).padStart(3, '0');

export function saveSupplier(s, {code, name, contact, email, lead, terms}, isNew) {
  if (isNew) {
    s.suppliers = [...s.suppliers, {code, name, contact, email, lead: Number(lead), terms: Number(terms), active: true, refs: []}];
    s.seq.sup = Math.max(s.seq.sup, parseInt(code.slice(4), 10) || 0);
  } else {
    Object.assign(supplierOf(s, code), {name, contact, email, lead: Number(lead), terms: Number(terms)});
  }
  savePurchasing(s);
  return supplierOf(s, code);
}
export function setSupplierActive(s, code, active) {
  const sup = supplierOf(s, code);
  if (!sup || (!active && openOrdersOf(s, code).length)) return false;
  sup.active = active;
  savePurchasing(s);
  return true;
}
// The price history keeps every pack price the supplier has had for the product, newest last.
export function saveRef(s, supplierCode, {product, code, perCase, price}) {
  const sup = supplierOf(s, supplierCode);
  const at = sup.refs.findIndex(x => x.product === product);
  const old = at >= 0 ? sup.refs[at] : null;
  const r = {product, code, perCase: Number(perCase), price: Number(price).toFixed(2), history: old && old.history ? [...old.history] : []};
  if (!old || !r.history.length || r.history[r.history.length - 1].price !== r.price) r.history.push({when: TODAY_ISO, price: r.price});
  if (at >= 0) sup.refs[at] = r; else sup.refs.push(r);
  savePurchasing(s);
  return r;
}

// ---- orders (several lines, one supplier) ----
export const lineUnits = l => l.cases * l.perCase;
export const lineValue = l => l.cases * Number(l.price);
export const unitsOf = o => o.lines.reduce((n, l) => n + lineUnits(l), 0);
export const valueOf = o => o.lines.reduce((n, l) => n + lineValue(l), 0);
export const vatOf = (s, o) => valueOf(o) * rulesOf(s).vat / 100;
export const totalOf = (s, o) => valueOf(o) + vatOf(s, o);
export const packsOf = o => o.lines.reduce((n, l) => n + l.cases, 0);
export const receivedOf = o => o.receipts.reduce((n, r) => n + r.counted, 0);
export const receivedOfLine = (o, l) => o.receipts.filter(r => r.product === l.product).reduce((n, r) => n + r.counted, 0);
export const outstandingOfLine = (o, l) => Math.max(0, lineUnits(l) - receivedOfLine(o, l));
export const outstandingOf = o => o.lines.reduce((n, l) => n + outstandingOfLine(o, l), 0);
export const lineOf = (o, product) => o.lines.find(l => l.product === product);
export const orderOf = (s, id) => s.orders.find(o => o.id === id);
export const STAGE = {
  draft: ['neutral', 'Draft'], pending: ['warning', 'To approve'], returned: ['neutral', 'Returned'], approved: ['info', 'Approved'],
  dispatched: ['info', 'Dispatched'], partial: ['warning', 'Partly received'], received: ['success', 'Received'], closed: ['neutral', 'Closed short'], cancelled: ['neutral', 'Cancelled'],
};
// Why units were held or rejected at the door (chosen at receipt, carried to the hold and to the return).
export const RECEIPT_REASONS = ['Damaged packaging', 'Temperature out of range', 'Wrong product', 'Short shelf life', 'Quality below standard', 'Other'];
export const canClose = o => o.status === 'partial' && outstandingOf(o) > 0;
export const canBuyAgain = (s, o) => {
  const sup = supplierOf(s, o.supplier);
  return ['received', 'closed', 'cancelled'].includes(o.status) && !!sup && sup.active && o.lines.some(l => refOf(sup, l.product));
};
export const nextOrderId = s => 'PO-' + String(Math.max(...s.orders.map(o => parseInt(o.id.slice(3), 10) || 0), s.seq.po) + 1).padStart(3, '0');
const log = (o, by, what) => o.history.push({when: TODAY_ISO, by, what});

const buildLines = (s, supplier, lines) => lines.map(l => { const r = refOf(supplierOf(s, supplier), l.product); return {product: l.product, cases: Number(l.cases), perCase: r.perCase, price: r.price, ref: r.code}; });
// An order under the approval limit is approved when it is sent; 0 means every order needs a different person to approve it.
export const autoApproves = (s, o) => { const lim = rulesOf(s).approvalLimit; return lim > 0 && valueOf(o) <= lim; };
function submitOrder(s, o, by, verb) {
  if (autoApproves(s, o)) {
    Object.assign(o, {status: 'approved', approvedBy: 'Approved automatically', approvedOn: TODAY_ISO});
    log(o, by.name, `${verb} and approved it automatically: ${money(valueOf(o))} is within the approval limit of ${money(rulesOf(s).approvalLimit)}`);
  } else { o.status = 'pending'; log(o, by.name, verb); }
}

export function createOrder(s, {supplier, lines, delivery, note = ''}, by, {draft = false} = {}) {
  const o = {id: nextOrderId(s), supplier, lines: buildLines(s, supplier, lines), delivery, status: 'draft', note, requestedBy: by.name, requestedOn: TODAY_ISO, receipts: [], invoices: [], history: []};
  s.orders = [o, ...s.orders];
  s.seq.po = Math.max(s.seq.po, parseInt(o.id.slice(3), 10));
  if (draft) log(o, by.name, 'Saved the order as a draft'); else submitOrder(s, o, by, 'Requested the order');
  savePurchasing(s);
  return o;
}
// Edit a draft, a returned order or one's own pending order; asDraft keeps it a draft, otherwise it is submitted.
export function reviseOrder(s, o, {lines, delivery, note = ''}, by, {asDraft = false} = {}) {
  const was = o.status;
  Object.assign(o, {lines: buildLines(s, o.supplier, lines), delivery, note});
  delete o.returnReason;
  if (asDraft) { o.status = 'draft'; log(o, by.name, 'Saved the draft'); }
  else submitOrder(s, o, by, was === 'draft' ? 'Requested the order' : was === 'returned' ? 'Revised the order and sent it again' : 'Changed the order');
  savePurchasing(s);
}
export function deleteDraft(s, o) {
  if (o.status !== 'draft') return false;
  s.orders = s.orders.filter(x => x !== o);
  savePurchasing(s);
  return true;
}
export function decideOrder(s, o, decision, by, reason = '') {
  if (decision === 'approve') { Object.assign(o, {status: 'approved', approvedBy: by.name, approvedOn: TODAY_ISO}); log(o, by.name, 'Approved the order'); }
  else { Object.assign(o, {status: 'returned', returnReason: reason}); log(o, by.name, `Returned the order for changes: ${reason}`); }
  savePurchasing(s);
}
export function cancelOrder(s, o, by) {
  o.status = 'cancelled';
  log(o, by.name, 'Cancelled the order');
  savePurchasing(s);
}
// Sending the order tells the supplier (an email to the supplier's contact address); only an approved order that has not been sent.
export const canSend = o => o.status === 'approved' && !o.sentOn;
export function sendOrder(s, o, by) {
  const sup = supplierOf(s, o.supplier);
  Object.assign(o, {sentOn: TODAY_ISO, sentTo: sup.email});
  log(o, by.name, `Sent the order to ${sup.email}`);
  savePurchasing(s);
}
export const canDispatch = o => o.status === 'approved' && !!o.sentOn;
export function closeOrder(s, o, reason, by) {
  const left = outstandingOf(o);
  Object.assign(o, {status: 'closed', closedReason: reason, closedUnits: left, closedOn: TODAY_ISO});
  log(o, by.name, `Closed the order short, ${left} ${left === 1 ? 'unit' : 'units'} will not be delivered: ${reason}`);
  savePurchasing(s);
}
export function dispatchOrder(s, o, dispatchRef, by) {
  Object.assign(o, {status: 'dispatched', dispatchRef, dispatchedOn: TODAY_ISO});
  log(o, by.name, `Recorded the supplier dispatch ${dispatchRef}`);
  savePurchasing(s);
}
// An open order whose line price differs from the supplier's price today (the supplier raised or lowered it after the order).
export function priceChanges(s, o) {
  if (!['approved', 'dispatched', 'partial'].includes(o.status)) return [];
  const sup = supplierOf(s, o.supplier);
  return o.lines.map(l => ({product: l.product, ordered: l.price, now: (refOf(sup, l.product) || {}).price})).filter(c => c.now && Number(c.now) !== Number(c.ordered));
}

// ---- supplier invoices: recorded against an order and compared with what was ordered and received (three-way match) ----
export const unitPrice = l => Number(l.price) / l.perCase;
// What the supplier may charge today: units received that were not rejected, at the order price.
export const payableOf = o => o.receipts.reduce((n, r) => { const l = lineOf(o, r.product); return n + (l ? (r.counted - r.rejected) * unitPrice(l) : 0); }, 0);
export const invoicedOf = o => (o.invoices || []).reduce((n, i) => n + Number(i.amount), 0);
export const canInvoice = o => ['partial', 'received', 'closed'].includes(o.status) && o.receipts.length > 0;
export function matchOf(o) {
  const payable = payableOf(o), invoiced = invoicedOf(o), diff = Math.round((invoiced - payable) * 100) / 100;
  return {ordered: valueOf(o), received: payable, invoiced, diff, status: !(o.invoices || []).length ? 'none' : diff === 0 ? 'match' : diff > 0 ? 'over' : 'under'};
}
export const invoiceUsed = (s, supplierCode, number, except) => s.orders.filter(o => o.supplier === supplierCode).flatMap(o => o.invoices || []).find(i => i !== except && i.number.toLowerCase() === number.trim().toLowerCase());
export const dueOf = (s, o, inv) => addDaysIso(inv.date, (supplierOf(s, o.supplier) || {terms: 0}).terms);
export function addInvoice(s, o, {number, date, amount}, by) {
  o.invoices = [...(o.invoices || []), {number: number.trim(), date, amount: Number(amount).toFixed(2), by: by.name, on: TODAY_ISO}];
  log(o, by.name, `Recorded the supplier invoice ${number.trim()} for ${money(amount)}`);
  savePurchasing(s);
}

// ---- receiving: the receipt is saved here and the stock lands in Inventory ----
export const canReceive = o => ['approved', 'dispatched', 'partial'].includes(o.status);
const prefixOf = name => name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
export function nextBatchCode(demo, name) {
  const prefix = prefixOf(name);
  const used = [...demo.stock, ...(demo.warehouse || [])].map(b => b.code).filter(c => c.startsWith(prefix + '-')).map(c => parseInt(c.slice(4), 10) || 0);
  return prefix + '-' + String(Math.max(0, ...used) + 1).padStart(3, '0');
}
// The most a delivery may count over the outstanding units: the tolerance (percent of the line) set in the purchasing rules.
export const toleranceOf = (s, l) => Math.floor(lineUnits(l) * rulesOf(s).tolerance / 100);
export function receiveDelivery(s, demo, o, product, {ref, counted, lot, expiry, accepted, hold, rejected, holdReason = '', rejectReason = '', note = ''}, by) {
  s.seq.rec += 1;
  const id = 'REC-' + String(s.seq.rec).padStart(3, '0');
  const rec = {id, product: product.code, ref, counted, accepted, hold, rejected, lot, expiry, by: by.name, on: TODAY_ISO};
  if (note.trim()) rec.note = note.trim();
  if (hold > 0) rec.holdReason = holdReason;
  if (rejected > 0) rec.rejectReason = rejectReason;
  const units = accepted + hold;
  const line = lineOf(o, product.code);
  if (units > 0) {
    const code = nextBatchCode(demo, product.name);
    const cost = unitPrice(line).toFixed(2);
    const task = receiveIntoBay(demo, {product: product.name, productCode: product.code, category: product.category, code, qty: units, iso: expiry, cost});
    rec.batch = code;
    if (hold > 0) {
      const stockLine = demo.stock.find(b => b.code === code && b.location === 'Receiving bay');
      stockLine.held = (stockLine.held || 0) + hold;
      demo.seq.hold += 1;
      const h = {id: 'HOL-' + String(demo.seq.hold).padStart(3, '0'), product: product.name, batch: code, location: 'Receiving bay', qty: hold, reason: holdReason ? `Inspection hold at receipt: ${holdReason}` : 'Inspection hold at receipt', cause: holdReason,
        evidence: `Receipt ${id} for ${o.id}`, by: by.name, date: TODAY.label, status: 'active'};
      demo.holds = [h, ...demo.holds];
      rec.hold_id = h.id;
      task.qty -= hold;
      if (task.qty <= 0) demo.tasks = demo.tasks.filter(t => t !== task);
    }
    rec.task = accepted > 0 ? task.id : '';
    saveDemo(demo);
  }
  o.receipts.push(rec);
  const done = o.lines.every(l => outstandingOfLine(o, l) === 0);
  if (o.ret) { if (done) { o.ret.status = 'credited'; } }
  else o.status = done ? 'received' : 'partial';
  log(o, by.name, `Received ${counted} ${counted === 1 ? 'unit' : 'units'} (${id})`);
  savePurchasing(s);
  return rec;
}

// ---- replenishment: the need comes from Inventory stock, the stock plan, the orders on their way and how fast the product sells ----
export const targetOf = (s, product) => (s.targets || {})[product] || 0;
export const pointOf = (s, product) => (s.points || {})[product] || 0;
export const dailyOf = (s, product) => (s.daily || {})[product] || 0;
export const saleableOf = (demo, product) => demo.stock.filter(b => b.productCode === product && b.location !== 'Receiving bay' && b.iso !== '' && b.status !== 'Expired')
  .reduce((n, b) => n + Math.max(0, b.onHand - (b.held || 0)), 0);
export const inReceivingOf = (demo, product) => demo.stock.filter(b => b.productCode === product && b.location === 'Receiving bay').reduce((n, b) => n + Math.max(0, b.onHand - (b.held || 0)), 0);
export const inboundOf = (s, product) => s.orders.filter(o => ['approved', 'dispatched', 'partial'].includes(o.status))
  .reduce((n, o) => n + o.lines.filter(l => l.product === product).reduce((m, l) => m + outstandingOfLine(o, l), 0), 0);
// Stock that can still be sold before it expires, taking the batches in expiry order (first expiring, first sold) at the daily sales rate.
// Units that would pass their expiry date unsold do not count towards cover (the waste Grabt works to avoid).
export function sellableBeforeExpiry(demo, product, daily) {
  const lines = demo.stock.filter(b => b.productCode === product && b.location !== 'Receiving bay' && b.iso && b.status !== 'Expired').sort((a, b) => a.iso.localeCompare(b.iso));
  let used = 0, usable = 0, atRisk = 0;
  for (const b of lines) {
    const avail = Math.max(0, b.onHand - (b.held || 0));
    if (!daily) { usable += avail; continue; }
    const sellable = Math.min(avail, Math.max(0, Math.floor((daysUntil(b.iso) - used) * daily)));
    usable += sellable; atRisk += avail - sellable; used += sellable / daily;
  }
  return {usable, atRisk};
}
export function needOf(s, demo, product) {
  const target = targetOf(s, product), point = pointOf(s, product), daily = dailyOf(s, product);
  const saleable = saleableOf(demo, product), receiving = inReceivingOf(demo, product), inbound = inboundOf(s, product);
  const {usable, atRisk} = sellableBeforeExpiry(demo, product, daily);
  const projected = usable + receiving + inbound;
  // Order up to the target when the stock plus what is coming has fallen to the reorder point (no point set: whenever it is under the target).
  const paused = (s.pauses || []).some(p => p.product === product && !p.resumedOn);
  const net = !paused && target > 0 && (point > 0 ? projected <= point : projected < target) ? Math.max(0, target - projected) : 0;
  return {paused, target, point, daily, saleable, usable, atRisk, receiving, inbound, projected, net, cover: daily > 0 ? Math.floor(projected / daily) : null};
}
// The open work behind each Purchasing tab (the numbers beside the tabs): orders to approve or finish, deliveries expected, products to order, returns not closed.
export function purchasingCounts(s, demo) {
  if (!s) return {};
  const codes = new Set(s.suppliers.filter(x => x.active).flatMap(x => x.refs.map(r => r.product)));
  const toOrder = demo ? [...codes].filter(c => needOf(s, demo, c).net > 0 && !draftOf(s, c)).length : 0;
  return {
    orders: s.orders.filter(o => o.status === 'pending' || o.status === 'draft').length,
    deliveries: s.orders.filter(canReceive).length + s.returns.filter(r => r.status === 'dispatched' && isReplacement(r)).length,
    replenishment: toOrder,
    returns: s.returns.filter(r => ['pending', 'approved', 'dispatched'].includes(r.status)).length,
  };
}
export function setPlan(s, product, {target, point, daily}) {
  s.targets = {...(s.targets || {}), [product]: Number(target)};
  s.points = {...(s.points || {}), [product]: Number(point)};
  s.daily = {...(s.daily || {}), [product]: Number(daily)};
  savePurchasing(s);
}
export const setTarget = (s, product, units) => { s.targets = {...(s.targets || {}), [product]: Number(units)}; savePurchasing(s); };
export const draftOf = (s, product) => s.orders.find(o => o.status === 'draft' && o.lines.some(l => l.product === product));
// Drafts for several products at once: one draft order per supplier, with a line for every product that needs stock.
export function createDraftOrders(s, plans, by) {
  const made = [];
  for (const p of plans) {
    const sup = supplierOf(s, p.supplier);
    made.push(createOrder(s, {supplier: p.supplier, lines: p.lines, delivery: addDaysIso(TODAY_ISO, sup.lead), note: ''}, by, {draft: true}));
  }
  return made;
}

// ---- supplier performance: worked out from the orders, receipts and returns already stored (nothing is typed in) ----
const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
const pct = (n, d) => (d > 0 ? Math.round((n / d) * 100) : null);
export function supplierPerformance(s, code) {
  const placed = s.orders.filter(o => o.supplier === code && ['approved', 'dispatched', 'partial', 'received', 'closed'].includes(o.status));
  // On time: the first receipt on or before the expected date; an order still waiting after its date counts as late.
  const judged = placed.filter(o => o.receipts.length || (['approved', 'dispatched'].includes(o.status) && o.delivery < TODAY_ISO));
  const onTime = judged.filter(o => o.receipts.length && o.receipts[0].on <= o.delivery).length;
  // Fill rate: units counted against units ordered, on finished orders only (received, or closed short).
  const finished = placed.filter(o => ['received', 'closed'].includes(o.status));
  const ordered = finished.reduce((n, o) => n + unitsOf(o), 0), delivered = finished.reduce((n, o) => n + receivedOf(o), 0);
  const recs = s.orders.filter(o => o.supplier === code).flatMap(o => o.receipts);
  const counted = recs.reduce((n, r) => n + r.counted, 0), accepted = recs.reduce((n, r) => n + r.accepted, 0);
  const hold = recs.reduce((n, r) => n + r.hold, 0), rejected = recs.reduce((n, r) => n + r.rejected, 0);
  const leads = placed.filter(o => o.receipts.length && o.approvedOn).map(o => dayDiff(o.approvedOn, o.receipts[0].on));
  const rets = s.returns.filter(r => r.supplier === code && r.status !== 'cancelled');
  const credited = rets.filter(r => r.creditRef);
  const invoiced = s.orders.filter(o => o.supplier === code && (o.invoices || []).length);
  return {placed: placed.length, judged: judged.length, onTime, late: judged.length - onTime, onTimeRate: pct(onTime, judged.length),
    ordered, delivered, fillRate: pct(delivered, ordered), counted, accepted, hold, rejected, acceptedRate: pct(accepted, counted), holdRate: pct(hold, counted), rejectRate: pct(rejected, counted),
    avgLead: leads.length ? Math.round((leads.reduce((a, b) => a + b, 0) / leads.length) * 10) / 10 : null, returns: rets.length, returnedUnits: rets.reduce((n, r) => n + r.qty, 0),
    credited: credited.reduce((n, r) => n + r.creditAmount, 0), creditExpected: credited.reduce((n, r) => n + r.credit, 0), creditCount: credited.length,
    invoices: invoiced.length, invoiceMatches: invoiced.filter(o => matchOf(o).status === 'match').length};
}

// ---- supplier returns: held units go back to the supplier; a dispatch takes them out of stock ----
export const RETURN_STAGE = {
  pending: ['warning', 'To approve'], approved: ['info', 'Approved'], dispatched: ['info', 'Credit due'],
  credited: ['success', 'Credit recorded'], cancelled: ['neutral', 'Cancelled'],
};
// A return asks for a credit or for a replacement. A replacement has no credit amount; it is closed when the replacement units are received (a receipt).
export const isReplacement = r => r.remedy === 'Replacement';
export const returnStageOf = r => isReplacement(r) && r.status === 'dispatched' ? ['info', 'Replacement due'] : isReplacement(r) && r.status === 'credited' ? ['success', 'Replacement received'] : RETURN_STAGE[r.status];
export const returnOf = (s, id) => s.returns.find(r => r.id === id);
// The replacement a supplier sends back is received like a delivery: this stands in for the order, so the same receipt screens count and inspect it.
export function returnHost(r) {
  r.receipts = r.receipts || [];
  return {id: r.id, ret: r, isReturn: true, supplier: r.supplier, status: 'dispatched', delivery: r.dispatchedOn || TODAY_ISO, lines: [{product: r.productCode, cases: r.qty, perCase: 1, price: Number(r.unitCost || 0).toFixed(2), ref: r.batch}], receipts: r.receipts, history: r.history, invoices: []};
}
const committed = (s, holdId) => s.returns.filter(r => r.hold === holdId && ['pending', 'approved'].includes(r.status)).reduce((n, r) => n + r.qty, 0);
export const eligibleOf = (s, h) => Math.max(0, h.qty - committed(s, h.id));
export function supplierForBatch(s, demo, h) {
  const fromReceipt = s.orders.find(o => o.receipts.some(r => r.batch === h.batch));
  if (fromReceipt) return supplierOf(s, fromReceipt.supplier);
  const line = demo.stock.find(b => b.code === h.batch);
  return line ? suppliersFor(s, line.productCode)[0] || null : null;
}
export const holdLine = (demo, h) => demo.stock.find(b => b.code === h.batch && b.location === h.location) || demo.stock.find(b => b.code === h.batch);
export const heldHolds = (s, demo) => demo.holds.filter(h => h.status === 'active' && eligibleOf(s, h) > 0);
export const nextReturnId = s => 'RTN-' + String(Math.max(...s.returns.map(r => parseInt(r.id.slice(4), 10) || 0), s.seq.ret) + 1).padStart(3, '0');
export function requestReturn(s, demo, h, {qty, reason, remedy}, by) {
  const line = holdLine(demo, h);
  const sup = supplierForBatch(s, demo, h);
  const unit = line && line.cost ? Number(line.cost) : 0;
  const r = {id: nextReturnId(s), hold: h.id, batch: h.batch, product: h.product, productCode: line ? line.productCode : '', supplier: sup ? sup.code : '', qty: Number(qty), reason, remedy,
    unitCost: unit, credit: remedy === 'Replacement' ? 0 : Number(qty) * unit, status: 'pending', requestedBy: by.name, requestedOn: TODAY_ISO, receipts: [], history: [{when: TODAY_ISO, by: by.name, what: 'Requested the return'}]};
  s.returns = [r, ...s.returns];
  s.seq.ret = Math.max(s.seq.ret, parseInt(r.id.slice(4), 10));
  savePurchasing(s);
  return r;
}
export function decideReturn(s, r, decision, by) {
  if (decision === 'approve') { Object.assign(r, {status: 'approved', approvedBy: by.name}); r.history.push({when: TODAY_ISO, by: by.name, what: 'Approved the return'}); }
  else { r.status = 'cancelled'; r.history.push({when: TODAY_ISO, by: by.name, what: 'Rejected the return'}); }
  savePurchasing(s);
}
export function cancelReturn(s, r, by) { r.status = 'cancelled'; r.history.push({when: TODAY_ISO, by: by.name, what: 'Cancelled the return'}); savePurchasing(s); }
export function dispatchReturn(s, demo, r, {dispatchRef, qty}, by) {
  const h = demo.holds.find(x => x.id === r.hold);
  const line = h ? holdLine(demo, h) : null;
  if (line) {
    line.onHand = Math.max(0, line.onHand - r.qty);
    line.held = Math.max(0, (line.held || 0) - r.qty);
    if (line.onHand === 0) demo.stock = demo.stock.filter(b => b !== line);
  }
  if (h) { h.qty -= r.qty; if (h.qty <= 0) Object.assign(h, {status: 'released', closedAs: 'Returned to the supplier'}); }
  saveDemo(demo);
  Object.assign(r, {status: 'dispatched', dispatchRef, dispatchedOn: TODAY_ISO});
  r.history.push({when: TODAY_ISO, by: by.name, what: `Dispatched ${r.qty} units, reference ${dispatchRef}`});
  savePurchasing(s);
}
export const creditRefUsed = (s, ref, except) => s.returns.find(x => x !== except && x.creditRef && x.creditRef.toLowerCase() === ref.trim().toLowerCase());
export function recordCredit(s, r, by, {creditRef = '', amount = 0} = {}) {
  r.status = 'credited';
  if (!isReplacement(r)) { r.creditRef = creditRef.trim(); r.creditAmount = Number(amount); }
  r.history.push({when: TODAY_ISO, by: by.name, what: isReplacement(r) ? 'Recorded that the replacement arrived' : `Recorded credit note ${r.creditRef} for ${money(r.creditAmount)} (expected ${money(r.credit)})`});
  savePurchasing(s);
}

// ---- Documents attached to an order or a supplier return (a signed order, the delivery note, the supplier invoice copy, a credit note). Only the file's
// name, size and type are kept in the tab; the file itself is not stored (prototype).
export const DOC_LIMIT = 5, DOC_MAX_BYTES = 5 * 1024 * 1024;
export const DOC_TYPES = {pdf: 'PDF', png: 'Image', jpg: 'Image', jpeg: 'Image', xlsx: 'Spreadsheet', csv: 'Spreadsheet', docx: 'Document'};
export const docKind = name => DOC_TYPES[(name.split('.').pop() || '').toLowerCase()] || null;
export const sizeText = n => (n >= 1048576 ? (n / 1048576).toFixed(n % 1048576 === 0 ? 0 : 2) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
export const docHost = (s, kind, id) => (kind === 'order' ? s.orders.find(o => o.id === id) : s.returns.find(r => r.id === id)) || null;
// Returns the problem in words, or '' when the file was attached.
export function addDocument(s, host, file, by) {
  const docs = host.documents || [];
  if (!docKind(file.name)) return `${file.name} cannot be attached. Use a PDF, an image (PNG or JPG), a spreadsheet (XLSX or CSV) or a Word document (DOCX).`;
  if (file.size > DOC_MAX_BYTES) return `${file.name} is ${sizeText(file.size)}. The limit is ${sizeText(DOC_MAX_BYTES)} for one file.`;
  if (file.size === 0) return `${file.name} is empty.`;
  if (docs.some(d => d.name.toLowerCase() === file.name.toLowerCase())) return `A file named ${file.name} is already attached. Rename it or remove the old one first.`;
  if (docs.length >= DOC_LIMIT) return `Up to ${DOC_LIMIT} documents can be attached. Remove one first.`;
  host.documents = [...docs, {name: file.name, size: file.size, kind: docKind(file.name), by: by.name, on: TODAY_ISO}];
  (host.history = host.history || []).push({when: TODAY_ISO, by: by.name, what: `Attached ${file.name}`});
  savePurchasing(s);
  return '';
}
export function removeDocument(s, host, name, by) {
  const docs = host.documents || [];
  if (!docs.some(d => d.name === name)) return;
  host.documents = docs.filter(d => d.name !== name);
  (host.history = host.history || []).push({when: TODAY_ISO, by: by.name, what: `Removed ${name}`});
  savePurchasing(s);
}
