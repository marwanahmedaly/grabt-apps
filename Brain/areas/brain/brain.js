// The Brain: one page, many named states (flows-brain.json). A button that changes something opens its state with do=…; the change is made
// once, the address is cleaned (so Back or a reload never makes it twice) and the page says what happened.
import {mount, currentParams} from '../../components/app.js';
import {toast, dialog} from '../../components/ui.js';
import {bindStrip, goOutside, inside} from '../../components/inside.js';
import {bindDates} from '../team/team-frame.js';
import * as B from '../../components/brain-data.js';
import {buildFrame, markMenu, nothing, wordButton} from './frame.js';
import {homePage} from './home.js';
import {storesPage, storePage, typesPage, typePage, customTypesPage} from './stores.js';
import {moneyPage, payoutPage, adsPage, analyticsPage} from './money.js';
import {requestsPage, messagePage, demoPage, applicationPage} from './requests.js';
import {chatsPage} from './chats.js';
import {marketPage, listingPage, orderPage, deliveryPage, driverPage, officePage, closingPage, shoppersPage, shopperPage, complaintPage} from './market.js';
import {teamPage, messagesPage, settingsPage, activityPage} from './admin.js';
import {formPage, formOf, valuesOf} from './forms.js';

// route: [page, the area of the menu it belongs to]
const PAGES = {
  'b.home': [homePage, 'home'], 'b.stores': [storesPage, 'stores'], 'b.store': [storePage, 'stores'], 'b.types': [typesPage, 'stores'], 'b.type': [typePage, 'stores'], 'b.types-custom': [customTypesPage, 'stores'],
  'b.requests': [requestsPage, 'requests'], 'b.message': [messagePage, 'requests'], 'b.chats': [chatsPage, 'requests'], 'b.demo': [demoPage, 'requests'], 'b.application': [applicationPage, 'requests'],
  'b.market': [marketPage, 'market'], 'b.listing': [listingPage, 'market'], 'b.order': [orderPage, 'delivery'],
  'b.delivery': [deliveryPage, 'delivery'], 'b.driver': [driverPage, 'delivery'], 'b.office': [officePage, 'delivery'], 'b.closing': [closingPage, 'delivery'], 'b.shoppers': [shoppersPage, 'shoppers'], 'b.shopper': [shopperPage, 'shoppers'], 'b.complaint': [complaintPage, 'shoppers'],
  'b.money': [moneyPage, 'money'], 'b.payout': [payoutPage, 'money'], 'b.ads': [adsPage, 'ads'], 'b.analytics': [analyticsPage, 'analytics'],
  'b.team': [teamPage, 'team'], 'b.messages': [messagesPage, 'messages'], 'b.settings': [settingsPage, 'settings'], 'b.activity': [activityPage, 'activity'], 'b.form': [formPage, ''],
};
const TITLES = {home: 'Home', stores: 'Stores', requests: 'Requests', market: 'Marketplace', delivery: 'Delivery', shoppers: 'Shoppers', money: 'Money', ads: 'Ads', analytics: 'Analytics', team: 'Team', messages: 'Messages', settings: 'Settings', activity: 'Activity'};
const AREA_OF_FORM = {chatpass: 'requests', store: 'stores', details: 'stores', branch: 'stores', person: 'stores', note: 'stores', suspend: 'stores', trial: 'stores', payment: 'money', balance: 'money', enter: 'stores', paid: 'money', failed: 'money', reject: 'money', reply: 'requests', demo: 'requests', appnote: 'requests', assign: 'delivery', undelivered: 'delivery', cancel: 'delivery', driver: 'delivery', point: 'delivery', remove: 'market', pause: 'market', block: 'shoppers', refund: 'shoppers', answer: 'shoppers', norefund: 'shoppers', ad: 'ads', send: 'messages', member: 'team', role: 'team', fees: 'settings', tiers: 'settings', share: 'settings', service: 'settings', plans: 'settings', commission: 'stores', officeshare: 'delivery', office: 'delivery', settle: 'delivery', delivery: 'settings', payments: 'settings', pricing: 'settings', city: 'settings', job: 'settings'};

