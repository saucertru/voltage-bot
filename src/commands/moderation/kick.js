import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } from 'discord.js';
import { embed, fail, checkTarget } from '../../lib/util.js';
import { logAction } from '../../lib/modlog.js';

export default {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member from the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Who to kick').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setMaxLength(400)),
  async execute(interaction) {
    const member = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') ?? 'No reason given';
    const problem = checkTarget(interaction, member, 'kick');
    if (problem) return fail(interaction, problem);
    if (!member.kickable) return fail(interaction, "I can't kick them. Move my role above theirs and give me Kick Members.");

    await member.send(`You were kicked from **${interaction.guild.name}**. Reason: ${reason}`).catch(() => {});
    await member.kick(`${reason} — by ${interaction.user.tag}`);
    logAction(interaction.guild, { action: 'kick', target: member.user, mod: interaction.user, reason });
    await interaction.reply({
      embeds: [embed().setColor(0xf0a020).setDescription(`👢 **${member.user.tag}** was kicked.\n**Reason:** ${reason}`)],
    });
  },
};
