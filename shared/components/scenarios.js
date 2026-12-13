// Scenario panel: a review entry that lists every built screen by flow, so a reviewer can open any
// screen from the app without typing a URL. A web-only component (not in the Figma design).
// The Scenarios button is in the sidebar (see shellHtml); this module adds the dialog and fills the list
// from flows.json. States marked URL only in flows.json are listed too, with a note.
import {loadRegistry} from './app.js';
import {esc} from './ui.js';

const DIALOG_ID = 'scenario-dialog';

export function mountScenarioPanel() {
  if (document.getElementById(DIALOG_ID)) return;
  document.body.insertAdjacentHTML('beforeend',
    `<div class="dialog-backdrop" id="${DIALOG_ID}" hidden>` +
    `<div class="dialog scenario-dialog" role="dialog" aria-modal="true" aria-labelledby="${DIALOG_ID}-title" tabindex="-1">` +
    `<h2 id="${DIALOG_ID}-title">Scenarios</h2>` +
    `<p class="field-help">Every built screen, grouped by area. Open a flow to see its screens, then choose one to open it. ` +
    `Screens marked panel only are not linked from the app: open them from this list or by URL.</p>` +
    `<div class="scenario-list" id="scenario-list"><p class="field-help">Loading…</p></div>` +
    `<div class="dialog-actions"><button class="btn btn-secondary" type="button" data-dialog-close>Close</button></div>` +
    `</div></div>`);
  loadRegistry().then(registry => {
    document.getElementById('scenario-list').innerHTML = listHtml(registry);
  });
}

function listHtml(registry) {
  // Group flows by area, in the order each area first appears in flows.json.
  const areas = new Map();
  for (const flow of registry.flows) {
    const screens = flow.states.filter(s => s.view && s.page);
    if (!screens.length) continue;
    if (!areas.has(flow.area)) areas.set(flow.area, []);
    areas.get(flow.area).push({flow, screens});
  }
  return [...areas].map(([area, flows]) =>
    `<section class="scenario-area"><h3>${esc(area)}</h3>` +
    flows.map(({flow, screens}) => flowHtml(flow, screens)).join('') +
    `</section>`).join('');
}

// Each flow starts collapsed, so the list shows flow headings and counts until a flow is opened.
function flowHtml(flow, screens) {
  const rows = screens.map(s => `<li><a href="#" data-route-to="${esc(s.route)}"${s.query ? ` data-query="${esc(s.query)}"` : ''} data-dialog-close>${esc(s.label)}</a>` +
    `${s.entry === 'url' ? ' <span class="scenario-note">panel only</span>' : ''}</li>`).join('');
  const count = `${screens.length} ${screens.length === 1 ? 'screen' : 'screens'}`;
  return `<details class="scenario-flow"><summary>Flow ${esc(String(flow.id))}: ${esc(flow.name)}` +
    ` <span class="scenario-count">${count}</span></summary><ul>${rows}</ul></details>`;
}