// What a button does, by the state it opens and its do= word: [action, what to say].
function act(route, p) {
  const id = p.get('id'), to = p.get('to'), word = p.get('do');
  const table = {
    remind: () => [B.remind(id), 'Reminder sent.'],
    reopen: () => [B.reopenStore(id), 'Store reopened.'],
    branch: () => [B.setBranch(id, p.get('name'), to), to === 'open' ? 'Branch opened.' : 'Branch closed.'],
    person: () => [B.setPerson(id, p.get('name'), to), to === 'again' ? 'Invitation sent again.' : to === 'inactive' ? 'Access removed.' : 'Access given back.'],
    approve: () => [B.approvePayout(id), 'Payout approved. Send it, then mark it paid.'],
    closeweek: () => { const r = B.closeWeek(id); return [r, 'Week closed. Record the money when it arrives.', r.id]; },
    office: () => [B.setOffice(id, to), to === 'suspended' ? 'Office suspended.' : 'Office let back.'],
    retry: () => [B.retryPayout(id), 'Ready to send again.'],
    close: () => [B.closeMessage(id), 'Message closed.'],
    chattake: () => [B.takeChatBy(id), 'You have this chat.'],
    chatsay: () => [B.sayInChat(id, p.get('mode') === 'note' ? 'note' : 'reply', p.get('draft') || ''), p.get('mode') === 'note' ? 'Note added.' : 'Answer sent. The shopper sees it in the chat.'],
    chatclose: () => [B.closeChatBy(id), 'Chat closed.'],
    chatreopen: () => [B.reopenChatBy(id), 'Chat open again.'],
    demo: () => [B.setDemo(id, to), to === 'done' ? 'Demo done.' : 'Request cancelled.'],
    app: () => [B.setApplication(id, to), 'Application updated.'],
    ad: () => [B.setAd(id, to), to === 'off' ? 'Ad turned off.' : to === 'ended' ? 'Ad ended.' : 'Ad turned on.'],
    adplan: () => [B.setAdPlan(id, to), to === 'active' ? 'Ad plan started.' : 'Ad plan cancelled.'],
    offer: () => [B.setOffer(id, to), to === 'showing' ? 'Offer showing again.' : to === 'paused' ? 'Offer paused.' : 'Offer ended.'],
    rating: () => [B.setRating(id, to), to === 'hidden' ? 'Rating hidden.' : 'Rating showing.'],
    clear: () => [B.clearFlag(id), 'Photo checked. The listing stays.'],
    listing: () => [B.setListing(id, to), 'Listing showing again.'],
    delivered: () => [B.setDelivered(id, true), 'Order delivered.'],
    driver: () => [B.setDriver(id, to), to === 'suspended' ? 'Driver suspended.' : 'Driver let back.'],
    point: () => [B.setStart(id, to === 'on'), 'Start point updated.'],
    unblock: () => [B.setShopper(id, 'active'), 'Shopper unblocked.'],
    member: () => [B.setMember(id, {status: to}), to === 'inactive' ? 'Access removed.' : 'Access given back.'],
    drop: () => [B.dropMessage(id), 'Message removed.'],
    city: () => [B.setCity(id, to === 'on'), 'City updated.'],
  };
  return table[word] ? table[word]() : null;
}

let said = '', refused = '';
function clean(url) { history.replaceState(null, '', url); }

