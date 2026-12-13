// Profile (flow 70, states s70.profile and s70.profile-guest). Signed in: the example customer, rows to the groups, the addresses and the payment methods
// (each its own screen), and the favourites.
// Not signed in (view guest): a sign-in button.
import {mountShop, productCardHtml, rowLinkHtml} from '../../components/shop.js';
import {shopIcon} from '../../components/icons.js';
import {button, emptyBlock, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {itemByCode} from '../../components/shop-data.js';

const PROFILE = 's70.profile';
const PROFILE_GUEST = 's70.profile-guest';
const SETTINGS = 's77.settings';
const SIGNIN = 's66.signin';
const DISCOVER = 's65.discover';
const HELP = 's76.help';
const MY_GROUPS = 's71.my-groups';
const ADDRESSES = 's70.addresses';
const PAYMENTS = 's70.payments';


function signedInMain(s) {
  const c = s.copy.profile;
  // The favourites follow the heart toggles (the fav parameter, see components/shop.js), so a removed item leaves this list.
  const favourites = s.favs.map(code => itemByCode(s, code)).filter(Boolean);
  return `<div class="identity"><span class="avatar" aria-hidden="true">${esc(s.account.customer.initial)}</span>` +
    `<p class="identity-text">${esc(fill(c.signedIn, {name: s.account.customer.name}))}</p></div>` +
    // The account rows: each opens its own screen (the payment methods, the addresses and the groups no longer sit on the profile page).
    `<nav class="row-list" aria-label="${esc(c.title)}">` +
    rowLinkHtml(c.groupsRow, MY_GROUPS, 'from=profile') + rowLinkHtml(c.addressesRow, ADDRESSES) + rowLinkHtml(c.paymentsRow, PAYMENTS) + `</nav>` +
    `<section class="shop-section" aria-labelledby="fav-h"><h2 class="shop-h2" id="fav-h">${esc(c.favourites)}</h2>` +
    (favourites.length === 0
      ? emptyBlock({title: c.favouritesEmpty, text: c.favouritesEmptyText})
      : `<div class="product-list">${favourites.map(it => productCardHtml(s, it, 'profile')).join('')}</div>`) + `</section>` +
    `<div class="shop-actions">${button({label: c.discover, variant: 'primary', route: DISCOVER})}` +
    `${button({label: c.settings, variant: 'secondary', route: SETTINGS})}` +
    `${button({label: c.help, variant: 'secondary', route: HELP})}` +
    `${button({label: c.signOut, variant: 'secondary', route: PROFILE_GUEST})}</div>`;
}

function guestMain(s) {
  const c = s.copy.profile;
  return `<section class="form-card"><h2 class="card-title">${esc(c.guest)}</h2><p class="card-text">${esc(c.guestText)}</p></section>` +
    `<div class="shop-actions">${button({label: c.signIn, variant: 'primary', route: SIGNIN})}</div>`;
}

mountShop({
  defaultRoute: PROFILE,
  build: ({found, s}) => {
    const guest = !!(found && found.state.view && found.state.view.guest);
    return {tab: 'profile', heading: s.copy.profile.title, main: guest ? guestMain(s) : signedInMain(s)};
  },
});
