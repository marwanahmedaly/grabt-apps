// Report an issue (flow 74, states s74.report and s74.report-short): the customer describes what went wrong with an order. The text is kept in
// the URL while it is typed (details=), so it survives a re-draw. Send report is off until the text has at least 10 characters; a shorter
// text is a field error, and the text stays. A sent report goes back to the order with a notice; the store and Grabt read it.
import {mountShop} from '../../components/shop.js';
import {button, emptyBlock, esc, footerPrimary} from '../../components/ui.js';
import {fill} from '../../components/discount.js';

const ORDER = 's73.order';
const ORDERS = 's72.orders';
const MIN_LENGTH = 10;

mountShop({
  defaultRoute: 's74.report',
  build: ({params, s, view}) => {
    const c = s.copy.report;
    const id = params.get('id') || view.id || '';
    const order = s.orders.find(o => o.id === id) || null;
    const back = {route: ORDER, label: s.copy.shell.back, query: {id}};
    if (!order) {
      return {tab: null, back, heading: c.title, main: emptyBlock({
        title: s.copy.orders.notFoundTitle,
        text: s.copy.orders.notFoundText,
        action: `<div class="shop-actions">${button({label: s.copy.orders.backToOrders, variant: 'primary', route: ORDERS})}</div>`,
      })};
    }
    const kind = params.has('kind') ? params.get('kind') : (view.kind || '');
    // What it is about: a choice of four (optional), so a customer can start with a tap before typing.
    const kinds = `<section class="shop-section" aria-labelledby="kind-h"><h2 class="shop-h2" id="kind-h">${esc(c.kindLabel)}</h2><div class="shop-chip-row">${
      c.kinds.map(k => `<button class="shop-chip${k.value === kind ? ' is-on' : ''}" type="button" data-set="kind=${esc(k.value)}" aria-pressed="${k.value === kind}">${esc(k.label)}</button>`).join('')}</div></section>`;
    const draft = params.has('details') ? params.get('details') : (view.details || '');
    const n = draft.trim().length;
    const short = n > 0 && n < MIN_LENGTH;
    const field = `<div class="form-field${short ? ' has-error' : ''}"><label for="details">${esc(c.label)}</label>` +
      `<textarea class="input" id="details" data-param="details" data-key="details" rows="5"${short ? ' aria-invalid="true"' : ''}` +
      ` aria-describedby="details-help">${esc(draft)}</textarea>` +
      `<p class="${short ? 'field-error' : 'field-help'}" id="details-help">${esc(short ? c.tooShort : c.helper)}</p></div>`;
    const send = n >= MIN_LENGTH
      ? button({label: c.send, variant: 'primary', route: ORDER, query: {id, notice: 'reportNoted', kind, details: draft.trim()}})
      : footerPrimary(button({label: c.send, variant: 'primary', disabled: true}), short ? '' : c.reason);
    return {
      tab: null,
      back,
      heading: c.title,
      main: `<p class="shop-intro">${esc(fill(c.intro, {id}))}</p>` + kinds + `<div class="form-stack">${field}<div class="shop-actions">${send}</div></div>`,
    };
  },
});
