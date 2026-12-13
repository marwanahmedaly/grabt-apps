// What belongs to a branch or warehouse, read from that place's saved data: the team assigned to it, the registers and open sessions, the units of
// stock in its storage places, the transfers on the way, the customer orders to serve. The Branches pages show these and use them to say what stops
// an archive. A place added later has nothing recorded yet.
import {peekDemoAt, destOf} from './demo-data.js';
import {loadTeam, activeMembers} from './team-data.js';
import {peekSalesAt} from './sales-data.js';
import {loadOrg, storageIn, branchOf} from './org-data.js';
import {SOURCE} from './place.js';

// The batches kept in one storage location of a place.
export const stockLinesIn = (storageName, branchId) => ((peekDemoAt(branchId) || {}).stock || []).filter(b => b.location === storageName && b.onHand > 0);
export const stockUnitsIn = (storageName, branchId) => stockLinesIn(storageName, branchId).reduce((n, b) => n + b.onHand, 0);
export function branchFacts(o, b) {
  const org = o || loadOrg();
  const T = loadTeam(), S = peekSalesAt(b.id), demo = peekDemoAt(b.id);
  const team = activeMembers(T).filter(m => (m.locations || []).includes(b.name));
  const places = storageIn(org, b.id);
  const stockUnits = places.reduce((n, s) => n + stockUnitsIn(s.name, b.id), 0);
  const registers = S.registers.filter(r => r.status === 'active');
  const openSessions = S.sessions.filter(s => s.status === 'open');
  const openOrders = S.orders.filter(x => x.status === 'open');
  const open = ((demo || {}).transfers || []).filter(t => !['received', 'cancelled', 'rejected'].includes(t.status));
  const inbound = open.filter(t => destOf(t) === b.id);
  const outbound = b.id === SOURCE ? open : [];
  return {team, places, stockUnits, registers, openSessions, openOrders, inbound, outbound};
}
// What stops a branch or warehouse being archived. An empty list means it can be.
export function archiveBlockers(o, b) {
  const f = branchFacts(o, b), out = [];
  if (f.stockUnits > 0) out.push(`${f.stockUnits} units of stock are still in its storage locations. Transfer or write them off first.`);
  if (f.openSessions.length) out.push(`${f.openSessions.length === 1 ? 'A register session is' : f.openSessions.length + ' register sessions are'} still open. Close ${f.openSessions.length === 1 ? 'it' : 'them'} first.`);
  if (f.openOrders.length) out.push(`${f.openOrders.length} customer ${f.openOrders.length === 1 ? 'order is' : 'orders are'} still open. Hand over or cancel ${f.openOrders.length === 1 ? 'it' : 'them'} first.`);
  const moving = f.inbound.length || f.outbound.length;
  if (moving) out.push(`${moving} ${moving === 1 ? 'transfer is' : 'transfers are'} still on the way. Receive or cancel ${moving === 1 ? 'it' : 'them'} first.`);
  if (f.team.length) out.push(`${f.team.length} active team ${f.team.length === 1 ? 'member is' : 'members are'} assigned here (${f.team.map(m => m.name).slice(0, 4).join(', ')}${f.team.length > 4 ? ', and others' : ''}). Reassign ${f.team.length === 1 ? 'them' : 'them'} in Team first.`);
  const last = o.branches.filter(x => x.status === 'active' && x.kind === b.kind && x.id !== b.id).length === 0;
  if (last) out.push(`It is the only active ${b.kind.toLowerCase()}. Add another before archiving it.`);
  return out;
}
export const branchLabel = (o, id) => { const b = branchOf(o, id); return b ? b.name : id; };
