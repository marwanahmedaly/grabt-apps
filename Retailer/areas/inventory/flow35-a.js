// Move stock: flow 35 (Inventory), states f35.a-*: the four frames of group A (293:538552, 293:538836, 294:579453, 294:579741 at 1440).
// The Movement details form is the one on the movements page (components/scan-form.js). The destination dropdown is open or closed by
// the state (menu). A state's view holds its values (src, destScan, dest, qty) and its menu flag; the text is in
// fixtures/flow35-a.json. The destination options are the shelf and the cold room, which is the source (listed in Figma as greyed).
// Only the shelf can be moved to, so Review stays off for any other destination. Cancel goes to the movements page's detail when
// nothing is changed, and to its discard dialog otherwise (the same rule as the movements page).
// The form is built once with the page, so typing keeps focus; the help line, the dropdown and the buttons are set on each state.
import {mount} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {button, breadcrumb, dropdown, emptyBlock} from '../../components/ui.js';
import {openDropdownById} from '../../components/interactions.js';
import {loadJson} from '../../components/data.js';
import {scanFormHtml, setScanField, setScanHelp} from '../../components/scan-form.js';

// Route IDs (flows.json): the warehouse stock list, the movement detail, the discard dialog and the review on the movements page.
const R = {
  stock: 'f35.move-stock',
  detail: 'f35.move-detail',
  discard: 'f35.move-discard',
  review: 'f35.move-review',
};
const COUNT = /^\d{1,6}$/;

// Builds the page's shell once. The form's fields are part of the shell, so typing keeps focus.
let built = false;
function buildShell(d, route) {
  const form = scanFormHtml(d.screens.f35aMoveForm, {task: d.task, productLot: `${d.product} · ${d.lot}`, source: d.source.name, expiry: d.expiry});
  const content =
    `<div class="form-page" id="page">` +
    `<div id="crumbs"></div>` +
    `<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>` +
    `<div class="stack page-stack">` +
    `<div id="body" class="stack page-stack"></div>` +
    form +
    `</div>` +
    `<div class="form-footer" id="footer"></div>` +
    `</div>`;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: d.crumb, user: d.user.name, who: d.user.who, content, demoBadge: false});
  bindShell();
  built = true;
}

// The state's own view: the query values (src, destScan, dest, qty) take precedence, as the movements page reads them.
function resolveView(found, params) {
  const p = (found && found.state.view) || {};
  const pick = (k, f) => (params.has(k) ? params.get(k) : (p[k] ?? f));
  return {
    screen: p.screen || '',
    src: String(pick('src', p.src ?? '')).trim(),
    dest: pick('dest', p.dest ?? 'shelf'),
    qty: String(pick('qty', p.qty ?? '')).trim(),
    destScan: String(pick('destScan', p.destScan ?? '')).trim(),
    menu: !!p.menu,
  };
}

function render({route, found, params}) {
  return loadJson('flow35-a.json').then(d => {
    if (!built) buildShell(d, route);
    const el = id => document.getElementById(id);
    const show = (id, on) => { el(id).hidden = !on; };
    show('body', false); show('form-view', false);
    for (const id of ['body', 'footer', 'crumbs']) el(id).innerHTML = '';
    el('title').textContent = '';
    el('sub').textContent = d.branch;

    if (!found || !found.state.view || !d.screens[found.state.view.screen]) {
      show('body', true);
      el('body').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('body').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }

    const v = resolveView(found, params);
    const S = d.screens[v.screen];
    const shelf = d.destinations.shelf;
    const sourceOk = v.src === d.source.code;
    const destIsShelf = v.dest === 'shelf';
    const destOk = v.destScan === shelf.code;
    const n = Number(v.qty) || 0;
    const qtyOk = COUNT.test(v.qty) && n >= 1 && n <= d.available;
    const valid = sourceOk && destIsShelf && destOk && qtyOk;
    const q = {src: v.src, qty: v.qty, destScan: v.destScan};
    const dirty = v.qty !== '' || v.src !== '' || v.destScan !== '';

    el('page').className = 'form-page';
    el('title').textContent = S.title;
    el('crumbs').innerHTML = breadcrumb([{label: S.crumbs[0], route: R.stock}, {label: S.crumbs[1]}]);
    show('form-view', true);
    // The destination: the shared dropdown, with the shelf and the cold room (the source). It is open only when the state says so.
    el('dest-slot').innerHTML = dropdown({id: 'dest', label: S.destination, param: 'dest', value: v.dest, radio: true,
      options: [{value: 'shelf', label: shelf.name}, {value: 'cold', label: d.destinations.cold.name, disabled: true}]});
    if (v.menu) openDropdownById('dest');
    // Messages: none in these frames. The helper line says what to scan next (the source first, then the selected destination).
    const root = el('form-view');
    setScanField(root, 'qty', '');
    setScanField(root, 'src', '');
    setScanField(root, 'destScan', '');
    setScanHelp(root, v.destScan !== '' ? '' : sourceOk ? S.destHelp : S.sourceHelp);
    if (document.activeElement !== el('qty')) el('qty').value = v.qty;
    if (document.activeElement !== el('src')) el('src').value = v.src;
    if (document.activeElement !== el('destScan')) el('destScan').value = v.destScan;
    el('footer').innerHTML = `<div class="btn-row">${button({label: S.cancel, route: dirty ? R.discard : R.detail, query: q})}</div>` +
      button({label: S.review, variant: 'primary', route: R.review, query: q, disabled: !valid});
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: 'f35.a-menu-draft', render});
