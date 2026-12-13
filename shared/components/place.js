// The chosen place (design system: the branch menu in the top bar). The retailer app works in one branch or warehouse at a time, and every store
// keeps its data per place: the main branch (Al Olaya) keeps the storage keys it always had, every other place has its own. What belongs to the whole
// business (the catalog, the team, suppliers, customers, settings) is shared. The customer shop always works with the main branch.
import {skin} from './workspace.js';
import {loadOrg, branchOf, activeBranches, placeName} from './org-data.js';
import {localData} from './place-seed.js';

export const MAIN = 'BR-001';
// The warehouse the branches ask for stock: its own stock is the list a transfer request chooses from.
export const SOURCE = 'WH-001';
const KEY = 'grabt.demo.place';
const SHOP = typeof location !== 'undefined' && location.pathname.includes('/areas/shop/');
const get = k => { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const put = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked: the state lives for this page only */ } };

function chosen() {
  if (SHOP) return MAIN;
  const b = branchOf(loadOrg(), get(KEY));
  return b && b.status === 'active' ? b.id : MAIN;
}
// Read once when the page loads: choosing another place opens a page again.
export const HERE = chosen();
// False when it could not be kept (storage blocked): the page then stays on the place it shows.
export function setPlace(id) {
  try { if (id === MAIN) sessionStorage.removeItem(KEY); else sessionStorage.setItem(KEY, JSON.stringify(id)); return true; } catch (e) { return false; }
}
export const isWarehouse = (id = HERE) => (branchOf(loadOrg(), id) || {}).kind === 'Warehouse';
export const hereName = () => placeName(HERE);
export const placeKey = (key, id = HERE) => (id === MAIN ? key : `${key}@${id}`);
// The places a person works in: the owner every active place, anyone else the places the team has given them.
export function placesFor(member) {
  const all = activeBranches(loadOrg()), mine = (member && member.locations) || [];
  return mine.includes('All locations') ? all : all.filter(b => mine.includes(b.name));
}

// One saved store, kept per place. make: the main branch's first data. shared: the parts the whole business has one copy of (they live with the main
// branch), with seqs: the counters that number them. store: which data this is, for what another place opens with (place-seed.js).
export function placeStore(key, {store, make: plain, shared = [], seqs = []}) {
  // The pharmacy workspace renames the sample (components/workspace.js), once, after the place's own lines are made.
  const make = () => skin(plain());
  const main = () => { let m = get(key); if (!m) { m = make(); put(key, m); } return m; };
  const join = own => {
    if (!shared.length && !seqs.length) return own;
    const m = main();
    for (const f of shared) own[f] = m[f];
    for (const s of seqs) own.seq[s] = Math.max(own.seq[s] || 0, m.seq[s] || 0);
    return own;
  };
  const first = id => skin(localData(plain(), store, id, placeName(id), isWarehouse(id)));
  return {
    read() { const v = get(placeKey(key)); return v && HERE !== MAIN ? join(v) : v; },
    seed() { return HERE === MAIN ? make() : join(first(HERE)); },
    // Another place's data as it stands, without changing which place the page works in.
    peekAt(id) { return get(placeKey(key, id)) || (id === MAIN ? make() : first(id)); },
    write(v) {
      put(placeKey(key), v);
      if (HERE === MAIN || (!shared.length && !seqs.length)) return;
      const m = main();
      for (const f of shared) m[f] = v[f];
      for (const s of seqs) m.seq[s] = v.seq[s];
      put(key, m);
    },
  };
}
