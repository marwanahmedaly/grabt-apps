// Every form of the Brain (sample system/look/?s=product: one panel, the name of each part beside its fields, Cancel then the main action).
// One description for each form; one function draws and saves them all. What is typed stays in the address (v_name), so an error keeps it.
import {button, formField, alert, checkRow, notice} from '../../components/ui.js';
import {formShell, formCard, choiceField, missingPage, factsPanel} from '../../components/list-parts.js';
import {dateInput} from '../team/team-frame.js';
import {goInside} from '../../components/inside.js';
import * as B from '../../components/brain-data.js';

const text = (k, label, more = {}) => ({k, label, ...more});
const amount = (k, label, c, more = {}) => ({k, label: `${label} (${B.COUNTRIES[c].currency})`, mode: 'decimal', ...more});
const number = (k, label, more = {}) => ({k, label, mode: 'numeric', ...more});
const pick = (k, label, options, more = {}) => ({k, label, type: 'choice', options: options.map(o => (Array.isArray(o) ? {value: o[0], label: o[1]} : {value: o, label: o})), ...more});
const date = (k, label, more = {}) => ({k, label, type: 'date', ...more});
const store = id => B.storeOf(id);
const toStore = s => ({label: s.name, route: 'b.store', query: {id: s.id}});
const reasonField = (label = 'Why', more = {}) => text('reason', label, {help: 'The store sees this in its activity', ...more});
const cities = c => B.load().cities.filter(x => x.country === c).map(x => x.name);
const REQUIRED_EMAIL = e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e || '');

