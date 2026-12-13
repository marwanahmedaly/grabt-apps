// Time and Work (owner, 13 Dec 2026: the new menu). Time gathers Shifts and Attendance; Work gathers Tasks, Checklists and Handovers. A person
// with only their own work sees their own lines. Sample system/look/?s=nv-time and nv-work.
import {mount} from '../../components/app.js';
import {button} from '../../components/ui.js';
import {loadCtx, buildFrame, teamList, isMyWork, ATTENDANCE_STATUS, SHIFT_STATUS, TASK_STATUS, HANDOVER_STATUS, showMain, ready} from './team-frame.js';
import {nameCell, wide} from '../../components/retail-parts.js';
import {pagedTable, textCell, statusCell, actCell, menuCell} from '../../components/list-parts.js';
import {mayOpen} from '../../components/access.js';
import {memberOf, showDate, checkItems, tickOf, CHECK_LISTS, TODAY_ISO, addDays, weekStart} from '../../components/team-data.js';

const SHOWN = 5;
const sec = (id, title, text, cols, rows, all, empty, noun, words) => (mayOpen(all) ? wide(id, title, text, pagedTable({label: title, cols, rows: rows.slice(0, SHOWN), total: rows.length, empty,
  noun, foot: button({label: words, variant: 'ghost', compact: true, route: all})})) : '');
const COLS = (heads, menu = false) => heads.map((h, i) => [h, i ? 'minmax(0,1fr)' : 'minmax(0,1.8fr)']).concat([menu ? ['', 'var(--rt-control)'] : ['Action', 'var(--size-160)']]);
const view = (key, sr, route, query, label = 'View') => menuCell(key, `Actions for ${sr}`, mayOpen(route, query) ? [{label, icon: 'file', route, query}] : []);
const act = (label, route, query, aria, lead) => actCell(mayOpen(route, query) ? {label, route, query, aria, lead} : null);
const nameOf = (T, id) => (memberOf(T, id) || {}).name || '';

function time(ctx) {
  const T = ctx.T, own = isMyWork(), me = ctx.me ? ctx.me.id : '';
  const mine = x => !own || x === me;
  const today = T.shifts.filter(s => s.date === TODAY_ISO && s.status === 'published' && mine(s.member)).map(s => {
    const a = T.attendance.find(x => x.member === s.member && x.date === TODAY_ISO);
    const state = !a ? ATTENDANCE_STATUS.absent : a.out ? ATTENDANCE_STATUS.out : ATTENDANCE_STATUS.in;
    return {cells: [nameCell({title: nameOf(T, s.member), sub: s.location}), textCell(`${s.start}–${s.end}`), textCell(a ? a.in : '—'), statusCell(state),
      view(`at-${s.member}`, nameOf(T, s.member), 'f49.attendance-today', {})]};
  });
  const from = weekStart(TODAY_ISO), days = [...Array(14)].map((_, i) => addDays(from, i)).filter(d => d >= TODAY_ISO);
  const roster = days.map(d => ({d, list: T.shifts.filter(s => s.date === d && mine(s.member) && (!own || s.status === 'published'))})).filter(x => x.list.length).map(({d, list}) => ({cells: [
    nameCell({title: showDate(d), sub: `${new Set(list.map(s => s.member)).size} people`}), textCell(`${list[0].start}–${list[0].end}`), textCell(String(list.length)),
    statusCell(list.some(s => s.status === 'draft') ? SHIFT_STATUS.draft : SHIFT_STATUS.published), view(`sh-${d}`, showDate(d), 'f48.shifts-week', {wk: weekStart(d)})]}));
  return sec('today', 'Today', 'Who is on shift, and who has checked in.', COLS(['Employee', 'Shift', 'In', 'Status'], true), today, 'f49.attendance-today', {title: 'No shift today', text: ''}, ['person', 'people'], 'View attendance history') +
    sec('shifts', 'Coming shifts', 'The roster from today.', COLS(['Day', 'First shift', 'Shifts', 'Status'], true), roster, 'f48.shifts-week', {title: 'No shift planned', text: ''}, ['day', 'days'], 'Open the roster');
}

function work(ctx) {
  const T = ctx.T, own = isMyWork(), me = ctx.me ? ctx.me.id : '';
  const tasks = T.tasks.filter(t => t.status === 'open' && (!own || t.who === me)).sort((a, b) => (a.due < b.due ? -1 : 1)).map(t => ({cells: [
    nameCell({title: t.title, sub: t.location}), textCell(nameOf(T, t.who)), textCell(showDate(t.due)), statusCell(t.due < TODAY_ISO ? TASK_STATUS.late : t.due === TODAY_ISO ? TASK_STATUS.today : TASK_STATUS.open),
    act('Mark done', 'f50.task-toggling', {t: t.id, done: '1'}, `Mark done: ${t.title}`, 'check')]}));
  const lists = CHECK_LISTS.map(l => {
    const items = checkItems(T, l.value), done = items.filter(i => tickOf(T, i.id, ctx.branch)).length;
    return {cells: [nameCell({title: l.label}), textCell(`${done} of ${items.length}`), textCell(ctx.branch), statusCell(done === items.length ? ['success', 'Done'] : ['neutral', 'To do']),
      act(done === items.length ? 'View' : 'Finish', 'f69.checklists', {}, `${done === items.length ? 'View' : 'Finish'} ${l.label}`, done === items.length ? 'file' : 'check')]};
  });
  const hand = T.handovers.filter(h => !own || h.by === me || !h.ack || h.ack.by === me).slice().sort((a, b) => (a.date < b.date ? 1 : -1)).map(h => ({cells: [
    nameCell({title: `${h.shift}, ${showDate(h.date)}`, sub: h.note}), textCell(nameOf(T, h.by) || h.by), textCell(h.ack ? nameOf(T, h.ack.by) || h.ack.by : '—'), statusCell(h.ack ? HANDOVER_STATUS.acked : HANDOVER_STATUS.waiting),
    view(`ha-${h.id}`, `${h.shift} handover`, 'f51.handovers-list', {}, h.ack ? 'View' : 'Read')]}));
  return sec('tasks', 'Tasks', 'Given to a person or a shift.', COLS(['Task', 'Who', 'Due', 'Status']), tasks, 'f50.tasks-list', {title: 'No open task', text: ''}, ['task', 'tasks'], 'View all tasks') +
    sec('lists', 'Opening and closing', 'Today’s checklists.', COLS(['Checklist', 'Done', 'Where', 'Status']), lists, 'f69.checklists', {title: 'No checklist', text: ''}, ['checklist', 'checklists'], 'View earlier days') +
    sec('hand', 'Handovers', 'Notes for the next shift.', COLS(['Shift', 'Signed by', 'Read by', 'Status'], true), hand, 'f51.handovers-list', {title: 'No handover yet', text: ''}, ['handover', 'handovers'], 'View all handovers');
}

mount({defaultRoute: 'f48.time', async render({route}) {
  const ctx = await loadCtx();
  buildFrame(ctx, route);
  const isWork = route === 'f50.work';
  showMain(teamList(ctx, isWork ? 'work' : 'time', isWork ? work(ctx) : time(ctx)));
  ready();
}});
