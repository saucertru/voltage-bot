import { SlashCommandBuilder, InteractionContextType } from 'discord.js';
import { db } from '../../lib/db.js';
import { embed, fail, xpForNext, progressBar } from '../../lib/util.js';

export default {
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('See your level and XP')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Whose rank (default: you)')),
  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    if (user.bot) return fail(interaction, "Bots don't earn XP.");
    const { xp } = db.guild(interaction.guildId);
    const entry = xp[user.id] ?? { level: 0, xp: 0, total: 0 };
    const sorted = Object.entries(xp).sort((a, b) => b[1].total - a[1].total);
    const pos = sorted.findIndex(([id]) => id === user.id) + 1;
    const need = xpForNext(entry.level);

    const e = embed()
      .setAuthor({ name: user.username, iconURL: user.displayAvatarURL() })
      .addFields(
        { name: 'Level', value: `**${entry.level}**`, inline: true },
        { name: 'Rank', value: pos ? `**#${pos}** of ${sorted.length}` : 'Unranked', inline: true },
        { name: 'Total XP', value: entry.total.toLocaleString(), inline: true },
        { name: `Progress to level ${entry.level + 1}`, value: `\`${progressBar(entry.xp, need)}\` ${entry.xp} / ${need} XP` },
      );
    await interaction.reply({ embeds: [e] });
  },
};
