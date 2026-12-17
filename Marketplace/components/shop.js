// Shop pieces shared by every customer screen (flows 65 onward): the phone frame with its top bar (back and the cart) and tab bar, the
// price block, the product card, the favourite toggle, the chip link, the payment method list, and the mount that draws a screen. Screen
// text is in fixtures/shop-copy.json; every route is a state in flows-shop.json (kept apart from the retailer's flows.json). Prices come
// from shop-data.js only. The cart is the cart URL parameter, or the state's preset. The favourites are the fav URL parameter (codes joined
// by commas), or the state's preset, or the example customer's list. Every link on a shop screen carries the cart, the favourites, the
// promo code and the payment method, so they survive a tab, a chip, a card or a checkout step.
import {TAB_ART} from './shop-tab-art.js';
import {mount} from './app.js';
import {esc, chip, button, dropdown, emptyBlock, notice, skeletonCard} from './ui.js';
import {icon, shopIcon, statusIcon} from './icons.js';
import {fill} from './discount.js';
import {money} from './shop-money.js';
import {shopLang, applyLang, localiseDom} from './shop-lang.js';
import {loadShop, fireOfferOf, datesOf, daysLeftOf, TAB_ROUTES, cartLinesOf, cartText, cartWithQty, tabDotsOf, slotTextOf, scopeOf, productKeyOf, itemByCode, sourceOf, unitsOf} from './shop-data.js';
import {notificationsOf} from './shop-notifications.js';
import {distanceKm} from './shop-distance.js';
import {artSvg} from './shop-art.js';

const CART_ROUTE = 's68.cart';
const NOTIFICATIONS_ROUTE = 's75.notifications';
export const ITEM_ROUTE = 's67.item';
export const DISCOVER_ROUTE = 's65.discover';
// The address menu's state (Home with the address menu open). The shared empty state's "Change address" button opens it.
export const ADDRESS_ROUTE = 's65.home-address';

// The shared empty state of a screen with no store in range of the address. Its one primary button opens the address menu.
export function noStoresHtml(s) {
  return emptyBlock({title: s.copy.shop.noStoresTitle, text: fill(s.copy.shop.noStores, {radius: s.radiusKm}),
    action: button({label: s.copy.shop.changeAddress, variant: 'primary', route: ADDRESS_ROUTE})});
}

// The phone frame: the top bar (an optional back button, and the cart with its count), the status row, the screen (main) with the
// prototype note, an optional toast, and the tab bar. tab = the current tab key (null hides the bar). back = {route, label} adds Back.
// layout: 'list' (the bar sits above the screen), 'hero' (the bar and the status row sit on the brand band that opens the screen), or
// 'photo' (the bar floats over the picture that opens the screen). The screen then runs edge to edge (is-bleed).
// The phone's status icons (signal, Wi-Fi, battery), as the reference's status row: drawn in the text colour, sized by the status row's CSS.
function statusSignalHtml() {
  return `<span class="status-icons">` +
    `<svg class="status-signal" viewBox="0 0 18 12" fill="currentColor" aria-hidden="true"><rect x="0" y="1.5" width="3" height="3.5" rx="0.6"/><rect x="0" y="6.5" width="3" height="3.5" rx="0.6"/><rect x="5" y="1.5" width="3" height="3.5" rx="0.6"/><rect x="5" y="6.5" width="3" height="3.5" rx="0.6"/><rect x="10" y="1.5" width="3" height="3.5" rx="0.6"/><rect x="10" y="6.5" width="3" height="3.5" rx="0.6"/><g opacity="0.35"><rect x="15" y="1.5" width="3" height="3.5" rx="0.6"/><rect x="15" y="6.5" width="3" height="3.5" rx="0.6"/></g></svg>` +
    `<svg class="status-wifi" viewBox="0 0 17 12" aria-hidden="true"><path d="M0.663 4.856A11.1 11.1 0 0 1 12.463 4.856" fill="none" stroke="currentColor" stroke-width="2.428" stroke-linecap="round"/><path d="M3.016 7.856A5.789 5.789 0 0 1 10.11 7.856" fill="none" stroke="currentColor" stroke-width="2.428" stroke-linecap="round"/><circle cx="6.563" cy="10.4" r="1.763" fill="currentColor"/></svg>` +
    `<svg class="status-battery" viewBox="0 0 27 13" aria-hidden="true"><rect x="0.75" y="0.75" width="22.5" height="11.5" rx="3.5" fill="none" stroke="currentColor" stroke-width="1.5"/><rect x="2.5" y="2.5" width="5" height="8" rx="2" style="fill:var(--color-yellow)"/><path d="M24.5 4.5v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>` +
    `</span>`;
}

// The bell (Notifications, with a dot and its count in the name while something is unread) and the cart button (the count on it): the top row's two
// buttons. Home and the Map, which have no title row, draw them in their own header (topActions).
export function bellButtonHtml(copy, {tab = null, bellNew = 0, bellQuery = ''}) {
  return `<button class="icon-btn bell-btn${bellNew > 0 ? ' has-new' : ''}" type="button" data-route-to="${esc(NOTIFICATIONS_ROUTE)}"${tab || bellQuery ? ` data-query="${esc([tab ? 'from=' + tab : '', bellQuery].filter(Boolean).join('&'))}"` : ''} aria-label="${esc(bellNew > 0 ? fill(copy.shell.openNotificationsNew, {count: bellNew}) : copy.shell.openNotifications)}">${shopIcon('bell')}</button>`;
}
export function cartButtonHtml(copy, {cartCount = 0, cartQuery = ''}) {
  const label = cartCount === 0 ? copy.cart.cartNone : cartCount === 1 ? copy.cart.cartOne : fill(copy.cart.cartMany, {count: cartCount});
  return `<button class="icon-btn cart-btn" type="button" data-route-to="${esc(CART_ROUTE)}"${cartQuery ? ` data-query="${esc(cartQuery)}"` : ''} aria-label="${esc(label)}">` +
    `${shopIcon('bag')}${cartCount > 0 ? `<span class="cart-count" aria-hidden="true">${cartCount}</span>` : ''}</button>`;
}

// topTitle (the store page): the item name in the top bar, shown once the picture has scrolled away. topExtra: html for one more round
// button in the top bar (the store page's search).
// top = false leaves out the top bar (the back, the title and the cart row): Groceries puts its own top row in the screen, as the reference does.
// heading (a list screen's title, plain text) sits in the top bar, on the left after the back button, with the notifications button and the cart
// on the right (15 Nov 2026). The notifications button shows with a heading, whether or not the screen has the cart (the cart screen has no cart
// button, 15 Nov 2026); bell false hides it (the notifications screen itself). cartQuery is the cart button's query: where the cart was opened from.
// Its tab, when it has one, goes to the notifications screen as from, so that screen's Back returns to the tab.
export function shopFrame({copy, tab = null, back = null, heading = '', bell = true, bellNew = 0, bellQuery = '', main, cartCount = 0, cart = true, cartQuery = '', top = true, toast = '', toastAction = null, layout = 'list', topTitle = '', topExtra = '', tabDots = {}, statusOver = false, mainClass = '', overlay = ''}) {
  const titled = heading !== '';
  const backHtml = back
    ? `<button class="icon-btn" type="button" data-nav="back" data-route-to="${esc(back.route)}"${back.query ? ` data-query="${esc(new URLSearchParams(back.query).toString())}"` : ''} aria-label="${esc(back.label)}">${shopIcon('back')}</button>`
    : titled ? '' : '<span class="top-spacer" aria-hidden="true"></span>';
  const titleHtml = titled ? `<h1 class="shop-title top-heading">${esc(heading)}</h1>`
    : topTitle ? `<div class="top-title">${topTitle}</div>` : '<span class="top-spacer" aria-hidden="true"></span>';
  const bellHtml = titled && bell && !back ? bellButtonHtml(copy, {tab, bellNew, bellQuery}) : '';
  const cartHtml = cartButtonHtml(copy, {cartCount, cartQuery});
  const toastHtml = toast
    ? `<p class="shop-toast" role="status"><span class="shop-toast-icon">${statusIcon('success')}</span><span>${esc(toast)}</span>${toastAction ? `<button class="shop-toast-action" type="button" data-set="${esc(toastAction.set)}">${esc(toastAction.label)}</button>` : ''}</p>`
    : '';
  const bleed = layout === 'list' ? '' : ' is-bleed';
  // statusOver (the store page): the status row floats over the picture, which runs to the top of the phone, as the reference.
  return `<div class="device is-${esc(layout)}${statusOver ? ' is-status-over' : ''}"><div class="device-screen">` +
    `<div class="status-bar" aria-hidden="true"><span class="status-time">${esc(copy.shell.statusTime)}</span>${statusSignalHtml()}</div>` +
    (top ? `<header class="shop-top${titled ? ' is-titled' : ''}">${backHtml}${titleHtml}${topExtra}${bellHtml}${cart ? cartHtml : ''}</header>` : '') +
    `<main class="shop-main${bleed}${mainClass ? ` ${esc(mainClass)}` : ''}" id="shop-main">${main}</main>` +
    (tab ? tabBarHtml(copy, tab, tabDots) : '') +
    `</div>${overlay}${toastHtml}</div>`;
}

// The five tabs. Each tab is a link to its state; the current one is marked with aria-current. tabDots maps a tab key to the dot's text
// (see tabDotsOf): the green dot is drawn beside the icon, and its text is read after the tab's name.
// The tab icons drawn in the muted grey (the reference's Orders icon).
const MUTED_TAB_ICONS = [];
function tabBarHtml(copy, current, tabDots = {}) {
  const items = [['home', copy.shell.tabHome], ['discover', copy.shell.tabDiscover], ['map', copy.shell.tabMap], ['orders', copy.shell.tabOrders], ['profile', copy.shell.tabProfile]];
  return `<nav class="tabbar" aria-label="Shop">` + items.map(([key, label]) => {
    const on = key === current;
    const dot = tabDots[key];
    return `<a class="tab-item${on ? ' is-current' : ''}" href="#" data-route-to="${esc(TAB_ROUTES[key])}"${on ? ' aria-current="page"' : ''}>` +
      `<span class="tab-icon${MUTED_TAB_ICONS.includes(key) ? ' is-muted' : ''}">${TAB_ART[key]}</span>` +
      `<span>${esc(label)}</span>${dot ? `<span class="sr-only">, ${esc(dot)}</span>` : ''}</a>`;
  }).join('') + `</nav>`;
}

// Adds each carried value to every link on the screen that does not already carry it. A value that is null is not added. An empty
// value is not added, except the favourites: an empty fav means "no favourites", and the next screen has to know that. The cart holds the
// offers of any stores in range, so every link carries it; the address (addr) and the store modes (modes) are carried too.
function carryParams(root, values) {
  root.querySelectorAll('[data-route-to]').forEach(el => {
    const query = new URLSearchParams(el.dataset.query || '');
    for (const [key, value] of Object.entries(values)) {
      if (value === null || value === undefined || (value === '' && key !== 'fav')) continue;
      if (!query.has(key)) query.set(key, value);
    }
    el.dataset.query = query.toString();
  });
}

// The favourites: the fav URL parameter (item codes joined by commas; empty for none), else the state's preset, else the example
// customer's list. A code that is not in the catalogue is dropped.
export function favouritesFor(s, params, view) {
  const raw = params.has('fav') ? params.get('fav') : (view.fav !== undefined ? view.fav : s.account.favourites.join(','));
  return raw.split(',').filter(code => s.items.some(it => it.code === code));
}


