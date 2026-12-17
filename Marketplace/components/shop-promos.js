// The customer's promo codes (Slides item 11, wired into the cart and orders 17 Dec 2026). The known codes come from the example account (shop-account.json,
// promoCodes: code, text, percent, until, status, saved, firstOrder). What the customer saved and used is kept for this browser. A code is checked in words:
// unknown, expired, used, or for a first order only. A good code takes its percent off the goods of each order it is used on (before the service fee), and
// is marked used once an order is placed with it.
import {round2} from './discount.js';

const SAVED = 'grabt-shop-promos';
const USED = 'grabt-shop-promos-used';
const read = key => { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { return []; } };
const write = (key, list) => { try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { /* this page only */ } };

export const readSaved = () => read(SAVED);
export const writeSaved = list => write(SAVED, list);
export const readUsed = () => read(USED);
export const markUsed = code => { const c = String(code).trim().toUpperCase(); if (c && !readUsed().includes(c)) write(USED, [...readUsed(), c]); };

export const knownCode = (s, raw) => (s.account.promoCodes || []).find(k => k.code === String(raw || '').trim().toUpperCase()) || null;

// The status of a known code now: active, used (in the example data or placed with in this browser) or expired.
export const statusOf = k => (k.status === 'expired' ? 'expired' : (k.status === 'used' || readUsed().includes(k.code) ? 'used' : 'active'));

// The check a customer's typed code goes through: {kind: 'ok'|'unknown'|'expired'|'used'|'firstOnly', code: known|null}.
export function checkCode(s, raw) {
  const k = knownCode(s, raw);
  if (!k) return {kind: 'unknown', code: null};
  const st = statusOf(k);
  if (st !== 'active') return {kind: st, code: k};
  if (k.firstOrder && s.firstOrder !== true) return {kind: 'firstOnly', code: k};
  return {kind: 'ok', code: k};
}

// The amount a code takes off goods worth `goods` (0 when the code is not known). Used by the cart (after checkCode) and by placed orders.
export const codeOff = (s, raw, goods) => { const k = knownCode(s, raw); return k ? round2(goods * k.percent / 100) : 0; };
