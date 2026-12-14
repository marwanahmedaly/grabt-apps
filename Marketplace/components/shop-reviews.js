// Reviews (14 Dec 2026): the list behind a rating, for a product, a basket or a market. It always holds exactly the rating's count, with its own
// number of each star. The customer's own ratings come first; the rest are sample reviews made from the code, so the same card always opens the
// same list.
const NAMES = ['Sara A.', 'Khalid M.', 'Noura S.', 'Faisal H.', 'Lina K.', 'Omar B.', 'Reem T.', 'Yousef D.', 'Hana R.', 'Majed F.', 'Dana W.', 'Saud N.', 'Maha Q.', 'Tariq L.', 'Abeer J.', 'Nasser E.'];
const COMMENTS = {
  item: {good: ['Fresh and well packed.', 'Great price for this quality.', 'The use-by date was as shown.', 'Tasted as good as full price.', 'Will order it again.'],
    mid: ['It was fine for the price.', 'Good, but the date was close.'], bad: ['Closer to its use-by date than I hoped.', 'The pack was damaged.']},
  basket: {good: ['Good value for the family.', 'Everything was fresh.', 'A quick way to get the basics.', 'All items matched the list.'],
    mid: ['Good value, one item was small.', 'Fine, though I did not need it all.'], bad: ['One item was close to its date.', 'I would have liked to swap an item.']},
  market: {good: ['Quick pickup, friendly staff.', 'The order was ready on time.', 'Items were well packed.', 'Delivery arrived early.', 'Easy to find the pickup counter.'],
    mid: ['Fine, with a short wait.', 'Good items, the counter was busy.'], bad: ['I waited a while at the counter.', 'Delivery was later than shown.']},
};
const DAY = 86400000;
const dayText = time => new Date(time).toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'});

// The thing reviewed: its name, its rating and the item codes its ratings are given on. Null when the id names nothing.
export function reviewedOf(s, of, id) {
  if (of === 'market') {
    const m = s.stores.get(id);
    return m ? {of, id, name: m.brand || m.name, rating: m.rating, codes: s.items.filter(it => it.branch === id).map(it => it.code)} : null;
  }
  const thing = of === 'basket' ? s.baskets.find(b => b.code === id) : s.items.find(it => it.code === id);
  return thing ? {of: of === 'basket' ? 'basket' : 'item', id, name: thing.product, rating: thing.rating, codes: of === 'basket' ? [] : [id]} : null;
}

export function reviewsOf(s, target) {
  if (!target.rating) return [];
  // A market's review says which product it is about.
  const productOf = code => (target.of === 'market' ? (s.items.find(it => it.code === code) || {}).product || '' : '');
  const own = s.votesFor(target.codes).map(r => ({...r, product: productOf(r.code)}));
  // What is left of each star after the customer's own, in a fixed mixed order.
  const rest = target.rating.dist.flatMap((n, i) => Array(Math.max(0, n - own.filter(r => r.stars === 5 - i).length)).fill(5 - i));
  const seed = [...target.id].reduce((n, c) => n + c.charCodeAt(0), 0);
  const mixed = rest.map((stars, i) => ({stars, key: ((i + 1) * 7919 + seed) % 9973})).sort((a, b) => a.key - b.key);
  const today = Date.parse(s.today);
  return own.concat(mixed.map(({stars}, i) => {
    const pool = COMMENTS[target.of][stars >= 4 ? 'good' : stars === 3 ? 'mid' : 'bad'];
    return {stars, comment: (i + seed) % 3 === 2 ? '' : pool[(seed + i) % pool.length], name: NAMES[(seed + i * 5) % NAMES.length],
      product: productOf(target.codes[(seed + i) % (target.codes.length || 1)]), date: dayText(today - (1 + i * 2) * DAY), you: false};
  }));
}
