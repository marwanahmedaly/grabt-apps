// Business details (flow 22): the edit form, the invalid and failed states, the review, and the save.
// Frames: 257:503135 (edit), 257:503856 (invalid), 257:504142 (failed), 257:504426 (review); saving completes to the
// settings home with a toast (f22.business-saved). Business rules: the trading name is required; the timezone and the
// currency are explicit choices, shown in their fields. The form is built once, so typing keeps focus. The values travel in
// the URL, so a draft survives moves between states (goTo clears the query, so every move passes the values again).
// The business logo: the draft names its logo in the URL (logo=sample, none or upload). The picture field and its file handling are
// shared (components/picture.js). A file the manager picks is kept for this draft in the browser, so the review and Back keep it.
// A file that is not a PNG, JPG or SVG, or that cannot be kept, leaves the logo as it was and shows its field error (logoError=type or store).
import {mount, goTo} from '../../components/app.js';
import {esc, button, breadcrumb, dropdown, emptyBlock, pictureTile, notice} from '../../components/ui.js';
import {part, panel} from '../../components/retail-parts.js';
import {factsPanel, formCard} from '../../components/list-parts.js';
import {loadCtx, buildFrame, showMain} from '../team/team-frame.js';
import {statusIcon} from '../../components/icons.js';
import {loadJson} from '../../components/data.js';
import {businessOf, saveBusiness} from '../../components/settings-data.js';
import {loadTeam} from '../../components/team-data.js';
import {CURRENT_USER} from '../../components/demo-data.js';
import {PICTURE_TYPES, readPicture, keepPicture, keptPicture, pictureFieldHtml, pictureActionsHtml, bindPicture, initialsOf} from '../../components/picture.js';

const HOME = 'f16.settings-home';
const EDIT = 'f22.business-edit';
const REVIEW = 'f22.business-review';
const SAVING = 'f22.business-saving';
const SAVED = 'f22.business-saved';
const KEYS = ['name', 'type', 'tz', 'currency', 'email', 'logo'];
const LOGO_SOURCES = ['sample', 'none', 'upload'];
const LOGO_ERRORS = ['type', 'store'];
const LOGO_DRAFT_KEY = 'grabt.businessLogo.draft';
const LOGO_KEPT_KEY = 'grabt.businessLogo.saved';
const FILE = 'business-setup.json';

let bound = false;
// The screen as it was last drawn (its route, draft values and copy), so the file picker can move on from it.
let current = null;

// The page is built once, so typing keeps the focus in its field.
function buildPage(d) {
  const f = d.details;
  const fields = '<div class="form-grid tight-cols">' +
    pictureFieldHtml({prefix: 'logo', label: f.fields.logo, help: f.logoHelp, className: 'form-field span-all'}) +
    '<div class="form-field" id="f-name"><label for="name">' + esc(f.fields.name) + '</label>' +
    '<input class="input" id="name" data-param="name" autocomplete="organization">' +
    `<span class="field-icon">${statusIcon('warning')}</span>` +
    '<p class="field-error" id="name-error" hidden></p></div>' +
    '<div class="form-field" id="f-type"></div>' +
    '<div class="form-field" id="f-tz"></div>' +
    '<div class="form-field" id="f-currency"></div>' +
    `<div class="form-field" id="f-email"><label for="email">${esc(f.fields.email)}</label>` +
    '<input class="input" id="email" data-param="email" autocomplete="email"></div>' +
    '</div><div id="banner"></div>';
  showMain('<div id="crumbs"></div>' +
    '<div class="page-head"><div><h1 id="title"></h1><p id="sub"></p></div></div>' +
    `<div class="stack" id="form-wrap">${formCard(f.cardTitle, fields)}</div>` +
    '<div class="stack" id="review-wrap" hidden></div>' +
    '<div class="form-footer" id="footer"></div>');
  if (!bound) {
    bindPicture('logo', file => {
      if (current) pickLogo(file);
    });
    bound = true;
  }
}

