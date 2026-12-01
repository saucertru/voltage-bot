import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType } from 'discord.js';
import { db } from '../../lib/db.js';
import { embed, fail, checkTarget, ts } from '../../lib/util.js';
import { logAction } from '../../lib/modlog.js';

export default {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Warn members and manage their warnings')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Give a member a warning')
        .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
        .addStringOption((o) => o.setName('reason').setDescription('Why').setRequired(true).setMaxLength(400)),
    )
    .addSubcommand((s) =>
      s
        .setName('list')
        .setDescription("See a member's warnings")
        .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('remove')
        .setDescription('Remove one warning by its ID')
        .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true))
        .addIntegerOption((o) => o.setName('id').setDescription('Warning ID (see /warn list)').setRequired(true).setMinValue(1)),
    )
    .addSubcommand((s) =>
      s
        .setName('clear')
        .setDescription('Remove all warnings from a member')
        .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)),
    ),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const user = interaction.options.getUser('user');
    const g = db.guild(interaction.guildId);
    const list = g.warnings[user.id] ?? [];

    if (sub === 'add') {
      const member = interaction.options.getMember('user');
      const problem = checkTarget(interaction, member, 'warn');
      if (problem) return fail(interaction, problem);
      const reason = interaction.options.getString('reason');
      list.push({ id: g.nextWarnId++, reason, mod: interaction.user.id, at: Date.now() });
      g.warnings[user.id] = list;
      db.save();
      logAction(interaction.guild, { action: 'warn', target: user, mod: interaction.user, reason });
      await member.send(`⚠️ You were warned in **${interaction.guild.name}**: ${reason}`).catch(() => {});
      return interaction.reply({
        embeds: [embed().setColor(0xf0c020).setDescription(`⚠️ **${user.tag}** was warned (${list.length} total).\n**Reason:** ${reason}`)],
      });
    }

    if (sub === 'list') {
      if (!list.length) return interaction.reply({ embeds: [embed().setDescription(`✅ **${user.tag}** has no warnings.`)] });
      const lines = list.slice(-15).map((w) => `**#${w.id}** · ${ts(w.at)} by <@${w.mod}>\n${w.reason}`);
      return interaction.reply({
        embeds: [embed().setTitle(`Warnings for ${user.tag} (${list.length})`).setDescription(lines.join('\n\n'))],
      });
    }

    if (sub === 'remove') {
      const id = interaction.options.getInteger('id');
      const idx = list.findIndex((w) => w.id === id);
      if (idx === -1) return fail(interaction, `No warning #${id} for that user.`);
      list.splice(idx, 1);
      db.save();
      return interaction.reply({ embeds: [embed().setDescription(`🗑️ Removed warning #${id} from **${user.tag}**.`)] });
    }

    const count = list.length;
    delete g.warnings[user.id];
    db.save();
    return interaction.reply({ embeds: [embed().setDescription(`🗑️ Cleared ${count} warning(s) from **${user.tag}**.`)] });
  },
};
