// Import products: flow 20 (optional onboarding import) and flow 21 (import products) share this page.
// Each state is one composition, as in Figma: upload (choose a file), review (check the rows), or importing.
// The result states (latest import) are the product list: they open products.html (see flows.json).
// Saving resolves when the fixture result loads, never on a timer. ?outcome=fail makes the import fail;
// a saving state stays on screen unless the import button adds run=1.
import {categoryNames} from '../../components/alert-days.js';
import {loadJson} from '../../components/data.js';
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {esc, button, linkAction, table, dropdown} from '../../components/ui.js';
import {pageHead, wide, upload as uploadPart} from '../../components/retail-parts.js';
import {openDropdownById} from '../../components/interactions.js';

const DEFAULT_ROUTE = 'f21.upload-a-product-csv';
const LIST_ROUTE = 'f12.browse-products';
const RESULT = 'f21.products-imported-with-confirmation-toast';
const CATEGORIES = categoryNames();

let dataPromise = null;
function loadData() {
  if (!dataPromise) {
    dataPromise = loadJson('import-products.json');
  }
  return dataPromise;
}

let built = false;
let chosen = ''; // the name of the file taken, shown over the review
function buildShell(d, route) {
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + d.branch, user: 'Manager', content: '<div id="content"></div>'});
  bindShell();
  built = true;
}

// Review is one table (owner, 25 Nov 2026): a row per product with its fields in line, so a long file stays scannable. A row's error shows
// under its field. Fields keep an accessible name that includes the row number.
function importRow(d, view, index) {
  const e = d.errors;
  const r = d.rows[index];
  const row2 = index === 1;
  const n = index + 1;
  const name = row2 && view.row2 === 'name' ? '' : r.name;
  const barcode = row2 && view.row2 === 'duplicate' ? e.duplicateBarcode : r.barcode;
  const nameError = row2 && view.row2 === 'name' ? e.nameField : '';
  const categoryError = row2 && view.row2 === 'category' ? e.categoryField : '';
  const categoryValue = row2 && view.row2 === 'category' ? '' : r.category;
  const barcodeError = row2 && view.row2 === 'duplicate'
    ? `${esc(e.duplicateField.replace(' Fresh yogurt.', ' '))}${linkAction({route: 'f12.view-product-details', query: {product: 'P-001'}, label: 'Fresh yogurt', sr: ', open the product'})}.` : '';
  const cell = (id, label, value, error) =>
    `<div class="form-field${error ? ' has-error' : ''}"><label class="sr-only" for="${id}">${esc(label)} for row ${n}</label>` +
    `<input class="input" id="${id}" value="${esc(value)}"${error ? ` aria-invalid="true" aria-describedby="${id}-error"` : ''}>` +
    (error ? `<p class="field-error" id="${id}-error">${error}</p>` : '') + `</div>`;
  return [
    `<div class="row-num">${n}</div>`,
    `<div data-label="Product name">${cell(`row${n}-name`, 'Product name', name, esc(nameError))}</div>`,
    `<div data-label="Barcode">${cell(`row${n}-barcode`, 'Barcode', barcode, barcodeError)}</div>`,
    `<div data-label="Category"><div class="form-field${categoryError ? ' has-error' : ''}">` +
      dropdown({id: `row${n}-category`, label: `Category for row ${n}`, options: CATEGORIES.map(x => ({value: x, label: x})), value: categoryValue, placeholder: 'Choose category'}) +
      (categoryError ? `<p class="field-error">${esc(categoryError)}</p>` : '') + `</div></div>`,
  ];
}

