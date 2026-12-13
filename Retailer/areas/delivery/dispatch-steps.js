// What a dispatcher does with a delivery that has a driver (roles plan section 9, step 12; samples system/look/ deliver-record, deliver-reassign,
// deliver-time and deliver-time-locked): record the result for a driver who cannot, give it to another driver, plan a new try once the goods are
// back, or cancel the order. Each asks who and why where it matters, and is checked again by components/delivery-ops.js when it is saved.
import {goTo} from '../../components/app.js';
import {esc, button, notice, formField, dialog} from '../../components/ui.js';
import {pageHead, choiceCards} from '../../components/retail-parts.js';
import {missingPage} from '../../components/list-parts.js';
import {showDate} from '../../components/demo-data.js';
import {dayName} from '../../components/analytics-facts.js';
import {orderOf, isDelivery, handoverTotal, driverDay, loadSales, dayIso, PICKUP_DAYS, DELIVERY_WINDOWS, DELIVERY_REASONS, MAX_ATTEMPTS} from '../../components/sales-data.js';
import {recordResult, recordProblems, newTime, cancelDeliveryOrder, cancelDeliveryProblem, reassign, reassignProblem, cashAtDoor, PROOFS} from '../../components/delivery-ops.js';
import {money, n1, actor, areaOf, lastTry, tickLine, entryPart, entryForm, saveButton, say, radio, ticked, typed} from './bits.js';

const ROAD = {label: 'On the road', route: 'f68.road'};
const cancelLink = () => button({label: 'Cancel', variant: 'secondary', route: ROAD.route});
const field = (html, name) => `<div class="form-field">${html}<p class="field-error" id="${name}-error" role="alert"></p></div>`;
const text = (id, label, helper = '') => formField({id, label, helper}).replace(/<\/div>$/, `<p class="field-error" id="${id}-error" role="alert"></p></div>`);
const openOrder = (ctx, params, states) => { const o = orderOf(ctx.S, params.get('order') || ''); return o && o.status === 'open' && isDelivery(o) && states.includes(o.delivery.state) ? o : null; };
const nothing = (title, why) => missingPage(ROAD, title, why);

function recordPage(ctx, params) {
  const o = openOrder(ctx, params, ['out']);
  if (!o) return nothing('Nothing to record', 'Only a delivery on the way has a result to record. Look at its status.');
  const result = field(choiceCards('result', 'Result', [{value: 'delivered', title: 'Delivered'}, {value: 'failed', title: 'Delivery failed'}], '', {shown: true, row: true}), 'result');
  const proof = field(choiceCards('proof', 'How you know', [{value: 'code', title: PROOFS.code, note: 'Read out by the driver or the customer'}, {value: 'call', title: PROOFS.call}], '', {shown: true, row: true}), 'proof') +
    (cashAtDoor(o) ? `<div class="form-field">${tickLine('got', `The driver collected ${money(handoverTotal(ctx.demo, o))} in cash`)}</div>` : '');
  const reasons = field(choiceCards('why-failed', 'Reason', DELIVERY_REASONS.map(r => ({value: r, title: r})), '', {shown: true, row: true}), 'why-failed');
  return pageHead({back: ROAD, title: 'Record the result', lead: `${o.id} · ${o.delivery.driver} is delivering to ${areaOf(o.delivery.address)}`}) +
    entryForm('record-form', entryPart('What happened', `${result}<div data-when="delivered" hidden>${proof}</div><div data-when="failed" hidden>${reasons}</div>`) +
      entryPart('Why you are recording it', text('why', 'Reason', 'Kept with your name')), cancelLink() + saveButton('record', 'Save the result'));
}

const dayTitle = n => (n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : dayName(dayIso(n)));
function timePage(ctx, params) {
  const o = openOrder(ctx, params, ['failed']);
  if (!o) return nothing('No new time to set', 'Only a failed delivery gets a new time.');
  const tries = o.delivery.attempts.length, last = lastTry(o);
  if (tries >= MAX_ATTEMPTS) return nothing('Three tries have failed', `${o.id} can only be cancelled now.`);
  const locked = !o.delivery.goodsBack;
  const days = field(choiceCards('day', 'Day', PICKUP_DAYS.map(n => ({value: dayIso(n), title: dayTitle(n), note: showDate(dayIso(n))})), '', {shown: true, row: true}), 'day');
  const times = field(choiceCards('window', 'Time', DELIVERY_WINDOWS.map(w => ({value: w, title: w})), '', {shown: true, row: true}), 'window');
  const lock = locked ? notice({title: 'Confirm the goods are back first', text: 'A new try can be set once the bag is back at the store.', tone: 'warning',
    action: button({label: 'Goods are back', variant: 'secondary', route: 'f68.road-back', query: {order: o.id, run: '1', to: 'time'}})}) : '';
  return pageHead({back: ROAD, title: 'New time', lead: `${o.id} · attempt ${tries} of ${MAX_ATTEMPTS} failed: ${last.reason.charAt(0).toLowerCase()}${last.reason.slice(1)}`}) + lock +
    entryForm('time-form', entryPart('When', days + times), cancelLink() + saveButton('time', 'Save the new time', locked));
}

