import { db } from './db.js';
import { embed } from './util.js';

const STYLE = {
  kick: ['👢 Kick', 0xf0a020],
  ban: ['🔨 Ban', 0xe03030],
  unban: ['✅ Unban', 0x30c060],
  mute: ['🔇 Mute', 0xf0a020],
  unmute: ['🔊 Unmute', 0x30c060],
  warn: ['⚠️ Warn', 0xf0c020],
  purge: ['🧹 Purge', 0x5865f2],
};

/**
 * Records a moderation action (shown on the dashboard) and posts it to the
 * mod-log channel if one is set.
 * target: a User or { id, tag }; mod: a User.
 */
export function logAction(guild, { action, target, mod, reason, details }) {
  const g = db.guild(guild.id);
  g.modlog.unshift({
    action,
    targetId: target?.id ?? null,
    targetTag: target?.tag ?? target?.username ?? null,
    modId: mod.id,
    modTag: mod.tag ?? mod.username,
    reason: reason ?? null,
    details: details ?? null,
    at: Date.now(),
  });
  if (g.modlog.length > 200) g.modlog.length = 200;
  db.save();

  const channel = g.settings.modLogChannel && guild.channels.cache.get(g.settings.modLogChannel);
  if (!channel?.isTextBased()) return;
  const [title, color] = STYLE[action] ?? [action, 0x5865f2];
  const lines = [];
  if (target) lines.push(`**User:** ${target.tag ?? target.username ?? target.id} (\`${target.id}\`)`);
  lines.push(`**By:** ${mod.tag ?? mod.username}`);
  if (details) lines.push(`**Details:** ${details}`);
  if (reason) lines.push(`**Reason:** ${reason}`);
  channel
    .send({ embeds: [embed().setColor(color).setTitle(title).setDescription(lines.join('\n')).setTimestamp()], allowedMentions: { parse: [] } })
    .catch(() => {});
}
