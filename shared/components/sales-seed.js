// Sales history that every screen opens with (owner, 25 Nov 2026): no list starts empty and every status is present. It is plain data in code, kept here so
// components/sales-data.js seed() stays readable. The sales, returns, exchange and sessions agree with each other and with the Inventory seed (same batches).
const VAT = 15;
const L = (product, name, unit, qty, price, lot, iso, location) => ({product, name, unit, qty, price, lots: [{lot, qty, iso, location}]});
const PAY = {
  cash: t => [{method: 'cash', amount: t, tendered: Math.ceil(t / 100) * 100, change: Math.ceil(t / 100) * 100 - t}],
  card: t => [{method: 'card', amount: t}],
  cod: t => [{method: 'cod', amount: t}],  // cash a driver took at the door
  split: t => [{method: 'card', amount: Math.round(t / 2)}, {method: 'cash', amount: t - Math.round(t / 2), tendered: t - Math.round(t / 2), change: 0}],
};
function sale(id, n, register, session, cashier, date, time, customer, lines, pay, extra = {}) {
  // every price includes VAT: it is taken out of each line, and a delivery fee is added as it is
  const sum = f => lines.reduce((s, l) => s + f(l), 0), paid = l => l.qty * l.price - (l.off || 0), gross = sum(paid);
  const subtotal = sum(l => Math.round(paid(l) * 100 / (100 + VAT))), tax = gross - subtotal, total = gross + (extra.fee || 0);
  return {id, receipt: 'R-' + String(n).padStart(3, '0'), register, session, cashier, date, time, lines, customer, subtotal, tax, total, payments: PAY[pay](total), status: 'paid', ...extra};
}
const Y = ['YOG-018', '2026-10-21', 'Cold room'], M = ['MIL-021', '2026-10-25', 'Cold room'], B = ['BAN-012', '2026-10-21', 'Backroom'], A = ['APP-025', '2026-10-28', 'Shelf A-01'], C = ['CHE-031', '2026-10-30', 'Cold room'], E = ['EGG-022', '2026-10-26', 'Shelf B-01'], P = ['PAS-014', '2026-10-29', 'Backroom'], H = ['CHO-018', '2026-11-18', 'Backroom'];
const yog = q => L('P-001', 'Fresh yogurt', 'Cup', q, 500, ...Y), mil = q => L('P-002', 'Fresh milk', 'Bottle', q, 650, ...M), ban = q => L('P-003', 'Bananas', 'Kilogram', q, 425, ...B), app = q => L('P-006', 'Apples', 'Kilogram', q, 700, ...A), che = q => L('P-007', 'Cheddar cheese', 'Piece', q, 1800, ...C), egg = q => L('P-008', 'Eggs', 'Pack', q, 1400, ...E), pas = q => L('P-009', 'Pasta', 'Pack', q, 850, ...P), cho = q => L('P-010', 'Chocolate', 'Piece', q, 900, ...H);

// A till sale made after an offer was approved: the offer comes off the units of its batch.
const onOffer = (line, rate) => ({...line, off: Math.round(line.qty * line.price * rate / 100)});

