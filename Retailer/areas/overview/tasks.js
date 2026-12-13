// Tasks: flow 50 (owner, 25 Nov 2026). Store-driven: tasks assigned to team members with a due date and a place (search, Status, Person and Location filters),
// marking one done records who and when (and it can be reopened), adding a task checks the person, the place and the date, and a person with open
// tasks cannot be deactivated.
import {mount} from '../../components/app.js';
import {button, formField, emptyBlock} from '../../components/ui.js';
import {nameCell, figures} from '../../components/retail-parts.js';
import {filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, statusCell, actCell, formCard, choiceField, formShell} from '../../components/list-parts.js';
import {loadCtx, buildFrame, subOf, by, editable, setToast, showMain, ready, goTo, canManage, teamList, isMyWork, dateInput, bindDates, peopleDropdown, TASK_STATUS} from '../team/team-frame.js';
import {showDate, TODAY_ISO, LOCATIONS, memberOf, roleName, nameOf, activeMembers, taskOf, taskProblems, addTask, setTaskDone, dueText, taskActionProblem} from '../../components/team-data.js';

const HOME = 'f50.tasks-list';
const TOASTS = {added: 'Task added', done: 'Task marked done', reopened: 'Task reopened'};
const stateKey = t => (t.status === 'done' ? 'done' : t.due < TODAY_ISO ? 'late' : t.due === TODAY_ISO ? 'today' : 'open');

