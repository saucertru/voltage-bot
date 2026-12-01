import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } from 'discord.js';
import { embed, fail } from '../../lib/util.js';
import { logAction } from '../../lib/modlog.js';

export default {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user by their ID')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setContexts(InteractionContextType.Guild)
    .addStringOption((o) => o.setName('user_id').setDescription('Their user ID').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setMaxLength(400)),
  async execute(interaction) {
    const id = interaction.options.getString('user_id').trim();
    if (!/^\d{17,20}$/.test(id)) return fail(interaction, "That doesn't look like a user ID.");
    const reason = interaction.options.getString('reason') ?? 'No reason given';
    try {
      const user = await interaction.guild.members.unban(id, `${reason} — by ${interaction.user.tag}`);
      logAction(interaction.guild, { action: 'unban', target: user ?? { id }, mod: interaction.user, reason });
      await interaction.reply({ embeds: [embed().setColor(0x30c060).setDescription(`✅ **${user?.tag ?? id}** was unbanned.`)] });
    } catch {
      return fail(interaction, "That user isn't banned (or I can't unban them).");
    }
  },
};
