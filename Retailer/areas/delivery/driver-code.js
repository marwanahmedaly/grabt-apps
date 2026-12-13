// The driver's page, opened by scanning the store's code. It stands in for the driver app and reads everything from its own address.
import {button, emptyBlock} from '../../components/ui.js';
import {pageHead, part} from '../../components/retail-parts.js';
import {factsPanel, recordPage} from '../../components/list-parts.js';
import {unpack} from '../../components/receipt-link.js';

let taken = false;
function draw() {
  const r = unpack(location.hash.slice(1));
  const page = !r || !r.c
    ? recordPage(pageHead({title: 'Order not found'}), emptyBlock({title: 'This code does not hold an order', text: 'Scan the code on the store’s screen again.'}))
    : recordPage(pageHead({title: `Order ${r.o}`, lead: `${r.s} · ${r.d}`, mainHtml: taken ? '' : button({label: 'I take this order', variant: 'primary', id: 'take'})}),
      taken ? part('code', 'Your code', 'Show it to the staff member.', factsPanel([['Code', String(r.c)]])) : '',
      part('money', 'Money', '', factsPanel(r.pay ? [['Pay the store now', r.pay], ['Collect from the customer', r.take], ['You keep', r.keep]] : [['Money', 'The customer paid online. Collect nothing.']])));
  document.getElementById('content').innerHTML = page;
  document.getElementById('take')?.addEventListener('click', () => { taken = true; draw(); });
}
window.addEventListener('hashchange', () => { taken = false; draw(); });
draw();
