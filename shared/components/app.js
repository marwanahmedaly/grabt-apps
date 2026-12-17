// Shared routing and screen state for every Grabt web page.
// A named scenario is a route ID in flows.json (state).
// URL parameters (q, status, sort, page) adjust the named scenario, so the URL
// always describes what is on screen. Clicks and typed URLs use the same code.

import {bindInteractions} from './interactions.js';

const ROOT = new URL('../', import.meta.url);
let bound = false;

// Each flow file is loaded once. flows.json is the retailer app; flows-shop.json is the customer shop. A page loads only the file it uses.
const registryPromises = new Map();
const registryCache = new Map();

export function loadRegistry(file = 'flows.json') {
  if (!registryPromises.has(file)) {
    registryPromises.set(file, fetch(new URL(file, ROOT)).then(res => {
      if (!res.ok) throw new Error(file + ' failed to load: ' + res.status);
      return res.json();
    }).then(json => {
      registryCache.set(file, json);
      return json;
    }));
  }
  return registryPromises.get(file);
}

export function findState(registry, route) {
  for (const flow of registry.flows) {
    for (const state of flow.states) {
      if (state.route === route) return {flow, state};
    }
  }
  return null;
}

// Sidebar state for a route: each destination with its landing route (or none), and the active destination.
// Read from the navigation block in flows.json. Returns null before the registry has loaded.
export function navigationFor(route) {
  const retailer = registryCache.get('flows.json');
  if (!retailer || !retailer.navigation) return null;
  const nav = retailer.navigation;
  const found = route ? findState(retailer, route) : null;
  const flowId = found ? found.flow.id : null;
  // Picking and handing over a marketplace order is work in Orders, though the address belongs to the marketplace flow.
  const onOrder = /^f64\.order-/.test(route || '');
  // Some addresses of a flow belong to another menu place (plan of 13 Dec 2026).
  const elsewhere = [[/^f76\.(requests|answer)/, 'Marketplace'], [/^f76\.(messaging|setup|buy|credits)/, 'Settings'], [/^f73\.scanner/, 'Settings']].find(([re]) => re.test(route || ''));
  const active = onOrder ? 'Orders' : elsewhere ? elsewhere[1] : flowId !== null && nav.flowHighlights[String(flowId)] ? nav.flowHighlights[String(flowId)] : null;
  return {
    start: nav.start,
    destinations: nav.destinations.map(x => ({label: x.label, landing: x.landing, active: x.label === active})),
  };
}

export function currentParams() {
  return new URLSearchParams(location.search);
}

function notify() {
  window.dispatchEvent(new Event('grabt:state'));
}

// The state in any flow file this page has loaded (a page loads the file it needs), or null.
function findAnyState(route) {
  for (const registry of registryCache.values()) {
    const found = findState(registry, route);
    if (found) return found;
  }
  return null;
}

// Named scenario: replaces the whole query with ?state=<route>.
// If the scenario lives on another page, that page is opened instead.
export function goTo(route, extra = {}) {
  const target = findAnyState(route);
  if (target && target.state.page) {
    const targetUrl = new URL(target.state.page, ROOT);
    if (location.pathname !== targetUrl.pathname) {
      targetUrl.search = '';
      targetUrl.searchParams.set('state', route);
      for (const [k, v] of Object.entries(extra)) targetUrl.searchParams.set(k, v);
      location.assign(targetUrl.href);
      return;
    }
  }
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('state', route);
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  history.pushState(null, '', url);
  notify();
}

// The address of a named state, for sharing (a link to the state, with any extra parameters): its page and its state name, as goTo opens them.
export function routeUrl(route, extra = {}) {
  const target = findAnyState(route);
  const url = target && target.state.page ? new URL(target.state.page, ROOT) : new URL(location.href);
  url.search = '';
  url.searchParams.set('state', route);
  for (const [k, v] of Object.entries(extra)) url.searchParams.set(k, v);
  return url.href;
}