// Where the cart was opened from (the cart button's query): the screen's route and its own query, as opener and openerq, so the cart's Back returns there.
// The cart and checkout screens set none (a Back never returns into checkout), and the carried values and the one-off ones (the toast, the sheet, the
// state) are left out: the carried values come back on every link, and a toast or an open sheet is not part of the screen to return to.
const NO_OPENER = /^s6[89]\./;
const OPENER_LEFT_OUT = ['state', 'added', 'removed', 'notice', 'sheet', 'cart', 'promo', 'method', 'modes', 'store', 'window', 'how', 'mode', 'addr', 'addrs', 'address', 'phone', 'slot', 'fav', 'sfav', 'opener', 'openerq'];
export function openerQuery(route, params, {none = NO_OPENER} = {}) {
  if (none.test(route)) return '';
  const own = new URLSearchParams([...params].filter(([key]) => !OPENER_LEFT_OUT.includes(key)));
  return new URLSearchParams({opener: route, openerq: own.toString()}).toString();
}

// Draws a customer screen into #app. build({route, found, params, s, lines, view}) returns the frame's parts: {tab, back, main}. s carries
// the cart (s.lines) and the favourites (s.favs) for the screen's cards and buttons. lines = the cart (from the cart URL parameter, or the
// state's preset). A toast names the item added (added=CODE, or the preset), or gives a notice (notice=KEY, with id=...) from copy.notices.
// The page is ready once the frame is drawn (a named state, not a timer).
// beforeLoad(params), when given, runs on every draw before the shop loads. A screen that writes from its URL (a vote) uses it: an in-app
// link draws the same page again without running its module again, so a write at the top of the module would not happen.
// A named scroll state. The element with this id (view.scroll on a state) has its box top placed at a height from the device's top: the token
// named by view.reveal (in tokens.css, --shop-section-reveal by default) is that height, so the frame reads as the video's scrolled frame. With
// tabs (the store's sticky tab row's selector), the element's top sits just under the pinned row instead (the video's 31 s). The position is the
// one a reader reaches by scrolling: only the scroll offset changes, and it is set after the draw, not on a timer. With under (a pinned row's
// selector, the Discover chip row), the element's top sits --space-24 under that row's pinned bottom, so the gap holds when the top row above it
// changes height; the token is then not used.
export function revealScroll(id, {token = 'shop-section-reveal', tabs = '', under = ''} = {}) {
  // The fonts load after the draw, and their line heights move the content above the element, so the offset is set once they are in (the
  // document's own readiness, not a timer). The element and the screen are read again then, in case the screen was drawn again meanwhile.
  document.fonts.ready.then(() => {
    placeScroll(id, token, tabs, under);
    // A second pass on the next frame, when the first frame has settled the layout the first pass read (the hero, the sticky steps).
    requestAnimationFrame(() => placeScroll(id, token, tabs, under));
  });
}

function placeScroll(id, token, tabs, under) {
  const el = id && document.getElementById(id);
  const main = document.getElementById('shop-main');
  const device = document.querySelector('.device');
  if (!el || !main || !device) return;
  const row = tabs ? document.querySelector(tabs) : null;
  const pinned = under ? document.querySelector(under) : null;
  const rootStyle = getComputedStyle(document.documentElement);
  const target = () => pinned
    ? main.getBoundingClientRect().top + parseFloat(getComputedStyle(pinned).top) + pinned.offsetHeight + (parseFloat(rootStyle.getPropertyValue('--space-24')) || 0)
    : row
      ? main.getBoundingClientRect().top + parseFloat(getComputedStyle(row).top) + row.offsetHeight + (parseFloat(rootStyle.getPropertyValue('--shop-reveal-tabs-shift')) || 0)
      : device.getBoundingClientRect().top + (parseFloat(rootStyle.getPropertyValue(`--${token}`)) || 0);
  // The scroll-linked steps (the store's hero shrinks with the scroll, and the sticky and compact states change the layout above the element)
  // move the element by more than the scroll itself, so the offset is found by bisection: each try runs those steps for its offset and reads the
  // element's top. The top falls as the offset grows, so the offset where it meets the target is the one a reader's scroll reaches.
  const gap = s => {
    main.scrollTop = s;
    // The scroll event runs the scroll-linked steps (the document listeners above) at once, as a reader's scroll does.
    main.dispatchEvent(new Event('scroll', {bubbles: true}));
    return el.getBoundingClientRect().top - target();
  };
  let lo = 0;
  let hi = Math.max(0, main.scrollHeight - main.clientHeight);
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    if (gap(mid) > 0) lo = mid;
    else hi = mid;
  }
  gap((lo + hi) / 2);
}

export function mountShop({defaultRoute, build, beforeLoad = null, afterDraw = null}) {
  return mount({defaultRoute, flows: 'flows-shop.json', render: ({route, found, params}) => {
    if (beforeLoad) beforeLoad(params);
    applyLang(shopLang(params));
    return loadShop(params, (found && found.state.view) || {}).then(loaded => {
    const view = (found && found.state.view) || {};
    // The cart's lines are the offers of the stores in range; the lines of other stores are dropped and counted (the address has changed).
    const cart = cartLinesOf(loaded, params.has('cart') ? params.get('cart') : (view.cart || ''));
    const lines = cart.lines;
    const favs = favouritesFor(loaded, params, view);
    const s = {...loaded, lines, favs, removedOutOfRange: cart.removed};
    const addedCode = params.get('added') || view.added || '';
    const added = sourceOf(s, addedCode);
    // A line removed from the cart can be put back (R13, 17 Dec 2026: Remove sits next to the stepper, so a slip needs a way back): removed=CODE:QTY shows a toast with Undo.
    const [removedCode, removedQty] = (params.get('removed') || '').split(':');
    const removedItem = removedCode ? sourceOf(s, removedCode) : null;
    const undoAction = removedItem ? {label: s.copy.cart.undo, set: 'cart=' + cartWithQty(lines, removedCode, Number(removedQty) || 1) + '&removed='} : null;
    const noticeKey = params.get('notice') || view.notice || '';
    const noticeText = noticeKey && s.copy.notices[noticeKey]
      ? fill(s.copy.notices[noticeKey], {id: params.get('id') || view.id || ''})
      : (cart.removed > 0 ? (cart.removed === 1 ? s.copy.shop.removedOutOfRangeOne : fill(s.copy.shop.removedOutOfRange, {count: cart.removed})) : '');
    // A focused flow (sign-in, checkout and its result screens) has no bell and no bag: the title and Back only.
    const tabOf = route.startsWith('s80.') ? 'map' : 'home';
    const topActions = `<div class="top-actions">${bellButtonHtml(s.copy, {tab: tabOf, bellNew: notificationsOf(s).filter(n => n.unread).length, bellQuery: openerQuery(route, params, {none: /^s69\./})})}` +
      `${cartButtonHtml(s.copy, {cartCount: lines.reduce((n, l) => n + l.qty, 0), cartQuery: openerQuery(route, params)})}</div>`;
    const parts = {...build({route, found, params, s, lines, view, topActions}), ...(/^s(66|69)\./.test(route) ? {cart: false, bell: false} : {})};
    const app = document.getElementById('app');
    const draw = () => {
      // The device keeps its element across draws: the view transition names that element (shop.css), and a new one would end a transition
      // in progress. Its class and content are replaced instead, as the static placeholder in the page is replaced on the first draw.
      const fresh = document.createElement('div');
      fresh.innerHTML = shopFrame({
        copy: s.copy,
        cartCount: lines.reduce((n, l) => n + l.qty, 0),
        cartQuery: openerQuery(route, params),
        // The bell's Notifications return to the screen it was opened from, the cart included (the checkout has no bell).
        bellQuery: openerQuery(route, params, {none: /^s69\./}),
        bellNew: notificationsOf(s).filter(n => n.unread).length,
        toast: removedItem ? fill(s.copy.cart.removedToast, {item: removedItem.product}) : added ? fill(s.copy.cart.added, {item: added.product}) : noticeText,
        toastAction: undoAction,
        tabDots: tabDotsOf(s),
        ...parts,
      });
      const next = fresh.firstElementChild;
      const device = app.querySelector('.device');
      if (device) {
        device.className = next.className;
        device.removeAttribute('style');
        device.removeAttribute('aria-hidden');
        device.replaceChildren(...next.childNodes);
      } else {
        app.replaceChildren(next);
      }
      // Reviews return to the screen the rating was on.
      const opener = openerQuery(route, params, {none: /^$/});
      app.querySelectorAll(`[data-route-to="${REVIEWS_ROUTE}"]`).forEach(el => { el.dataset.query += '&' + opener; });
      carryParams(app, {
        cart: cartText(lines),
        fav: params.has('fav') || view.fav !== undefined ? favs.join(',') : null,
        promo: params.get('promo') || view.promo || '',
        method: params.get('method') || view.method || '',
        group: params.get('group') || view.group || '',
        buyers: params.get('buyers') || view.buyers || '',
        sfav: params.get('sfav') || view.sfav || '',
        branch: params.get('branch') || view.branch || '',
        mode: params.get('mode') || view.mode || '',
        modes: params.get('modes') || view.modes || '',
        store: params.get('store') || view.store || '',
        window: params.get('window') || view.window || '',
        how: params.get('how') || view.how || '',
        addr: params.has('addr') ? params.get('addr') : (view.addr || ''),
        address: params.has('address') ? params.get('address') : (view.address || ''),
        addrs: params.has('addrs') ? params.get('addrs') : (view.addrs || ''),
        phone: params.get('phone') || view.phone || '',
        opener: params.get('opener') || '',
        openerq: params.get('openerq') || '',
      });

      stickyStep();
      sheetStep(app);
      // The pictures a screen marks data-await (the offers map's street picture) decode before the screen is ready, so a page is never
      // checked or shown with a picture still loading.
      const awaiting = [...app.querySelectorAll('img[data-await]')];
      if (awaiting.length) Promise.all(awaiting.map(img => img.decode().catch(() => {}))).then(() => { document.body.dataset.ready = 'true'; });
      else document.body.dataset.ready = 'true';
    };
    draw();
    // A screen's own position after the draw (a named scroll state, such as the store's section), set from the view, not a timer.
    localiseDom(document.getElementById('app'), shopLang(params));
    if (afterDraw) afterDraw({params, view});
    });
  }});
}

// The saved branches: the codes in the sfav parameter (comma-separated; empty for none), else the state's own "saved" for the active branch.
export function savedCodesOf(params, view, activeCode) {
  if (params.has('sfav')) return params.get('sfav').split(',').filter(Boolean);
  return view.saved === true ? [activeCode] : [];
}

// The same list with one code toggled: added when it is not in the list, removed when it is.
export const toggledCodes = (codes, code) =>
  (codes.includes(code) ? codes.filter(c => c !== code) : [...codes, code]).join(',');