function content(d, view) {
  const e = d.errors;
  const onboard = view.mode === 'onboard';
  const pre = onboard ? 'f20' : 'f21';
  const head = onboard ? d.onboard : d.import;
  const upload = view.importPrimary === false && !view.row2 && !view.saving;

  // One outlined message (Figma): neutral while the import runs, red for a problem with the file or the rows.
  const text = view.saving ? d.importing
    : view.banner === 'format' ? e.format
    : view.banner === 'empty' ? e.empty
    : view.banner === 'columns' ? e.columns
    : view.banner === 'failed' ? e.failed
    : view.banner === 'name' ? e.name
    : view.banner === 'category' ? e.category
    : view.banner === 'duplicate' ? e.duplicate : '';
  // A problem message (role alert) is focusable, so the page can move focus to it (WCAG 3.3.1, see render).
  const message = text ? `<div class="notice-outline${view.saving ? ' is-neutral' : ''}" role="${view.saving ? 'status' : 'alert'}"${view.saving ? '' : ' tabindex="-1"'}>${esc(text)}</div>` : '';

  // The file: our upload, with the template to start from. A file taken goes on to the review.
  const fileName = view.file === 'xlsx' ? e.formatFile : view.file === 'empty' ? e.emptyFile : view.file === 'columns' ? d.file : '';
  const uploadCard = `<section class="form-card"><h2 class="card-title">Your file</h2>` +
    `<p class="card-text">${esc(d.uploadDesc)}</p>` +
    `<div class="form-field">${uploadPart({id: 'imp-file', label: 'File of products', types: ['csv'], typesText: 'CSV', max: 1, files: fileName ? [{name: fileName}] : [],
      onAdd: ([file]) => { chosen = file.name; goTo(pre + '.reviewed-file-ready-to-import'); }})}` +
    `<p class="field-help"><a class="text-link" href="../../fixtures/files/product-import-template.csv" download>${esc(d.downloadTemplate)}</a></p></div></section>`;

  // Review: one table at the full width, a row for each product.
  const review = wide('rows', `Review ${d.rows.length} products`, d.reviewHelp,
    table({label: 'Rows to import', head: ['Row', 'Product name', 'Barcode (optional)', 'Category'], className: 'cols-import',
      rows: d.rows.map((_, i) => importRow(d, view, i))}));

  // Footer: onboarding has Skip for now (no Cancel); the import has Cancel. Both go back to the product list.
  const left = onboard
    ? button({label: d.onboard.skip, variant: 'secondary', compact: true, route: LIST_ROUTE, disabled: !!view.saving})
    : button({label: 'Cancel', variant: 'secondary', compact: true, route: LIST_ROUTE, disabled: !!view.saving});
  let primary;
  if (view.saving) primary = button({label: 'Importing…', variant: 'primary', disabled: true, busy: true});
  else if (upload) primary = button({label: view.file && view.file !== 'none' ? 'Choose another file' : 'Choose CSV file', variant: 'primary', id: 'imp-choose', lead: 'upload'});
  else primary = button({label: 'Import 2 products', variant: 'primary', route: pre + '.import-in-progress', query: {run: '1'}, disabled: !view.importPrimary});

  // The upload is a form of its own; the review is a table on the page with its buttons under it.
  return `<div class="record-page">` + pageHead({back: {label: 'Products', route: LIST_ROUTE}, title: head.title, lead: upload ? head.sub : chosen || d.file}) +
    (upload ? `<div>${message}${uploadCard}<div class="form-footer">${left}${primary}</div></div>`
      : message + review + `<div class="btn-row end-actions">${left}${primary}</div>`) + `</div>`;
}

function render({route, found, params}) {
  return loadData().then(d => {
    if (!built) buildShell(d, route);
    const main = document.getElementById('content');
    if (!found || !found.state.view) {
      main.innerHTML = `<div class="empty-block" role="status" data-not-built="${esc(route)}"><h2>Screen not built yet</h2><p>Route: ${esc(route)}</p></div>`;
      document.body.dataset.ready = 'true';
      return;
    }
    const view = found.state.view;
    main.innerHTML = content(d, view);
    document.getElementById('imp-choose')?.addEventListener('click', () => document.getElementById('imp-file').click());
    if (view.overlay === 'category') openDropdownById('row2-category');
    if (view.saving && params.get('run') === '1') {
      const fail = params.get('outcome') === 'fail' || d.outcome === 'fail';
      const pre = view.mode === 'onboard' ? 'f20' : 'f21';
      goTo(fail ? pre + '.import-fails-retry' : RESULT);
      return;
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: DEFAULT_ROUTE, render});
