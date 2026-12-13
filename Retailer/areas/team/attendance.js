// Attendance: flow 49 (owner, 25 Nov 2026). Store-driven: who is scheduled and who checked in for a day (search and filters, day by day), checking in and out as the
// signed-in person (the time comes from the clock), late marks and hours worked, a correction request that changes the record once approved, and a leave
// request with the balance, the days and the cover. Requests go to the Requests tab.
import {notice} from '../../components/ui.js';
import {wide} from '../../components/retail-parts.js';
import {loadOrg} from '../../components/org-data.js';
import {loadTeam} from '../../components/team-data.js';
import {saveTeam} from '../../components/team-data.js';
import {timeNow} from '../../components/team-data.js';
import {checkinAt, distanceM, distanceText, sourceOf, SOURCE, withMachines} from '../../components/checkin.js';
import {setParams} from '../../components/app.js';
import {machinePage, machineToast, MACHINE_ROUTES} from './machines.js';
import {showDate} from '../../components/team-data.js';
import {mount} from '../../components/app.js';
import {esc, button, formField, emptyBlock} from '../../components/ui.js';
import {pageHead, nameCell, figures, part, totals} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, factsPanel, recordPage, missingPage, formCard, choiceField, formFooter, formShell} from '../../components/list-parts.js';
import {loadCtx, buildFrame, subOf, by, editable, setToast, showMain, ready, goTo, dateInput, bindDates, peopleDropdown, rangePicker, bindRanges, windowOf, canManage, teamList, isMyWork, ATTENDANCE_STATUS} from './team-frame.js';
import {dayLabel, addDays, TODAY_ISO, LOCATIONS, ALL_LOCATIONS, memberOf, roleName, nameOf, activeMembers, recordOf, lateBy, workedMins, hoursText, checkProblem, checkInOut, correctionProblems, requestCorrection,
  LEAVE_KINDS, mins, leaveDays, leaveLeft, leaveWaiting, leaveProblems, coverage, requestLeave, isIso} from '../../components/team-data.js';

const HOME = 'f49.attendance-today';
const BACK = query => ({label: 'Attendance', route: HOME, query});
const TOASTS = {in: 'Checked in', out: 'Checked out', correction: 'Correction sent for a decision', leave: 'Leave request sent for a decision'};
const dayOf = params => (isIso(params.get('day') || '') ? params.get('day') : TODAY_ISO);
const customQ = params => { const f = params.get('from') || '', t = params.get('to') || ''; return isIso(f) && isIso(t) && t >= f ? {from: f, to: t} : null; };
const winOf = params => { const d = dayOf(params); return windowOf(params, {from: d, to: d}); };
const daysIn = (from, to) => { const out = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out; };

// What a person shows on a day: scheduled (published shift), checked in, late, checked out.
function dayRows(T, day) {
  const ids = new Set([...T.shifts.filter(s => s.date === day && s.status === 'published').map(s => s.member), ...T.attendance.filter(a => a.date === day).map(a => a.member)]);
  return [...ids].map(id => memberOf(T, id)).filter(m => m && m.status === 'active').map(m => {
    const s = T.shifts.find(x => x.member === m.id && x.date === day && x.status === 'published'), a = recordOf(T, m.id, day), late = a ? lateBy(T, a) : 0;
    // A shift that has not started yet today is still to come, not a missed check-in.
    const toCome = day > TODAY_ISO || (day === TODAY_ISO && !!s && mins(s.start) > T.clock);
    const key = !a ? (toCome ? 'later' : 'absent') : a.out ? 'out' : late ? 'late' : 'in';
    return {m, s, a, late, key};
  }).sort((x, y) => x.m.name.localeCompare(y.m.name));
}

