// Moving fully to Grabt from another program (owner, 13 Dec 2026). No link is kept with the old program: its CSV files are read here, their
// columns matched, the problem rows fixed or skipped, and then everything is added at once. It can be undone until the first sale.
import {loadSales, saveCustomer, customerProblems, saveSales, TODAY_ISO} from './sales-data.js';
import {loadPurchasing, saveSupplier, nextSupplierCode} from './purchasing-data.js';
import {addProduct, catalogOf, savePricing} from './pricing-data.js';
import {addBatch, saveDemo} from './demo-data.js';
import {categoryNames} from './alert-days.js';
import {setMove} from './grabt-link.js';

const KEY = 'grabt.demo.move.v1';
export const SOURCES = ['Titan', 'B-Connect', 'Another program'];
export const KINDS = [
  {id: 'products', name: 'Products', fields: [['name', 'Name', true, /name|item|product/i], ['barcode', 'Barcode', false, /barcode|ean|code/i], ['category', 'Category', true, /categ|group/i], ['price', 'Selling price', true, /price|sell/i], ['cost', 'Cost', true, /cost|purchase/i]]},
  {id: 'stock', name: 'Stock and expiry dates', fields: [['name', 'Product name or barcode', true, /name|item|product|barcode/i], ['batch', 'Batch number', true, /batch|lot/i], ['qty', 'Quantity', true, /qty|quantity|stock/i], ['expiry', 'Expiry date', false, /exp|best ?before|use ?by/i], ['cost', 'Cost', false, /cost/i]]},
  {id: 'prices', name: 'Prices', fields: [['name', 'Product name or barcode', true, /name|item|product|barcode/i], ['price', 'Selling price', true, /price/i]]},
  {id: 'suppliers', name: 'Suppliers', fields: [['name', 'Name', true, /supplier|name|vendor/i], ['contact', 'Contact', false, /contact|phone|mobile/i], ['email', 'Email', false, /mail/i]]},
  {id: 'customers', name: 'Customers and what they owe', fields: [['name', 'Name', true, /name|customer/i], ['phone', 'Phone', true, /phone|mobile/i], ['owes', 'Owes', false, /owe|balance|debt/i]]},
];
export const kindOf = id => KINDS.find(k => k.id === id);
export const sampleUrl = id => new URL(`../fixtures/files/move-${id}.csv`, import.meta.url);

const seed = () => ({
  source: 'Titan', files: {
    suppliers: {name: 'titan-suppliers.csv', header: ['Vendor name', 'Mobile', 'E-mail'], rows: [['Gulf Pharma Supply', '0551112223', 'orders@gulfpharma.example'], ['Najd Medical', '0552223334', ''], ['', '0553334445', 'x@y.example']], map: {name: 0, contact: 1, email: 2}, skip: [], reviewed: false},
  },
  done: null,
  history: [{on: '2026-09-28', source: 'B-Connect', what: '212 products, 38 suppliers', status: 'finished'}, {on: '2026-09-27', source: 'B-Connect', what: '212 products', status: 'undone'}],
});
export function loadMove() {
  try { const got = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (got) return got; } catch (e) { /* storage blocked */ }
  return seed();
}
export const saveMove = m => { try { sessionStorage.setItem(KEY, JSON.stringify(m)); } catch (e) { /* storage blocked */ } return m; };
const tell = m => setMove({source: m.source, status: m.done ? 'finished' : Object.keys(m.files).length ? 'started' : 'none', files: Object.keys(m.files).length, problems: Object.values(m.files).reduce((n, f) => n + (f.problems || 0), 0), on: TODAY_ISO});

