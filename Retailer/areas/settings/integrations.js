// Integrations and recovery (flow 60): the connections and their sync status, the sync errors, the conflict review,
// the retry, and the empty, loading, failed and permission-denied states. No Figma frame exists for this flow, so it is
// designed from the shared patterns (list rows, overview cards, the empty and message blocks, the save-and-return rule).
// Business rules: each record is listed once; the counts add up (sent = synced + failed + in conflict); a missing cost is
// not zero; retry sends only the failed records; the timestamps show when each source was last synced; no credentials
// appear anywhere. Retry completes with run=1 to the list with a toast.
import {mount, goTo} from '../../components/app.js';
import {button, messageCard, skeletonCard, emptyBlock, notice} from '../../components/ui.js';
import {loadJson} from '../../components/data.js';
import {pageHead, wide, nameCell} from '../../components/retail-parts.js';
import {scannerOf} from '../../components/smart-buy.js';
import {loadChannels} from '../../components/channels-data.js';
import {loadMessaging} from '../../components/messaging-data.js';
import {withMachines} from '../../components/checkin.js';
import {pagedTable, textCell, statusCell, menuCell, recordPage} from '../../components/list-parts.js';
import {loadCtx, buildFrame, setToast, showMain, ready} from '../team/team-frame.js';

const SETTINGS = 'f16.settings-home';
const HOME = 'f60.integrations-home';
const ERRORS = 'f60.integrations-errors';
const EMPTY = 'f60.integrations-no-errors';
const CONFLICTS = 'f60.integrations-conflicts';
const RETRYING = 'f60.integrations-retrying';
const RETRIED = 'f60.integrations-retried';
const ACTION_ROUTE = {pos: EMPTY, accounting: ERRORS, payroll: CONFLICTS};
const FILE = 'integrations.json';

// One status word and, under it, how many records it is about.
const statusOf = c => (c.failed ? [['danger', 'Failed'], `${c.failed} records`] : c.conflicts ? [['warning', 'To review'], `${c.conflicts} conflicts`] : [['success', 'Connected'], '']);

function listPage(d, denied) {
  const head = pageHead({back: {label: d.crumbRoot, route: SETTINGS}, title: d.title, lead: d.sub});
  const rows = d.connections.map(c => {
    const items = denied ? [] : [{label: c.action === 'View status' ? 'View' : c.action, icon: c.action === 'View status' ? 'file' : 'alert', route: ACTION_ROUTE[c.id]}];
    return {cells: [nameCell({title: c.name, sub: `${c.kind} · ${c.connectedBy}`, ...(denied ? {} : {route: ACTION_ROUTE[c.id]})}), textCell(c.lastSynced, `${c.synced} of ${c.sent} sent`), statusCell(...statusOf(c)),
      menuCell(`in-${c.id}`, `Actions for ${c.name}`, items)]};
  });
  const cols = (a, b) => [[a, 'minmax(0,2fr)'], [b, 'minmax(0,1.2fr)'], ['Status', 'minmax(0,1fr)'], ['', 'var(--rt-control)']];
  const list = wide('connections', 'Connections', 'Other programs that exchange data with Grabt.', pagedTable({label: 'Connections', cols: cols('Connection', d.countLabels.lastSynced), rows, noun: ['connection', 'connections']}));
  return `<div class="list-page">${head}${denied ? `<div class="role-note">${notice({title: 'You can look, not change', text: d.denyNote, tone: 'info'})}</div>` : ''}${list}${denied ? '' : devices(cols('Name', 'In use'))}</div>`;
}
// How orders come in, how customers hear from the business, and what is scanned or imported: one row each, with where it stands.
function devices(cols) {
  const apps = Object.values(loadChannels().apps), on = apps.filter(a => a.status !== 'off').length;
  const app = apps.some(a => a.status === 'failed') ? ['danger', 'Failed'] : apps.some(a => a.status === 'paused') ? ['warning', 'Paused'] : on ? ['success', 'Connected'] : ['neutral', 'Not set up'];
  const msg = loadMessaging(), scanner = scannerOf().kind, machines = withMachines().devices;
  const list = [
    ['ch', 'Sales channels', 'Delivery apps', `${on} ${on === 1 ? 'app' : 'apps'}`, app, {label: 'View', icon: 'file', route: 'f75.channels'}],
    ['ms', 'Messaging', 'Text and WhatsApp', msg.sms.mode === 'grabt' ? 'Sent through Grabt' : 'Your own account', ['success', 'Connected'], {label: 'View', icon: 'file', route: 'f76.messaging'}],
    ['sc', 'Barcode scanner', 'At the till and in stock', scanner === 'none' ? 'No scanner' : scanner === 'usb' ? 'USB' : 'Bluetooth', scanner === 'none' ? ['neutral', 'Not set up'] : ['success', 'Connected'], {label: 'Set up', icon: 'settings', route: 'f73.scanner'}],
    ['fm', 'Fingerprint machines', 'For attendance, kept in Team', machines.length ? `${machines.length} ${machines.length === 1 ? 'machine' : 'machines'}` : 'No machine', machines.length ? ['success', 'Connected'] : ['neutral', 'Not set up'], {label: 'View', icon: 'file', route: 'f49.machines'}]];
  const rows = list.map(([id, title, sub, use, state, go]) => ({cells: [nameCell({title, sub, route: go.route, query: go.query}), textCell(use), statusCell(state), menuCell(`dv-${id}`, `Actions for ${title}`, [go])]}));
  return wide('devices', 'Sales and devices', 'How orders come in, how customers hear from you, and what you scan with.', pagedTable({label: 'Sales and devices', cols, rows, noun: ['item', 'items']}));
}

