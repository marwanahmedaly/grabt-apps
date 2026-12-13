// Fingerprint machines (flow 49, owner 13 Dec 2026): the connected machines, the punches that need a person, and each person's number.
import {button, formField, notice} from '../../components/ui.js';
import {pageHead, wide, nameCell} from '../../components/retail-parts.js';
import {textCell, statusCell, menuCell, pagedTable, formShell, formCard, choiceField, missingPage} from '../../components/list-parts.js';
import {editable, goTo, canManage} from './team-frame.js';
import {dayLabel, activeMembers, nameOf, roleName, LOCATIONS} from '../../components/team-data.js';
import {withMachines, deviceOf, personOfNumber, waitingPunches, connectMachine, testPunch, givePunch, settlePunch, setNumber} from '../../components/checkin.js';

const HOME = 'f49.machines';
const back = {label: 'Fingerprint machines', route: HOME};
const TOASTS = {connected: 'Machine connected', punch: 'Punch received', given: 'Punch given to the person', accepted: 'Punch added to Attendance', ignored: 'Punch ignored', number: 'Number saved'};
export const machineToast = params => TOASTS[params.get('saved')] || '';
const field = (k, label, value) => editable(formField({id: 'f-' + k, label, value}), 'f-' + k, k);
const form = (title, lead, fields, label, query, disabled) => formShell({back, title, lead, cards: formCard(title, `<div class="form-grid">${fields}</div>`),
  main: button({label, variant: 'primary', route: 'f49.machine-saving', query: {...query, run: '1'}, disabled})});

function home(T, params) {
  const list = pagedTable({label: 'Machines', cols: [['Machine', 'minmax(0,1.6fr)'], ['Branch', 'minmax(0,1.4fr)'], ['Last punch', 'minmax(0,1.2fr)'], ['Status', 'minmax(0,0.9fr)'], ['', 'var(--rt-control)']], noun: ['machine', 'machines'], page: params.get('page'),
    empty: {title: 'No machine yet', text: 'Connect the fingerprint machine of a branch.', lead: 'clock'},
    rows: T.devices.map(d => ({cells: [textCell(d.name, d.serial), textCell(d.place), textCell(d.last ? `${dayLabel(d.last.slice(0, 10))}, ${d.last.slice(11)}` : 'None yet'), statusCell(d.status === 'on' ? ['success', 'Connected'] : ['danger', 'Not connected']),
      menuCell(`fp-${d.id}`, `Actions for ${d.name}`, [{label: 'Send a test punch', icon: 'clock', route: 'f49.punch-test', query: {d: d.id}}])]}))});
  const sort = pagedTable({label: 'Punches to sort out', cols: [['Number', 'minmax(0,1.4fr)'], ['Machine', 'minmax(0,1.4fr)'], ['Day and time', 'minmax(0,1.2fr)'], ['Why', 'minmax(0,1.2fr)'], ['', 'var(--rt-control)']], noun: ['punch', 'punches'], page: params.get('pp'), param: 'pp',
    empty: {title: 'Nothing to sort out', text: 'Every punch belongs to a person.', lead: 'checkCircle'},
    rows: waitingPunches(T).map(p => {
      const who = personOfNumber(T, p.no);
      return {cells: [textCell(p.no, who ? who.name : 'Nobody has this number'), textCell(deviceOf(T, p.device).name), textCell(dayLabel(p.date), p.time), statusCell(p.status === 'late' ? ['warning', 'Arrived late'] : ['danger', 'No person']),
        menuCell(`pu-${p.id}`, `Actions for punch ${p.no}`, [who ? {label: 'Add to Attendance', icon: 'check', route: 'f49.machine-saving', query: {act: 'accept', p: p.id, run: '1'}} : {label: 'Give to a person', icon: 'user', route: 'f49.punch-give', query: {p: p.id}},
          {label: 'Ignore it', icon: 'x', route: 'f49.machine-saving', query: {act: 'ignore', p: p.id, run: '1'}}])]};
    })});
  const people = pagedTable({label: 'Numbers on the machines', cols: [['Person', 'minmax(0,1.8fr)'], ['Number', 'minmax(0,1fr)'], ['', 'var(--rt-control)']], noun: ['person', 'people'], page: params.get('np'), param: 'np',
    rows: activeMembers(T).map(m => ({cells: [nameCell({title: m.name, sub: roleName(T, m), route: 'f25.member-detail', query: {m: m.id}}), textCell(m.machineNo || 'No number'),
      menuCell(`no-${m.id}`, `Actions for ${m.name}`, [{label: 'Set number', icon: 'pencil', route: 'f49.number-form', query: {m: m.id}}])]}))});
  return `<div class="list-page">${pageHead({back: {label: 'Attendance', route: 'f49.attendance-today'}, title: 'Fingerprint machines', lead: 'Punches come in and become check-ins', mainHtml: button({label: 'Connect a machine', variant: 'primary', route: 'f49.machine-form', lead: 'plus'})})}${wide('machines', 'Machines', 'One for each place that checks in by finger.', list)}${wide('sort', 'Punches to sort out', 'A number nobody has, or a punch that came late because the machine was offline.', sort)}${wide('numbers', 'Numbers on the machines', 'The number each person has on the machine.', people)}</div>`;
}

