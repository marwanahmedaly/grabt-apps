// Component gallery: every shared component in one place, built with the same code the screens use.
// Dev page for review and tests. Not an app screen; it is not in flows.json.
import {button, chip, metricCard, emptyBlock, toast, dropdown, dialog, tabs, formField, table, pager, loadingBlock} from './ui.js';
import {formPage, confirmationPage} from './patterns.js';
import {bindInteractions} from './interactions.js';

const section = (title, html) => `<section class="gallery-section"><h2>${title}</h2>${html}</section>`;

const sample = [
  {value: 'all', label: 'All statuses'}, {value: 'at-risk', label: 'Expiring soon'}, {value: 'expired', label: 'Expired'},
];

document.getElementById('gallery').innerHTML = [
  section('Buttons', `<div class="row-of">
    ${button({label: 'Primary action', variant: 'primary'})}
    ${button({label: 'Secondary action', variant: 'secondary'})}
    ${button({label: 'Secondary compact', variant: 'secondary', compact: true})}
    ${button({label: 'Disabled', variant: 'secondary', disabled: true})}</div>`),
  section('Chips', `<div class="row-of">${chip('warning', 'Expiring soon')}${chip('success', 'Healthy')}${chip('danger', 'Expired')}${chip('neutral', 'Missing expiry date')}</div>`),
  section('Metric card', `<div class="cards">${metricCard('Batches in stock', 10)}</div>`),
  section('Dropdown', `<div class="gallery-dd">${dropdown({id: 'gal-dd', label: 'Status', options: sample, value: 'all', param: ''})}</div>`),
  section('Tabs', tabs({id: 'gal-tabs', label: 'Batch views', items: [
    {label: 'Batches', panel: '<p>Batch list panel.</p>'},
    {label: 'History', panel: '<p>History panel.</p>'},
  ]})),
  section('Form field', `<div class="gallery-form">
    ${formField({id: 'gal-ok', label: 'Product code', value: 'YOG-018', helper: 'Use the code on the label.'})}
    ${formField({id: 'gal-err', label: 'Expiry date', value: '31 Feb', error: 'Enter a real date.'})}</div>`),
  section('Dialog', `<button class="btn btn-secondary" type="button" data-dialog-open="gal-dialog">Open dialog</button>
    ${dialog({id: 'gal-dialog', title: 'Discard unsaved stock?', body: '<p>Your entries will be lost.</p>',
      actions: '<button class="btn btn-secondary" type="button" data-dialog-close>Keep editing</button><button class="btn btn-primary" type="button" data-dialog-close>Discard</button>'})}`),
  section('Empty block', emptyBlock({title: 'No stock yet', text: 'Add stock to start tracking batches.', action: button({label: 'Add stock', variant: 'primary'})})),
  section('Loading', loadingBlock('Loading batches…')),
  section('Table and pager', table({label: 'Sample batches', head: ['Product / batch', 'On hand', 'Status'], rows: [
      [`<div><div class="name">Fresh milk</div><div class="sub">MIL-021 · Dairy</div></div>`, `<div class="qty">30</div>`, `<div>${chip('success', 'Healthy')}</div>`],
      [`<div><div class="name">Bananas</div><div class="sub">BAN-009 · Produce</div></div>`, `<div class="qty">50</div>`, `<div>${chip('warning', 'Expiring soon')}</div>`],
    ]}) + `<nav class="pager">${pager({summary: '1–2 of 2 batches', prev: button({label: 'Previous', variant: 'secondary', compact: true, disabled: true}), next: button({label: 'Next', variant: 'secondary', compact: true, disabled: true}), pages: 1, page: 1})}</nav>`),
  section('Form page', formPage({title: 'Add stock', sub: 'Al Olaya branch', fields: formField({id: 'gal-form-qty', label: 'Quantity', value: '12'}),
    primary: button({label: 'Save stock', variant: 'primary'}), secondary: button({label: 'Cancel', variant: 'secondary'})})),
  section('Confirmation page', confirmationPage({title: 'Stock saved', text: 'Cheddar has been added to Al Olaya branch.', action: button({label: 'Back to inventory', variant: 'primary'})})),
  section('Toast', toast('Stock saved.', {inline: true})),
].join('');

bindInteractions();
document.body.dataset.ready = 'true';
