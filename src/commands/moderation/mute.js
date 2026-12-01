import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } from 'discord.js';
import { embed, fail, checkTarget, ts, parseDuration, formatDuration } from '../../lib/util.js';
import { logAction } from '../../lib/modlog.js';

const MAX = 28 * 864e5; // Discord's timeout limit

export default {
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Mute a member for any length of time (up to 28 days)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Who to mute').setRequired(true))
    .addStringOption((o) => o.setName('duration').setDescription('e.g. 10m, 2h, 1d, 1h30m (max 28d)').setRequired(true).setMaxLength(20))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setMaxLength(400)),
  async execute(interaction) {
    const member = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') ?? 'No reason given';
    const ms = parseDuration(interaction.options.getString('duration'));
    if (!ms) return fail(interaction, 'Invalid duration. Use things like `10m`, `2h`, `1d` or `1h30m`.');
    if (ms < 5000 || ms > MAX) return fail(interaction, 'Duration must be between 5 seconds and 28 days.');

    const problem = checkTarget(interaction, member, 'mute');
    if (problem) return fail(interaction, problem);
    if (!member.moderatable) return fail(interaction, "I can't mute them. Move my role above theirs and give me Timeout Members.");

    await member.timeout(ms, `${reason} — by ${interaction.user.tag}`);
    await member.send(`🔇 You were muted in **${interaction.guild.name}** for ${formatDuration(ms)}. Reason: ${reason}`).catch(() => {});
    logAction(interaction.guild, { action: 'mute', target: member.user, mod: interaction.user, reason, details: formatDuration(ms) });
    await interaction.reply({
      embeds: [
        embed()
          .setColor(0xf0a020)
          .setDescription(`🔇 **${member.user.tag}** was muted for **${formatDuration(ms)}** (ends ${ts(Date.now() + ms)}).\n**Reason:** ${reason}`),
      ],
    });
  },
};
