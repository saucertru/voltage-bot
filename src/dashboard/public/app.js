// Bot dashboard frontend. Everything user-provided is inserted as text
// (never as HTML), so names/messages can't inject code.
const $ = (sel) => document.querySelector(sel);
const state = { me: null, guildId: null, data: null, tab: 'overview' };

function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

let toastTimer;
function toast(msg, type = 'ok') {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.className = 'toast'), 3500);
}

async function api(path, body) {
  const res = await fetch(`/api${path}`, body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (res.status === 401) { show('login'); throw new Error('Not logged in'); }
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json;
}

// Runs an action with a busy button and a toast. Reloads data on success.
async function act(button, fn, okMsg) {
  if (button) button.disabled = true;
  try {
    const res = await fn();
    toast(res?.message || okMsg || 'Saved!');
    await loadGuild();
  } catch (err) {
    toast(err.message, 'error');
  } finally {
    if (button) button.disabled = false;
  }
}

function show(which) {
  for (const id of ['login', 'app', 'empty']) $(`#${id}`).classList.toggle('hidden', id !== which);
}

async function logout() {
  await fetch('/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  location.reload();
}
window.logout = logout;

const ago = (ms) => {
  const s = Math.floor((Date.now() - ms) / 1000);
  for (const [n, l] of [[86400, 'd'], [3600, 'h'], [60, 'm']]) if (s >= n) return `${Math.floor(s / n)}${l} ago`;
  return 'just now';
};
const dur = (ms) => {
  const m = Math.floor(ms / 6e4);
  const d = Math.floor(m / 1440), hr = Math.floor((m % 1440) / 60), mins = m % 60;
  return d ? `${d}d ${hr}h` : hr ? `${hr}h ${mins}m` : `${mins}m`;
};
const name = (id) => state.data?.names?.[id] ?? id;
const avatarUrl = (u) => (u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=64` : 'https://cdn.discordapp.com/embed/avatars/0.png');
const fallbackIcon = 'https://cdn.discordapp.com/embed/avatars/1.png';

// ---------- helpers for building forms ----------
const field = (label, input, hint) => h('div', { class: 'field' }, h('label', { class: 'field-label' }, label), input, hint && h('div', { class: 'hint' }, hint));
const select = (id, options, value, emptyLabel) =>
  h('select', { id }, emptyLabel !== undefined && h('option', { value: '' }, emptyLabel),
    options.map((o) => h('option', { value: o.id, selected: o.id === value }, o.label ?? o.name)));
const channelSelect = (id, value, empty = '— None —') => select(id, state.data.channels.map((c) => ({ id: c.id, name: `# ${c.name}` })), value, empty);
const roleSelect = (id, value, empty = '— None —') => select(id, state.data.roles.map((r) => ({ id: r.id, name: `@ ${r.name}` })), value, empty);
const toggle = (id, label, checked, hint) =>
  h('div', { class: 'toggle' }, h('div', {}, h('div', {}, label), hint && h('div', { class: 'hint' }, hint)),
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', id, checked }), h('span', { class: 'slider' })));
const card = (title, sub, ...children) => h('div', { class: 'card' }, h('h3', {}, title), sub && h('p', { class: 'sub' }, sub), ...children);
const table = (headers, rows, emptyText) =>
  rows.length
    ? h('div', { class: 'scroll' }, h('table', { class: 'table' }, h('tr', {}, headers.map((x) => h('th', {}, x))), rows))
    : h('div', { class: 'empty' }, emptyText);
const val = (id) => document.getElementById(id).value;
const checked = (id) => document.getElementById(id).checked;

// ---------- tabs ----------
const tabs = {
  overview() {
    const d = state.data;
    const totalWarn = d.warnings.length;
    const stat = (num, label) => h('div', { class: 'card stat' }, h('div', { class: 'num' }, num), h('div', { class: 'label' }, label));
    return [
      h('div', { class: 'grid stats' },
        stat(d.guild.memberCount.toLocaleString(), 'Members'),
        stat(d.tickets.length, 'Open tickets'),
        stat(totalWarn, 'Warnings'),
        stat(d.afk.length, 'AFK right now'),
        stat(d.voice.filter((v) => v.live).length, 'In voice now'),
        stat(d.leaderboard.length, 'Members with XP')),
      h('div', { class: 'grid two section-gap' },
        card('Recent mod actions', 'The last 8 things staff did.', modlogTable(d.modlog.slice(0, 8))),
        card('Top members', 'Most active by XP.', table(['#', 'Member', 'Level'],
          d.leaderboard.slice(0, 8).map((l, i) => h('tr', {}, h('td', {}, i + 1), h('td', {}, name(l.userId)), h('td', {}, l.level))),
          'Nobody has XP yet.'))),
    ];
  },

  moderation() {
    const d = state.data;
    const quick = card('Quick actions', 'Moderate someone by their user ID (right-click them in Discord → Copy User ID).',
      h('div', { class: 'row' },
        field('User ID', h('input', { type: 'text', id: 'm-user', placeholder: '123456789012345678' })),
        field('Action', select('m-action', [
          { id: 'mute', name: 'Mute' }, { id: 'unmute', name: 'Unmute' }, { id: 'kick', name: 'Kick' },
          { id: 'ban', name: 'Ban' }, { id: 'unban', name: 'Unban' }], 'mute'))),
      h('div', { class: 'row' },
        field('Mute minutes', h('input', { type: 'number', id: 'm-minutes', value: 10, min: 1, max: 40320 }), 'Only used for Mute. 60 = 1 hour, 1440 = 1 day.'),
        field('Reason', h('input', { type: 'text', id: 'm-reason', placeholder: 'Optional', maxlength: 400 }))),
      h('button', { class: 'btn btn-danger', onclick: (e) => {
        const action = val('m-action');
        if (['ban', 'kick'].includes(action) && !confirm(`Really ${action} this user?`)) return;
        act(e.target, () => api(`/guild/${state.guildId}/moderate`, { action, userId: val('m-user').trim(), minutes: Number(val('m-minutes')), reason: val('m-reason') }));
      } }, 'Run action'));

    const warnRows = d.warnings.map((w) => h('tr', {},
      h('td', {}, `#${w.id}`), h('td', {}, name(w.userId)), h('td', {}, w.reason), h('td', { class: 'muted' }, `${name(w.mod)} · ${ago(w.at)}`),
      h('td', { class: 'actions' }, h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) =>
        act(e.target, () => api(`/guild/${state.guildId}/warnings/remove`, { userId: w.userId, warnId: w.id }), 'Warning removed') }, 'Remove'))));

    const afkRows = d.afk.map((a) => h('tr', {},
      h('td', {}, name(a.userId)), h('td', {}, a.reason), h('td', { class: 'muted' }, ago(a.at)),
      h('td', { class: 'actions' }, h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) =>
        act(e.target, () => api(`/guild/${state.guildId}/afk/clear`, { userId: a.userId }), 'AFK cleared') }, 'Clear'))));

    return [
      h('div', { class: 'grid two' }, quick, card('AFK members', 'People currently away.', table(['Member', 'Reason', 'Since', ''], afkRows, 'Nobody is AFK.'))),
      h('div', { class: 'section-gap' }, card('Warnings', `${d.warnings.length} total.`, table(['ID', 'Member', 'Reason', 'By', ''], warnRows, 'No warnings. 🎉'))),
      h('div', { class: 'section-gap' }, card('Mod log', 'Every kick, ban, mute, warn and purge (last 100).', modlogTable(d.modlog))),
    ];
  },

  tickets() {
    const d = state.data;
    const rows = d.tickets.map((t) => h('tr', {},
      h('td', {}, `#${t.number}`), h('td', {}, `# ${t.channelName}`), h('td', {}, name(t.owner)), h('td', { class: 'muted' }, ago(t.at)),
      h('td', { class: 'actions' }, h('button', { class: 'btn btn-danger btn-sm', onclick: (e) => {
        if (confirm(`Close ticket #${t.number}? The channel will be deleted.`)) act(e.target, () => api(`/guild/${state.guildId}/tickets/close`, { channelId: t.channelId }), 'Ticket closed');
      } }, 'Close'))));
    const configured = !!d.settings.tickets;
    return [
      card('Open tickets', `${d.tickets.length} open.`, table(['#', 'Channel', 'Opened by', 'Opened', ''], rows, 'No open tickets.')),
      h('div', { class: 'section-gap' }, card('Post a ticket panel', 'Sends the message with the "Create Ticket" button.',
        !configured && h('div', { class: 'note' }, 'Set a ticket staff role in Settings first.'),
        field('Channel', channelSelect('tp-channel', null, '— Pick a channel —')),
        field('Title', h('input', { type: 'text', id: 'tp-title', placeholder: '🎫 Support Tickets', maxlength: 256 })),
        field('Message', h('textarea', { id: 'tp-msg', placeholder: 'Need help? Click the button below to open a private ticket.', maxlength: 2000 })),
        h('button', { class: 'btn', disabled: !configured, onclick: (e) =>
          act(e.target, () => api(`/guild/${state.guildId}/tickets/panel`, { channelId: val('tp-channel'), title: val('tp-title'), message: val('tp-msg') })) }, 'Post panel'))),
    ];
  },

  levels() {
    const d = state.data;
    const rows = d.leaderboard.map((l, i) => h('tr', {},
      h('td', {}, ['🥇', '🥈', '🥉'][i] ?? i + 1), h('td', {}, name(l.userId)), h('td', {}, l.level), h('td', {}, l.total.toLocaleString()),
      h('td', { class: 'actions' }, h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => {
        if (confirm(`Reset ${name(l.userId)}'s XP to 0?`)) act(e.target, () => api(`/guild/${state.guildId}/xp/reset`, { userId: l.userId }), 'XP reset');
      } }, 'Reset'))));
    return [card('Leaderboard', 'Top 50 by total XP.', table(['Rank', 'Member', 'Level', 'XP', ''], rows, 'Nobody has XP yet.'),
      d.leaderboard.length > 0 && h('div', { class: 'section-gap' }, h('button', { class: 'btn btn-danger btn-sm', onclick: (e) => {
        if (confirm('Reset EVERYONE\'s XP in this server? This cannot be undone.')) act(e.target, () => api(`/guild/${state.guildId}/xp/reset`, { userId: 'ALL' }), 'All XP reset');
      } }, 'Reset all XP')))];
  },

  voice() {
    const d = state.data;
    const inCall = d.voice.filter((v) => v.live);
    const liveRows = inCall.map((v) => h('tr', {},
      h('td', {}, name(v.userId)), h('td', {}, `🔊 ${v.live.channelName}`), h('td', { class: 'muted' }, dur(Date.now() - v.live.since)),
      h('td', {}, v.evi ? h('span', {}, '🎵 ', h('b', {}, v.evi.song ?? 'Evi'), v.evi.artist ? ` · ${v.evi.artist}` : '') : h('span', { class: 'muted' }, '—'))));
    const rows = d.voice.map((v, i) => h('tr', {},
      h('td', {}, ['🥇', '🥈', '🥉'][i] ?? i + 1),
      h('td', {}, name(v.userId), v.live && h('span', { class: 'badge unmute', style: 'margin-left:8px' }, 'in call')),
      h('td', {}, dur(v.total)),
      h('td', { class: 'actions' }, h('button', { class: 'btn btn-ghost btn-sm', onclick: (e) => {
        if (confirm(`Reset ${name(v.userId)}'s voice time to 0?`)) act(e.target, () => api(`/guild/${state.guildId}/voice/reset`, { userId: v.userId }), 'Voice time reset');
      } }, 'Reset'))));
    return [
      card('In voice right now', `${inCall.length} ${inCall.length === 1 ? 'person' : 'people'} in a call. Shows what they're playing on Evi too (needs ENABLE_PRESENCES).`,
        table(['Member', 'Channel', 'Time this call', 'On Evi'], liveRows, 'Nobody is in a voice channel.')),
      h('div', { class: 'section-gap' }, card('Voice leaderboard', 'Total time spent in voice channels (AFK channel not counted).',
        table(['Rank', 'Member', 'Time', ''], rows, 'No voice time yet. Join a call!'),
        d.voice.length > 0 && h('div', { class: 'section-gap' }, h('button', { class: 'btn btn-danger btn-sm', onclick: (e) => {
          if (confirm("Reset EVERYONE's voice time in this server? This cannot be undone.")) act(e.target, () => api(`/guild/${state.guildId}/voice/reset`, { userId: 'ALL' }), 'All voice time reset');
        } }, 'Reset all voice time')))),
    ];
  },

  announce() {
    return [card('Send an announcement', 'Posts a nice embed in the channel you pick.',
      h('div', { class: 'row' },
        field('Channel', channelSelect('a-channel', null, '— Pick a channel —')),
        field('Colour', select('a-color', ['blurple', 'red', 'green', 'yellow', 'pink', 'purple'].map((c) => ({ id: c, name: c })), 'blurple'))),
      field('Title', h('input', { type: 'text', id: 'a-title', placeholder: 'Optional', maxlength: 256 })),
      field('Message', h('textarea', { id: 'a-msg', placeholder: 'Write your announcement… (supports **bold**, *italics*, links)', maxlength: 4000, style: 'min-height:180px' })),
      h('div', { class: 'row' },
        field('Ping', select('a-ping', [{ id: '', name: 'Nobody' }, { id: '@everyone', name: '@everyone' }, { id: '@here', name: '@here' }], '')),
        field('Ping a role', roleSelect('a-role', null))),
      field('Image link', h('input', { type: 'text', id: 'a-image', placeholder: 'https://… (optional)' })),
      h('button', { class: 'btn', onclick: (e) => act(e.target, async () => {
        const res = await api(`/guild/${state.guildId}/announce`, {
          channelId: val('a-channel'), title: val('a-title'), message: val('a-msg'), ping: val('a-ping'),
          roleId: val('a-role') || null, color: val('a-color'), imageUrl: val('a-image'),
        });
        $('#a-msg').value = '';
        return res;
      }) }, '📢 Post announcement'))];
  },

  settings() {
    const d = state.data;
    const s = d.settings;
    const t = s.tickets ?? {};
    const save = (e) => act(e.target, () => api(`/guild/${state.guildId}/settings`, {
      welcomeChannel: val('s-wchan') || null,
      welcomeMessage: val('s-wmsg'),
      welcomePing: checked('s-wping'),
      levelsEnabled: checked('s-levels'),
      levelUpMessages: checked('s-levelup'),
      modLogChannel: val('s-modlog') || null,
      tickets: { staffRole: val('s-staff') || null, category: val('s-cat') || null, logChannel: val('s-tlog') || null },
    }), 'Settings saved!');

    return [
      h('div', { class: 'grid two' },
        card('👋 Welcome messages', 'Greets new members with their avatar, member count and username.',
          !d.welcomeEnabledInConfig && h('div', { class: 'note' }, 'Welcome messages are switched off in the bot\'s .env (ENABLE_WELCOME=false). Settings here will save but won\'t send until that\'s turned on.'),
          field('Channel', channelSelect('s-wchan', s.welcomeChannel, '— Off —')),
          field('Message', h('textarea', { id: 's-wmsg', value: s.welcomeMessage ?? '', placeholder: 'Please make sure to read the rules before interacting with the community!', maxlength: 1000 }),
            'Shown under the member info. You can use {user}, {server}, {count}.'),
          toggle('s-wping', 'Ping the new member', !!s.welcomePing, 'Mentions inside embeds don\'t notify, so this adds a ping above it.')),
        card('🎫 Tickets', 'Who handles tickets and where they go.',
          field('Staff role', roleSelect('s-staff', t.staffRole, '— Tickets off —')),
          field('Category for ticket channels', select('s-cat', d.categories.map((c) => ({ id: c.id, name: c.name })), t.category, '— No category —')),
          field('Transcript log channel', channelSelect('s-tlog', t.logChannel)))),
      h('div', { class: 'grid two section-gap' },
        card('⭐ Levels', null,
          toggle('s-levels', 'Earn XP for chatting', s.levelsEnabled !== false),
          toggle('s-levelup', 'Announce level-ups', s.levelUpMessages !== false)),
        card('🛡️ Mod log', 'Posts every kick, ban, mute, warn and purge to a channel.',
          field('Mod log channel', channelSelect('s-modlog', s.modLogChannel, '— Off —')))),
      h('div', { class: 'section-gap' }, h('button', { class: 'btn', onclick: save }, '💾 Save settings')),
    ];
  },

  async gifs() {
    const lists = await api('/gifs');
    const boxes = Object.entries(lists).map(([key, urls]) =>
      card(`/${key}`, `${urls.length} GIF${urls.length === 1 ? '' : 's'}. One link per line. Leave empty to search GIPHY instead.`,
        h('textarea', { id: `g-${key}`, value: urls.join('\n'), placeholder: 'https://media.tenor.com/....gif', style: 'min-height:160px' })));
    return [
      h('div', { class: 'grid two' }, boxes),
      h('div', { class: 'section-gap' }, h('button', { class: 'btn', onclick: (e) => act(e.target, () => api('/gifs',
        Object.fromEntries(Object.keys(lists).map((k) => [k, val(`g-${k}`).split('\n')])))
      , 'GIFs saved!') }, '💾 Save GIFs'), h('span', { class: 'hint', style: 'margin-left:10px' }, 'These are shared by every server the bot is in.')),
    ];
  },
};