// The network views that every list screen shares: loading (a status line and placeholder cards), offline (a warning above the list) and
// error (a card with Try again). The state's view (net) decides which one shows; nothing waits on a timer. The text is in copy.net
// (offline, error, retry); the loading line is the screen's own words, passed in (text).
export function netLoadingHtml(text) {
  return `<p class="shop-status" role="status" aria-busy="true">${esc(text)}</p>` + skeletonListHtml(3);
}
// A list that is loading, in the shape of the cards it will show: each a chip, a title line and a meta line (not one empty card).
export function skeletonListHtml(count = 3) {
  const card = '<div class="skeleton-item"><span class="skeleton is-chip"></span><span class="skeleton is-title"></span><span class="skeleton is-meta"></span></div>';
  return `<div class="skeleton-list" aria-hidden="true">${Array(count).fill(card).join('')}</div>`;
}
// The shell body of a screen's loading state: the same grey picture the page shows before its script draws it (components/shop-shell.js).
export function shellMainHtml(kind) {
  return window.grabtShell[kind]();
}

// The address in the pill, as the reference's: an address longer than 23 characters keeps its first 2 and its last 18 with "..." between
// (the reference's "Av...Fuerzas Armadas, 1"); a shorter one shows whole.
export function pillAddressOf(address) {
  const head = 2, tail = 18;
  return address.length <= head + tail + 3 ? address : `${address.slice(0, head)}...${address.slice(-tail)}`;
}

// The nearest store in range of an address (its code), or '' when none is in range. The store is kept when it is still in range.
export function storeForAddress(s, address) {
  const kept = s.stores.get(s.branchCode);
  if (kept && distanceKm(address, kept) <= s.radiusKm) return kept.code;
  const near = s.branches
    .map(b => ({b, km: distanceKm(address, b)}))
    .filter(x => x.km <= s.radiusKm)
    .sort((a, b) => a.km - b.km)[0];
  return near ? near.b.code : '';
}

// The address pill on Home: the delivery address, with the example addresses under it (the selected one is marked). Choosing one sets addr;
// the store is kept when it is in range of the new address, else the nearest store in range is chosen, else none (branch is cleared).
// The pill's text: the address's name and its area ("Home · Al Olaya"), not the street cut in the middle. An address with no area keeps its own text.
function pillTextOf(a) {
  const area = a.text.includes(',') ? a.text.split(',').pop().trim() : '';
  return area ? `${a.label} · ${area}` : (a.label.length <= 14 ? a.label : pillAddressOf(a.text));
}

export function addressMenuHtml(s, {open = false} = {}) {
  const items = s.addresses.map(a => {
    const current = a.id === s.address.id;
    const target = storeForAddress(s, a);
    // How many stores are in range of this address: it says what choosing it gives.
    const stores = s.catalog.branches.filter(b => distanceKm(a, b) <= s.radiusKm).length;
    const range = stores === 0 ? fill(s.copy.home.addressNone, {radius: s.radiusKm}) : stores === 1 ? fill(s.copy.home.addressOne, {radius: s.radiusKm}) : fill(s.copy.home.addressMany, {count: stores, radius: s.radiusKm});
    return `<a class="menu-item" href="#" data-set="addr=${esc(a.id)}&branch=${esc(target)}"${current ? ' aria-current="true"' : ''}>` +
      `<span class="menu-item-label">${esc(a.label)}</span><span class="menu-item-text">${esc(a.text)}</span><span class="menu-item-text">${esc(range)}</span></a>`;
  }).join('');
  const actions = `<a class="menu-item is-action" href="#" data-route-to="s70.address-form">${shopIcon('plus')}<span class="menu-item-label">${esc(s.copy.profile.addAddress)}</span></a>` +
    `<a class="menu-item is-action" href="#" data-route-to="s70.addresses">${shopIcon('pin')}<span class="menu-item-label">${esc(s.copy.profile.editAddresses)}</span></a>`;
  return disclosureHtml({
    className: 'address-menu', summaryClass: 'address-trigger', label: `${s.copy.home.addressLabel}, ${s.address.text}`,
    summary: `${shopIcon('home')}<span>${esc(pillTextOf(s.address))}</span>${shopIcon('chevron')}`,
    items: items + actions,
    open,
  });
}

export function netOfflineHtml(copy) {
  return notice({title: copy.offlineTitle, text: copy.offlineText, tone: 'warning'});
}
export function netErrorHtml(copy, retryRoute) {
  return emptyBlock({title: copy.errorTitle, text: copy.errorText,
    action: `<div class="shop-actions">${button({label: copy.retry, variant: 'primary', route: retryRoute})}</div>`});
}

// The before and after price: the price now, the original price struck out, the percentage off and the saving in money.
// The discount tag (the rate off), shared by the price block and a card's photo.
// The time left on an item as a chip ("3 days left", "Ends today"), for the last week of its use-by date; before that the plain use-by date. Urgency is the
// reason to buy now, so it sits beside the price on every card and on the item page.
export function expiryChipHtml(copy, s, expires) {
  const days = daysLeftOf(s, expires);
  if (days === null) return '';
  // A calm date for every item: no countdown, no chip and no colour (an item on its use-by date is never offered).
  return `<span class="expiry-text">${esc(fill(copy.card.expires, {date: expires}))}</span>`;
}

export function discountTagHtml(copy, item) {
  return `<span class="price-tag">${esc(fill(copy.price.tag, {rate: item.rate}))}</span>`;
}

// tag false leaves the red tag out (a basket has none); tagText replaces its words (a cart line with a promo code names the code).
// card: the product card's one line (the price and the struck price, no "Now" label and no saving line: the tag on the photo says it).
export function priceBlockHtml(copy, item, {large = false, tagOnPhoto = false, tagOnly = false, tag = true, tagText = '', card = false} = {}) {
  // A product with no reduction (rate 0) shows its price only: no struck price, no tag and no saving line.
  const reduced = item.rate > 0;
  const tagHtml = tag ? `<span class="price-tag">${esc(tagText || fill(copy.price.tag, {rate: item.rate}))}</span>` : '';
  return `<div class="price-block">` +
    `<p class="price-row"><span class="price-now${large ? ' is-large' : ''}"><span class="price-label${tagOnly || card ? ' sr-only' : ''}">${esc(copy.price.now)}</span>${esc(money(item.price))}</span>` +
    (reduced ? ` <s class="price-was"><span class="sr-only">${esc(copy.price.before)} </span>${esc(money(item.original))}</s>` : '') + '</p>' +
    // tagOnly (the store page's cards): the tag under the price, and no saving line, as the reference.
    (card ? '' : reduced ? (tagOnly ? `<p class="price-save">${tagHtml}</p>` :
    // The reduction is said once (R2, 17 Dec 2026): the red tag when it sits under the price, the saving amount when the tag is on the photo or left out.
    `<p class="price-save">${tagOnPhoto || !tagHtml ? `<span class="price-saved">${esc(fill(copy.price.save, {amount: money(item.saving)}))}</span>` : tagHtml}</p>`) : '') +
    (item.lowest30 && item.lowest30 !== item.original ? `<p class="product-meta price-30">${esc(fill(copy.card.lowest30, {price: money(item.lowest30)}))}</p>` : '') +
    `</div>`;
}

// The price in the bar at the foot of a product or basket screen: the price now and what it saves, in one block (the page's own price block is
// longer, with the tag and the lowest price). A product with no reduction shows its price only.
export function priceBarHtml(copy, item, {label = copy.price.now} = {}) {
  // The bar holds the price to pay only: the old price and the saving are written once, above.
  return `<div class="price-block is-bar"><p class="price-row"><span class="price-now"><span class="price-label">${esc(label)}</span>${esc(money(item.price))}</span></p></div>`;
}

// The foot of a product or basket screen: the reason the button is off (above the bar, when it is), then the bar with the price on the left and
// the one primary button on the right. The bar sticks to the bottom of the screen (shop.css, .buy-foot).
export function buyFootHtml({priceHtml, buttonHtml, reason = ''}) {
  return `<div class="shop-actions buy-foot">${reason ? `<p class="field-help">${esc(reason)}</p>` : ''}` +
    `<div class="buy-bar-row">${priceHtml}${buttonHtml}</div></div>`;
}

// The pickup hours of the whole branch: from the first window's start to the last window's end. The windows are the example data's (the
// label is "Morning · 08:00–11:00"), so the span is worked out, not written in.
export function pickupHours(s) {
  const hours = s.windows.map(w => String(w.label).split(' · ')[1]).filter(Boolean);
  if (hours.length === 0) return '';
  const starts = hours.map(h => h.split('–')[0]).sort();
  const ends = hours.map(h => h.split('–')[1]).sort();
  return `${starts[0]}–${ends[ends.length - 1]}`;
}

// The link query that opens an item from a screen (the code, and the screen it came from, for Back and Add to cart).
const itemQuery = (item, from) => new URLSearchParams({code: item.code, from}).toString();

// A horizontal pick-up tile: the picture, the name, the price now with the original struck out, and the discount tag.
// The fee line of a tile or a card. Pickup: the walking mark and Free. Delivery: the fee in SAR, or the bag mark and Free on the first order.
export function feeLineHtml(s) {
  if (s.mode !== 'delivery') return `<span class="fee-free">${shopIcon('walk')}<span>${esc(s.copy.store.free)}</span></span>`;
  if (s.deliveryFee > 0) return `<span>${esc(money(s.deliveryFee))}</span>`;
  return `<span class="fee-free">${shopIcon('bag')}<span>${esc(s.copy.store.free)}</span></span>`;
}

// The Pickup and Delivery choice, shared by the branch page and the item page. The current mode is on (aria-current); the other is a button
// that sets the mode parameter on this screen. Delivery is disabled where the branch does not offer it, with the reason under the choice.
// The line under the choice names where the order comes from: the branch's delivery, or its pickup.
// The mode choice: the segmented control (the item page), or with variant 'boxes' two boxes, each with the mode's mark (the bike or the walk) and its
// name, as the reference's store page has them. Both variants are the same buttons and states.
export function modeGroupHtml(s, {variant = 'segmented'} = {}) {
  const i = s.copy.item;
  const offered = s.branchDelivery.offered;
  const boxes = variant === 'boxes';
  const label = (name, text) => (boxes ? `${shopIcon(name)}<span>${esc(text)}</span>` : esc(text));
  const pickupSeg = s.mode === 'pickup'
    ? `<span class="seg is-on" aria-current="true">${label('walk', i.modePickup)}</span>`
    : `<button class="seg" type="button" data-set="mode=pickup">${label('walk', i.modePickup)}</button>`;
  const deliverySeg = !offered
    ? `<button class="seg" type="button" disabled aria-describedby="delivery-help">${label('bike', i.modeDelivery)}</button>`
    : s.mode === 'delivery'
      ? `<span class="seg is-on" aria-current="true">${label('bike', i.modeDelivery)}</span>`
      : `<button class="seg" type="button" data-set="mode=delivery">${label('bike', i.modeDelivery)}</button>`;
  const line = s.mode === 'delivery' ? fill(s.copy.store.deliveredFrom, {branch: s.branch}) : fill(s.copy.home.pickupAt, {branch: s.branch});
  return `<div class="mode-group"><div class="segmented${boxes ? ' is-boxes' : ''}" role="group" aria-label="${esc(i.modeLabel)}">` +
    (boxes ? deliverySeg + pickupSeg : pickupSeg + deliverySeg) + `</div>` +
    (offered ? '' : `<p class="field-help" id="delivery-help">${esc(i.deliveryOff)}</p>`) +
    (boxes ? '' : `<p class="product-meta">${esc(line)}</p>`) + '</div>';
}

