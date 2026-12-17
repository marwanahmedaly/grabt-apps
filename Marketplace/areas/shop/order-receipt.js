// Receipt (flow 73, state s73.receipt): a collected order's items, its figures and its pickup code, for the customer's records. The figures
// come from the order's lines and the items' approved prices. Back goes to the order.
import {mountShop} from '../../components/shop.js';
import {button, emptyBlock, esc, fact} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {orderTotals} from '../../components/shop-data.js';
import {orderWhereOf, vatOf, VAT_PERCENT, timeOf} from '../../components/shop-orders.js';
import {methodOf, orderLinesHtml, totalsFactsHtml} from '../../components/shop-checkout.js';

const ORDER = 's73.order';
const ORDERS = 's72.orders';

mountShop({
  defaultRoute: 's73.receipt',
  build: ({params, s, view}) => {
    const c = s.copy.orders;
    const id = params.get('id') || view.id || '';
    const order = s.orders.find(o => o.id === id) || null;
    const back = {route: ORDER, label: s.copy.shell.back, query: {id}};
    if (!order) {
      return {tab: null, back: {route: ORDERS, label: s.copy.shell.back}, main: emptyBlock({
        title: c.notFoundTitle,
        text: c.notFoundText,
        action: `<div class="shop-actions">${button({label: c.backToOrders, variant: 'primary', route: ORDERS})}</div>`,
      })};
    }
    const t = orderTotals(s, order.lines, order);
    const method = methodOf(s, order.method);
    // A delivery receipt names the address and says delivered; a pickup receipt names the pickup code and says collected.
    const delivery = order.mode === 'delivery';
    const place = delivery ? fact(c.detailAddress, order.address || '') : fact(c.detailPickupCode, order.pickupCode);
    const intro = delivery ? c.receiptDeliveredText : c.receiptText;
    const where = orderWhereOf(s, order);
    const seller = where.brand || where.store;
    const v = vatOf(t.payable);
    // 18 Dec 2026 (slides 14 to 17): the receipt reads as a paper sheet on grey, with Save PDF as the one main button and the VAT invoice as a link.
    return {
      tab: null,
      back,
      heading: c.receiptTitle, main:
        `<div class="paper-bg"><section class="paper" aria-label="${esc(c.paperSummary)}">` +
        `<h2 class="shop-h2 paper-title">${esc(c.paperThanks)}</h2><p class="product-meta paper-sub">${esc(c.paperSummary)}</p>` +
        `<dl class="shop-facts">${fact(s.copy.checkout.orderNumber, id)}${fact(c.paperStore, seller)}${fact(c.paperDate, `${order.date}, ${timeOf(id)}`)}${place}${fact(c.detailPaid, method.label)}</dl>` +
        `${orderLinesHtml(s, t.rows)}${totalsFactsHtml(s.copy, t)}` +
        `<p class="product-meta">${esc(fill(c.vatIncluded, {rate: VAT_PERCENT}))}</p></section></div>` +
        `<div class="shop-actions is-rows">${button({label: c.viewVat, variant: 'ghost', route: 's73.vat-invoice', query: {id}})}</div>` +
        `<div class="shop-actions is-foot">${button({label: c.savePdf, variant: 'primary', print: true})}</div>`,
    };
  },
  afterDraw: () => {
    if (!window.__printWired) { window.__printWired = true; document.addEventListener('click', e => { if (e.target.closest('[data-print-page]')) setTimeout(() => window.print(), 0); }); }
  },
});
