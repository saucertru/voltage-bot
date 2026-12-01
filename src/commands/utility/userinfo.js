import { SlashCommandBuilder, InteractionContextType } from 'discord.js';
import { embed, ts } from '../../lib/util.js';

export default {
  data: new SlashCommandBuilder()
    .setName('userinfo')
    .setDescription('Show info about a member')
    .setContexts(InteractionContextType.Guild)
    .addUserOption((o) => o.setName('user').setDescription('Who to look up (default: you)')),
  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    const member = interaction.options.getMember('user') ?? (user.id === interaction.user.id ? interaction.member : null);

    const e = embed()
      .setAuthor({ name: user.tag, iconURL: user.displayAvatarURL() })
      .setThumbnail(user.displayAvatarURL({ size: 256 }))
      .addFields(
        { name: 'ID', value: user.id, inline: true },
        { name: 'Bot', value: user.bot ? 'Yes' : 'No', inline: true },
        { name: 'Account created', value: ts(user.createdTimestamp), inline: true },
      );

    if (member?.joinedTimestamp) {
      const roles = member.roles.cache
        .filter((r) => r.id !== interaction.guildId)
        .sort((a, b) => b.position - a.position)
        .map((r) => `${r}`);
      e.addFields(
        { name: 'Joined server', value: ts(member.joinedTimestamp), inline: true },
        { name: 'Nickname', value: member.nickname ?? 'None', inline: true },
        {
          name: `Roles (${roles.length})`,
          value: roles.length ? roles.slice(0, 15).join(' ') + (roles.length > 15 ? ` +${roles.length - 15} more` : '') : 'None',
        },
      );
      if (member.displayHexColor !== '#000000') e.setColor(member.displayHexColor);
    }
    await interaction.reply({ embeds: [e] });
  },
};
