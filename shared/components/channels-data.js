// Selling online (owner, 12 Dec 2026, packages 1 and 8): the delivery apps a business is connected to, what is listed on each, and where each product is
// sold. The links to the apps are simulated. The orders themselves are kept with Sales (sales-data.js, appOrders), so they hold stock like any order.
import {inPharmacy as isPharmacy} from './workspace.js';

const KEY = 'grabt.demo.channels.v1';
export const APPS = [['talabat', 'Talabat'], ['hunger', 'HungerStation'], ['jahez', 'Jahez'], ['careem', 'Careem']];
export const appName = id => (APPS.find(a => a[0] === id) || [id, id])[1];
export const APP_STATUS = {connected: ['success', 'Connected'], failed: ['danger', 'Sync failed'], paused: ['warning', 'Paused'], off: ['neutral', 'Not connected']};
export const SOLD_AS = {both: 'In store and online', store: 'In store only', online: 'Online only'};

const seed = () => ({
  apps: {
    talabat: {status: 'connected', storeId: 'TLB-2231', markup: 8, last: '18 Oct, 09:40', hidden: ['P-005'], failed: []},
    hunger: {status: 'failed', storeId: 'HS-7740', markup: 8, last: '18 Oct, 07:15', hidden: [], failed: [{product: 'P-004', why: 'The barcode is not on the app’s list.'},
      {product: 'P-006', why: 'The name is too long for the app.'}, {product: 'P-008', why: 'The app needs a product photo.'}]},
    jahez: {status: 'paused', storeId: 'JHZ-0912', markup: 0, last: '18 Oct, 09:00', hidden: [], failed: []},
    careem: {status: 'off', storeId: '', markup: 0, last: '', hidden: [], failed: []},
  },
  auto: false,
  soldAs: {'P-007': 'store', 'P-010': 'online'},
});
export function loadChannels() {
  try { const got = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (got) return got; } catch (e) { /* storage blocked */ }
  return seed();
}
export const saveChannels = c => { try { sessionStorage.setItem(KEY, JSON.stringify(c)); } catch (e) { /* storage blocked */ } return c; };

export const soldAs = (c, code) => c.soldAs[code] || 'both';
// A prescription medicine is never sent to an app, whatever was chosen for it.
export const prescription = p => isPharmacy() && /prescription/i.test(p.category || '');
export const listable = (c, p) => !prescription(p) && soldAs(c, p.code) !== 'store';
export const appPrice = (app, price) => Math.round(Number(price) * (1 + app.markup / 100) * 2) / 2;
