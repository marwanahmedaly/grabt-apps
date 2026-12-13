// Shared frame of the store-driven Team pages (owner, 25 Nov 2026): the shell with the signed-in person, the Team tab row, the people dropdown,
// the date field that writes to the address, and the generic page parts the Sales and Purchasing pages use.
import {setParam, setParams} from '../../components/app.js';
import {shellHtml, bindShell} from '../../components/shell.js';
import {sectionNav} from '../../components/section-nav.js';
import {loadJson} from '../../components/data.js';
import {chip, dropdown, dateField, notice, button as uiButton} from '../../components/ui.js';
import {pageHead, moreMenu} from '../../components/retail-parts.js';
import {companyName} from '../../components/settings-data.js';
import {ownWorkOnly} from '../../components/access.js';
import {loadTeam, CURRENT_USER, memberByName, can, roleOf, isIso, addDays, daysBetween, showDate, TODAY_ISO} from '../../components/team-data.js';

let ctxPromise = null;
export function loadCtx() {
  if (!ctxPromise) ctxPromise = loadJson('catalog.json').then(cat => ({branch: cat.branch}));
  return ctxPromise.then(c => ({...c, T: loadTeam(), me: memberByName(loadTeam(), CURRENT_USER.name) || null}));
}
export function buildFrame(ctx, route) {
  if (document.getElementById('content')) return;
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + ctx.branch, user: CURRENT_USER.role, who: CURRENT_USER.name, content: '<div id="content"></div>'});
  bindShell();
}
// What the signed-in person's role allows here. A note says so at the top of a page the person can look at but not change.
export const canManage = ctx => !!ctx.me && can(ctx.me.name, 'team.manage', ctx.T);
export const canApprove = ctx => !!ctx.me && can(ctx.me.name, 'team.approve', ctx.T);
export const roleNote = (ctx, text) => { const r = ctx.me && roleOf(ctx.T, ctx.me.role); return `<div class="role-note">${notice({title: `Signed in as ${CURRENT_USER.name}${r ? ' (' + r.name + ')' : ''}`, text: `${text} Use Switch person to see the app as someone else.`})}</div>`; };
export const tabs = key => `<div id="sections">${sectionNav('team', key)}</div>`;
export const subOf = () => companyName() + ' · 18 Oct 2026';
export const by = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});

// ---- the head of the Team tabs ----
// "Invite employee" is on every tab for a person who may invite; every other action of a tab is behind the three dots.
// main: the next step of someone who cannot invite (checking in, say).
// For everyone but the Owner and the Store manager the area is "My work": their own shifts, check-in, requests, tasks and handovers.
export const isMyWork = () => ownWorkOnly();
export function teamHead(ctx, dots = [], main = '') {
  const own = isMyWork();
  const invite = canManage(ctx) ? uiButton({label: 'Invite employee', variant: 'primary', route: 'f25.invite-form', lead: 'plus'}) : '';
  return pageHead({title: own ? 'My work' : 'Team', lead: subOf(), mainHtml: invite || main, menuHtml: moreMenu('page-more', own ? 'My work actions' : 'Team actions', [...dots, {label: 'Print this page', icon: 'printer', print: true}])});
}
// A Team tab: the head, the tabs, what the person's role means here, then the tab's own content.
export const teamList = (ctx, tab, body, {dots = [], main = '', note = ''} = {}) => `<div class="list-page">${teamHead(ctx, dots, main)}${tabs(tab)}${note ? roleNote(ctx, note) : ''}${body}</div>`;

