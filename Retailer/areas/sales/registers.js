// Registers: flows 43 and 47 (owner, 25 Nov 2026; design system 27 Nov, samples system/look/?s=registers and ?s=batch). Store-driven journey:
// the cash differences waiting for a review, then the registers with their device and session (search, filters, paging), a register's page with
// its session history, adding and editing a register (name, device chosen from the devices that are free), archiving a register that has no
// open session or sale (the device is released, the history stays) and restoring it, a session's page, and the review of a closing cash
// difference by a manager who was not the cashier.
import {acts, has} from '../../components/access.js';
import {mount} from '../../components/app.js';
import {esc, button, chip, dropdown, formField, notice} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {pageHead, moreMenu, nameCell, change, ask, part, wide, panel, totals, facts} from '../../components/retail-parts.js';
import {loadCtx, buildFrame, salesList, missingPage, filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, actCell, factsPanel, recordHead, recordPage, textLink, subOf, card, editable, setToast, showMain, ready, goTo} from './pos-frame.js';
import {CURRENT_USER, showDate, money, registerOf, deviceOf, freeDevices, registerState, REG_STATE_LABEL, registerProblems, saveRegister, archiveProblem, archiveRegister, restoreRegister,
  sessionOf, sessionsOfRegister, openSessionOf, expectedCash, cashTaken, salesOfSession, needsReview, REVIEW_LABEL, reviewProblem, reviewDifference, REG_NAME_MAX} from '../../components/sales-data.js';
import {cashRows, handinTable} from './handin-table.js';
import {sees} from '../../components/access.js';
// A cashier sees their own sessions: another person's counts and takings are the shop's (plan, section 7).
const seesSession = ses => sees('shopTotals') || ses.openedBy === CURRENT_USER.name;
const seesExpected = ses => sees('expectedCash') && ses.openedBy !== CURRENT_USER.name; // never the person counting (plan, Q4)

const HOME = 'f43.registers-home';
const TOASTS = {added: 'Register added', edited: 'Register saved', archived: 'Register archived', restored: 'Register restored', decided: 'Decision recorded'};
const by = () => ({name: CURRENT_USER.name, role: CURRENT_USER.role});
const when = (date, time) => `${showDate(date)}, ${time}`;
const TONE = {open: 'success', ready: 'success', setup: 'warning', offline: 'warning', archived: 'neutral'};
const registerWord = (S, r) => { const k = registerState(S, r); return [TONE[k], REG_STATE_LABEL[k]]; };
// A session: open, closed with the cash that was expected, or closed with a difference and where its review stands.
const sessionWord = x => (x.review ? [x.review.state === 'approved' ? 'neutral' : 'warning', REVIEW_LABEL[x.review.state]] : ['success', x.status === 'closed' ? 'Matched' : 'Open']);
const diffText = x => (x.difference === undefined ? '—' : x.difference === 0 ? 'None' : `${x.difference > 0 ? 'Over' : 'Short'} ${money(Math.abs(x.difference))}`);
const diffCell = x => (x.difference ? `<div class="qty">${change('bad', '', diffText(x))}</div>` : numCell(diffText(x)));
const toReview = x => !!x.review && ['pending', 'queried'].includes(x.review.state);

// What can be done with one register, from its row or its page. skip: the action already on the page's button.
function registerActions(S, r, skip = '') {
  const ses = openSessionOf(S, r.id), k = registerState(S, r);
  if (r.status === 'archived') return [skip === 'restore' ? null : {label: 'Restore register', icon: 'undo', route: 'f43.register-restoring', query: {reg: r.id}}];
  return [
    ses && skip !== 'sale' ? {label: 'New sale', icon: 'plus', route: 'f44.pos-start', query: {reg: r.id}} : null,
    ses ? {label: 'Close the session', icon: 'check', route: 'f46.session-close', query: {session: ses.id}} : null,
    k === 'ready' && skip !== 'open' ? {label: 'Open the register', icon: 'till', route: 'f46.session-open', query: {reg: r.id}} : null,
    skip !== 'edit' ? {label: 'Edit register', icon: 'pencil', route: 'f43.register-form', query: {reg: r.id}} : null,
    {label: 'Archive register', icon: 'trash', route: 'f43.register-archive', query: {reg: r.id}, danger: true},
  ];
}

