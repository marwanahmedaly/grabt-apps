// Auth layout (flows 18 and 19): the Grabt mark above one centred card, with no app shell and no sidebar.
// Sign up and sign in share it, so it lives here and not in each page. The password field never writes to the URL:
// it has no data-param, and the page writes only a yes/no flag (pw=ok or pw=no) for the primary button.
import {esc} from './ui.js';
import {statusIcon} from './icons.js';

const LOGO = new URL('../assets/grabt-logo.png', import.meta.url).href;

// title and text: the card heading and one line under it. body: HTML (fields, a notice). footer: HTML buttons and links.
// back: {route} shows the back arrow beside the title, for a step that follows another.
export function authPage({title, text = '', body = '', footer = '', wide = false, back = null}) {
  return `<div class="auth-page">` +
    `<div class="auth-brand"><div class="logo-frame"><img src="${LOGO}" alt="Grabt"></div></div>` +
    `<section class="auth-card">` + (back ? `<div class="auth-title"><button type="button" class="auth-back" data-route="${esc(back.route)}" aria-label="Back"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M11 6l-6 6 6 6"/></svg></button><h1 class="card-title">${esc(title)}</h1></div>` : `<h1 class="card-title">${esc(title)}</h1>`) +
    (text ? `<p class="auth-text">${esc(text)}</p>` : '') +
    `${body}` +
    (footer ? `<div class="auth-footer${wide ? ' is-wide' : ''}">${footer}</div>` : '') +
    `</section></div>`;
}

// A phone number as it is stored: digits only, with the Saudi country code written as a leading 0.
export const phoneOf = text => String(text || '').replace(/[\s()-]/g, '').replace(/^(\+|00)966/, '0');
export const phoneValid = text => /^\+?\d{9,15}$/.test(phoneOf(text));
// The number a new account signed up with, kept in this tab so that it can sign in.
export const SIGN_UP_PHONE = 'grabt.demo.signup-phone';

// A field on an auth screen. param: the URL parameter it writes ('' for a password). helper: a line under the field.
// labelAside: optional HTML on the same row as the label, right-aligned (the password's "Forgot password?" link).
export function authField({id, label, type = 'text', param = '', helper = '', autocomplete = 'off', labelAside = '', inputmode = ''}) {
  const labelHtml = `<label for="${esc(id)}">${esc(label)}</label>`;
  return `<div class="form-field" id="f-${esc(id)}">` +
    (labelAside ? `<div class="field-label-row">${labelHtml}${labelAside}</div>` : labelHtml) +
    `<input class="input" id="${esc(id)}" type="${esc(type)}" autocomplete="${esc(autocomplete)}"${param ? ` data-param="${esc(param)}"` : ''}${inputmode ? ` inputmode="${esc(inputmode)}"` : ''}>` +
    `<span class="field-icon">${statusIcon('warning')}</span>` +
    (helper ? `<p class="field-help" id="${esc(id)}-help">${esc(helper)}</p>` : '') +
    `<p class="field-error" id="${esc(id)}-error" hidden></p></div>`;
}

// Sets an error on a field in place (the value and the draft stay). An empty message clears it.
export function setFieldError(id, message) {
  const field = document.getElementById('f-' + id);
  const input = document.getElementById(id);
  const error = document.getElementById(id + '-error');
  field.classList.toggle('has-error', !!message);
  input.setAttribute('aria-invalid', String(!!message));
  error.hidden = !message;
  error.textContent = message || '';
}

// Writes a value into a field unless the user is typing in it.
export function setFieldValue(id, value) {
  const input = document.getElementById(id);
  if (document.activeElement !== input && input.value !== value) input.value = value;
}

// Show password: a text link that toggles the password field between hidden and shown. show = the current state.
export function showToggle(show, labels) {
  return `<button class="text-button" id="show-toggle" type="button" data-set="show=${show ? '0' : '1'}">` +
    `${esc(show ? labels.hide : labels.show)}</button>`;
}

export function setPasswordVisible(show) {
  document.getElementById('password').type = show ? 'text' : 'password';
}