// The state's preset values, overridden by URL values (the draft).
function valuesFor(view, params, d) {
  const preset = view.values || {};
  const out = {};
  for (const k of KEYS) {
    if (params.has(k)) out[k] = params.get(k);
    else out[k] = preset[k] !== undefined ? preset[k] : d.details.defaults[k];
  }
  if (!LOGO_SOURCES.includes(out.logo)) out.logo = d.details.defaults.logo;
  return out;
}

// The message for the logo field: a refused file (type), or a logo that could not be kept (store). Empty when there is none.
function logoErrorFor(view, params) {
  const value = params.has('logoError') ? params.get('logoError') : (view.logoError || '');
  return LOGO_ERRORS.includes(value) ? value : '';
}

// Keeps a typed value: a field with focus is not written over.
function setIfNotFocused(id, value) {
  const input = document.getElementById(id);
  if (document.activeElement !== input && input.value !== value) input.value = value;
}

function draftQuery(v) {
  return {name: v.name, type: v.type, tz: v.tz, currency: v.currency, email: v.email, logo: v.logo};
}

// The image the draft shows: the sample logo on file, the logo kept for this draft, or none (an empty string).
function logoSource(v, d) {
  if (v.logo === 'sample') return new URL('../../fixtures/' + d.details.sampleLogo, import.meta.url).href;
  if (v.logo === 'upload') return keptPicture(LOGO_DRAFT_KEY) || keptPicture(LOGO_KEPT_KEY);
  return '';
}

// Which logo fact the review shows: the draft's logo when there is an image for it, otherwise none.
function logoKind(v, src) {
  return src ? v.logo : 'none';
}

// A file picked on the edit form. A PNG, JPG or SVG is kept for this draft, and the screen moves on to the uploaded logo. Any other
// file keeps the logo as it was and shows the field error.
async function pickLogo(file) {
  const {route, v} = current;
  const draft = draftQuery(v);
  if (!PICTURE_TYPES.includes(file.type)) {
    goTo(route, {...draft, logoError: 'type'});
    return;
  }
  let picture = '';
  try {
    picture = await readPicture(file);
  } catch (err) {
    goTo(route, {...draft, logoError: 'type'});
    return;
  }
  if (!keepPicture(LOGO_DRAFT_KEY, picture)) {
    goTo(route, {...draft, logoError: 'store'});
    return;
  }
  goTo(route, {...draft, logo: 'upload'});
}

