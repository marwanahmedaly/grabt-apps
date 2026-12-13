// What the other places open with (the branch menu, components/place.js). A branch or warehouse that came with the example data holds the same kinds
// of records as the main branch, with its own people, district, quantities and history. A place added later opens with nothing in it.
// people: who did the work there, in place of the main branch's staff. drop: finished or separate records it does not have (whatever refers to one
// goes with it). past: it keeps one earlier sale in this many. stock: its share of the main branch's units on hand.
const FIRST_DROP = ['CNT-024', 'WO-D020', 'RCL-022', 'MOV-021', 'PO-019', 'PO-021', 'PO-029', 'ORD-136', 'ORD-128', 'ORD-117', 'ORD-111', 'ORD-110', 'S-018', 'S-015', 'EXP-039', 'EXP-040', 'DSC-012'];
export const PROFILES = {
  'BR-002': {district: 'Malaz', city: 'Riyadh', stock: 0.6, past: 2, people: {'Mona Hassan Ali': 'Omar Khaled', 'Layla Haddad': 'Sara Ali', 'Faisal Amer': 'Karim Fares'}, drop: FIRST_DROP},
  'BR-003': {district: 'Faisaliyah', city: 'Dammam', stock: 0.35, past: 3, people: {'Mona Hassan Ali': 'Omar Khaled', 'Layla Haddad': 'Sara Ali', 'Faisal Amer': 'Tariq Hamdan'},
    drop: [...FIRST_DROP, 'WO-D021', 'MOV-022', 'PO-018', 'PO-020', 'PO-026', 'PO-030', 'ORD-133', 'ORD-132', 'ORD-131', 'ORD-126', 'ORD-125', 'ORD-119', 'S-013', 'S-014', 'S-016', 'EXP-043', 'DSC-013', 'DSC-017', 'RTN-024']},
  'WH-001': {district: 'Second Industrial City', city: 'Riyadh', stock: 1, past: 2, people: {'Mona Hassan Ali': 'Youssef Samir'}, drop: ['RTN-024', 'RTN-026']},
  'WH-002': {district: 'Second Industrial City', city: 'Dammam', stock: 0.4, past: 3, people: {'Mona Hassan Ali': 'Sara Ali', 'Layla Haddad': 'Sara Ali', 'Omar Khaled': 'Sara Ali'},
    drop: ['RTN-025', 'RTN-026']},
};
// A warehouse sells at its own trade desk. It has no marketplace and no offers, and it delivers to no customer.
const NOT_IN_A_WAREHOUSE = ['market', 'offers'];
// The words that differ at a warehouse: its trade desk's registers and terminals, and what its expenses are for. Customers are the business's one list.
const TRADE_WORDS = {'Front counter': 'Trade desk', 'Back counter': 'Loading desk', 'Old counter': 'Old desk', 'Counter terminal': 'Desk terminal',
  'for the shop floor': 'for the loading floor', 'Shop rent': 'Warehouse rent', 'bill for the shop': 'bill for the warehouse', 'new dairy shelf': 'new picking shelf'};
// The warehouse's own batch of each product it keeps: [code, expiry, place]. The last three are kept by the second warehouse only.
const TRADE_LOTS = {'P-006': ['APP-1012', '2026-11-02', 'Aisle A'], 'P-007': ['CHE-1005', '2026-11-12', 'Cold store'], 'P-008': ['EGG-1020', '2026-10-30', 'Cold store'], 'P-009': ['PAS-1001', '2027-04-01', 'Aisle B']};
const MORE_LOTS = {'P-001': ['YOG-1021', '2026-10-21', 'Cold store'], 'P-002': ['MIL-1030', '2026-10-25', 'Cold store'], 'P-010': ['CHO-1010', '2026-11-18', 'Aisle A']};
// The sales data without what a warehouse does not have: marketplace and delivery orders, and the sales they made.
function tradeOnly(data) {
  const away = (data.orders || []).filter(o => o.method === 'delivery' || o.mk || String(o.note || '').startsWith('Marketplace order')).map(o => o.id);
  const out = without(data, away);
  out.past = (out.past || []).filter(s => !s.channel);
  out.sales = out.sales.filter(s => !s.channel);
  return out;
}
// Each line that names batches names the warehouse's own batch of that product.
function ownBatches(node, lots) {
  if (Array.isArray(node)) { for (const x of node) ownBatches(x, lots); return; }
  if (!node || typeof node !== 'object') return;
  const own = lots[node.product];
  if (own && Array.isArray(node.lots)) for (const l of node.lots) { l.lot = own[0]; l.iso = own[1]; l.location = own[2]; }
  for (const x of Object.values(node)) ownBatches(x, lots);
}

