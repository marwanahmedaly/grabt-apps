// Everything that happened to one batch, read from what the app saved: where it came from (a purchase order receipt, a delivery added by
// hand, a transfer from the warehouse), where it was put and moved, what was held, written off, counted, recalled and edited.
import {dayText, unitsText, money} from './inventory-parts.js';
import {showDate} from './demo-data.js';

// The purchase order receipt that brought a batch in, with its order: the latest one, or null.
export function receiptOf(P, code) {
  const all = [];
  for (const o of P.orders) for (const r of o.receipts || []) if (r.batch === code) all.push({order: o, receipt: r});
  return all.sort((a, b) => String(b.receipt.on).localeCompare(String(a.receipt.on)))[0] || null;
}

export function batchHistory({demo, P}, code) {
  const out = [];
  const add = (what, when, by, units, note = '') => out.push({what, when, by, units, note});
  for (const o of P.orders) for (const r of o.receipts || []) if (r.batch === code) add(`Received from order ${o.id}`, r.on, r.by, `+${r.accepted}`, r.rejected ? `${unitsText(r.rejected)} rejected` : '');
  const line = demo.stock.find(b => b.code === code && b.added);
  if (line) add('Delivery added', line.added.on, line.added.by, `+${line.added.qty}`);
  for (const t of demo.transfers) if (t.batch === code) for (const r of t.receipts || []) add(`Received from the warehouse, ${t.id}`, r.on, r.by, `+${r.qty}`);
  for (const m of demo.moves) if (m.batch === code) add(`Moved from ${m.from} to ${m.to}`, m.when, m.by, m.qty);
  for (const t of demo.tasks) {
    if (t.batch !== code || t.status !== 'done') continue;
    // A putaway that is also in the movements list is told once.
    if (demo.moves.some(m => m.batch === code && m.from === t.from && m.when === t.when)) continue;
    add(`Put away in ${t.to}`, t.when, t.by, t.qty);
  }
  for (const t of demo.refills) if (t.batch === code && t.status === 'done' && !demo.moves.some(m => m.batch === code && m.to === t.shelf && m.when === t.when)) add(`Refilled ${t.shelf}`, t.when, t.by, t.qty);
  for (const h of demo.holds) {
    if (h.batch !== code) continue;
    add(`Held: ${h.reason}`, h.date, h.by, `−${h.qty}`, h.location);
    if (h.status === 'released') add(h.closedAs || 'Hold released', h.releasedOn, h.releasedBy, h.closedAs && /supplier/i.test(h.closedAs) ? '—' : `+${h.qty}`, h.location);
  }
  for (const r of demo.recalls) if (r.batch === code) add(`Recalled: ${r.notice}`, r.date, r.by, `−${r.tasks.reduce((n, t) => n + t.expected, 0)}`, r.reason);
  for (const w of demo.writeoffs) {
    if (w.batch !== code) continue;
    if (w.status === 'posted') add(`Written off: ${w.condition.toLowerCase()}`, w.postedOn, w.postedBy, `−${w.qty}`, `${w.id} · ${money(w.value)}`);
    else if (w.status === 'pending' || w.status === 'approved') add(`Write-off asked: ${w.condition.toLowerCase()}`, w.requestedOn, w.requestedBy, w.qty, w.id);
  }
  for (const c of demo.counts) {
    if (c.status !== 'posted') continue;
    for (const l of c.lines) if (l.code === code) add(`Counted ${unitsText(l.counted)} in ${l.location}`, c.postedOn, c.postedBy, l.counted === l.expected ? 0 : `${l.counted > l.expected ? '+' : '−'}${Math.abs(l.counted - l.expected)}`, c.id);
  }
  const seen = new Set();
  for (const b of demo.stock) {
    if (b.code !== code) continue;
    for (const h of b.history || []) {
      const id = JSON.stringify(h);
      if (seen.has(id)) continue;
      seen.add(id);
      const day = iso => (iso ? showDate(iso) : 'none');
      const changes = [h.before.qty !== h.after.qty ? `quantity ${h.before.qty} → ${h.after.qty}` : '', h.before.exp !== h.after.exp ? `expiry date ${day(h.before.exp)} → ${day(h.after.exp)}` : ''].filter(Boolean).join(', ');
      add(`Edited: ${changes}`, h.on, h.by, h.before.qty === h.after.qty ? '—' : `${h.after.qty > h.before.qty ? '+' : '−'}${Math.abs(h.after.qty - h.before.qty)}`, h.reason);
    }
  }
  return out.map(e => ({...e, when: dayText(e.when)}));
}
