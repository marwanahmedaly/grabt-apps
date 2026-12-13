// How people check in at a place (owner, 13 Dec 2026): the phone's location, a fingerprint machine, or both. The phone position is read by the
// browser; the fingerprint machine is simulated (a test punch stands in for it). Machines and punches are kept with the Team data.
import {loadTeam, saveTeam, recordOf, activeMembers, memberOf, mins, TODAY_ISO, ALL_LOCATIONS, timeNow} from './team-data.js';
import {loadOrg} from './org-data.js';

export const METHODS = [{value: 'phone', label: 'Phone location'}, {value: 'machine', label: 'Fingerprint machine'}, {value: 'both', label: 'Phone or fingerprint machine'}, {value: 'none', label: 'No place check'}];
// The sample places: one on each way of checking in.
const SAMPLE = {'BR-001': {method: 'both', lat: 24.6961, lng: 46.6860}, 'BR-002': {method: 'phone', lat: 24.7743, lng: 46.6388}, 'BR-003': {method: 'machine', lat: 24.7460, lng: 46.7300}};
export function checkinOf(branch = {}) {
  const sample = SAMPLE[branch.id] || {method: 'machine', lat: 24.6500, lng: 46.7100};
  const own = branch.checkin || {};
  return {metres: 100, lat: sample.lat, lng: sample.lng, ...own, method: own.method || (own.required === false ? 'none' : sample.method)};
}
export const checkinAt = name => checkinOf(loadOrg().branches.find(b => b.name === name));
export function distanceM(a, b) {
  const r = 6371000, rad = x => x * Math.PI / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(h)));
}
export const distanceText = m => (m < 1000 ? `${m} metres` : `${(m / 1000).toFixed(1)} km`);

export const SOURCE = {phone: 'Phone', machine: 'Fingerprint', correction: 'Correction'};
export const sourceOf = (a, place) => a.source || (checkinAt(place).method === 'phone' ? 'phone' : 'machine');

// The machines, their numbers for each person, and the punches that still need a person to sort them out.
export function withMachines(T = loadTeam()) {
  if (!T.devices) {
    const people = activeMembers(T);
    people.forEach((m, i) => { if (i < people.length - 2) m.machineNo = String(101 + i); });
    T.devices = [{id: 'FP-1', name: 'Door machine', place: 'Al Olaya branch', serial: 'ZK-88213', status: 'on', last: `${TODAY_ISO} 09:58`},
      {id: 'FP-2', name: 'Staff room machine', place: loadOrg().branches[2]?.name || 'Al Olaya branch', serial: 'ZK-70455', status: 'offline', last: '2026-10-17 17:02'}];
    T.punches = [{id: 'PU-3', device: 'FP-1', no: '190', date: TODAY_ISO, time: '08:54', status: 'unmatched'},
      {id: 'PU-2', device: 'FP-2', no: people[1]?.machineNo || '102', date: '2026-10-17', time: '17:02', status: 'late'},
      {id: 'PU-1', device: 'FP-1', no: people[2]?.machineNo || '103', date: '2026-10-17', time: '08:57', status: 'done'}];
    saveTeam(T);
  }
  return T;
}
export const deviceOf = (T, id) => T.devices.find(d => d.id === id);
export const personOfNumber = (T, no) => activeMembers(T).find(m => m.machineNo === no);
export const waitingPunches = T => T.punches.filter(p => p.status === 'unmatched' || p.status === 'late');
// The first punch of a day is the check-in, a later one the check-out.
function record(T, member, date, time) {
  const a = recordOf(T, member, date);
  if (!a) T.attendance.push({id: `AT-P${T.attendance.length + 1}`, member, date, in: time, out: '', source: 'machine'});
  else if (mins(time) > mins(a.in)) a.out = time;
  else { a.in = time; a.source = 'machine'; }
}
export function connectMachine(T, {name, place, serial}) {
  if (!name.trim() || !serial.trim() || !place) return {error: 'Fill in every field.'};
  if (T.devices.some(d => d.serial.toLowerCase() === serial.trim().toLowerCase())) return {error: 'A machine with this serial number is already connected.'};
  T.devices.push({id: `FP-${T.devices.length + 1}`, name: name.trim(), place, serial: serial.trim(), status: 'on', last: ''});
  saveTeam(T);
  return {ok: true};
}
export function testPunch(T, deviceId, no) {
  const d = deviceOf(T, deviceId), who = personOfNumber(T, no), time = timeNow(T);
  if (!d || !/^\d{1,6}$/.test(no)) return {error: 'Choose a machine and enter the number on it.'};
  const p = {id: `PU-${T.punches.length + 1}`, device: d.id, no, date: TODAY_ISO, time, status: !who ? 'unmatched' : d.status !== 'on' ? 'late' : 'done'};
  T.punches.unshift(p);
  d.last = `${TODAY_ISO} ${time}`;
  if (p.status === 'done') record(T, who.id, TODAY_ISO, time);
  saveTeam(T);
  return {punch: p, who};
}
export function givePunch(T, id, memberId) {
  const p = T.punches.find(x => x.id === id), m = memberOf(T, memberId);
  if (!p || !m) return {error: 'Choose the person.'};
  if (!m.machineNo) m.machineNo = p.no;
  p.status = 'done';
  record(T, m.id, p.date, p.time);
  saveTeam(T);
  return {ok: true};
}
export function settlePunch(T, id, how) {
  const p = T.punches.find(x => x.id === id);
  if (!p) return {error: 'Punch not found.'};
  if (how === 'accept') {
    const who = personOfNumber(T, p.no);
    if (!who) return {error: 'Give it to a person first.'};
    record(T, who.id, p.date, p.time);
  }
  p.status = how === 'accept' ? 'done' : 'ignored';
  saveTeam(T);
  return {ok: true};
}
export function setNumber(T, memberId, no) {
  if (!/^\d{1,6}$/.test(no)) return {error: 'Enter the number on the machine, digits only.'};
  const other = personOfNumber(T, no);
  if (other && other.id !== memberId) return {error: `${other.name} already has this number.`};
  memberOf(T, memberId).machineNo = no;
  saveTeam(T);
  return {ok: true};
}
