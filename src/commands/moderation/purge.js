import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, MessageFlags } from 'discord.js';
import { fail } from '../../lib/util.js';
import { logAction } from '../../lib/modlog.js';

const FOURTEEN_DAYS = 14 * 24 * 60 * 60 * 1000;

export default {
  cooldown: 5,
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Bulk delete recent messages in this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .setContexts(InteractionContextType.Guild)
    .addIntegerOption((o) =>
      o.setName('amount').setDescription('How many (1-100)').setRequired(true).setMinValue(1).setMaxValue(100),
    )
    .addUserOption((o) => o.setName('user').setDescription('Only delete messages from this user')),
  async execute(interaction) {
    const channel = interaction.channel;
    if (!channel?.bulkDelete) return fail(interaction, "I can't purge in this kind of channel.");
    const me = interaction.guild.members.me;
    if (!channel.permissionsFor(me).has([PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ReadMessageHistory])) {
      return fail(interaction, 'I need **Manage Messages** and **Read Message History** in this channel.');
    }

    const amount = interaction.options.getInteger('amount');
    const user = interaction.options.getUser('user');
    await interaction.deferReply({ flags: MessageFlags.Ephemeral });

    const cutoff = Date.now() - FOURTEEN_DAYS;
    let messages = await channel.messages.fetch({ limit: 100 });
    messages = messages.filter((m) => m.createdTimestamp > cutoff && !m.pinned && (!user || m.author.id === user.id));
    const toDelete = [...messages.values()].slice(0, amount);

    const deleted = toDelete.length ? await channel.bulkDelete(toDelete, true) : new Map();
    logAction(interaction.guild, { action: 'purge', target: user, mod: interaction.user, details: `${deleted.size} messages in #${channel.name}` });
    const note = deleted.size < amount ? ' (pinned messages and ones older than 14 days are skipped)' : '';
    await interaction.editReply(`🧹 Deleted **${deleted.size}** message${deleted.size === 1 ? '' : 's'}${note}.`);
  },
};
