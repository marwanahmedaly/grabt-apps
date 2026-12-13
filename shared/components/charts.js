// Charts for the prototype. Shared so that other screens can use the same bar chart.
// Rules followed (dataviz skill): one series means one hue and no legend box; every value is printed as text beside its bar, so no
// reader depends on the bar alone; bars start at zero and are capped in thickness; the hover or focus tooltip only adds detail
// (the batch codes) and never holds a value that is not also printed.
import {esc} from './ui.js';

// rows: [{name, detail, value, valueText, tip, ariaLabel}] in the order to read them. max is the largest value: its bar fills the track.
export function barChart({label, rows, max}) {
  const top = max > 0 ? max : 1;
  const items = rows.map(r => {
    const pct = Math.round((r.value / top) * 100);
    return `<div class="bar-row" role="listitem" tabindex="0" aria-label="${esc(r.ariaLabel)}">` +
      `<p class="bar-name">${esc(r.name)}<span class="bar-detail">${esc(r.detail)}</span></p>` +
      `<div class="bar-track" aria-hidden="true"><span class="bar-fill" style="width:${pct}%"></span></div>` +
      `<p class="bar-value">${esc(r.valueText)}</p>` +
      `<span class="bar-tip" role="tooltip">${esc(r.tip)}</span>` +
      `</div>`;
  }).join('');
  return `<div class="bar-chart" role="list" aria-label="${esc(label)}">${items}</div>`;
}