function modlogTable(entries) {
  return table(['Action', 'User', 'By', 'Reason', 'When'],
    entries.map((m) => h('tr', {},
      h('td', {}, h('span', { class: `badge ${m.action}` }, m.action), m.details && h('span', { class: 'muted' }, ` ${m.details}`)),
      h('td', {}, m.targetTag ?? m.targetId ?? '—'),
      h('td', {}, m.modTag),
      h('td', { class: 'muted' }, m.reason ?? '—'),
      h('td', { class: 'muted' }, ago(m.at)))),
    'Nothing yet.');
}

// ---------- rendering ----------
async function render() {
  const content = $('#content');
  document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === state.tab));
  try {
    const nodes = await tabs[state.tab]();
    content.replaceChildren(...nodes.filter(Boolean));
  } catch (err) {
    content.replaceChildren(h('div', { class: 'card empty' }, err.message));
  }
}

async function loadGuild() {
  const data = await api(`/guild/${state.guildId}`);
  state.data = data;
  $('#guild-name').textContent = data.guild.name;
  $('#guild-members').textContent = `${data.guild.memberCount.toLocaleString()} members`;
  $('#guild-icon').src = data.guild.icon || fallbackIcon;
  // Keep what someone is typing in forms; only re-render read-only tabs automatically.
  await render();
}

