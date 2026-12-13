// Putaway placements: flow 34 (Inventory), states f34.a-*, the 21 Figma frames of group A (293:529293 to 293:541929) at 1440.
// The frames use an old unit word; the page says units. The destination uses the shared dropdown (ui.js); a state with menu true shows it open.
// A state's view holds its values, its menu and dialog flags, and the route IDs its buttons go to (cancelTo, discardTo, reviewTo,
// keepTo, leaveTo, backTo, confirmTo). Screens (fixtures/flow34-a.json) hold the text and the fixed routes. The form is built once
// with the page, so typing keeps focus; the messages, the dropdown and the buttons are rebuilt on each state.
// Business rules: only accepted stock is placed; the source scan must be the receiving bay and the destination scan must match the
// selected destination; the quantity is whole units from 1 to the units still at receiving; a destination whose storage is now
// ambient cannot take chilled stock, so its placement cannot be reviewed. Not built here (no frame in this group): the quantity and
// destination-scan messages, and a saving state (Confirm goes straight to the result).
import {mount} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, breadcrumb, toast, dialog, emptyBlock, dropdown} from '../../components/ui.js';
import {overviewCard, locationRow, relatedCard} from '../../components/record.js';
import {sectionNav} from '../../components/section-nav.js';
import {openDialogById, openDropdownById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFormHtml, setScanField, setScanHelp} from '../../components/scan-form.js';

const RULE = {count: /^\d{1,6}$/};
const fill = (text, v) => text.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));

