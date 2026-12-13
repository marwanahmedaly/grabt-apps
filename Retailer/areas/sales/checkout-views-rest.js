// Checkout views (flow 44, rest of the frames): the basket with no lines, add product, cash tender, card payment states, the cashier's account and stock views, and the register count with its discard question. A designed-page engine page; its states come from fixtures/checkout-views-rest.json.
import {mountDesigned} from '../../components/designed.js';

mountDesigned('checkout-views-rest', 'f44.ckr-checkout-empty');
