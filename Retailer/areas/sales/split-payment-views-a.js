// Checkout split payment, part A (flow 44): the cash remainder, card and allocation checks, the closing count, receipts, paid records and the cashier's account and stock views. A designed-page engine page; its states come from fixtures/split-payment-views-a.json.
import {mountDesigned} from '../../components/designed.js';

mountDesigned('split-payment-views-a', 'f44.spa-cash10');
