// Live chat with shoppers (Requests, Chats): a list of chats beside the open conversation, with the reply bar pinned under it.
// The shop and the Brain read the same chats (components/grabt-link.js). Design: the sample "Brain live chat", redrawn 18 December 2026.
import {chip, linkTabs, esc, button} from '../../components/ui.js';
import {icon} from '../../system/icons.js';
import {panel, panelHead, moreMenu, facts} from '../../components/retail-parts.js';
import {filterBar, optionsOf, textLink} from '../../components/list-parts.js';
import * as B from '../../components/brain-data.js';
import {head, section, nothing, cannot} from './frame.js';
import {requestTabs, requestBadges} from './requests.js';

const first = name => String(name || '').split(' ')[0];
function status(c) {
  if (c.status === 'closed') return ['neutral', 'Closed'];
  if (c.status === 'answered') return ['success', 'Answered'];
  return c.owner ? ['warning', `With ${first(c.owner)}`] : ['danger', 'Waiting'];
}
const when = c => {
  if (!c.waits || c.on !== B.TODAY_ISO) return c.on === B.TODAY_ISO ? c.time : B.day(c.on);
  const [h, m] = c.time.split(':').map(Number), now = new Date(), mins = Math.max(1, now.getHours() * 60 + now.getMinutes() - (h * 60 + m));
  return mins < 60 ? `${mins} min` : `${Math.floor(mins / 60)} h`;
};
const qs = o => new URLSearchParams(o).toString();

function item(c, view, open, details) {
  const [tone, word] = status(c);
  return `<a class="chat-item${c.id === open ? ' is-open' : ''}" href="#" data-route-to="b.chats" data-query="${esc(qs({view, id: c.id}))}"${c.id === open ? ' aria-current="true"' : ''}>` +
    `<span class="chat-who"><strong>${esc(c.who)}</strong><small>${esc(c.last)}</small></span><span class="chat-side"><span class="chat-when${c.waits && !c.owner ? ' is-late' : ''}">${esc(when(c))}</span>${chip(tone, word)}</span></a>`;
}

function bubble(l) {
  const kind = l.from === 'shopper' ? 'is-them' : l.from === 'grabt' ? 'is-us' : 'is-note';
  const by = l.from === 'shopper' ? '' : ` · ${l.by}`, day = l.on === B.TODAY_ISO ? l.time : `${B.day(l.on)}, ${l.time}`;
  return `<div class="chat-bubble ${kind}">${l.from === 'note' ? '<strong class="chat-note-tag">Internal note</strong>' : ''}<p dir="auto">${esc(l.text)}</p><small>${esc(day)}${esc(by)}</small></div>`;
}

// The reply bar. It keeps what is typed in the page (no address change), so nothing is lost while you write; Enter sends, Shift+Enter starts a new line.
function composer(c, me, view) {
  if (c.status === 'closed') return `<div class="chat-reply"><p class="chat-closed">This chat is closed. A new message from ${esc(c.who)} opens a new chat. Open it again to answer here.</p></div>`;
  if (c.owner !== me.name) return `<div class="chat-reply"><p class="chat-closed">${c.owner ? `${esc(c.owner)} has this chat. Take it over to answer.` : 'Take this chat to answer.'}</p></div>`;
  const base = {id: c.id, view, do: 'chatsay'};
  return `<form class="chat-reply" data-chat-form data-send="${esc(qs({...base, mode: 'reply'}))}" data-note="${esc(qs({...base, mode: 'note'}))}">` +
    `<div class="chat-tools"><div class="chat-modes" role="group" aria-label="Who reads this">` +
      `<button type="button" class="chat-pill is-on" data-chat-mode="reply" aria-pressed="true">Reply to shopper</button><button type="button" class="chat-pill" data-chat-mode="note" aria-pressed="false">Internal note</button></div>` +
    `<div class="chat-saved" role="group" aria-label="Saved replies">${B.SAVED_REPLIES.map(r => `<button type="button" class="chat-chip" data-chat-saved="${esc(r.text)}">${esc(r.label)}</button>`).join('')}</div></div>` +
    `<div class="chat-bar"><div class="field"><label class="sr-only" for="chat-draft">Your message</label><textarea class="input" id="chat-draft" rows="2" autocomplete="off" placeholder="Write a reply. Enter sends."></textarea></div>` +
    `${button({label: 'Send', variant: 'primary', route: 'b.chats', query: {...base, mode: 'reply', draft: ''}, lead: 'send', id: 'chat-send'})}</div></form>`;
}