// Builds the page's shell once. The form's fields are part of the shell, so typing keeps focus.
let built = false;
function buildShell(d, route) {
  const form = scanFormHtml(d.screens.form, {task: d.task, productLot: `${d.product} · ${d.lot}`, source: d.source.name, expiry: d.expiry});
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div id="sections" hidden></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    form +
    `</div>` +
    `<div id="related" class="related-slot"></div>` +
    `<div class="form-footer" id="footer"></div>` +
    `<div id="dialog-slot"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: d.crumb, user: d.user.name, who: d.user.who, content, demoBadge: false});
  bindShell();
  built = true;
}

// The state's own view, with the query values (src, dest, qty, destScan) taking precedence, as the other putaway links pass them.
function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || '',
    src: String(pick('src', p.src ?? '')).trim(),
    dest: pick('dest', p.dest ?? 'cold'),
    qty: String(pick('qty', p.qty ?? '')).trim(),
    destScan: String(pick('destScan', p.destScan ?? '')).trim(),
    placed: Number(p.placed) || 0,
    menu: !!p.menu,
    storage: !!p.storage,
    dialog: p.dialog || null,
    toast: !!p.toast,
    routes: p,
  };
}

function render({route, found, params}) {
  return loadJson('flow34-a.json').then(d => {
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    show('body', false); show('form-view', false); show('sections', false);
    for (const id of ['body', 'footer', 'related', 'sections', 'crumbs', 'dialog-slot']) el(id).innerHTML = '';
    el('toast-slot').innerHTML = '';
    el('title').textContent = ''; el('sub').textContent = d.branch;

    if (!found || !found.state.view || !d.screens[found.state.view.screen]) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }

    const v = resolveView(found, params);
    const S = d.screens[v.screen];
    const dest = d.destinations[v.dest] || d.destinations.cold;
    const sourceOk = v.src === d.source.code;
    const destOk = v.destScan === dest.code;
    const n = Number(v.qty) || 0;
    const qtyOk = RULE.count.test(v.qty) && n >= 1 && n <= d.accepted;
    const storageHit = v.storage && v.dest === 'shelf';
    const valid = sourceOk && destOk && qtyOk && !storageHit;
    const q = {src: v.src, dest: v.dest, qty: v.qty, destScan: v.destScan};

    if (S.type === 'list') {
      el('page').className = 'list-page';
      el('title').textContent = S.title;
      el('crumbs').innerHTML = breadcrumb([{label: S.crumbs[0], route: S.crumbRoute}, {label: S.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = locationRow({name: S.row.name, meta: S.row.meta, summary: S.row.summary, action: S.row.action, route: S.row.route});
      if (S.related) el('related').innerHTML = relatedCard({title: S.related.title, items: S.related.items});
      el('sections').innerHTML = sectionNav('inventory', 'putaway'); show('sections', true);
      if (v.toast) el('toast-slot').innerHTML = toast(S.toast);
    } else if (S.type === 'detail') {
      el('page').className = 'form-page';
      el('title').textContent = S.title;
      el('crumbs').innerHTML = breadcrumb([{label: S.crumbs[0], route: S.crumbRoute}, {label: S.crumbs[1]}]);
      show('body', true);
      el('body').innerHTML = overviewCard({title: S.card, facts: S.facts.map(([label, value]) => ({label, value}))});
      const secondary = S.buttons.filter(b => !b.primary).map(b => button({label: b.label, route: b.route})).join('');
      const primary = S.buttons.filter(b => b.primary).map(b => button({label: b.label, variant: 'primary', route: b.route})).join('');
      el('footer').innerHTML = (secondary ? `<div class="btn-row">${secondary}</div>` : '') + primary;
    } else if (S.type === 'review') {
      el('page').className = 'form-page';
      el('title').textContent = S.title;
      el('crumbs').innerHTML = breadcrumb([{label: S.crumbs[0], route: v.routes.backTo}, {label: S.crumbs[1]}]);
      show('body', true);
      const vals = {productCode: d.productCode, lot: d.lot, source: d.source.name, dest: dest.name, move: n,
        after: d.accepted - v.placed - n, destAfter: v.placed + n, expiry: d.expiry};
      el('body').innerHTML = overviewCard({title: S.card, facts: S.facts.map(([label, value]) => ({label, value: fill(value, vals)}))});
      el('footer').innerHTML = `<div class="btn-row">${button({label: S.back, route: v.routes.backTo, query: q})}</div>` +
        button({label: S.confirm, variant: 'primary', route: v.routes.confirmTo, disabled: !valid});
    } else if (S.type === 'form') {
      el('page').className = 'form-page';
      el('title').textContent = S.title;
      el('crumbs').innerHTML = breadcrumb([{label: S.crumbs[0], route: S.crumbRoute}, {label: S.crumbs[1]}]);
      show('form-view', true);
      const root = el('form-view');
      // The destination: the shared dropdown. In the storage change the menu names the shelf as ambient, and the trigger keeps its name.
      el('dest-slot').innerHTML = dropdown({id: 'dest', label: S.destination, param: 'dest', value: v.dest, radio: true,
        options: [{value: 'cold', label: d.destinations.cold.name}, {value: 'shelf', label: v.storage ? d.destinations.shelf.menuName : d.destinations.shelf.name, disabled: v.storage}]});
      if (v.storage) {
        el('dest-trigger').querySelector('.dd-value').textContent = dest.name;
        el('dest-trigger').setAttribute('aria-label', `${S.destination}, ${dest.name}`);
      }
      if (v.menu) openDropdownById('dest');
      el('dest-error').hidden = !storageHit;
      el('dest-error').textContent = storageHit ? S.storage : '';
      el('dest-field').classList.toggle('has-error', storageHit);
      // Messages: the wrong source scan, and the helper while a scan is missing.
      setScanField(root, 'qty', '');
      setScanField(root, 'src', v.src !== '' && !sourceOk ? S.wrongSource : '');
      setScanField(root, 'destScan', '');
      setScanHelp(root, v.destScan !== '' ? '' : sourceOk ? S.helpDest : S.helpSource);
      if (document.activeElement !== el('qty')) el('qty').value = v.qty;
      if (document.activeElement !== el('src')) el('src').value = v.src;
      if (document.activeElement !== el('destScan')) el('destScan').value = v.destScan;
      el('banner').innerHTML = storageHit ? `<div class="notice-outline is-in-card" role="alert" tabindex="-1">${esc(S.storageBanner)}</div>` : '';
      // Cancel with a scan made asks first (the discard state); with no scan it leaves at once.
      const scanned = v.src !== '' || v.destScan !== '';
      el('footer').innerHTML = `<div class="btn-row">${button({label: S.cancel, route: scanned ? v.routes.discardTo : v.routes.cancelTo, query: scanned ? q : null})}</div>` +
        button({label: S.review, variant: 'primary', route: v.routes.reviewTo, query: q, disabled: !valid});
      if (v.dialog === 'discard') {
        const x = S.discard;
        el('dialog-slot').innerHTML = dialog({id: 'discard-dialog', title: x.title, body: `<p>${esc(x.text)}</p>`,
          actions: button({label: x.keep, route: v.routes.keepTo, query: q}) + button({label: x.leave, variant: 'danger', route: v.routes.leaveTo})});
        openDialogById('discard-dialog');
      }
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: 'f34.a-shelf-draft', render});