// ---------- the list ----------
function listPage(ctx, params) {
  const S = ctx.S;
  const view = {q: params.get('q') || '', st: params.get('st') || 'all', dv: params.get('dv') || 'all'};
  const picked = {st: view.st, dv: view.dv};
  const textOf = (r, extra = '') => `${r.id} ${r.name} ${r.device || ''} ${(deviceOf(S, r.device) || {}).name || ''} ${extra}`;
  const fields = r => ({st: registerState(S, r), dv: r.device ? 'yes' : 'no'});
  const reviews = shownRows(needsReview(S).map(x => {
    const r = registerOf(S, x.register);
    return {text: textOf(r, `${x.id} ${x.openedBy}`), f: fields(r), cells: [
      nameCell({title: x.id, sub: `Closed ${when(x.closedOn, x.closedAt)}`, route: 'f43.session-view', query: {session: x.id}}), textCell(r.name), textCell(x.openedBy), diffCell(x), statusCell(sessionWord(x)),
      actCell({label: 'Review', route: 'f47.diff-review', query: {session: x.id}, aria: `Review difference ${x.id}`})]};
  }), {q: view.q, picked});
  const rows = shownRows(S.registers.map(r => {
    const ses = openSessionOf(S, r.id);
    return {text: textOf(r, ses ? `${ses.id} ${ses.openedBy}` : ''), f: fields(r), cells: [
      nameCell({title: r.name, sub: r.id, route: 'f43.register-detail', query: {reg: r.id}}), textCell(r.device || 'Not linked', r.device ? (deviceOf(S, r.device) || {}).name || '' : ''),
      textCell(ses ? ses.openedBy : 'Nobody'), ...(sees('expectedCash') ? [numCell(!ses ? '—' : seesExpected(ses) ? money(expectedCash(S, ses)) : 'After counting')] : []), statusCell(registerWord(S, r)), menuCell(`reg-${r.id}`, `Actions for ${r.name}`, registerActions(S, r))]};
  }), {q: view.q, picked});
  if (!S.registers.length) return salesList(ctx, 'registers', pagedTable({label: 'Registers', cols: [], rows: [], empty: {title: 'No register yet', text: 'A sale is rung up on a register.', action: button({label: 'New register', variant: 'primary', route: 'f43.register-form', lead: 'plus'}), lead: 'till'}}), {main: false});
  const bar = filterBar({q: view.q, search: 'Search register, session, cashier or device', filters: [
    {id: 'st', label: 'Status', value: view.st, options: optionsOf('All statuses', Object.entries(REG_STATE_LABEL).map(([value, label]) => ({value, label})))},
    {id: 'dv', label: 'Device', value: view.dv, options: optionsOf('Any device', [{value: 'yes', label: 'Linked'}, {value: 'no', label: 'Not linked'}])},
  ]});
  const waiting = needsReview(S).length;
  const reviewPart = reviews.length && (acts('cash.review') || has('finance')) ? wide('reviews', 'Cash differences to review', `${waiting === 1 ? 'One session' : `${waiting} sessions`} closed with a different amount.`,
    pagedTable({label: 'Cash differences awaiting review', page: params.get('rp'), param: 'rp', noun: ['session', 'sessions'], rows: reviews,
      cols: [['Session', 'minmax(0,1.5fr)'], ['Register', 'minmax(0,1.2fr)'], ['Cashier', 'minmax(0,1.2fr)'], ['Difference', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.9fr)'], ['Action', 'var(--size-160)']]})) : '';
  return salesList(ctx, 'registers', bar + reviewPart + wide('registers', 'Registers', '', pagedTable({label: 'Registers', page: params.get('page'), noun: ['register', 'registers'], rows, empty: noMatch(HOME),
    cols: [['Register', 'minmax(0,1.5fr)'], ['Device', 'minmax(0,1.3fr)'], ['In use by', 'minmax(0,1.2fr)'], ...(sees('expectedCash') ? [['Cash expected', 'minmax(0,1fr)']] : []), ['Status', 'minmax(0,0.9fr)'], ['Action', 'var(--rt-control)']]})));
}

// ---------- one register ----------
function detailPage(ctx, params) {
  const S = ctx.S, back = {label: 'Registers', route: HOME};
  const r = registerOf(S, params.get('reg') || '');
  if (!r) return missingPage({back, title: 'Register not found', text: 'Open it from Registers.'});
  const ses = openSessionOf(S, r.id), dev = r.device ? deviceOf(S, r.device) : null, k = registerState(S, r);
  const main = k === 'archived' ? ['restore', {label: 'Restore register', route: 'f43.register-restoring', query: {reg: r.id}, lead: 'undo'}]
    : k === 'open' ? ['sale', {label: 'New sale', route: 'f44.pos-start', query: {reg: r.id}, lead: 'plus'}]
    : k === 'ready' ? ['open', {label: 'Open register', route: 'f46.session-open', query: {reg: r.id}, lead: 'till'}]
    : ['edit', {label: 'Edit register', route: 'f43.register-form', query: {reg: r.id}, lead: 'pencil'}];
  const head = recordHead({back, title: r.name, state: registerWord(S, r), line: `${r.id} · ${ctx.branch}`, mainHtml: button({...main[1], variant: 'primary'}),
    menuHtml: moreMenu('page-more', 'Register actions', registerActions(S, r, main[0]))});
  const warn = k === 'setup' ? notice({title: 'This register needs a device', text: 'Link a device before it can open.', tone: 'warning'})
    : k === 'offline' ? notice({title: `Device ${r.device} is offline`, text: 'Connect it, or link another device, before the register opens.', tone: 'warning'}) : '';
  const about = part('register', 'Register', 'Its device and session.', factsPanel([
    ['Device', dev ? `${dev.id} · ${dev.name} · ${dev.status}` : 'Not linked'],
    ['Open session', ses ? textLink(`${ses.id} · ${ses.openedBy}`, 'f43.session-view', {session: ses.id}) : 'None', 'html'],
    ['Open since', ses ? when(ses.openedOn, ses.openedAt) : ''],
    ['Cash expected', ses && seesExpected(ses) ? money(expectedCash(S, ses)) : ''],
    ['Created', showDate(r.createdOn)],
    ['Archived', r.archivedOn ? showDate(r.archivedOn) : ''],
  ]));
  const history = wide('sessions', 'Sessions', 'Every opening and closing.', pagedTable({label: 'Session history', page: params.get('page'), noun: ['session', 'sessions'],
    cols: [['Session', 'minmax(0,1.5fr)'], ['Cashier', 'minmax(0,1.2fr)'], ['Counted', 'minmax(0,0.9fr)'], ['Difference', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.9fr)']],
    rows: sessionsOfRegister(S, r).filter(x => seesSession(x)).map(x => ({cells: [nameCell({title: x.id, sub: `Opened ${when(x.openedOn, x.openedAt)}`, route: 'f43.session-view', query: {session: x.id}}), textCell(x.openedBy),
      numCell(x.counted === undefined ? '—' : money(x.counted)), diffCell(x), statusCell(sessionWord(x))]})),
    empty: {title: 'No session yet', text: 'Open the register to start one.', lead: 'history'}}));
  return recordPage(head, warn, about, history);
}
function archiveDialog(S, r) {
  const keep = {label: 'Keep register', route: 'f43.register-detail', query: {reg: r.id}};
  const problem = archiveProblem(S, r);
  if (problem) return ask({id: 'archive', title: `${r.name} cannot be archived yet`, text: problem, no: {...keep, label: 'Close'}});
  return ask({id: 'archive', title: `Archive ${r.name}?`, text: `It leaves Checkout and its device ${r.device || ''} is released. Its history stays, and it can be restored.`, no: keep, yes: {label: 'Archive register', route: 'f43.register-archived', query: {reg: r.id}}});
}

// ---------- add or edit ----------
function formState(ctx, params) {
  const S = ctx.S, id = params.get('reg') || '', rec = id ? registerOf(S, id) : null;
  const pick = (k, d) => (params.has(k) ? params.get(k) : d);
  const v = {name: pick('name', rec ? rec.name : ''), device: pick('dev', rec ? rec.device || '' : '')};
  const dv = v.device === 'none' ? '' : v.device;
  const e = registerProblems(S, {id, name: v.name, device: dv});
  const touched = params.get('check') === '1' || params.has('name') || params.has('dev');
  const changed = !rec || v.name.trim() !== rec.name || (dv || null) !== rec.device;
  return {id, rec, v, dv, e, touched, changed, ok: !Object.keys(e).length && changed};
}
function formPage(ctx, params) {
  const S = ctx.S, st = formState(ctx, params);
  if (st.id && !st.rec) return missingPage({back: {label: 'Registers', route: HOME}, title: 'Register not found', text: 'Open it from Registers.'});
  const back = st.rec ? {label: st.rec.name, route: 'f43.register-detail', query: {reg: st.id}} : {label: 'Registers', route: HOME};
  const name = editable(formField({id: 'f-name', label: 'Register name (required)', value: st.v.name, helper: 'For example: Front counter 03', error: st.touched ? st.e.name || '' : ''}), 'f-name', 'name');
  const devs = freeDevices(S, st.id);
  const locked = st.rec && openSessionOf(S, st.rec.id);
  const devField = `<div class="form-field${st.touched && st.e.device ? ' has-error' : ''}"><p class="field-label">Device</p>${dropdown({id: 'dev', label: 'Device', param: 'dev', value: st.dv || 'none', fullWidth: true,
    options: [{value: 'none', label: 'No device yet'}, ...devs.map(d => ({value: d.id, label: `${d.id} · ${d.name}${d.status === 'offline' ? ' · offline' : ''}`}))]})}<p class="field-help">${locked ? 'Close the session to change it.' : 'Only free devices are listed.'}</p>${st.touched && st.e.device ? `<p class="field-error">${esc(st.e.device)}</p>` : ''}</div>`;
  const keep = Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'check'].includes(k)));
  return pageHead({back, title: st.rec ? 'Edit register' : 'New register', lead: ctx.branch}) +
    `<div class="stack">${card('Register', `<p class="card-text">A register opens from Checkout with the cash in its drawer counted.</p><div class="form-grid">${name}${devField}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: back.route, query: back.query})}${button({label: st.rec ? 'Save changes' : 'Save register', variant: 'primary', route: 'f43.register-saving', query: {...keep, name: st.v.name, dev: st.v.device, v: String(S.registers.length), run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.changed ? 'Complete the highlighted fields' : 'Nothing has changed'})}</div>`;
}

// ---------- one session and the review of its difference ----------
function sessionPage(ctx, params) {
  const S = ctx.S, x = sessionOf(S, params.get('session') || '');
  if (!x) return missingPage({back: {label: 'Registers', route: HOME}, title: 'Session not found', text: 'Open it from a register.'});
  const r = registerOf(S, x.register), live = x.status === 'open';
  const head = recordHead({back: {label: r.name, route: 'f43.register-detail', query: {reg: r.id}}, title: x.id, state: sessionWord(x), line: `${r.name} · ${x.openedBy}`,
    mainHtml: toReview(x) ? button({label: 'Review difference', variant: 'primary', route: 'f47.diff-review', query: {session: x.id}, lead: 'check'}) : live ? button({label: 'New sale', variant: 'primary', route: 'f44.pos-start', query: {reg: r.id}, lead: 'plus'}) : '',
    menuHtml: moreMenu('page-more', 'Session actions', [live ? {label: 'Close the session', icon: 'check', route: 'f46.session-close', query: {session: x.id}} : null, {label: 'Print this page', icon: 'printer', print: true}])});
  const about = part('session', 'Session', 'Who ran it and when.', factsPanel([
    ['Register', textLink(`${r.name} · ${r.id}`, 'f43.register-detail', {reg: r.id}), 'html'], ['Cashier', x.openedBy], ['Opened', when(x.openedOn, x.openedAt)],
    ['Closed', live ? '' : when(x.closedOn, x.closedAt)], ['Closed by', live ? '' : x.closedBy], ['Reason given', x.reason || '']]));
  const cash = part('cash', 'Cash', live && !seesExpected(x) ? 'What the drawer should hold shows after it is counted.' : 'What the drawer should hold.', panel(totals([
    ['Opening cash', money(x.opening)], ...(live && !seesExpected(x) ? [] : [...cashRows(S, x, live ? cashTaken(S, x) : x.expected - x.opening), ['Cash expected', money(live ? expectedCash(S, x) : x.expected), 'total']]),
    ...(live ? [] : [['Counted at closing', money(x.counted)], ['Difference', diffText(x)]])])));
  const review = x.review && x.review.state !== 'pending' ? part('decision', 'Review', 'What a manager decided.', factsPanel([
    ['Decision', REVIEW_LABEL[x.review.state]], ['Decided by', x.review.by], ['When', when(x.review.on, x.review.at)], ['Note', x.review.note || '']])) : '';
  const sales = wide('sales', 'Sales', 'Rung up in this session.', pagedTable({label: 'Sales in this session', page: params.get('page'), noun: ['sale', 'sales'],
    cols: [['Receipt', 'minmax(0,2fr)'], ['Cashier', 'minmax(0,1.4fr)'], ['Total', 'minmax(0,1fr)']],
    rows: salesOfSession(S, x).map(s => ({cells: [nameCell({title: s.receipt, sub: `${s.id} · ${s.time}`, route: 'f42.sale-view', query: {sale: s.id}}), textCell(s.cashier), numCell(money(s.total))]})),
    empty: {title: 'No sale in this session', text: 'A paid sale shows here.', lead: 'till'}}));
  return recordPage(head, about, ...(seesSession(x) ? [cash, review, sales, handinTable(S, x)] : []));
}
function reviewState(ctx, params) {
  const S = ctx.S, x = sessionOf(S, params.get('session') || '');
  if (!x || !x.review) return {x: null};
  const v = {decision: params.get('decision') || '', note: params.get('note') || ''};
  const problem = reviewProblem(x, by(), v);
  return {x, v, problem, ok: !problem};
}
function reviewPage(ctx, params) {
  const S = ctx.S, st = reviewState(ctx, params);
  if (!st.x) return missingPage({back: {label: 'Registers', route: HOME}, title: 'Cash difference not found', text: 'Only a session closed with a difference is reviewed. Open it from Registers.'});
  const {x, v} = st, r = registerOf(S, x.register);
  if (!toReview(x)) return sessionPage(ctx, params);
  const touched = params.get('check') === '1' || v.decision !== '';
  const summary = facts([['Cashier', esc(x.openedBy)], ['Closed', `${esc(when(x.closedOn, x.closedAt))} · ${esc(x.closedBy)}`], ['Cash expected', money(x.expected)], ['Counted', money(x.counted)], ['Difference', `<strong>${esc(diffText(x))}</strong>`], ['Reason given by the cashier', esc(x.reason || '—')],
    ['Review status', chip(...sessionWord(x))], ...(x.review.state === 'queried' ? [['Queried by', `${esc(x.review.by)}: ${esc(x.review.note)}`]] : [])]);
  // One notice: the person's own session first, then a role that may not decide.
  const warn = x.openedBy === by().name ? notice({title: 'You were the cashier', text: 'Another manager must decide your own difference.', tone: 'warning'})
    : st.problem && /may review cash/.test(st.problem) ? notice({title: 'Your role cannot review cash differences', text: 'Another person can, or the role can be changed in Team, Roles and permissions.', tone: 'warning'}) : '';
  const decision = `<div class="form-field${touched && !['approved', 'queried'].includes(v.decision) ? ' has-error' : ''}"><p class="field-label">Decision (required)</p>${dropdown({id: 'decision', label: 'Decision', param: 'decision', value: v.decision, placeholder: 'Choose a decision', fullWidth: true, options: [{value: 'approved', label: 'Approve the difference'}, {value: 'queried', label: 'Query: ask for an explanation'}]})}${touched && !['approved', 'queried'].includes(v.decision) ? '<p class="field-error">Choose a decision.</p>' : ''}</div>`;
  const note = editable(formField({id: 'f-note', label: v.decision === 'queried' ? 'What is queried (required)' : 'Note (optional)', value: v.note, error: touched && v.decision === 'queried' && v.note.trim().length < 3 ? 'Say what is queried.' : ''}), 'f-note', 'note');
  const back = {label: x.id, route: 'f43.session-view', query: {session: x.id}};
  return pageHead({back, title: 'Review difference', lead: `${x.id} · ${r.name} · ${subOf(ctx)}`}) + warn +
    // The driver cash of the session may explain the difference.
    `<div class="form-stop">${handinTable(S, x)}</div><div class="stack">${card('Cash difference', summary)}${card('Your decision', `<div class="form-grid">${decision}${note}</div>`)}</div>` +
    `<div class="form-footer">${button({label: 'Cancel', variant: 'secondary', route: back.route, query: back.query})}${button({label: 'Record decision', variant: 'primary', route: 'f47.diff-deciding', query: {session: x.id, decision: v.decision, note: v.note, run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.problem})}</div>`;
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    const S = ctx.S;
    const r = registerOf(S, params.get('reg') || '');
    let html = '', toastText = '', dialogId = '';
    switch (route) {
      case 'f43.register-saving': {
        const st = formState(ctx, params);
        const back = Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'v'].includes(k)));
        if (!st.ok || params.get('run') !== '1') { goTo('f43.register-form', {...back, check: '1'}); return; }
        // A new register carries the count of registers: the same address opened again (Back) adds nothing twice.
        if (!st.rec && params.get('v') !== String(S.registers.length)) { goTo(HOME, {}); return; }
        const res = saveRegister(S, {id: st.id, name: st.v.name, device: st.dv});
        goTo(res.register ? 'f43.register-detail' : 'f43.register-form', res.register ? {reg: res.register.id, saved: st.id ? 'edited' : 'added'} : {...back, check: '1'});
        return;
      }
      case 'f43.register-archived': if (r) archiveRegister(S, r); goTo(r ? 'f43.register-detail' : HOME, r ? {reg: r.id, saved: 'archived'} : {}); return;
      case 'f43.register-restoring': if (r) restoreRegister(S, r); goTo(r ? 'f43.register-detail' : HOME, r ? {reg: r.id, saved: 'restored'} : {}); return;
      case 'f47.diff-deciding': {
        const st = reviewState(ctx, params);
        if (!st.x || !st.ok || params.get('run') !== '1') { goTo(st.x ? 'f47.diff-review' : HOME, st.x ? {session: st.x.id, decision: params.get('decision') || '', note: params.get('note') || '', check: '1'} : {}); return; }
        reviewDifference(S, st.x, st.v, by());
        goTo('f43.session-view', {session: st.x.id, saved: 'decided'});
        return;
      }
      case 'f43.register-form': html = formPage(ctx, params); break;
      case 'f43.register-detail': html = detailPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; break;
      case 'f43.register-archive': html = detailPage(ctx, params); dialogId = r && r.status !== 'archived' ? 'archive' : ''; if (dialogId) html += archiveDialog(S, r); break;
      case 'f43.session-view': html = sessionPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; break;
      case 'f47.diff-review': html = reviewPage(ctx, params); break;
      default: html = listPage(ctx, params);
    }
    showMain(html);
    setToast(toastText);
    if (dialogId) openDialogById(dialogId);
    ready();
  });
}

mount({defaultRoute: HOME, render});