// A warehouse has no offers: a copied sale line keeps what was paid, as its trade price, with nothing shown as taken off.
function noOffers(node) {
  if (Array.isArray(node)) { for (const x of node) noOffers(x); return; }
  if (!node || typeof node !== 'object') return;
  if (node.off > 0 && node.qty > 0 && Number.isInteger(node.off / node.qty)) { node.price -= node.off / node.qty; node.off = 0; delete node.offer; }
  for (const x of Object.values(node)) noOffers(x);
}

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// The same data with this place's names in it. All the words are replaced in one pass, so one change cannot be changed again.
function renamed(data, p, name) {
  const words = {'Al Olaya branch': name, 'Al Olaya': `Al ${p.district}`, Olaya: p.district, ...(p.city === 'Riyadh' ? {} : {Riyadh: p.city}), ...p.people};
  const find = new RegExp(Object.keys(words).sort((a, b) => b.length - a.length).map(escape).join('|'), 'g');
  return JSON.parse(JSON.stringify(data).replace(find, w => words[w]));
}
// Takes out the listed records, and then whatever refers to one of them.
function without(data, ids) {
  const gone = new Set(ids);
  const mentions = row => { const text = JSON.stringify(row); return [...gone].some(id => new RegExp(`(^|[^A-Za-z0-9-])${escape(id)}($|[^0-9])`).test(text)); };
  for (let more = true; more;) {
    more = false;
    for (const key of Object.keys(data)) {
      if (!Array.isArray(data[key])) continue;
      data[key] = data[key].filter(row => {
        if (!row || typeof row !== 'object' || !mentions(row)) return true;
        for (const id of [row.id, row.receipt]) if (typeof id === 'string' && /^[A-Z]+-/.test(id) && !gone.has(id)) { gone.add(id); more = true; }
        return false;
      });
    }
  }
  return data;
}
const emptied = data => { for (const key of Object.keys(data)) if (Array.isArray(data[key])) data[key] = []; return data; };

export function localData(data, store, id, name, warehouse) {
  const p = PROFILES[id];
  if (!p || (warehouse && NOT_IN_A_WAREHOUSE.includes(store))) return emptied(renamed(data, p || {district: 'Olaya', city: 'Riyadh', people: {}}, name));
  const trade = warehouse && store === 'sales', wording = warehouse && (store === 'sales' || store === 'finance');
  const out = without(renamed(trade ? tradeOnly(data) : data, {...p, people: {...p.people, 'You (shop customer)': 'Nada R.', ...(wording ? TRADE_WORDS : {})}}, name), p.drop);
  if (trade) { ownBatches(out, id === 'WH-001' ? TRADE_LOTS : {...TRADE_LOTS, ...MORE_LOTS}); noOffers(out); }
  // Al Malaz's open group has already reached the minimum order, so it waits to be closed (a branch has one open group at a time).
  const open = id === 'BR-002' && store === 'market' ? (out.rounds || []).find(r => r.state === 'open') : null;
  if (open) open.members.push({key: 'm-samir', name: 'Samir N.', address: 'Villa 40, Al Sulimaniyah', phone: '0502276638', pay: 'card', lines: [{code: 'MLK-021', qty: 12}]});
  // Only Al Malaz's sample collects from the warehouse besides the main branch: one line, so the warehouse sees two branches.
  if (store === 'sales' && !warehouse) {
    for (const o of out.orders || []) for (const l of o.lines) delete l.from;
    const first = id === 'BR-002' && (out.orders || []).find(o => o.status === 'open' && o.method === 'delivery' && !o.mk && ['pending', 'assigned'].includes(o.delivery.state));
    if (first) first.lines[0].from = 'WH-001';
  }
  if (store === 'sales' && p.past) out.past = out.past.filter((_, i) => i % p.past === 0);
  return out;
}
