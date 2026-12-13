// Record pieces shared by the Locations flows (23 and 24): the overview card (a title, a line of text and label and value rows,
// as the Figma location overview) and the location row of a list (name, code and place, status and scope, and an action).
// One implementation each, so every record shows the same layout.
import {esc, button} from './ui.js';

// media (optional): markup shown above the rows, for example the business logo tile.
export function overviewCard({title, text = '', facts, media = ''}) {
  return `<section class="form-card"><h2 class="card-title">${esc(title)}</h2>` +
    (text ? `<p class="card-text">${esc(text)}</p>` : '') +
    (media ? `<div class="record-media">${media}</div>` : '') +
    `<dl class="record-facts">${facts.map(f => `<div class="record-row"><dt>${esc(f.label)}</dt><dd>${esc(f.value)}</dd></div>`).join('')}</dl>` +
    `</section>`;
}

// disabled, reason: the action is off, and reason is its tooltip (for example "not built yet").
// note: a line under the summary (Settings permission denied: "Ask the owner to change this.").
// No action (action empty): the row has no button, for a record with no screen behind it.
// quiet: the row is one of many records of one list (members, locations, suppliers), so its action is a text link, not an outlined button (23 Nov 2026).
export function locationRow({name, meta, summary, action, route, query = undefined, disabled = false, reason = '', note = '', quiet = false}) {
  return `<section class="form-card"><div class="spread"><div><p class="item-name">${esc(name)}</p>` +
    `<p class="row-meta">${esc(meta)}</p><p>${esc(summary)}</p>${note ? `<p class="row-meta">${esc(note)}</p>` : ''}</div>` +
    `${action ? button({label: action, variant: quiet ? 'tertiary' : 'secondary', route, query, aria: `${action}, ${name}`, disabled, title: reason}) : ''}</div></section>`;
}

// Related records: a card with one row per linked record (its name and one button). A screen that points to other records of the same
// transaction or record uses it under the content, instead of a row of text links at the bottom of the screen. items: {label, route, button}.
export function relatedCard({title, items}) {
  return `<section class="form-card"><h2 class="card-title">${esc(title)}</h2><div class="stack gap-16">` +
    items.map(l => `<div class="spread"><p class="item-name">${esc(l.label)}</p>` +
      button({label: l.button || 'View', variant: 'secondary', route: l.route, query: l.query, aria: `${l.button || 'View'}, ${l.label}`}) + `</div>`).join('') +
    `</div></section>`;
}
