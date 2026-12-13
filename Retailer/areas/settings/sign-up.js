// Sign up (flow 18). An auth screen: no app shell. Approved with the business type designs on 12 December 2026 (PLAN-merge-20261212.md):
// the account first (details, then the code sent to the phone), then the business (its type and store name). Market and Pharmacy are ready
// at once. A Custom business sets its categories, units and warning days in three steps, and may skip them; it then uses the Market lists.
// The password never goes in the URL or in storage: the page writes only pw=ok or pw=no. Any code is accepted in the prototype.
import {mount, goTo, setParam, routeUrl} from '../../components/app.js';
import {authPage, authField, setFieldError, setFieldValue, showToggle, setPasswordVisible, phoneOf, phoneValid, SIGN_UP_PHONE} from '../../components/auth.js';
import {esc, button, linkAction, notice, toast} from '../../components/ui.js';
import {loadJson} from '../../components/data.js';
import {setActor} from '../../components/demo-data.js';
import {loadTeam} from '../../components/team-data.js';
import {choiceCards, icon} from '../../components/retail-parts.js';
import {startTrial, saveSetup, businessOf} from '../../components/settings-data.js';
import {TYPES, TYPE_TEXT, SUGGESTED_CATEGORIES, SUGGESTED_UNITS, WEIGHED_UNIT, LASTS, EARLY_MAX} from '../../components/business-types.js';

const FORM = 'f18.sign-up';
const INVALID = 'f18.sign-up-invalid';
const SAVING = 'f18.sign-up-saving';
const CODE = 'f18.sign-up-code';
const BUSINESS = 'f18.sign-up-business';
const SETUP = ['f18.sign-up-setup-1', 'f18.sign-up-setup-2', 'f18.sign-up-setup-3'];
const CREATED = 'f18.sign-up-created';
const SIGN_IN = 'f19.sign-in';
const HOME = 'f11.dashboard';
const ADD_PRODUCT = 'f13.add-a-product';
const MIN_PASSWORD = 8;
const FILE = 'auth.json';
const DRAFT = 'grabt.demo.signup-draft';

// What the steps have collected so far, kept for this tab. Never the password or the code.
const draft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT) || 'null') || {}; } catch (e) { return {}; } };
const keep = more => { try { sessionStorage.setItem(DRAFT, JSON.stringify({...draft(), ...more})); } catch (e) { /* no storage */ } };

// Which screen is on the page. The form keeps its fields while its states move; the other steps are drawn once.
let mode = null;
const show = html => { document.getElementById('app').innerHTML = html; };
const press = (id, fn) => document.getElementById(id).addEventListener('click', fn);
const primary = (label, id) => button({label, variant: 'primary', id});
const signInLine = t => `<p class="auth-line">${esc(t.haveAccount)}${linkAction({route: SIGN_IN, label: t.signInLink})}</p>`;

function buildForm(d) {
  const t = d.signUp;
  const body = authField({id: 'name', label: t.fields.name, param: 'name', autocomplete: 'name'}) +
    authField({id: 'phone', label: t.fields.phone, type: 'tel', param: 'phone', autocomplete: 'tel', helper: t.phoneHelp}) +
    authField({id: 'email', label: t.fields.email + ' (optional)', type: 'email', param: 'email', autocomplete: 'email', helper: t.emailHelp}) +
    authField({id: 'password', label: t.fields.password, type: 'password', helper: t.passwordHelp, autocomplete: 'new-password'}) +
    '<div id="show-slot"></div><div id="auth-banner" hidden></div>';
  const footer = `<div class="stack gap-16 start-items"><div id="auth-actions"></div>${signInLine(t)}</div>`;
  show(authPage({title: t.title, text: t.text, body, footer}));
  // The password's length is written as a flag only, so the primary button knows the form is complete.
  document.getElementById('password').addEventListener('input', e => {
    setParam('pw', e.target.value.length >= MIN_PASSWORD ? 'ok' : 'no', {replace: true});
  });
  mode = 'form';
}