// One status word and dot for each thing the Team pages list (system/rules.js).
export const MEMBER_STATUS = {active: ['success', 'Active'], pending: ['neutral', 'Invited'], expired: ['danger', 'Expired'], inactive: ['neutral', 'Inactive'], revoked: ['neutral', 'Revoked']};
export const SHIFT_STATUS = {published: ['success', 'Published'], draft: ['neutral', 'Draft'], leave: ['danger', 'On leave'], none: ['danger', 'No one'], fill: ['warning', 'To fill'], covered: ['success', 'Covered']};
export const CHECK_STATUS = {done: ['success', 'Done'], late: ['danger', 'Late'], todo: ['neutral', 'To do']};
export const DAY_STATUS = {done: ['success', 'Done'], partial: ['warning', 'Partial']};
export const LEAVE_STATUS = {used: ['danger', 'Used up'], low: ['warning', 'Running low'], good: ['success', 'Good']};
export const ATTENDANCE_STATUS = {absent: ['danger', 'No check-in'], later: ['neutral', 'Scheduled'], in: ['success', 'Checked in'], late: ['danger', 'Late'], out: ['neutral', 'Checked out']};
export const REQUEST_STATUS = {pending: ['warning', 'Waiting'], approved: ['neutral', 'Approved'], declined: ['neutral', 'Rejected']};
export const TASK_STATUS = {late: ['danger', 'Overdue'], today: ['warning', 'Due today'], open: ['neutral', 'To do'], done: ['success', 'Done']};
export const HANDOVER_STATUS = {waiting: ['warning', 'Waiting'], acked: ['success', 'Acknowledged']};
export const PERM_TONE = {allowed: 'success', approval: 'warning', denied: 'neutral'};

// A date field whose picks and typed dates are written to the address under `param`.
export const dateInput = (param, o) => dateField({id: 'd-' + param, ...o}).replace('data-kind="date"', `data-kind="date" data-date-param="${param}"`).replace('class="dd-trigger date-open"', `class="dd-trigger date-open" aria-label="Calendar for ${o.label.replace(/"/g, '')}"`);
let bound = false;
export function bindDates() {
  if (bound) return;
  bound = true;
  document.addEventListener('change', e => {
    const dd = e.target && e.target.matches && e.target.matches('.dd[data-date-param]') ? e.target : null;
    if (dd) setParam(dd.dataset.dateParam, dd.dataset.value || '', {replace: true});
  });
}
// A people dropdown: the options are members, labelled with name and role.
export const peopleDropdown = ({id, label, param, value, members, roleName, placeholder = 'Choose a person', fullWidth = true, search = true}) => dropdown({id, label, param, value, placeholder, fullWidth, search, searchLabel: 'Search people', searchPlaceholder: 'Search by name',
  options: members.map(m => ({value: m.id, label: `${m.name} · ${roleName(m)}`}))});

