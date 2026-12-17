// Profile (flow 70, states s70.profile and s70.profile-guest). Signed in: the example customer, rows to the groups, the addresses and the payment methods
// (each its own screen), and the favourites.
// Not signed in (view guest): a sign-in button.
import {mountShop} from '../../components/shop.js';
import {shopIcon} from '../../components/icons.js';
import {button, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {shopLang} from '../../components/shop-lang.js';
import {notificationPrefsOf} from '../../components/shop-data.js';
import {readSaved, knownCode, statusOf} from '../../components/shop-promos.js';
import {myGroupEntries} from '../../components/shop-group.js';

const PROFILE = 's70.profile';
const PROFILE_GUEST = 's70.profile-guest';
const SETTINGS = 's77.settings';
const SIGNIN = 's66.signin';
const FAQ = 's76.faq';
const POLICIES = 's76.policies';
const NOTIFICATIONS = 's77.notifications';
const MY_GROUPS = 's71.my-groups';
const ADDRESSES = 's70.addresses';
const PAYMENTS = 's70.payments';
const PROMOS = 's70.promo-codes';
const FAVOURITES = 's70.favourites';
const CONTACT = 's76.contact';
const CHAT = 's76.chat';


// The account menu (owner, 17 Dec 2026, R56): three groups, each in its own card under a heading, every screen reachable from one row only. A row can carry a
// hint under its name that tells the state without opening it. Not signed in: My shopping goes, and so do the rows that need an account.
const hintRowHtml = (label, route, hint = '', query = '') => `<a class="group-row" href="#" data-route-to="${esc(route)}"${query ? ` data-query="${esc(query)}"` : ''}><span><span class="product-name">${esc(label)}</span>` +
  `${hint ? `<span class="product-meta">${esc(hint)}</span>` : ''}</span>${shopIcon('chevron')}</a>`;
const groupHtml = (id, title, rows) => `<section class="shop-section" aria-labelledby="${id}"><h2 class="shop-h2" id="${id}">${esc(title)}</h2><nav class="row-list" aria-label="${esc(title)}">${rows.join('')}</nav></section>`;

function menuHtml(s, signed, lang) {
  const c = s.copy.profile;
  const st = s.copy.settings;
  const prefs = notificationPrefsOf();
  const on = Object.values(prefs).filter(Boolean).length;
  const promosOn = readSaved().map(k => knownCode(s, k)).filter(k => k && statusOf(k) === 'active').length;
  const here = s.account.customer.addresses.find(a => a.text === s.address.text) || s.account.customer.addresses[0];
  const method = s.account.methods.find(m => m.default) || s.account.methods[0];
  const groups = myGroupEntries(s).length;
  const shopping = signed ? groupHtml('g-shop-h', c.grpShopping, [
    hintRowHtml(c.groupsRow, MY_GROUPS, groups ? fill(c.hintOpen, {count: groups}) : '', 'from=profile'),
    hintRowHtml(c.favouritesRow, FAVOURITES, s.favs.length ? fill(c.hintSaved, {count: s.favs.length}) : ''),
    hintRowHtml(c.promoRow, PROMOS, promosOn ? fill(c.hintActive, {count: promosOn}) : '')]) : '';
  const details = groupHtml('g-details-h', c.grpDetails, [
    ...(signed ? [hintRowHtml(c.addressesRow, ADDRESSES, here ? here.label : ''), hintRowHtml(c.paymentsRow, PAYMENTS, method ? method.label : '')] : []),
    hintRowHtml(c.langRow, SETTINGS, lang === 'ar' ? st.langArabic : st.langEnglish),
    ...(signed ? [hintRowHtml(c.notificationsRow, NOTIFICATIONS, on ? fill(c.hintOn, {count: on}) : c.hintOff)] : [])]);
  const help = groupHtml('g-help-h', c.grpHelp, [
    hintRowHtml(c.faqRow, FAQ, '', 'from=profile'), hintRowHtml(c.contactRow, CONTACT, '', 'from=profile'),
    hintRowHtml(c.chatRow, CHAT, '', 'from=profile'), hintRowHtml(c.policiesRow, POLICIES, '', 'from=profile')]);
  return shopping + details + help;
}

function signedInMain(s, lang) {
  const c = s.copy.profile;
  return `<div class="identity"><span class="avatar" aria-hidden="true">${esc(s.account.customer.initial)}</span>` +
    `<p class="identity-text">${esc(fill(c.signedIn, {name: s.account.customer.name}))}</p></div>` + menuHtml(s, true, lang) +
    `<div class="shop-actions is-quiet">${button({label: c.signOut, variant: 'secondary', route: PROFILE_GUEST})}</div>`;
}

// Not signed in: a card with what an account gives, then the sign-in button, then the rows that need no account.
function guestMain(s, lang) {
  const c = s.copy.profile;
  return `<section class="form-card"><h2 class="card-title">${esc(c.guestTitle)}</h2><p class="card-text">${esc(c.guestText2)}</p>` +
    `<ul class="choice-rules is-single">${c.guestBenefits.map(b => `<li>${shopIcon('check')}<span>${esc(b)}</span></li>`).join('')}</ul></section>` +
    `<div class="shop-actions">${button({label: c.signIn, variant: 'primary', route: SIGNIN})}</div>` + menuHtml(s, false, lang);
}

mountShop({
  defaultRoute: PROFILE,
  build: ({found, s, params}) => {
    const guest = !!(found && found.state.view && found.state.view.guest);
    return {tab: 'profile', heading: s.copy.profile.title, main: guest ? guestMain(s, shopLang(params)) : signedInMain(s, shopLang(params))};
  },
});
