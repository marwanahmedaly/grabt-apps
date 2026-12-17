// Settings (flow 77, states s77.settings and s77.settings-off): the signed-in example customer and the order updates switch. The switch is
// in the URL (updates=on or off), so the same screen shows by URL and after a click. Save settings goes back to the profile with a notice.
// Help and Sign out are on the profile.
import {mountShop} from '../../components/shop.js';
import {switchRow, esc, fact} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {notificationPrefsOf, saveNotificationPrefs} from '../../components/shop-data.js';

import {shopLang} from '../../components/shop-lang.js';

const SETTINGS = 's77.settings';
// One language choice: the chosen one is marked (aria-current), the other sets lang. The label stays in its own language so it can be found from either.
const langChoiceHtml = (code, label, current) => code === current
  ? `<span class="seg is-on" aria-current="true" lang="${code}">${esc(label)}</span>`
  : `<button class="seg" type="button" data-set="lang=${code}" lang="${code}">${esc(label)}</button>`;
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
    const notifOnly = (view.topic || '') === 'notifications';
    const langHtml =
        // The language of the shop (17 Dec 2026): English or Arabic. The choice is kept by components/shop-lang.js and the page reads right to left in Arabic.
        `<section class="shop-section" aria-labelledby="lang-h"><h2 class="shop-h2" id="lang-h">${esc(c.language)}</h2>` +
        `<div class="mode-group"><div class="segmented" role="group" aria-label="${esc(c.language)}">` +
        langChoiceHtml('en', c.langEnglish, shopLang(params)) + langChoiceHtml('ar', c.langArabic, shopLang(params)) + `</div></div>` +
        `<p class="field-help">${esc(c.languageHelp)}</p></section>` +
        // Country and currency (Slides item 11): the country decides the stores and the currency; both are shown, set by the system.
        `<section class="shop-section" aria-labelledby="country-h"><h2 class="shop-h2" id="country-h">${esc(c.country)}</h2>` +
        `<dl class="shop-facts">${fact(c.country, c.countryValue)}${fact(c.currency, c.currencyValue)}</dl><p class="field-help">${esc(c.countryHelp)} ${esc(c.currencyHelp)}</p></section>`;
    const notifHtml =
        `<section class="shop-section" aria-labelledby="notif-h"><h2 class="sr-only" id="notif-h">${esc(c.notifications)}</h2>` +
        `<div class="switch-list">` + switchRow({label: c.updatesLabel, helper: c.updatesHelp, checked: on, set: `updates=${on ? 'off' : 'on'}`, key: 'updates'}) +
        switchRow({label: c.groupUpdatesLabel, helper: c.groupUpdatesHelp, checked: prefs.groups, set: `groupUpdates=${prefs.groups ? 'off' : 'on'}`, key: 'groupUpdates'}) +
        switchRow({label: c.dealUpdatesLabel, helper: c.dealUpdatesHelp, checked: prefs.deals, set: `dealUpdates=${prefs.deals ? 'off' : 'on'}`, key: 'dealUpdates'}) +
        `</div><p class="field-help">${esc(c.autoSave)}</p></section>`;
    return {
      tab: null,
      back: {route: PROFILE, label: s.copy.shell.back},
      heading: notifOnly ? c.notificationsTitle : c.langTitle, main: notifOnly ? notifHtml : langHtml,
    };
  },
});
