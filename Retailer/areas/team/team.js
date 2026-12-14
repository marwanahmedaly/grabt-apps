import {billNow, priceText} from '../../components/settings-data.js';
import {wide} from '../../components/retail-parts.js';
import {mayOpen} from '../../components/access.js';
// Team members and roles: flows 25 and 26 (owner, 25 Nov 2026). Store-driven: the members with search and filters, a member record with its role, open work
// and activity, inviting (review before sending), editing, resending, revoking, joining, deactivating (with the reasons it is refused) and reactivating;
// the roles with the permissions the other areas read, editing a role with a review, and the refund approval limit.
import {acts} from '../../components/access.js';
import {mount} from '../../components/app.js';
import {esc, button, chip, formField, emptyBlock, notice, checkRow} from '../../components/ui.js';
import {openDialogById} from '../../components/interactions.js';
import {pageHead, moreMenu, nameCell, figures, part, ask} from '../../components/retail-parts.js';
import {money, filterBar, optionsOf, shownRows, pagedTable, noMatch, textCell, numCell, statusCell, menuCell, factsPanel, historyTable, recordHead, recordPage, missingPage,
  formCard, choiceField, formFooter, formShell} from '../../components/list-parts.js';
import {loadCtx, buildFrame, subOf, by, editable, setToast, showMain, ready, goTo, canManage, roleNote, teamList, MEMBER_STATUS, PERM_TONE} from './team-frame.js';
import {showDate, TODAY_ISO, LOCATIONS, ALL_LOCATIONS, PERMS, PERM_VALUE_LABEL, memberOf, roleOf, roleName, activeMembers, membersOfRole, inviteExpired, memberProblems, inviteMember, resendInvite, revokeInvite,
  acceptInvite, saveMember, deactivateProblem, deactivateMember, moveProblems, reactivateMember, roleChangeProblem, editRole, limitProblem, setRefundLimit, REFUND_LIMIT_CEILING, leaveLeft, openTasksOf, pendingRequests} from '../../components/team-data.js';
import {loadSales, isDelivery, cashWith, money as cashText} from '../../components/sales-data.js';

const HOME = 'f25.team-home', ROLES = 'f26.roles-home';
const BACK = {members: {label: 'Members', route: HOME}, roles: {label: 'Roles and permissions', route: ROLES}};
const TOASTS = {invited: 'Invitation sent', saved: 'Member saved', resent: 'Invitation sent again', revoked: 'Invitation revoked', joined: 'The employee joined', deactivated: 'Member deactivated', reactivated: 'Member reactivated', role: 'Role saved', limit: 'Refund limit saved'};
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sar = cents => money(cents / 100);
const stateOf = m => MEMBER_STATUS[inviteExpired(m) ? 'expired' : m.status];
const fmtPhone = p => (p || '').replace(/^(\d{3})(\d{3})(\d{4})$/, '$1 $2 $3');
const locText = m => m.locations.join(', ');
// What the sales records hold for a person: an open register session, and for a driver the deliveries still with them and the cash not handed in.
function extraOf(m) {
  const S = loadSales(), cash = cashWith(S, m.name);
  const theirs = o => isDelivery(o) && o.status === 'open' && o.delivery.driver === m.name && (['assigned', 'out'].includes(o.delivery.state) || (o.delivery.state === 'failed' && !o.delivery.goodsBack));
  return {openSession: S.sessions.some(x => x.status === 'open' && x.openedBy === m.name), deliveries: S.orders.filter(theirs).map(o => o.id), cash: cash ? cashText(cash) : ''};
}

// What can be done with a person, the next step first.
function memberActions(ctx, m) {
  if (!canManage(ctx)) return [];
  const q = {m: m.id};
  if (m.status === 'active') return [{label: 'Edit member', icon: 'pencil', route: 'f25.member-edit', query: q}, {label: 'Deactivate', icon: 'pause', route: 'f25.member-deactivate', query: q}];
  if (m.status === 'pending') return [!inviteExpired(m) && {label: 'The employee joins', icon: 'check', route: 'f25.invite-accepting', query: q},
    {label: 'Send again', icon: 'send', route: 'f25.invite-resending', query: q}, {label: 'Revoke invitation', icon: 'x', route: 'f25.invite-revoke', query: q}].filter(Boolean);
  if (m.status === 'inactive') return [{label: 'Reactivate', icon: 'undo', route: 'f25.member-reactivating', query: q}];
  return [{label: 'Invite again', icon: 'send', route: 'f25.invite-form', query: {name: m.name, email: ''}}];
}

