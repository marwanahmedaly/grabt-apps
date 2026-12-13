// Checkout split payment, part B (flow 44): the cashier's My account and Assigned stock views during a split payment, the card and cash allocation states, the reconciliation states, and the paid and closed-register views. A designed-page engine page; its states come from fixtures/split-payment-views-b.json.
import {mountDesigned} from '../../components/designed.js';

mountDesigned('split-payment-views-b', 'f44.spb-allocation-excess-tender-profile');