// What the store offers, as read-only labels (the item and basket pages): Pickup (its window, and Free) and Delivery (its time and fee, or that the
// branch does not offer it). The customer chooses pickup or delivery at checkout (step one), so nothing here is a control. The delivery fee is the
// store's, free on a first order.
export function fulfilmentHtml(s, {pickup}) {
  const i = s.copy.item;
  const d = s.branchDelivery;
  const fee = s.firstOrder ? s.copy.cart.deliveryFree : money(d.fee);
  const row = (icon, name, text, off = false) => `<li class="fulfil-row${off ? ' is-off' : ''}"><span class="fulfil-mark">${shopIcon(icon)}</span>` +
    `<div><p class="fulfil-name">${esc(name)}</p><p class="product-meta">${esc(text)}</p></div></li>`;
  return `<section class="fulfil" aria-label="${esc(i.modeLabel)}"><ul class="fulfil-list">` +
    row('walk', i.modePickup, `${pickup} · ${s.copy.store.free}`) +
    (d.offered ? row('bike', i.modeDelivery, `${d.minutes} · ${fee}`) : row('bike', i.modeDelivery, i.deliveryOff, true)) +
    `</ul></section>`;
}

// The delivery time cell of the info row (the branch page and the item page): the time the branch's delivery takes (the example value).
export function deliveryTimeCellHtml(s) {
  return `<div class="info-cell"><p class="info-label">${esc(s.copy.store.deliveryTimes)}</p>` +
    `<p class="info-value">${esc(s.branchDelivery.minutes)}</p></div>`;
}

// The delivery fee's value, shared by the branch page's fact and the item page's cell: the fee in money, or the fee struck out with the red Free
// tag under it when it is waived (the first order; the reference's stacked fact).
export function deliveryFeeValueHtml(s) {
  const c = s.copy.store;
  return s.deliveryFee > 0
    ? esc(money(s.deliveryFee))
    : `<span class="fee-stack"><s>${esc(money(s.branchDelivery.fee))}</s><span class="brand-free is-small">${esc(c.free)}</span></span>`;
}

// The delivery fee cell of the info row (the item page): the fee in money, or the fee struck out and Free when it is waived (the first order).
export function deliveryFeeCellHtml(s) {
  const c = s.copy.store;
  return `<div class="info-cell"><p class="info-label">${esc(c.deliveryFee)}</p><p class="info-value">${deliveryFeeValueHtml(s)}</p></div>`;
}

// The pickup fee cell of the info row (the branch page and the item page): the walking mark and Free, as the cards show it.
export function pickupFeeCellHtml(s) {
  return `<div class="info-cell"><p class="info-label">${esc(s.copy.item.feeLabel)}</p>` +
    `<p class="info-value fee-free">${shopIcon('walk')}<span>${esc(s.copy.store.free)}</span></p></div>`;
}

// A rating is a button that opens its reviews (flow 82). of = item, basket or market. It sits beside a card's link, never inside it, so a card with
// a rating is wrapped (ratedHtml).
export const REVIEWS_ROUTE = 's82.reviews';
export function ratingLinkHtml(copy, of, id, inner) {
  return `<button class="rating-link" type="button" data-route-to="${REVIEWS_ROUTE}" data-query="${esc(new URLSearchParams({of, id}).toString())}">` +
    `${inner}<span class="sr-only">. ${esc(copy.reviews.open)}</span>${shopIcon('chevron')}</button>`;
}
export const ratedHtml = (kind, card, button) => (button ? `<div class="rated is-${kind}">${card}${button}</div>` : card);

// A pick tile: an offer's photo, name, prices and tag, as a link to the item (the times are on the item's page).
// section: the shelf's name, said to screen readers after the item's name, so the same item on two shelves of one page has two names (23 Nov 2026).
export const shelfNameHtml = section => (section ? `<span class="sr-only">, ${esc(section)}</span>` : '');
export function tileHtml(s, item, from, section = '') {
  return ratedHtml('pick', `<a class="pick-tile" href="#" data-route-to="${esc(ITEM_ROUTE)}" data-query="${esc(itemQuery(item, from))}">` +
    `<span class="pick-photo">${productPhotoHtml(item.photo)}${logoTileHtml(item.branchLogo)}<span class="photo-tag is-end"><span class="price-tag">${esc(fill(s.copy.price.off, {rate: item.rate}))}</span></span>${fireChipHtml(s, item.code)}</span>` +
    `<span class="pick-name">${esc(item.product)}</span>` +
    `<span class="pick-price">${esc(money(item.price))} <s>${esc(money(item.original))}</s></span>` +
    // How many are left, on every tile (Slides item 3): the same stock tag as the cards.
    `${item.left > 0 ? `<span class="pick-left">${stockTagHtml(s.copy, item.left, fill(s.copy.item.left, {count: item.left}))}</span>` : ''}` +
    `${shelfNameHtml(section)}</a>`,
    item.rating ? ratingLinkHtml(s.copy, 'item', item.code, `<span class="pick-rating">${ratingHtml(s.copy, item)}</span>`) : '');
}

// A round item thumbnail (a link to the item) with its name and the discount tag under it.
export function roundItemHtml(s, item, from) {
  return `<a class="round-item" href="#" data-route-to="${esc(ITEM_ROUTE)}" data-query="${esc(itemQuery(item, from))}">` +
    `<span class="round-pic">${productPhotoHtml(item.photo)}</span>` +
    `<span class="round-name">${esc(item.product)}</span>` +
    `<span class="price-tag">${esc(fill(s.copy.price.off, {rate: item.rate}))}</span></a>`;
}

// A round category icon with its name, on Discover and Groceries. A link with the category in the URL (All has none).
// current = this category is the one shown (aria-current).
// icon false draws the round place with no picture (the Groceries opening's labels step, before the icons arrive).
// A row that opens a screen: its name and a chevron (the Profile rows and the Help topics). Shared so the two lists are one pattern (23 Nov 2026).
// A screen's actions in two places (R18): the one primary at the foot, the others as rows of one card.
export function splitActionsHtml(buttons, after = '') {
  const all = buttons.match(/<button[\s\S]*?<\/button>/g) || [];
  const primary = all.filter(b => b.includes('btn-primary')), rest = all.filter(b => !b.includes('btn-primary'));
  return (rest.length ? `<div class="shop-actions is-rows">${rest.join('')}</div>` : '') + after +
    (primary.length ? `<div class="shop-actions is-foot">${primary.join('')}</div>` : '');
}

export const rowLinkHtml = (label, route, query = '') => `<a class="group-row" href="#" data-route-to="${esc(route)}"${query ? ` data-query="${esc(query)}"` : ''}><span class="product-name">${esc(label)}</span>${shopIcon('chevron')}</a>`;

// A category's picture: its flat art (the image when it has one, else its icon).
export function categoryPictureHtml(cat) {
  // A real photograph when the category has one (23 Nov 2026, the advisor's feedback), else its flat art.
  if (cat.photo) return `<img class="cat-photo" src="${esc(new URL(cat.photo, CATEGORY_PHOTOS).href)}" alt="" decoding="async">`;
  return cat.image ? artSvg(cat.image, '', '', 'meet') : artSvg(cat.icon);
}
export function categoryLinkHtml({cat, route = DISCOVER_ROUTE, current = false, icon = true}) {
  const query = cat.value === 'all' ? '' : new URLSearchParams({category: cat.value}).toString();
  const picture = !icon ? '' : categoryPictureHtml(cat);
  return `<a class="cat-link" href="#" data-route-to="${esc(route)}"${query ? ` data-query="${esc(query)}"` : ''}` +
    `${current ? ' aria-current="true"' : ''}>` +
    `<span class="cat-round${icon ? '' : ' is-blank'}">${picture}</span>` +
    `<span class="cat-label">${esc(cat.label)}</span></a>`;
}

// The category row (a sideways scroll): one round link for each category, the current one marked. Discover and Groceries share it.
export function categoryRowHtml({categories, current, route, label, icons = true}) {
  return `<nav class="cat-row is-scroll" aria-label="${esc(label)}">` +
    categories.map(cat => categoryLinkHtml({cat, route, current: cat.value === current, icon: icons})).join('') + `</nav>`;
}

// The list's filters (Discover's): the chip row that sticks while the list
// scrolls (Filter, Pickup, Fire offers, Sort) and the Filter panel under it. v holds the choices; count is the number of items the panel's
// Show button names; reset is what its Reset button does ({route} or {set}).
export function listFiltersHtml(s, v, {count, reset}) {
  // One chip row (owner, 17 Dec 2026, R57): Nearest, Top rated and Fire offers. The first two sort the list; Fire offers shows only the fire offers.
  // It outlines while off and fills with an X while on, as the sort chips do. The Filter button, the Filter panel and the Pickup and Popular chips are gone.
  const c = s.copy.discover;
  return `<div class="sticky-band is-chips">` + quickFiltersHtml(c, {param: 'sort', value: v.sort, extra: fireFilterChipHtml(c, v.fire)}) + `</div>`;
}

// The Fire offers chip (R57): outlined while off, filled with an X while on (the X clears it). Shown beside the quick sorts on Offers and on a store.
export function fireFilterChipHtml(c, fire) {
  return fire === '1'
    ? `<button class="shop-chip is-on" type="button" data-set="fire=any" aria-pressed="true" aria-label="${esc(c.fireClear)}">${shopIcon('fire')}<span>${esc(c.fireChip)}</span>${shopIcon('close')}</button>`
    : `<button class="shop-chip" type="button" data-set="fire=1" aria-pressed="false" aria-label="${esc(c.fireChip)}">${shopIcon('fire')}<span>${esc(c.fireChip)}</span></button>`;
}

// The quick filters row (Slides item 5, 17 Dec 2026): Nearest, Top rated and Biggest discount, the same on every list page. They sort the list and work
// like the Popular chip: outlined while off, filled with an X while on (the X goes back to `off`, the list's own order). `param` is the URL parameter that holds the choice.
export function quickFiltersHtml(c, {param = 'sort', value = '', off = 'recommended', nearest = true, extra = '', noDiscount = false} = {}) {
  // Nearest is left out inside one store (every item is the same distance away).
  const opts = [...(nearest ? [['nearest', c.quickNearest, 'pin']] : []), ['top-rated', c.quickTopRated, 'star'], ...(noDiscount ? [] : [['discount', c.quickDiscount, 'tag']])];
  return `<div class="shop-controls is-quick" role="group" aria-label="${esc(c.quickLabel)}">` + opts.map(([id, label, icon]) => value === id
    ? `<button class="shop-chip is-on" type="button" data-set="${param}=${off}" aria-pressed="true" aria-label="${esc(fill(c.quickClear, {name: label}))}">${shopIcon(icon)}<span>${esc(label)}</span>${shopIcon('close')}</button>`
    : `<button class="shop-chip" type="button" data-set="${param}=${id}" aria-pressed="false">${shopIcon(icon)}<span>${esc(label)}</span></button>`).join('') + extra + `</div>`;
}

// The grey cards of the Top brands area while the Groceries list loads (the shell's cards; deep for the head step's deeper grey).
export function shellCardsHtml(deep = false) {
  return window.grabtShellParts.cards(deep);
}

// The search field of a list screen: its label, the pill with the icon, and the input bound to a parameter (typing updates the URL in
// place). The clear button shows only while there is text.
export function searchFieldHtml({value, placeholder, label, clearLabel, param = 'q'}) {
  return `<div class="shop-field"><label class="sr-only" for="${param}">${esc(label)}</label>` +
    `<div class="search-pill"><span class="search-icon" aria-hidden="true">${shopIcon('discover')}</span>` +
    `<input class="input" id="${param}" type="search" data-param="${param}" data-key="${param}" value="${esc(value)}" ` +
    `placeholder="${esc(placeholder)}" autocomplete="off">` +
    (value !== '' ? `<button class="icon-btn search-clear" type="button" data-set="${param}=" aria-label="${esc(clearLabel)}">${shopIcon('close')}</button>` : '') + `</div></div>`;
}

