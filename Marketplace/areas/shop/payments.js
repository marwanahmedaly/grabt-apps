// Payment methods (flow 70, state s70.payments): the customer's saved payment methods, with the default marked (moved off the profile page). Checkout uses
// the default and lets the customer change it. Back to profile is the one primary.
import {mountShop, paymentListHtml} from '../../components/shop.js';
import {button, esc} from '../../components/ui.js';

const PROFILE = 's70.profile';

mountShop({
  defaultRoute: 's70.payments',
  build: ({s}) => {
    const c = s.copy.profile;
    return {
      tab: null,
      back: {route: PROFILE, label: s.copy.shell.back},
      heading: c.paymentsTitle,
      main: paymentListHtml(s.copy, s.account.methods) +
        `<div class="shop-actions">${button({label: c.backToProfile, variant: 'primary', route: PROFILE})}</div>`,
    };
  },
});
