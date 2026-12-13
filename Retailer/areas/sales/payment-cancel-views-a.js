// Checkout payment cancellation, part A (flow 44): the request form, the review, pending, denied, approved and execute views, the card reversal checks, the cancelled, printed and closed register views, the cancellation record and activity, the register close count and review, the cashier's account and assigned stock, and the store manager's authority view. A designed-page engine page; its states come from fixtures/payment-cancel-views-a.json.
import {mountDesigned} from '../../components/designed.js';

mountDesigned('payment-cancel-views-a', 'f44.pca-reversed');
