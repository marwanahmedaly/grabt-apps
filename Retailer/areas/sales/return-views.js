// Customer return for refund (flow 45): the prepare, discard, register summary, request detail, goods receipt, refund receipt, register close and store manager refund review views. A designed-page engine page; its states come from fixtures/return-views.json.
import {mountDesigned} from '../../components/designed.js';

mountDesigned('return-views', 'f45.ret-find-required');