// Period (time window) control: one button that shows the window and opens a calendar. Click the first day, then the last day, then Apply.
// The window is written to the address as from= and to=; nothing changes until Apply.
export const MAX_DAYS = 92;
export const windowText = (from, to) => (from === to ? showDate(from) : `${showDate(from)} – ${showDate(to)}`);
export function windowOf(params, def) {
  const f = params.get('from') || '', t = params.get('to') || '';
  if (isIso(f) && isIso(t) && t >= f) return {from: f, to: daysBetween(f, t) + 1 > MAX_DAYS ? addDays(f, MAX_DAYS - 1) : t, custom: true};
  return {...def, custom: false};
}
export const rangePicker = ({id = 'period', label = 'Period', from, to}) => {
  const days = daysBetween(from, to) + 1;
  return `<div class="range-bar"><span class="field-label" id="${id}-label">${label}</span>` +
    `<div class="range" id="${id}" data-range data-from="${from}" data-to="${to}">` +
    `<button class="range-open" type="button" aria-haspopup="dialog" aria-expanded="false" aria-labelledby="${id}-label ${id}-value"><span id="${id}-value" class="range-value">${windowText(from, to)}</span></button>` +
    `<div class="range-menu" role="dialog" aria-label="Choose a period" hidden>` +
    `<div class="range-nav"><button class="btn btn-secondary range-step" type="button" data-step="-1" aria-label="Previous month">&lsaquo;</button><p class="cal-head range-title" aria-live="polite"></p><button class="btn btn-secondary range-step" type="button" data-step="1" aria-label="Next month">&rsaquo;</button></div>` +
    `<div class="cal-grid range-grid"></div>` +
    `<p class="field-help range-hint"></p>` +
    `<div class="range-actions"><button class="btn btn-secondary" type="button" data-range-cancel>Cancel</button><button class="btn btn-primary" type="button" data-range-apply disabled>Apply</button></div>` +
    `</div></div><span class="range-count">${days} ${days === 1 ? 'day' : 'days'}</span></div>`;
};
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
let rangesBound = false;
export function bindRanges() {
  if (rangesBound) return;
  rangesBound = true;
  const close = el => { el.querySelector('.range-menu').hidden = true; el.querySelector('.range-open').setAttribute('aria-expanded', 'false'); };
  const draw = el => {
    const {a, b, month} = el._r, [y, m] = month.split('-').map(Number), lead = (new Date(y, m - 1, 1).getDay() + 6) % 7, last = new Date(y, m, 0).getDate();
    const wd = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map(d => `<span class="cal-wd" aria-hidden="true">${d}</span>`).join('');
    let cells = '<span class="cal-blank" aria-hidden="true"></span>'.repeat(lead);
    for (let d = 1; d <= last; d++) {
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const cls = ['cal-day', iso === a ? 'is-start' : '', b && iso === b ? 'is-end' : '', a && b && iso > a && iso < b ? 'in-range' : ''].filter(Boolean).join(' ');
      cells += `<button class="${cls}" type="button" data-day="${iso}" aria-pressed="${iso === a || iso === b}"${iso === TODAY_ISO ? ' aria-current="date"' : ''} aria-label="${showDate(iso)}">${d}</button>`;
    }
    el.querySelector('.range-title').textContent = `${MONTH_NAMES[m - 1]} ${y}`;
    el.querySelector('.range-grid').innerHTML = wd + cells;
    const n = a && b ? daysBetween(a, b) + 1 : 0, tooLong = n > MAX_DAYS;
    el.querySelector('.range-hint').textContent = !a ? 'Click the first day of the period.' : !b ? `From ${showDate(a)}. Click the last day.` : tooLong ? `Choose at most ${MAX_DAYS} days.` : `${windowText(a, b)} · ${n} ${n === 1 ? 'day' : 'days'}`;
    el.querySelector('[data-range-apply]').disabled = !a || !b || tooLong;
  };
  document.addEventListener('click', e => {
    const el = e.target.closest && e.target.closest('[data-range]');
    document.querySelectorAll('[data-range]').forEach(o => { if (o !== el && !o.querySelector('.range-menu').hidden) close(o); });
    if (!el) return;
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.classList.contains('range-open')) {
      const menu = el.querySelector('.range-menu');
      if (!menu.hidden) { close(el); return; }
      el._r = {a: el.dataset.from, b: el.dataset.to, month: el.dataset.from.slice(0, 7)};
      menu.hidden = false; btn.setAttribute('aria-expanded', 'true'); draw(el);
    } else if (btn.dataset.step) {
      const [y, m] = el._r.month.split('-').map(Number), d = new Date(y, m - 1 + Number(btn.dataset.step), 1);
      el._r.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; draw(el);
    } else if (btn.dataset.day) {
      const r = el._r, day = btn.dataset.day;
      if (!r.a || r.b) { r.a = day; r.b = ''; } else if (day < r.a) r.a = day; else r.b = day;
      draw(el);
    } else if (btn.hasAttribute('data-range-cancel')) { close(el); el.querySelector('.range-open').focus(); }
    else if (btn.hasAttribute('data-range-apply') && !btn.disabled) { close(el); setParams({from: el._r.a, to: el._r.b, wk: null, day: null, page: null}); }
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    document.querySelectorAll('[data-range]').forEach(o => { if (!o.querySelector('.range-menu').hidden) { close(o); o.querySelector('.range-open').focus(); } });
  });
}
export {chip};
export {head, card, facts, toolbar, hasText, termOf, editable, paged, clearFilters, setToast, showMain, ready, goTo, button} from '../purchasing/frame.js';