// A brand card of the Top brands row: the branch's mark, its name, its delivery time (or its distance in pickup), and the Free tag. It opens
// the branch's store page from Groceries, so the store's Back returns there. The label says how often the customer ordered there.
// The Top brands card (the reference's brand card): the retailer's logo, its name, its ETA and the Free tag.
// logo false keeps the logo's place with no picture (the Groceries opening's brand step, before the logos arrive).
export function brandCardHtml(s, b, {logo = true, from = 'groceries'} = {}) {
  const query = new URLSearchParams({branch: b.code, from, play: '1'}).toString();
  return `<a class="brand-card" href="#" data-route-to="s78.store-enter" data-query="${esc(query)}">` +
    (b.logo ? `<span class="brand-logo${logo ? '' : ' is-blank'}">${logo ? logoHtml(b.logo) : ''}</span>` : '') +
    `<span class="brand-text"><span class="product-name">${esc(b.brand)}</span>` +
    `<span class="product-meta">${b.brandEta ? `${esc(b.brandEta)} ` : ''}<span class="brand-free is-small">${shopIcon('bike')}<span>${esc(s.copy.store.free)}</span></span></span></span></a>`;
}

// Top supermarkets: the branches in range in the city's order (brandRank, an example order), as cards in the reference's grid (two columns, three
// rows, scrolling sideways). Groceries and Discover share it; `from` names the screen a store's Back returns to. Empty when no store is in range.
export function topBrandsHtml(s, {logo = true, from = 'groceries'} = {}) {
  const ranked = [...s.nearby].sort((a, b) => a.brandRank - b.brandRank);
  if (ranked.length === 0) return '';
  return `<section class="shop-section" aria-labelledby="brands-h"><div class="section-title">` +
    `<h2 class="shop-h2 is-spaced" id="brands-h">${esc(s.copy.shop.topBrands)}</h2><p class="shop-status is-spaced">${esc(s.copy.shop.topBrandsText)}</p></div>` +
    `<div class="brand-row">${ranked.map(b => brandCardHtml(s, b, {logo, from})).join('')}</div></section>`;
}

// The five services of the reference's first screen, as the hub's tiles. Groceries opens this shop's Groceries screen from its shell with play=1,
// so the opening's steps play after the tap (groceries.js). The other four are services this prototype does not offer: they show with no link
// and "Not in this prototype". No screen shows these services since 15 Nov 2026 (Discover's row was removed); Home's hero shows grocery categories (hubHtml's categories).
export const GROCERIES_OPENING = 's65.groceries-loading';
const HUB = [
  {key: 'food', photo: 'hub-food.jpg'},
  {key: 'groceries', photo: 'hub-groceries.jpg', route: GROCERIES_OPENING, query: 'play=1'},
  {key: 'shops', photo: 'hub-shops.jpg'},
  {key: 'pharmacy', photo: 'hub-pharmacy.jpg'},
  {key: 'package', photo: 'hub-package.jpg'},
];
const SERVICE_PHOTOS = new URL('../areas/shop/img/services/', import.meta.url);
// A service's photograph (Discover's row): a square picture, cut to fill its box (shop.css, .service-art). Its name is in the text beside it.
export function servicePhotoHtml(file) {
  return `<img class="shop-art shop-photo service-picture" src="${esc(new URL(file, SERVICE_PHOTOS).href)}" alt="" decoding="async">`;
}
const CATEGORY_PHOTOS = new URL('../areas/shop/img/categories/', import.meta.url);
// A grocery category's photograph (Home's hero): the same square picture as a service's, from the categories folder. Its name is in the text beside it.
export function categoryPhotoHtml(file) {
  return `<img class="shop-art shop-photo service-picture" src="${esc(new URL(file, CATEGORY_PHOTOS).href)}" alt="" decoding="async">`;
}
// The hub's nav, as tiles in one row: the five services by default (no screen uses that since 15 Nov 2026). With categories (a list of category objects with a photo),
// each tile is a category picture, a cut-out in a circle, that opens Discover with that category in the URL (Home's hero). fit: five equal columns across the band.
// The label names the nav for screen readers. A service with no link is grey and says it is not offered.
export function hubHtml(s, {label, fit = false, categories = null}) {
  const c = s.copy.home;
  const categoryCell = cat => {
    const query = new URLSearchParams({category: cat.value}).toString();
    return `<a class="service-tile" href="#" data-route-to="${esc(DISCOVER_ROUTE)}" data-query="${esc(query)}">` +
      `<span class="service-art">${categoryPhotoHtml(cat.photo)}</span><span class="service-label">${esc(cat.label)}</span></a>`;
  };
  const cell = h => {
    const art = `<span class="service-art">${servicePhotoHtml(h.photo)}</span>`;
    return h.route
      ? `<a class="service-tile" href="#" data-route-to="${esc(h.route)}"${h.query ? ` data-query="${esc(h.query)}"` : ''} data-reveal="circle">${art}<span class="service-label">${esc(c.hub[h.key])}</span></a>`
      : `<span class="service-tile is-off">${art}<span class="service-label">${esc(c.hub[h.key])}</span><span class="sr-only">${esc(c.hubOff)}</span></span>`;
  };
  const tiles = categories ? categories.map(categoryCell).join('') : HUB.map(cell).join('');
  return `<nav class="service-row${fit ? ' is-fit' : ''}" aria-label="${esc(label)}">${tiles}</nav>`;
}

// The collections row: one tile for each theme that two stores in range offer. A tile links to Discover with its collection parameter only, so the
// other choices are dropped by the navigation (a category and a collection do not stack).
export function collectionsHtml(s) {
  const c = s.copy.discover;
  return `<section class="shop-section" aria-labelledby="collections-h"><h2 class="shop-h2" id="collections-h">${esc(c.collections)}</h2>` +
    `<div class="collection-row">${s.browseCollections.map(col =>
      `<a class="collection-tile" href="#" data-route-to="${esc(DISCOVER_ROUTE)}" data-query="${esc(new URLSearchParams({collection: col.value}).toString())}">` +
      `<span class="collection-photo">${productPhotoHtml(col.photo)}</span><span class="collection-name">${esc(col.label)}</span></a>`).join('')}</div></section>`;
}

// Supermarkets near you (16 Nov 2026, replacing the typed-rate partner row, Top supermarkets and Your local shops): one card for each market in range of the address,
// nearest first, with its logo, its distance and its top approved rate (from its own items and promotions, never typed). A card opens the market's page.
export function marketsNearYouHtml(s, {from = 'home'} = {}) {
  const markets = s.branches.filter(b => b.inRange).sort((a, b) => a.km - b.km);
  if (markets.length === 0) return '';
  const c = s.copy.home;
  return `<section class="shop-section" aria-labelledby="markets-h"><div class="section-head"><div class="section-title"><h2 class="shop-h2" id="markets-h">${esc(c.marketsTitle)}</h2>` +
    `<p class="shop-status">${esc(c.marketsText)}</p></div>` +
    `<a class="round-arrow" href="#" data-route-to="s65.retailers" aria-label="${esc(s.copy.retailers.seeAll)}">${shopIcon('chevron')}</a></div><div class="market-row">` + markets.map(b => {
      const query = new URLSearchParams({branch: b.code, ...(from && from !== 'home' ? {from} : {}), play: '1'}).toString();
      return ratedHtml('market', `<a class="market-card" href="#" data-route-to="s78.store-enter" data-query="${esc(query)}">${logoTileHtml(b.logo)}` +
        `<span class="market-text"><span class="product-name">${esc(b.brand || b.name)}</span>` +
        `<span class="product-meta">${esc(b.distance)}${b.topRate > 0 ? ' · ' + esc(fill(c.marketRate, {rate: b.topRate})) : ''}</span>` +
        `</span></a>`, b.rating ? ratingLinkHtml(s.copy, 'market', b.code, `<span class="product-meta">${ratingHtml(s.copy, b)}</span>`) : '');
    }).join('') + `</div></section>`;
}

// Your local shops (the reference's section, the same on Groceries and Home): a sideways row of cards, then the sponsored cards in a list. The
// branches and their order are the catalogue's localShops (the row and the list; a branch may be in both).
// A card opens that branch's store page (s78.store-enter, with the branch code); `from` names the screen the store's Back returns to (FROM_ROUTES),
// and is left out on Home, whose Back is Home. The heart saves the branch: the sfav parameter lists the saved branch codes.
export function localShopsHtml(s, savedCodes, from = '') {
  const byCode = new Map(s.branches.map(b => [b.code, b]));
  // Only the stores in range of the address, nearest first (the row and the list keep the catalogue's membership).
  const pick = codes => codes.map(code => byCode.get(code)).filter(b => b && b.inRange).sort((a, b) => a.km - b.km);
  // A card in the row is the branch's own card; a card in the list is a sponsored placement, so it reads Sponsored (a branch in both places
  // shows its list card as Sponsored).
  const rowCard = b => storeCardHtml(s, b, savedCodes, {from, sponsored: false});
  const listCard = b => storeCardHtml(s, b, savedCodes, {from, sponsored: true});
  return `<section class="shop-section" aria-labelledby="shops-h"><div class="section-head">` +
    `<div class="section-head-title"><span class="section-art-tile">${artSvg('crate.svg', 'section-art')}</span>` +
    `<h2 class="shop-h2" id="shops-h">${esc(s.copy.home.localShops)}</h2>` +
    `<a class="icon-btn is-inline" href="#" data-route-to="s76.help" aria-label="${esc(s.copy.home.localShopsAbout)}">${shopIcon('info')}</a></div></div>` +
    `<div class="store-row">${pick(s.localShops.row).map(rowCard).join('')}</div>` +
    `<div class="store-list">${pick(s.localShops.sponsored).map(listCard).join('')}</div></section>`;
}