export function salesHistory() {
  const sales = [
    sale('S-028', 28, 'RG-001', 'SES-024', 'Mona Hassan Ali', '2026-10-18', '10:15', 'C-001', [onOffer(yog(2), 30), che(1)], 'card'),
    sale('S-027', 27, 'RG-001', 'SES-024', 'Mona Hassan Ali', '2026-10-18', '09:20', '', [ban(2), onOffer(mil(1), 20)], 'cash'),
    sale('S-022', 22, 'RG-001', 'SES-024', 'Mona Hassan Ali', '2026-10-17', '11:40', 'C-003', [egg(2), app(1)], 'card'),
    sale('S-021', 21, 'RG-001', 'SES-024', 'Mona Hassan Ali', '2026-10-17', '10:25', '', [ban(2), onOffer(mil(1), 20)], 'cash'),
    // marketplace orders handed over: their lines are already at the marketplace price, VAT included
    sale('S-010', 10, 'RG-001', 'SES-023', 'Mona Hassan Ali', '2026-10-16', '15:05', '', [{...L('P-001', 'Fresh yogurt', 'Cup', 6, 350, ...Y), priced: true}], 'card', {order: 'ORD-136', fee: 500}),
    sale('S-011', 11, 'RG-001', 'SES-024', 'Mona Hassan Ali', '2026-10-17', '12:20', '', [{...L('P-001', 'Fresh yogurt', 'Cup', 3, 350, ...Y), priced: true}], 'card', {order: 'ORD-127'}),
    sale('S-012', 12, 'RG-001', 'SES-023', 'Mona Hassan Ali', '2026-10-16', '13:20', '', [{...L('P-003', 'Bananas', 'Kilogram', 1, 340, 'BAN-007', '2026-10-17', 'Shelf A-01'), priced: true}], 'cash', {order: 'ORD-122'}),
    sale('S-020', 20, 'RG-001', 'SES-023', 'Mona Hassan Ali', '2026-10-16', '16:05', 'C-002', [che(1), yog(2)], 'split'),
    // two deliveries paid in cash at the door yesterday: one driver still holds the cash, the other has handed it in
    sale('S-009', 9, '', '', 'Faisal Amer', '2026-10-17', '18:20', 'C-003', [pas(1)], 'cod', {order: 'ORD-107', driver: 'Faisal Amer'}),
    sale('S-008', 8, '', '', 'Sami Rashed', '2026-10-17', '17:40', 'C-004', [cho(2)], 'cod', {order: 'ORD-106', driver: 'Sami Rashed'}),
    // two more deliveries paid at the door, both counted in yesterday: one came up short and one over
    sale('S-007', 7, '', '', 'Faisal Amer', '2026-10-17', '16:10', 'C-003', [pas(1)], 'cod', {order: 'ORD-104', driver: 'Faisal Amer'}),
    sale('S-006', 6, '', '', 'Sami Rashed', '2026-10-17', '15:30', 'C-004', [app(1)], 'cod', {order: 'ORD-103', driver: 'Sami Rashed'}),
    sale('S-019', 19, 'RG-001', 'SES-023', 'Mona Hassan Ali', '2026-10-16', '12:30', '', [pas(3), cho(1)], 'cash'),
    sale('S-018', 18, 'RG-002', 'SES-022', 'Omar Khaled', '2026-10-15', '17:20', 'C-004', [app(2), egg(1), mil(2)], 'card'),
    sale('S-017', 17, 'RG-002', 'SES-022', 'Omar Khaled', '2026-10-15', '13:10', '', [ban(3)], 'cash'),
    sale('S-016', 16, 'RG-001', 'SES-021', 'Mona Hassan Ali', '2026-10-14', '15:45', 'C-001', [yog(4), mil(2)], 'split'),
    sale('S-015', 15, 'RG-001', 'SES-021', 'Mona Hassan Ali', '2026-10-14', '09:50', '', [cho(2)], 'card'),
    sale('S-014', 14, 'RG-002', 'SES-020', 'Omar Khaled', '2026-10-13', '14:00', 'C-005', [che(2), egg(2)], 'cash'),
    sale('S-013', 13, 'RG-003', 'SES-019', 'Omar Khaled', '2026-10-13', '10:15', '', [pas(2), ban(1)], 'card'),
    // the last sales rung up on the pickup desk (its terminal has since gone offline) and on the counter that was retired
    sale('S-005', 5, 'RG-004', 'SES-018', 'Omar Khaled', '2026-10-02', '11:20', '', [cho(1)], 'card'),
    sale('S-004', 4, 'RG-005', 'SES-017', 'Omar Khaled', '2026-09-30', '16:05', '', [pas(1)], 'card'),
  ];
  const returns = [
    // a full refund to the card (resellable), a partial cash refund, and a damaged unit that is not put back on sale
    // out-of-date yogurt, paid back partly to the card and partly in cash, as the sale was paid
    {id: 'RET-005', sale: 'S-020', receipt: 'R-020', date: '2026-10-17', time: '12:40', by: 'Mona Hassan Ali', reason: 'Expired or near expiry', lines: [{product: 'P-001', name: 'Fresh yogurt', qty: 2, price: 500, condition: 'damaged', back: 0}], amount: 1000, cardRefund: 500, cashRefund: 500, session: 'SES-024', register: 'RG-001'},
    {id: 'RET-003', sale: 'S-018', receipt: 'R-018', date: '2026-10-16', time: '09:40', by: 'Layla Haddad', reason: 'Wrong item', lines: [{product: 'P-008', name: 'Eggs', qty: 1, price: 1400, condition: 'resell', back: 1}], amount: 1400, cardRefund: 1400, cashRefund: 0, session: 'SES-023', register: 'RG-001'},
    {id: 'RET-002', sale: 'S-016', receipt: 'R-016', date: '2026-10-15', time: '11:10', by: 'Mona Hassan Ali', reason: 'Faulty or damaged', lines: [{product: 'P-001', name: 'Fresh yogurt', qty: 1, price: 500, condition: 'damaged', back: 0}], amount: 500, cardRefund: 500, cashRefund: 0, session: 'SES-022', register: 'RG-002'},
    {id: 'RET-001', sale: 'S-014', receipt: 'R-014', date: '2026-10-14', time: '10:30', by: 'Layla Haddad', reason: 'Changed their mind', lines: [{product: 'P-007', name: 'Cheddar cheese', qty: 2, price: 1800, condition: 'resell', back: 2}, {product: 'P-008', name: 'Eggs', qty: 2, price: 1400, condition: 'resell', back: 2}], amount: 6400, cardRefund: 0, cashRefund: 6400, session: 'SES-021', register: 'RG-001'},
  ];
  // one exchange: a banana comes back from S-017 and an apple goes out, the difference paid in cash (new sale S-024)
  const exSale = sale('S-024', 24, 'RG-001', 'SES-024', 'Mona Hassan Ali', '2026-10-17', '12:05', '', [app(1)], 'cash', {exchange: 'EXC-001'});
  exSale.payments = [{method: 'credit', amount: 425}, {method: 'cash', amount: 275, tendered: 300, change: 25}];
  // One sale paid partly with loyalty points (100 points take off SAR 5.00).
  const pointsSale = sales.find(x => x.id === 'S-028');
  pointsSale.payments = [{method: 'points', amount: 500, points: 100}, {method: 'card', amount: pointsSale.total - 500}];
  pointsSale.pointsEarned = Math.floor((pointsSale.total - 500) / 1000);
  // And one paid with points alone.
  const allPoints = sales.find(x => x.id === 'S-022');
  allPoints.payments = [{method: 'points', amount: allPoints.total, points: allPoints.total / 5}];
  allPoints.pointsEarned = 0;
  returns.unshift({id: 'RET-004', sale: 'S-017', receipt: 'R-017', date: '2026-10-17', time: '12:05', by: 'Mona Hassan Ali', reason: 'Wrong item', lines: [{product: 'P-003', name: 'Bananas', qty: 1, price: 425, condition: 'resell', back: 1}], amount: 425, cardRefund: 0, cashRefund: 0, session: 'SES-024', register: 'RG-001', exchange: 'EXC-001'});
  sales.unshift(exSale);
  const exchanges = [{id: 'EXC-001', sale: 'S-017', receipt: 'R-017', newSale: 'S-024', newReceipt: 'R-024', ret: 'RET-004', date: '2026-10-17', time: '12:05', by: 'Mona Hassan Ali', reason: 'Wrong item',
    returned: [{product: 'P-003', name: 'Bananas', qty: 1, price: 425, condition: 'resell', back: 1}], taken: [{product: 'P-006', name: 'Apples', unit: 'Kilogram', qty: 1, price: 700, off: 0}], credit: 425, newTotal: 700, diff: 275, session: 'SES-024', paid: [{method: 'cash', amount: 275, tendered: 300, change: 25}], refund: {card: 0, cash: 0}}];
  return {sales, returns, exchanges};
}