// Changes several parameters in one step (one history entry). value null removes a parameter; '' keeps it as an empty value
// (so a cleared search stays cleared even when the named scenario has a search).
export function setParams(values, {replace = false, resetPage = false} = {}) {
  const url = new URL(location.href);
  for (const [name, value] of Object.entries(values)) {
    if (value === null || value === undefined) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
  }
  if (resetPage && !('page' in values)) url.searchParams.delete('page');
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  notify();
}

// Changes one parameter (see setParams).
export function setParam(name, value, opts = {}) {
  setParams({[name]: value}, opts);
}

function bindNavigation() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', e => {
    const routeEl = e.target.closest('[data-route-to]');
    if (routeEl && !routeEl.disabled) {
      e.preventDefault();
      // data-query carries the parameters a button adds to the state (for example run=1 starts a save).
      const extra = Object.fromEntries(new URLSearchParams(routeEl.dataset.query || ''));
      if (routeEl.dataset.product) extra.product = routeEl.dataset.product;
      goTo(routeEl.dataset.routeTo, extra);
      return;
    }
    // A disclosure's summary inside a choosing element opens and closes its details; it does not choose (23 Nov 2026).
    const setEl = e.target.closest('summary') ? null : e.target.closest('[data-set]');
    if (setEl && !setEl.disabled) {
      e.preventDefault();
      // data-set is one name=value, or several joined by & (they change together, in one history step).
      const pairs = setEl.dataset.set.split('&').map(part => {
        const at = part.indexOf('=');
        return [part.slice(0, at), part.slice(at + 1)];
      });
      setParams(Object.fromEntries(pairs), {resetPage: !pairs.some(([name]) => name === 'page')});
    }
  });
  // The close button of a toast closes it. A toast is fixed at the bottom right and can sit over the page's main button, so the user must be able to dismiss it.
  document.addEventListener('click', e => {
    const close = e.target.closest && e.target.closest('.toast-close');
    if (close) { const t = close.closest('.toast'); if (t) t.remove(); }
  });
  // A switch or a checkbox row is a focusable element, not a button: Space and Enter toggle it, as a click does.
  document.addEventListener('keydown', e => {
    const el = e.target.closest && e.target.closest('[role="switch"][data-set], [role="checkbox"][data-set]');
    if (el && (e.key === ' ' || e.key === 'Enter')) {
      e.preventDefault();
      el.click();
    }
  });
  // A field marked data-commit (a scan or a quantity in a form) saves its value when the user finishes: Enter, or leaving the field. It is
  // not checked on each keystroke, so a scanner or a typist is not interrupted by an error after the first character (Inventory C1, 25 Nov 2026).
  document.addEventListener('input', e => {
    const el = e.target.closest('[data-param]');
    if (el && !el.hasAttribute('data-commit')) setParam(el.dataset.param, el.value.trim(), {replace: true, resetPage: true});
  });
  // Leaving such a field by pressing a button saves the field first, which draws the screen again under the pointer and swallows the
  // press. When the pressed button was replaced that way, press its new copy (26 Nov 2026). A choice or a tick box counts as a button.
  const PRESSABLE = 'button, .dd.as-choices [role="option"], [role="checkbox"][data-set], [role="radio"][data-set]';
  const sameButton = b => [b.textContent, b.dataset.routeTo, b.dataset.set, b.dataset.expiry, b.dataset.place, b.dataset.key, b.getAttribute('aria-label')].join('|');
  let pressed = null;
  let pointerHeld = false;
  document.addEventListener('pointercancel', () => { pointerHeld = false; pressed = null; }, true);
  document.addEventListener('pointerdown', e => {
    pointerHeld = true;
    const b = e.target.closest && e.target.closest(`${PRESSABLE}, input, textarea`);
    pressed = b && e.button === 0 ? {el: b, key: sameButton(b)} : null;
  }, true);
  document.addEventListener('pointerup', () => {
    const was = pressed;
    pressed = null;
    pointerHeld = false;
    if (!was || was.el.isConnected) return;
    if (was.el.matches('input, textarea')) {
      const field = was.el.id && document.getElementById(was.el.id);
      if (field) { field.focus({preventScroll: true}); caretToEnd(field); }
      return;
    }
    const now = [...document.querySelectorAll(PRESSABLE)].find(b => sameButton(b) === was.key);
    if (now) now.click();
  }, true);
  document.addEventListener('keydown', e => {
    const el = e.target.closest && e.target.closest('input[data-commit][data-param]');
    if (el && e.key === 'Enter') {
      e.preventDefault();
      setParam(el.dataset.param, el.value.trim(), {replace: true, resetPage: true});
    }
  });
  // Text fields and text areas already update on every keystroke (input). Their change event, fired on blur, would
  // re-render the screen under the pointer and swallow the click that was going to happen (an Approve button, say).
  document.addEventListener('change', e => {
    const el = e.target.closest('[data-param]');
    if (el && el.tagName === 'INPUT' && el.hasAttribute('data-commit')) {
      const value = el.value.trim(), name = el.dataset.param;
      const save = () => setParam(name, value, {replace: true, resetPage: true});
      // Left by the keyboard: saved just after the focus has moved on, so the field the user went to keeps it through the new draw.
      // Left by a press: saved at once, and the press is repeated on what replaced the pressed button or field (below).
      if (pointerHeld) save(); else setTimeout(save);
      return;
    }
    if (!el || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') return;
    // data-clears names a parameter that this choice drops too (Discover's Category menu drops the collection). It is cleared to an empty value,
    // not removed: a removed parameter would bring back the state's own preset (a state opened by its URL), as the search clear avoids with q=.
    if (el.dataset.clears) setParams({[el.dataset.param]: el.value, [el.dataset.clears]: ''}, {resetPage: true});
    else setParam(el.dataset.param, el.value, {resetPage: true});
  });
  window.addEventListener('popstate', notify);
}