function buildCode(d) {
  const t = d.signUp.code;
  show(authPage({title: t.title, text: `${t.text} ${draft().phone || 'your number'}.`, back: {route: FORM},
    body: authField({id: 'code', label: t.field, helper: t.help, autocomplete: 'one-time-code', inputmode: 'numeric'}),
    footer: `<div class="stack gap-16 start-items">${primary(t.primary, 'go-code')}<button class="text-button" type="button" id="resend">${esc(t.resend)}</button></div>`}));
  press('go-code', () => {
    const code = document.getElementById('code').value.trim();
    if (code && !/^\d{6}$/.test(code)) { setFieldError('code', t.error); return; }
    goTo(BUSINESS);
  });
  press('resend', () => toast(t.resent));
  mode = 'code';
}

function buildBusiness(d) {
  const t = d.signUp.business, was = draft();
  show(authPage({title: t.title, text: t.text, back: {route: CODE},
    body: `<div class="auth-fields"><div class="form-field" id="f-type">${choiceCards('type', d.signUp.fields.type, TYPES.map(x => ({value: x, title: x, note: TYPE_TEXT[x]})), was.type || '', {shown: true})}<p class="field-help">${esc(t.typeHelp)}</p><p class="field-error" id="type-error" hidden></p></div>` +
      authField({id: 'store', label: d.signUp.fields.store, autocomplete: 'organization'}) + '</div>',
    footer: primary(t.primary, 'go-business')}));
  setFieldValue('store', was.store || '');
  press('go-business', () => {
    const type = document.querySelector('#f-type input:checked')?.value || '', store = document.getElementById('store').value.trim();
    const bad = document.getElementById('type-error');
    bad.textContent = type ? '' : d.signUp.errors.type; bad.hidden = !!type;
    document.getElementById('f-type').classList.toggle('has-error', !type);
    setFieldError('store', store ? '' : d.signUp.errors.store);
    if (!type || !store) return;
    keep({type, store});
    startTrial({type, name: store});
    goTo(type === 'Custom' ? SETUP[0] : CREATED);
  });
  mode = 'business';
}

/* ---------- the three setup steps of a Custom business ---------- */
const picks = (name, label, list, on) => `<fieldset class="rt-picks"><legend class="field-label">${esc(label)}</legend><div class="rt-pick-list" id="${name}">${list.map(x => pick(name, x, on.includes(x))).join('')}</div></fieldset>`;
const pick = (name, x, on) => `<label class="rt-pick"><input type="checkbox" name="${name}" value="${esc(x)}"${on ? ' checked' : ''}><span>${esc(x)}</span></label>`;
const picked = name => [...document.querySelectorAll(`input[name="${name}"]:checked`)].map(i => i.value);
const adder = (id, label) => `<div class="auth-add">${authField({id, label})}${button({label: 'Add', variant: 'secondary', id: `add-${id}`})}</div>`;
const wrong = text => { const el = document.getElementById('setup-error'); el.textContent = text; el.hidden = !text; };
function bindAdder(id, group) {
  const add = () => {
    const box = document.getElementById(id), value = box.value.trim();
    const all = [...document.querySelectorAll(`input[name="${group}"]`)];
    const same = all.find(i => i.value.toLowerCase() === value.toLowerCase());
    if (!value) return setFieldError(id, 'Write a name first.');
    if (value.length > 30) return setFieldError(id, 'Keep the name under 30 characters.');
    setFieldError(id, '');
    if (same) same.checked = true; else document.getElementById(group).insertAdjacentHTML('beforeend', pick(group, value, true));
    box.value = '';
  };
  press(`add-${id}`, add);
  document.getElementById(id).addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
}

