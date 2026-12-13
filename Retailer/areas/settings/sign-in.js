// Sign in and password recovery (flow 19). An auth screen: no app shell. The owner kept the developer's way (10 Dec 2026):
// people sign in with their phone number, and a forgotten password is reset with a code sent by text message.
// Business rules: the phone number and the password are required. An active team member's number signs that person in; any
// other number gets one generic message. The password and the code never go in the URL: the page writes only pw=ok or no and
// code=ok or no. Asking for a code never says whether the account exists. Nothing is texted here, so the code screen shows
// the code once, in a line starting "In this prototype,". Pages: signin, forgot (ask), code (code and new password), done.
import {mount, goTo, setParam, setParams, routeUrl} from '../../components/app.js';
import {authPage, authField, setFieldError, setFieldValue, showToggle, setPasswordVisible, phoneOf, phoneValid, SIGN_UP_PHONE} from '../../components/auth.js';
import {esc, button, linkAction, notice} from '../../components/ui.js';
import {loadJson} from '../../components/data.js';
import {setActor, DEFAULT_USER} from '../../components/demo-data.js';
import {loadTeam, roleName} from '../../components/team-data.js';

const SIGN_IN = 'f19.sign-in';
const SIGN_IN_INVALID = 'f19.sign-in-invalid';
const SIGN_IN_SAVING = 'f19.sign-in-saving';
const SIGN_IN_FAILED = 'f19.sign-in-failed';
const FORGOT = 'f19.forgot-password';
const FORGOT_INVALID = 'f19.forgot-invalid';
const FORGOT_SAVING = 'f19.forgot-saving';
const CODE = 'f19.reset-code';
const CODE_INVALID = 'f19.reset-invalid';
const CODE_WRONG = 'f19.reset-wrong-code';
const CODE_SAVING = 'f19.reset-saving';
const DONE = 'f19.reset-done';
const SIGN_UP = 'f18.sign-up';
const DASHBOARD = 'f11.dashboard';
const FILE = 'auth.json';
const CODE_KEY = 'grabt.demo.reset-code';
const MIN_PASSWORD = 8;

// Which screen is on the page: 'signin', 'forgot', 'code' or 'done'. A form is kept while its states move.
let mode = null;

const stored = key => { try { return sessionStorage.getItem(key) || ''; } catch (e) { return ''; } };
const keep = (key, value) => { try { sessionStorage.setItem(key, value); } catch (e) { /* no storage */ } };
function newCode() {
  const code = String(100000 + Math.floor(Math.random() * 900000));
  keep(CODE_KEY, code);
  return code;
}

// Who the number belongs to: an active team member, or the account made in this tab (its owner).
function personWith(phone) {
  const team = loadTeam(), number = phoneOf(phone);
  const member = team.members.find(m => m.status === 'active' && phoneOf(m.phone) === number) ||
    (number && number === stored(SIGN_UP_PHONE) ? team.members.find(m => m.role === 'owner') : null);
  return member ? {team, member} : null;
}

const phoneField = t => authField({id: 'phone', label: t.fields.phone, type: 'tel', param: 'phone', autocomplete: 'tel', helper: t.phoneHelp});
const phoneError = (t, phone, show) => show && !phoneValid(phone) ? (phone ? t.errors.phoneShort : t.errors.phone) : '';
const phoneFrom = (view, params) => params.has('phone') ? params.get('phone').trim() : ((view.values && view.values.phone) || '');
const watchPassword = test => document.getElementById('password').addEventListener('input', e => {
  setParam('pw', test(e.target.value) ? 'ok' : 'no', {replace: true});
});
function passwordToggle(t, params) {
  const show = params.get('show') === '1';
  setPasswordVisible(show);
  document.getElementById('show-slot').innerHTML = showToggle(show, {show: t.showPassword, hide: t.hidePassword});
}
const busy = label => button({label, variant: 'primary', disabled: true, busy: true});

// Sign in: the primary button, then the create-account line one gap below it ("Forgot password?" sits on the password's label row).
function buildSignIn(d) {
  const t = d.signIn;
  const body = phoneField(t) +
    authField({id: 'password', label: t.fields.password, type: 'password', autocomplete: 'current-password',
      labelAside: linkAction({route: FORGOT, label: t.forgotLink})}) +
    '<div id="show-slot"></div><div id="auth-banner" hidden></div>';
  const footer = '<div class="stack gap-16 start-items"><div id="auth-actions"></div>' +
    `<p class="auth-line">${esc(t.newHere)}${linkAction({route: SIGN_UP, label: t.createLink})}</p></div>`;
  document.getElementById('app').innerHTML = authPage({title: t.title, text: t.text, body, footer});
  watchPassword(v => v.length > 0);
  mode = 'signin';
}

// Forgot password: Back to sign in (secondary, on the left) and the request (primary) share one footer row.
function buildForgot(d) {
  const t = d.forgot;
  const body = phoneField(t) + '<div id="auth-banner" hidden></div>';
  const footer = '<div class="btn-row" id="auth-actions"></div>';
  document.getElementById('app').innerHTML = authPage({title: t.title, text: t.text, body, footer});
  mode = 'forgot';
}

