// Designed flows: a shared page engine for the flows that have no Figma frames (Insights, Finance, Customers, Order fulfilment). Each flow
// has a fixture (`fixtures/<name>.json`) with its screens: a list, a detail, a form, or a form's saving. A state in flows.json names the
// screen it shows (view.screen) and its query (a field value, a toast, a dialog, the saving run). The shell is built once; a form is built
// once per screen so typing keeps focus; the fields are checked by their rule (money, whole, required); the primary button is off until its
// fields are valid. Nothing in the engine is specific to one flow: the business rules live in the fixture's notes and the field rules.
import {mount, goTo} from './app.js';
import {shellHtml, bindShell} from './shell.js';
import {esc, button, breadcrumb, toast, dialog, emptyBlock, table, chip, footerPrimary, linkTabs, footerLinkButtons} from './ui.js';
import {overviewCard, relatedCard} from './record.js';
import {openDialogById, parseDateText} from './interactions.js';
import {loadJson} from './data.js';
import {scanFact, scanInput, setScanField} from './scan-form.js';
import {sectionNav} from './section-nav.js';

const RULES = {
  money: {test: v => /^\d{1,6}(\.\d{1,2})?$/.test(v) && parseFloat(v) >= 0, error: 'Enter zero or a positive amount with up to two decimals.'},
  whole: {test: v => /^\d{1,4}$/.test(v) && Number(v) >= 1, error: 'Enter a whole number greater than zero.'},
  count: {test: v => /^\d{1,6}$/.test(v), error: 'Enter a whole number, zero or more.'},
  required: {test: v => v.trim() !== '', error: 'This field is required.'},
  date: {test: v => parseDateText(v) !== null, error: 'Enter a date such as 12 Nov 2026.'},
};

// The state's own view: the screen key and the query values (fields, toast, dialog, saving run).
function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  return {
    screen: p.screen || '',
    toast: params.get('toast') || p.toast || null,
    dialog: p.dialog || null,
    notice: params.get('notice') === '1' || !!p.notice,
    saving: !!p.saving,
    run: params.get('run') === '1',
    required: !!p.required,
    error: !!p.error,
    empty: !!p.empty,
    values: p.values || {},
    filter: p.filter || null,
    fieldValue: (id, def) => (params.has(id) ? params.get(id) : (p.values && p.values[id] !== undefined ? p.values[id] : def)),
  };
}

// Builds the page's shell once and returns the element helpers.
function buildShell(d, route, fixtureName, who) {
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div><div id="header-action"></div></div>` +
    `<div id="sections" hidden></div>` +
    `<div class="stack page-stack">` +
    `<div id="notice"></div>` +
    `<div id="body" class="stack page-stack"></div>` +
    `<div id="form-view" class="stack page-stack"><section class="form-card"><h2 class="card-title" id="form-card"></h2>` +
    `<div class="form-grid" id="fields"></div><div class="form-grid" id="derived"></div><div id="form-text" class="card-text"></div></section></div>` +
    `</div>` +
    `<div id="related" class="related-slot"></div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="dialog-slot"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: who.crumb || d.crumb, user: who.name, who: who.who, content, demoBadge: !!d.demoBadge});
  bindShell();
}

// A screen with `defaults` is a record screen whose values come from the URL (the row the user opened, or the values just saved):
// every {name} in the screen is replaced by the param of that name, or by the default. `carry` names the params that every
// button on the screen passes on, so a record, its edit form and its saved result talk about the same thing.
function fillScreen(S, params) {
  if (!S.defaults) return S;
  const val = k => (params.has(k) ? params.get(k) : (S.defaults[k] !== undefined ? S.defaults[k] : null));
  const json = JSON.stringify(S).replace(/\{(\w+)\}/g, (m, k) => { const x = val(k); return x === null ? m : JSON.stringify(String(x)).slice(1, -1); });
  const out = JSON.parse(json);
  out.carried = {};
  for (const k of (S.carry || [])) { const x = val(k); if (x !== null) out.carried[k] = String(x); }
  return out;
}

