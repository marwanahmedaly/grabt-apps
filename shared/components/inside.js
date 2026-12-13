// A person of Grabt inside a client's store (the Brain; reports/brain-plan-20261211.md, section 4). While they are inside, the retailer app
// shows one strip at the top of every page: whose store it is, why, and how to leave. The strip is a new part of the design system, shown on
// system/look/?s=br-inside and waiting for the owner's approval.
import {esc} from './ui.js';
import {icon} from '../system/icons.js';

const KEY = 'grabt.demo.brain.inside';
export const inside = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
export const goInside = v => { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* storage blocked */ } };
export const goOutside = () => { try { sessionStorage.removeItem(KEY); } catch (e) { /* storage blocked */ } };

export function stripHtml(v = inside()) {
  if (!v) return '';
  return `<div class="inside-strip" role="region" aria-label="You are inside a client’s store">${icon('building')}` +
    `<p><strong>You are in ${esc(v.name)}.</strong> <span>Reason: ${esc(v.reason)}</span></p>` +
    `<button type="button" class="btn btn-secondary compact" data-leave-store>Leave</button></div>`;
}
let bound = false;
export function bindStrip() {
  if (bound) return;
  bound = true;
  document.addEventListener('click', async e => {
    if (!e.target.closest('[data-leave-store]')) return;
    const v = inside();
    if (!v) return;
    const B = await import('./brain-data.js');
    B.leaveStore(v.store, v.reason);
    goOutside();
    location.assign(new URL(`../areas/brain/brain.html?state=b.store&id=${encodeURIComponent(v.store)}&saved=left`, import.meta.url).href);
  });
}