function render({route, found, params}) {
  return Promise.all([loadCtx(), loadJson(FILE)]).then(([ctx, d]) => {
    d.details.defaults = {...d.details.defaults, ...businessOf()};
    buildFrame(ctx, route);
    if (!document.getElementById('form-wrap')) buildPage(d);
    const el = id => document.getElementById(id);
    const f = d.details;
    if (!found || !found.state.view) {
      current = null;
      el('form-wrap').hidden = true;
      el('crumbs').innerHTML = '';
      el('title').textContent = f.title;
      el('sub').textContent = '';
      el('review-wrap').hidden = false;
      el('review-wrap').innerHTML = emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route});
      el('footer').innerHTML = '';
      document.body.dataset.ready = 'true';
      return;
    }
    const view = found.state.view;
    const v = valuesFor(view, params, d);
    current = {route, v, d};
    const src = logoSource(v, d);
    const logoTileHtml = pictureTile({src, label: src ? f.logoAlt : f.logoEmpty, initials: initialsOf(v.name)});
    const review = view.page === 'review' || !!view.saving;
    el('form-wrap').hidden = review;
    el('review-wrap').hidden = !review;
    el('crumbs').innerHTML = breadcrumb([{label: d.crumbRoot, route: HOME},
      {label: review ? f.reviewTitle : f.crumb}]);
    el('title').textContent = review ? f.reviewTitle : f.title;
    el('sub').textContent = `${businessOf().name} · 18 Oct 2026`;
    const cancel = button({label: f.cancel, variant: 'secondary', route: HOME});

    if (review) {
      if (view.saving && params.get('run') === '1') {
        const picture = v.logo === 'upload' ? keptPicture(LOGO_DRAFT_KEY) : '';
        if (picture) keepPicture(LOGO_KEPT_KEY, picture);
        const r = saveBusiness(v, CURRENT_USER, loadTeam());
        goTo(r.error ? REVIEW : SAVED, r.error ? {...draftQuery(v), denied: r.error} : {});
        return;
      }
      el('review-wrap').innerHTML = (params.get('denied') ? notice({title: 'Not saved', text: params.get('denied'), tone: 'danger'}) : '') +
        part('review', f.reviewCardTitle, f.reviewText, panel(logoTileHtml) + factsPanel([
          [f.reviewFacts.logo, f.logoFacts[logoKind(v, src)]],
          [f.reviewFacts.name, v.name],
          ['Business type', v.type],
          [f.reviewFacts.tz, v.tz],
          [f.reviewFacts.currency, v.currency],
          [f.reviewFacts.email, v.email],
        ]));
      const back = button({label: f.back, variant: 'secondary', route: EDIT, query: draftQuery(v)});
      const primary = view.saving
        ? button({label: f.saving, variant: 'primary', disabled: true, busy: true})
        : button({label: f.save, variant: 'primary', route: SAVING, query: {...draftQuery(v), run: '1'}});
      el('footer').innerHTML = back + primary;
    } else {
      // The fields are built once; only their state and the messages are updated here.
      setIfNotFocused('name', v.name);
      setIfNotFocused('email', v.email);
      // The logo: its tile follows the draft's logo. Replace and Remove show only when a logo is there; a refused file, or a logo that
      // could not be kept, shows its message under the field.
      el('logo-tile').innerHTML = logoTileHtml;
      el('logo-actions').innerHTML = pictureActionsHtml({prefix: 'logo', hasPicture: !!src, add: f.logoAdd, replace: f.logoReplace,
        removeHtml: button({label: f.logoRemove, variant: 'secondary', route, query: {...draftQuery(v), logo: 'none'}})});
      const logoErr = logoErrorFor(view, params);
      el('logo-error').textContent = logoErr === 'type' ? f.logoInvalid : logoErr === 'store' ? f.logoNotKept : '';
      el('logo-error').hidden = logoErr === '';
      const nameEmpty = v.name.trim() === '';
      const nameError = !!view.invalid || (params.has('name') && nameEmpty);
      el('f-name').classList.toggle('has-error', nameError);
      el('name').setAttribute('aria-invalid', String(nameError));
      el('name-error').hidden = !nameError;
      el('name-error').textContent = nameError ? f.invalidField : '';
      // The type was set at sign up; only Grabt changes it.
      el('f-type').innerHTML = `<p class="field-label">Business type</p><p>${esc(businessOf().type)}</p><p class="field-help">To change it, ask Grabt.</p>`;
      el('f-tz').innerHTML = `<label for="tz-trigger">${esc(f.fields.tz)}</label>` +
        dropdown({id: 'tz', label: f.fields.tz, options: f.timezones.map(x => ({value: x, label: x})), value: v.tz, param: 'tz'});
      el('f-currency').innerHTML = `<label for="currency-trigger">${esc(f.fields.currency)}</label>` +
        dropdown({id: 'currency', label: f.fields.currency, options: f.currencies.map(x => ({value: x, label: x})), value: v.currency, param: 'currency'});
      let banner = '';
      if (view.error) banner = notice({title: 'Not saved', text: f.errorBox, tone: 'danger'});
      el('banner').innerHTML = banner;
      el('banner').hidden = banner === '';
      if (view.error) {
        el('footer').innerHTML = cancel + button({label: f.retry, variant: 'primary', route: REVIEW, query: draftQuery(v)});
      } else {
        el('footer').innerHTML = cancel + button({label: f.review, variant: 'primary', route: REVIEW, query: draftQuery(v), disabled: nameError});
      }
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: EDIT, render});