function render({route, found, params}) {
  return Promise.all([loadCtx(), loadJson(FILE)]).then(([ctx, d]) => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const view = found.state.view;
    const back = {label: d.title, route: HOME};
    const retry = label => button({label, variant: 'primary', route: RETRYING, query: {run: '1'}});
    const detail = (title, parts, main = '') => recordPage(pageHead({back, title, lead: d.sub, mainHtml: main}), ...parts);
    let html;
    if (view.page === 'list') html = listPage(d, !!view.denied);
    else if (view.page === 'errors') {
      const e = d.errorsPage;
      html = detail(e.title, [wide('errors', 'Failed records', e.text, pagedTable({label: 'Failed records', cols: [['Record', 'minmax(0,1fr)'], ['Date', 'minmax(0,0.8fr)'], ['Problem', 'minmax(0,3fr)']],
        rows: e.records.map(r => ({cells: [textCell(r.id), textCell(r.date), textCell(r.problem)]})), page: params.get('page'), noun: ['record', 'records']}))], retry(e.retry));
    } else if (view.page === 'empty') {
      const c = d.connections.find(x => x.id === 'pos');
      html = detail(`${c.name}: sync status`, [emptyBlock({title: d.noErrors.title, text: d.noErrors.text, lead: 'check'})]);
    } else if (view.page === 'conflicts') {
      const c = d.conflictsPage;
      html = detail(c.title, [wide('conflicts', 'Conflicts', c.text, pagedTable({label: 'Conflicts', cols: [['Shift', 'minmax(0,2fr)'], [c.grabtLabel, 'minmax(0,1fr)'], [c.payrollLabel, 'minmax(0,1fr)']],
        rows: c.conflicts.map(x => ({cells: [textCell(x.title), textCell(x.grabt), textCell(x.payroll)]})), noun: ['conflict', 'conflicts']}))], retry(c.primary));
    } else if (view.page === 'retrying') {
      if (view.saving && params.get('run') === '1') { goTo(RETRIED); return; }
      html = detail(d.title, [messageCard({title: d.retrying.title, text: d.retrying.text})], button({label: d.retrying.primary, variant: 'primary', disabled: true, busy: true}));
    } else if (view.page === 'loading') {
      html = recordPage(pageHead({back: {label: d.crumbRoot, route: SETTINGS}, title: d.title, lead: d.sub}), ...Array.from({length: 3}, () => skeletonCard(2)));
    } else {
      // Recoverable failure: the list did not load; retry shows the list again.
      html = recordPage(pageHead({back: {label: d.crumbRoot, route: SETTINGS}, title: d.title, lead: d.sub}),
        messageCard({title: d.errors.title, text: d.errors.text, actions: button({label: d.errors.retry, variant: 'primary', route: HOME})}));
    }
    showMain(html);
    setToast(view.toast ? d.toasts[view.toast] : '');
    ready();
  });
}

mount({defaultRoute: HOME, render});