// A store card, as the reference draws it: the picture with "Promo on select items" over the top left when the branch has an approved promotion,
// and the logo tile; then the brand name and one line of facts. The local card (Home, Groceries) reads the rating, the Free
// tag and the minutes (brandEta); the Pickup list (pickup: true) reads the rating, the distance and the pickup minutes. A sponsored branch ends its
// line with Sponsored. A card opens that branch's store page (s78.store-enter, with the branch code and play=1); from names the screen its Back
// returns to. The heart saves the branch.
export function storeCardHtml(s, b, savedCodes, {from = '', pickup = false, sponsored = b.sponsored, anchor = ''} = {}) {
  const c = s.copy;
  const saved = savedCodes.includes(b.code);
  const promo = b.topRate > 0 ? fill(c.store.promoOnSelect, {rate: b.topRate}) : '';
  const minutes = pickup ? b.pickupMinutes : b.brandEta;
  // The facts line joins what the branch has: a rating only when it has one (no dash, as the reference's card), the distance or the Free tag,
  // the minutes and the Sponsored label.
  const facts = [
    pickup
      ? (b.distance ? `<span class="walk-line">${shopIcon('walk')}<span>${esc(b.distance)}</span></span>` : '')
      : `<span class="brand-free is-small">${shopIcon('bike')}<span>${esc(c.store.free)}</span></span>`,
    minutes ? esc(minutes) : '',
    sponsored ? `<span class="sponsored-tag is-plain">${esc(c.card.sponsored)}</span>` : '',
  ].filter(Boolean).join(pickup ? ' · ' : ' · ');
  // The anchor id is for a named scroll state (revealScroll): only the cards that a reference frame scrolls to carry one.
  return `<article class="store-card${pickup ? ' is-pickup' : ''}"${anchor ? ` id="${esc(anchor)}"` : ''}>` +
    `<a class="store-link" href="#" data-route-to="s78.store-enter" data-query="branch=${esc(b.code)}${from ? `&amp;from=${esc(from)}` : ''}&amp;play=1"><span class="store-photo">${pictureHtml(b.picture)}` +
    (promo ? `<span class="photo-tag"><span class="price-tag">${esc(promo)}</span></span>` : '') +
    `${b.logo ? logoTileHtml(b.logo) : ''}</span>` +
    `<span class="store-body">` +
    `<span class="product-name">${esc(b.brand)}</span>` +
    `<span class="product-meta">${facts}</span>` +
    `</span></a>` +
    (b.rating ? ratingLinkHtml(c, 'market', b.code, `<span class="rating-text">${ratingHtml(c, b)}</span>`) : '') +
    `<button class="fav-btn" type="button" data-set="sfav=${esc(toggledCodes(savedCodes, b.code))}" aria-pressed="${saved}" aria-label="${esc(fill(c.store.saveStore, {branch: b.name}) + (sponsored ? ` (${c.card.sponsored})` : ''))}">${shopIcon('heart')}</button>` +
    `</article>`;
}

// A store card while its list loads: a grey photo and two grey lines, with no heart or link (the reference's grey cards before the pickup list).
export function storeCardSkeletonHtml() {
  return `<article class="store-card is-loading" aria-hidden="true"><span class="store-photo"></span><span class="store-body"><span class="skeleton"></span><span class="skeleton is-short"></span></span><span class="fav-btn is-skeleton" aria-hidden="true">${shopIcon('heart')}</span></article>`;
}

// A banner: a round icon, an optional label, a title and a line of text, with no button. Home's group banner, Discover's best promotion
// and the welcome gift all use it.
// A banner: an optional round icon, a label, a title and a line of text, with no button. Discover's best promotion uses the icon form (the text beside the
// icon). The yellow tone is the welcome gift (Groceries and Discover): one picture edge to edge, with the label and the title centred over it and the
// body text under the picture, as the reference's welcome gift.
export function bannerHtml({icon = '', tone = '', titleId, label = '', title, text = '', compact = false}) {
  const yellow = tone === 'yellow';
  const textHtml = text ? `<p class="banner-text">${esc(text)}</p>` : '';
  return `<section class="shop-banner${yellow ? ' is-yellow' : ''}${compact ? ' is-compact' : ''}" aria-labelledby="${esc(titleId)}">` +
    (icon ? `<span class="banner-icon" aria-hidden="true">${shopIcon(icon)}</span>` : '') +
    `<div class="banner-text-col">${yellow ? artSvg('welcome-band.svg', 'welcome-band-art', '', 'none') : ''}${label ? `<p class="banner-label">${esc(label)}</p>` : ''}` +
    `<h2 class="banner-title" id="${esc(titleId)}">${esc(title)}</h2>${yellow ? '' : textHtml}</div>` +
    (yellow ? textHtml : '') + '</section>';
}

// The promo banner row (R51, 17 Dec 2026, Slides item 6): ad pictures in a sideways row, under the categories on Home and at the top of Offers. Each is a finished ad
// (made in Google Flow: the store's logo, the headline, the products, the discount and Grab now are in the picture, as the slide's Vichy banner), one link into Offers.
// The picture says it all, so its words are also the link's name (alt).
export function promoBannersHtml(s) {
  const c = s.copy.banners;
  return `<section class="promo-banners" aria-label="${esc(c.label)}"><div class="banner-track">` +
    c.items.map(b => `<a class="promo-banner" href="#" data-route-to="${esc(DISCOVER_ROUTE)}" data-query="${esc(b.query)}">` +
      `<img class="promo-banner-photo" src="${esc(new URL(b.photo, BANNER_PHOTOS).href)}" alt="${esc(b.alt)}" decoding="async"></a>`).join('') + `</div></section>`;
}

// A pick-up window with the number of items in it. The card opens Discover filtered to that window.
export function windowCardHtml(s, window, count) {
  const query = new URLSearchParams({pickup: window.value}).toString();
  const countText = count === 1 ? s.copy.home.countOne : fill(s.copy.home.count, {count});
  // The label is "Morning · 08:00–11:00": the window name on one line, its hours under it (so the hours never wrap mid-range).
  const [name, hours = ''] = String(window.label).split(' · ');
  return `<a class="window-card" href="#" data-route-to="${esc(DISCOVER_ROUTE)}" data-query="${esc(query)}">` +
    `<span class="window-icon" aria-hidden="true">${shopIcon('clock')}</span>` +
    `<span class="window-text"><span class="window-label">${esc(name)}</span>` +
    (hours ? `<span class="window-hours">${esc(hours)}</span>` : '') +
    `<span class="window-count">${esc(countText)}</span></span>` +
    `<span class="window-go" aria-hidden="true">${shopIcon('chevron')}</span></a>`;
}

// A disclosure menu: a button (summary) that opens a list under it. It is a native disclosure, so it opens and closes by a click; open
// = the state's view opens it (the state s67.item-more, s65.home-address). label = the summary's name; items = the list's html.
export function disclosureHtml({className = '', summaryClass = '', label, summary, items, open = false}) {
  return `<details class="disclosure ${esc(className)}"${open ? ' open' : ''}>` +
    `<summary class="${esc(summaryClass)}" aria-label="${esc(label)}">${summary}</summary>` +
    `<div class="disclosure-list">${items}</div></details>`;
}

// The favourite toggle: a round button that is pressed when the product is a favourite. A favourite is a product, so the heart is on when any
// offer of the product is in the fav list (the card's store may differ from the store saved). Pressing it adds this offer when it is off, and
// removes every offer of the product when it is on. The name does not change; aria-pressed says whether it is on. label = the button's name.
export function favButtonHtml(s, item, {cls = 'fav-btn', label}) {
  const key = productKeyOf(item);
  const productOf = code => { const it = itemByCode(s, code); return it ? productKeyOf(it) : code; };
  const on = s.favs.some(code => productOf(code) === key);
  const next = on ? s.favs.filter(code => productOf(code) !== key) : [...s.favs, item.code];
  return `<button class="${esc(cls)}" type="button" data-set="fav=${esc(next.join(','))}" aria-pressed="${on}" aria-label="${esc(label)}">` +
    `${shopIcon('heart')}</button>`;
}

// The category's round tile over a picture (the reference's store logo). large = the store page's tile, which hangs over the picture's edge.
// A retailer logo is the brand's own logo: a file in areas/shop/img/brands/ (brand-*.svg or .png; credits in CREDITS.md there), drawn inside its
// tile and scaled to fit (shop.css, .brand-mark). Any other mark is inline SVG from shop-art.js. It is decorative: the brand's name is in the text beside it.
const BRAND_LOGOS = new URL('../areas/shop/img/brands/', import.meta.url);
export function logoHtml(file) {
  if (/^data:/.test(file)) return `<img class="brand-mark" src="${esc(file)}" alt="" decoding="async">`;
  if (!/^brand-/.test(file)) return artSvg(file);
  return `<img class="brand-mark" src="${esc(new URL(file, BRAND_LOGOS).href)}" alt="" decoding="async">`;
}

// A store picture is a real photo of a store of the brand: a file in areas/shop/img/stores/ (store-*.jpg; credits in CREDITS.md there), cut to
// cover its box (shop.css, .shop-photo). A picture with no photo is our storefront art, inline SVG from shop-art.js (branch-storefront-*.svg).
// It is decorative: the store's name is in the text.
const STORE_PHOTOS = new URL('../areas/shop/img/stores/', import.meta.url);
export function pictureHtml(file) {
  if (!/\.jpg$/.test(file)) return artSvg(file);
  return `<img class="shop-art shop-photo" src="${esc(new URL(file, STORE_PHOTOS).href)}" alt="" decoding="async">`;
}

// A product's picture: a photograph from areas/shop/img/products/ (one file per product, named by the catalogue; credits in CREDITS.md there).
// Each product has <name>.jpg (800 px, for the item page's picture) and <name>-thumb.jpg (360 px, for the tiles). A tile is at most 167 CSS px
// wide, so a 2x screen takes the thumbnail and a 3x screen the full file (srcset density descriptors). full = true serves the full file only.
// The path is resolved from this module, so it works from any shop page. The alt text names the product; the box is cut to cover (shop.css, .shop-photo).
const PRODUCT_PHOTOS = new URL('../areas/shop/img/products/', import.meta.url);
const BANNER_PHOTOS = new URL('../areas/shop/img/banners/', import.meta.url);
export function productPhotoHtml(file, alt = '', className = '', full = false) {
  const large = new URL(file, PRODUCT_PHOTOS).href;
  const cls = `shop-art shop-photo${className ? ' ' + className : ''}`;
  if (full) return `<img class="${cls}" src="${esc(large)}" alt="${esc(alt)}" decoding="async">`;
  const small = new URL(file.replace(/\.jpg$/, '-thumb.jpg'), PRODUCT_PHOTOS).href;
  return `<img class="${cls}" src="${esc(small)}" srcset="${esc(small)} 2x, ${esc(large)} 3x" alt="${esc(alt)}" decoding="async">`;
}

export function logoTileHtml(file, large = false, inline = false) {
  // A branch with no logo file shows no tile. A retailer mark (brand-*.svg) takes the brand tile size; a branch's own mark does not.
  if (!file) return '';
  const brand = /^(brand-|data:)/.test(file) ? ' is-brand' : '';
  return `<span class="logo-tile${large ? ' is-large' : ''}${brand}${inline ? ' is-inline' : ''}" aria-hidden="true">${logoHtml(file)}</span>`;
}

// The rating line: the percentage and the number of ratings when the item has them, otherwise the reference's dash "--" in the store's facts, and no rating line on a card (no rating is invented).
export function ratingText(copy, item) {
  return item.rating ? fill(copy.card.rating, {average: item.rating.average, count: item.rating.count}) : copy.card.noRating;
}

// The rating as every card shows it: a star, the average out of 5 in bold and the number of ratings muted.
export function ratingHtml(copy, item) {
  if (!item.rating) return esc(copy.card.noRating);
  return `<span class="star-mark">${shopIcon('star')}</span><span class="sr-only">${esc(copy.card.rated)} </span><strong>${esc(item.rating.average)}</strong> ` +
    `<span class="rating-count">(${esc(String(item.rating.count))}<span class="sr-only"> ${esc(copy.card.ratings)}</span>)</span>`;
}

// The stock tag (Slides item 3, 17 Dec 2026): how many are left, said the same way on every screen. 4 or more: "N left", quiet. 1 to 3: "Only N left",
// in the warning colour. None: "Sold out", grey. text is the count's own wording (an item says "N left", a basket "N baskets").
export function stockTagHtml(copy, left, text) {
  if (left <= 0) return `<span class="stock-tag is-out">${esc(copy.item.soldOut)}</span>`;
  if (left <= 3) return `<span class="stock-tag is-low">${esc(fill(copy.card.onlyLeft, {count: left}))}</span>`;
  return `<span class="stock-tag">${esc(text)}</span>`;
}