// Each form: (params) => {need, title, lead, back, main, cards, defaults, save(values) -> result, after(result, values) -> {route, query, say}}
const FORMS = {
  store: () => ({need: 'store.edit', title: 'Add store', lead: 'The owner gets an invitation. The free trial starts today.', back: {label: 'Stores', route: 'b.stores'}, main: 'Add store',
    defaults: {country: B.country() === 'EG' ? 'EG' : 'SA'},
    cards: v => [['Business', '', [text('name', 'Business name'), pick('type', 'Type', B.TYPES), pick('country', 'Country', Object.entries(B.COUNTRIES).map(([k, c]) => [k, c.name])), pick('city', 'City', cities(v.country))]],
      ['First branch', '', [text('branch', 'Branch name')]], ['Owner', 'Who signs in first.', [text('owner', 'Full name'), text('email', 'Email'), text('phone', 'Phone')]]],
    save: v => (!REQUIRED_EMAIL(v.email) ? {field: 'email', error: 'Enter an email address, such as name@shop.com.'} : B.allStores().some(s => s.name.toLowerCase() === v.name.trim().toLowerCase()) ? {field: 'name', error: 'A store already has this name.'} : B.addStore(v)),
    after: r => ({route: 'b.store', query: {id: r.id}, say: 'Store added. The owner is invited.'})}),

  details: p => { const s = store(p.get('id')); return {need: 'store.edit', title: 'Edit details', lead: s.name, back: toStore(s), main: 'Save changes',
    defaults: {city: s.city, owner: s.owner, email: s.email, drivers: s.drivers},
    cards: () => [['Business', '', [pick('city', 'City', cities(s.country))]], ['Delivery', 'Set once. Orders already accepted keep their drivers.', [pick('drivers', 'Delivery by', [['grabt', 'Grabt delivery'], ['own', 'The store’s own drivers']])]],
      // The sample business keeps its owner in its own Team.
      ...(s.id === B.ERP_STORE ? [] : [['Owner', '', [text('owner', 'Full name'), text('email', 'Email')]]]), ['Reason', '', [reasonField()]]],
    save: v => B.editStore(s.id, {...v, type: s.type}), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Details saved.'})}; },

  type: p => { const s = store(p.get('id')); return {need: 'store.edit', title: 'Change business type', lead: `${s.name} · now ${s.type}`, back: toStore(s), main: 'Change type', defaults: {type: s.type},
    note: 'Their products keep their categories. Only new categories, units and warning days come from the new type, and the owner’s own changes stay.',
    cards: () => [['The new type', 'Market and Pharmacy have ready lists. A Custom business makes its own.', [pick('type', 'Business type', B.TYPES)]]],
    save: v => B.setStoreType(s.id, v.type), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Type changed. The owner is told.'})}; },

  branch: p => { const s = store(p.get('id')); return {need: 'store.edit', title: 'Add branch or warehouse', lead: s.name, back: toStore(s), main: 'Add branch', defaults: {kind: 'Branch', city: s.city},
    cards: () => [['Place', 'A warehouse only keeps stock.', [pick('kind', 'Kind', ['Branch', 'Warehouse']), text('name', 'Name'), pick('city', 'City', B.branchCities(s.id)), ...(s.id === B.ERP_STORE ? [text('address', 'Address'), text('phone', 'Phone', {help: 'Ten digits, starting with 05'}), text('hours', 'Open', {help: 'Such as 07:00 to 23:00'})] : [])]], ['Reason', '', [reasonField()]]],
    save: v => B.addBranch(s.id, v), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Branch added.'})}; },

  person: p => { const s = store(p.get('id')); return {need: 'store.edit', title: 'Invite person', lead: s.name, back: toStore(s), main: 'Send invitation', defaults: {},
    cards: () => [['Person', 'They choose their own password.', [text('name', 'Full name'),
      // The sample business has its own Team, which needs an email, one of its roles and where the person works.
      ...(s.id === B.ERP_STORE ? [text('email', 'Email'), pick('role', 'Role', B.storeRoles()), pick('place', 'Works at', B.storePlaces())]
        : [pick('role', 'Role', ['Store manager', 'Cashier', 'Stock keeper', 'Delivery driver', 'Finance'])])]], ['Reason', '', [reasonField()]]],
    save: v => B.invitePerson(s.id, v), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Invitation sent.'})}; },

  note: p => { const s = store(p.get('id')); return {need: 'store.edit', title: 'Add note', lead: s.name, back: toStore(s), main: 'Save note', defaults: {},
    cards: () => [['Note', 'Only Grabt sees it.', [text('text', 'Note')]]], save: v => B.addNote(s.id, v.text), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Note saved.'})}; },

  suspend: p => { const s = store(p.get('id')); return {need: 'store.suspend', title: 'Suspend store', lead: s.name, back: toStore(s), main: 'Suspend store', danger: true, defaults: {},
    note: 'Its listings stop showing at once and shoppers cannot order. You can reopen it.',
    cards: () => [['Why', 'The owner is told these words.', [text('reason', 'Reason')]]], save: v => B.suspendStore(s.id, v.reason), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Store suspended.'})}; },

  trial: p => { const s = store(p.get('id')); return {need: 'store.edit', title: 'Extend the trial', lead: s.name, back: toStore(s), main: 'Extend trial', defaults: {days: '7'},
    cards: () => [['Longer', `The trial ${B.daysFrom(s.plan.trialEnds) < 0 ? 'ended' : 'ends'} on ${B.day(s.plan.trialEnds)}.`, [pick('days', 'Add', [['7', '7 days'], ['14', '14 days'], ['30', '30 days']]), reasonField()]]],
    save: v => B.extendTrial(s.id, v.days, v.reason), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Trial extended.'})}; },

  payment: p => { const s = store(p.get('id')), owed = B.owedBy(s); return {need: 'money.pay', title: 'Record payment', lead: `${s.name} owes ${B.money(owed, s.country)}`, back: p.get('back') === 'owed' ? {label: 'Money', route: 'b.money', query: {tab: 'owed'}} : toStore(s), main: 'Record payment', defaults: {amount: owed.toFixed(2)},
    cards: () => [['Payment', 'Money that has reached Grabt.', [amount('amount', 'Amount', s.country), text('ref', 'Bank or wallet reference')]]],
    save: v => B.recordPayment(s.id, v.amount, v.ref), after: () => (p.get('back') === 'owed' ? {route: 'b.money', query: {tab: 'owed'}, say: 'Payment recorded.'} : {route: 'b.store', query: {id: s.id}, say: 'Payment recorded.'})}; },

  balance: p => { const s = store(p.get('id')); return {need: 'money.pay', title: 'Correct the balance', lead: s.name, back: toStore(s), main: 'Save correction', defaults: {},
    cards: () => [['Correction', 'For a mistake only. It cannot be removed, only corrected again.', [pick('direction', 'Change', [['add', 'We owe the store more'], ['take', 'The store owes more']]), amount('amount', 'Amount', s.country), reasonField('Why')]]],
    summary: v => (Number(v.amount) > 0 && v.direction ? [['Balance now', B.money(B.balanceOf(s.id), s.country)], ['Balance after', B.money(B.balanceOf(s.id) + (v.direction === 'add' ? 1 : -1) * Number(v.amount), s.country)]] : []),
    save: v => B.adjustBalance(s.id, v.direction, v.amount, v.reason), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Balance corrected.'})}; },

  enter: p => { const s = store(p.get('id')); return {need: 'store.enter', title: 'Open their store', lead: s.name, back: toStore(s), main: 'Open their store', defaults: {},
    note: 'You see their screens as they do. Each visit is recorded, and the owner can read why.',
    cards: () => [['Why', 'A short reason, such as the help they asked for.', [text('reason', 'Reason')]]], save: v => B.enterStore(s.id, v.reason),
    after: (r, v) => { goInside({store: s.id, name: s.name, reason: v.reason.trim()}); return {url: '../overview/dashboard.html?state=f11.dashboard'}; }}; },

  paid: p => { const x = B.payoutOf(p.get('id')), s = store(x.store); return {need: 'money.pay', title: 'Mark as paid', lead: `${x.id} · ${B.money(x.amount, s.country)} to ${s.name}`, back: {label: x.id, route: 'b.payout', query: {id: x.id}}, main: 'Mark as paid', defaults: {},
    cards: () => [['Payment', 'Send the money first, then record it here.', [text('ref', 'Bank or wallet reference')]]], save: v => B.markPaid(x.id, v.ref), after: () => ({route: 'b.payout', query: {id: x.id}, say: 'Payout marked as paid.'})}; },
  failed: p => { const x = B.payoutOf(p.get('id')); return {need: 'money.pay', title: 'The bank returned it', lead: x.id, back: {label: x.id, route: 'b.payout', query: {id: x.id}}, main: 'Mark as failed', defaults: {},
    cards: () => [['What the bank said', '', [text('reason', 'Reason')]]], save: v => B.markFailed(x.id, v.reason), after: () => ({route: 'b.payout', query: {id: x.id}, say: 'Payout marked as failed.'})}; },
  reject: p => { const x = B.payoutOf(p.get('id')); return {need: 'money.pay', title: 'Refuse payout', lead: x.id, back: {label: x.id, route: 'b.payout', query: {id: x.id}}, main: 'Refuse payout', danger: true, defaults: {},
    cards: () => [['Why', 'The store reads these words.', [text('reason', 'Reason')]]], save: v => B.rejectPayout(x.id, v.reason), after: () => ({route: 'b.payout', query: {id: x.id}, say: 'Payout refused.'})}; },

  chatpass: p => { const c = B.chatOf(p.get('id')); return {need: 'requests.handle', title: 'Pass the chat', lead: `Chat with ${c.who}`, back: {label: c.who, route: 'b.chats', query: {id: c.id, view: 'mine'}}, main: 'Pass the chat', defaults: {},
    cards: () => [['Who gets it', 'They see it under Mine. Your note about it stays in the chat.', [pick('to', 'Person', B.salesPeople().filter(n => n !== B.me().name).map(n => [n, n]))]]], save: v => B.passChat(c.id, v.to), after: () => ({route: 'b.chats', query: {id: c.id, view: 'all'}, say: 'Chat passed.'})}; },
  reply: p => { const m = B.messageOf(p.get('id')); return {need: 'requests.handle', title: 'Answer', lead: `To ${m.name}`, back: {label: m.name, route: 'b.message', query: {id: m.id}}, main: 'Send answer', defaults: {},
    note: `“${m.text}”`, cards: () => [['Answer', 'In this prototype, no email is sent.', [text('text', 'Your answer')]]], save: v => B.replyMessage(m.id, v.text), after: () => ({route: 'b.message', query: {id: m.id}, say: 'Answer sent.'})}; },

  demo: p => { const d = B.load().demos.find(x => x.id === p.get('id')); return {need: 'requests.handle', title: 'Book the demo', lead: d.company, back: {label: d.company, route: 'b.demo', query: {id: d.id}}, main: 'Book the demo', defaults: {when: d.when || '', note: d.note || ''},
    cards: () => [['Demo', '', [date('when', 'Day'), text('note', 'Note', {optional: true})]]], save: v => B.setDemo(d.id, 'scheduled', v), after: () => ({route: 'b.demo', query: {id: d.id}, say: 'Demo booked.'})}; },
  appnote: p => { const a = B.load().applications.find(x => x.id === p.get('id')); return {need: 'requests.handle', title: 'Add note', lead: a.name, back: {label: a.name, route: 'b.application', query: {id: a.id}}, main: 'Save note', defaults: {note: a.note},
    cards: () => [['Note', 'Only your team sees it.', [text('note', 'Note')]]], save: v => B.setApplication(a.id, a.status, v.note), after: () => ({route: 'b.application', query: {id: a.id}, say: 'Note saved.'})}; },

  assign: p => { const o = B.orderOf(p.get('id')), free = B.driversFor(o); return {need: 'delivery.manage', title: o.driver ? 'Give to another driver' : 'Assign driver', lead: `${o.id} · ${B.nameOfStore(o.store)}`, back: {label: o.id, route: 'b.order', query: {id: o.id}}, main: 'Assign driver', defaults: {driver: free[0]?.id || ''},
    cards: () => [['Driver', 'The free driver nearest to the store is chosen for you.', [pick('driver', 'Driver', free.map(d => [d.id, `${d.name} · ${d.city} · ${B.plural(B.ordersNow(d.id), 'order')} now`]))]]],
    save: v => B.assignDriver(o.id, v.driver), after: () => ({route: 'b.order', query: {id: o.id}, say: 'Driver assigned. The shopper and the store are told.'})}; },
  undelivered: p => { const o = B.orderOf(p.get('id')); return {need: 'delivery.manage', title: 'Delivery failed', lead: o.id, back: {label: o.id, route: 'b.order', query: {id: o.id}}, main: 'Save', defaults: {},
    cards: () => [['What happened', '', [text('reason', 'Reason')]]], save: v => B.setDelivered(o.id, false, v.reason), after: () => ({route: 'b.order', query: {id: o.id}, say: 'Saved as not delivered.'})}; },
  cancel: p => { const o = B.orderOf(p.get('id')); return {need: 'delivery.manage', title: 'Cancel order', lead: o.id, back: {label: o.id, route: 'b.order', query: {id: o.id}}, main: 'Cancel order', danger: true, cancelWord: 'Keep order', defaults: {},
    cards: () => [['Why', 'The shopper and the store are told.', [text('reason', 'Reason')]]], save: v => B.cancelOrder(o.id, v.reason), after: () => ({route: 'b.order', query: {id: o.id}, say: 'Order cancelled.'})}; },

  driver: () => ({need: 'delivery.manage', title: 'Add driver', lead: 'The driver gets an invitation on their phone.', back: {label: 'Delivery', route: 'b.delivery', query: {tab: 'drivers'}}, main: 'Add driver', defaults: {},
    cards: () => [['Driver', '', [text('name', 'Full name'), text('phone', 'Phone'), pick('office', 'Delivery office', B.offices().filter(o => o.status === 'active').map(o => [o.id, `${o.name}, ${o.city}`])), pick('start', 'Starts from', B.load().starts.filter(x => x.active && B.here(x.country)).map(x => [x.id, `${x.name}, ${x.city}`]))]]],
    save: v => B.addDriver(v), after: r => ({route: 'b.driver', query: {id: r.id}, say: 'Driver added and invited.'})}),
  office: () => ({need: 'delivery.manage', title: 'Add delivery office', lead: 'A contracted office that delivers marketplace orders.', back: {label: 'Delivery', route: 'b.delivery', query: {tab: 'offices'}}, main: 'Add office', defaults: {},
    cards: () => [['Office', '', [text('name', 'Office name'), pick('city', 'City', B.load().cities.filter(c => c.active && B.here(c.country)).map(c => c.name))]], ['Contact', 'Who Grabt calls about the money.', [text('contact', 'Full name'), text('phone', 'Phone')]]],
    save: v => B.addOffice(v), after: r => ({route: 'b.office', query: {id: r.id}, say: 'Office added.'})}),
  point: () => ({need: 'delivery.manage', title: 'Add start point', lead: 'Where drivers begin their day.', back: {label: 'Delivery', route: 'b.delivery', query: {tab: 'points'}}, main: 'Add start point', defaults: {},
    cards: () => [['Start point', '', [text('name', 'Name'), pick('city', 'City', B.load().cities.filter(c => c.active && B.here(c.country)).map(c => c.name))]]],
    save: v => B.addStart(v), after: () => ({route: 'b.delivery', query: {tab: 'points'}, say: 'Start point added.'})}),

  pause: p => { const l = B.listingOf(p.get('id')); return {need: 'market.moderate', title: 'Pause listing', lead: `${l.product} · ${B.nameOfStore(l.store)}`, back: {label: l.product, route: 'b.listing', query: {id: l.id}}, main: 'Pause listing', defaults: {},
    note: 'Shoppers stop seeing it until Grabt shows it again. The store cannot undo this.', cards: () => [['Why', 'The store reads these words.', [text('reason', 'Reason')]]],
    save: v => B.setListing(l.id, 'paused', v.reason), after: () => ({route: 'b.listing', query: {id: l.id}, say: 'Listing paused. The store is told.'})}; },

  remove: p => { const l = B.listingOf(p.get('id')); return {need: 'market.moderate', title: 'Remove listing', lead: `${l.product} · ${B.nameOfStore(l.store)}`, back: {label: l.product, route: 'b.listing', query: {id: l.id}}, main: 'Remove listing', danger: true, defaults: {},
    note: 'Shoppers stop seeing it. It cannot be put back; the store makes a new one.', cards: () => [['Why', 'The store reads these words.', [text('reason', 'Reason')]]],
    save: v => B.setListing(l.id, 'removed', v.reason), after: () => ({route: 'b.listing', query: {id: l.id}, say: 'Listing removed. The store is told.'})}; },

  block: p => { const c = B.shopperOf(p.get('id')); return {need: 'shopper.manage', title: 'Block shopper', lead: c.name, back: {label: c.name, route: 'b.shopper', query: {id: c.id}}, main: 'Block shopper', danger: true, defaults: {},
    note: 'They cannot order until you unblock them.', cards: () => [['Why', '', [text('reason', 'Reason')]]], save: v => B.setShopper(c.id, 'blocked', v.reason), after: () => ({route: 'b.shopper', query: {id: c.id}, say: 'Shopper blocked.'})}; },

  refund: p => complaintForm(p, 'refunded', 'Refund', 'Refund', 'Refunded. The shopper is told.'),
  answer: p => complaintForm(p, 'answered', 'Answer without refund', 'Send answer', 'Answer sent.'),
  norefund: p => complaintForm(p, 'refused', 'Refuse refund', 'Refuse refund', 'Refund refused. The shopper is told.'),

  ad: () => ({need: 'ads.sell', title: 'Sell a placement', lead: 'A banner or a sponsored product, for chosen days.', back: {label: 'Ads', route: 'b.ads'}, main: 'Sell placement', defaults: {},
    cards: v => { const s = v.store && store(v.store); return [['Ad', '', [pick('store', 'Store', B.stores().filter(x => ['active', 'owes', 'trial'].includes(B.statusOf(x))).map(x => [x.id, x.name]), {search: true}), pick('slot', 'Place', B.SLOTS), text('title', 'Title shoppers see')]],
      ['Days and price', 'A banner is sold to one store at a time in a country.', [date('from', 'From'), date('to', 'To'), amount('price', 'Price', s ? s.country : 'SA', {help: s ? `A monthly ad plan is ${B.money(B.load().settings[s.country].adPrice, s.country)}` : ''})]]]; },
    save: v => B.sellAd(v), after: () => ({route: 'b.ads', query: {}, say: 'Placement sold.'})}),

  send: p => { const m = p.get('id') && B.load().sends.find(x => x.id === p.get('id')); return {need: 'message.send', title: m ? 'Edit message' : 'New message', lead: 'A notification in the app.', back: {label: 'Messages', route: 'b.messages', query: {tab: m ? 'planned' : 'sent'}}, main: 'Save',
    defaults: m ? {audience: m.audience, title: m.title, text: m.text, when: m.status === 'draft' ? 'draft' : 'later', on: m.on} : {when: 'now'},
    cards: v => [['Who', v.audience ? `${B.plural(B.audienceCount(v.audience), 'person', 'people')} will get it.` : '', [pick('audience', 'Send to', B.AUDIENCES)]], ['Message', '', [text('title', 'Title'), text('text', 'Text')]],
      ['When', '', [pick('when', 'Send', [['now', 'Now'], ['later', 'On a day'], ['draft', 'Keep as draft']]), ...(v.when === 'later' ? [date('on', 'Day')] : [])]]],
    mainOf: v => (v.when === 'later' ? 'Plan message' : v.when === 'draft' ? 'Save draft' : 'Send message'),
    save: v => B.sendMessage({...v, id: m ? m.id : ''}), after: (r, v) => ({route: 'b.messages', query: {tab: v.when === 'now' ? 'sent' : 'planned'}, say: v.when === 'now' ? 'Message sent.' : v.when === 'later' ? 'Message planned.' : 'Draft saved.'})}; },

  member: () => ({need: 'team.manage', title: 'Invite', lead: 'A person of Grabt’s team.', back: {label: 'Team', route: 'b.team'}, main: 'Send invitation', defaults: {},
    cards: () => [['Person', '', [text('name', 'Full name'), text('email', 'Email')]], ['Role', 'The role decides the pages and what they may change.', [pick('role', 'Role', Object.entries(B.ROLES).map(([k, r]) => [k, r.name]))]]],
    save: v => (!REQUIRED_EMAIL(v.email) ? {field: 'email', error: 'Enter an email address, such as name@grabt.com.'} : B.inviteMember(v)), after: () => ({route: 'b.team', query: {}, say: 'Invitation sent.'})}),
  role: p => { const t = B.load().team.find(x => x.id === p.get('id')); return {need: 'team.manage', title: 'Change role', lead: t.name, back: {label: 'Team', route: 'b.team'}, main: 'Save changes', defaults: {role: t.role},
    cards: v => [['Role', B.ROLES[v.role].does, [pick('role', 'Role', Object.entries(B.ROLES).map(([k, r]) => [k, r.name]))]]], save: v => B.setMember(t.id, {role: v.role}), after: () => ({route: 'b.team', query: {}, say: 'Role changed.'})}; },

  tiers: p => settingsForm(p, 'tiers', 'Commission', B.feeTerms().tiers.map((r, i) => number(`r${i}`, `${r.label}: commission (%)`)), false, 'What a store pays on a marketplace sale, by how much the product is discounted. A new value applies from today. Earlier days keep the old one.'),
  share: p => settingsForm(p, 'share', 'Delivery office share', [number('officeShare', 'Share of each delivery (%)')], false, 'What Grabt takes from each delivery an office makes. An office may have its own share.'),
  service: p => { const c = p.get('id') === 'EG' ? 'EG' : 'SA'; return settingsForm(p, 'service', 'Shopper service fee', [number('serviceFee', 'Service fee (%)'), amount('serviceMin', 'Least on one order', c), amount('serviceMax', 'Most on one order', c)], false, 'Paid by the shopper on each order. The percentage is the same in both countries; the least and the most are for this country.'); },
  fees: p => settingsForm(p, 'fees', 'VAT and ads', [number('vat', 'VAT (%)'), amount('adPrice', 'Ad plan a month', p.get('id') === 'EG' ? 'EG' : 'SA')]),
  plans: p => { const c = B.COUNTRIES[p.get('id')] ? p.get('id') : 'SA'; return settingsForm(p, 'yearly', 'Yearly fee', [amount('listYearly', 'Each branch or warehouse, list price a year', c), amount('listExtraUser', 'Each extra user, list price a year', c), number('discount', 'Launch discount (%)', {help: '0 when there is no offer. The price you pay is worked out from it.'}), number('freeUsers', 'Users included in each'), number('trial', 'Free trial (days)'), number('grace', 'Days to pay after a failed payment')]); },
  commission: p => { const s = store(p.get('id')); return {need: 'settings.edit', title: 'Set commission', lead: `${s.name} · now ${B.rateOf(s.id)}`, back: toStore(s), main: 'Save changes', defaults: {rate: s.commission ? String(s.commission.rate) : ''},
    cards: () => [['Commission', `Leave it empty for the standard rows (${B.feeTerms().commissionText}). It applies to new orders.`, [number('rate', 'Commission (%)', {optional: true})]], ['Reason', '', [reasonField()]]],
    save: v => B.setStoreCommission(s.id, v.rate || '', v.reason), after: () => ({route: 'b.store', query: {id: s.id}, say: 'Commission saved.'})}; },
  officeshare: p => { const o = B.officeOf(p.get('id')); return {need: 'settings.edit', title: 'Set share', lead: `${o.name} · now ${B.shareRateOf(o.id)}%`, back: {label: o.name, route: 'b.office', query: {id: o.id}}, main: 'Save changes', defaults: {rate: o.share === null ? '' : String(o.share)},
    cards: () => [['Share', `Leave it empty for the standard ${B.feeTerms().officeShare}%. It applies to weeks not closed yet.`, [number('rate', 'Share of each delivery (%)', {optional: true})]], ['Reason', '', [text('reason', 'Why', {optional: true})]]],
    save: v => B.setOfficeShare(o.id, v.rate || '', v.reason), after: () => ({route: 'b.office', query: {id: o.id}, say: 'Share saved.'})}; },
  settle: p => { const x = B.closingOf(p.get('id')), o = B.officeOf(x.office), net = B.netOfClosing(x); return {need: 'money.pay', title: 'Record the money', lead: `${o.name} · ${net >= 0 ? 'pays Grabt' : 'Grabt pays'} ${B.money(Math.abs(net), o.country)}`, back: {label: 'The week', route: 'b.closing', query: {id: x.id}}, main: 'Mark as paid', defaults: {},
    cards: () => [['Payment', 'Record it once the money has moved.', [text('ref', 'Bank reference')]]], save: v => B.settleClosing(x.id, v.ref), after: () => ({route: 'b.closing', query: {id: x.id}, say: 'Money recorded.'})}; },
  delivery: p => settingsForm(p, 'orders and delivery', 'Orders and delivery', [number('delivery', 'Delivery fee'), number('minOrder', 'Smallest order')]),
  payments: p => settingsForm(p, 'payments and payouts', 'Payments and payouts', [], true),

  pricing: () => ({need: 'settings.edit', title: 'Edit pricing rules', lead: 'For stores that turn automatic price drops on.', back: {label: 'Settings', route: 'b.settings', query: {tab: 'pricing'}}, main: 'Save changes', defaults: {...B.load().pricing},
    cards: () => [['Price drops', '', [number('maxDiscount', 'Highest discount (%)'), number('stepMinutes', 'Looks again every (minutes)'), number('fireHours', 'Fire offer in the last (hours)'), number('safetyMargin', 'Margin kept above cost (%)')]], ['Deal alerts', '', [number('likelyBuyers', 'People told about one offer'), number('dailyAlerts', 'Alerts to one person a day')]]],
    save: v => B.savePricing(Object.fromEntries(Object.keys(B.load().pricing).map(k => [k, v[k]]))), after: () => ({route: 'b.settings', query: {tab: 'pricing'}, say: 'Automatic price drops saved.'})}),
  city: () => ({need: 'settings.edit', title: 'Add city', lead: 'It is closed to shoppers until you open it.', back: {label: 'Settings', route: 'b.settings', query: {tab: 'places'}}, main: 'Add city', defaults: {country: B.country() === 'EG' ? 'EG' : 'SA'},
    cards: () => [['City', '', [pick('country', 'Country', Object.entries(B.COUNTRIES).map(([k, c]) => [k, c.name])), text('name', 'Name')]]], save: v => B.addCity(v), after: () => ({route: 'b.settings', query: {tab: 'places'}, say: 'City added.'})}),
  job: p => { const j = p.get('id') && B.load().jobs.find(x => x.id === p.get('id')); return {need: 'settings.edit', title: j ? 'Edit opening' : 'New opening', lead: 'A job on Grabt’s website.', back: {label: 'Settings', route: 'b.settings', query: {tab: 'jobs'}}, main: 'Save opening', defaults: j ? {...j} : {status: 'draft'},
    cards: () => [['Job', '', [text('title', 'Job title'), pick('department', 'Department', ['Engineering', 'Product', 'Design', 'Operations', 'Sales', 'Marketing', 'Customer success', 'Finance']), text('place', 'Place')]], ['Website', '', [pick('status', 'Status', [['draft', 'Draft'], ['published', 'Published'], ['closed', 'Closed']])]]],
    save: v => B.saveJob({...v, id: j ? j.id : ''}), after: () => ({route: 'b.settings', query: {tab: 'jobs'}, say: 'Opening saved.'})}; },
};

function complaintForm(p, how, title, main, say) {
  const x = B.complaintOf(p.get('id')), c = store(x.storeId).country;
  return {need: 'shopper.manage', title, lead: `${x.who} · order ${x.order} · ${B.money(x.total, c)}`, back: {label: `Complaint from ${x.who}`, route: 'b.complaint', query: {id: x.id}}, main, danger: how === 'refused', defaults: {},
    note: `“${x.text}”`, cards: () => [...(how === 'refunded' ? [['Refund', 'No more than the order total.', [amount('amount', 'Amount', c), pick('paidBy', 'Who pays', [['store', 'The store, from its next payout'], ['grabt', 'Grabt']])]]] : []), ['Answer', 'The shopper reads these words.', [text('answer', 'Your answer')]]],
    save: v => B.answerComplaint(x.id, how, v), after: () => ({route: 'b.complaint', query: {id: x.id}, say})};
}

const METHODS = {SA: ['Mada', 'Apple Pay', 'Card', 'Cash on pickup', 'Cash on delivery'], EG: ['Vodafone Cash', 'Card', 'Cash on pickup', 'Cash on delivery']};
function settingsForm(p, part, title, fields, methods = false, words = 'A new value applies from today. Earlier days keep the old one.') {
  const c = B.COUNTRIES[p.get('id')] ? p.get('id') : 'SA', t = B.feeTerms(), s = {...B.load().settings[c], serviceFee: t.serviceFee, serviceMin: t.serviceLimits[c].min ?? '', serviceMax: t.serviceLimits[c].max ?? '', officeShare: t.officeShare, discount: t.discount[c], listYearly: t.listYearly[c], listExtraUser: t.listExtraUser[c], freeUsers: t.freeUsers[c], ...Object.fromEntries(t.tiers.map((r, i) => [`r${i}`, r.rate]))};
  return {need: 'settings.edit', title: `Edit ${title.toLowerCase().replace("grabt", "Grabt")}`, lead: B.COUNTRIES[c].name, back: {label: 'Settings', route: 'b.settings', query: {c}}, main: 'Save changes',
    defaults: Object.fromEntries([...fields.map(f => [f.k, String(s[f.k])]), ...(methods ? METHODS[c].map((m, i) => [`m${i}`, s.methods.includes(m) ? '1' : '0']) : [])]),
    cards: v => [...(fields.length ? [[title, words, fields]] : []), ...(methods ? [['Shoppers pay by', 'At least one.', METHODS[c].map((m, i) => ({k: `m${i}`, label: m, type: 'check'}))]] : [])],
    save: v => { const values = Object.fromEntries(fields.map(f => [f.k, v[f.k]])); if (methods) { values.methods = METHODS[c].filter((m, i) => v[`m${i}`] === '1'); if (!values.methods.length) return {error: 'Choose at least one way to pay.'}; } return B.saveSettings(c, part, values); },
    after: () => ({route: 'b.settings', query: {c}, say: 'Settings saved.'})};
}

/* ---------- drawing and saving ---------- */
const GONE = {label: 'Home', route: 'b.home'};
export function formOf(params) { try { return FORMS[params.get('f')]?.(params) || null; } catch (e) { return null; } }

export function valuesOf(form, params) {
  const v = {...form.defaults};
  for (const [k, x] of params) if (k.startsWith('v_')) v[k.slice(2)] = x;
  return v;
}
const field = (f, v, errors) => {
  const value = v[f.k] ?? '', error = errors.field === f.k ? errors.error : '';
  if (f.type === 'choice') return choiceField({id: `v-${f.k}`, label: f.label, param: `v_${f.k}`, value, options: f.options, error, help: f.help || '', ...(f.search ? {search: true, searchLabel: `Search ${f.label.toLowerCase()}`} : {})});
  if (f.type === 'date') return dateInput(`v_${f.k}`, {label: f.label, value, error, helper: f.help || ''});
  if (f.type === 'check') return checkRow({label: f.label, checked: value === '1', set: `v_${f.k}=${value === '1' ? '0' : '1'}`, key: f.k});
  const html = formField({id: `v-${f.k}`, label: `${f.label}${f.optional ? ' (optional)' : ''}`, value, error, helper: error ? '' : f.help || ''});
  return html.replace(`<input class="input" id="v-${f.k}"`, `<input class="input" id="v-${f.k}" data-param="v_${f.k}" data-commit data-key="v_${f.k}"${f.mode ? ` inputmode="${f.mode}"` : ''} autocomplete="off"`);
};

export function formPage(params) {
  const form = formOf(params);
  if (!form) return missingPage(GONE, 'Form not found', 'Open it from the page it belongs to.');
  if (!B.may(form.need)) return missingPage(form.back, 'Your role cannot do this', `Only ${B.whoMay(form.need)} can. Use Switch person to change.`);
  const v = valuesOf(form, params), errors = {error: params.get('err') || '', field: params.get('bad') || ''};
  if (params.get('ask')) v.ask = true;
  const cards = form.cards(v);
  const fields = cards.flatMap(c => c[2]);
  const empty = fields.some(f => !f.optional && f.type !== 'check' && !String(v[f.k] ?? '').trim());
  const summary = form.summary?.(v) || [];
  const html = cards.map(([title, words, list]) => formCard(title, `<div class="form-grid">${list.map(f => field(f, v, errors)).join('')}</div>`, words)).join('') + (summary.length ? formCard('After saving', factsPanel(summary)) : '');
  const query = {f: params.get('f'), ...Object.fromEntries([...params].filter(([k]) => ['id', 'back', 'ask'].includes(k) || k.startsWith('v_'))), do: 'save'};
  const main = button({label: form.mainOf ? form.mainOf(v) : form.main, variant: form.danger ? 'danger' : 'primary', route: 'b.form', query, disabled: empty});
  const note = `${errors.error && !errors.field ? alert({title: 'Not saved', text: errors.error}) : ''}${form.note ? notice({title: form.note}) : ''}`;
  const shell = formShell({back: form.back, title: form.title, lead: form.lead, note, cards: html, main});
  return form.cancelWord ? shell.replace('<span>Cancel</span>', `<span>${form.cancelWord}</span>`).replace('>Cancel</button><button class="btn btn-danger', `>${form.cancelWord}</button><button class="btn btn-danger`) : shell;
}