function buildSetup(step, d) {
  const t = d.signUp.setup[step - 1], was = draft(), skip = d.signUp.skip;
  const days = was.days || {early: LASTS[0][1], urgent: LASTS[0][2], lasts: LASTS[0][0]};
  const body = step === 1 ? picks('cats', 'Categories', [...new Set([...SUGGESTED_CATEGORIES, ...(was.categories || [])])], was.categories || []) + adder('newcat', 'Add your own')
    : step === 2 ? picks('units', 'Sold by', [...new Set([...SUGGESTED_UNITS, ...(was.units || [])])], was.units || []) + adder('newunit', 'Add your own') +
      `<label class="rt-tickline"><span class="rt-tick"><input type="checkbox" id="weight"${was.weight ? ' checked' : ''}><i aria-hidden="true">${icon('check')}</i></span><span>Some products are sold by weight. Adds Kilogram.</span></label>`
    : `<fieldset class="rt-picks"><legend class="field-label">How long your products last</legend><div class="rt-pick-list">${[...LASTS.map(([n]) => n), 'My own'].map(x => `<label class="rt-pick"><input type="radio" name="lasts" value="${x}"${x === days.lasts ? ' checked' : ''}><span>${x}</span></label>`).join('')}</div></fieldset>` +
      authField({id: 'early', label: 'Early warning, days before', helper: 'The batch shows Expiring.', inputmode: 'numeric'}) +
      authField({id: 'urgent', label: 'Urgent warning, days before', helper: 'The batch shows Urgent. A smaller number than the early one.', inputmode: 'numeric'});
  show(authPage({title: t.title, text: `Setup ${step} of 3 · ${t.text}`, back: {route: step === 1 ? BUSINESS : SETUP[step - 2]},
    body: `<div class="auth-fields">${body}<p class="field-error" id="setup-error" role="alert" hidden></p></div>`,
    footer: `<div class="stack gap-16 start-items">${primary(step === 3 ? 'Finish' : 'Continue', 'go-setup')}<button class="text-button" type="button" id="skip">${esc(skip)}</button></div>`}));
  if (step === 1) bindAdder('newcat', 'cats');
  if (step === 2) bindAdder('newunit', 'units');
  if (step === 3) {
    const early = document.getElementById('early'), urgent = document.getElementById('urgent');
    early.value = days.early; urgent.value = days.urgent;
    document.querySelectorAll('input[name="lasts"]').forEach(i => i.addEventListener('change', () => {
      const found = LASTS.find(x => x[0] === i.value);
      if (found) { early.value = found[1]; urgent.value = found[2]; wrong(''); }
    }));
    [early, urgent].forEach(i => i.addEventListener('input', () => { document.querySelector('input[name="lasts"][value="My own"]').checked = true; }));
  }
  press('skip', () => goTo(CREATED));
  press('go-setup', () => {
    if (step === 1) {
      const categories = picked('cats');
      if (categories.length < 2) return wrong('Choose at least 2 categories.');
      keep({categories}); return goTo(SETUP[1]);
    }
    if (step === 2) {
      const units = picked('units');
      if (!units.length) return wrong('Choose at least 1 unit.');
      keep({units, weight: document.getElementById('weight').checked}); return goTo(SETUP[2]);
    }
    const early = document.getElementById('early').value.trim(), urgent = document.getElementById('urgent').value.trim();
    const whole = x => /^\d{1,3}$/.test(x) && Number(x) > 0 && Number(x) <= EARLY_MAX;
    if (!whole(early) || !whole(urgent)) return wrong(`Enter whole days from 1 to ${EARLY_MAX}.`);
    if (Number(urgent) >= Number(early)) return wrong('The urgent day must be a smaller number than the early day.');
    keep({days: {early, urgent, lasts: document.querySelector('input[name="lasts"]:checked')?.value || 'My own'}});
    const now = draft();
    // A step the user jumped to by address has no lists yet: they go back to make them.
    if (!(now.categories || []).length) return goTo(SETUP[0]);
    if (!(now.units || []).length) return goTo(SETUP[1]);
    saveSetup({categories: now.categories, units: [...now.units, ...(now.weight ? [WEIGHED_UNIT] : [])], early: Number(early), urgent: Number(urgent)});
    goTo(CREATED);
  });
  mode = 'setup-' + step;
}

