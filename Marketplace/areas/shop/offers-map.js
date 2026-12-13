// The offers map (flow 80, states s80.offers-map and its named states): the live offers at the stores in range of the address, on a real street
// map, with a pin for each store that has offers, filter chips, a search, zoom and centre tools, and a row of store cards. Everything the screen
// shows comes from the URL (filter, zoom, q, branch) or the state's view, so a state opened by its URL and a click give the same map
// (components/shop-map.js). The tab bar's Map tab opens the default state.
import {mountShop} from '../../components/shop.js';
import {offersMainHtml, filterOf, zoomOf, placeOffersBand} from '../../components/shop-map.js';

mountShop({
  defaultRoute: 's80.offers-map',
  build: ({s, params, view, topActions}) => {
    // With a store in range the map is the screen under the header: the map card runs down to the tab bar, and its chips and store cards float over
    // it. With no store in range the shared empty state is an ordinary list page, with its own title and top bar.
    const full = s.nearby.length > 0;
    return {
      tab: 'map',
      cart: false,
      back: null,
      layout: 'list',
      top: !full,
      mainClass: full ? 'is-map' : '',
      main: offersMainHtml(s, {
        filter: filterOf(params, view),
        zoom: zoomOf(params, view),
        q: (params.get('q') || '').trim(),
        branch: params.get('branch') || view.branch || '',
        actions: topActions,
      }),
    };
  },
  afterDraw: () => placeOffersBand(document),
});
window.addEventListener('resize', () => placeOffersBand(document));
// The header's height depends on the font, which can finish after the first draw: measure again once the fonts are ready.
document.fonts?.ready.then(() => placeOffersBand(document));