function cancelPage(ctx, params) {
  const o = openOrder(ctx, params, ['pending', 'assigned', 'out', 'failed']);
  if (!o) return nothing('Nothing to cancel', 'This order is no longer open.');
  const problem = o.delivery.state === 'out' ? cancelDeliveryProblem(o, 'reason given') : '';
  if (problem) return nothing('Not yet', problem);
  return pageHead({back: ROAD, title: `Cancel ${o.id}`, lead: `${o.who} · ${o.delivery.address}`}) +
    entryForm('cancel-form', entryPart('Why', `<p class="card-text">The units reserved for it can be sold again. This cannot be undone.</p>${text('creason', 'Reason', 'The customer reads it')}`),
      button({label: 'Keep the order', variant: 'secondary', route: ROAD.route}) + saveButton('cancel', 'Cancel the order'));
}

// Another driver takes it, chosen in the approved choice window.
export function reassignWindow(ctx, o) {
  const why = d => (d.name === o.delivery.driver ? 'Has this delivery now' : d.today === 'leave' ? 'On leave today, so cannot be chosen.' : d.today === 'in' ? `Checked in · ${n1(d.left, 'stop', 'stops')} left` : 'Not checked in yet. Can still be chosen.');
  return dialog({id: 'reassign', title: `Give ${o.id} to another driver?`,
    body: `<p>${esc(o.delivery.driver)} no longer sees it. The new driver starts it from their list.</p>${choiceCards('to', 'Driver', driverDay(ctx.S).map(d => ({value: d.name, title: d.name, note: why(d), off: d.today === 'leave' || d.name === o.delivery.driver})))}<p class="field-error" id="to-error" role="alert"></p>`,
    actions: '<button class="btn btn-secondary" type="button" data-dialog-close data-initial data-move-no>Cancel</button><button class="btn btn-primary" type="button" data-move-yes>Give to this driver</button>'});
}
export function reassignSave(id) {
  const to = radio('to') || ((document.querySelector('#reassign input[name="to"]:checked') || {}).value || '');
  const S = loadSales(), o = orderOf(S, id), problem = reassignProblem(S, o, to);
  if (problem) { say('to', problem); return; }
  const r = reassign(S, o, to, actor());
  if (r.error) { say('to', r.error); return; }
  goTo('f68.road', {did: 'moved', order: id, to});
}

export const STEP_PAGES = {'f68.road-record': recordPage, 'f68.road-time': timePage, 'f68.road-cancel': cancelPage};

export function stepSave(what, params, ctxDemo) {
  const S = loadSales(), o = orderOf(S, params.get('order') || '');
  if (what === 'record') {
    const values = {result: radio('result'), proof: radio('proof'), got: ticked('got'), reason: radio('why-failed'), why: typed('why')};
    const e = o && isDelivery(o) ? recordProblems(o, values) : {};
    say('result', e.result || ''); say('proof', e.proof || ''); say('got', e.got || ''); say('why-failed', e.reason || ''); say('why', e.why || '');
    if (Object.keys(e).length) return;
    const r = recordResult(S, ctxDemo, o, values, actor());
    if (r.error) { say('why', r.error); return; }
    goTo('f68.road', {did: values.result === 'delivered' ? 'recorded' : 'recordedFail', order: o.id});
  }
  if (what === 'time') {
    const day = radio('day'), window = radio('window');
    say('day', day ? '' : 'Choose the day.'); say('window', window ? '' : 'Choose a time.');
    if (!day || !window) return;
    const r = newTime(S, o, {day, window}, actor());
    if (r.error) { say('window', r.error); return; }
    goTo('f68.assign', {did: 'newtime', order: o.id});
  }
  if (what === 'cancel') {
    const reason = typed('creason'), p = o ? cancelDeliveryProblem(o, reason) : 'Nothing was saved.';
    say('creason', p);
    if (p) return;
    const r = cancelDeliveryOrder(S, o, reason, actor());
    if (r.error) { say('creason', r.error); return; }
    goTo('f68.road', {did: 'cancelled', order: o.id});
  }
}
export const STEP_TOASTS = {moved: (id, to) => `${id} given to ${to}`, recorded: id => `${id} recorded as delivered, with your name`, recordedFail: id => `${id} recorded as failed, with your name`,
  newtime: id => `New time saved. Give ${id} to a driver`, cancelled: id => `${id} cancelled and its stock released`};
