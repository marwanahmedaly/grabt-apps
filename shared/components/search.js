// "Find anything" on the top line (approved samples, 27 Nov 2026): one box over the saved data. It finds products, receipts, customer orders,
// customers, purchase orders and suppliers, only those the signed-in role may open, and opens the record. Data is read when the box is used.
import {loadJson} from './data.js';
import {goTo} from './app.js';
import {esc} from './ui.js';
import {icon} from './icons.js';
import {mayOpen} from './access.js';
import {loadAll, applyStored, catalogOf} from './pricing-data.js';
import {loadSales, allSales} from './sales-data.js';
import {loadPurchasing} from './purchasing-data.js';

const PER_KIND = 3, LIMIT = 8;
let products = null;
const catalog = () => (products ||= loadJson('catalog.json').then(c => c.products));

async function records() {
  const [[pricing], base] = await Promise.all([loadAll(), catalog()]);
  const S = loadSales(), P = loadPurchasing(), out = [];
  const add = (kind, title, sub, route, query, more = '') => out.push({kind, title, sub, route, query, text: `${title} ${sub} ${more}`.toLowerCase()});
  const customer = id => S.customers.find(c => c.id === id)?.name || '';
  const supplier = code => P.suppliers.find(s => s.code === code)?.name || code;
  catalogOf(pricing, base).map(p => applyStored(pricing, p)).forEach(p => add('Product', p.name, [p.code, p.category].filter(Boolean).join(' · '), 'f12.view-product-details', {product: p.code}, p.barcode || ''));
  allSales(S).forEach(s => add('Receipt', s.receipt, [customer(s.customer), s.cashier].filter(Boolean).join(' · '), 'f42.sale-view', {sale: s.id}, s.id));
  S.orders.forEach(o => add('Customer order', o.id, customer(o.customer) || o.who || '', 'f62.order-view', {order: o.id}, o.note || ''));
  S.customers.forEach(c => add('Customer', c.name, c.phone, 'f61.customer-detail', {cust: c.id}, c.id));
  P.orders.forEach(o => add('Purchase order', o.id, supplier(o.supplier), 'f31.po-record', {po: o.id}));
  P.suppliers.forEach(s => add('Supplier', s.name, s.code, 'f29.supplier-detail', {supplier: s.code}, s.contact || ''));
  return out.filter(r => mayOpen(r.route, new URLSearchParams(r.query)));
}

export function matches(list, text) {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const found = list.filter(r => words.every(w => r.text.includes(w)));
  // A name that starts with what was typed comes first.
  found.sort((a, b) => Number(b.title.toLowerCase().startsWith(words[0])) - Number(a.title.toLowerCase().startsWith(words[0])));
  const per = {};
  return found.filter(r => (per[r.kind] = (per[r.kind] || 0) + 1) <= PER_KIND).slice(0, LIMIT);
}

// source: where the records come from, and what the box says it finds. Another app of the design system passes its own.
export function mountSearch(host, {source = records, label = 'Find a product, order, receipt, customer or supplier'} = {}) {
  if (!host || host.dataset.ready) return;
  host.dataset.ready = 'true';
  host.innerHTML = `<label class="find-box">${icon('search')}<input type="search" id="find-input" role="combobox" aria-label="${esc(label)}" aria-expanded="false" aria-controls="find-results" aria-autocomplete="list" autocomplete="off" placeholder="Find anything"></label>` +
    `<div class="find-menu" id="find-menu" hidden><ul id="find-results" role="listbox" aria-label="Search results"></ul><p class="find-none" role="status"></p></div>`;
  const input = host.querySelector('input'), menu = host.querySelector('.find-menu'), list = host.querySelector('ul'), none = host.querySelector('.find-none');
  let rows = [], active = -1, turn = 0;
  const close = () => { menu.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const mark = () => {
    list.querySelectorAll('[role="option"]').forEach((o, i) => o.setAttribute('aria-selected', String(i === active)));
    if (active >= 0) input.setAttribute('aria-activedescendant', `find-opt-${active}`); else input.removeAttribute('aria-activedescendant');
  };
  const open = r => { close(); input.value = ''; input.blur(); goTo(r.route, r.query); };
  async function show() {
    const mine = ++turn, text = input.value;
    if (!text.trim()) { close(); return; }
    // Read again each time, so a record saved a moment ago is found.
    const found = matches(await source(), text);
    if (mine !== turn) return;
    rows = found; active = rows.length ? 0 : -1;
    list.innerHTML = rows.map((r, i) => `<li role="option" id="find-opt-${i}" data-i="${i}"><span><strong>${esc(r.title)}</strong><small>${esc(r.sub)}</small></span><em>${esc(r.kind)}</em></li>`).join('');
    none.textContent = rows.length ? '' : `Nothing found for "${text.trim()}".`;
    menu.hidden = false; input.setAttribute('aria-expanded', 'true');
    mark();
  }
  input.addEventListener('input', e => { e.stopPropagation(); show(); });
  input.addEventListener('focus', show);
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') { input.value = ''; close(); return; }
    if (menu.hidden || !rows.length) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; mark(); }
    if (e.key === 'Enter' && active >= 0) { e.preventDefault(); open(rows[active]); }
  });
  list.addEventListener('pointerdown', e => e.preventDefault());
  list.addEventListener('click', e => { const o = e.target.closest('[data-i]'); if (o) open(rows[Number(o.dataset.i)]); });
  document.addEventListener('click', e => { if (!host.contains(e.target)) close(); });
}
