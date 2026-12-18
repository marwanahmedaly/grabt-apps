// Help (flow 76, states s76.help, s76.faq, s76.contact, s76.terms and s76.privacy): the help hub with its four topics, and each topic. The
// topic is the state's view (topic). Every topic is one screen with its own name in the flows (no hidden flag). The text is in
// copy.help; the prototype's contact, terms and privacy are examples, and the copy says so.
import {mountShop, rowLinkHtml} from '../../components/shop.js';
import {button, esc, footerPrimary} from '../../components/ui.js';
import {chatOfShopper, shopperSays, chatSeen, LINK_TODAY} from '../../components/grabt-link.js';

const HELP = 's76.help';
const PROFILE = 's70.profile';
const POLICIES = 's76.policies';
const POLICY_TOPICS = ['returns', 'privacy', 'terms'];
const TOPIC_ROUTES = {faq: 's76.faq', policies: POLICIES, contact: 's76.contact', terms: 's76.terms', privacy: 's76.privacy', returns: 's76.returns', chat: 's76.chat'};

mountShop({
  defaultRoute: HELP,
  build: ({s, view, params}) => {
    const c = s.copy.help;
    const topic = view.topic || '';
    // A topic opened from the Account menu (from=profile) goes back there; one opened from the Help hub goes back to it.
    const fromProfile = params.get('from') === 'profile' || view.from === 'profile';
    // A policy opened from Policies goes back to it; everything else goes back to the Account.
    const back = POLICY_TOPICS.includes(topic) && !fromProfile ? {route: POLICIES, label: s.copy.shell.back} : {route: PROFILE, label: s.copy.shell.back};
    // Policies: one list of the three policies (R56).
    if (topic === 'policies') {
      return {tab: null, back, heading: c.policiesTitle, main: `<p class="shop-intro">${esc(c.policiesIntro)}</p><nav class="row-list" aria-label="${esc(c.policiesTitle)}">` +
        POLICY_TOPICS.map(k => rowLinkHtml(k === 'returns' ? s.copy.profile.returnsRow : k === 'privacy' ? s.copy.profile.privacyRow : c.termsTitle, TOPIC_ROUTES[k])).join('') + `</nav>`};
    }
    // FAQ, and the Help route the info links of the shop open (the hub is gone: it only repeated the Account rows).
    if (topic === 'faq' || topic === '' || !(topic in TOPIC_ROUTES || POLICY_TOPICS.includes(topic) || topic === 'contact' || topic === 'chat')) {
      // The questions open one by one (one column, a native disclosure).
      return {tab: null, back, heading: topic === 'faq' ? c.faqTitle : c.faqTitleHelp, main:
        `<div class="faq-list">${c.faqItems.map(it => `<details class="faq-item"><summary>${esc(it.q)}</summary><p class="shop-intro">${esc(it.a)}</p></details>`).join('')}</div>`};
    }
    // Contact: a message form. Send message is off until there are 10 characters (a shorter text is a field error and stays); it goes back to Help with a notice.
    if (topic === 'contact') {
      const draft = params.has('message') ? params.get('message') : (view.message || '');
      const n = draft.trim().length;
      const short = n > 0 && n < 10;
      const field = `<div class="form-field${short ? ' has-error' : ''}"><label for="message">${esc(c.contactLabel)}</label>` +
        `<textarea class="input" id="message" data-param="message" data-key="message" rows="5"${short ? ' aria-invalid="true"' : ''} aria-describedby="message-help">${esc(draft)}</textarea>` +
        `<p class="${short ? 'field-error' : 'field-help'}" id="message-help">${esc(short ? c.contactTooShort : c.contactNote)}</p></div>`;
      const send = n >= 10
        ? button({label: c.contactSend, variant: 'primary', route: HELP, query: {notice: 'contactSent', message: ''}})
        : footerPrimary(button({label: c.contactSend, variant: 'primary', disabled: true}), short ? '' : c.contactTooShort);
      return {tab: null, back, heading: c.contactTitle, main: `<p class="shop-intro">${esc(c.contactText)}</p>` +
        `<div class="form-stack">${field}<div class="shop-actions">${send}</div></div>`};
    }
    // Chat: one conversation with Grabt, kept in the shared chat store. What the customer writes reaches the Brain (Requests, Messages) and Grabt's answers
    // come back here; a chat Grabt closed stays readable and the next message starts a new one.
    if (topic === 'chat') {
      const me = s.account.customer.name;
      const sent = params.get('send');
      let chat = chatOfShopper(me);
      if (sent && sent.trim()) {
        const open = chat && chat.status !== 'closed' ? chat : null, lastLine = open && open.thread[open.thread.length - 1];
        if (!(lastLine && lastLine.from === 'shopper' && lastLine.text === sent.trim())) { shopperSays(me, 'SA', sent.trim(), LINK_TODAY, new Date().toTimeString().slice(0, 5)); chat = chatOfShopper(me); }
      }
      if (chat) chatSeen(chat.id);
      const lines = chat ? chat.thread.map(l => ({from: l.from === 'shopper' ? 'me' : 'support', text: l.text})) : [{from: 'support', text: c.chatGreeting}];
      const draft = params.has('msg') ? params.get('msg') : (view.msg || '');
      const bubbles = lines.map(m => `<li class="chat-line is-${m.from}"><p class="product-meta">${esc(m.from === 'me' ? c.chatYou : c.chatSupport)}</p><p class="chat-text" dir="auto">${esc(m.text)}</p></li>`).join('');
      const note = chat && chat.status === 'closed' ? c.chatClosed : chat && chat.status === 'new' ? c.chatWaiting : c.chatIntro;
      return {tab: null, back, heading: c.chatTitle, main: `<p class="shop-intro">${esc(note)}</p><ul class="chat-list" aria-live="polite">${bubbles}</ul>` +
        `<div class="form-stack"><div class="form-field"><label for="msg">${esc(c.chatLabel)}</label><textarea class="input" id="msg" data-param="msg" data-key="msg" rows="3">${esc(draft)}</textarea></div>` +
        `<div class="shop-actions">${button({label: c.chatSend, variant: 'primary', route: 's76.chat', query: {send: draft, msg: ''}, disabled: !draft.trim()})}</div></div>`};
    }
    if (topic in TOPIC_ROUTES) {
      const [title, text] = {contact: [c.contactTitle, c.contactText], terms: [c.termsTitle, c.termsText], privacy: [c.privacyTitle, c.privacyText], returns: [c.returnsTitle, c.returnsText]}[topic];
      return {tab: null, back, heading: title, main: `<p class="shop-intro">${esc(text)}</p>`};
    }
  },
});
