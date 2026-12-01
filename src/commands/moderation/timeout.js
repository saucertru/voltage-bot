import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } from 'discord.js';
import { embed, fail, checkTarget, ts } from '../../lib/util.js';
import { logAction } from '../../lib/modlog.js';

const MIN = 60_000;
const CHOICES = [
  { name: 'Remove timeout', value: 0 },
  { name: '60 seconds', value: MIN },
  { name: '5 minutes', value: 5 * MIN },
  { name: '10 minutes', value: 10 * MIN },
  { name: '1 hour', value: 60 * MIN },
  { name: '1 day', value: 1440 * MIN },
  { name: '1 week', value: 10080 * MIN },
];

export default {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Time out (mute) a member, or remove a timeout')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
    .addIntegerOption((o) => o.setName('duration').setDescription('How long').setRequired(true).addChoices(...CHOICES))
    .addStringOption((o) => o.setName('reason').setDescription('Why').setMaxLength(400)),
  async execute(interaction) {
    const member = interaction.options.getMember('user');
    const ms = interaction.options.getInteger('duration');
    const reason = interaction.options.getString('reason') ?? 'No reason given';
    const problem = checkTarget(interaction, member, 'time out');
    if (problem) return fail(interaction, problem);
    if (!member.moderatable) return fail(interaction, "I can't time them out. Move my role above theirs and give me Timeout Members.");

    await member.timeout(ms || null, `${reason} — by ${interaction.user.tag}`);
    const label = CHOICES.find((c) => c.value === ms).name;
    logAction(interaction.guild, { action: ms ? 'mute' : 'unmute', target: member.user, mod: interaction.user, reason, details: ms ? label : null });
    const text = ms
      ? `🔇 **${member.user.tag}** was timed out for **${label}** (ends ${ts(Date.now() + ms)}).\n**Reason:** ${reason}`
      : `🔊 **${member.user.tag}**'s timeout was removed.`;
    await interaction.reply({ embeds: [embed().setColor(ms ? 0xf0a020 : 0x30c060).setDescription(text)] });
  },
};