// Links each help or error line to the controls in its field (WCAG 3.3.2 and 3.3.1, through 1.3.1 and aria-describedby). Screens
// build their fields in different ways, so this runs once after each render. A line keeps its id if it has one; a control keeps
// the descriptions it already has.
export function linkFieldText(root = document) {
  root.querySelectorAll('.form-field, .field').forEach(field => {
    const lines = [...field.querySelectorAll(':scope > .field-help, :scope > .field-error')];
    if (lines.length === 0) return;
    const controls = [...field.querySelectorAll('input:not([type=hidden]), select, textarea, .dd-trigger, [role="checkbox"], [role="radio"]')];
    if (controls.length === 0) return;
    const ids = lines.map((line, i) => {
      if (!line.id) line.id = (controls[0].id || 'field') + '-text-' + (i + 1);
      return line.id;
    });
    controls.forEach(ctl => {
      const existing = (ctl.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      const all = [...new Set([...existing, ...ids])];
      ctl.setAttribute('aria-describedby', all.join(' '));
    });
  });
}

// A disabled primary button says what is missing (check 8, Inventory C2, 25 Nov 2026): a line above the footer names the visible
// fields that are empty or wrong. Optional and read-only fields are left out; if nothing is named, no line is shown.
export function footerHint() {
  document.getElementById('footer-hint')?.remove();
  const footer = document.querySelector('.form-footer');
  if (!footer || !footer.querySelector('.btn-primary[disabled]')) return;
  const names = [];
  document.querySelectorAll('input.input:not([type=hidden]), textarea.input').forEach(inp => {
    if (inp.offsetParent === null || inp.readOnly || inp.closest('.is-readonly')) return;
    const label = (inp.labels && inp.labels[0] ? inp.labels[0].textContent : '').replace(/\s+/g, ' ').trim();
    if (!label || /optional/i.test(label)) return;
    const bad = inp.closest('.form-field')?.classList.contains('has-error');
    if (inp.value.trim() === '' || bad) names.push(label.replace(/\s*\(required\)/i, ''));
  });
  if (names.length === 0) return;
  footer.insertAdjacentHTML('beforebegin', `<p class="footer-hint" id="footer-hint" role="status">To continue, complete: ${names.map(n => n.replace(/[<>&]/g, '')).join(', ')}.</p>`);
}

// Only text fields have a caret: a number, e-mail or file field refuses one.
const caretToEnd = el => { if (['text', 'search', 'tel', 'url', 'password', 'textarea'].includes(el.type)) el.setSelectionRange(el.value.length, el.value.length); };

// When the box under the title says the same words (a record that is not found), they are seen once: in the box. The page's heading
// stays for screen readers.
function sayOnce(root) {
  const title = root?.querySelector('.page-head h1');
  if (!title || ![...root.querySelectorAll('.empty-block h2')].some(h => h.textContent.trim() === title.textContent.trim())) return;
  const head = title.closest('.page-head');
  (head.querySelector('.head-main, .more, .head-state, .head-words > p, .photo') ? title : head).classList.add('sr-only');
}

// Mounts a screen. render({route, found, params}) runs on load and after every state change.
export async function mount({defaultRoute, render, flows = 'flows.json'}) {
  bindNavigation();
  bindInteractions();
  const registry = await loadRegistry(flows);
  // The retailer app opens a page only for a role that may (components/access.js). The customer shop has no roles.
  const [access, closed, forms, plan] = flows === 'flows.json' ? await Promise.all([import('./access.js'), import('./access-page.js'), import('./forms.js'), import('./settings-data.js')])
    // The Brain wears the same design system, with its own roles (components/brain-data.js).
    : flows === 'flows-brain.json' ? [null, null, await import('./forms.js'), null] : [null, null, null, null];
  const run = () => {
    const route = currentParams().get('state') || defaultRoute;
    const found = findState(registry, route);
    document.body.dataset.route = route;
    if (access) {
      // A business that has not chosen or paid sees only the choice and the payment (flow 65). Everyone is told so.
      const gate = plan.planGate();
      if (gate && !route.startsWith('f65.') && access.placesOf(route, currentParams()).length) { location.replace(routeUrl('f65.pay')); return; }
      if (!(gate && route === 'f65.pay') && !access.mayOpen(route, currentParams())) { closed.closedPage(route, currentParams()); return; }
      // The closed page replaced the screen's own shell, so an open address starts the screen afresh.
      if (document.body.dataset.closed) { location.reload(); return; }
    }
    // A focused control with a data-key keeps focus when the screen re-renders and the new screen has the same key,
    // so a keyboard user ticking a row stays on that row (WCAG 2.4.3 Focus Order).
    const focusKey = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.key;
    // An error message (role alert, tabindex -1) that is new after this render takes the focus, so a keyboard user starts at the
    // problem (WCAG 3.3.1; the focusable error summary). A message with the same text as before does not take it, so typing does not.
    const errorText = () => document.querySelector('[role="alert"][tabindex="-1"]')?.textContent || '';
    const errorBefore = errorText();
    // A field the user is in (its id) is found again after the draw, if the draw replaced it.
    const active = document.activeElement;
    const focusId = !focusKey && active && active.matches('input, textarea') ? active.id : '';
    Promise.resolve(render({route, found, params: currentParams()})).then(() => {
      if (access) access.closeLinks(document.getElementById('app'));
      // The approved form pattern (retailer only). It runs before the focus is put back, because it moves the fields into the panel.
      forms?.watchForms();
      forms?.dressForms();
      if (forms) sayOnce(document.getElementById('app'));
      linkFieldText();
      footerHint();
      if (focusKey) {
        const keep = document.querySelector(`[data-key="${CSS.escape(focusKey)}"]`);
        keep?.focus({preventScroll: true});
        // A typed value keeps its caret at the end after the re-render, so the next key goes after the text.
        if (keep && (keep.tagName === 'INPUT' || keep.tagName === 'TEXTAREA')) caretToEnd(keep);
      }
      if (focusId && !active.isConnected && (!document.activeElement || document.activeElement === document.body)) {
        const again = document.getElementById(focusId);
        again?.focus({preventScroll: true});
        if (again) caretToEnd(again);
      }
      const error = document.querySelector('[role="alert"][tabindex="-1"]');
      if (error && error.textContent !== errorBefore) error.focus({preventScroll: true});
    }).catch(err => {
      document.body.dataset.error = String(err && err.message || err);
      console.error(err);
    });
  };
  window.addEventListener('grabt:state', run);
  run();
}
