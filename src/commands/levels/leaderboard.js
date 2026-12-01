import { SlashCommandBuilder, InteractionContextType } from 'discord.js';
import { db } from '../../lib/db.js';
import { embed } from '../../lib/util.js';

const MEDALS = ['🥇', '🥈', '🥉'];

export default {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Top 10 most active members')
    .setContexts(InteractionContextType.Guild),
  async execute(interaction) {
    const { xp } = db.guild(interaction.guildId);
    const top = Object.entries(xp)
      .sort((a, b) => b[1].total - a[1].total)
      .slice(0, 10);
    if (!top.length) return interaction.reply('Nobody has XP yet. Start chatting!');
    const lines = top.map(
      ([id, e], i) => `${MEDALS[i] ?? `**${i + 1}.**`} <@${id}> · Level **${e.level}** · ${e.total.toLocaleString()} XP`,
    );
    await interaction.reply({
      embeds: [embed().setTitle(`🏆 ${interaction.guild.name} Leaderboard`).setDescription(lines.join('\n'))],
      allowedMentions: { parse: [] },
    });
  },
};
