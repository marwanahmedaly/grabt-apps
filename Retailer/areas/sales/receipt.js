// The customer's copy of a receipt, opened by scanning the code (no sign in). It reads everything from its own address.
import {esc, button, emptyBlock} from '../../components/ui.js';
import {pageHead, part} from '../../components/retail-parts.js';
import {factsPanel, recordPage} from '../../components/list-parts.js';
import {unpack} from '../../components/receipt-link.js';

function draw() {
  const r = unpack(location.hash.slice(1));
  const page = !r || !Array.isArray(r.l) || !Array.isArray(r.x)
    ? recordPage(pageHead({title: 'Receipt not found'}), emptyBlock({title: 'This code does not hold a receipt', text: 'Scan the code on your receipt again.'}))
    : recordPage(pageHead({title: r.s, lead: `Receipt ${r.n} · ${r.w}`, mainHtml: button({label: 'Save or print', variant: 'primary', lead: 'printer'})}),
      part('items', 'What you bought', r.v ? `VAT number ${r.v}` : '', factsPanel([...r.l.map(([name, qty, amount]) => [`${name} × ${qty}`, amount]), ...r.x, ['Total', r.t]])),
      r.f ? `<p class="field-help">${esc(r.f)}</p>` : '');
  document.getElementById('content').innerHTML = page;
  const print = document.querySelector('#content .btn-primary');
  if (print) print.addEventListener('click', () => window.print());
}
window.addEventListener('hashchange', draw);
draw();