function listPage(ctx, params) {
  const T = ctx.T, q = params.get('q') || '', st = params.get('st') || 'all', who = params.get('who') || 'all', lc = params.get('lc') || 'all';
  const own = isMyWork(), mine = T.tasks.filter(t => !own || (ctx.me && t.who === ctx.me.id));
  const open = mine.filter(t => t.status === 'open'), count = k => open.filter(t => stateKey(t) === k).length;
  const numbers = figures('Tasks in numbers', [
    {name: 'Not done', value: String(open.length), note: own ? 'yours' : 'across the team', route: HOME, query: {st: 'todo'}},
    {name: 'Overdue', value: String(count('late')), note: count('late') ? 'past the due date' : 'nothing late', route: HOME, query: {st: 'late'}},
    {name: 'Due today', value: String(count('today')), note: showDate(TODAY_ISO), route: HOME, query: {st: 'today'}},
    {name: 'Done', value: String(mine.length - open.length), note: 'kept on the list', route: HOME, query: {st: 'done'}},
  ]);
  // What is not done comes first, the most urgent at the top; done tasks follow, the newest first.
  const sorted = [...mine].sort((a, b) => (a.status === 'done' ? 1 : 0) - (b.status === 'done' ? 1 : 0) || (a.status === 'done' ? String(b.doneOn).localeCompare(String(a.doneOn)) : a.due.localeCompare(b.due)));
  const rows = sorted.map(t => {
    const key = stateKey(t), may = !taskActionProblem(T, t, by()), word = t.status === 'done' ? 'Reopen' : 'Mark done';
    return {text: `${t.title} ${nameOf(T, t.who)} ${t.location} ${t.id}`, f: {st: key === 'done' ? 'done' : ['todo', key], who: t.who, lc: t.location},
      cells: [nameCell({title: t.title, sub: t.id}), ...(own ? [] : [textCell(nameOf(T, t.who))]), textCell(t.location), textCell(dueText(t.due)),
        statusCell(TASK_STATUS[key], key === 'done' ? `${t.doneBy}, ${showDate(t.doneOn)} ${t.doneAt}` : ''),
        actCell(may ? {label: word, route: 'f50.task-toggling', query: {t: t.id, done: t.status === 'done' ? '0' : '1'}, aria: `${word}: ${t.title}`} : null)]};
  });
  const people = [...new Set(mine.map(t => t.who))].map(id => memberOf(T, id)).filter(Boolean);
  const filters = filterBar({q, search: own ? 'Search task or place' : 'Search task, person or place', filters: [
    {id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', [{value: 'todo', label: 'Not done'}, {value: 'late', label: 'Overdue'}, {value: 'today', label: 'Due today'}, {value: 'done', label: 'Done'}])},
    ...(own ? [] : [{id: 'who', label: 'Person', value: who, options: optionsOf('Everyone', people.map(m => ({value: m.id, label: m.name})))}]),
    {id: 'lc', label: 'Location', value: lc, options: optionsOf('All locations', LOCATIONS)}]});
  const add = {label: 'New task', icon: 'plus', route: 'f50.task-form'};
  const list = pagedTable({label: 'Tasks', cols: [['Task', 'minmax(0,2.2fr)'], ...(own ? [] : [['Who', 'minmax(0,1.2fr)']]), ['Where', 'minmax(0,1.3fr)'], ['Due', 'minmax(0,0.9fr)'], ['Status', 'minmax(0,1.3fr)'], ['', 'var(--size-160)']],
    rows: shownRows(rows, {q, picked: {st, who, lc}}), page: params.get('page'), noun: ['task', 'tasks'],
    empty: mine.length ? noMatch(HOME) : {title: 'No task yet', text: canManage(ctx) ? 'Give the first task to a person.' : 'Tasks given to you show here.', action: canManage(ctx) ? button({label: add.label, variant: 'secondary', route: add.route, lead: add.icon}) : ''}});
  return teamList(ctx, 'tasks', numbers + filters + list, {dots: canManage(ctx) ? [add] : [], note: canManage(ctx) || own ? '' : 'You can mark your own tasks done. Only a manager gives out tasks.'});
}

function formState(ctx, params) {
  const T = ctx.T, pick = (k, d) => (params.has(k) ? params.get(k) : d);
  const v = {title: pick('title', ''), who: pick('who', ''), due: pick('due', ''), location: pick('loc', '')};
  const e = taskProblems(T, {...v, title: v.title.trim()});
  return {v, e, touched: params.get('check') === '1' || ['title', 'who', 'due', 'loc'].some(k => params.has(k)), ok: !Object.keys(e).length};
}
function formPage(ctx, params) {
  const T = ctx.T, st = formState(ctx, params), err = k => (st.touched ? st.e[k] || '' : '');
  const title = editable(formField({id: 'f-title', label: 'Task (required)', value: st.v.title, helper: 'For example: count the chiller shelves', error: err('title')}), 'f-title', 'title');
  const who = `<div class="form-field${err('who') ? ' has-error' : ''}"><p class="field-label">Who does it (required)</p>${peopleDropdown({id: 'who', label: 'Who does it', param: 'who', value: st.v.who, members: activeMembers(T), roleName: m => roleName(T, m)})}${err('who') ? `<p class="field-error">${err('who')}</p>` : ''}</div>`;
  const due = dateInput('due', {label: 'Due date (required)', value: st.v.due, error: err('due'), helper: 'Today is 18 Oct 2026.'});
  const loc = choiceField({id: 'loc', label: 'Where (required)', value: st.v.location, placeholder: 'Choose a location', options: LOCATIONS.map(l => ({value: l, label: l})), error: err('location')});
  return formShell({back: {label: 'Tasks', route: HOME}, title: 'New task', lead: subOf(), cards: formCard('Task', `<div class="form-grid">${title}${who}${due}${loc}</div>`),
    main: button({label: 'Save task', variant: 'primary', route: 'f50.task-saving', query: {title: st.v.title, who: st.v.who, due: st.v.due, loc: st.v.location, v: String(T.seq.task), run: '1'}, disabled: !st.ok, title: st.ok ? '' : 'Complete the highlighted fields'})});
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    bindDates();
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const T = ctx.T;
    let html = '', toastText = '';
    switch (route) {
      case 'f50.task-saving': {
        const st = formState(ctx, params), back = {title: st.v.title, who: st.v.who, due: st.v.due, loc: st.v.location, check: '1'};
        if (!st.ok || params.get('run') !== '1') { goTo('f50.task-form', back); return; }
        if (params.get('v') !== String(T.seq.task)) { goTo(HOME, {}); return; }
        addTask(T, {...st.v, title: st.v.title.trim()}, by());
        goTo(HOME, {saved: 'added'});
        return;
      }
      case 'f50.task-toggling': {
        const t = taskOf(T, params.get('t') || ''), done = params.get('done') === '1';
        goTo(HOME, {saved: t && setTaskDone(T, t, done, by()) ? (done ? 'done' : 'reopened') : ''});
        return;
      }
      case 'f50.task-form': html = formPage(ctx, params); break;
      default: html = listPage(ctx, params); toastText = TOASTS[params.get('saved')] || '';
    }
    showMain(html);
    setToast(toastText);
    ready();
  });
}

mount({defaultRoute: HOME, render});
