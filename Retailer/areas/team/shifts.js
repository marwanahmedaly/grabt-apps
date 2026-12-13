// Shifts: flow 48 (owner, 25 Nov 2026). Store-driven roster: a week at a time (previous and next), search and filters, hours per person, adding and editing a
// shift with the real checks (clash, rest, 48 hours, where the person works, leave), a reason to change a published shift, removing with a confirm,
// publishing the drafts of the week, and asking for a swap that goes to Requests.
import {mount} from '../../components/app.js';
import {esc, button, formField, emptyBlock, notice} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {pageHead, moreMenu, figures, part, ask, choiceCards} from '../../components/retail-parts.js';
import {dialog} from '../../components/ui.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, twoCell, textCell, numCell, statusCell, menuCell, factsPanel, recordPage, missingPage, formCard, choiceField, formFooter, formShell} from '../../components/list-parts.js';
import {loadCtx, buildFrame, subOf, by, editable, setToast, showMain, ready, goTo, dateInput, bindDates, peopleDropdown, rangePicker, bindRanges, windowOf, canManage, teamList, isMyWork, SHIFT_STATUS} from './team-frame.js';
import {showDate, dayLabel, addDays, TODAY_ISO, weekStart, LOCATIONS, memberOf, roleName, nameOf, activeMembers, shiftOf, shiftsInRange, weeklyMins, hoursText, shiftMins, shiftProblems, saveShift, removeShiftProblem,
  removeShift, publishRange, approvedLeave, swapProblems, requestSwap, MAX_WEEK, isIso, TIME_RE,
  openShiftOf, openShiftsFrom, openShiftState, openShiftProblems, addOpenShift, removeOpenShift, candidatesFor, assignOpenShift} from '../../components/team-data.js';

const HOME = 'f48.shifts-week', DEFAULT_WEEK = '2026-10-19';
const BACK = query => ({label: 'Shifts', route: HOME, query});
const OPEN = 'f48.open-shifts';
const TOASTS = {added: 'Shift added as a draft', saved: 'Shift saved', removed: 'Shift removed', swap: 'Swap request sent for a decision', open: 'Open shift added', taken: 'Shift given and published', dropped: 'Open shift removed'};
const wkOf = params => (isIso(params.get('wk') || '') ? weekStart(params.get('wk')) : DEFAULT_WEEK);
const customQ = params => { const f = params.get('from') || '', t = params.get('to') || ''; return isIso(f) && isIso(t) && t >= f ? {from: f, to: t} : null; };
const backQ = (params, date) => customQ(params) || {wk: weekStart(date)};
const winOf = params => { const wk = wkOf(params); return windowOf(params, {from: wk, to: addDays(wk, 6)}); };
const notFound = () => missingPage(BACK(), 'Shift not found', 'Open a shift from Shifts.');
const peopleField = (id, label, value, members, T, error) => `<div class="form-field${error ? ' has-error' : ''}"><p class="field-label">${esc(label)}</p>${peopleDropdown({id, label, param: id, value, members, roleName: m => roleName(T, m)})}${error ? `<p class="field-error">${esc(error)}</p>` : ''}</div>`;