// ---- check-in by place (owner, 12 and 13 Dec 2026): the phone's location, a fingerprint machine, or both, as each branch chooses. ----
const placeOf = me => {
  if (!me) return null;
  const name = (loadTeam().shifts.find(s => s.member === me.id && s.date === TODAY_ISO && s.status === 'published') || {}).location || (me.locations.includes(ALL_LOCATIONS) ? LOCATIONS[0] : me.locations[0]);
  return {name, ...checkinAt(name)};
};
const refusedOf = T => {
  if (T.refused) return T.refused;
  const m = activeMembers(T).filter(x => x.role !== 'owner')[1];
  return m ? [{id: 'RF-1', member: m.id, date: addDays(TODAY_ISO, -1), time: '08:02', km: '4.2 km', place: LOCATIONS[0]}] : [];
};
// How far the phone is: the browser's real position, or a sample one while the prototype is shown away from the branch.
function howFar(params, place) {
  const pos = params.get('pos') || 'real';
  if (pos === 'near') return {metres: 12};
  if (pos === 'away') return {metres: 4200};
  if (params.get('geo')) return {error: params.get('geo')};
  if (!params.get('lat')) return {reading: true};
  return {metres: distanceM(place, {lat: Number(params.get('lat')), lng: Number(params.get('lng'))})};
}
let asking = false;
function readPosition() {
  if (asking) return;
  asking = true;
  const done = values => { asking = false; setParams(values, {replace: true}); };
  if (!navigator.geolocation) return void setTimeout(() => done({geo: 'none'}));
  navigator.geolocation.getCurrentPosition(p => done({lat: p.coords.latitude.toFixed(6), lng: p.coords.longitude.toFixed(6)}), e => done({geo: e.code === 1 ? 'denied' : 'none'}), {enableHighAccuracy: true, timeout: 10000});
}
function placePage(ctx, params) {
  const T = ctx.T, place = placeOf(ctx.me);
  if (!place) return missingPage(BACK(), 'Nobody is signed in', 'Choose a person first.');
  const mine = recordOf(T, ctx.me.id, TODAY_ISO);
  // Once someone has checked in today there is nothing left to read from the phone: the page says when, and offers the check-out.
  if (mine) return formShell({back: BACK(), title: mine.out ? 'Checked out' : 'Checked in', lead: place.name,
    cards: notice({tone: 'success', title: mine.out ? `You checked in at ${mine.in} and out at ${mine.out}` : `You already checked in today at ${mine.in}`, text: mine.out ? 'Nothing more to record today.' : 'Check out when you finish.'}),
    main: mine.out ? button({label: 'Ask for a correction', variant: 'primary', route: 'f49.correction-form', query: {m: ctx.me.id, day: TODAY_ISO, field: 'in'}})
      : button({label: 'Check out', variant: 'primary', route: 'f49.check-saving', query: {dir: 'out', v: mine.in}})});
  const fix = button({label: 'Ask for a correction', variant: 'primary', route: 'f49.correction-form', query: {m: ctx.me.id, day: TODAY_ISO, field: 'in'}});
  if (place.method === 'machine') return formShell({back: BACK(), title: 'Check in', lead: place.name,
    cards: notice({tone: 'info', title: `At ${place.name} you check in on the fingerprint machine`, text: `Your number on the machine is ${ctx.me.machineNo || 'not set yet. Ask your manager'}. If it did not take your finger, ask for a correction.`}), main: fix});
  const got = howFar(params, place), pos = params.get('pos') || 'real', within = got.metres !== undefined && got.metres <= place.metres;
  if (got.reading) readPosition();
  const also = place.method === 'both' ? ' You can also use the fingerprint machine.' : '';
  const state = got.reading ? notice({tone: 'info', title: 'Reading your position…', text: 'Allow the browser to use your location.'})
    : got.error ? notice({tone: 'warning', title: got.error === 'denied' ? 'The browser does not allow your location' : 'Your position could not be read', text: `Allow location for this site and try again, or ask for a correction.${also}`})
      : within ? notice({tone: 'success', title: `You are at ${place.name}`, text: `Your phone is ${distanceText(got.metres)} from the branch. Check in works within ${place.metres} metres.`})
        : notice({tone: 'danger', title: `You are not at ${place.name}`, text: `Your phone is ${distanceText(got.metres)} from the branch. Check in works within ${place.metres} metres. Come to the branch, or ask for a correction.${also}`});
  const choose = choiceField({id: 'pos', label: 'Position to use', value: pos, options: [{value: 'real', label: 'This phone’s position'}, {value: 'near', label: 'Sample: at the branch'}, {value: 'away', label: 'Sample: away from the branch'}]});
  const main = got.error ? fix : button({label: within || got.reading ? 'Check in' : 'Try to check in', variant: 'primary', route: 'f49.check-saving', query: {dir: 'in', pos, d: String(got.metres ?? ''), v: String(T.attendance.length + refusedOf(T).length)}, disabled: got.reading});
  return formShell({back: BACK(), title: 'Check in', lead: place.name,
    cards: state + (params.get('refused') ? '<p class="field-error">The check-in was refused and recorded.</p>' : '') + formCard('Your phone', `<div class="form-grid">${choose}</div>`, 'The samples are for showing the prototype away from the branch.'), main});
}