// ---- the members list ----
function membersPage(ctx, params) {
  const T = ctx.T, q = params.get('q') || '', st = params.get('st') || 'all', rl = params.get('rl') || 'all', lc = params.get('lc') || 'all';
  const waiting = T.members.filter(m => m.status === 'pending'), expired = waiting.filter(inviteExpired).length;
  const onShift = new Set(T.shifts.filter(s => s.date === TODAY_ISO && s.status === 'published').map(s => s.member)).size;
  const toDecide = pendingRequests(T).length;
  const numbers = figures('Team in numbers', [
    {name: 'Active people', value: String(activeMembers(T).length), note: `${T.members.length} on the list`, route: HOME, query: {st: 'active'}},
    {name: 'Invitations waiting', value: String(waiting.length), note: expired ? `${expired} expired` : 'none expired', route: HOME, query: {st: 'pending'}},
    {name: 'On shift today', value: String(onShift), note: showDate(TODAY_ISO), route: 'f49.attendance-today'},
    {name: 'Requests to decide', value: String(toDecide), note: toDecide ? 'waiting for a decision' : 'nothing waiting', route: 'f63.requests-list', query: {st: 'pending'}},
  ]);
  const rows = T.members.map(m => ({
    text: `${m.name} ${m.email} ${roleName(T, m)} ${locText(m)}`,
    f: {st: m.status, rl: m.role, lc: m.locations.includes(ALL_LOCATIONS) ? LOCATIONS : m.locations},
    cells: [nameCell({title: m.name, sub: m.email, route: 'f25.member-detail', query: {m: m.id}}), textCell(roleName(T, m)), textCell(locText(m)), statusCell(stateOf(m)),
      menuCell(`m-${m.id}`, `Actions for ${m.name}`, memberActions(ctx, m))],
  }));
  const filters = filterBar({q, search: 'Search name, email or role', filters: [
    {id: 'st', label: 'Status', value: st, options: optionsOf('All statuses', [{value: 'active', label: 'Active'}, {value: 'pending', label: 'Invited'}, {value: 'inactive', label: 'Inactive'}, {value: 'revoked', label: 'Revoked'}])},
    {id: 'rl', label: 'Role', value: rl, options: optionsOf('All roles', T.roles.map(r => ({value: r.id, label: r.name})))},
    {id: 'lc', label: 'Location', value: lc, options: optionsOf('All locations', LOCATIONS)}]});
  const list = pagedTable({label: 'Team members', cols: [['Member', 'minmax(0,1.8fr)'], ['Role', 'minmax(0,1.1fr)'], ['Works at', 'minmax(0,1.5fr)'], ['Status', 'minmax(0,0.8fr)'], ['', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {st, rl, lc}}), page: params.get('page'), noun: ['person', 'people'], empty: noMatch(HOME)});
  // Roles sit under the people who hold them (the new menu: Team, People).
  const roles = !mayOpen('f26.roles-home') ? '' : wide('roles', 'Roles and permissions', 'What each role may do.', pagedTable({label: 'Roles', cols: [['Role', 'minmax(0,1.8fr)'], ['People', 'minmax(0,1fr)'], ['', 'var(--rt-control)']], noun: ['role', 'roles'], page: params.get('rp'), param: 'rp',
    empty: {title: 'No role', text: ''}, rows: T.roles.map(r => ({cells: [nameCell({title: r.name, route: 'f26.role-detail', query: {r: r.id}}), textCell(String(activeMembers(T).filter(m => m.role === r.id).length)),
      menuCell(`role-${r.id}`, `Actions for ${r.name}`, [{label: 'View the role', icon: 'file', route: 'f26.role-detail', query: {r: r.id}}])]}))}) + `<p>${button({label: 'Edit permissions', variant: 'ghost', compact: true, route: 'f26.roles-home'})}</p>`);
  return teamList(ctx, 'members', numbers + filters + list + roles, {note: canManage(ctx) ? '' : 'Your role can look at the team but not change it.'});
}