export function mountDesigned(fixtureName, defaultRoute) {
  let builtAs = null;
  let formScreen = null;
  let fieldRules = {};

  function render({route, found, params}) {
    return loadJson(fixtureName + '.json').then(d => {
      // The signed-in user can differ by screen (the store manager's approval screens): the shell is rebuilt when it changes.
      const asKey = (found && found.state.view && found.state.view.as) || (found && found.state.view && d.screens[found.state.view.screen] && d.screens[found.state.view.screen].as) || 'default';
      if (builtAs !== asKey) { buildShell(d, route, fixtureName, asKey === 'default' ? d.user : d.users[asKey]); builtAs = asKey; formScreen = null; }
      const el = id => document.getElementById(id);
      const show = (id, on) => { el(id).hidden = !on; };
      // The form's fields are not cleared here: they are built once per screen (below), so typing keeps focus.
      for (const id of ['body', 'footer', 'crumbs', 'related', 'sections', 'dialog-slot', 'header-action', 'notice', 'toast-slot', 'form-text', 'derived']) el(id).innerHTML = '';
      show('body', false); show('form-view', false); show('sections', false);
      el('title').textContent = ''; el('sub').textContent = d.branch;
      el('page').className = 'form-page';
      el('form-card').textContent = '';

      if (!found || !found.state.view || !d.screens[found.state.view.screen]) {
        show('body', true);
        el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
        el('body').firstElementChild.dataset.notBuilt = route;
        document.body.dataset.ready = 'true';
        return;
      }
      const v = resolveView(found, params);
      const S = fillScreen(d.screens[v.screen], params);
      // A named section nav (the Sales screens, for example) is drawn under the title for the screens that ask for it.
      if (S.sectionNav) { show('sections', true); el('sections').innerHTML = sectionNav(S.sectionNav, S.sectionActive); }
      if (v.saving && v.run && S.saving) {
        goTo(S.saving.next, {toast: S.saving.toast});
        return;
      }
      if (S.type === 'list') {
        el('page').className = 'list-page';
        el('title').textContent = S.title;
        el('sub').textContent = S.sub || d.branch;
        el('crumbs').innerHTML = S.crumbs ? breadcrumb(S.crumbs.map(c => ({label: c.label, route: c.route}))) : '';
        if (S.primary) el('header-action').innerHTML = button({label: S.primary.label, variant: 'primary', route: S.primary.route});
        show('body', true);
        // A row can be gone after a decision: its `gone` list names the toasts (decided, declined) that remove it from this list.
        const rows = S.rows.filter(r => !(r.gone && v.toast && r.gone.includes(v.toast)));
        // Filter links (role 'nav') sit above the list, in the body, so they read as the list's own filters.
        const filterTabs = filterTabsHtml(S, v);
        if (v.empty && S.empty) {
          // Recovery links sit inside the empty block as secondary buttons (centred there, like the other empty blocks).
          el('body').innerHTML = filterTabs + emptyBlock({title: S.empty.title, text: S.empty.text,
            action: footerLinkButtons(linksByRole(S).recovery)});
        } else {
          // A five-column list with a row action needs its own track set: the button's minimum width would otherwise widen the
          // action track in the rows only, so the headers and cells would not line up (see .table.wide.cols-5 in app.css).
          const cols5 = S.head.length === 5 && rows.some(r => r.action) ? ' cols-5' : '';
          el('body').innerHTML = filterTabs + table({label: S.title, className: `wide${S.tableClass ? ' ' + S.tableClass : ''}${cols5}`, head: S.head, rows: rows.map(r => r.cells.map((c, i) =>
            `<div data-label="${esc(S.head[i])}">${r.action && i === r.cells.length - 1 ? button({label: r.action.label, variant: 'secondary', route: r.action.route, aria: `${r.action.label}: ${r.name}`}) : (c && typeof c === 'object' ? chip(c.tone, c.text) : esc(c))}</div>`))});
        }
        if (S.footnote) el('body').insertAdjacentHTML('beforeend', `<p class="card-text">${esc(S.footnote)}</p>`);
        placeRelated(S);
        renderListFooter(S);
        if (v.toast && S.toasts && S.toasts[v.toast]) el('toast-slot').innerHTML = toast(S.toasts[v.toast]);
      } else if (S.type === 'cards') {
        el('page').className = 'list-page';
        el('title').textContent = S.title;
        el('sub').textContent = S.sub || d.branch;
        el('crumbs').innerHTML = '';
        // A hub has one primary action in its header (AGENTS: one primary per state), when the screen names one.
        if (S.primary) el('header-action').innerHTML = button({label: S.primary.label, variant: 'primary', route: S.primary.route});
        show('body', true);
        el('body').innerHTML = `<div class="hub-cards">` + S.cards.map(c =>
          `<section class="hub-card"><div class="hub-card-body"><h2 class="hub-card-title">${esc(c.title)}</h2><p class="hub-card-meta">${esc(c.meta)}</p><p class="hub-card-text">${esc(c.text)}</p></div>` +
          button({label: c.action.label, variant: 'secondary', route: c.action.route, aria: `${c.action.label}: ${c.title}`}) + `</section>`).join('') + `</div>`;
        placeRelated(S);
        renderListFooter(S);
      } else if (S.type === 'detail') {
        el('page').className = 'form-page';
        el('title').textContent = S.title;
        el('crumbs').innerHTML = breadcrumb(S.crumbs.map(c => ({label: c.label, route: c.route})));
        show('body', true);
        const banner = S.banner ? `<div class="notice-outline" role="alert" tabindex="-1">${esc(S.banner)}</div>` : '';
        const note = v.notice && S.notice ? `<div class="notice-outline" role="status">${esc(S.notice)}</div>` : '';
        el('body').innerHTML = note + banner + overviewCard({title: S.card, text: S.intro || '', facts: S.facts.map(([l, x]) => ({label: l, value: x}))});
        if (S.footnote) el('body').insertAdjacentHTML('beforeend', `<p class="card-text">${esc(S.footnote)}</p>`);
        placeRelated(S);
        renderFooter(S, v, params);
        if (v.toast && S.toasts && S.toasts[v.toast]) el('toast-slot').innerHTML = toast(S.toasts[v.toast]);
      } else if (S.type === 'form') {
        el('page').className = 'form-page';
        el('title').textContent = S.title;
        el('crumbs').innerHTML = breadcrumb(S.crumbs.map(c => ({label: c.label, route: c.route})));
        show('form-view', true);
        el('form-card').textContent = S.card;
        // Build the fields once per screen: typing keeps focus.
        if (formScreen !== v.screen) {
          formScreen = v.screen;
          el('fields').innerHTML = '';
          el('fields').innerHTML = S.fields.map(f => f.kind === 'readonly' ? scanFact(f.label, f.value)
            : scanInput(f.id, f.label, f.id, f.money ? 'inputmode="decimal"' : (f.whole ? 'inputmode="numeric"' : ''), f.helper || '')).join('');
        }
        fieldRules = {};
        const values = {};
        for (const f of S.fields) {
          if (f.kind === 'readonly') continue;
          fieldRules[f.id] = f.rule;
          const raw = String(v.fieldValue(f.id, f.value || '')).trim();
          values[f.id] = raw;
          const input = el(f.id);
          if (input && document.activeElement !== input) input.value = raw;
          let err = raw === '' ? (v.required ? (f.requiredError || f.error || RULES.required.error) : '') : (RULES[f.rule] && !RULES[f.rule].test(raw) ? (f.error || RULES[f.rule].error) : '');
          if (!err && raw !== '' && f.max !== undefined && parseFloat(raw) > f.max) err = f.maxError;
          if (!err && raw !== '' && f.min !== undefined && parseFloat(raw) < f.min) err = f.minError;
          if (input) setScanField(el('form-view'), f.id, err);
        }
        el('form-text').textContent = S.text || '';
        placeRelated(S);
        if (v.error && S.error) el('notice').innerHTML = `<div class="notice-outline is-in-card" role="alert" tabindex="-1">${esc(S.error)}</div>`;
        const ok = S.fields.filter(f => f.kind !== 'readonly').every(f => (RULES[f.rule] ? RULES[f.rule].test(values[f.id] || '') : true)
          && (f.max === undefined || parseFloat(values[f.id]) <= f.max) && (f.min === undefined || parseFloat(values[f.id]) >= f.min));
        // Derived values, computed from the typed amounts: change due (tendered less due) or a remainder (total less a portion).
        const money2 = c => `SAR ${(c).toFixed(2)}`;
        const derived = [];
        if (S.change) {
          const t = parseFloat(values[S.change.from]);
          const ok2 = !isNaN(t) && t >= S.change.due;
          derived.push([S.change.label, ok2 ? money2(t - S.change.due) : (S.change.unavailable || 'Not calculated')]);
        }
        if (S.remainder) {
          const c = parseFloat(values[S.remainder.from]);
          const ok3 = !isNaN(c) && c > 0 && c < S.remainder.total;
          derived.push([S.remainder.label, ok3 ? money2(S.remainder.total - c) : (S.remainder.unavailable || 'Not calculated')]);
        }
        // A count from its input parts (for example full cases x 12 plus loose units). Empty or out-of-range parts show the unavailable text.
        if (S.count) {
          let total = 0; let okc = true;
          for (const pt of S.count.parts) {
            const raw = String(values[pt.id] ?? '').trim();
            if (raw === '' || !/^\d+$/.test(raw) || (pt.max !== undefined && Number(raw) > pt.max)) { okc = false; break; }
            total += Number(raw) * pt.per;
          }
          derived.push([S.count.label, okc ? `${total} ${S.count.unit}` : (S.count.unavailable || 'Not calculated')]);
        }
        el('derived').innerHTML = derived.map(([l, x]) => scanFact(l, x)).join('');
        const query = Object.fromEntries(Object.entries(values));
        renderFooter(S, v, params, {ok, query});
        if (v.dialog && S.dialogs && S.dialogs[v.dialog]) {
          const x = S.dialogs[v.dialog];
          // Each line of the text (separated by a newline in the fixture) is its own line in the dialog.
          el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text).replace(/\n/g, '<br>')}</p>`,
            actions: button({label: x.keep.label, route: x.keep.route, query: x.keep.query ? query : null}) +
              button({label: x.discard.label, variant: 'danger', route: x.discard.route})});
          openDialogById('discard-dialog');
        }
      }
      document.body.dataset.ready = 'true';
    });
  }

  // The footer: the secondary actions, then the one primary. A primary that needs valid fields is off until they are valid.
  function renderFooter(S, v, params, form = null) {
    const show = (id, on) => { document.getElementById(id).hidden = !on; };
    // A record with no forward action makes its Back the one primary button.
    const sec = [...(S.secondary || [])];
    let p = S.primary;
    if (!p && S.type === 'detail' && sec.length) p = sec.pop();
    const carried = S.carried || {};
    const hasCarried = Object.keys(carried).length > 0;
    const secondary = sec.map(b => button({label: b.label, route: b.route, variant: b.variant, query: b.query && form ? {...carried, ...form.query} : (hasCarried ? carried : null)})).join('');
    let primaryHtml = '';
    if (p) {
      if (v.saving && p.saving) {
        primaryHtml = button({label: p.saving, variant: 'primary', disabled: true, busy: true});
      } else {
        const q = {...carried, ...(form ? form.query : {}), ...(p.extraQuery || {})};
        if (p.run) q.run = '1';
        const off = (p.needsValid && form ? !form.ok : false) || !!p.disabled;
        // A disabled primary says why, on the screen: the screen's help text (p.help). The fixture's reason is a build note and is not shown.
        primaryHtml = footerPrimary(button({label: p.label, variant: 'primary', route: p.route, query: Object.keys(q).length ? q : null, disabled: off}), off ? (p.help || '') : '');
      }
    }
    const footLinks = footerButtonsOf(S);
    el0('footer').innerHTML = (secondary || footLinks ? `<div class="btn-row">${secondary}${footLinks}</div>` : '') + primaryHtml;
  }
  const el0 = id => document.getElementById(id);

  // Links to other screens, by role (set per link in the fixture). 'nav' is a row of tabs under the title, 'related' is one row per record
  // in a card under the content, 'footer' is a secondary button in the footer, and 'recovery' is a secondary button inside the empty
  // block of a list that has no rows (Clear search, Clear filters, Refresh). A link with no role is 'related'.
  function linksByRole(S) {
    const links = S.links || [];
    const roleOf = l => l.role || 'related';
    return {
      nav: links.filter(l => roleOf(l) === 'nav'),
      related: links.filter(l => roleOf(l) === 'related'),
      footer: links.filter(l => roleOf(l) === 'footer'),
      recovery: links.filter(l => roleOf(l) === 'recovery'),
    };
  }
  function footerButtonsOf(S) {
    return footerLinkButtons(linksByRole(S).footer);
  }
  // The related card goes under the content, in its own slot, so a screen that is drawn again does not add a second card.
  function placeRelated(S) {
    const related = linksByRole(S).related;
    el0('related').innerHTML = related.length ? relatedCard({title: S.relatedTitle || 'Related records', items: related}) : '';
  }
  // The filter tabs of a list: the links with role 'nav'. The link whose filter is the state's filter is the view on screen (aria-current).
  function filterTabsHtml(S, v) {
    const nav = linksByRole(S).nav;
    if (!nav.length) return '';
    const current = nav.findIndex(l => l.filter && l.filter === v.filter);
    return linkTabs({label: S.linksLabel || 'Filter', className: 'tablist is-filter',
      items: nav.map((l, i) => ({key: 'n' + i, label: l.label, route: l.route})), active: current >= 0 ? 'n' + current : null});
  }
  // A list or hub has no form footer of its own: its footer holds only the footer links, if the screen has any.
  function renderListFooter(S) {
    const footLinks = footerButtonsOf(S);
    el0('footer').innerHTML = footLinks ? `<div class="btn-row">${footLinks}</div>` : '';
  }

  mount({defaultRoute, render: (args) => render(args)});
}
