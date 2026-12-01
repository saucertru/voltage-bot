import express from 'express';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PermissionFlagsBits as P, ChannelType, EmbedBuilder, Team } from 'discord.js';
import { db } from '../lib/db.js';
import { config } from '../config.js';
import { logAction } from '../lib/modlog.js';
import { buildPanel, closeTicketChannel } from '../lib/tickets.js';
import * as voice from '../lib/voice.js';

const PUBLIC_DIR = fileURLToPath(new URL('./public', import.meta.url));
const GIFS_FILE = fileURLToPath(new URL('../../gifs.json', import.meta.url));
const SESSION_MS = 7 * 864e5;
const COLORS = { blurple: 0x5865f2, red: 0xe74c3c, green: 0x2ecc71, yellow: 0xf1c40f, pink: 0xf5a9d0, purple: 0x9b59b6 };
const TEXT_TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement];

const sessions = new Map(); // sessionId -> { user, exp }
const loginStates = new Map(); // oauth state -> expiry

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const parseCookies = (header = '') =>
  Object.fromEntries(
    header
      .split(';')
      .map((p) => p.trim().split('='))
      .filter(([k, v]) => k && v)
      .map(([k, v]) => [k, decodeURIComponent(v)]),
  );

export function startDashboard(client, { clientId, clientSecret }) {
  const { port } = config.dashboard;
  const baseUrl = config.dashboard.url || `http://localhost:${port}`;
  const redirectUri = `${baseUrl}/callback`;
  const secureCookie = baseUrl.startsWith('https://');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '200kb' }));
  app.use((req, res, next) => {
    res.set({ 'X-Frame-Options': 'DENY', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin' });
    next();
  });

  // Clean up expired sessions / login attempts every hour.
  setInterval(() => {
    const now = Date.now();
    for (const [k, s] of sessions) if (s.exp < now) sessions.delete(k);
    for (const [k, exp] of loginStates) if (exp < now) loginStates.delete(k);
  }, 36e5).unref();

  const getSession = (req) => {
    const sid = parseCookies(req.headers.cookie).sid;
    const s = sid && sessions.get(sid);
    if (s && s.exp > Date.now()) return { sid, ...s };
    if (s) sessions.delete(sid);
    return null;
  };

  // ---------- Discord login ----------
  app.get('/login', (req, res) => {
    const state = randomBytes(16).toString('hex');
    loginStates.set(state, Date.now() + 10 * 6e4);
    const params = new URLSearchParams({ client_id: clientId, response_type: 'code', redirect_uri: redirectUri, scope: 'identify', state });
    res.redirect(`https://discord.com/oauth2/authorize?${params}`);
  });

  app.get('/callback', async (req, res) => {
    const { code, state } = req.query;
    const exp = loginStates.get(state);
    loginStates.delete(state);
    if (!code || !exp || exp < Date.now()) return res.status(400).send('Login expired. <a href="/login">Try again</a>.');

    const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: 'authorization_code', code, redirect_uri: redirectUri }),
    });
    if (!tokenRes.ok) {
      console.error('[dashboard] login failed:', tokenRes.status, await tokenRes.text());
      return res.status(400).send('Discord login failed. Check CLIENT_SECRET and the redirect URL in the developer portal. <a href="/login">Try again</a>.');
    }
    const { access_token } = await tokenRes.json();
    const meRes = await fetch('https://discord.com/api/v10/users/@me', { headers: { Authorization: `Bearer ${access_token}` } });
    if (!meRes.ok) return res.status(400).send('Could not read your Discord account. <a href="/login">Try again</a>.');
    const me = await meRes.json();

    const sid = randomBytes(32).toString('hex');
    sessions.set(sid, { user: { id: me.id, username: me.username, avatar: me.avatar }, exp: Date.now() + SESSION_MS });
    res.setHeader(
      'Set-Cookie',
      `sid=${sid}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_MS / 1000}${secureCookie ? '; Secure' : ''}`,
    );
    res.redirect('/');
  });

  app.post('/logout', (req, res) => {
    const s = getSession(req);
    if (s) sessions.delete(s.sid);
    res.setHeader('Set-Cookie', 'sid=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    res.json({ ok: true });
  });

  app.use(express.static(PUBLIC_DIR));

  // ---------- API ----------
  const api = express.Router();

  api.use((req, res, next) => {
    const s = getSession(req);
    if (!s) throw new HttpError(401, 'Not logged in');
    // JSON-only writes stop other websites from submitting forms as you.
    if (req.method !== 'GET' && !req.is('application/json')) throw new HttpError(415, 'Send JSON');
    if (!client.isReady()) throw new HttpError(503, 'The bot is still starting up. Try again in a few seconds.');
    req.user = s.user;
    next();
  });

  let ownerIds = null;
  const isBotOwner = async (userId) => {
    if (!ownerIds) {
      const app = await client.application.fetch();
      ownerIds = app.owner instanceof Team ? [...app.owner.members.keys()] : [app.owner?.id];
    }
    return ownerIds.includes(userId);
  };

  // Checks with Discord, live, that you have Manage Server in that server.
  const canManage = async (guild, userId) => {
    const member = await guild.members.fetch(userId).catch(() => null);
    return member?.permissions.has(P.ManageGuild) ? member : null;
  };

  const guildAuth = async (req, res, next) => {
    const guild = client.guilds.cache.get(req.params.id);
    if (!guild) throw new HttpError(404, 'The bot is not in that server.');
    if (!(await canManage(guild, req.user.id))) throw new HttpError(403, 'You need Manage Server in that server.');
    req.guild = guild;
    req.g = db.guild(guild.id);
    next();
  };

  const names = async (ids) => {
    const out = {};
    for (const id of [...ids].filter(Boolean).slice(0, 150)) {
      const cached = client.users.cache.get(id);
      out[id] = cached?.username ?? (await client.users.fetch(id).then((u) => u.username).catch(() => 'Unknown user'));
    }
    return out;
  };

  const channelOrNull = (guild, id, types) => {
    if (id === null || id === undefined || id === '') return null;
    const ch = guild.channels.cache.get(String(id));
    if (!ch || !types.includes(ch.type)) throw new HttpError(400, 'That channel no longer exists.');
    return ch.id;
  };

  api.get('/me', async (req, res) => {
    const guilds = [];
    for (const guild of client.guilds.cache.values()) {
      if (await canManage(guild, req.user.id)) guilds.push({ id: guild.id, name: guild.name, icon: guild.iconURL({ size: 64 }) });
    }
    res.json({
      user: req.user,
      guilds,
      isOwner: await isBotOwner(req.user.id),
      bot: { name: client.user.username, avatar: client.user.displayAvatarURL({ size: 64 }), id: client.user.id },
    });
  });

  api.get('/guild/:id', guildAuth, async (req, res) => {
    const { guild, g } = req;
    const sortByPos = (a, b) => a.rawPosition - b.rawPosition;
    const channels = guild.channels.cache.filter((c) => TEXT_TYPES.includes(c.type)).sort(sortByPos).map((c) => ({ id: c.id, name: c.name }));
    const categories = guild.channels.cache.filter((c) => c.type === ChannelType.GuildCategory).sort(sortByPos).map((c) => ({ id: c.id, name: c.name }));
    const roles = guild.roles.cache
      .filter((r) => r.id !== guild.id && !r.managed)
      .sort((a, b) => b.position - a.position)
      .map((r) => ({ id: r.id, name: r.name, color: r.hexColor }));

    const warnings = Object.entries(g.warnings)
      .flatMap(([userId, list]) => list.map((w) => ({ ...w, userId })))
      .sort((a, b) => b.at - a.at);
    const leaderboard = Object.entries(g.xp)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 50)
      .map(([userId, e]) => ({ userId, level: e.level, total: e.total }));
    const tickets = Object.entries(g.openTickets).map(([channelId, t]) => ({
      channelId,
      channelName: guild.channels.cache.get(channelId)?.name ?? '(deleted)',
      owner: t.owner,
      number: t.number,
      at: t.at,
    }));
    const afk = Object.entries(g.afk).map(([userId, a]) => ({ userId, reason: a.reason, at: a.at }));
    const voiceBoard = voice.leaderboard(guild.id).slice(0, 50).map((v) => {
      const evi = guild.presences.cache.get(v.userId)?.activities.find((a) => /\bevi\b/i.test(a.name ?? ''));
      return {
        userId: v.userId,
        total: v.total,
        live: v.live ? { channelName: guild.channels.cache.get(v.live.channelId)?.name ?? 'voice', since: v.live.start } : null,
        evi: evi ? { song: evi.details ?? null, artist: evi.state ?? null } : null,
      };
    });

    const ids = new Set([
      ...warnings.flatMap((w) => [w.userId, w.mod]),
      ...leaderboard.map((l) => l.userId),
      ...tickets.map((t) => t.owner),
      ...afk.map((a) => a.userId),
      ...voiceBoard.map((v) => v.userId),
    ]);

    res.json({
      guild: { id: guild.id, name: guild.name, icon: guild.iconURL({ size: 128 }), memberCount: guild.memberCount },
      settings: g.settings,
      channels,
      categories,
      roles,
      warnings,
      leaderboard,
      tickets,
      afk,
      voice: voiceBoard,
      modlog: g.modlog.slice(0, 100),
      names: await names(ids),
      welcomeEnabledInConfig: config.enableWelcome,
    });
  });

  api.post('/guild/:id/settings', guildAuth, (req, res) => {
    const { guild, g } = req;
    const b = req.body ?? {};
    const s = g.settings;
    const setOrDelete = (key, value) => (value === null || value === undefined ? delete s[key] : (s[key] = value));

    if ('welcomeChannel' in b) setOrDelete('welcomeChannel', channelOrNull(guild, b.welcomeChannel, TEXT_TYPES));
    if ('welcomeMessage' in b) setOrDelete('welcomeMessage', String(b.welcomeMessage ?? '').slice(0, 1000).trim() || null);
    if ('welcomePing' in b) s.welcomePing = Boolean(b.welcomePing);
    if ('levelsEnabled' in b) s.levelsEnabled = Boolean(b.levelsEnabled);
    if ('levelUpMessages' in b) s.levelUpMessages = Boolean(b.levelUpMessages);
    if ('modLogChannel' in b) setOrDelete('modLogChannel', channelOrNull(guild, b.modLogChannel, TEXT_TYPES));
    if ('tickets' in b) {
      const t = b.tickets ?? {};
      if (!t.staffRole) {
        delete s.tickets;
      } else {
        if (!guild.roles.cache.has(String(t.staffRole)) || t.staffRole === guild.id) throw new HttpError(400, 'Pick a valid staff role.');
        s.tickets = {
          staffRole: String(t.staffRole),
          category: channelOrNull(guild, t.category, [ChannelType.GuildCategory]),
          logChannel: channelOrNull(guild, t.logChannel, TEXT_TYPES),
        };
      }
    }
    db.save();
    res.json({ ok: true, settings: s });
  });

  const sendableChannel = (guild, id, extra = []) => {
    const channel = guild.channels.cache.get(String(id ?? ''));
    if (!channel || !TEXT_TYPES.includes(channel.type)) throw new HttpError(400, 'Pick a channel.');
    if (!channel.permissionsFor(guild.members.me)?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks, ...extra])) {
      throw new HttpError(400, `The bot can't post in #${channel.name}. Give it View Channel, Send Messages and Embed Links there.`);
    }
    return channel;
  };

  api.post('/guild/:id/announce', guildAuth, async (req, res) => {
    const { guild } = req;
    const { channelId, title, message, ping, roleId, color, imageUrl } = req.body ?? {};
    const body = String(message ?? '').trim();
    if (!body) throw new HttpError(400, 'Write a message.');
    if (body.length > 4000) throw new HttpError(400, 'Message is too long (max 4000 characters).');
    const pingType = ['@everyone', '@here'].includes(ping) ? ping : null;
    const role = roleId ? guild.roles.cache.get(String(roleId)) : null;
    if (roleId && !role) throw new HttpError(400, 'That role no longer exists.');
    const needsMention = pingType || (role && !role.mentionable);
    const channel = sendableChannel(guild, channelId, needsMention ? [P.MentionEveryone] : []);

    const e = new EmbedBuilder()
      .setColor(COLORS[color] ?? COLORS.blurple)
      .setDescription(body)
      .setFooter({ text: `Posted by ${req.user.username} via dashboard` })
      .setTimestamp();
    if (title?.trim()) e.setTitle(String(title).trim().slice(0, 256));
    if (imageUrl?.trim()) {
      if (!/^https:\/\/\S+$/i.test(imageUrl.trim())) throw new HttpError(400, 'Image link must start with https://');
      e.setImage(imageUrl.trim());
    }

    await channel.send({
      content: [pingType, role ? `${role}` : null].filter(Boolean).join(' ') || undefined,
      embeds: [e],
      allowedMentions: { parse: pingType ? ['everyone'] : [], roles: role ? [role.id] : [] },
    });
    res.json({ ok: true, message: `Posted in #${channel.name}` });
  });

  api.post('/guild/:id/tickets/panel', guildAuth, async (req, res) => {
    const { guild, g } = req;
    if (!g.settings.tickets) throw new HttpError(400, 'Save a ticket staff role in Settings first.');
    const channel = sendableChannel(guild, req.body?.channelId);
    await channel.send(buildPanel(req.body?.title?.slice(0, 256), req.body?.message?.slice(0, 2000)));
    res.json({ ok: true, message: `Ticket panel posted in #${channel.name}` });
  });

  api.post('/guild/:id/tickets/close', guildAuth, async (req, res) => {
    const closed = await closeTicketChannel(req.guild, String(req.body?.channelId ?? ''), { username: `${req.user.username} (dashboard)` }, 1000);
    if (!closed) throw new HttpError(404, 'That ticket is already closed.');
    res.json({ ok: true });
  });

  api.post('/guild/:id/warnings/remove', guildAuth, (req, res) => {
    const { g } = req;
    const { userId, warnId } = req.body ?? {};
    const list = g.warnings[userId];
    const idx = list?.findIndex((w) => w.id === Number(warnId)) ?? -1;
    if (idx === -1) throw new HttpError(404, 'Warning not found.');
    list.splice(idx, 1);
    if (!list.length) delete g.warnings[userId];
    db.save();
    res.json({ ok: true });
  });

  api.post('/guild/:id/afk/clear', guildAuth, async (req, res) => {
    const { guild, g } = req;
    const userId = String(req.body?.userId ?? '');
    const entry = g.afk[userId];
    if (!entry) throw new HttpError(404, 'They are not AFK.');
    delete g.afk[userId];
    db.save();
    if (entry.nickChanged) {
      const member = await guild.members.fetch(userId).catch(() => null);
      if (member?.manageable && member.nickname?.startsWith('[AFK]')) await member.setNickname(entry.prevNick ?? null).catch(() => {});
    }
    res.json({ ok: true });
  });

  api.post('/guild/:id/xp/reset', guildAuth, (req, res) => {
    const { g } = req;
    const userId = req.body?.userId;
    if (userId === 'ALL') g.xp = {};
    else if (g.xp[userId]) delete g.xp[userId];
    else throw new HttpError(404, 'That member has no XP.');
    db.save();
    res.json({ ok: true });
  });

  api.post('/guild/:id/voice/reset', guildAuth, (req, res) => {
    const userId = String(req.body?.userId ?? '');
    if (!userId) throw new HttpError(400, 'Pick someone.');
    voice.reset(req.guild.id, userId);
    res.json({ ok: true });
  });

  api.post('/guild/:id/moderate', guildAuth, async (req, res) => {
    const { guild } = req;
    const { action, userId, reason: rawReason, minutes } = req.body ?? {};
    const reason = String(rawReason ?? '').slice(0, 400).trim() || 'No reason given';
    const mod = { id: req.user.id, username: `${req.user.username} (dashboard)` };
    const auditReason = `${reason} — by ${req.user.username} via dashboard`;
    const member = await guild.members.fetch(String(userId ?? '')).catch(() => null);

    if (action === 'unban') {
      const user = await guild.members.unban(String(userId), auditReason).catch(() => null);
      if (!user) throw new HttpError(400, "That user isn't banned.");
      logAction(guild, { action: 'unban', target: user, mod, reason });
      return res.json({ ok: true, message: `Unbanned ${user.username}` });
    }
    if (action === 'ban' && !member) {
      if (!/^\d{17,20}$/.test(String(userId))) throw new HttpError(400, 'Enter a valid user ID.');
      await guild.members.ban(String(userId), { reason: auditReason });
      logAction(guild, { action: 'ban', target: { id: String(userId) }, mod, reason });
      return res.json({ ok: true, message: 'Banned.' });
    }
    if (!member) throw new HttpError(404, "That user isn't in the server. Check the ID.");
    if (member.id === guild.ownerId || member.id === client.user.id) throw new HttpError(400, "You can't do that to them.");
    const you = await guild.members.fetch(req.user.id);
    if (you.id !== guild.ownerId && you.roles.highest.comparePositionTo(member.roles.highest) <= 0) {
      throw new HttpError(403, 'They have an equal or higher role than you.');
    }

    if (action === 'mute') {
      const ms = Math.round(Number(minutes) * 6e4);
      if (!(ms >= 6e4 && ms <= 28 * 864e5)) throw new HttpError(400, 'Duration must be 1 minute to 28 days.');
      if (!member.moderatable) throw new HttpError(400, "The bot's role is too low to mute them.");
      await member.timeout(ms, auditReason);
      logAction(guild, { action: 'mute', target: member.user, mod, reason, details: `${minutes} min` });
    } else if (action === 'unmute') {
      if (!member.moderatable) throw new HttpError(400, "The bot's role is too low to unmute them.");
      await member.timeout(null, auditReason);
      logAction(guild, { action: 'unmute', target: member.user, mod, reason });
    } else if (action === 'kick') {
      if (!member.kickable) throw new HttpError(400, "The bot's role is too low to kick them.");
      await member.kick(auditReason);
      logAction(guild, { action: 'kick', target: member.user, mod, reason });
    } else if (action === 'ban') {
      if (!member.bannable) throw new HttpError(400, "The bot's role is too low to ban them.");
      await guild.members.ban(member.id, { reason: auditReason });
      logAction(guild, { action: 'ban', target: member.user, mod, reason });
    } else {
      throw new HttpError(400, 'Unknown action.');
    }
    res.json({ ok: true, message: `Done: ${action} ${member.user.username}` });
  });

  // GIF lists are shared by every server, so only the bot owner can edit them.
  const ownerOnly = async (req, res, next) => {
    if (!(await isBotOwner(req.user.id))) throw new HttpError(403, 'Only the bot owner can edit GIFs.');
    next();
  };

  api.get('/gifs', ownerOnly, (req, res) => {
    const data = existsSync(GIFS_FILE) ? JSON.parse(readFileSync(GIFS_FILE, 'utf8')) : {};
    const { _readme, ...lists } = data;
    res.json(lists);
  });

  api.post('/gifs', ownerOnly, (req, res) => {
    const current = existsSync(GIFS_FILE) ? JSON.parse(readFileSync(GIFS_FILE, 'utf8')) : {};
    for (const [key, urls] of Object.entries(req.body ?? {})) {
      if (!(key in current) || key === '_readme' || !Array.isArray(urls)) continue;
      current[key] = urls.map((u) => String(u).trim()).filter((u) => /^https:\/\/\S+$/i.test(u)).slice(0, 200);
    }
    writeFileSync(GIFS_FILE, `${JSON.stringify(current, null, 2)}\n`);
    res.json({ ok: true });
  });

  app.use('/api', api);

  // Turn errors into friendly JSON.
  app.use((err, req, res, _next) => {
    const status = err.status ?? 500;
    if (status === 500) console.error('[dashboard]', err);
    const message = status === 500 ? `Something went wrong: ${err.message}` : err.message;
    if (req.path.startsWith('/api')) res.status(status).json({ error: message });
    else res.status(status).send(message);
  });

  app.listen(port, '0.0.0.0', () => {
    console.log(`🌐 Dashboard running at ${baseUrl}`);
    console.log(`   (Add ${redirectUri} as a Redirect in the developer portal → OAuth2.)`);
  });
}
