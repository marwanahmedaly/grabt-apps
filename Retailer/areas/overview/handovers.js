// Shift handovers: flow 51 (owner, 25 Nov 2026). Store-driven: the handovers of the shifts, newest first (search and filters), signing one for the shift that ends
// (one per shift a day, with a note), the next shift acknowledging it (never the person who wrote it; who and when are kept), and the open tasks
// the next shift inherits.
import {mount} from '../../components/app.js';
import {button, formField, emptyBlock} from '../../components/ui.js';
import {nameCell, wide} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, statusCell, actCell, textLink, formCard, choiceField, formShell} from '../../components/list-parts.js';
import {loadCtx, buildFrame, subOf, by, editable, setToast, showMain, ready, goTo, canManage, teamList, isMyWork, TASK_STATUS, HANDOVER_STATUS} from '../team/team-frame.js';
import {showDate, SHIFT_NAMES, nameOf, handoverOf, handoverProblems, addHandover, acknowledgeProblem, acknowledgeHandover, TODAY_ISO, dueText} from '../../components/team-data.js';

const HOME = 'f51.handovers-list';
const TOASTS = {signed: 'Handover signed', acked: 'Handover acknowledged'};
const shiftLabel = v => (SHIFT_NAMES.find(s => s.value === v) || {label: v}).label;

