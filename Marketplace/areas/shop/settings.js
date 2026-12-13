// Settings (flow 77, states s77.settings and s77.settings-off): the signed-in example customer and the order updates switch. The switch is
// in the URL (updates=on or off), so the same screen shows by URL and after a click. Save settings goes back to the profile with a notice.
// Help and Sign out are on the profile.
import {mountShop} from '../../components/shop.js';
import {button, switchRow, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {notificationPrefsOf, saveNotificationPrefs} from '../../components/shop-data.js';

const SETTINGS = 's77.settings';
const PROFILE = 's70.profile';

mountShop({
  defaultRoute: SETTINGS,
  build: ({params, s, view}) => {
    const c = s.copy.settings;
    // Three switches (orders, groups, deals), each a URL parameter; a change is kept for this tab, and the notifications feed leaves out what is off.
    const saved = notificationPrefsOf();
    const pref = (name, key) => (params.has(name) ? params.get(name) !== 'off' : (view[name] !== undefined ? view[name] !== 'off' : saved[key]));
    const prefs = {orders: pref('updates', 'orders'), groups: pref('groupUpdates', 'groups'), deals: pref('dealUpdates', 'deals')};
    if (params.has('updates') || params.has('groupUpdates') || params.has('dealUpdates')) saveNotificationPrefs(prefs);
    const on = prefs.orders;
    return {
      tab: 'profile',
      back: {route: PROFILE, label: s.copy.shell.back},
      heading: c.title, main:
        `<section class="shop-section" aria-labelledby="acc-h"><h2 class="shop-h2" id="acc-h">${esc(c.account)}</h2>` +
        `<p class="identity-text">${esc(fill(c.signedIn, {name: s.account.customer.name}))}</p></section>` +
        `<section class="shop-section" aria-labelledby="notif-h"><h2 class="shop-h2" id="notif-h">${esc(c.notifications)}</h2>` +
        switchRow({label: c.updatesLabel, helper: c.updatesHelp, checked: on, set: `updates=${on ? 'off' : 'on'}`, key: 'updates'}) +
        switchRow({label: c.groupUpdatesLabel, helper: c.groupUpdatesHelp, checked: prefs.groups, set: `groupUpdates=${prefs.groups ? 'off' : 'on'}`, key: 'groupUpdates'}) +
        switchRow({label: c.dealUpdatesLabel, helper: c.dealUpdatesHelp, checked: prefs.deals, set: `dealUpdates=${prefs.deals ? 'off' : 'on'}`, key: 'dealUpdates'}) +
        `</section>` +
        `<div class="shop-actions">${button({label: c.save, variant: 'primary', route: PROFILE, query: {notice: 'settingsSaved'}})}</div>`,
    };
  },
});
