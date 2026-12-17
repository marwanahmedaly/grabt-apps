// Addresses (flow 70, state s70.addresses): the customer's addresses, each with its range line (how many stores are within reach) and a button to use it. The
// current one is marked. Using an address opens Home with it chosen (addr), which decides the stores the customer sees. Back to profile is the one primary.
import {mountShop} from '../../components/shop.js';
import {button, chip, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {distanceKm} from '../../components/shop-distance.js';

const PROFILE = 's70.profile';
const HOME = 's65.home';
const FORM = 's70.address-form';

mountShop({
  defaultRoute: 's70.addresses',
  build: ({s}) => {
    const c = s.copy.profile;
    const h = s.copy.home;
    const cards = s.addresses.map(a => {
      const stores = s.catalog.branches.filter(b => distanceKm(a, b) <= s.radiusKm).length;
      const range = stores === 0 ? fill(h.addressNone, {radius: s.radiusKm}) : stores === 1 ? fill(h.addressOne, {radius: s.radiusKm}) : fill(h.addressMany, {count: stores, radius: s.radiusKm});
      const current = a.id === s.address.id;
      return `<article class="group-card"><div class="group-card-text"><h3 class="product-name">${esc(a.label)}</h3>` +
        `<p class="product-meta">${esc(a.text)}</p><p class="product-meta">${esc(range)}</p></div>` +
        `<div class="address-actions">` + (current ? chip('success', c.currentAddress)
          : button({label: fill(c.useAddress, {label: a.label}), variant: 'secondary', route: HOME, query: {addr: a.id}})) +
        button({label: fill(c.editAddress, {label: a.label}), variant: 'ghost', route: FORM, query: {edit: a.id}}) + `</div></article>`;
    }).join('');
    return {
      tab: null,
      back: {route: PROFILE, label: s.copy.shell.back},
      heading: c.addressesTitle,
      main: `<p class="shop-intro">${esc(c.addressesText)}</p><h2 class="sr-only">${esc(c.addressesTitle)}</h2><div class="group-list">${cards}</div>` +
        `<div class="shop-actions">${button({label: c.addAddress, variant: 'primary', route: FORM, query: {edit: ''}})}</div>`,
    };
  },
});