// A CSV file: commas or semicolons, quoted values, a first row of headings.
export function parseCsv(text) {
  const t = String(text).replace(/^﻿/, ''), sep = (t.split('\n')[0].match(/;/g) || []).length > (t.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; continue; }
    if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell.trim() || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter(r => r.some(Boolean));
}
export function takeFile(m, kind, name, text) {
  const [header, ...rows] = parseCsv(text);
  if (!/\.csv$/i.test(name)) return {error: 'Choose a CSV file.'};
  if (!header || header.length < 2 || !rows.length) return {error: 'The file is empty or has no columns.'};
  const map = {};
  for (const [field, , , like] of kindOf(kind).fields) { const i = header.findIndex((h, n) => like.test(h) && !Object.values(map).includes(n)); if (i >= 0) map[field] = i; }
  m.files[kind] = {name, header, rows, map, skip: [], reviewed: false};
  saveMove(m);
  return {ok: true};
}
export const missingColumns = (m, kind) => kindOf(kind).fields.filter(([f, , need]) => need && !(m.files[kind].map[f] >= 0)).map(([, label]) => label);
export const valuesOf = (file, i) => Object.fromEntries(Object.entries(file.map).filter(([, c]) => c >= 0).map(([f, c]) => [f, file.rows[i][c] || '']));
export function fixRow(m, kind, i, values) {
  const f = m.files[kind];
  for (const [field, v] of Object.entries(values)) {
    if (!(f.map[field] >= 0)) { if (!v) continue; f.map[field] = f.header.length; f.header.push(field); }
    f.rows[i][f.map[field]] = v.trim();
  }
  saveMove(m);
}

const num = v => (/^\d+(\.\d{1,2})?$/.test(String(v).trim()) ? Number(v) : NaN);
const isoOf = v => { const s = String(v).trim(), d = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/); const iso = d ? `${d[3]}-${d[2].padStart(2, '0')}-${d[1].padStart(2, '0')}` : s; return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(Date.parse(iso)) ? iso : ''; };
const low = v => String(v || '').trim().toLowerCase();
const findProduct = (list, v) => list.find(p => low(p.name) === low(v) || (p.barcode && low(p.barcode) === low(v)));
// The products Grabt already has, with the ready rows of the products file (so stock and prices can point at them).
function known(ctx, m) {
  const list = catalogOf(ctx.pricing, ctx.products);
  if (!m.files.products) return list;
  const extra = checked(ctx, m, 'products').filter(r => !r.problem && !r.skipped).map(r => ({name: r.v.name, barcode: r.v.barcode, category: r.v.category, fresh: true}));
  return [...list, ...extra];
}
// Every row with what is wrong with it, if anything.
export function checked(ctx, m, kind) {
  const f = m.files[kind], seen = new Set();
  const products = kind === 'products' ? catalogOf(ctx.pricing, ctx.products) : kind === 'stock' || kind === 'prices' ? known(ctx, m) : [];
  const S = kind === 'customers' ? loadSales() : null, P = kind === 'suppliers' ? loadPurchasing() : null;
  const out = f.rows.map((_, i) => {
    const v = valuesOf(f, i);
    let problem = '';
    const twice = key => { if (!key) return false; if (seen.has(key)) return true; seen.add(key); return false; };
    if (!v.name) problem = 'No name';
    else if (kind === 'products') {
      if (findProduct(products, v.name) || (v.barcode && findProduct(products, v.barcode))) problem = 'Already in Grabt';
      else if (twice(low(v.barcode || v.name))) problem = 'Twice in the file';
      else if (!categoryNames().some(c => low(c) === low(v.category))) problem = 'Unknown category';
      else if (!(num(v.price) > 0)) problem = 'No selling price';
      else if (!(num(v.cost) > 0)) problem = 'No cost';
    } else if (kind === 'stock') {
      if (!findProduct(products, v.name)) problem = 'Product not found';
      else if (!v.batch) problem = 'No batch number';
      else if (twice(low(v.batch)) || (ctx.demo.stock || []).some(b => low(b.code) === low(v.batch))) problem = 'Batch used already';
      else if (!(num(v.qty) > 0)) problem = 'Wrong quantity';
      else if (v.expiry && !isoOf(v.expiry)) problem = 'Wrong date';
      else if (v.expiry && isoOf(v.expiry) < TODAY_ISO) problem = 'Already expired';
    } else if (kind === 'prices') {
      if (!findProduct(products, v.name)) problem = 'Product not found';
      else if (!(num(v.price) > 0)) problem = 'No selling price';
      else if (twice(low(v.name))) problem = 'Twice in the file';
    } else if (kind === 'suppliers') {
      if (P.suppliers.some(x => low(x.name) === low(v.name)) || twice(low(v.name))) problem = 'Already there';
    } else {
      const e = customerProblems(S, v), digits = String(v.phone || '').replace(/\D/g, '').slice(-9);
      if (e.phone) problem = 'Wrong phone';
      else if (e.name) problem = 'No name';
      else if (S.customers.some(c => c.phone.replace(/\D/g, '').endsWith(digits)) || twice(digits)) problem = 'Already there';
      else if (v.owes && Number.isNaN(num(v.owes))) problem = 'Wrong amount';
    }
    return {i, v, problem, skipped: f.skip.includes(i)};
  });
  f.problems = out.filter(r => r.problem && !r.skipped).length;
  return out;
}
export function review(ctx, m, kind) {
  checked(ctx, m, kind);
  m.files[kind].reviewed = true;
  saveMove(m);
  tell(m);
}
export const toggleSkip = (m, kind, i) => { const f = m.files[kind]; f.skip = f.skip.includes(i) ? f.skip.filter(x => x !== i) : [...f.skip, i]; saveMove(m); };

