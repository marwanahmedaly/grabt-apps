// Notifications inbox: flow 17 (Notifications), states f17.*. It opens from the bell in the top bar. The alerts are what is waiting now,
// read from the stores (components/notifications-data.js). The empty, loading, load-failed and notification settings states are designed.
// The settings state shows the real alert rules (Settings, Business rules). The renewal reminders come from the subscription (Plan and fees).
import {mount, goTo} from '../../components/app.js';
import {shellHtml, bindShell, refreshBell} from '../../components/shell.js';
import {esc, button, messageCard, skeletonCard, emptyBlock} from '../../components/ui.js';
import {loadJson} from '../../components/data.js';
import {pageHead, moreMenu, nameCell, part, wide} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, statusCell, actCell, factsPanel, recordPage, dayText} from '../../components/list-parts.js';
import {notificationItems, readIds, markRead, AREAS} from '../../components/notifications-data.js';
import {rulesOf, ALERT_AREAS, renewalReminders} from '../../components/settings-data.js';

const INBOX_ROUTE = 'f17.inbox';
const MANAGE_ROUTE = 'f17.manage-notifications';
const MINE_ROUTE = 'f16.my-alerts';
const SUBSCRIPTION_ROUTE = 'f65.subscription';
const SETTINGS_ROUTE = 'f16.settings-home';
const HOME = {label: 'Home', route: 'f11.dashboard'};

let built = false;
function buildShell(d, route) {
  document.getElementById('app').innerHTML = shellHtml({route, crumb: 'Riyadh / ' + d.branchName, user: d.user, content: '<div id="content"></div>', demoBadge: true});
  bindShell();
  built = true;
}

// The state's preset: items (all or none), loading, failed, and manage (the notification settings).
function resolveView(found) {
  const preset = (found && found.state.view) || {};
  return {items: preset.items || 'all', loading: !!preset.loading, failed: !!preset.failed, manage: !!preset.manage};
}

const headOf = (d, lead, dots = []) => pageHead({back: HOME, title: d.title, lead, menuHtml: moreMenu('page-more', 'Notification actions', [...dots,
  {label: 'Your notifications', icon: 'settings', route: MINE_ROUTE}, {label: 'Print this page', icon: 'printer', print: true}])});

// The alert rules, read here and changed in Settings.
function settingsPage(d) {
  return recordPage(pageHead({back: {label: d.title, route: INBOX_ROUTE}, title: d.prefsTitle, lead: d.prefsText}),
    part('alerts', 'Alerts', 'In the bell.', factsPanel(ALERT_AREAS.map(a => [a, rulesOf().alerts[a] ? 'On' : 'Off'])),
      button({label: d.openSettings, variant: 'ghost', compact: true, route: SETTINGS_ROUTE})));
}