// Whoever has just made the account is its owner. In the prototype the seeded Owner stands for that person, so going on from here signs them in.
// The buttons carry no route of their own: the person using the prototype until now may not be allowed to open these pages.
function goOnAsOwner(route) {
  const owner = loadTeam().members.find(m => m.role === 'owner');
  if (owner) setActor({name: owner.name, role: 'Owner'});
  location.assign(routeUrl(route));
}

function buildCreated(d) {
  const c = d.signUp.created;
  show(authPage({title: c.title, text: `${businessOf().name} is set up. ${c.text}`,
    footer: primary(c.primary, 'go-home') + button({label: c.secondary, variant: 'secondary', id: 'go-products'}) + button({label: 'Move from another program', variant: 'ghost', id: 'go-move'})}));
  press('go-move', () => goOnAsOwner('f60.move'));
  press('go-home', () => goOnAsOwner(HOME));
  press('go-products', () => goOnAsOwner(ADD_PRODUCT));
  mode = 'created';
}

function render({route, found, params}) {
  return loadJson(FILE).then(d => {
    const t = d.signUp;
    const done = () => { document.body.dataset.ready = 'true'; };
    if (!found || !found.state.view) {
      show(authPage({title: 'Screen not built yet', text: 'Route: ' + route}));
      mode = null;
      return done();
    }
    const view = found.state.view;
    const step = view.page === 'setup' ? view.step : 0;
    if (view.page !== 'form') {
      const want = step ? 'setup-' + step : view.page;
      if (mode !== want) ({code: buildCode, business: buildBusiness, created: buildCreated}[view.page] || (x => buildSetup(step, x)))(d);
      return done();
    }
    if (mode !== 'form') buildForm(d);
    if (view.saving && params.get('run') === '1') {
      const phone = phoneOf(params.get('phone'));
      try { sessionStorage.setItem(SIGN_UP_PHONE, phone); sessionStorage.removeItem(DRAFT); } catch (e) { /* no storage */ }
      keep({name: params.get('name'), phone: params.get('phone'), email: params.get('email')});
      goTo(CODE);
      return;
    }

    const value = key => params.has(key) ? params.get(key).trim() : ((view.values && view.values[key]) || '');
    const v = {name: value('name'), phone: value('phone'), email: value('email')};
    const pwOk = params.has('pw') ? params.get('pw') === 'ok' : !!view.pwOk;
    const emailOk = !v.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email);
    const complete = !!(v.name && phoneValid(v.phone) && emailOk && pwOk);
    const invalid = !!view.invalid;
    setFieldValue('name', v.name);
    setFieldValue('phone', v.phone);
    setFieldValue('email', v.email);
    setFieldError('name', invalid && !v.name ? t.errors.name : '');
    setFieldError('phone', invalid && !phoneValid(v.phone) ? (v.phone ? t.errors.phoneShort : t.errors.phone) : '');
    setFieldError('email', invalid && !emailOk ? t.errors.email : '');
    setFieldError('password', invalid && !pwOk ? t.errors.password : '');

    const visible = params.get('show') === '1';
    setPasswordVisible(visible);
    document.getElementById('show-slot').innerHTML = showToggle(visible, {show: t.showPassword, hide: t.hidePassword});
    document.getElementById('auth-banner').innerHTML = view.failed
      ? notice({title: 'Account not created', text: t.failed, tone: 'danger'}) : '';
    document.getElementById('auth-banner').hidden = !view.failed;

    // The draft goes with every move (goTo drops the query), without the password.
    const form = {name: v.name, phone: v.phone, email: v.email};
    if (pwOk) form.pw = 'ok';
    document.getElementById('auth-actions').innerHTML = view.saving
      ? button({label: t.saving, variant: 'primary', disabled: true, busy: true})
      : button({label: t.primary, variant: 'primary', route: complete ? SAVING : INVALID,
        query: complete ? {...form, run: '1'} : form});
    done();
  });
}

mount({defaultRoute: FORM, render});