export function machinePage(route, ctx, params) {
  if (!canManage(ctx)) return missingPage({label: 'Attendance', route: 'f49.attendance-today'}, 'Your role cannot open the machines', 'Ask a manager.');
  const T = withMachines(ctx.T), val = k => params.get(k) || '';
  if (route === 'f49.machine-saving') {
    if (val('run') !== '1') { goTo(HOME, {}); return null; }
    const act = val('act');
    const r = act === 'connect' ? connectMachine(T, {name: val('name'), place: val('place'), serial: val('serial')}) : act === 'punch' ? testPunch(T, val('d'), val('no'))
      : act === 'give' ? givePunch(T, val('p'), val('m')) : act === 'number' ? setNumber(T, val('m'), val('no')) : settlePunch(T, val('p'), act);
    const formRoute = {connect: 'f49.machine-form', punch: 'f49.punch-test', give: 'f49.punch-give', number: 'f49.number-form'}[act];
    if (r.error && formRoute) { goTo(formRoute, {...Object.fromEntries([...params].filter(([k]) => !['run', 'act', 'state'].includes(k))), err: r.error}); return null; }
    goTo(HOME, r.error ? {} : {saved: {connect: 'connected', punch: 'punch', give: 'given', accept: 'accepted', ignore: 'ignored', number: 'number'}[act]});
    return null;
  }
  const err = val('err') ? notice({tone: 'danger', title: val('err')}) : '';
  if (route === 'f49.machine-form') {
    const place = choiceField({id: 'place', label: 'Branch', value: val('place'), placeholder: 'Choose the branch', options: LOCATIONS.map(x => ({value: x, label: x}))});
    return form('Connect a machine', 'The serial number is on the back of the machine.', `${err}${field('name', 'Name', val('name'))}${field('serial', 'Serial number', val('serial'))}${place}`, 'Connect',
      {act: 'connect', name: val('name'), serial: val('serial'), place: val('place')}, !(val('name') && val('serial') && val('place')));
  }
  if (route === 'f49.punch-test') {
    const d = deviceOf(T, val('d')) || T.devices[0];
    const known = activeMembers(T).filter(m => m.machineNo).map(m => ({value: m.machineNo, label: `${m.machineNo} · ${m.name}`}));
    const no = choiceField({id: 'no', label: 'Number on the machine', value: val('no'), placeholder: 'Choose a number', search: true, searchLabel: 'Search people', options: [...known, {value: '999', label: '999 · a number nobody has'}]});
    return form('Send a test punch', `${d.name}. This stands in for the real machine.`, `${err}${no}`, 'Send punch', {act: 'punch', d: d.id, no: val('no')}, !val('no'));
  }
  if (route === 'f49.punch-give') {
    const p = T.punches.find(x => x.id === val('p'));
    if (!p) return missingPage(back, 'Punch not found', 'Open it from the list.');
    const who = choiceField({id: 'm', label: 'Person', value: val('m'), placeholder: 'Choose the person', search: true, searchLabel: 'Search people', options: activeMembers(T).map(m => ({value: m.id, label: m.name}))});
    return form('Give the punch to a person', `Number ${p.no}, ${dayLabel(p.date)} at ${p.time}.`, `${err}${who}`, 'Save', {act: 'give', p: p.id, m: val('m')}, !val('m'));
  }
  if (route === 'f49.number-form') {
    const m = activeMembers(T).find(x => x.id === val('m'));
    if (!m) return missingPage(back, 'Person not found', 'Open it from the list.');
    const no = params.has('no') ? val('no') : m.machineNo || '';
    return form('Set the number', nameOf(T, m.id), `${err}${field('no', 'Number on the machine', no)}`, 'Save', {act: 'number', m: m.id, no}, !no);
  }
  return home(T, params);
}
export const MACHINE_ROUTES = [HOME, 'f49.machine-form', 'f49.machine-saving', 'f49.punch-test', 'f49.punch-give', 'f49.number-form'];
