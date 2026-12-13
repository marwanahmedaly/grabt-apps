// The driver cash counted into a register session (roles plan section 9.3): who handed it in, what was counted and any difference with its note.
// The session page and the review of a closing difference show it, so the drawer's figures can be explained.
import {wide} from '../../components/retail-parts.js';
import {nameCell} from '../../components/retail-parts.js';
import {pagedTable, textCell, numCell, statusCell} from '../../components/list-parts.js';
import {handinsOfSession, money, showDate, TODAY_ISO} from '../../components/sales-data.js';
import {differenceText} from '../../components/delivery-ops.js';

// The cash taken, in the rows a drawer total shows: the till, and what drivers handed in when there is any.
export function cashRows(S, session, taken) {
  const drivers = handinsOfSession(S, session).reduce((n, h) => n + h.owed, 0);
  return drivers ? [['Cash taken at the till', money(taken - drivers)], ['Cash from drivers', money(drivers)]] : [['Cash taken', money(taken)]];
}
export function handinTable(S, session) {
  const list = handinsOfSession(S, session);
  if (!list.length) return '';
  return wide('driver-cash', 'Driver cash', 'Counted into this session.', pagedTable({label: 'Driver cash in this session', noun: ['hand-in', 'hand-ins'],
    cols: [['Driver', 'minmax(0,1.6fr)'], ['Received by', 'minmax(0,1.2fr)'], ['Counted', 'minmax(0,0.9fr)'], ['Count', 'minmax(0,1.4fr)']],
    rows: list.map(h => ({cells: [nameCell({title: h.driver, sub: `${h.id} · ${h.on === TODAY_ISO ? h.at : `${showDate(h.on)}, ${h.at}`} · ${h.orders.join(', ')}`}), textCell(h.by), numCell(money(h.counted)),
      statusCell(h.difference ? ['warning', differenceText(h.difference)] : ['success', 'Matched'], h.note)]}))}));
}
