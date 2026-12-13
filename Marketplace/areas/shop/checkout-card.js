// Add a payment method (flow 69, state s69.add-card). The prototype has no payment provider, so the screen says so and asks for no
// card number, expiry or security code. The one primary button is off, with the reason written under it.
import {mountShop} from '../../components/shop.js';
import {button, esc, footerPrimary} from '../../components/ui.js';

const PAYMENT = 's69.payment';

mountShop({
  defaultRoute: 's69.add-card',
  build: ({s}) => {
    const c = s.copy.checkout;
    return {
      tab: null,
      back: {route: PAYMENT, label: s.copy.shell.back},
      heading: c.cardTitle, main:
        `<section class="shop-notice" role="status"><p class="shop-notice-title">${esc(c.cardNoticeTitle)}</p>` +
        `<p class="shop-notice-text">${esc(c.cardNoticeText)}</p></section>` +
        `<div class="shop-actions">${footerPrimary(button({label: c.saveCard, variant: 'primary', disabled: true}), c.saveCardReason)}` +
        `${button({label: c.backToPayment, variant: 'secondary', route: PAYMENT})}</div>`,
    };
  },
});