function weekPage(ctx, params) {
  const T = ctx.T, win = winOf(params), wq = customQ(params) || {}, q = params.get('q') || '', lc = params.get('lc') || 'all', st = params.get('st') || 'all';
  const mg = canManage(ctx), me = ctx.me ? ctx.me.id : '', own = isMyWork();
  // In My work a person sees their own published shifts; a draft is not theirs yet.
  const all = shiftsInRange(T, win.from, win.to).filter(s => !own || (s.member === me && s.status === 'published'));
  const drafts = all.filter(s => s.status === 'draft').length;
  const weeks = []; for (let w = weekStart(win.from); w <= win.to; w = addDays(w, 7)) weeks.push(w);
  const people = [...new Set(all.map(s => s.member))].map(id => ({id, mins: all.filter(s => s.member === id).reduce((t, s) => t + shiftMins(s), 0), over: weeks.some(w => weeklyMins(T, id, w) > MAX_WEEK)}));
  const over = people.filter(p => p.over).length;
  // The period stays when the search or a filter is cleared or a figure is chosen.
  const keep = customQ(params) || (params.get('wk') ? {wk: win.from} : {});
  const next = own ? [...all].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start)).find(s => s.date >= TODAY_ISO) : null;
  const unfilled = openShiftsFrom(T).filter(o => !o.member);
  const numbers = figures('Shifts in numbers', own ? [
    {name: 'Your shifts', value: String(all.length), note: 'in this period'},
    {name: 'Hours planned', value: String(Math.round(all.reduce((t, s) => t + shiftMins(s), 0) / 60)), note: 'in this period'},
    {name: 'Next shift', value: next ? dayLabel(next.date) : 'None', note: next ? `${next.start}–${next.end} · ${next.location}` : 'in this period'},
  ] : [
    {name: 'Shifts', value: String(all.length), note: `for ${people.length} ${people.length === 1 ? 'person' : 'people'}`},
    {name: 'Drafts', value: String(drafts), note: drafts ? 'not published yet' : 'all published', route: HOME, query: {...keep, st: 'draft'}},
    {name: 'Open shifts', value: String(unfilled.length), note: unfilled.some(o => o.date === TODAY_ISO) ? 'one is today' : unfilled.length ? 'to fill' : 'all covered', route: OPEN},
    {name: 'Over 48 hours', value: String(over), note: over ? 'in one week' : 'nobody'},
  ]);
  const rows = all.map(s => {
    const m = memberOf(T, s.member), name = nameOf(T, s.member), on = `${name}, ${dayLabel(s.date)}`, leave = approvedLeave(T, s.member, s.date);
    const items = [mg && {label: 'Edit shift', icon: 'pencil', route: 'f48.shift-form', query: {s: s.id, ...wq}}, (mg || s.member === me) && {label: 'Request swap', icon: 'move', route: 'f48.swap-form', query: {s: s.id, ...wq}},
      mg && {label: 'Remove shift', icon: 'trash', route: 'f48.shift-remove', query: {s: s.id, ...wq}, danger: true}].filter(Boolean);
    return {text: `${name} ${s.location} ${dayLabel(s.date)}`, f: {lc: s.location, st: s.status},
      cells: [twoCell(dayLabel(s.date)), ...(own ? [] : [textCell(name, m ? roleName(T, m) : '')]), textCell(s.location, s.edited ? `Changed: ${s.edited.reason}` : ''), textCell(`${s.start}–${s.end}`),
        leave ? statusCell(SHIFT_STATUS.leave, SHIFT_STATUS[s.status][1]) : statusCell(SHIFT_STATUS[s.status]), menuCell(`shift-${s.id}`, `Actions for ${on}`, items)]};
  });
  const filters = filterBar({q, search: own ? 'Search place or day' : 'Search employee, place or day', filters: [{id: 'lc', label: 'Location', value: lc, options: optionsOf('All locations', LOCATIONS)},
    ...(own ? [] : [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', [{value: 'draft', label: 'Draft'}, {value: 'published', label: 'Published'}])}])]});
  const list = pagedTable({label: 'Shifts', cols: [['Day', 'minmax(0,1.2fr)'], ...(own ? [] : [['Employee', 'minmax(0,1.4fr)']]), ['Where', 'minmax(0,1.5fr)'], ['Time', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {lc, st}}), page: params.get('page'), noun: ['shift', 'shifts'],
    empty: all.length ? noMatch(HOME, keep) : {title: 'No shifts in this period', text: mg ? 'Add a shift, or choose another period.' : 'Choose another period.', action: mg ? button({label: 'Add shift', variant: 'secondary', route: 'f48.shift-form', query: {date: win.from, ...wq}, lead: 'plus'}) : '', lead: 'calendar'}});
  const hours = !own && people.length ? `<div class="record-page">${part('hours', 'Hours in this period', 'Each person’s planned time.', factsPanel(people.map(p => [nameOf(T, p.id), `${hoursText(p.mins)}${p.over ? ' · above 48 hours in a week' : ''}`])))}</div>` : '';
  const dots = mg ? [{label: 'Add shift', icon: 'plus', route: 'f48.shift-form', query: {date: win.from, ...wq}}, {label: 'Open shifts', icon: 'users', route: OPEN},
    drafts && {label: `Publish ${drafts === 1 ? '1 draft' : drafts + ' drafts'}`, icon: 'send', route: 'f48.shift-publishing', query: {from: win.from, to: win.to, ...(win.custom ? {} : {wk: win.from})}}].filter(Boolean) : [];
  return teamList(ctx, 'shifts', rangePicker({label: 'Period', from: win.from, to: win.to}) + numbers + filters + list + hours,
    {dots, note: mg || own ? '' : 'You can see the roster and ask for a swap of your own shift. Only a manager changes it.'});
}

function formState(ctx, params) {
  const T = ctx.T, cur = params.get('s') ? shiftOf(T, params.get('s')) : null;
  const pick = (k, d) => (params.has(k) ? params.get(k) : d);
  const v = {member: pick('who', cur ? cur.member : ''), date: pick('date', cur ? cur.date : ''), start: pick('start', cur ? cur.start : ''), end: pick('end', cur ? cur.end : ''), location: pick('loc', cur ? cur.location : ''), reason: pick('reason', '')};
  const e = shiftProblems(T, {id: cur ? cur.id : '', member: v.member, date: v.date, start: v.start.trim(), end: v.end.trim(), location: v.location});
  if (!v.member) e.member = 'Choose an active team member.';
  const needReason = cur && cur.status === 'published';
  if (needReason && v.reason.trim().length < 3) e.reason = 'Say why a published shift changes.';
  const touched = params.get('check') === '1' || ['who', 'date', 'start', 'end', 'loc'].some(k => params.has(k) && params.get(k) !== '' && k !== 'date') || (params.has('reason'));
  const changed = !cur || v.member !== cur.member || v.date !== cur.date || v.start.trim() !== cur.start || v.end.trim() !== cur.end || v.location !== cur.location;
  return {cur, v, e, touched, needReason, changed, ok: !Object.keys(e).length && changed};
}
function formPage(ctx, params) {
  const T = ctx.T, st = formState(ctx, params);
  if (params.get('s') && !st.cur) return notFound();
  const err = k => (st.touched ? st.e[k] || '' : '');
  const who = peopleField('who', 'Employee (required)', st.v.member, activeMembers(T), T, err('member'));
  const date = dateInput('date', {label: 'Day (required)', value: st.v.date, error: err('date'), helper: 'Today is 18 Oct 2026.'});
  const loc = choiceField({id: 'loc', label: 'Where (required)', value: st.v.location, placeholder: 'Choose a location', options: LOCATIONS.map(l => ({value: l, label: l})), error: err('location')});
  const start = editable(formField({id: 'f-start', label: 'Start time (required)', value: st.v.start, helper: '24-hour time, for example 08:00.', error: err('start')}), 'f-start', 'start');
  const end = editable(formField({id: 'f-end', label: 'End time (required)', value: st.v.end, error: err('end')}), 'f-end', 'end');
  const reason = st.needReason ? editable(formField({id: 'f-reason', label: 'Reason for the change (required)', value: st.v.reason, helper: 'This shift is already published.', error: err('reason')}), 'f-reason', 'reason') : '';
  const hours = TIME_RE.test(st.v.start.trim()) && TIME_RE.test(st.v.end.trim()) && st.v.end > st.v.start ? `<p class="field-help">${hoursText(shiftMins({start: st.v.start.trim(), end: st.v.end.trim()}))}${isIso(st.v.date) && st.v.member ? ` · ${hoursText(weeklyMins(T, st.v.member, weekStart(st.v.date), st.cur ? st.cur.id : ''))} already that week` : ''}</p>` : '';
  const keep = Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'check', 'v'].includes(k)));
  const back = BACK(customQ(params) || (st.v.date ? {wk: weekStart(st.v.date)} : {}));
  return formShell({back, title: st.cur ? 'Edit shift' : 'Add shift', lead: subOf(), cards: formCard('Shift', `<div class="form-grid">${who}${date}${loc}${start}${end}${reason}</div>${hours}`),
    main: button({label: 'Save shift', variant: 'primary', route: 'f48.shift-saving', query: {...keep, who: st.v.member, date: st.v.date, loc: st.v.location, start: st.v.start, end: st.v.end, v: String(T.seq.shift), run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.changed ? 'Complete the highlighted fields' : 'Nothing has changed'})});
}
function removeDialog(ctx, s, params) {
  const T = ctx.T, problem = removeShiftProblem(T, s, by()), query = backQ(params, s.date);
  return ask({id: 'remove', title: `Remove the shift of ${nameOf(T, s.member)}?`,
    text: problem || `${dayLabel(s.date)}, ${s.start}–${s.end} at ${s.location}.${s.status === 'published' ? ' It is published, so they are told it was removed.' : ''}`,
    yes: problem ? null : {label: 'Remove shift', route: 'f48.shift-removed', query: {s: s.id, ...(customQ(params) || {})}}, no: {label: problem ? 'Close' : 'Cancel', route: HOME, query}, danger: true});
}

function swapState(ctx, params) {
  const T = ctx.T, found = shiftOf(T, params.get('s') || ''), s = found && (!isMyWork() || (ctx.me && found.member === ctx.me.id)) ? found : null;
  const v = {with: params.get('with') || '', reason: params.get('reason') || ''};
  const e = s ? swapProblems(T, {shift: s.id, with: v.with, reason: v.reason}) : {};
  if (!v.with) e.with = 'Choose who takes the shift.';
  return {s, v, e, touched: params.get('check') === '1' || params.has('with') || params.has('reason'), ok: !!s && !Object.keys(e).length};
}
function swapPage(ctx, params) {
  const T = ctx.T, st = swapState(ctx, params);
  if (!st.s) return notFound();
  const err = k => (st.touched ? st.e[k] || '' : '');
  const who = peopleField('with', 'Who takes the shift (required)', st.v.with, activeMembers(T).filter(m => m.id !== st.s.member), T, err('with'));
  const reason = editable(formField({id: 'f-reason', label: 'Reason (required)', value: st.v.reason, error: err('reason')}), 'f-reason', 'reason');
  const blocked = st.e.shift ? notice({title: st.e.shift, tone: 'warning'}) : '';
  const back = BACK(backQ(params, st.s.date));
  const send = button({label: 'Send request', variant: 'primary', route: 'f48.swap-saving', query: {s: st.s.id, with: st.v.with, reason: st.v.reason, v: String(T.seq.req), run: '1', ...(customQ(params) || {})}, disabled: !st.ok, title: st.ok ? '' : 'Complete the highlighted fields', lead: 'send'});
  return recordPage(pageHead({back, title: 'Request a swap', lead: subOf()}), blocked,
    part('shift', 'The shift', '', factsPanel([['Employee', nameOf(T, st.s.member)], ['Day', dayLabel(st.s.date)], ['Time', `${st.s.start}–${st.s.end}`], ['Where', st.s.location]])),
    `<div class="decide">${formCard('Swap', `<div class="form-grid">${who}${reason}</div>`, 'A manager decides it under Requests.')}${formFooter(back, send)}</div>`);
}

function openPage(ctx, params) {
  const T = ctx.T, mg = canManage(ctx), q = params.get('q') || '', st = params.get('st') || 'all';
  const all = openShiftsFrom(T);
  const rows = all.map(o => {
    const state = openShiftState(o), role = roleName(T, {role: o.role}), on = `${role}, ${dayLabel(o.date)}`;
    return {text: `${role} ${dayLabel(o.date)} ${o.location} ${o.member ? nameOf(T, o.member) : ''}`, f: {st: state},
      cells: [twoCell(dayLabel(o.date), `${o.start}–${o.end} · ${o.location}`), textCell(role), textCell(o.member ? nameOf(T, o.member) : '—'), statusCell(SHIFT_STATUS[state]),
        mg && !o.member ? button({label: 'Assign', variant: 'secondary', compact: true, route: 'f48.open-assign', query: {o: o.id}, aria: `Assign ${on}`}) : '<div></div>',
        menuCell(`open-${o.id}`, `Actions for ${on}`, [o.member ? {label: 'View on the roster', icon: 'calendar', route: HOME, query: {wk: weekStart(o.date)}} : mg && {label: 'Remove shift', icon: 'trash', route: 'f48.open-removed', query: {o: o.id}, danger: true}].filter(Boolean))]};
  });
  const states = ['none', 'fill', 'covered'].map(v => ({value: v, label: SHIFT_STATUS[v][1]}));
  const add = mg ? button({label: 'Add shift', variant: 'primary', route: 'f48.open-form', lead: 'plus'}) : '';
  return `<div class="list-page">` + pageHead({back: {label: 'Shifts', route: HOME}, title: 'Open shifts', lead: `${subOf()} · from today`, mainHtml: add}) +
    filterBar({q, search: 'Search role, place or day', filters: [{id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', states)}]}) +
    pagedTable({label: 'Open shifts', cols: [['Shift', 'minmax(0,1.6fr)'], ['Role', 'minmax(0,1.1fr)'], ['Who', 'minmax(0,1.1fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--size-160)'], ['', 'var(--rt-control)']],
      rows: shownRows(rows, {q, picked: {st}}), page: params.get('page'), noun: ['shift', 'shifts'],
      empty: all.length ? noMatch(OPEN) : {title: 'No open shift', text: 'Add a shift that still needs a person.', lead: 'calendar'}}) + '</div>';
}
function assignDialog(ctx, o) {
  const T = ctx.T, list = candidatesFor(T, o), first = list.find(c => !c.problem);
  const cards = list.map(c => ({value: c.m.id, title: c.m.name, off: !!c.problem, note: c.problem || `${roleName(T, c.m)} · ${hoursText(c.mins)} that week`}));
  return dialog({id: 'assign', title: 'Who takes this shift?',
    body: `<p>${esc(`${roleName(T, {role: o.role})}, ${dayLabel(o.date)}, ${o.start}–${o.end} at ${o.location}.`)}</p>` +
      (list.length ? choiceCards('who', 'Person', cards, first ? first.m.id : '') : '<p>No one with this role works here. Add a person in Team.</p>'),
    actions: button({label: 'Cancel', variant: 'secondary', route: OPEN}) + (first ? `<button class="btn btn-primary" type="button" data-take="${o.id}" data-v="${T.seq.shift}">Assign</button>` : '')});
}
function openState(ctx, params) {
  const v = {role: params.get('role') || '', date: params.get('date') || '', start: (params.get('start') || '').trim(), end: (params.get('end') || '').trim(), location: params.get('loc') || ''};
  const e = openShiftProblems(ctx.T, v);
  return {v, e, touched: params.get('check') === '1', ok: !Object.keys(e).length};
}
function openFormPage(ctx, params) {
  const T = ctx.T, st = openState(ctx, params);
  const err = k => (st.touched || (params.get(k) || '') !== '' ? st.e[k] || '' : '');
  const role = choiceField({id: 'role', label: 'Role (required)', value: st.v.role, placeholder: 'Choose a role', options: T.roles.filter(r => r.id !== 'owner').map(r => ({value: r.id, label: r.name})), error: err('role')});
  const date = dateInput('date', {label: 'Day (required)', value: st.v.date, error: err('date'), helper: 'Today is 18 Oct 2026.'});
  const loc = choiceField({id: 'loc', label: 'Where (required)', value: st.v.location, placeholder: 'Choose a location', options: LOCATIONS.map(l => ({value: l, label: l})), error: st.touched ? st.e.location || '' : ''});
  const start = editable(formField({id: 'f-start', label: 'Start time (required)', value: st.v.start, helper: '24-hour time, for example 08:00.', error: err('start')}), 'f-start', 'start');
  const end = editable(formField({id: 'f-end', label: 'End time (required)', value: st.v.end, error: err('end')}), 'f-end', 'end');
  return formShell({back: {label: 'Open shifts', route: OPEN}, title: 'Add open shift', lead: subOf(), cards: formCard('Shift', `<div class="form-grid">${role}${date}${loc}${start}${end}</div>`, 'You choose the person later.'),
    main: button({label: 'Save shift', variant: 'primary', route: 'f48.open-saving', query: {role: st.v.role, date: st.v.date, loc: st.v.location, start: st.v.start, end: st.v.end, v: String(T.seq.open), run: '1'}, disabled: !st.ok, title: st.ok ? '' : 'Complete the highlighted fields'})});
}
document.addEventListener('click', e => {
  const take = e.target.closest('[data-take]');
  if (!take) return;
  const who = document.querySelector('#assign input[name="who"]:checked');
  if (who) goTo('f48.open-assigned', {o: take.dataset.take, who: who.value, v: take.dataset.v, run: '1'});
});

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    bindDates();
    bindRanges();
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const T = ctx.T, s = shiftOf(T, params.get('s') || '');
    const run = params.get('run') === '1';
    let html = '', toastText = '', dialogId = '';
    if (route.startsWith('f48.open') && isMyWork()) { goTo(HOME, {}); return; }
    switch (route) {
      case 'f48.open-saving': {
        const st = openState(ctx, params), back = {role: st.v.role, date: st.v.date, loc: st.v.location, start: st.v.start, end: st.v.end};
        if (!st.ok || !run) { goTo('f48.open-form', {...back, check: '1'}); return; }
        if (params.get('v') !== String(T.seq.open)) { goTo(OPEN, {}); return; }
        const res = addOpenShift(T, st.v, by());
        goTo(res.open ? OPEN : 'f48.open-form', res.open ? {saved: 'open'} : {...back, check: '1'});
        return;
      }
      case 'f48.open-assigned': {
        const res = run && params.get('v') === String(T.seq.shift) ? assignOpenShift(T, params.get('o'), params.get('who'), by()) : {};
        goTo(OPEN, res.shift ? {saved: 'taken'} : {});
        return;
      }
      case 'f48.open-removed': goTo(OPEN, removeOpenShift(T, params.get('o'), by()) ? {saved: 'dropped'} : {}); return;
      case 'f48.open-form': html = openFormPage(ctx, params); break;
      case 'f48.open-assign': { const o = openShiftOf(T, params.get('o') || ''); html = openPage(ctx, new URLSearchParams()); if (o && !o.member && canManage(ctx)) { dialogId = 'assign'; html += assignDialog(ctx, o); } break; }
      case OPEN: html = openPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; break;
      case 'f48.shift-saving': {
        const st = formState(ctx, params), back = Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'v'].includes(k)));
        if (!st.ok || !run) { goTo('f48.shift-form', {...back, check: '1'}); return; }
        // A new shift carries the shift counter: the same address opened again (Back) adds nothing twice.
        if (!st.cur && params.get('v') !== String(T.seq.shift)) { goTo(HOME, backQ(params, st.v.date)); return; }
        const res = saveShift(T, {id: st.cur ? st.cur.id : '', member: st.v.member, date: st.v.date, start: st.v.start.trim(), end: st.v.end.trim(), location: st.v.location, reason: st.v.reason}, by());
        goTo(res.shift ? HOME : 'f48.shift-form', res.shift ? {...backQ(params, st.v.date), saved: st.cur ? 'saved' : 'added'} : {...back, check: '1'});
        return;
      }
      case 'f48.shift-removed': if (s) { const back = backQ(params, s.date); const ok = removeShift(T, s, by()); goTo(HOME, {...back, saved: ok ? 'removed' : ''}); } else goTo(HOME, {}); return;
      case 'f48.shift-publishing': {
        const w = winOf(params), res = publishRange(T, w.from, w.to, by());
        goTo(HOME, {...(w.custom ? {from: w.from, to: w.to} : {wk: w.from}), saved: res.count ? 'published' : '', n: res.count ? String(res.count) : '', p: res.people ? String(res.people) : ''});
        return;
      }
      case 'f48.swap-saving': {
        const st = swapState(ctx, params);
        if (!st.s) { goTo(HOME, {}); return; }
        if (!st.ok || !run) { goTo('f48.swap-form', {s: st.s.id, with: st.v.with, reason: st.v.reason, check: '1'}); return; }
        if (params.get('v') !== String(T.seq.req)) { goTo(HOME, backQ(params, st.s.date)); return; }
        requestSwap(T, {shift: st.s.id, with: st.v.with, reason: st.v.reason}, by());
        goTo(HOME, {...backQ(params, st.s.date), saved: 'swap'});
        return;
      }
      case 'f48.shift-form': html = formPage(ctx, params); break;
      case 'f48.shift-remove': html = weekPage(ctx, new URLSearchParams(s ? backQ(params, s.date) : {})); if (s) { dialogId = 'remove'; html += removeDialog(ctx, s, params); } break;
      case 'f48.swap-form': html = swapPage(ctx, params); break;
      default: {
        html = weekPage(ctx, params);
        const sv = params.get('saved');
        toastText = sv === 'published' ? `Schedule published: ${params.get('n')} ${params.get('n') === '1' ? 'shift' : 'shifts'}, ${params.get('p')} ${params.get('p') === '1' ? 'person' : 'people'} told` : TOASTS[sv] || '';
      }
    }
    showMain(html);
    setToast(toastText);
    if (dialogId) openDialogById(dialogId);
    ready();
  });
}

mount({defaultRoute: HOME, render});