// What is waiting now, most urgent first: a to-do list with one button on each line. Opening one marks it read; it leaves when its work is done.
const URGENCY = {danger: 0, warning: 1};
const marks = (cell, id) => cell.replace(/^<div/, () => `<div data-notif-read="${esc(id)}"`);
function livePage(d, params) {
  const q = params.get('q') || '', area = params.get('area') || 'all', seen = params.get('seen') || 'all';
  const rd = readIds(), all = notificationItems(), unread = all.filter(i => !rd.has(i.id));
  const rows = [...all].sort((a, b) => (URGENCY[a.tone] ?? 2) - (URGENCY[b.tone] ?? 2)).map(i => {
    const read = rd.has(i.id), query = i.query || {};
    return {text: `${i.title} ${i.text} ${i.area}`, f: {area: i.area, seen: read ? 'read' : 'new'},
      cells: [marks(nameCell({title: i.title, sub: i.text, route: i.route, query}), i.id), textCell(i.area),
        statusCell(read ? ['neutral', 'Read'] : [i.tone === 'danger' ? 'danger' : 'warning', 'Unread']),
        marks(actCell({label: i.label, route: i.route, query, aria: `${i.label}: ${i.title}`}), i.id)]};
  });
  const filters = filterBar({q, search: 'Search notifications', filters: [
    {id: 'area', label: 'Area', value: area, options: optionsOf('All areas', AREAS)},
    {id: 'seen', label: 'Status', value: seen, options: optionsOf('All statuses', [{value: 'new', label: 'Unread'}, {value: 'read', label: 'Read'}])}]});
  const list = pagedTable({label: d.title, cols: [['What is waiting', 'minmax(0,3fr)'], ['Area', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--size-160)']],
    rows: shownRows(rows, {q, picked: {area, seen}}), page: params.get('page'), noun: ['notification', 'notifications'],
    empty: all.length ? noMatch(INBOX_ROUTE) : {title: 'Nothing is waiting for you', text: 'Approvals, deliveries, counts and requests that need you appear here, and leave when they are done.', lead: 'check'}});
  const due = renewalReminders();
  const reminders = !due.length ? '' : wide('reminders', 'Renewal reminders', d.reminderNote, pagedTable({label: 'Renewal reminders', cols: [['Reminder', 'minmax(0,3fr)'], ['When', 'minmax(0,1fr)'], ['', 'var(--size-160)']],
    rows: due.map(r => ({cells: [textCell(r.title, r.text), textCell(dayText(r.on), r.before), actCell({label: d.reminderAction, route: SUBSCRIPTION_ROUTE, aria: `${d.reminderAction}, ${r.title}`})]})),
    page: params.get('rp'), param: 'rp', noun: ['reminder', 'reminders']}));
  const dots = unread.length ? [{label: 'Mark all as read', icon: 'check', set: `read=${Date.now()}`}] : [];
  return `<div class="list-page">${headOf(d, `${unread.length} unread of ${all.length} · ${d.branchName}`, dots)}${filters}${list}<div class="record-page">${reminders}</div></div>`;
}

let notifBound = false;
function bindNotif() {
  if (notifBound) return;
  notifBound = true;
  // Opening a notification, from its name or its button, marks it read.
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-notif-read]');
    if (!b || !e.target.closest('a, button')) return;
    markRead([b.dataset.notifRead]);
    refreshBell();
  }, true);
}

function render({route, found, params}) {
  return loadJson('notifications.json').then(d => {
    if (!built) buildShell(d, route);
    const show = html => { document.getElementById('content').innerHTML = html; };

    if (!found || !found.state.view) {
      show(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route}));
      document.getElementById('content').firstElementChild.dataset.notBuilt = route;
      document.body.dataset.ready = 'true';
      return;
    }

    const view = resolveView(found);
    if (view.loading) show(`<div class="record-page">${headOf(d, d.loading)}${skeletonCard()}</div>`);
    else if (view.failed) show(`<div class="record-page">${headOf(d, d.branchName)}${messageCard({title: d.failed.title, text: d.failed.text, actions: button({label: d.tryAgain, variant: 'primary', route: INBOX_ROUTE})})}</div>`);
    // It only repeated the alert rules: each person chooses on Your notifications (owner, 13 Dec 2026).
    else if (view.manage) { goTo(MINE_ROUTE); return; }
    else if (view.items === 'none') show(`<div class="record-page">${headOf(d, d.branchName)}${emptyBlock({title: d.empty.title, text: d.empty.text, lead: 'check', action: button({label: 'Your notifications', variant: 'secondary', route: MINE_ROUTE})})}</div>`);
    else {
      // "Mark all as read" comes back through the address, once.
      if (params.get('read')) { markRead(notificationItems().map(i => i.id)); refreshBell(); const u = new URL(location.href); u.searchParams.delete('read'); history.replaceState(null, '', u); params.delete('read'); }
      bindNotif();
      show(livePage(d, params));
    }
    document.body.dataset.ready = 'true';
  });
}

mount({defaultRoute: INBOX_ROUTE, render});