// ---- a member record ----
function memberPage(ctx, params) {
  const T = ctx.T, m = memberOf(T, params.get('m') || '');
  if (!m) return missingPage(BACK.members, 'Member not found', 'Open a person from Members.');
  const role = roleOf(T, m.role), [next, ...rest] = memberActions(ctx, m);
  const head = recordHead({back: BACK.members, title: m.name, state: stateOf(m), line: `${role.name} · ${locText(m)}`,
    mainHtml: next ? button({label: next.label, variant: 'primary', route: next.route, query: next.query, lead: next.icon}) : '', menuHtml: moreMenu('page-more', `${m.name} actions`, rest)});
  const message = !canManage(ctx) ? roleNote(ctx, 'Your role can look at this person but not change them.')
    : inviteExpired(m) ? notice({title: 'This invitation has expired', text: 'Send it again to give the person a new link.', tone: 'warning'}) : '';
  const info = part('member', 'Member', 'How to reach them and where they work.', factsPanel([['Email', m.email], ['Phone', fmtPhone(m.phone) || 'Not given'], ['Role', role.name], ['Works at', locText(m)],
    ...(m.status === 'pending' ? [['Invited', showDate(m.invitedOn)], ['Link expires', showDate(m.expires)]] : []), ['Member since', m.since ? showDate(m.since) : ''], ['Ended', m.endedOn ? showDate(m.endedOn) : '']]));
  const access = part('access', 'What they may do', `Set by the ${role.name} role.`, factsPanel(PERMS.map(p => [p.label, PERM_VALUE_LABEL[role.perms[p.key]]])));
  const work = m.status === 'active' ? part('work', 'Work', 'What is open for them now.', factsPanel([['Open tasks', String(openTasksOf(T, m.id).length)], ['Shifts from today', String(T.shifts.filter(s => s.member === m.id && s.date >= TODAY_ISO).length)],
    ['Annual leave left', `${leaveLeft(T, m.id, 'annual')} days`], ['Sick leave left', `${leaveLeft(T, m.id, 'sick')} days`]])) : '';
  const activity = historyTable(m.history.map(h => ({what: h.text, when: `${showDate(h.on)}, ${h.at}`, by: h.by})), {label: 'Activity', title: 'Activity', text: 'What changed for this person.', units: false, page: params.get('hp')});
  return recordPage(head, message, info, access, work, activity);
}
function deactivateDialog(ctx, m) {
  const problem = deactivateProblem(ctx.T, m, by(), extraOf(m)), query = {m: m.id};
  return ask({id: 'deactivate', title: `Deactivate ${m.name}?`,
    text: problem || `${m.name} can no longer sign in or be chosen for a register, a task or a shift. Requests still waiting are rejected. The history stays, and they can be reactivated.`,
    yes: problem ? null : {label: 'Deactivate', route: 'f25.member-deactivated', query}, no: {label: problem ? 'Close' : 'Cancel', route: 'f25.member-detail', query}});
}
function revokeDialog(m) {
  const query = {m: m.id};
  return ask({id: 'revoke', title: `Revoke the invitation of ${m.name}?`, text: `The link sent to ${m.email} stops working. You can invite them again later.`,
    yes: {label: 'Revoke invitation', route: 'f25.invite-revoked', query}, no: {label: 'Cancel', route: 'f25.member-detail', query}});
}

