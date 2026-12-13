// Team requests: flow 63 (owner, 25 Nov 2026). One store-driven list of the leave, correction and swap requests (search, Status and Type filters), a request record with what
// it will change, and the decision: approving applies it (the correction changes the attendance record, the swap moves the shift, the leave lowers the
// balance); rejecting needs a reason; nobody decides their own request.
import {mount} from '../../components/app.js';
import {esc, button, formField, emptyBlock, notice} from '../../components/ui.js';
import {nameCell, part, pageHead, wide} from '../../components/retail-parts.js';
import {money, filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, statusCell, actCell, numCell, menuCell, factsPanel, recordHead, recordPage, missingPage, formCard, choiceField, formFooter, formShell} from '../../components/list-parts.js';
import {loadCtx, buildFrame, by, editable, setToast, showMain, ready, goTo, canApprove, canManage, roleNote, subOf, teamList, isMyWork, REQUEST_STATUS, LEAVE_STATUS} from './team-frame.js';
import {showDate, dayLabel, shiftOf, nameOf, REQUEST_LABEL, LEAVE_KINDS, leaveLeft, requestOf, decideProblem, decideRequest, coverage, memberByName, refundPlace,
  activeMembers, memberOf, roleName, leaveAllowed, hasOwnBalance, leaveState, leaveUsed, balanceProblems, saveBalance, clearBalance} from '../../components/team-data.js';
import {HERE, setPlace, placesFor} from '../../components/place.js';
import {placeName} from '../../components/org-data.js';
import {loadSales, saleOf, returnProblems, createReturn, CONDITIONS} from '../../components/sales-data.js';
import {loadAll as loadStores} from '../../components/pricing-data.js';

const HOME = 'f63.requests-list';
const BACK = {label: 'Requests', route: HOME};
const BALANCES = 'f63.balances';
const TOASTS = {approved: 'Request approved', declined: 'Request rejected', balance: 'Leave days saved', balanceAll: 'Leave days saved for every employee', cleared: 'Back to the days for every employee'};
const kindLabel = k => (LEAVE_KINDS.find(x => x.value === k) || {label: k}).label;
const shortDate = d => showDate(d).replace(/ 2026$/, '');
const unitsOf = n => `${n} ${n === 1 ? 'unit' : 'units'}`;
const daysOf = n => `${n} ${n === 1 ? 'day' : 'days'}`;
const sumOf = (T, r) => r.type === 'leave' ? `${kindLabel(r.kind)} · ${shortDate(r.from)}${r.to !== r.from ? ' – ' + shortDate(r.to) : ''} · ${daysOf(r.days)}`
  : r.type === 'refund' ? `${r.receipt} · ${unitsOf(r.lines.reduce((n, l) => n + l.qty, 0))} · ${money(r.amount / 100)}`
  : r.type === 'correction' ? `${dayLabel(r.date)} · check-${r.field} ${r.recorded} to ${r.time}`
  : (() => { const s = shiftOf(T, r.shift); return s ? `${dayLabel(s.date)} · ${s.start}–${s.end} · to ${nameOf(T, r.with)}` : 'The shift is no longer on the roster'; })();

