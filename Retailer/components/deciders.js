// Who decides a request (roles plan, step 6): the signed-in person when their role may and they did not make it. Otherwise the page offers
// "Switch to … to decide", which is prototype help (Q6): it stands for that person signing in. The role table says who may.
import {CURRENT_USER} from './demo-data.js';
import {loadTeam, peekTeam, memberByName, activeMembers, atLocation, roleName} from './team-data.js';
import {may} from './role-table.js';
import {hereName} from './place.js';

// The person named first when a stand-in is needed.
const ORDER = {inventory: ['invapprover', 'manager', 'owner'], returns: ['returns', 'manager', 'owner'], other: ['manager', 'owner']};

// action: a decision of the role table. maker: who made the request. asStandIn: the address says the stand-in is deciding (as=approver).
// Returns {by: who is deciding now or null, standIn, own: the signed-in person made it and would otherwise decide it}.
export function deciderOf(action, maker, asStandIn = false) {
  const T = peekTeam() || loadTeam(), me = memberByName(T, CURRENT_USER.name);
  const able = !!me && may(me.role, action) === 'work';
  const order = ORDER[action.startsWith('count') || action.startsWith('loss') || action.startsWith('transfer') || action.startsWith('recall') ? 'inventory' : action.startsWith('supplierReturn') ? 'returns' : 'other'];
  const rank = m => { const i = order.indexOf(m.role); return (i < 0 ? order.length : i) * 2 + (atLocation(m, hereName()) ? 0 : 1); };
  const other = activeMembers(T).filter(m => may(m.role, action) === 'work' && m.name !== maker && m.name !== CURRENT_USER.name).sort((a, b) => rank(a) - rank(b))[0];
  const standIn = other ? {name: other.name, role: roleName(T, other)} : null;
  const mine = able && maker !== CURRENT_USER.name ? {name: CURRENT_USER.name, role: roleName(T, me)} : null;
  return {by: asStandIn && standIn ? standIn : mine, standIn, own: able && maker === CURRENT_USER.name};
}
export const switchLabel = standIn => `Switch to ${standIn.name} to decide (prototype)`;
