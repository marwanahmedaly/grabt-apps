// Promo codes (flow 70, state s70.promo-codes, slide 19): the codes the customer has saved (active, used, expired), and a field to add one. A code is checked
// against the known codes: unknown, expired and already used are said in words; an active one is saved for this browser. Active codes cut the price at checkout
// (not wired in this prototype yet).
import {mountShop} from '../../components/shop.js';
import {button, chip, emptyBlock, esc} from '../../components/ui.js';
import {fill} from '../../components/discount.js';
import {shopLang} from '../../components/shop-lang.js';
import {readSaved, writeSaved, knownCode, statusOf} from '../../components/shop-promos.js';

const PROFILE = 's70.profile';
const PROMOS = 's70.promo-codes';
// The result of adding a code: saved, unknown, expired or used.
function tryAdd(s, raw) {
  const code = raw.trim().toUpperCase();
  const k = knownCode(s, code);
  if (!k) return {kind: 'unknown', code};
  const st = statusOf(k);
  if (st === 'expired') return {kind: 'expiredErr', code};
  if (st === 'used') return {kind: 'usedErr', code};
  const saved = readSaved();
  if (!saved.includes(code)) writeSaved([...saved, code]);
  return {kind: 'added', code};
}

mountShop({
  defaultRoute: PROMOS,
  build: ({s, params, view}) => {
    const c = s.copy.promoCodes, lang = shopLang(params);
    const known = s.account.promoCodes;
    const add = params.has('add') ? params.get('add') : (view.add || '');
    const result = add.trim() ? tryAdd(s, add) : null;
    const mine = known.filter(k => k.saved || readSaved().includes(k.code));
    const draft = params.has('code') ? params.get('code') : (view.code || '');
    const rows = mine.map(k => `<li class="promo-row"><div><p class="product-name">${esc(k.code)}</p><p class="product-meta">${esc(k.text[lang] || k.text.en)} · ${esc(fill(c.until, {date: k.until}))}</p></div>` +
      chip(statusOf(k) === 'active' ? 'success' : 'neutral', c[statusOf(k)]) + `</li>`).join('');
    const msg = result ? `<p class="${result.kind === 'added' ? 'field-help' : 'field-error'}" id="code-help" role="status">${esc(fill(c[result.kind], {code: result.code}))}</p>`
      : `<p class="field-help" id="code-help">${esc(c.addHelp)}</p>`;
    return {
      tab: null,
      back: {route: PROFILE, label: s.copy.shell.back},
      heading: c.title, main:
        `<p class="shop-intro">${esc(c.intro)}</p>` +
        `<section class="shop-section"><div class="form-stack"><div class="form-field${result && result.kind !== 'added' ? ' has-error' : ''}"><label for="code">${esc(c.addLabel)}</label>` +
        `<input class="input" id="code" type="text" data-param="code" data-key="code" value="${esc(draft)}" autocomplete="off" autocapitalize="characters" aria-describedby="code-help">${msg}</div>` +
        `<div class="shop-actions">${button({label: c.addButton, variant: 'primary', route: PROMOS, query: {add: draft, code: ''}, disabled: !draft.trim()})}</div></div></section>` +
        `<section class="shop-section" aria-labelledby="mine-h"><h2 class="shop-h2" id="mine-h">${esc(c.savedTitle)}</h2>` +
        (rows ? `<ul class="promo-list">${rows}</ul>` : emptyBlock({title: c.emptyTitle, text: c.emptyText})) + `</section>`,
    };
  },
});
