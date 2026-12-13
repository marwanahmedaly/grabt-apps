// Sign-in (flow 66, states s66.*): an example customer continues with no password. The prototype creates no real account.
// The mode is the state's view: signin, busy (signing in), error, or signup.
import {mountShop} from '../../components/shop.js';
import {button, alert, esc} from '../../components/ui.js';

const SIGNIN = 's66.signin';
const SIGNUP = 's66.signup';
const PROFILE = 's70.profile';
const HOME = 's65.home';

// What the app is for, above the sign-in choices: the product in one line and three steps.
function valueHtml(c) {
  return `<section class="value-block"><h2 class="shop-h2">${esc(c.valueTitle)}</h2><p class="shop-intro">${esc(c.valueText)}</p>` +
    `<ol class="group-how"><li>${esc(c.step1)}</li><li>${esc(c.step2)}</li><li>${esc(c.step3)}</li></ol></section>`;
}

function signinMain(s, mode) {
  const c = s.copy.signin;
  if (mode === 'signup') {
    return `<p class="shop-intro">${esc(c.signupText)}</p>` +
      `<div class="shop-actions">${button({label: c.signupPrimary, variant: 'primary', route: PROFILE})}` +
      `${button({label: c.back, variant: 'secondary', route: SIGNIN})}</div>`;
  }
  const head = valueHtml(c) + `<p class="shop-intro">${esc(c.intro)}</p>`;
  if (mode === 'busy') {
    return head + `<div class="shop-actions">${button({label: c.busy, variant: 'primary', busy: true, disabled: true})}</div>`;
  }
  if (mode === 'error') {
    return head + alert({title: c.errorTitle, text: c.errorText}) +
      `<div class="shop-actions">${button({label: c.retry, variant: 'primary', route: SIGNIN})}` +
      `${button({label: c.secondary, variant: 'secondary', route: SIGNUP})}</div>`;
  }
  return head + `<div class="shop-actions">${button({label: c.primary, variant: 'primary', route: PROFILE})}` +
    `${button({label: c.secondary, variant: 'secondary', route: SIGNUP})}${button({label: c.browse, variant: 'secondary', route: HOME})}</div>`;
}

mountShop({
  defaultRoute: SIGNIN,
  build: ({found, s}) => {
    const mode = (found && found.state.view && found.state.view.mode) || 'signin';
    return {tab: null, heading: mode === 'signup' ? s.copy.signin.signupTitle : s.copy.signin.title, main: signinMain(s, mode)};
  },
});
