// Cash discrepancy views (flow 47): the cashier's account and stock after approval and closing, the store manager's account, approved list, approval and history, and the closed receipt, print, sale and history views. A designed-page engine page; its states come from fixtures/cash-discrepancy-views.json.
import {mountDesigned} from '../../components/designed.js';

mountDesigned('cash-discrepancy-views', 'f47.diff-profile-approved');
