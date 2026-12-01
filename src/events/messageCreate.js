import { Events } from 'discord.js';
import { db } from '../lib/db.js';
import { config } from '../config.js';
import { addXp, formatDuration, ts } from '../lib/util.js';

async function handleAfk(message, g) {
  const now = Date.now();

  // They're back: clear AFK and restore their nickname.
  const mine = g.afk[message.author.id];
  if (mine && now - mine.at > 3000) {
    delete g.afk[message.author.id];
    db.save();
    if (mine.nickChanged && message.member?.manageable && message.member.nickname?.startsWith('[AFK]')) {
      await message.member.setNickname(mine.prevNick ?? null, 'Back from AFK').catch(() => {});
    }
    const reply = await message
      .reply({ content: `👋 Welcome back! You were AFK for **${formatDuration(now - mine.at)}**.`, allowedMentions: { repliedUser: false } })
      .catch(() => null);
    if (reply) setTimeout(() => reply.delete().catch(() => {}), 10_000);
  }

  // Someone pinged an AFK person.
  const pinged = message.mentions.users.filter((u) => u.id !== message.author.id && g.afk[u.id]);
  if (pinged.size) {
    const lines = pinged.map((u) => `💤 **${u.username}** is AFK: ${g.afk[u.id].reason} (since ${ts(g.afk[u.id].at)})`);
    await message.reply({ content: lines.join('\n'), allowedMentions: { parse: [], repliedUser: false } }).catch(() => {});
  }
}

async function handleXp(message, g) {
  if (g.settings.levelsEnabled === false) return;
  const entry = (g.xp[message.author.id] ??= { level: 0, xp: 0, total: 0, last: 0 });
  const now = Date.now();
  if (now - entry.last < config.xp.cooldownMs) return; // anti-spam: XP once per minute
  entry.last = now;

  const gain = config.xp.min + Math.floor(Math.random() * (config.xp.max - config.xp.min + 1));
  const leveled = addXp(entry, gain);
  db.save();

  if (leveled && g.settings.levelUpMessages !== false) {
    await message.channel.send(`🎉 ${message.author} just reached **level ${entry.level}**!`).catch(() => {});
  }
}

export default {
  name: Events.MessageCreate,
  async execute(message) {
    if (!message.inGuild() || message.author.bot || message.webhookId) return;
    const g = db.guild(message.guildId);
    await handleAfk(message, g);
    await handleXp(message, g);
  },
};
