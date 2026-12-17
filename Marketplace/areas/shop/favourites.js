// Favourite offers (flow 70, state s70.favourites, slide 18): the offers the customer saved with the heart, with the quick filters. It moved off the Account
// page so the menu is one list.
import {mountShop, productCardHtml, quickFiltersHtml} from '../../components/shop.js';
import {sortItems, itemByCode} from '../../components/shop-data.js';
import {button, emptyBlock, esc} from '../../components/ui.js';

const PROFILE = 's70.profile';
const DISCOVER = 's65.discover';

mountShop({
  defaultRoute: 's70.favourites',
  build: ({found, s, params}) => {
    const c = s.copy.profile;
    const fsort = params.get('fsort') || (found && found.state.view && found.state.view.fsort) || 'recommended';
    // The favourites follow the heart toggles (the fav parameter, see components/shop.js), so a removed item leaves this list.
    const favourites = sortItems(s.favs.map(code => itemByCode(s, code)).filter(Boolean), fsort, s.today);
    return {tab: null, back: {route: PROFILE, label: s.copy.shell.back}, heading: c.favouritesTitle, main: favourites.length === 0
      ? emptyBlock({title: c.favouritesEmpty, text: c.favouritesEmptyText, action: `<div class="shop-actions">${button({label: c.discover, variant: 'primary', route: DISCOVER})}</div>`})
      : (favourites.length > 1 || fsort !== 'recommended' ? quickFiltersHtml(s.copy.discover, {param: 'fsort', value: fsort}) : '') +
        `<h2 class="sr-only">${esc(c.favourites)}</h2><div class="product-list">${favourites.map(it => productCardHtml(s, it, 'favourites')).join('')}</div>`};
  },
});