const skipKeys = k => k === KEY || k === 'grabt.demo.actor' || !k.startsWith('grabt.demo.') || k.startsWith('grabt.demo.link');
const snapshot = () => Object.fromEntries(Object.keys(sessionStorage).filter(k => !skipKeys(k)).map(k => [k, sessionStorage.getItem(k)]));
export function bringIn(ctx, m) {
  const ready = Object.fromEntries(KINDS.filter(k => m.files[k.id]).map(k => [k.id, checked(ctx, m, k.id).filter(r => !r.problem && !r.skipped)]));
  if (!Object.values(ready).some(r => r.length)) return {error: 'No row is ready to bring in.'};
  const S = loadSales(), P = loadPurchasing();
  savePricing(ctx.pricing); saveDemo(ctx.demo); saveSales(S);
  const before = snapshot();
  for (const r of ready.products || []) addProduct(ctx.pricing, ctx.products, {name: r.v.name, barcode: r.v.barcode, category: categoryNames().find(c => low(c) === low(r.v.category)), price: num(r.v.price), cost: num(r.v.cost), unit: 'Each', perCase: 12});
  const all = () => catalogOf(ctx.pricing, ctx.products);
  for (const r of ready.stock || []) {
    const p = findProduct(all(), r.v.name);
    if (p) addBatch(ctx.demo, {product: p.name, productCode: p.code, category: p.category, ref: r.v.batch, qty: num(r.v.qty), iso: r.v.expiry ? isoOf(r.v.expiry) : '', location: 'Backroom', cost: r.v.cost || ''});
  }
  for (const r of ready.prices || []) {
    const p = findProduct(all(), r.v.name), rec = p && ctx.pricing.products[p.code];
    if (!rec) continue;
    const price = num(r.v.price).toFixed(2);
    rec.history = [...rec.history, {id: rec.history.length + 1, date: TODAY_ISO, price, from: rec.price, by: 'Move from ' + m.source, reason: 'Brought from ' + m.source}];
    rec.price = price;
  }
  savePricing(ctx.pricing);
  for (const r of ready.suppliers || []) saveSupplier(P, {code: nextSupplierCode(P), name: r.v.name, contact: r.v.contact || '', email: r.v.email || '', lead: 2, terms: 30}, true);
  for (const r of ready.customers || []) {
    const got = saveCustomer(S, {name: r.v.name, phone: r.v.phone, marketing: false});
    if (got.customer && num(r.v.owes) > 0) got.customer.openingOwed = num(r.v.owes);
  }
  saveSales(S);
  const count = Object.fromEntries(Object.entries(ready).map(([k, r]) => [k, r.length]));
  const skipped = Object.entries(m.files).reduce((n, [k, f]) => n + f.rows.length - (count[k] || 0), 0);
  m.done = {on: TODAY_ISO, count, skipped, sales: loadSales().sales.length, before};
  const what = KINDS.filter(k => count[k.id]).map(k => `${count[k.id]} ${k.name.toLowerCase()}`).join(', ');
  m.history.unshift({on: TODAY_ISO, source: m.source, what, status: 'finished'});
  saveMove(m);
  tell(m);
  return {ok: true};
}
export const canUndo = m => !!m.done && loadSales().sales.length === m.done.sales;
export function undo(m) {
  if (!canUndo(m)) return false;
  Object.keys(sessionStorage).filter(k => !skipKeys(k)).forEach(k => sessionStorage.removeItem(k));
  Object.entries(m.done.before).forEach(([k, v]) => sessionStorage.setItem(k, v));
  m.done = null;
  if (m.history[0]) m.history[0].status = 'undone';
  saveMove(m);
  tell(m);
  return true;
}
