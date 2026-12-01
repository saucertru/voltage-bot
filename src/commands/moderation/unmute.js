import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } from 'discord.js';
import { embed, fail, checkTarget } from '../../lib/util.js';
import { logAction } from '../../lib/modlog.js';

export default {
  data: new SlashCommandBuilder()
    .setName('unmute')
    .setDescription('Unmute a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Who to unmute').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setMaxLength(400)),
  async execute(interaction) {
    const member = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') ?? 'No reason given';
    const problem = checkTarget(interaction, member, 'unmute');
    if (problem) return fail(interaction, problem);
    if (!member.isCommunicationDisabled()) return fail(interaction, `${member.user.tag} isn't muted.`);
    if (!member.moderatable) return fail(interaction, "I can't unmute them. Move my role above theirs and give me Timeout Members.");

    await member.timeout(null, `${reason} — by ${interaction.user.tag}`);
    logAction(interaction.guild, { action: 'unmute', target: member.user, mod: interaction.user, reason });
    await interaction.reply({ embeds: [embed().setColor(0x30c060).setDescription(`🔊 **${member.user.tag}** was unmuted.`)] });
  },
};
