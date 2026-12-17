// The customer's own addresses (Slides item 2, 17 Dec 2026). The three addresses in fixtures/shop-account.json are the starting ones; what the
// customer adds or edits is kept in the addrs parameter, as the favourites and the cart are: entries "id~label~street~area" joined by "|",
// each part encoded. An entry whose id is one of the starting ones replaces it (an edit); any other id is a new address (and can be deleted).
// The area is chosen from a real list of areas, and gives the address its position, so the stores in range are worked out as for any address.
import {distanceKm} from './shop-distance.js';
export const AREAS = [
  {key: 'olaya', name: 'Al Olaya', lat: 24.691, lng: 46.686},
  {key: 'malaz', name: 'Malaz', lat: 24.7179, lng: 46.7058},
  {key: 'sulaymaniyah', name: 'Al Sulaymaniyah', lat: 24.7, lng: 46.695},
  {key: 'nakheel', name: 'Al Nakheel', lat: 24.75, lng: 46.64},
  {key: 'hittin', name: 'Hittin', lat: 24.765, lng: 46.6},
  {key: 'rawdah', name: 'Al Rawdah', lat: 24.74, lng: 46.73},
  {key: 'yasmin', name: 'Al Yasmin', lat: 24.825, lng: 46.65},
  {key: 'malqa', name: 'Al Malqa', lat: 24.8, lng: 46.6},
  {key: 'diriyah', name: 'Diriyah', lat: 24.734, lng: 46.575},
  {key: 'narjis', name: 'Al Narjis', lat: 24.8707, lng: 46.8837},
];
export const areaOf = key => AREAS.find(a => a.key === key) || null;
// The area a saved address is in: its text ends with ", Area".
export const areaKeyOfText = text => { const tail = String(text).split(',').pop().trim(); const a = AREAS.find(x => x.name === tail); return a ? a.key : ''; };
export const streetOfText = text => String(text).includes(',') ? String(text).split(',').slice(0, -1).join(',').trim() : String(text);

export function parseAddrs(raw) {
  return String(raw || '').split('|').filter(Boolean).map(part => {
    const [id, label, street, area, lat, lng] = part.split('~').map(x => { try { return decodeURIComponent(x || ''); } catch (e) { return x || ''; } });
    // An address saved from the phone's location also carries its own position (lat, lng).
    return {id, label, street, area, ...(lat && lng && isFinite(+lat) && isFinite(+lng) ? {lat: +lat, lng: +lng} : {})};
  }).filter(e => e.id && areaOf(e.area));
}
export const serialiseAddrs = list => list.map(e => [e.id, e.label, e.street, e.area, ...(e.lat !== undefined ? [e.lat, e.lng] : [])].map(encodeURIComponent).join('~')).join('|');

// The starting addresses with the customer's edits and additions applied.
export function mergeAddresses(base, raw) {
  const list = base.map(a => ({...a}));
  for (const e of parseAddrs(raw)) {
    const area = areaOf(e.area);
    const next = {id: e.id, label: e.label, text: `${e.street}, ${area.name}`, lat: e.lat !== undefined ? e.lat : area.lat, lng: e.lng !== undefined ? e.lng : area.lng, custom: true, ...(e.lat !== undefined ? {gps: true} : {})};
    const at = list.findIndex(a => a.id === e.id);
    if (at >= 0) list[at] = {...list[at], ...next}; else list.push(next);
  }
  return list;
}
// The next free id for a new address.
export function newAddressId(list) {
  let n = 1; while (list.some(a => a.id === 'n' + n)) n += 1; return 'n' + n;
}
// The entries after saving an address (an edit replaces its entry, a new one is added) or deleting one.
export function withAddress(raw, entry) {
  const list = parseAddrs(raw);
  const at = list.findIndex(e => e.id === entry.id);
  if (at >= 0) list[at] = entry; else list.push(entry);
  return serialiseAddrs(list);
}
export function withoutAddress(raw, id) { return serialiseAddrs(parseAddrs(raw).filter(e => e.id !== id)); }
export const nameOk = v => String(v).trim().length >= 2;
export const streetOk = v => String(v).trim().length >= 3;

// The location the phone gave (the gl parameter, "lat,lng"), and the area nearest to it. A position more than GPS_NEAR_KM from every area is outside the
// areas we list: the address is still kept with its position, but no area is chosen for it.
export const GPS_NEAR_KM = 25;
export function parseFix(text) {
  const [lat, lng] = String(text || '').split(',').map(Number);
  return isFinite(lat) && isFinite(lng) && String(text).includes(',') ? {lat, lng} : null;
}
export function nearestArea(fix) {
  let best = null, km = Infinity;
  for (const a of AREAS) { const d = distanceKm(fix, a); if (d < km) { km = d; best = a; } }
  return {area: km <= GPS_NEAR_KM ? best : null, km};
}
