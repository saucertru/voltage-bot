import { EmbedBuilder, MessageFlags } from 'discord.js';
import { config } from '../config.js';

export const embed = () => new EmbedBuilder().setColor(config.color);

export const fail = (interaction, content) => {
  const payload = { content: `❌ ${content}`, flags: MessageFlags.Ephemeral };
  return interaction.replied || interaction.deferred ? interaction.followUp(payload) : interaction.reply(payload);
};

export const ts = (ms, style = 'R') => `<t:${Math.floor(ms / 1000)}:${style}>`;

// Returns an error message if the moderator can't act on the target, else null.
export function checkTarget(interaction, member, action) {
  if (!member) return 'That user is not in this server.';
  if (member.id === interaction.user.id) return `You can't ${action} yourself.`;
  if (member.id === interaction.client.user.id) return `I can't ${action} myself.`;
  if (member.id === interaction.guild.ownerId) return `You can't ${action} the server owner.`;
  const isOwner = interaction.user.id === interaction.guild.ownerId;
  if (!isOwner && interaction.member.roles.highest.comparePositionTo(member.roles.highest) <= 0) {
    return `You can't ${action} someone with an equal or higher role than you.`;
  }
  return null;
}

// Level curve: XP needed to go from `level` to `level + 1`.
export const xpForNext = (level) => 5 * level * level + 50 * level + 100;

export function addXp(entry, amount) {
  entry.xp += amount;
  entry.total += amount;
  let leveled = false;
  while (entry.xp >= xpForNext(entry.level)) {
    entry.xp -= xpForNext(entry.level);
    entry.level++;
    leveled = true;
  }
  return leveled;
}

export const progressBar = (value, max, size = 12) => {
  const filled = Math.round((value / max) * size);
  return '█'.repeat(filled) + '░'.repeat(size - filled);
};

// "10m", "2h", "1d", "1h30m", "90s", "1w" -> milliseconds (null if invalid)
export function parseDuration(input) {
  const units = { s: 1e3, m: 6e4, h: 36e5, d: 864e5, w: 6048e5 };
  const text = input.toLowerCase().replace(/\s+/g, '');
  if (!/^(\d+[smhdw])+$/.test(text)) return null;
  let ms = 0;
  for (const [, n, u] of text.matchAll(/(\d+)([smhdw])/g)) ms += Number(n) * units[u];
  return ms > 0 ? ms : null;
}

// 5400000 -> "1h 30m"
export function formatDuration(ms) {
  const parts = [];
  for (const [label, size] of [['d', 864e5], ['h', 36e5], ['m', 6e4], ['s', 1e3]]) {
    const n = Math.floor(ms / size);
    if (n) parts.push(`${n}${label}`);
    ms -= n * size;
  }
  return parts.slice(0, 2).join(' ') || '0s';
}