// ---- invite and edit ----
function formState(ctx, params, edit) {
  const T = ctx.T, m = edit ? memberOf(T, params.get('m') || '') : null;
  const pick = (k, d) => (params.has(k) ? params.get(k) : d);
  const locs = pick('locs', m ? m.locations.join(',') : '');
  const v = {name: pick('name', m ? m.name : ''), email: pick('email', m ? m.email : ''), phone: pick('phone', m ? m.phone : ''), role: pick('role', m ? m.role : ''), locations: locs ? locs.split(',').filter(Boolean) : []};
  const e = {...(m ? moveProblems(m, v, extraOf(m)) : {}), ...memberProblems(T, {id: m ? m.id : '', ...v})};
  const touched = params.get('check') === '1' || ['name', 'email', 'role', 'locs', 'phone'].some(k => params.has(k));
  // Pay is the owner's to see and set.
  const owner = acts('settings.change'), was = (m && m.pay) || {type: 'monthly', amount: '', from: '2026-01-01'};
  const pay = {type: pick('ptype', was.type), amount: pick('pay', was.amount), from: pick('pfrom', was.from)};
  const payBad = owner && !!pay.amount && !(/^\d{1,6}(\.\d{1,2})?$/.test(pay.amount) && Number(pay.amount) > 0);
  const paid = owner && !!m && !!pay.amount && !payBad && JSON.stringify(pay) !== JSON.stringify(m.pay || null);
  if (payBad) e.pay = 'Enter an amount, such as 4500.';
  const changed = !m || paid || v.name.trim() !== m.name || v.email.trim().toLowerCase() !== m.email || v.role !== m.role || v.locations.join(',') !== m.locations.join(',') || v.phone.replace(/[\s-]/g, '') !== (m.phone || '');
  return {m, v, e, touched, changed, owner, pay, ok: !Object.keys(e).length && changed};
}
// What one more user adds to the business's yearly fee.
const userCost = T => { const b = billNow(); return activeMembers(T).length < b.included ? 'Included, no extra cost' : `Adds ${priceText(b.perUser)} a year from the next renewal`; };
function formPage(ctx, params, edit) {
  const T = ctx.T, st = formState(ctx, params, edit);
  if (edit && !st.m) return missingPage(BACK.members, 'Member not found', 'Open a person from Members.');
  const err = k => (st.touched ? st.e[k] || '' : '');
  const name = editable(formField({id: 'f-name', label: 'Full name (required)', value: st.v.name, error: err('name')}), 'f-name', 'name');
  const email = editable(formField({id: 'f-email', label: 'Email (required)', value: st.v.email, helper: edit ? 'No new invitation is sent.' : `The invitation is sent here. Yearly fee: ${userCost(T)}.`, error: err('email')}), 'f-email', 'email');
  const phone = edit ? editable(formField({id: 'f-phone', label: 'Mobile number (optional)', value: st.v.phone, helper: 'For example 055 123 4567', error: err('phone')}), 'f-phone', 'phone') : '';
  const roles = T.roles.filter(r => r.id !== 'owner' || (st.m && st.m.role === 'owner'));
  const role = choiceField({id: 'role', label: 'Role (required)', value: st.v.role, placeholder: 'Choose a role', options: roles.map(r => ({value: r.id, label: r.name})), error: err('role')});
  const places = [...LOCATIONS, ...(st.m && st.m.role === 'owner' ? [ALL_LOCATIONS] : [])];
  const locBox = `<div class="form-field${err('locations') ? ' has-error' : ''}"><p class="field-label">Works at (required)</p><div class="team-checks">${places.map(l => { const on = st.v.locations.includes(l); const next = on ? st.v.locations.filter(x => x !== l) : [...st.v.locations, l];
    return checkRow({label: l, checked: on, set: `locs=${next.join(',')}`, key: 'loc-' + l}); }).join('')}</div>${err('locations') ? `<p class="field-error">${esc(err('locations'))}</p>` : ''}</div>`;
  const keep = Object.fromEntries([...params].filter(([k]) => !['state', 'run', 'check'].includes(k)));
  const send = edit ? button({label: 'Save changes', variant: 'primary', route: 'f25.member-saving', query: {...keep, m: st.m.id, run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.changed ? 'Complete the highlighted fields' : 'Nothing has changed'})
    : button({label: 'Review invitation', variant: 'primary', route: 'f25.invite-review', query: {name: st.v.name, email: st.v.email, role: st.v.role, locs: st.v.locations.join(',')}, disabled: !st.ok, title: st.ok ? '' : 'Complete the highlighted fields'});
  const about = st.v.role && roleOf(T, st.v.role) ? `The ${roleOf(T, st.v.role).name} role: ${roleOf(T, st.v.role).text.toLowerCase()}.` : 'The role sets what they may do.';
  return formShell({back: edit ? {label: st.m.name, route: 'f25.member-detail', query: {m: st.m.id}} : BACK.members, title: edit ? 'Edit member' : 'Invite employee', lead: subOf(),
    cards: (edit && st.owner ? formCard('Pay', `<div class="form-grid">${choiceField({id: 'ptype', label: 'How paid', value: st.pay.type, options: [{value: 'monthly', label: 'A monthly pay'}, {value: 'hourly', label: 'An hourly rate'}]})}${editable(formField({id: 'f-pay', label: st.pay.type === 'hourly' ? 'Hourly rate (SAR)' : 'Monthly pay (SAR)', value: st.pay.amount, helper: st.e.pay ? '' : 'Only the owner sees pay.', error: st.e.pay || ''}), 'f-pay', 'pay')}${choiceField({id: 'pfrom', label: 'From', value: st.pay.from, options: ['2026-01-01', '2026-07-01', '2026-10-01', '2026-11-01'].map(v => ({value: v, label: showDate(v)}))})}</div>`) : '') +  formCard(edit ? 'Member' : 'Invitation', `<div class="form-grid">${name}${email}${phone}${role}${locBox}</div>`, about), main: send});
}
function reviewInvitePage(ctx, params) {
  const T = ctx.T, st = formState(ctx, params, false);
  if (!st.ok) return formPage(ctx, params, false);
  const role = roleOf(T, st.v.role), typed = {name: st.v.name, email: st.v.email, role: st.v.role, locs: st.v.locations.join(',')};
  return recordPage(pageHead({back: {label: 'Invite employee', route: 'f25.invite-form', query: typed}, title: 'Review invitation', lead: subOf()}),
    part('invitation', 'Invitation', 'Check it before it is sent.', factsPanel([['Name', st.v.name.trim()], ['Email', st.v.email.trim().toLowerCase()], ['Role', role.name], ['Works at', st.v.locations.join(', ')], ['Access', role.text], ['Yearly fee', userCost(T)], ['Link valid for', '7 days']])),
    formFooter(BACK.members, button({label: 'Send invitation', variant: 'primary', route: 'f25.invite-saving', query: {...typed, v: String(T.members.length), run: '1'}, lead: 'send'})));
}

// ---- roles ----
const roleActions = (ctx, r) => (canManage(ctx) && !r.protected ? [{label: 'Edit permissions', icon: 'pencil', route: 'f26.role-edit', query: {r: r.id}}] : []);
function rolesPage(ctx, params) {
  const T = ctx.T, q = params.get('q') || '', sc = params.get('sc') || 'all';
  const rows = T.roles.map(r => ({
    text: `${r.name} ${r.scope} ${r.text}`, f: {sc: r.scope},
    cells: [nameCell({title: r.name, sub: r.text, route: 'f26.role-detail', query: {r: r.id}}), textCell(r.scope), numCell(membersOfRole(T, r.id).length),
      numCell(`${PERMS.filter(p => r.perms[p.key] === 'allowed').length} of ${PERMS.length}`), menuCell(`r-${r.id}`, `Actions for ${r.name}`, roleActions(ctx, r))],
  }));
  const filters = filterBar({q, search: 'Search roles', filters: [{id: 'sc', label: 'Applies to', value: sc, options: optionsOf('Applies anywhere', [...new Set(T.roles.map(r => r.scope))])}]});
  const list = pagedTable({label: 'Roles', cols: [['Role', 'minmax(0,2.4fr)'], ['Applies to', 'minmax(0,1.2fr)'], ['People', 'minmax(0,0.6fr)'], ['Allowed', 'minmax(0,0.7fr)'], ['', 'var(--rt-control)']],
    rows: shownRows(rows, {q, picked: {sc}}), page: params.get('page'), noun: ['role', 'roles'], empty: noMatch(ROLES)});
  const limit = part('limit', 'Refund approval limit', 'A refund above it needs the owner.', factsPanel([['Limit', sar(T.refundLimit)], ['Below it', 'A person whose role may refund records it.']]),
    canManage(ctx) ? button({label: 'Edit limit', variant: 'secondary', route: 'f26.limit-form', lead: 'pencil'}) : '');
  const changes = historyTable(T.roleLog.map(x => ({what: x.role === 'policy' ? 'Refund limit' : (roleOf(T, x.role) || {name: x.role}).name,
    note: x.role === 'policy' ? `${sar(x.from)} to ${sar(x.to)}` : `${(PERMS.find(p => p.key === x.perm) || {label: x.perm}).label}: ${PERM_VALUE_LABEL[x.from]} to ${PERM_VALUE_LABEL[x.to]}`,
    when: `${showDate(x.on)}, ${x.at}`, by: x.by})), {label: 'Recent changes', title: 'Recent changes', text: 'Changes to roles and the refund limit.', units: false, page: params.get('hp')});
  return teamList(ctx, 'roles', filters + list + `<div class="record-page">${limit}${changes}</div>`, {note: canManage(ctx) ? '' : 'Your role can read the roles but not change them.'});
}
function rolePage(ctx, params) {
  const T = ctx.T, r = roleOf(T, params.get('r') || '');
  if (!r) return missingPage(BACK.roles, 'Role not found', 'Open a role from Roles and permissions.');
  const people = membersOfRole(T, r.id), [next] = roleActions(ctx, r);
  const head = recordHead({back: BACK.roles, title: r.name, state: r.protected ? ['neutral', 'Protected'] : null, line: r.scope,
    mainHtml: next ? button({label: next.label, variant: 'primary', route: next.route, query: next.query, lead: next.icon}) : ''});
  const protectedNote = r.protected ? notice({title: 'The owner role is protected', text: 'Its permissions cannot be changed, so the business always keeps full control.'}) : '';
  const access = part('permissions', 'Permissions', r.text + '.', factsPanel(PERMS.map(p => [p.label, chip(PERM_TONE[r.perms[p.key]], PERM_VALUE_LABEL[r.perms[p.key]]), 'html'])));
  const who = pagedTable({label: 'People with this role', cols: [['Name', 'minmax(0,1.8fr)'], ['Works at', 'minmax(0,2fr)']], page: params.get('page'), noun: ['person', 'people'],
    rows: people.map(m => ({cells: [nameCell({title: m.name, sub: m.email, route: 'f25.member-detail', query: {m: m.id}}), textCell(locText(m))]})), empty: {title: 'Nobody holds this role', text: 'Give it to a person from Members.'}});
  return recordPage(head, protectedNote, access, `<section class="wide-part" aria-labelledby="people-title"><header><h2 id="people-title">People with this role</h2><p>${count(people.length, 'person', 'people')}.</p></header><div class="wide-body" id="people">${who}</div></section>`);
}
const permParams = (r, params) => Object.fromEntries(PERMS.map(p => [p.key, params.get('p.' + p.key) || r.perms[p.key]]));
const permQuery = cur => Object.fromEntries(PERMS.map(p => ['p.' + p.key, cur[p.key]]));
function roleEditPage(ctx, params) {
  const T = ctx.T, r = roleOf(T, params.get('r') || '');
  if (!r) return missingPage(BACK.roles, 'Role not found', 'Open a role from Roles and permissions.');
  const cur = permParams(r, params), problem = roleChangeProblem(T, r.id, cur, by()), back = {label: r.name, route: 'f26.role-detail', query: {r: r.id}};
  const areas = [...new Set(PERMS.map(p => p.area))];
  const cards = areas.map(area => formCard(area, `<div class="form-grid">${PERMS.filter(p => p.area === area).map(p => choiceField({id: 'p-' + p.key, label: p.label, param: 'p.' + p.key, value: cur[p.key],
    options: [{value: 'allowed', label: 'Allowed'}, ...(p.tri ? [{value: 'approval', label: PERM_VALUE_LABEL.approval}] : []), {value: 'denied', label: 'Denied'}]})).join('')}</div>`)).join('');
  const why = problem ? `<p class="field-help">${esc(problem === 'Change at least one permission.' ? 'Change at least one permission to continue.' : problem)}</p>` : '';
  return formShell({back, title: `Edit ${r.name} permissions`, lead: 'The change shows on this role. What each role opens and does stays as set for this prototype.', cards: cards + why,
    main: button({label: 'Review changes', variant: 'primary', route: 'f26.role-review', query: {r: r.id, ...permQuery(cur)}, disabled: !!problem, title: problem})});
}
function roleReviewPage(ctx, params) {
  const T = ctx.T, r = roleOf(T, params.get('r') || '');
  if (!r) return missingPage(BACK.roles, 'Role not found', 'Open a role from Roles and permissions.');
  const cur = permParams(r, params), problem = roleChangeProblem(T, r.id, cur, by()), edit = {label: `Edit ${r.name} permissions`, route: 'f26.role-edit', query: {r: r.id, ...permQuery(cur)}};
  if (problem) return recordPage(pageHead({back: edit, title: 'Nothing to review'}), emptyBlock({title: 'These changes cannot be saved', text: problem, action: button({label: `Back to ${edit.label}`, variant: 'secondary', route: edit.route, query: edit.query})}));
  const changes = PERMS.filter(p => cur[p.key] !== r.perms[p.key]), people = membersOfRole(T, r.id);
  return recordPage(pageHead({back: edit, title: 'Review permission changes', lead: r.name}),
    part('changes', 'What changes', 'Before, then after.', factsPanel(changes.map(p => [p.label, `${PERM_VALUE_LABEL[r.perms[p.key]]} → ${PERM_VALUE_LABEL[cur[p.key]]}`]))),
    part('affects', 'Who it affects', `${count(people.length, 'person', 'people')} with the ${r.name} role.`, factsPanel(people.length ? people.map(m => [m.name, locText(m)]) : [['People', 'Nobody holds this role now.']])),
    formFooter({route: 'f26.role-detail', query: {r: r.id}}, button({label: 'Save permissions', variant: 'primary', route: 'f26.role-saving', query: {r: r.id, ...permQuery(cur), run: '1'}})));
}
function limitState(ctx, params) {
  const T = ctx.T, amt = params.has('amt') ? params.get('amt') : (T.refundLimit / 100).toFixed(2);
  const problem = limitProblem(T, amt.trim(), by());
  const changed = Math.round(parseFloat(amt) * 100) !== T.refundLimit;
  return {amt, problem, changed, ok: !problem && changed};
}
function limitPage(ctx, params) {
  const st = limitState(ctx, params), touched = params.has('amt');
  const field = editable(formField({id: 'f-amt', label: 'Refund limit (SAR, required)', value: st.amt, helper: `Up to ${sar(REFUND_LIMIT_CEILING)}.`, error: touched ? st.problem : ''}), 'f-amt', 'amt');
  return formShell({back: BACK.roles, title: 'Refund approval limit', lead: subOf(), cards: formCard('Limit', `<div class="form-grid">${field}</div>`, 'The owner decides a refund above this amount.'),
    main: button({label: 'Save limit', variant: 'primary', route: 'f26.limit-saving', query: {amt: st.amt, run: '1'}, disabled: !st.ok, title: st.ok ? '' : st.changed ? st.problem : 'Nothing has changed'})});
}

function render({route, found, params}) {
  return loadCtx().then(ctx => {
    buildFrame(ctx, route);
    if (!found || !found.state.view) { showMain(emptyBlock({title: 'Screen not built yet', text: 'Route: ' + route})); ready(); return; }
    const T = ctx.T, m = memberOf(T, params.get('m') || '');
    let html = '', toastText = '', dialogId = '';
    const run = params.get('run') === '1';
    switch (route) {
      case 'f25.invite-saving': {
        const st = formState(ctx, params, false), back = {name: st.v.name, email: st.v.email, role: st.v.role, locs: st.v.locations.join(','), check: '1'};
        if (!st.ok || !run) { goTo('f25.invite-form', back); return; }
        // The same address opened again (Back) sends nothing twice: the count of people is in it.
        if (params.get('v') !== String(T.members.length)) { goTo(HOME, {}); return; }
        const res = inviteMember(T, {...st.v}, by());
        goTo(res.member ? 'f25.member-detail' : 'f25.invite-form', res.member ? {m: res.member.id, saved: 'invited'} : back);
        return;
      }
      case 'f25.member-saving': {
        const st = formState(ctx, params, true);
        if (!st.m) { goTo(HOME, {}); return; }
        const back = Object.fromEntries([...params].filter(([k]) => !['state', 'run'].includes(k)));
        if (!st.ok || !run) { goTo('f25.member-edit', {...back, check: '1'}); return; }
        const res = saveMember(T, {id: st.m.id, ...st.v, ...(st.owner && st.pay.amount ? {pay: st.pay} : {})}, by(), extraOf(st.m));
        goTo(res.member ? 'f25.member-detail' : 'f25.member-edit', res.member ? {m: st.m.id, saved: 'saved'} : {...back, check: '1'});
        return;
      }
      case 'f25.member-deactivated': if (m) deactivateMember(T, m, by(), extraOf(m)); goTo(m ? 'f25.member-detail' : HOME, m ? {m: m.id, saved: m.status === 'inactive' ? 'deactivated' : ''} : {}); return;
      case 'f25.member-reactivating': if (m) reactivateMember(T, m, by()); goTo(m ? 'f25.member-detail' : HOME, m ? {m: m.id, saved: 'reactivated'} : {}); return;
      case 'f25.invite-resending': if (m) resendInvite(T, m, by()); goTo(m ? 'f25.member-detail' : HOME, m ? {m: m.id, saved: 'resent'} : {}); return;
      case 'f25.invite-revoked': if (m) revokeInvite(T, m, by()); goTo(m ? 'f25.member-detail' : HOME, m ? {m: m.id, saved: 'revoked'} : {}); return;
      case 'f25.invite-accepting': if (m) acceptInvite(T, m, by()); goTo(m ? 'f25.member-detail' : HOME, m ? {m: m.id, saved: m.status === 'active' ? 'joined' : ''} : {}); return;
      case 'f26.role-saving': {
        const r = roleOf(T, params.get('r') || '');
        if (!r) { goTo(ROLES, {}); return; }
        if (run) editRole(T, r.id, permParams(r, params), by());
        goTo('f26.role-detail', {r: r.id, saved: run ? 'role' : ''});
        return;
      }
      case 'f26.limit-saving': {
        const st = limitState(ctx, params);
        if (st.ok && run) { setRefundLimit(T, st.amt.trim(), by()); goTo(ROLES, {saved: 'limit'}); return; }
        goTo('f26.limit-form', {amt: st.amt});
        return;
      }
      case 'f25.member-detail': html = memberPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; break;
      case 'f25.member-deactivate': html = memberPage(ctx, params); if (m && m.status === 'active') { dialogId = 'deactivate'; html += deactivateDialog(ctx, m); } break;
      case 'f25.invite-revoke': html = memberPage(ctx, params); if (m && m.status === 'pending') { dialogId = 'revoke'; html += revokeDialog(m); } break;
      case 'f25.invite-form': html = formPage(ctx, params, false); break;
      case 'f25.invite-review': html = reviewInvitePage(ctx, params); break;
      case 'f25.member-edit': html = formPage(ctx, params, true); break;
      case 'f26.roles-home': html = rolesPage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; break;
      case 'f26.role-detail': html = rolePage(ctx, params); toastText = TOASTS[params.get('saved')] || ''; break;
      case 'f26.role-edit': html = roleEditPage(ctx, params); break;
      case 'f26.role-review': html = roleReviewPage(ctx, params); break;
      case 'f26.limit-form': html = limitPage(ctx, params); break;
      default: html = membersPage(ctx, params); toastText = TOASTS[params.get('saved')] || '';
    }
    showMain(html);
    setToast(toastText);
    if (dialogId) openDialogById(dialogId);
    ready();
  });
}

mount({defaultRoute: HOME, render});
