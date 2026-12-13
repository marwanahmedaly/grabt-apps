// Help (flow 76, states s76.help, s76.faq, s76.contact, s76.terms and s76.privacy): the help hub with its four topics, and each topic. The
// topic is the state's view (topic). Every topic is one screen with its own name in the flows (no hidden flag). The text is in
// copy.help; the prototype's contact, terms and privacy are examples, and the copy says so.
import {mountShop, rowLinkHtml} from '../../components/shop.js';
import {button, esc, footerPrimary} from '../../components/ui.js';

const HELP = 's76.help';
const PROFILE = 's70.profile';
const TOPIC_ROUTES = {faq: 's76.faq', contact: 's76.contact', terms: 's76.terms', privacy: 's76.privacy'};

mountShop({
  defaultRoute: HELP,
  build: ({s, view, params}) => {
    const c = s.copy.help;
    const topic = view.topic || '';
    const back = topic in TOPIC_ROUTES ? {route: HELP, label: s.copy.shell.back} : {route: PROFILE, label: s.copy.shell.back};
    const toHelp = `<div class="shop-actions">${button({label: c.backToHelp, variant: 'primary', route: HELP})}</div>`;

    if (topic === 'faq') {
      // The questions open one by one (one column, a native disclosure).
      return {tab: null, back, heading: c.faqTitle, main:
        `<div class="faq-list">${c.faqItems.map(it => `<details class="faq-item"><summary>${esc(it.q)}</summary><p class="shop-intro">${esc(it.a)}</p></details>`).join('')}</div>` + toHelp};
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
      return {tab: null, back, heading: c.contactTitle, main: `<p class="shop-intro">${esc(c.contactText)}</p>` + field +
        `<div class="shop-actions">${send}${button({label: c.backToHelp, variant: 'secondary', route: HELP})}</div>`};
    }
    if (topic in TOPIC_ROUTES) {
      const [title, text] = {contact: [c.contactTitle, c.contactText], terms: [c.termsTitle, c.termsText], privacy: [c.privacyTitle, c.privacyText]}[topic];
      return {tab: null, back, heading: title, main: `<p class="shop-intro">${esc(text)}</p>` + toHelp};
    }
    // Contact is the help screen's one primary (the next step for someone who needs help); the topics are rows with a chevron, as the Profile's.
    const links = ['faq', 'terms', 'privacy'].map(k => rowLinkHtml(c[k], TOPIC_ROUTES[k])).join('');
    return {tab: null, back, heading: c.title, main:
      `<p class="shop-intro">${esc(c.intro)}</p>` +
      `<div class="shop-actions">${button({label: c.contact, variant: 'primary', route: TOPIC_ROUTES.contact})}</div>` +
      `<nav class="row-list" aria-label="${esc(c.title)}">${links}</nav>`};
  },
});
