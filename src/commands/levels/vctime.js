import { SlashCommandBuilder, InteractionContextType } from 'discord.js';
import * as voice from '../../lib/voice.js';
import { embed, fail, formatDuration, ts } from '../../lib/util.js';

export default {
  data: new SlashCommandBuilder()
    .setName('vctime')
    .setDescription('See how long someone has spent in voice channels')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Who (default: you)')),
  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    if (user.bot) return fail(interaction, "Bots don't get VC time.");
    const board = voice.leaderboard(interaction.guildId);
    const pos = board.findIndex((b) => b.userId === user.id) + 1;
    const total = voice.totalFor(interaction.guildId, user.id);
    const live = voice.liveSession(interaction.guildId, user.id);

    const e = embed()
      .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
      .setTitle('🎙️ Voice time')
      .addFields(
        { name: 'Total', value: `**${formatDuration(total)}**`, inline: true },
        { name: 'Rank', value: pos ? `#${pos} of ${board.length}` : 'Unranked', inline: true },
      );
    if (live) e.addFields({ name: 'In a call now', value: `<#${live.channelId}> · joined ${ts(live.start)}`, inline: false });

    const top = board.slice(0, 5).map((b, i) => `${['🥇', '🥈', '🥉'][i] ?? `**${i + 1}.**`} <@${b.userId}> · ${formatDuration(b.total)}${b.live ? ' 🔴' : ''}`);
    if (top.length) e.addFields({ name: 'Top 5', value: top.join('\n') });
    await interaction.reply({ embeds: [e], allowedMentions: { parse: [] } });
  },
};
