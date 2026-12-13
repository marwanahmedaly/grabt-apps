// Sales history: flow 42 (Sales), states f42.*. Copied from Figma 343:784056 to 343:789804 at 1440 (the frames say cups; the page says
// units). Printing a copy takes no new payment; a refunded sale stays in the history. The search and the payment filter are URL params;
// the search field keeps focus while typing.
import {mount} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {sectionNav} from '../../components/section-nav.js';
import {esc, button, breadcrumb, toast, emptyBlock, dropdown, table} from '../../components/ui.js';
import {overviewCard, relatedCard} from '../../components/record.js';
import {loadJson} from '../../components/data.js';

// A table cell; the label names the column on a phone, where each row is a card.
const cell = (label, html) => `<div data-label="${esc(label)}">${html}</div>`;
const R = {
  home: 'f42.sales-home',
  receipt: 'f42.sale-receipt',
  printed: 'f42.sale-printed',
  stock: 'f42.a-sale-stock',
  cash: 'f42.a-sale-cash',
  activity: 'f42.sale-activity',
  registers: 'f43.registers-home',
  checkout: 'f44.checkout-two',
  returns: 'f45.find-original',
  customers: 'f61.customers',
  orders: 'f62.orders',
};

let built = false;
function buildShell(d, route) {
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div id="sections" hidden></div>` +
    `<div id="list-view" class="stack page-stack">` +
    `<div class="toolbar-row"><div class="toolbar-search"><label class="field-label" for="q">${esc(d.list.search)}</label>` +
    `<input class="input" id="q" data-param="q" placeholder="${esc(d.list.searchPlaceholder)}" autocomplete="off"></div><div id="pay-slot"></div></div>` +
    `<div id="table-slot"></div>` +
    `</div>` +
    `<div id="body" class="stack page-stack"></div>` +
    `</div>` +
    `<div id="related" class="related-slot"></div>` +
    `<div class="form-footer" id="footer"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: d.crumb, user: d.user, content, demoBadge: false});
  bindShell();
  built = true;
}

function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || 'list',
    state: p.state || '',
    q: String(pick('q', p.q ?? '')).trim(),
    pay: pick('pay', p.pay ?? 'all'),
    toast: params.get('toast') || p.toast || null,
  };
}

function render({route, found, params}) {
  return loadJson('sales-history.json').then(d => {
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    show('list-view', false); show('body', false); show('sections', false);
    for (const id of ['body', 'footer', 'related', 'crumbs', 'toast-slot']) el(id).innerHTML = '';
    el('toast-slot') && (el('toast-slot').innerHTML = '');
    el('title').textContent = ''; el('sub').textContent = '';

    if (!found || !found.state.view) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }
    const v = resolveView(found, params);

    if (v.screen === 'list') {
      el('page').className = 'list-page';
      el('title').textContent = d.list.title;
      el('sub').textContent = d.list.subtitle.replace('{branch}', d.branch);
      show('list-view', true);
      if (document.activeElement !== el('q')) el('q').value = v.q;
      el('pay-slot').innerHTML = dropdown({id: 'pay', label: d.list.payment, param: 'pay', value: v.pay,
        options: d.list.payments.map(([value, label]) => ({value, label}))});
      // Error first; then a refunded filter (no refunds in this set); then a search with no match; otherwise the sale row.
      const matchesSearch = v.q === '' || 's-023'.includes(v.q.toLowerCase()) || v.q.toLowerCase().includes('s-023');
      if (v.state === 'error') {
        el('table-slot').innerHTML = `<div class="stack">${emptyBlock({title: d.list.error.title, text: d.list.error.text, action: button({label: d.list.error.retry, variant: 'secondary', route: R.home})})}</div>`;
      } else if (v.pay === 'refunded') {
        el('table-slot').innerHTML = emptyBlock({title: d.list.noRefunds.title, text: d.list.noRefunds.text,
          action: button({label: d.list.clearFilters, variant: 'secondary', route: R.home})});
      } else if (!matchesSearch) {
        el('table-slot').innerHTML = emptyBlock({title: d.list.noResults.title, text: d.list.noResults.text,
          action: button({label: d.list.clear, variant: 'secondary', route: R.home})});
      } else {
        const r = d.list.row;
        const H = d.list.head;
        el('table-slot').innerHTML = table({label: d.list.title, className: 'wide spaced', head: H, rows: [[
          cell(H[0], `<span class="strong">${esc(r.sale)}</span><span class="row-meta"> ${esc(r.saleMeta)}</span>`),
          cell(H[1], esc(r.register)), cell(H[2], esc(r.cashier)), cell(H[3], esc(r.total)), cell(H[4], esc(r.payment)),
          cell(H[5], button({label: r.action, variant: 'secondary', route: R.receipt}))]]});
      }
      // The other Sales screens are a labelled section row under the title. The clear actions sit in the empty block (recovery),
      // so the list has no link at the bottom.
      el('sections').innerHTML = sectionNav('sales', 'history'); show('sections', true);
    } else if (v.screen === 'receipt') {
      el('page').className = 'form-page';
      el('title').textContent = d.receipt.title;
      el('crumbs').innerHTML = breadcrumb([{label: d.receipt.crumbs[0], route: R.home}, {label: d.receipt.crumbs[1]}]);
      el('sub').textContent = d.branch;
      show('body', true);
      const S = d.receipt;
      el('body').innerHTML = overviewCard({title: S.sale.title, facts: S.sale.facts.map(([l, x]) => ({label: l, value: x}))}) +
        `<h2 class="card-title">${esc(S.items.title)}</h2>` + table({label: S.items.title, className: 'wide', head: S.items.head, rows: [S.items.row.map((c, i) => cell(S.items.head[i], esc(c)))]}) +
        overviewCard({title: S.payment.title, facts: S.payment.facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: S.back, variant: 'secondary', route: R.home})}</div>` +
        button({label: v.toast ? S.printAgain : S.print, variant: 'primary', route: R.printed});
      el('related').innerHTML = relatedCard({title: S.relatedTitle, items: [{label: S.links.stock, route: R.stock}, {label: S.links.cash, route: R.cash}, {label: S.links.activity, route: R.activity}]});
      if (v.toast) el('toast-slot').innerHTML = toast(S.toast);
    } else if (v.screen === 'activity') {
      el('page').className = 'form-page';
      el('title').textContent = d.activity.title;
      el('crumbs').innerHTML = breadcrumb([{label: d.activity.crumbs[0], route: R.home}, {label: d.activity.crumbs[1]}]);
      el('sub').textContent = d.branch;
      show('body', true);
      el('body').innerHTML = overviewCard({title: d.activity.card, facts: d.activity.facts.map(([l, x]) => ({label: l, value: x}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: d.activity.back, variant: 'primary', route: R.receipt})}</div>`;
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: R.home, render});