async function init() {
  let me;
  try {
    me = await api('/me');
  } catch (err) {
    if (err.message !== 'Not logged in') {
      show('login');
      toast(err.message, 'error');
    }
    return;
  }
  state.me = me;
  $('#bot-name').textContent = me.bot.name;
  $('#bot-avatar').src = me.bot.avatar;
  $('#me-name').textContent = me.user.username;
  $('#me-avatar').src = avatarUrl(me.user);
  $('#gifs-tab').classList.toggle('hidden', !me.isOwner);
  if (!me.guilds.length) return show('empty');

  const sel = $('#guild-select');
  sel.replaceChildren(...me.guilds.map((g) => h('option', { value: g.id }, g.name)));
  const saved = localStorage.getItem('guild');
  state.guildId = me.guilds.some((g) => g.id === saved) ? saved : me.guilds[0].id;
  sel.value = state.guildId;
  sel.addEventListener('change', async () => {
    state.guildId = sel.value;
    localStorage.setItem('guild', sel.value);
    await loadGuild().catch((e) => toast(e.message, 'error'));
  });

  $('#tabs').addEventListener('click', (e) => {
    const tab = e.target.closest('button')?.dataset.tab;
    if (!tab) return;
    state.tab = tab;
    render();
  });
  $('#refresh').addEventListener('click', () => loadGuild().then(() => toast('Refreshed')).catch((e) => toast(e.message, 'error')));
  $('#logout').addEventListener('click', logout);

  show('app');
  await loadGuild().catch((e) => toast(e.message, 'error'));
}

init();
