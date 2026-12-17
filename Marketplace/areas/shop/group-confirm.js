// Join the group (flow 71, state s71.group-confirm): the one screen for joining or starting a group (R55). See components/shop-group-confirm.js.
import {mountShop} from '../../components/shop.js';
import {buildJoin} from '../../components/shop-group-confirm.js';

mountShop({defaultRoute: 's71.group-confirm', build: buildJoin});
