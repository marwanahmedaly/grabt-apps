// Reviews (flow 82, states s82.reviews*, 14 Dec 2026, stars as the owner's approved drawing): what customers said about a product, a basket or a
// market, opened from any rating. The summary is the card's own average and count, with a bar for each star; a bar shows only its reviews
// (show = 1 to 5) and a second tap shows all. Ten at a time (n). Back returns to the screen the rating was on (opener, openerq).
import {mountShop} from '../../components/shop.js';
import {button, emptyBlock, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {shopIcon} from '../../components/icons.js';
import {reviewedOf, reviewsOf} from '../../components/shop-reviews.js';

const HOME = 's65.home';
const PAGE = 10;

const starsHtml = (c, value) => `<span class="stars" role="img" aria-label="${esc(fill(c.outOf, {average: value}))}">` +
  [1, 2, 3, 4, 5].map(n => `<span class="${n <= Math.round(value) ? 'is-on' : ''}">${shopIcon('star')}</span>`).join('') + `</span>`;

function reviewsMain(s, t, show, n) {
  const c = s.copy.reviews;
  const head = `<h2 class="shop-h2">${esc(t.name)}</h2>`;
  const list = reviewsOf(s, t);
  if (list.length === 0) return head + emptyBlock({title: c.none, text: c.noneText});
  const bars = t.rating.dist.map((count, i) => {
    const stars = 5 - i, on = show === stars;
    return `<button class="review-bar-row${on ? ' is-on' : ''}" type="button" data-set="show=${on ? 0 : stars}&amp;n=${PAGE}" aria-pressed="${on}" ` +
      `aria-label="${esc(fill(on ? c.rowOn : c.row, {stars, count}))}"><span>${stars}</span><span class="review-bar"><span style="width:${(count * 100) / t.rating.count}%"></span></span>` +
      `<span class="review-bar-count">${count}</span></button>`;
  }).join('');
  const summary = `<section class="review-summary" aria-label="${esc(c.title)}"><div class="review-average"><p class="shop-title">${esc(t.rating.average)}</p>` +
    `${starsHtml(c, t.rating.average)}<p class="product-meta">${esc(t.rating.count === 1 ? c.one : fill(c.many, {count: t.rating.count}))}</p></div>` +
    `<div class="review-bars">${bars}</div></section>`;
  const shown = list.filter(r => !show || r.stars === show);
  const rows = shown.slice(0, n).map(r =>
    `<li class="review-row"><p class="review-top">${starsHtml(c, r.stars)}<span class="product-meta">${esc(r.date)}</span></p>` +
    (r.comment ? `<p class="review-comment">${esc(r.comment)}</p>` : '') +
    `<p class="product-meta">${esc([r.you ? c.you : r.name, r.product, c.collected].filter(Boolean).join(' · '))}</p></li>`).join('');
  return head + summary +
    (show ? `<div class="shop-actions">${button({label: c.showAll, variant: 'secondary', set: `show=0&n=${PAGE}`})}</div>` : `<p class="price-note">${esc(c.hint)}</p>`) +
    (shown.length === 0 ? `<p class="shop-status">${esc(c.noneFilter)}</p>` : `<ul class="review-list">${rows}</ul>`) +
    (shown.length > n ? `<div class="shop-actions">${button({label: c.more, variant: 'secondary', set: `n=${n + PAGE}`})}</div>` : '') +
    `<p class="price-note">${esc(c.note)}</p>`;
}

mountShop({
  defaultRoute: 's82.reviews',
  build: ({s, params, view}) => {
    const t = reviewedOf(s, params.get('of') || view.of || 'item', params.get('id') || view.id || '');
    const opener = params.get('opener') || '';
    return {
      tab: null,
      back: {route: opener || HOME, label: s.copy.shell.back, query: opener ? params.get('openerq') || '' : ''},
      heading: s.copy.reviews.title,
      cart: false,
      bell: false,
      main: t ? reviewsMain(s, t, Number(params.get('show') ?? view.show) || 0, Number(params.get('n') || view.n) || PAGE)
        : emptyBlock({title: s.copy.reviews.none, text: s.copy.reviews.noneText}),
    };
  },
});
