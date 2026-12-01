import { db } from './db.js';

// Tracks time spent in voice channels. Live sessions are kept in memory and
// saved into the database every few minutes, so a crash loses at most ~5 min.
const active = new Map(); // `${guildId}:${userId}` -> { start, channelId }
const key = (guildId, userId) => `${guildId}:${userId}`;

function credit(guildId, userId, ms) {
  if (ms <= 0) return;
  const g = db.guild(guildId);
  const entry = (g.voice[userId] ??= { total: 0 });
  entry.total += ms;
  entry.last = Date.now();
  db.save();
}

export const counts = (state) =>
  Boolean(state.channelId) && state.channelId !== state.guild.afkChannelId && !state.member?.user.bot;

export function start(guildId, userId, channelId) {
  if (!active.has(key(guildId, userId))) active.set(key(guildId, userId), { start: Date.now(), channelId });
}

export function move(guildId, userId, channelId) {
  const s = active.get(key(guildId, userId));
  if (s) s.channelId = channelId;
}

export function stop(guildId, userId) {
  const k = key(guildId, userId);
  const s = active.get(k);
  if (!s) return;
  active.delete(k);
  credit(guildId, userId, Date.now() - s.start);
}

/** Saves time so far for everyone still in a call (keeps their session going). */
export function checkpoint() {
  const now = Date.now();
  for (const [k, s] of active) {
    const [guildId, userId] = k.split(':');
    credit(guildId, userId, now - s.start);
    s.start = now;
  }
}

export function stopAll() {
  checkpoint();
  active.clear();
}

/** On startup, begin tracking everyone who is already in a call. */
export function resumeAll(client) {
  for (const guild of client.guilds.cache.values()) {
    for (const state of guild.voiceStates.cache.values()) {
      if (counts(state)) start(guild.id, state.id, state.channelId);
    }
  }
}

export function liveSession(guildId, userId) {
  return active.get(key(guildId, userId)) ?? null;
}

/** Total voice time in ms, including the call they're in right now. */
export function totalFor(guildId, userId) {
  const saved = db.guild(guildId).voice[userId]?.total ?? 0;
  const s = liveSession(guildId, userId);
  return saved + (s ? Date.now() - s.start : 0);
}

/** Everyone with voice time, highest first. */
export function leaderboard(guildId) {
  const ids = new Set(Object.keys(db.guild(guildId).voice));
  for (const k of active.keys()) if (k.startsWith(`${guildId}:`)) ids.add(k.split(':')[1]);
  return [...ids]
    .map((userId) => ({ userId, total: totalFor(guildId, userId), live: liveSession(guildId, userId) }))
    .sort((a, b) => b.total - a.total);
}

export function reset(guildId, userId) {
  const g = db.guild(guildId);
  if (userId === 'ALL') {
    g.voice = {};
    for (const [k, s] of active) if (k.startsWith(`${guildId}:`)) s.start = Date.now();
  } else {
    delete g.voice[userId];
    const s = liveSession(guildId, userId);
    if (s) s.start = Date.now();
  }
  db.save();
}

setInterval(checkpoint, 5 * 60_000).unref();
