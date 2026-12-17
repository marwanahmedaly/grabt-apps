// VAT invoice (flow 73, state s73.vat-invoice, slide 17): the tax invoice of a collected or delivered order. The seller (the store), the invoice number
// (from the order), the date, the items, the price before VAT, the VAT (shop prices include it) and the total, and a QR code that carries those
// figures. Save PDF prints it. Back goes to the receipt's order.
import {mountShop} from '../../components/shop.js';
import {button, emptyBlock, esc, fact} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {money} from '../../components/shop-money.js';
import {orderTotals} from '../../components/shop-data.js';
import {orderLinesHtml, totalsFactsHtml} from '../../components/shop-checkout.js';
import {orderWhereOf, vatOf, VAT_PERCENT, timeOf, taxNumberOf} from '../../components/shop-orders.js';
import {qr} from '../../components/qr.js';

const ORDER = 's73.order';
const ORDERS = 's72.orders';

mountShop({
  defaultRoute: 's73.vat-invoice',
  build: ({params, s, view}) => {
    const c = s.copy.orders;
    const id = params.get('id') || view.id || '';
    const order = s.orders.find(o => o.id === id) || null;
    if (!order || !['collected', 'delivered'].includes(order.status)) {
      return {tab: null, back: {route: ORDERS, label: s.copy.shell.back}, heading: c.vatTitle, main: emptyBlock({
        title: c.vatNoneTitle, text: c.vatNoneText,
        action: `<div class="shop-actions">${button({label: c.backToOrders, variant: 'primary', route: ORDERS})}</div>`,
      })};
    }
    const t = orderTotals(s, order.lines, order);
    const v = vatOf(t.payable);
    const where = orderWhereOf(s, order);
    const seller = where.brand || where.store;
    const number = `INV-${id}`;
    // The QR carries what a tax authority reads: seller, invoice number, date, total and VAT.
    const code = [seller, number, order.date, t.payable.toFixed(2), v.vat.toFixed(2)].join('|');
    return {
      tab: null,
      back: {route: ORDER, label: s.copy.shell.back, query: {id}},
      heading: c.vatTitle, main:
        `<div class="paper-bg"><section class="paper" aria-label="${esc(c.vatSimplified)}">` +
        `<h2 class="shop-h2 paper-title">${esc(c.vatSimplifiedAr)}</h2><p class="product-meta paper-sub">${esc(c.vatSimplified)}</p>` +
        `<dl class="shop-facts">${fact(c.vatSeller, seller)}${fact(c.vatAddress, `${where.store || seller}, Riyadh`)}${fact(c.vatTaxNo, taxNumberOf(seller))}` +
        `${fact(c.vatNumber, number)}${fact(c.paperDate, `${order.date}, ${timeOf(id)}`)}</dl>` +
        `${orderLinesHtml(s, t.rows)}${totalsFactsHtml(s.copy, t)}` +
        `<dl class="shop-facts">${fact(c.vatNet, money(v.net))}${fact(fill(c.vatLine, {rate: VAT_PERCENT}), money(v.vat))}${fact(c.vatTotalWith, money(t.payable))}</dl>` +
        `<div class="vat-qr">${qr(code, c.vatQr)}</div></section></div>` +
        `<div class="shop-actions is-foot">${button({label: c.savePdf, variant: 'primary', print: true})}</div>`,
    };
  },
  afterDraw: () => {
    if (!window.__printWired) { window.__printWired = true; document.addEventListener('click', e => { if (e.target.closest('[data-print-page]')) setTimeout(() => window.print(), 0); }); }
  },
});
