import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } from 'discord.js';
import { embed, fail, checkTarget } from '../../lib/util.js';
import { logAction } from '../../lib/modlog.js';

export default {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a user (works even if they already left)')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Who to ban').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setMaxLength(400))
    .addIntegerOption((o) =>
      o
        .setName('delete_messages')
        .setDescription('Delete their recent messages')
        .addChoices(
          { name: "Don't delete", value: 0 },
          { name: 'Last hour', value: 3600 },
          { name: 'Last 24 hours', value: 86400 },
          { name: 'Last 7 days', value: 604800 },
        ),
    ),
  async execute(interaction) {
    const user = interaction.options.getUser('user');
    const member = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') ?? 'No reason given';
    const deleteMessageSeconds = interaction.options.getInteger('delete_messages') ?? 0;

    if (member) {
      const problem = checkTarget(interaction, member, 'ban');
      if (problem) return fail(interaction, problem);
      if (!member.bannable) return fail(interaction, "I can't ban them. Move my role above theirs and give me Ban Members.");
      await member.send(`You were banned from **${interaction.guild.name}**. Reason: ${reason}`).catch(() => {});
    } else if (user.id === interaction.user.id || user.id === interaction.client.user.id) {
      return fail(interaction, "That's not allowed.");
    }

    await interaction.guild.members.ban(user.id, { reason: `${reason} — by ${interaction.user.tag}`, deleteMessageSeconds });
    logAction(interaction.guild, { action: 'ban', target: user, mod: interaction.user, reason });
    await interaction.reply({
      embeds: [embed().setColor(0xe03030).setDescription(`🔨 **${user.tag}** was banned.\n**Reason:** ${reason}`)],
    });
  },
};