function dayPage(ctx, params) {
  const T = ctx.T, win = winOf(params), wq = customQ(params) || {}, multi = win.from !== win.to, q = params.get('q') || '', lc = params.get('lc') || 'all', st = params.get('st') || 'all';
  const own = isMyWork(), named = multi || own;
  const all = daysIn(win.from, win.to).flatMap(d => dayRows(T, d).map(r => ({...r, day: d}))).filter(r => !own || (ctx.me && r.m.id === ctx.me.id));
  const keep = customQ(params) || (params.get('day') ? {day: win.from} : {});
  const lateOnes = all.filter(r => r.late).length, missing = all.filter(r => r.key === 'absent').length;
  const numbers = figures('Attendance in numbers', [
    {name: 'Scheduled', value: String(all.filter(r => r.s).length), note: multi ? 'shifts in this period' : 'shifts this day'},
    {name: 'Came in', value: String(all.filter(r => r.a).length), note: 'checked in'},
    {name: 'Late', value: String(lateOnes), note: lateOnes ? 'after the start time' : 'nobody'},
    {name: 'No check-in', value: String(missing), note: missing ? 'expected by now' : 'nobody', route: HOME, query: {...keep, st: 'absent'}},
  ]);
  const rows = all.map(r => {
    const mayFix = r.a && (canManage(ctx) || (ctx.me && ctx.me.id === r.m.id));
    const places = r.s ? r.s.location : r.m.locations.includes(ALL_LOCATIONS) ? LOCATIONS : r.m.locations;
    return {text: `${r.m.name} ${roleName(T, r.m)}`, f: {lc: places, st: r.key},
      cells: [...(named ? [textCell(dayLabel(r.day))] : []), ...(own ? [] : [nameCell({title: r.m.name, sub: roleName(T, r.m), route: 'f25.member-detail', query: {m: r.m.id}, sr: multi ? dayLabel(r.day) : ''})]),
        r.s ? textCell(`${r.s.start}–${r.s.end}`, r.s.location) : textCell('No shift'), textCell(r.a ? r.a.in : '—', r.a ? [SOURCE[sourceOf(r.a, r.s ? r.s.location : r.m.locations[0])], r.late ? `late by ${r.late} min` : ''].filter(Boolean).join(' · ') : ''), textCell(r.a && r.a.out ? r.a.out : '—'),
        numCell(r.a && r.a.out ? hoursText(workedMins(r.a)) : '—'), statusCell(ATTENDANCE_STATUS[r.key]),
        menuCell(`att-${r.m.id}-${r.day}`, `Actions for ${r.m.name}, ${dayLabel(r.day)}`, mayFix ? [{label: 'Request correction', icon: 'pencil', route: 'f49.correction-form', query: {m: r.m.id, day: r.day, ...wq}}] : [])]};
  });
  const filters = filterBar({q, search: own ? 'Search' : 'Search employee or role', filters: [{id: 'lc', label: 'Location', value: lc, options: optionsOf('All locations', LOCATIONS)},
    {id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', ['in', 'late', 'out', 'absent', 'later'].map(k => ({value: k, label: ATTENDANCE_STATUS[k][1]})))}]});
  const list = pagedTable({label: 'Attendance', cols: [...(named ? [['Day', 'minmax(0,1.1fr)']] : []), ...(own ? [] : [['Employee', 'minmax(0,1.6fr)']]), ['Shift', 'minmax(0,1.4fr)'], ['In', 'minmax(0,0.9fr)'], ['Out', 'minmax(0,0.6fr)'], ['Hours', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1fr)'], ['', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {lc, st}}), page: params.get('page'), noun: ['entry', 'entries'],
    empty: all.length ? noMatch(HOME, keep) : own ? {title: 'No shift and no check-in', text: 'Choose another period.'} : {title: 'No one is scheduled or checked in', text: multi ? 'Choose another period, or add shifts.' : 'Choose another day, or add shifts.', action: button({label: 'View shifts', variant: 'secondary', route: 'f48.shifts-week'}), lead: 'clock'}});
  const me = ctx.me;
  const mine = me ? recordOf(T, me.id, TODAY_ISO) : null;
  const inRange = me && TODAY_ISO >= win.from && TODAY_ISO <= win.to;
  const clock = !inRange ? null : mine && !mine.out ? {label: 'Check out', icon: 'clock', route: 'f49.check-saving', query: {dir: 'out', v: mine.in}} : !mine ? {label: 'Check in', icon: 'clock', ...(placeOf(me).method !== 'none' ? {route: 'f49.check-place', query: {}} : {route: 'f49.check-saving', query: {dir: 'in', v: String(T.attendance.length)}})} : null;
  const leave = {label: 'Request leave', icon: 'calendar', route: 'f49.leave-form'};
  // A person who cannot invite has their own next step as the main button; the rest stays behind the dots.
  const first = canManage(ctx) ? null : clock || leave;
  const main = first ? button({label: first.label, variant: 'primary', route: first.route, query: first.query, lead: first.icon}) : '';
  const dots = [clock, leave, canManage(ctx) ? {label: 'Fingerprint machines', icon: 'clock', route: 'f49.machines'} : null].filter(x => x && x !== first);
  const balance = me ? `<div class="record-page">${part('leave', 'Your leave', 'What is left this year.', factsPanel([['Annual leave left', `${leaveLeft(T, me.id, 'annual')} days`], ['Sick leave left', `${leaveLeft(T, me.id, 'sick')} days`]]))}</div>` : '';
  const turned = refusedOf(T).filter(x => (!own || (ctx.me && x.member === ctx.me.id)) && x.date >= addDays(win.from, -7) && x.date <= win.to);
  const refused = wide('refused', 'Refused check-ins', 'Tried with the phone away from the branch, in the last week.', pagedTable({label: 'Refused check-ins', cols: [['Person', 'minmax(0,1.6fr)'], ['Day', 'minmax(0,1fr)'], ['Time', 'minmax(0,0.6fr)'], ['Branch', 'minmax(0,1.4fr)'], ['How far', 'minmax(0,0.8fr)']],
    rows: turned.map(x => ({cells: [textCell(nameOf(T, x.member)), textCell(dayLabel(x.date)), textCell(x.time), textCell(x.place), textCell(x.km)]})), page: params.get('rp'), param: 'rp', noun: ['refused check-in', 'refused check-ins'], empty: {title: 'No refused check-in', text: ''}}));
  return teamList(ctx, 'attendance', rangePicker({label: 'Period', from: win.from, to: win.to}) + numbers + filters + list + refused + balance, {dots, main});
}

function corrState(ctx, params) {
  const T = ctx.T, asked = memberOf(T, params.get('m') || ''), m = asked && (!isMyWork() || (ctx.me && asked.id === ctx.me.id)) ? asked : null, day = dayOf(params), a = m ? recordOf(T, m.id, day) : null;
  const v = {field: params.get('field') || '', time: params.get('time') || '', reason: params.get('reason') || ''};
  const e = m ? correctionProblems(T, {member: m.id, date: day, field: v.field, time: v.time.trim(), reason: v.reason}) : {date: 'Choose a person.'};
  return {m, day, a, v, e, touched: params.get('check') === '1' || params.has('field') || params.has('time') || params.has('reason'), ok: !!m && !Object.keys(e).length};
}
function corrPage(ctx, params) {
  const T = ctx.T, st = corrState(ctx, params);
  if (!st.m || (!st.a && st.v.field !== 'in')) return missingPage(BACK(), 'Check-in not found', 'Open a correction from Attendance.');
  const err = k => (st.touched ? st.e[k] || '' : '');
  const field = choiceField({id: 'field', label: 'Which time (required)', value: st.v.field, placeholder: 'Choose a time', options: [{value: 'in', label: st.a ? `Check-in (${st.a.in})` : 'Check-in (missing)'}, ...(st.a && st.a.out ? [{value: 'out', label: `Check-out (${st.a.out})`}] : [])], error: err('field')});
  const time = editable(formField({id: 'f-time', label: 'Correct time (required)', value: st.v.time, helper: '24-hour time, for example 09:30.', error: err('time')}), 'f-time', 'time');
  const reason = editable(formField({id: 'f-reason', label: 'Reason (required)', value: st.v.reason, error: err('reason')}), 'f-reason', 'reason');
  const back = BACK(customQ(params) || {day: st.day});
  const send = button({label: 'Send correction', variant: 'primary', route: 'f49.correction-saving', query: {m: st.m.id, day: st.day, field: st.v.field, time: st.v.time, reason: st.v.reason, v: String(T.seq.req), run: '1', ...(customQ(params) || {})}, disabled: !st.ok, title: st.ok ? '' : 'Complete the highlighted fields', lead: 'send'});
  return recordPage(pageHead({back, title: 'Request a correction', lead: subOf()}),
    part('record', 'The record', '', factsPanel([['Employee', st.m.name], ['Day', dayLabel(st.day)], ['Checked in', st.a ? st.a.in : 'No record'], ['Checked out', (st.a && st.a.out) || 'Not yet']])),
    `<div class="decide">${formCard('Correction', `<div class="form-grid">${field}${time}${reason}</div>`, 'The record changes once a manager approves.')}${formFooter(back, send)}</div>`);
}

function leaveState(ctx, params) {
  const T = ctx.T, pick = (k, d) => (params.has(k) ? params.get(k) : d);
  const v = {member: pick('who', ctx.me ? ctx.me.id : ''), kind: pick('kind', ''), from: pick('from', ''), to: pick('to', ''), note: pick('note', '')};
  const e = leaveProblems(T, v);
  if (!v.kind) e.kind = 'Choose a leave type.';
  const days = isIso(v.from) && isIso(v.to) && v.to >= v.from ? leaveDays(v.from, v.to) : 0;
  return {v, e, days, touched: params.get('check') === '1' || ['kind', 'from', 'to'].some(k => params.has(k)), ok: !Object.keys(e).length};
}
function leavePage(ctx, params) {
  const T = ctx.T, st = leaveState(ctx, params), err = k => (st.touched ? st.e[k] || '' : '');
  const who = `<div class="form-field"><p class="field-label">For</p>${peopleDropdown({id: 'who', label: 'For', param: 'who', value: st.v.member, members: canManage(ctx) ? activeMembers(T) : activeMembers(T).filter(m => ctx.me && m.id === ctx.me.id), roleName: m => roleName(T, m)})}</div>`;
  const kind = choiceField({id: 'kind', label: 'Leave type (required)', value: st.v.kind, placeholder: 'Choose a type', options: LEAVE_KINDS, error: err('kind')});
  const from = dateInput('from', {label: 'First day (required)', value: st.v.from, error: err('from')});
  const to = dateInput('to', {label: 'Last day (required)', value: st.v.to, error: err('to')});
  const note = editable(formField({id: 'f-note', label: 'Note (optional)', value: st.v.note}), 'f-note', 'note');
  const left = st.v.member && st.v.kind ? leaveLeft(T, st.v.member, st.v.kind) : undefined, waiting = st.v.member && st.v.kind ? leaveWaiting(T, st.v.member, st.v.kind) : 0;
  const cov = st.days && st.v.member ? coverage(T, st.v.member, st.v.from, st.v.to) : null;
  const summary = totals([['Days requested', st.days ? String(st.days) : 'Choose the dates'], ['Balance now', left === undefined ? 'Choose a leave type' : left === null ? 'No limit' : `${left} days${waiting ? ` (${waiting} waiting)` : ''}`],
    ['Balance after this request', left === undefined || !st.days ? '—' : left === null ? 'No limit' : `${left - waiting - st.days} days`], ['Shifts missed', cov ? String(cov.shiftsMissed) : '—'], ['Fewest colleagues scheduled on a day', cov ? String(cov.thinnest) : '—']]);
  return formShell({back: BACK(), title: 'Request leave', lead: subOf(), cards: formCard('Leave', `<div class="form-grid">${who}${kind}${from}${to}${note}</div>`) + formCard('Balance and cover', summary),
    main: button({label: 'Send request', variant: 'primary', route: 'f49.leave-saving', query: {who: st.v.member, kind: st.v.kind, from: st.v.from, to: st.v.to, note: st.v.note, v: String(T.seq.req), run: '1'}, disabled: !st.ok, title: st.ok ? '' : 'Complete the highlighted fields', lead: 'send'})});
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    bindDates();
    bindRanges();
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const T = ctx.T, run = params.get('run') === '1';
    let html = '', toastText = '';
    switch (route) {
      case 'f49.check-saving': {
        const dir = params.get('dir') === 'out' ? 'out' : 'in';
        const place = placeOf(ctx.me);
        const far = Number(params.get('d') || (params.get('pos') === 'away' ? 4200 : 0));
        if (ctx.me && dir === 'in' && place.method !== 'none' && far > place.metres) {
          const v = 'RF-' + params.get('v'), list = refusedOf(T);
          if (!list.some(x => x.id === v)) { T.refused = [{id: v, member: ctx.me.id, date: TODAY_ISO, time: timeNow(T), km: distanceText(far), place: place.name}, ...list]; saveTeam(T); }
          goTo('f49.check-place', {pos: params.get('pos') || 'away', refused: '1'}); return;
        }
        if (ctx.me && !checkProblem(T, ctx.me.id, dir)) { checkInOut(T, ctx.me.id, dir); if (dir === 'in' && place.method !== 'none') { recordOf(T, ctx.me.id, TODAY_ISO).source = 'phone'; saveTeam(T); } goTo(HOME, {saved: dir}); } else goTo(HOME, {});
        return;
      }
      case 'f49.correction-saving': {
        const st = corrState(ctx, params), back = {m: params.get('m') || '', day: st.day, field: st.v.field, time: st.v.time, reason: st.v.reason, check: '1', ...(customQ(params) || {})};
        if (!st.ok || !run) { goTo('f49.correction-form', back); return; }
        if (params.get('v') !== String(T.seq.req)) { goTo(HOME, customQ(params) || {day: st.day}); return; }
        requestCorrection(T, {member: st.m.id, date: st.day, field: st.v.field, time: st.v.time.trim(), reason: st.v.reason}, by());
        goTo(HOME, {...(customQ(params) || {day: st.day}), saved: 'correction'});
        return;
      }
      case 'f49.leave-saving': {
        const st = leaveState(ctx, params), back = {who: st.v.member, kind: st.v.kind, from: st.v.from, to: st.v.to, note: st.v.note, check: '1'};
        if (!st.ok || !run) { goTo('f49.leave-form', back); return; }
        if (params.get('v') !== String(T.seq.req)) { goTo(HOME, {}); return; }
        requestLeave(T, st.v, by());
        goTo(HOME, {saved: 'leave'});
        return;
      }
      case 'f49.check-place': withMachines(T); html = placePage(ctx, params); break;
      case 'f49.correction-form': html = corrPage(ctx, params); break;
      case 'f49.leave-form': html = leavePage(ctx, params); break;
      default:
        if (MACHINE_ROUTES.includes(route)) { html = machinePage(route, ctx, params); if (html === null) return; toastText = machineToast(params); break; }
        withMachines(T); html = dayPage(ctx, params); toastText = TOASTS[params.get('saved')] || '';
    }
    showMain(html);
    setToast(toastText);
    ready();
  });
}

mount({defaultRoute: HOME, render});