function thread(c, me, view, may, details) {
  const mine = c.owner === me.name, base = {id: c.id, view};
  const main = !may ? '' : c.status === 'closed' ? button({label: 'Open again', variant: 'primary', route: 'b.chats', query: {...base, do: 'chatreopen'}, lead: 'undo'})
    : !c.owner ? button({label: 'Take this chat', variant: 'primary', route: 'b.chats', query: {...base, do: 'chattake'}, lead: 'users'})
    : mine ? button({label: 'Resolve', route: 'b.chats', query: {...base, do: 'chatclose'}, lead: 'check'})
    : button({label: 'Take over', variant: 'primary', route: 'b.chats', query: {...base, do: 'chattake'}, lead: 'users'});
  const info = button({label: 'Details', route: 'b.chats', query: {...base, ...(details ? {} : {details: 1})}, lead: 'file'});
  const menu = !may || c.status === 'closed' ? '' : moreMenu('chat-more', 'Chat actions', [{label: 'Pass to someone', icon: 'users', route: 'b.form', query: {f: 'chatpass', id: c.id}},
    !c.thread.some(l => l.from === 'grabt') && {label: 'Close without an answer', icon: 'x', route: 'b.chats', query: {...base, do: 'chatclose'}, danger: true}]);
  return `<a class="chat-back" href="#" data-route-to="b.chats" data-query="${esc(qs({view}))}">${icon('right')}<span>Chats</span></a>` +
    panelHead(c.who, `${B.COUNTRIES[c.country].name} · ${c.id}`, `<span class="chat-acts">${info}${main}${menu}</span>`) +
    `<div class="chat-bubbles" role="log" aria-label="Conversation">${c.thread.map(bubble).join('')}</div>` + (may ? composer(c, me, view) : `<div class="chat-reply">${cannot('requests.handle')}</div>`);
}

function about(c, view) {
  const earlier = B.chatList().filter(x => x.who === c.who && x.id !== c.id);
  return `<a class="chat-back chat-back-details" href="#" data-route-to="b.chats" data-query="${esc(qs({view, id: c.id}))}">${icon('right')}<span>${esc(c.who)}</span></a>` +
    panelHead('About the shopper', 'From their account', button({label: 'Close', compact: true, route: 'b.chats', query: {view, id: c.id}})) +
    facts([['Country', B.COUNTRIES[c.country].name], ['Chat', c.id], ['Started', B.day(c.thread[0].on)], ['Earlier chats', earlier.length ? `${earlier.length}, ${earlier.every(x => x.status === 'closed') ? 'closed' : 'some open'}` : 'None']]) +
    `<p class="chat-link">${textLink('Open the shopper', 'b.shoppers', {q: c.who})}</p>`;
}

