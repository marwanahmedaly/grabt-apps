// Payment method (flow 69, state s69.methods): the saved payment methods as a radio group, opened from Pay with Change. The default is chosen unless the
// URL names one (method=ID); Use this method goes back to Pay with it, and Add a card goes to the add-card screen.
import {mountShop} from '../../components/shop.js';
import {button, esc} from '../../components/ui.js';
import {methodOptionsHtml, methodOf, methodFor} from '../../components/shop-checkout.js';
import {chosenModesView} from '../../components/shop-data.js';

const PAYMENT = 's69.payment';
const CARD = 's69.add-card';

mountShop({
  defaultRoute: 's69.methods',
  build: ({s, params, view}) => {
    const c = s.copy.checkout;
    const selected = methodOf(s, params.get('method') || view.method || '').id;
    // The market being paid is delivered or collected: cash is worded for it.
    const shown = chosenModesView(s).stores.get(params.get('store') || view.store || '');
    const mode = shown ? shown.mode : (params.get('mode') || view.mode || 'pickup');
    return {
      tab: null,
      back: {route: PAYMENT, label: s.copy.shell.back, query: {method: selected}},
      heading: c.methodsTitle, main:
        `<p class="shop-intro">${esc(c.paymentText)}</p>` +
        `<section class="shop-section" aria-labelledby="method-h"><h2 class="sr-only" id="method-h">${esc(s.copy.profile.paymentMethods)}</h2>` +
        methodOptionsHtml(s.copy, s.account.methods.map(m => methodFor(m, mode)), selected) + `</section>` +
        `<div class="shop-actions">${button({label: c.useMethod, variant: 'primary', route: PAYMENT, query: {method: selected}})}` +
        `${button({label: c.addCard, variant: 'secondary', route: CARD})}</div>`,
    };
  },
});
