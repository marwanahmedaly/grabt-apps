// Address form (flow 70, state s70.address-form): add a new address, or edit one (the edit parameter names it). The name, the street and the
// area are the customer's own: nothing is filled in by us except what an edit starts from. The area is chosen from the list of areas and gives
// the address its position. Save is off until all three are valid, with the reason under it; saving puts the address in the addrs parameter,
// makes it the current one and returns to Addresses. A new address can be deleted from its own edit screen.
import {mountShop} from '../../components/shop.js';
import {shopIcon} from '../../components/icons.js';
import {button, esc, footerPrimary, notice} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {distanceKm} from '../../components/shop-distance.js';
import {setParams} from '../../components/app.js';
import {mapHtml, placeOf} from '../../components/shop-map.js';
import {AREAS, areaOf, areaKeyOfText, streetOfText, withAddress, withoutAddress, newAddressId, nameOk, streetOk, parseFix, nearestArea} from '../../components/shop-addresses.js';

const ADDRESSES = 's70.addresses';

mountShop({
  defaultRoute: 's70.address-form',
  build: ({s, view, params}) => {
    const c = s.copy.profile;
    const editId = params.has('edit') ? params.get('edit') : (view.edit || '');
    const existing = s.addresses.find(a => a.id === editId) || null;
    // Each field starts from the saved address (an edit), else empty; what the customer types is held in the parameter.
    const val = (key, fallback) => params.has(key) ? params.get(key) : (view[key] !== undefined ? view[key] : fallback);
    const name = val('an', existing ? existing.label : '');
    const street = val('as', existing ? streetOfText(existing.text) : '');
    // The phone's location (gl "lat,lng", from the Use my current location button) and why it is missing (gs: denied or unavailable).
    const fix = parseFix(params.has('gl') ? params.get('gl') : view.gl) || (existing && existing.gps ? {lat: existing.lat, lng: existing.lng} : null);
    const gs = params.has('gs') ? params.get('gs') : (view.gs || '');
    const near = fix ? nearestArea(fix) : null;
    const area = val('aa', existing ? areaKeyOfText(existing.text) : (near && near.area ? near.area.key : ''));
    const touched = params.has('an') || params.has('as') || view.an !== undefined || view.as !== undefined;
    const nameBad = touched && name.trim() !== '' && !nameOk(name);
    const streetBad = touched && street.trim() !== '' && !streetOk(street);
    const ok = nameOk(name) && streetOk(street) && !!areaOf(area);
    const field = (id, label, input, bad, msg, help) => `<div class="form-field${bad ? ' has-error' : ''}"><label for="${id}">${esc(label)}</label>${input}` +
      `<p class="${bad ? 'field-error' : 'field-help'}" id="${id}-help">${esc(bad ? msg : help)}</p></div>`;
    const text = (id, param, value, bad, auto) => `<input class="input" id="${id}" type="text" data-param="${param}" data-key="${param}" value="${esc(value)}" autocomplete="${auto}"${bad ? ' aria-invalid="true"' : ''} aria-describedby="${id}-help">`;
    const select = `<span class="select-wrap"><select class="input" id="aa" data-param="aa" data-key="aa" aria-describedby="aa-help"><option value=""${area ? '' : ' selected'}>${esc(c.addressAreaPick)}</option>` +
      AREAS.map(a => `<option value="${a.key}"${a.key === area ? ' selected' : ''}>${esc(a.name)}</option>`).join('') + `</select>${shopIcon('chevronDown')}</span>`;
    // The location block: the button, why it asks, what went wrong, and (with a position) the street map with the pin where the phone put us.
    const f5 = n => (Math.round(n * 1e5) / 1e5).toString();
    const spot = fix ? placeOf(s, fix.lat, fix.lng) : null;
    const onMap = spot && spot.x > 4 && spot.x < 96 && spot.y > 4 && spot.y < 96;
    // The prototype's "phone position" is always near stores: the areas with a store in range, as example spots.
    const spots = AREAS.filter(a => [...s.stores.values()].some(st => distanceKm(a, st) <= s.radiusKm)).map(a => `${a.lat},${a.lng}`).join(';');
    const locateBtn = button({label: c.gpsButton, variant: 'secondary', id: 'locate-btn'})
      .replace('<button ', `<button data-spots="${esc(spots)}" `).replace(/>([^<]+)<\/button>$/, `>${shopIcon('locate')}<span>$1</span></button>`);
    const gpsMsg = gs === 'denied' ? notice({title: c.gpsDeniedTitle, text: c.gpsDeniedText, tone: 'warning'})
      : gs === 'unavailable' ? notice({title: c.gpsUnavailableTitle, text: c.gpsUnavailableText, tone: 'warning'}) : '';
    const found = !fix ? '' : near && near.area
      ? `<p class="field-help" role="status">${esc(fill(c.gpsFound, {area: near.area.name}))}</p>`
      : notice({title: c.gpsOutsideTitle, text: c.gpsOutsideText, tone: 'info'});
    const pinMap = onMap ? `<div class="gps-map is-static">` + mapHtml(s, {zoom: 3, centre: spot, label: c.gpsMapLabel,
      marks: `<span class="offer-pin is-static is-selected" style="--x:${spot.x.toFixed(2)};--y:${spot.y.toFixed(2)}" aria-hidden="true"><span class="offer-pin-body">${shopIcon('home')}</span></span>`}) + `</div>` : '';
    const gps = `<section class="gps-block" aria-labelledby="gps-h"><h2 class="sr-only" id="gps-h">${esc(c.gpsTitle)}</h2>${locateBtn}` +
      (fix || gs ? '' : `<p class="field-help">${esc(c.gpsHelp)}</p>`) + gpsMsg + found + pinMap + `</section>` +
      (fix ? '' : `<p class="gps-or" aria-hidden="true">${esc(c.gpsOr)}</p>`);
    const fields = field('an', c.addressName, text('an', 'an', name, nameBad, 'nickname'), nameBad, c.addressNameShort, '') +
      field('as', c.addressStreet, text('as', 'as', street, streetBad, 'street-address'), streetBad, c.addressStreetShort, '') +
      field('aa', c.addressArea, select, false, '', c.addressAreaHelp);
    const id = existing ? existing.id : newAddressId(s.addresses);
    const raw = params.has('addrs') ? params.get('addrs') : (view.addrs || '');
    const cleared = {an: '', as: '', aa: '', edit: '', gl: '', gs: ''};
    const save = ok
      ? button({label: c.saveAddress, variant: 'primary', route: ADDRESSES, query: {...cleared, addrs: withAddress(raw, {id, label: name.trim(), street: street.trim(), area, ...(fix ? {lat: +f5(fix.lat), lng: +f5(fix.lng)} : {})}), addr: id}})
      : footerPrimary(button({label: c.saveAddress, variant: 'primary', disabled: true}), c.saveAddressReason);
    const del = existing && existing.custom
      ? button({label: c.deleteAddress, variant: 'ghost', route: ADDRESSES, query: {...cleared, addrs: withoutAddress(raw, id), addr: ''}}) : '';
    return {
      tab: null,
      back: {route: ADDRESSES, label: s.copy.shell.back, query: cleared},
      heading: existing ? c.addressFormEdit : c.addressFormNew,
      main: `<div class="form-stack">${gps}${fields}<div class="shop-actions">${save}${del}</div></div>`,
    };
  },
  // The location button. This is a prototype, so it does not ask the browser: it simulates the phone's answer after a moment, with an example position
  // near one of the listed areas (a different one each time). The refusal, failure and outside-the-areas cases are shown by their own sample states.
  afterDraw: () => {
    const b = document.getElementById('locate-btn');
    if (!b) return;
    b.addEventListener('click', () => {
      b.classList.add('is-busy'); b.disabled = true;
      setTimeout(() => {
        const spots = (b.dataset.spots || '').split(';').filter(Boolean).map(x => x.split(',').map(Number));
        const [lat, lng] = spots[Math.floor(Math.random() * spots.length)] || [24.691, 46.686];
        const near = v => Math.round((v + (Math.random() - 0.5) * 0.008) * 1e5) / 1e5;
        setParams({gl: `${near(lat)},${near(lng)}`, gs: '', aa: null});
      }, 700);
    });
  },
});