// Two months of earlier sales (owner plan, 27 Nov 2026): so Home, Analytics and the product pages can say how this week compares with the
// one before. They are kept apart from the live list (S.past): their cash and card money is already inside the opening balances Finance
// starts from, and their units are already out of today's stock. Made from a fixed sequence, so every tab shows the same history.
const EARLIER = [
  // product, name, unit, price, cost (SAR), earlier batch, days it keeps, how often it is bought
  ['P-001', 'Fresh yogurt', 'Cup', 500, 2.5, 'YOG-005', 12, 20], ['P-002', 'Fresh milk', 'Bottle', 650, 2.5, 'MIL-004', 12, 14], ['P-003', 'Bananas', 'Kilogram', 425, 1.1, 'BAN-003', 8, 12],
  ['P-004', 'White bread', 'Loaf', 350, 1.4, 'BRD-002', 5, 6], ['P-005', 'Oranges', 'Kilogram', 500, 2.2, 'ORA-002', 16, 5], ['P-006', 'Apples', 'Kilogram', 700, 3.1, 'APP-004', 20, 9],
  ['P-007', 'Cheddar cheese', 'Piece', 1800, 9.4, 'CHE-003', 30, 5], ['P-008', 'Eggs', 'Pack', 1400, 9, 'EGG-003', 20, 7], ['P-009', 'Pasta', 'Pack', 850, 4.6, 'PAS-002', 200, 7], ['P-010', 'Chocolate', 'Piece', 900, 5.2, 'CHO-002', 120, 5],
];
export const PAST_FROM = '2026-08-17', PAST_TO = '2026-10-12';
export function pastSales() {
  let seed = 20261018;
  const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const pick = list => { let at = random() * list.reduce((n, x) => n + x[1], 0); for (const [value, weight] of list) { at -= weight; if (at <= 0) return value; } return list[list.length - 1][0]; };
  const iso = ms => new Date(ms).toISOString().slice(0, 10), DAY = 86400000;
  const line = (row, qty, date) => { const [product, name, unit, price, cost, lot, keeps] = row; return {product, name, unit, qty, price, lots: [{lot, qty, iso: iso(Date.parse(date) + keeps * DAY), location: '', cost}]}; };
  const HOURS = [[8, 3], [9, 5], [10, 6], [11, 7], [12, 9], [13, 8], [14, 5], [15, 4], [16, 6], [17, 9], [18, 13], [19, 12], [20, 8], [21, 4]];
  // Products come off a shuffled deck, as many cards each as they are often bought, so every week holds a fair mix of them.
  let deck = [];
  const draw = lines => {
    for (;;) {
      if (!deck.length) deck = EARLIER.flatMap(r => Array(Math.ceil(r[7] / 2)).fill(r)).map(r => [random(), r]).sort((a, b) => a[0] - b[0]).map(x => x[1]);
      const at = deck.findIndex(r => !lines.some(l => l.product === r[0]));
      if (at >= 0) return deck.splice(at, 1)[0];
      deck = [];
    }
  };
  const out = [];
  for (let ms = Date.parse(PAST_FROM); ms <= Date.parse(PAST_TO); ms += DAY) {
    const date = iso(ms), weekday = new Date(ms).getUTCDay(), busy = weekday === 4 || weekday === 5;
    const growth = (ms - Date.parse(PAST_FROM)) / (Date.parse(PAST_TO) - Date.parse(PAST_FROM));
    // The shop grows over the two months.
    const count = 1 + (busy ? 1 : 0) + (random() < 0.25 + growth * 0.75 ? 1 : 0) + (random() < growth * 0.35 ? 1 : 0);
    const times = Array.from({length: count}, () => `${String(pick(HOURS)).padStart(2, '0')}:${String(Math.floor(random() * 12) * 5).padStart(2, '0')}`).sort();
    // Last Sunday morning, which today's sales are compared with.
    if (date === '2026-10-11') times.splice(0, times.length, '09:40', '13:15', '18:20');
    times.forEach((time, i) => {
      const lines = [];
      if (date === '2026-10-11' && i === 0) lines.push(line(EARLIER[0], 2, date), line(EARLIER[1], 2, date), line(EARLIER[3], 3, date));
      else {
        const size = pick([[1, 5], [2, 4], [3, 1]]);
        while (lines.length < size) lines.push(line(draw(lines), pick([[1, 5], [2, 3], [3, 1]]), date));
      }
      const channel = date === '2026-10-11' && i === 0 ? 'till' : pick([['till', 72], ['market', 21], ['group', 7]]);
      const pay = channel === 'till' ? pick([['card', 58], ['cash', 36], ['split', 6]]) : 'card';
      const second = random() < 0.35, stamp = date.slice(5, 7) + date.slice(8, 10);
      const x = sale(`S-${stamp}-${i + 1}`, 0, second ? 'RG-002' : 'RG-001', '', second ? 'Omar Khaled' : 'Mona Hassan Ali', date, time, '', lines, pay, channel === 'till' ? {} : {channel});
      x.receipt = `R-${stamp}-${i + 1}`;
      out.push(x);
    });
  }
  return out.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
}