function listPage(ctx, params) {
  const T = ctx.T, q = params.get('q') || '', st = params.get('st') || 'all', ty = params.get('ty') || 'all';
  // What waits comes first, the longest waiting at the top; decided requests follow, the newest first.
  const own = isMyWork(), all = T.requests.filter(r => !own || (ctx.me && r.member === ctx.me.id));
  const sorted = [...all].sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || (a.status === 'pending' ? a.createdOn.localeCompare(b.createdOn) : b.createdOn.localeCompare(a.createdOn)));
  const rows = sorted.map(r => {
    const name = nameOf(T, r.member), details = sumOf(T, r);
    return {text: `${name} ${REQUEST_LABEL[r.type]} ${details} ${r.id}`, f: {st: r.status, ty: r.type},
      cells: [nameCell({title: REQUEST_LABEL[r.type], sub: r.id, route: 'f63.request-view', query: {r: r.id}, sr: r.id}), ...(own ? [] : [textCell(name)]), textCell(details), textCell(showDate(r.createdOn)), statusCell(REQUEST_STATUS[r.status]),
        actCell(r.status === 'pending' && canApprove(ctx) ? {label: 'Review', route: 'f63.request-view', query: {r: r.id}, aria: `Review ${REQUEST_LABEL[r.type].toLowerCase()} request ${r.id}`} : null)]};
  });
  const filters = filterBar({q, search: own ? 'Search type or details' : 'Search employee, type or details', filters: [
    {id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', ['pending', 'approved', 'declined'].map(k => ({value: k, label: REQUEST_STATUS[k][1]})))},
    {id: 'ty', label: 'Type', value: ty, options: optionsOf('All types', Object.entries(REQUEST_LABEL).map(([value, label]) => ({value, label})))}]});
  const list = pagedTable({label: 'Requests', cols: [['Request', 'minmax(0,1.1fr)'], ...(own ? [] : [['Employee', 'minmax(0,1.2fr)']]), ['Details', 'minmax(0,2.2fr)'], ['Asked', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--size-160)']],
    rows: shownRows(rows, {q, picked: {st, ty}}), page: params.get('page'), noun: ['request', 'requests'],
    empty: all.length ? noMatch(HOME) : {title: 'No request yet', text: own ? 'Your leave, correction and swap requests show here.' : 'Leave, correction and swap requests from staff appear here.'}});
  return teamList(ctx, 'requests', filters + list, {dots: canManage(ctx) ? [{label: 'Leave balances', icon: 'calendar', route: BALANCES}] : []});
}

// A refund is recorded by Sales in the branch where the sale was made, so it is decided with that branch chosen.
const elsewhere = r => r.type === 'refund' && r.status === 'pending' && refundPlace(r) !== HERE;
// A refund is recorded by Sales when it is approved, so check it still can be, as the approver.
function refundPreflight(r, status) {
  if (r.type !== 'refund' || status !== 'pending') return '';
  const S = loadSales(), sale = saleOf(S, r.sale);
  if (!sale) return 'The sale no longer exists.';
  const e = returnProblems(S, sale, r.lines.map(l => ({product: l.product, qty: l.qty, condition: l.condition})), r.reason, by());
  return Object.values(e)[0] || '';
}
function viewState(ctx, params) {
  const T = ctx.T, r = requestOf(T, params.get('r') || '');
  const v = {decision: params.get('decision') || '', note: params.get('note') || ''};
  const pre = r && v.decision === 'approved' ? refundPreflight(r, r.status) : '';
  return {r, v, problem: r ? elsewhere(r) ? `Choose ${placeName(refundPlace(r))} first.` : decideProblem(T, r, by(), v) || pre : ''};
}
// What the request asks for, and what approving it changes.
function requestFacts(T, r) {
  if (r.type === 'leave') {
    const left = leaveLeft(T, r.member, r.kind), cover = coverage(T, r.member, r.from, r.to);
    return [['Leave type', kindLabel(r.kind)], ['Days', `${showDate(r.from)} to ${showDate(r.to)} · ${daysOf(r.days)}`], ['Balance now', left === null ? 'No limit' : `${left} days`],
      ['Balance after approval', left === null ? 'No limit' : `${left - r.days} days`], ['Shifts missed', String(cover.shiftsMissed)], ['Fewest colleagues scheduled on a day', String(cover.thinnest)], ['Note from them', r.status === 'pending' ? r.note || '' : '']];
  }
  if (r.type === 'correction') return [['Day', dayLabel(r.date)], [`Recorded check-${r.field}`, r.recorded], ['Requested time', r.time], ['Reason', r.reason]];
  if (r.type === 'refund') return [['Branch', placeName(refundPlace(r))], ['Sale', `${r.sale} · receipt ${r.receipt}`], ['Reason', r.reason], ['Refund including tax', money(r.amount / 100)],
    ...r.lines.map(l => [l.name, `${unitsOf(l.qty)} · ${(CONDITIONS.find(c => c.value === l.condition) || {label: l.condition}).label.split(':')[0]}`]), ['Return recorded', r.returnId || '']];
  const s = shiftOf(T, r.shift);
  return [['Shift', s ? `${dayLabel(s.date)} · ${s.start}–${s.end} · ${s.location}` : 'No longer on the roster'], ['Passes to', nameOf(T, r.with)], ['Reason', r.reason]];
}
function viewPage(ctx, params) {
  const T = ctx.T, st = viewState(ctx, params), r = st.r, mayDecide = canApprove(ctx);
  if (!r || (isMyWork() && !(ctx.me && r.member === ctx.me.id))) return missingPage(BACK, 'Request not found', 'Open a request from Requests.');
  const head = recordHead({back: BACK, title: `${REQUEST_LABEL[r.type]} request`, state: REQUEST_STATUS[r.status], line: `${r.id} · ${nameOf(T, r.member)}`});
  const open = r.status === 'pending';
  const own = open && mayDecide && /own request/.test(decideProblem(T, r, by(), {decision: 'approved', note: ''})) ? notice({title: 'You cannot decide this request', text: 'It is your own, or you sent it. Another manager must decide it.', tone: 'warning'}) : '';
  const message = open && !mayDecide && !isMyWork() ? roleNote(ctx, 'Your role cannot decide team requests.') : own;
  const asked = part('request', 'Request', open ? 'What approving it changes.' : 'What was asked.', factsPanel([['Employee', nameOf(T, r.member)], ['Asked', showDate(r.createdOn)], ...requestFacts(T, r)]));
  const decided = open ? '' : part('decision', 'Decision', '', factsPanel([['Decided by', r.decidedBy], ['When', `${showDate(r.decidedOn)}${r.decidedAt ? ', ' + r.decidedAt : ''}`], ['Note', r.note || '']]));
  if (!open || !mayDecide) return recordPage(head, message, asked, decided);
  if (elsewhere(r)) {
    const there = placeName(refundPlace(r)), mine = placesFor(memberByName(T, by().name)).some(b => b.id === refundPlace(r));
    return recordPage(head, notice({title: `This sale was made at ${there}`, text: mine ? `Choose ${there} to decide the refund: the return is recorded there.` : `Only a person who works at ${there} can decide this refund.`, tone: 'warning'}), asked,
      formFooter({route: HOME}, mine ? button({label: `Go to ${there}`, variant: 'primary', id: 'go-place'}) : ''));
  }
  const touched = params.has('decision') || params.get('check') === '1', unchosen = !['approved', 'declined'].includes(st.v.decision);
  const decision = choiceField({id: 'decision', label: 'Decision (required)', value: st.v.decision, placeholder: 'Choose a decision', options: [{value: 'approved', label: 'Approve'}, {value: 'declined', label: 'Reject'}], error: touched && unchosen ? 'Choose a decision.' : ''});
  const note = editable(formField({id: 'f-note', label: st.v.decision === 'declined' ? 'Why it is rejected (required)' : 'Note (optional)', value: st.v.note, error: touched && st.v.decision === 'declined' && st.v.note.trim().length < 3 ? 'Say why it is rejected.' : ''}), 'f-note', 'note');
  const problem = st.v.decision && st.problem && !/why it is rejected/.test(st.problem) ? `<p class="field-error">${esc(st.problem)}</p>` : '';
  const record = button({label: 'Record decision', variant: 'primary', route: 'f63.request-deciding', query: {r: r.id, decision: st.v.decision, note: st.v.note, run: '1'}, disabled: !!st.problem, title: st.problem || ''});
  return recordPage(head, message, asked, `<div class="decide">${formCard('Your decision', `<div class="form-grid">${decision}${note}</div>${problem}`)}${formFooter({route: HOME}, record)}</div>`);
}

// ---------- leave balances: the days a year, for every employee or a person's own ----------
const leftOf = (T, id, kind) => `${leaveAllowed(T, id, kind) - leaveUsed(T, id, kind)} of ${leaveAllowed(T, id, kind)}`;
function balancesPage(ctx, params) {
  const T = ctx.T, q = params.get('q') || '', st = params.get('st') || 'all';
  const people = activeMembers(T);
  const rows = people.map(m => {
    const state = leaveState(T, m.id), own = hasOwnBalance(T, m.id);
    return {text: `${m.name} ${roleName(T, m)}`, f: {st: state},
      cells: [nameCell({title: m.name, sub: roleName(T, m)}), numCell(leftOf(T, m.id, 'annual')), numCell(leftOf(T, m.id, 'sick')), textCell(own ? 'Own' : 'Every employee'), statusCell(LEAVE_STATUS[state]),
        menuCell(`leave-${m.id}`, `Actions for ${m.name}`, [{label: 'Edit balance', icon: 'pencil', route: 'f63.balance-form', query: {who: m.id}},
          own ? {label: 'Use the days for every employee', icon: 'undo', route: 'f63.balance-cleared', query: {who: m.id}} : null].filter(Boolean))]};
  });
  const states = Object.entries(LEAVE_STATUS).map(([value, [, label]]) => ({value, label}));
  return recordPage(pageHead({back: BACK, title: 'Leave balances', lead: subOf()}),
    part('all', 'Every employee', 'The days a year, unless a person has their own.', factsPanel([['Annual leave', daysOf(T.allowance.annual)], ['Sick leave', daysOf(T.allowance.sick)], ['Unpaid leave', 'No limit']]),
      button({label: 'Edit', variant: 'ghost', compact: true, route: 'f63.balance-form', lead: 'pencil', aria: 'Edit the days for every employee'})),
    wide('people', 'Days left', 'After approved leave this year. The status follows annual leave.',
      filterBar({q, search: 'Search employee or role', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', states)}]}) +
      pagedTable({label: 'Leave balances', cols: [['Employee', 'minmax(0,1.6fr)'], ['Annual left', 'minmax(0,0.9fr)'], ['Sick left', 'minmax(0,0.9fr)'], ['Balance', 'minmax(0,1fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']],
        rows: shownRows(rows, {q, picked: {st}}), page: params.get('page'), noun: ['person', 'people'], empty: noMatch(BALANCES)})));
}
function balanceState(ctx, params) {
  const T = ctx.T, id = params.get('who') || '', m = id ? memberOf(T, id) : null;
  const now = kind => String(m ? leaveAllowed(T, m.id, kind) : T.allowance[kind]);
  const v = {annual: params.has('annual') ? params.get('annual') : now('annual'), sick: params.has('sick') ? params.get('sick') : now('sick')};
  const e = balanceProblems(T, {member: m ? m.id : '', ...v});
  const changed = v.annual !== now('annual') || v.sick !== now('sick');
  return {m, id, v, e, changed, ok: !Object.keys(e).length && changed};
}
function balanceForm(ctx, params) {
  const st = balanceState(ctx, params);
  if (st.id && !st.m) return missingPage({label: 'Leave balances', route: BALANCES}, 'Person not found', 'Open a person from Leave balances.');
  const input = (id, label) => editable(formField({id: 'f-' + id, label, value: st.v[id], error: st.e[id] || ''}), 'f-' + id, id);
  return formShell({back: {label: 'Leave balances', route: BALANCES}, title: st.m ? `${st.m.name}’s balance` : 'Days for every employee', lead: subOf(),
    cards: formCard('Days a year', `<div class="form-grid">${input('annual', 'Annual leave (days)')}${input('sick', 'Sick leave (days)')}</div>`,
      st.m ? 'This replaces the days for every employee.' : 'A person with their own balance keeps it.'),
    main: button({label: 'Save changes', variant: 'primary', route: 'f63.balance-saving', query: {who: st.id, annual: st.v.annual, sick: st.v.sick, run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.changed ? 'Correct the highlighted fields' : 'Nothing has changed'})});
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    if (route === 'f63.request-deciding') return decide(ctx, params);
    if (route.startsWith('f63.balance')) {
      if (isMyWork()) { goTo(HOME, {}); return; }
      if (route === 'f63.balance-saving') {
        const st = balanceState(ctx, params);
        if (!st.ok || params.get('run') !== '1' || !canManage(ctx)) { goTo(st.changed ? 'f63.balance-form' : BALANCES, st.changed ? {who: st.id, annual: st.v.annual, sick: st.v.sick} : {}); return; }
        saveBalance(ctx.T, {member: st.id, ...st.v}, by());
        goTo(BALANCES, {saved: st.id ? 'balance' : 'balanceAll'});
        return;
      }
      if (route === 'f63.balance-cleared') { goTo(BALANCES, clearBalance(ctx.T, params.get('who'), by()) ? {saved: 'cleared'} : {}); return; }
      showMain(route === 'f63.balance-form' ? balanceForm(ctx, params) : balancesPage(ctx, params));
      setToast(route === BALANCES ? TOASTS[params.get('saved')] || '' : '');
      ready();
      return;
    }
    showMain(route === 'f63.request-view' ? viewPage(ctx, params) : listPage(ctx, params));
    document.getElementById('go-place')?.addEventListener('click', () => { if (setPlace(refundPlace(requestOf(ctx.T, params.get('r'))))) location.reload(); });
    setToast(route === 'f63.request-view' ? '' : TOASTS[params.get('saved')] || '');
    ready();
  });
}

// Records the decision once. A refund is recorded by Sales first, with the approver's rights; the request keeps the link to the return.
function decide(ctx, params) {
  const T = ctx.T, st = viewState(ctx, params);
  if (!st.r) { goTo(HOME, {}); return; }
  if (st.problem || params.get('run') !== '1') { goTo('f63.request-view', {r: st.r.id, decision: st.v.decision, note: st.v.note, check: '1'}); return; }
  const finish = () => { decideRequest(T, st.r, st.v, by()); goTo(HOME, {saved: st.v.decision}); };
  if (st.r.type !== 'refund' || st.v.decision !== 'approved') { finish(); return; }
  return loadStores().then(([, demo]) => {
    const S = loadSales(), sale = saleOf(S, st.r.sale);
    const made = createReturn(S, demo, sale, {lines: st.r.lines, reason: st.r.reason}, by(), {requestedBy: nameOf(T, st.r.member), request: st.r.id});
    if (!made.ret) { goTo('f63.request-view', {r: st.r.id, decision: st.v.decision, note: st.v.note, check: '1'}); return; }
    st.r.returnId = made.ret.id;
    finish();
  });
}

mount({defaultRoute: HOME, render});