// The product card: the picture (the favourite at the top right, the add button at the bottom left), the name and code, the rating, the price block, the promo code, the use-by date
// and the pickup window. The whole card is a link to the item (flow 67); the favourite and the add-to-cart buttons sit over the picture,
// outside the link. from = the screen the card is on (home, discover, profile or an item), so the item's Back and Add to cart return there.
// section = the store page's section name, added to the two buttons' names (the same item can be in two sections, and no two buttons may share a name).
// The list a card came from: its choices that differ from their default, as a query string (for example q, category, collection, savings, pickup,
// sort). The card carries it as ret, so the item's Back and Add to cart return to that list as it was.
export function listReturnQuery(choices) {
  const out = new URLSearchParams();
  for (const [key, [value, fallback]] of Object.entries(choices)) if (value !== '' && value !== fallback) out.set(key, value);
  return out.toString();
}

// The dates card (inspired by the owner's reference, 16 Nov 2026): the production date, the expiry date and the shelf life with the share still left as a
// calm bar. No countdown and no urgency colour; the bar's meaning is also in words (its label).
export function datesHtml(s, item, {note = ''} = {}) {
  const c = s.copy.item;
  const d = datesOf(s, item);
  const percent = Math.round(d.share * 100);
  const row = (label, value) => `<div class="dates-row"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  return `<section class="dates-card" aria-label="${esc(c.datesExpiry)}"><dl class="dates-list">` +
    row(c.datesProduced, d.produced) + row(c.datesExpiry, d.expires) + row(c.datesShelf, fill(c.datesShelfValue, {count: d.shelfDays})) +
    `</dl><div class="life-bar" role="img" aria-label="${esc(fill(c.datesLeft, {percent}))}"><span class="life-fill" style="width:${percent}%"></span></div>` +
    (note ? `<p class="shop-status">${esc(note)}</p>` : '') + `</section>`;
}

// A fire offer's timer (16 Nov 2026): a chip over the bottom-left of a card's photo ("Ends in 5 h"), and a strip under the price on the item and basket pages.
// Only the few products and baskets in catalog.fireOffers have one; its time left is in hours and has nothing to do with the use-by date (fireOfferOf).
// The countdown runs live from the example clock: its end is fixed the first time the tab shows a timer (so it does not start again on every screen),
// and one ticker rewrites every countdown on the page each second. In the last hour the bar turns red (14 Dec 2026).
const CLOCK_KEY = 'grabt-shop-clock';
const HOUR = 3600000;
function fireEnd(f) {
  let start = Number(sessionStorage.getItem(CLOCK_KEY));
  if (!start) { start = Date.now(); sessionStorage.setItem(CLOCK_KEY, String(start)); }
  let end = start + f.minutes * 60000;
  while (end <= Date.now()) end += f.cycleMinutes * 60000;
  return end;
}
const clockText = ms => { const n = Math.max(0, Math.floor(ms / 1000)); return [n / 3600, n / 60 % 60, n % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':'); };
function tickFire() {
  document.querySelectorAll('[data-fire-end]').forEach(el => {
    let end = Number(el.dataset.fireEnd);
    if (end <= Date.now()) { end += Number(el.dataset.fireCycle) * 60000; el.dataset.fireEnd = String(end); }
    const left = end - Date.now(), last = left < HOUR;
    el.classList.toggle('is-last', last);
    el.querySelector('.fire-label').textContent = last ? el.dataset.hurry : el.dataset.ends;
    el.querySelector('.fire-count').textContent = clockText(left);
  });
}
setInterval(tickFire, 1000);
function countdownHtml(s, f, tag, label) {
  const end = fireEnd(f), left = end - Date.now(), c = s.copy.card;
  return `<${tag} class="fire-chip${left < HOUR ? ' is-last' : ''}" data-fire-end="${end}" data-fire-cycle="${f.cycleMinutes}" data-ends="${esc(c.fireEnds)}" data-hurry="${esc(c.fireHurry)}" role="img" aria-label="${esc(label)}">` +
    `<span class="fire-lead" aria-hidden="true">${shopIcon('fire')}<span class="fire-label">${esc(left < HOUR ? c.fireHurry : c.fireEnds)}</span></span><span class="fire-count" aria-hidden="true">${clockText(left)}</span></${tag}>`;
}
// The time still to run on the live clock, for putting the offer that ends first at the front of a row.
export const fireLeftMs = (s, code) => fireEnd(fireOfferOf(s, code)) - Date.now();
export function fireChipHtml(s, code) {
  const f = fireOfferOf(s, code);
  return f ? countdownHtml(s, f, 'span', fill(s.copy.card.fireChipLabel, {time: f.text})) : '';
}
export function fireStripHtml(s, code) {
  const f = fireOfferOf(s, code);
  if (!f) return '';
  const percent = Math.round(f.share * 100);
  return `<section class="fire-strip" aria-label="${esc(s.copy.card.fireTitle)}">${countdownHtml(s, f, 'div', fill(s.copy.card.fireStrip, {time: f.text}))}` +
    `<div class="fire-bar" role="img" aria-label="${esc(fill(s.copy.card.fireLeft, {percent}))}"><span class="fire-fill" style="width:${percent}%"></span></div></section>`;
}

// "Pickup 14:00-17:00 · Delivery 25-35 min": the pickup window's hours (the label's part after its day-part name) and the market's delivery time when it delivers.
export function pickupDeliveryText(s, item, offer) {
  const hours = String(item.pickupLabel || '').split(' · ')[1] || item.pickupLabel || '';
  const pickup = fill(s.copy.card.pickupShort, {window: hours});
  return offer.branchDelivery && offer.branchDelivery.offered ? `${pickup} · ${fill(s.copy.card.deliveryShort, {minutes: offer.branchDelivery.minutes})}` : pickup;
}

export function productCardHtml(s, item, from, section = '', {loading = false, arriving = false, ret = ''} = {}) {
  const where = section ? ` (${section})` : '';
  const c = s.copy;
  // The card shows its offer's store: that store's mode, fee, minutes and distance (the card may be another store's offer).
  const offer = scopeOf(s, item.branch);
  const query = new URLSearchParams({code: item.code, from, ...(ret ? {ret} : {})}).toString();
  // An approved promotion for this item (from the catalogue) shows its code on the card, as a tag.
  const promo = (s.promotions || []).find(p => p.item === item.code);
  // Add one from the list: the cart changes in place (the toast names the item). Off when every unit is already in the cart.
  const inCart = (s.lines.find(l => l.code === item.code) || {qty: 0}).qty;
  const addAttr = item.inRange && item.left - unitsOf(s, s.lines, item.code) > 0
    ? ` data-set="cart=${esc(cartWithQty(s.lines, item.code, inCart + 1))}&added=${esc(item.code)}"`
    : ' disabled';
  // While the picture loads, the bag placeholder (generated art, bags-placeholder.svg in components/shop-art.js) stands in for it; the heart and the add button stay over it.
  // After the content step the picture fades in over the tile (arriving: the store's opening, the reference's 11.04 to 11.5 s).
  const picture = productPhotoHtml(item.photo, item.photoAlt);
  const photo = loading
    ? `<div class="product-photo skeleton-photo">${artSvg('bags-placeholder.svg')}</div>`
    : item.photoLate
      // A late picture: the bag placeholder shows under it until the tile has been in view and the picture's own animation has faded it in (shop.css, is-late).
      ? `<div class="product-photo is-late">${artSvg('bags-placeholder.svg')}<div class="is-late-picture">${picture}</div><span class="photo-tag">${item.rate > 0 ? discountTagHtml(c, item) : ''}</span></div>`
      : `<div class="product-photo">${arriving ? `<div class="is-arriving">${picture}</div>` : picture}<span class="photo-tag">${item.rate > 0 ? discountTagHtml(c, item) : ''}</span></div>`;
  const photoHtml = loading ? photo : photo.replace(/<\/div>$/, `${fireChipHtml(s, item.code)}</div>`);
  // The store's mark sits in the seller line under the price, not on the photo (R15, 17 Dec 2026: the photo already holds the discount tag, the heart and the add button).
  const sellerMark = from === 'store' ? '' : logoTileHtml(item.branchLogo, false, true);
  // Pickup only: the walking mark, the branch, its distance and the pickup window, in one line. The line under the name holds the size and the time left.
  // Delivery shows its fee in place of the walk and the distance (the distance is the branch's, for pickup).
  // The market and its distance, then one short line for how it is got: Pickup 14:00-17:00 and Delivery 25-35 min (the market's own; every market offers both).
  // 18 Dec 2026 (owner): the line under the price is the market's name with its logo, and nothing else: no distance, no delivery fee, no walking or bag icon.
  const walk = (offer.mode === 'delivery' || offer.branchDistance)
    ? `<p class="product-meta card-walk">${sellerMark}<span class="card-walk-text"><span>${esc(offer.brand || offer.branch)}</span></span></p>`
    : `<p class="product-meta">${esc(slotTextOf(offer, item))}</p>`;
  // 18 Dec 2026 (R59): the card is shorter. The picture is 5 to 4 and holds only the discount tag, the add button and the fire bar; the stock and the rating share one line
  // under the size and the date, then the price, the promo code and the market. The card is two links (the top and the foot) with that line between them,
  // because the rating is a button and cannot sit inside a link.
  const stock = !loading ? stockTagHtml(c, item.left, fill(c.item.left, {count: item.left})) : '';
  const rating = item.rating ? ratingLinkHtml(c, 'item', item.code, `<span class="product-meta">${ratingHtml(c, item)}</span>`) : '';
  const linkOpen = label => `<a class="product-link" href="#" data-route-to="${esc(ITEM_ROUTE)}" data-query="${esc(query)}"${label ? ` aria-label="${esc(label)}"` : ''}>`;
  return `<article class="product-card">` +
    linkOpen('') +
    photoHtml +
    `<div class="product-body is-name">` +
    (item.sponsored ? `<p class="product-meta"><span class="sponsored-tag">${esc(c.card.sponsored)}</span></p>` : '') +
    `<h3 class="product-name">${esc(item.product)}</h3>` +
    (`<p class="product-meta card-expiry">${item.size ? `<span>${esc(item.size)}</span>` : ''}${expiryChipHtml(c, s, item.expires)}</p>`) +
    `</div></a>` +
    (stock || rating ? `<div class="card-row">${stock}${rating}</div>` : '') +
    linkOpen(item.product + where) + `<div class="product-body is-price">` +
    priceBlockHtml(c, item, {tagOnPhoto: true, card: true}) +
    (promo ? `<p class="product-meta"><span class="promo-code">${shopIcon('tag')}${esc(fill(c.card.promo, {code: promo.code}))}</span></p>` : '') +
    (from === 'store' ? '' : walk) +
    `${shelfNameHtml(section)}</div></a>` +
    // The store page's cards have no heart (the reference's store cards show the picture, the add button and the price only).
    (from === 'store' ? '' : favButtonHtml(s, item, {cls: 'fav-btn', label: fill(c.card.saveFav, {item: item.product}) + where})) +
    // The plus opens the offer page, where the quantity and Add are (Slides item 3/5, 17 Dec 2026: the reference's plus opens the offer with its stepper); it is off when none is left.
    (addAttr === ' disabled'
      ? `<button class="add-btn" type="button" disabled aria-label="${esc(fill(c.card.addOne, {item: item.product}) + where)}">${shopIcon('plus')}</button>`
      : `<a class="add-btn" href="#" data-route-to="${esc(ITEM_ROUTE)}" data-query="${esc(query)}" aria-label="${esc(fill(c.card.chooseQty, {item: item.product}) + where)}">${shopIcon('plus')}</a>`) +
    `</article>`;
}

// A chip that is a link to a route. A category chip on Home goes to Discover with that category in the URL. on marks the chip that is on.
// icon (a shopIcon name, optional) draws its mark before the label.
export function chipLinkHtml({label, route, query = null, on = false, icon = '', section = ''}) {
  const queryAttr = query ? ` data-query="${esc(new URLSearchParams(query).toString())}"` : '';
  return `<a class="shop-chip${on ? ' is-on' : ''}" href="#" data-route-to="${esc(route)}"${queryAttr}${on ? ' aria-current="true"' : ''}>${icon ? shopIcon(icon) : ''}${esc(label)}${shelfNameHtml(section)}</a>`;
}

// Payment methods: each method with its detail, and a Default chip on the default one. Used by the profile.
export function paymentListHtml(copy, methods) {
  return `<ul class="method-list">` + methods.map(m =>
    `<li class="method-item"><div><p class="method-label">${esc(m.label)}</p><p class="method-detail">${esc(m.detail)}</p></div>` +
    (m.default ? chip('success', copy.card.default) : '') + `</li>`).join('') + `</ul>`;
}

// The section tabs of a long screen (the item page and the store page): a tab scrolls to its section, the tab of the section in view is
// marked current, and the frame's is-scrolled class says the picture has scrolled away (the top bar then shows the name). All from the
// scroll position, not a timer. A screen without tabs (the basket) marks no tab, but its picture still sets is-scrolled.
document.addEventListener('click', e => {
  const tab = e.target.closest('[data-scroll]');
  if (!tab) return;
  e.preventDefault();
  const target = document.getElementById(tab.dataset.scroll);
  if (target) target.scrollIntoView({block: 'start'});
});

// The tab of the section in view is marked current. The line is the top of the scrolling screen plus the tab row's height (a token).
// The top bar shows the item's name once the picture has scrolled out of view (the frame's is-scrolled state, from the scroll position).
function markCurrentTab() {
  const main = document.getElementById('shop-main');
  if (!main) return;
  // The picture's scroll state applies to every screen with a picture, tabs or not: the basket has no tabs, and its top bar shows the name too.
  const photo = document.querySelector('.item-photo');
  const device = document.querySelector('.device');
  if (device && photo) device.classList.toggle('is-scrolled', main.scrollTop >= photo.offsetHeight);
  const tabs = [...document.querySelectorAll('[data-scroll]')];
  if (tabs.length === 0) return;
  const rowHeight = parseFloat(getComputedStyle(main).getPropertyValue('--control-48')) || 0;
  // The line is below the top bar and the tab row (two rows of the screen's height, from the top of the scrolling screen), plus one token of
  // space: a tab's section is current even when the scroll stops a fraction of a pixel short of the line (the heading's scroll margin).
  // The store's tab row: a section is current once its heading reaches the row's bottom edge (the video's switch at 31 s: the Sofa heading sits at the row).
  const tabRow = document.querySelector('.store-tabs');
  const line = tabRow
    ? tabRow.getBoundingClientRect().bottom + tokenPx('--space-4')
    : main.getBoundingClientRect().top + rowHeight * 2 + tokenPx('--space-4');
  let current = tabs[0];
  for (const tab of tabs) {
    const section = document.getElementById(tab.dataset.scroll);
    if (section && section.getBoundingClientRect().top <= line) current = tab;
  }
  // At the end of the screen the last section is the one in view (a short last section never reaches the top line).
  if (main.scrollTop + main.clientHeight >= main.scrollHeight - 1) current = tabs[tabs.length - 1];
  tabs.forEach(tab => {
    if (tab === current) tab.setAttribute('aria-current', 'true');
    else tab.removeAttribute('aria-current');
  });
  // The tab row slides sideways to keep the current tab in view (the reference's row does), once per change of tab.
  const row = current && current.closest('.store-tabs');
  if (row && current !== lastCurrentTab) {
    lastCurrentTab = current;
    // Centre the tab in the row: the boxes are read from the screen (offsetLeft would be measured from another positioned ancestor).
    const rowBox = row.getBoundingClientRect(), tabBox = current.getBoundingClientRect();
    row.scrollTo({left: Math.max(0, row.scrollLeft + (tabBox.left + tabBox.width / 2) - (rowBox.left + rowBox.width / 2)), behavior: 'auto'});
  }
}
let lastCurrentTab = null;
document.addEventListener('scroll', markCurrentTab, {capture: true, passive: true});

// The late pictures (the video's bag placeholder, see productCardHtml): a tile's picture is marked visible once the tile is in view (the scrolling
// screen clips it, and the observer knows that). The picture's own animation (shop.css) then holds the placeholder and fades the picture in.
const lateIo = typeof IntersectionObserver === 'function' ? new IntersectionObserver(entries => {
  entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('is-visible'); lateIo.unobserve(e.target); }
  });
}, {threshold: 0.5}) : null;
function watchLatePhotos() {
  if (!lateIo) return;
  document.querySelectorAll('.product-photo.is-late:not(.is-visible)').forEach(photo => {
    if (photo.dataset.watch) return;
    photo.dataset.watch = '1';
    lateIo.observe(photo);
  });
}
new MutationObserver(watchLatePhotos).observe(document.body, {childList: true, subtree: true});

// The store's hero shrinks as the screen scrolls: --hero-p runs from 0 (the top) to 1 (one token of space further down), and the CSS
// sizes the picture between its two token heights. The value is a unitless number; no pixel is written from script.
function tokenPx(name) {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}
function heroStep() {
  const main = document.getElementById('shop-main');
  const device = main && main.closest('.device');
  if (!device || !device.querySelector('.store-hero')) return;
  const from = tokenPx('--space-8'), to = tokenPx('--space-48');
  const p = Math.min(1, Math.max(0, (main.scrollTop - from) / (to - from)));
  device.style.setProperty('--hero-p', p.toFixed(3));
}
document.addEventListener('scroll', heroStep, {capture: true, passive: true});

// Any screen with a sticky band marks its frame is-stuck once the list has scrolled; the band then shows the chip-row shadow.
// A bottom sheet (components/shop-sheet.js) takes the focus when it draws. Escape closes it through its Close button, as a tap on the scrim does.
function sheetStep(app) {
  const sheet = app.querySelector('.shop-sheet .sheet');
  if (sheet && !sheet.contains(document.activeElement)) sheet.focus();
}
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  const close = document.querySelector('.shop-sheet .sheet-close');
  if (close) close.click();
});

function stickyStep() {
  const main = document.getElementById('shop-main');
  const device = main && main.closest('.device');
  if (!device) return;
  device.classList.toggle('is-stuck', main.scrollTop > 0);
  // A screen whose title is marked data-compact-after shows its condensed head (back and search on one row) once the title has scrolled out.
  const title = device.querySelector('[data-compact-after]');
  if (title) device.classList.toggle('is-compact', title.getBoundingClientRect().bottom <= main.getBoundingClientRect().top);
  // The chip row is stuck once it has reached the bottom of the head (the head is the sticky band above it). Its Promotions chip shows then.
  const head = device.querySelector('.sticky-band.is-top');
  const chips = device.querySelector('.sticky-band.is-chips');
  // The head's own bottom padding (8) sits between it and the stuck chip row, so the row is stuck within that gap.
  if (head && chips) device.classList.toggle('is-chips-stuck', chips.getBoundingClientRect().top <= head.getBoundingClientRect().bottom + parseFloat(getComputedStyle(head).paddingBottom) + 1);
}


document.addEventListener('scroll', stickyStep, {capture: true, passive: true});


// The three cards under a product or a basket page (R53, 17 Dec 2026): one build, so the two pages are the same. All text is copy.item.
// How you get it: pickup and delivery, from the offer's branch (os = scopeOf) and the pickup window's label.
export function getCardHtml(s, {os, pickupLabel}) {
  const c = s.copy.item, d = os.branchDelivery;
  const row = (ic, text, value, off = false) => `<li class="get-row${off ? ' is-off' : ''}">${shopIcon(ic)}<span class="get-text">${esc(text)}</span><span class="get-value">${esc(value)}</span></li>`;
  return `<section class="get-card" aria-label="${esc(c.modeLabel)}"><ul>` +
    row('walk', `${c.modePickup} ${String(pickupLabel).split(' · ').pop()}`, s.copy.store.free) +
    (d.offered ? row('bike', `${c.modeDelivery} ${d.minutes}`, os.firstOrder ? c.freeFirst : money(d.fee)) : row('bike', c.deliveryOff, '', true)) +
    `</ul></section>`;
}
// Dates: production date, expiry date and the shelf life as a bar (the item, or the basket's item that expires first).
export function datesCardHtml(s, item) {
  const c = s.copy.item, dt = datesOf(s, item), days = daysLeftOf(s, item.expires);
  return `<section class="get-card dates-card" aria-labelledby="dates-h"><h2 class="sr-only" id="dates-h">${esc(c.datesTitle)}</h2><ul>` +
    `<li class="get-row">${icon('calendar')}<span class="get-text">${esc(c.producedLabel)}</span><span class="get-value">${esc(dt.produced)}</span></li>` +
    `<li class="get-row">${icon('calendar')}<span class="get-text">${esc(c.expiresLabel)}</span><span class="get-value">${esc(dt.expires)}</span></li>` +
    `<li class="get-row"><span class="get-text">${esc(c.shelfLabel)}</span><span class="get-value">${esc(fill(c.shelfDays, {count: dt.shelfDays}))}</span></li>` +
    `<li class="get-row"><progress class="validity" max="100" value="${Math.max(1, Math.round(dt.share * 100))}" aria-label="${esc(fill(c.daysLeftBar, {count: days}))}"></progress></li></ul></section>`;
}
// The store: its logo with View store, Notify me of similar offers, and the Return policy (a disclosure).
export function sellerCardHtml(s, {os, logo, storeQuery, similarOn}) {
  const c = s.copy.item;
  return `<section class="get-card store-card" aria-label="${esc(os.brand || os.branch)}"><ul>` +
    `<li><a class="get-row seller-row" href="#" data-route-to="s78.store" data-query="${esc(storeQuery)}">${logoTileHtml(logo)}` +
    `<span class="get-text"><span>${esc([os.brand || os.branch, os.branchDistance].filter(Boolean).join(' · '))}</span><span class="product-meta">${esc(c.viewStore)}</span></span>${shopIcon('chevron')}</a></li>` +
    `<li><button class="get-row seller-row" type="button" data-set="similar=${similarOn ? '0' : '1'}" aria-pressed="${similarOn}">${shopIcon('bell')}<span class="get-text">${esc(c.notifySimilar)}</span>` +
    (similarOn ? `<span class="get-value">${esc(c.notifySimilarOn)}</span>` : shopIcon('chevron')) + `</button></li>` +
    `<li>${disclosureHtml({className: 'policy', summaryClass: 'get-row seller-row', label: c.returnPolicy, summary: `${shopIcon('info')}<span class="get-text">${esc(c.returnPolicy)}</span>${shopIcon('chevron')}`, items: `<p class="shop-intro">${esc(c.returnPolicyText)}</p>`})}</li></ul></section>`;
}