function buildCode(d, phone) {
  const t = d.reset;
  const code = stored(CODE_KEY) || newCode();
  const body = `<p class="auth-text" id="code-note">${esc(t.prototype.replace('{code}', code))}</p>` +
    authField({id: 'code', label: t.fields.code, autocomplete: 'one-time-code', inputmode: 'numeric', helper: t.codeHelp}) +
    `<div><button class="text-button" id="new-code" type="button">${esc(t.newCode)}</button></div>` +
    authField({id: 'password', label: t.fields.password, type: 'password', helper: t.passwordHelp, autocomplete: 'new-password'}) +
    '<div id="show-slot"></div>';
  const footer = '<div class="btn-row" id="auth-actions"></div>';
  const text = phone ? t.text.replace('{phone}', phone) : t.textNoPhone;
  document.getElementById('app').innerHTML = authPage({title: t.title, text, body, footer});
  document.getElementById('code').addEventListener('input', e => {
    const typed = e.target.value.trim();
    setParam('code', !typed ? null : typed === stored(CODE_KEY) ? 'ok' : 'no', {replace: true});
  });
  document.getElementById('new-code').addEventListener('click', () => {
    document.getElementById('code-note').textContent = t.prototype.replace('{code}', newCode());
    document.getElementById('code').value = '';
    setParams({code: null}, {replace: true});
  });
  watchPassword(v => v.length >= MIN_PASSWORD);
  mode = 'code';
}

function buildDone(d) {
  const t = d.reset.done;
  document.getElementById('app').innerHTML = authPage({title: t.title, text: t.text,
    footer: button({label: t.primary, variant: 'primary', route: SIGN_IN})});
  mode = 'done';
}

function renderSignIn(d, view, params) {
  const t = d.signIn;
  const phone = phoneFrom(view, params);
  if (view.saving && params.get('run') === '1') {
    const found = personWith(phone);
    if (!found) { goTo(SIGN_IN_FAILED, {phone, pw: 'ok'}); return; }
    const {team, member} = found;
    setActor(member.name === DEFAULT_USER.name ? null : {name: member.name, role: roleName(team, member)});
    // A full load, so every part of the app reads the person who has just signed in.
    location.assign(routeUrl(DASHBOARD));
    return;
  }
  if (mode !== 'signin') buildSignIn(d);
  const pwOk = params.has('pw') ? params.get('pw') === 'ok' : !!view.pwOk;
  const complete = phoneValid(phone) && pwOk;
  setFieldValue('phone', phone);
  setFieldError('phone', phoneError(t, phone, view.invalid));
  setFieldError('password', view.invalid && !pwOk ? t.errors.password : '');
  passwordToggle(t, params);
  document.getElementById('auth-banner').innerHTML = view.failed
    ? notice({title: 'Not signed in', text: t.failed, tone: 'danger'}) : '';
  document.getElementById('auth-banner').hidden = !view.failed;
  const draft = {phone};
  if (pwOk) draft.pw = 'ok';
  document.getElementById('auth-actions').innerHTML = view.saving ? busy(t.saving)
    : button({label: t.primary, variant: 'primary', route: complete ? SIGN_IN_SAVING : SIGN_IN_INVALID,
      query: complete ? {...draft, run: '1'} : draft});
}

function renderForgot(d, view, params) {
  const t = d.forgot;
  const phone = phoneFrom(view, params);
  if (view.saving && params.get('run') === '1') {
    newCode();
    goTo(CODE, {phone});
    return;
  }
  if (mode !== 'forgot') buildForgot(d);
  setFieldValue('phone', phone);
  setFieldError('phone', phoneError(t, phone, view.invalid));
  const draft = {phone};
  document.getElementById('auth-actions').innerHTML = button({label: t.back, variant: 'secondary', route: SIGN_IN}) +
    (view.saving ? busy(t.saving)
      : button({label: t.primary, variant: 'primary', route: phoneValid(phone) ? FORGOT_SAVING : FORGOT_INVALID,
        query: phoneValid(phone) ? {...draft, run: '1'} : draft}));
}

function renderCode(d, view, params) {
  const t = d.reset;
  const phone = phoneFrom(view, params);
  if (view.saving && params.get('run') === '1') {
    try { sessionStorage.removeItem(CODE_KEY); } catch (e) { /* no storage */ }
    goTo(DONE);
    return;
  }
  if (mode !== 'code') buildCode(d, phone);
  const code = params.get('code') || view.code || '';
  const pwOk = params.has('pw') ? params.get('pw') === 'ok' : !!view.pwOk;
  setFieldError('code', view.invalid && !code ? t.errors.code : view.wrong && code !== 'ok' ? t.errors.wrong : '');
  setFieldError('password', view.invalid && !pwOk ? t.errors.password : '');
  passwordToggle(t, params);
  const draft = {phone};
  if (code) draft.code = code;
  if (pwOk) draft.pw = 'ok';
  const route = !code || !pwOk ? CODE_INVALID : code === 'ok' ? CODE_SAVING : CODE_WRONG;
  document.getElementById('auth-actions').innerHTML = button({label: t.back, variant: 'secondary', route: FORGOT, query: {phone}}) +
    (view.saving ? busy(t.saving)
      : button({label: t.primary, variant: 'primary', route, query: route === CODE_SAVING ? {...draft, run: '1'} : draft}));
}

function render({route, found, params}) {
  return loadJson(FILE).then(d => {
    if (!found || !found.state.view) {
      document.getElementById('app').innerHTML = authPage({title: 'Screen not built yet', text: 'Route: ' + route});
      mode = null;
      document.body.dataset.ready = 'true';
      return;
    }
    const view = found.state.view;
    if (view.page === 'done') {
      if (mode !== 'done') buildDone(d);
    } else if (view.page === 'code') {
      renderCode(d, view, params);
    } else if (view.page === 'forgot') {
      renderForgot(d, view, params);
    } else {
      renderSignIn(d, view, params);
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: SIGN_IN, render});
