import { SlashCommandBuilder, InteractionContextType, ChannelType } from 'discord.js';
import { embed, ts } from '../../lib/util.js';

export default {
  data: new SlashCommandBuilder()
    .setName('serverinfo')
    .setDescription('Show info about this server')
    .setContexts(InteractionContextType.Guild),
  async execute(interaction) {
    const g = interaction.guild;
    const channels = g.channels.cache;
    const text = channels.filter((c) => c.type === ChannelType.GuildText).size;
    const voice = channels.filter((c) => c.type === ChannelType.GuildVoice || c.type === ChannelType.GuildStageVoice).size;

    const e = embed()
      .setTitle(g.name)
      .setThumbnail(g.iconURL({ size: 256 }))
      .addFields(
        { name: 'Owner', value: `<@${g.ownerId}>`, inline: true },
        { name: 'Members', value: g.memberCount.toLocaleString(), inline: true },
        { name: 'Created', value: ts(g.createdTimestamp), inline: true },
        { name: 'Channels', value: `💬 ${text} · 🔊 ${voice}`, inline: true },
        { name: 'Roles', value: String(g.roles.cache.size - 1), inline: true },
        { name: 'Boosts', value: `${g.premiumSubscriptionCount ?? 0} (tier ${g.premiumTier})`, inline: true },
      )
      .setFooter({ text: `ID: ${g.id}` });
    if (g.bannerURL()) e.setImage(g.bannerURL({ size: 1024 }));
    await interaction.reply({ embeds: [e] });
  },
};