export function chatsPage(params) {
  const me = B.me(), may = B.may('requests.handle'), all = B.chatList();
  let view = ['waiting', 'mine', 'all'].includes(params.get('view')) ? params.get('view') : 'waiting';
  const q = (params.get('q') || '').toLowerCase(), cc = params.get('cc') || 'all', open = all.find(c => c.id === params.get('id')) || null, details = !!open && params.get('details') === '1';
  // A chat that was just taken moves from Waiting to Mine, and the list follows it.
  if (open && view === 'waiting' && open.owner === me.name && open.status !== 'closed') view = 'mine';
  const counts = {waiting: all.filter(c => c.status === 'new' && !c.owner).length, mine: all.filter(c => c.owner === me.name && c.status !== 'closed').length, all: all.length};
  const shown = all.filter(c => (view === 'all' || (view === 'waiting' ? c.status === 'new' && !c.owner : c.owner === me.name && c.status !== 'closed')) && (cc === 'all' || c.country === cc) && (!q || `${c.who} ${c.thread.map(l => l.text).join(' ')}`.toLowerCase().includes(q)));
  const tabs = linkTabs({label: 'Chats', active: view, items: [['waiting', 'Waiting'], ['mine', 'Mine'], ['all', 'All']].map(([key, label]) => ({key, label, route: 'b.chats', query: {view: key}, badge: counts[key]}))});
  const bar = filterBar({q: params.get('q') || '', search: 'Search chats', filters: B.country() === 'all' ? [{id: 'cc', label: 'Country', value: cc, options: optionsOf('All countries', Object.entries(B.COUNTRIES).map(([k, v]) => ({value: k, label: v.name})))}] : []});
  const list = shown.length ? shown.map(c => item(c, view, open && open.id)).join('') : `<p class="chat-none">${view === 'waiting' ? 'Nobody is waiting.' : 'No chat matches.'}</p>`;
  const right = open ? panel(thread(open, me, view, may, details), 'chat-col is-thread') + (details ? panel(about(open, view), 'chat-col is-about') : '')
    : panel(nothing('Choose a chat', counts.waiting ? `${counts.waiting === 1 ? 'One shopper is' : `${counts.waiting} shoppers are`} waiting. Open a chat to read it.` : 'Nobody is waiting. Open a chat to read it.'), 'chat-col is-thread chat-none');
  return section(head('Requests') + requestTabs('chats', requestBadges()) +
    `<div class="chat-console${open ? ' is-open' : ''}${details ? ' has-details' : ''}">${panel(`<div class="chat-list">${tabs}${bar}<div class="chat-items">${list}</div></div>`, 'chat-col is-list')}${right}</div>`);
}

/* ---- in the page: the reply bar and the scroll of the conversation ---- */
const formOf = el => el.closest('[data-chat-form]');
const sendButton = form => form.querySelector('#chat-send');
function syncSend(form) {
  const box = form.querySelector('#chat-draft'), note = form.querySelector('[data-chat-mode="note"]').classList.contains('is-on'), btn = sendButton(form);
  const query = new URLSearchParams(note ? form.dataset.note : form.dataset.send); query.set('draft', box.value.trim());
  btn.dataset.query = query.toString();
  btn.lastChild.textContent = note ? 'Add note' : 'Send';
  btn.disabled = !box.value.trim();
  form.classList.toggle('is-note', note);
  box.placeholder = note ? 'Write a note for your team. The shopper never sees it.' : 'Write a reply. Enter sends.';
}
document.addEventListener('input', e => { const form = e.target.id === 'chat-draft' && formOf(e.target); if (form) syncSend(form); });
document.addEventListener('keydown', e => {
  if (e.target.id !== 'chat-draft' || e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
  const form = formOf(e.target); e.preventDefault(); e.stopPropagation();
  if (e.target.value.trim()) { syncSend(form); sendButton(form).click(); }
}, true);
document.addEventListener('click', e => {
  const mode = e.target.closest('[data-chat-mode]'), saved = e.target.closest('[data-chat-saved]');
  if (!mode && !saved) return;
  const form = formOf(e.target), box = form.querySelector('#chat-draft');
  if (mode) { form.querySelectorAll('[data-chat-mode]').forEach(b => { const on = b === mode; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); }); }
  else { form.querySelector('[data-chat-mode="reply"]').click(); box.value = saved.dataset.chatSaved; }
  syncSend(form); box.focus();
});
// A conversation opens at its newest line, and the reply box is ready.
new MutationObserver(() => {
  const log = document.querySelector('.chat-bubbles');
  if (log && log.dataset.scrolled !== String(log.children.length)) { log.dataset.scrolled = String(log.children.length); log.scrollTop = log.scrollHeight; const form = document.querySelector('[data-chat-form]'); if (form) syncSend(form); }
}).observe(document.documentElement, {childList: true, subtree: true});