function listPage(ctx, params) {
  const T = ctx.T, q = params.get('q') || '', sh = params.get('sh') || 'all', st = params.get('st') || 'all';
  // In My work: what they signed or acknowledged, and what still waits for the next shift (it has to be read to be acknowledged).
  const own = isMyWork(), me = ctx.me ? ctx.me.id : '', shown = T.handovers.filter(h => !own || h.by === me || !h.ack || h.ack.by === me);
  const rows = shown.map(h => {
    const may = !h.ack && !acknowledgeProblem(T, h, by()), name = shiftLabel(h.shift);
    return {text: `${h.note} ${nameOf(T, h.by)} ${name}`, f: {sh: h.shift, st: h.ack ? 'acked' : 'waiting'},
      cells: [nameCell({title: `${name} shift`, sub: showDate(h.date)}), textCell(nameOf(T, h.by)), textCell(h.note),
        statusCell(HANDOVER_STATUS[h.ack ? 'acked' : 'waiting'], h.ack ? `${nameOf(T, h.ack.by)}, ${showDate(h.ack.on)} ${h.ack.at}` : ''),
        actCell(may ? {label: 'Acknowledge', route: 'f51.handover-acking', query: {h: h.id}, aria: `Acknowledge the ${name.toLowerCase()} handover of ${showDate(h.date)}`} : null)]};
  });
  const filters = filterBar({q, search: 'Search note, person or shift', filters: [
    {id: 'sh', label: 'Shift', value: sh, options: optionsOf('All shifts', SHIFT_NAMES)},
    {id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', [{value: 'waiting', label: HANDOVER_STATUS.waiting[1]}, {value: 'acked', label: HANDOVER_STATUS.acked[1]}])}]});
  const sign = {label: 'Sign handover', icon: 'pencil', route: 'f51.handover-form'};
  const list = pagedTable({label: 'Handovers', cols: [['Shift', 'minmax(0,1.1fr)'], ['Signed by', 'minmax(0,1.1fr)'], ['Note', 'minmax(0,2.4fr)'], ['Status', 'minmax(0,1.3fr)'], ['', 'var(--size-160)']],
    rows: shownRows(rows, {q, picked: {sh, st}}), page: params.get('page'), noun: ['handover', 'handovers'],
    empty: shown.length ? noMatch(HOME) : {title: 'No handover yet', text: 'Sign the first handover when a shift ends.'}});
  const open = T.tasks.filter(t => t.status === 'open' && (!own || t.who === me)), late = open.filter(t => t.due < TODAY_ISO).length;
  const carried = [...open].sort((a, b) => a.due.localeCompare(b.due) || a.title.localeCompare(b.title)).map(t => ({cells: [nameCell({title: t.title, sub: t.id}), textCell(nameOf(T, t.who)), textCell(t.location), textCell(dueText(t.due)),
    statusCell(TASK_STATUS[t.due < TODAY_ISO ? 'late' : t.due === TODAY_ISO ? 'today' : 'open'])]}));
  const tasks = wide('carry', own ? 'Your open tasks' : 'Open tasks for the next shift', open.length ? `${open.length} ${open.length === 1 ? 'task is' : 'tasks are'} not done yet${late ? `, ${late} overdue` : ''}.` : 'Nothing is carried over.',
    pagedTable({label: 'Open tasks for the next shift', cols: [['Task', 'minmax(0,2.2fr)'], ['Who', 'minmax(0,1.2fr)'], ['Where', 'minmax(0,1.3fr)'], ['Due', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1fr)']], rows: carried, page: params.get('tp'), param: 'tp', noun: ['task', 'tasks'],
      empty: {title: 'No open task', text: 'Every task is done, so the next shift starts clean.', lead: 'check'}}) + `<p>${textLink('View all tasks', 'f50.tasks-list')}</p>`);
  // Signing is the next step of a person who cannot invite; a manager finds it behind the dots.
  const mine = canManage(ctx) ? '' : button({label: sign.label, variant: 'primary', route: sign.route, lead: sign.icon});
  return teamList(ctx, 'handovers', filters + list + `<div class="record-page">${tasks}</div>`, {dots: canManage(ctx) ? [sign] : [], main: mine});
}

function formState(ctx, params) {
  const T = ctx.T, v = {shift: params.get('shift') || '', note: params.get('note') || ''};
  const e = handoverProblems(T, v, by());
  return {v, e, touched: params.get('check') === '1' || params.has('shift') || params.has('note'), ok: !Object.keys(e).length};
}
function formPage(ctx, params) {
  const T = ctx.T, st = formState(ctx, params), err = k => (st.touched ? st.e[k] || '' : '');
  const taken = v => T.handovers.some(h => h.date === TODAY_ISO && h.shift === v);
  const shift = choiceField({id: 'shift', label: 'Shift you hand over (required)', value: st.v.shift, placeholder: 'Choose a shift', options: SHIFT_NAMES.map(s => ({value: s.value, label: taken(s.value) ? `${s.label} (signed today)` : s.label})), error: err('shift')});
  const note = editable(formField({id: 'f-note', label: 'Note for the next shift (required)', value: st.v.note, helper: 'What the next shift needs to know.', error: err('note')}), 'f-note', 'note');
  return formShell({back: {label: 'Handovers', route: HOME}, title: 'Sign handover', lead: subOf(),
    cards: formCard('Handover', `<div class="form-grid">${shift}${note}</div>`, `Signed as ${by().name}, ${showDate(TODAY_ISO)}.`),
    main: button({label: 'Sign handover', variant: 'primary', route: 'f51.handover-saving', query: {shift: st.v.shift, note: st.v.note, v: String(T.seq.ho), run: '1'}, disabled: !st.ok, title: st.ok ? '' : 'Complete the highlighted fields'})});
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const T = ctx.T;
    let html = '', toastText = '';
    switch (route) {
      case 'f51.handover-saving': {
        const st = formState(ctx, params), back = {shift: st.v.shift, note: st.v.note, check: '1'};
        if (!st.ok || params.get('run') !== '1') { goTo('f51.handover-form', back); return; }
        if (params.get('v') !== String(T.seq.ho)) { goTo(HOME, {}); return; }
        addHandover(T, {shift: st.v.shift, note: st.v.note}, by());
        goTo(HOME, {saved: 'signed'});
        return;
      }
      case 'f51.handover-acking': { const h = handoverOf(T, params.get('h') || ''); goTo(HOME, {saved: h && acknowledgeHandover(T, h, by()) ? 'acked' : ''}); return; }
      case 'f51.handover-form': html = formPage(ctx, params); break;
      default: html = listPage(ctx, params); toastText = TOASTS[params.get('saved')] || '';
    }
    showMain(html);
    setToast(toastText);
    ready();
  });
}

mount({defaultRoute: HOME, render});