// Makes the change the address asks for, once. Returns false when the page has moved somewhere else.
function perform(route, params) {
  if (!params.has('do')) return true;
  // The shopper app, in this tab, so it reads what was just changed here.
  if (params.get('do') === 'shopper') { clean(new URL(`?state=b.store&id=${params.get('id')}`, location.href)); location.assign('../shop/store.html?store=OLY'); return false; }
  const url = new URL(location.href);
  if (route === 'b.form') {
    const form = formOf(params);
    url.searchParams.delete('do'); url.searchParams.delete('err'); url.searchParams.delete('bad');
    if (!form) { clean(url); return true; }
    const v = valuesOf(form, params);
    const r = B.may(form.need) ? form.save(v) : {error: `Only ${B.whoMay(form.need)} can do this.`};
    if (r.error) {
      url.searchParams.set('err', r.error);
      if (r.field) url.searchParams.set('bad', r.field);
      if (r.ask) url.searchParams.set('ask', '1');
      clean(url);
      return true;
    }
    const next = form.after(r, v);
    if (next.url) { location.assign(next.url); return false; }
    said = next.say;
    const to = new URL(location.pathname, location.origin);
    to.searchParams.set('state', next.route);
    Object.entries(next.query || {}).forEach(([k, x]) => to.searchParams.set(k, x));
    // The form leaves the history, so Back goes to the page it was opened from.
    clean(to);
    window.dispatchEvent(new Event('grabt:state'));
    return false;
  }
  const result = act(route, params);
  for (const key of ['do', 'to', 'name', 'draft']) url.searchParams.delete(key);
  // These pages are about one record, which stays in the address; a list does not keep the row's id.
  if (['b.stores', 'b.money', 'b.ads', 'b.market', 'b.delivery', 'b.team', 'b.messages', 'b.settings'].includes(route)) url.searchParams.delete('id');
  if (result?.[2]) url.searchParams.set('id', result[2]);
  clean(url);
  if (result) { const [r, words] = result; if (r.error) refused = r.error; else said = words; }
  return true;
}

let framed = '';
function render({route, params}) {
  // A person of Grabt who is back here has left the client's store.
  if (inside()) { const v = inside(); B.leaveStore(v.store, v.reason); goOutside(); }
  if (!perform(route, params)) return;
  const now = currentParams();
  const [page, area] = PAGES[route] || [homePage, 'home'];
  const mine = route === 'b.form' ? AREA_OF_FORM[now.get('f')] || 'home' : area;
  const key = `${B.me().id}`;
  if (framed !== key || !document.getElementById('content')) { buildFrame(mine); framed = key; bindDates(); }
  const content = document.getElementById('content');
  const allowed = B.areas().includes(mine) || (route === 'b.order' && B.areas().includes('market')) || route === 'b.form';
  content.innerHTML = allowed ? page(now) : `<div class="list-page">${nothing('Your role cannot open this', `You are signed in as ${B.me().name}. Use Switch person to change.`, wordButton('Back to Home', 'b.home'))}</div>`;
  if (refused) content.insertAdjacentHTML('beforeend', dialog({id: 'refused', title: 'Not done', body: `<p>${refused.replace(/[<>&]/g, '')}</p>`, actions: '<button class="btn btn-secondary" type="button" data-dialog-close data-initial>Close</button>'}));
  markMenu(mine);
  const slot = document.getElementById('toast-slot');
  if (now.get('saved') === 'left') { said = 'You left the store.'; const u = new URL(location.href); u.searchParams.delete('saved'); clean(u); }
  slot.innerHTML = said ? toast(said) : refused ? `<div class="notice is-danger" role="alert"><div class="notice-words"><p class="alert-title">Not done</p><p class="alert-text">${refused.replace(/[<>&]/g, '')}</p></div></div>` : '';
  document.getElementById('refused')?.remove();
  said = ''; refused = '';
  document.title = `${TITLES[mine] || 'Home'} · Grabt Brain`;
  if (document.body.dataset.at !== route) { window.scrollTo(0, 0); document.body.dataset.at = route; }
  document.body.dataset.ready = 'true';
}

// Home's "See all".
document.addEventListener('click', e => {
  const all = e.target.closest('.home-all'); if (!all) return;
  const more = document.querySelector('.home-work.is-more'); if (!more) return;
  more.hidden = !more.hidden; all.setAttribute('aria-expanded', String(!more.hidden));
  all.textContent = more.hidden ? `See all ${more.parentElement.querySelectorAll('.dash-row').length}` : 'Show fewer';
});
bindStrip();
await B.loadStoreCatalog();
mount({defaultRoute: 'b.home', render, flows: 'flows-brain.json'});
