import { SlashCommandBuilder, MessageFlags } from 'discord.js';
import { embed } from '../../lib/util.js';

const ICONS = { utility: '🛠️', moderation: '🛡️', fun: '🎲', levels: '⭐', config: '⚙️', tags: '🏷️', tickets: '🎫' };

export default {
  data: new SlashCommandBuilder().setName('help').setDescription('List every command'),
  async execute(interaction) {
    const groups = {};
    for (const cmd of interaction.client.commands.values()) {
      (groups[cmd.category] ??= []).push(`\`/${cmd.data.name}\` — ${cmd.data.description}`);
    }
    const e = embed()
      .setTitle('📖 Commands')
      .setThumbnail(interaction.client.user.displayAvatarURL())
      .addFields(
        Object.entries(groups).map(([cat, lines]) => ({
          name: `${ICONS[cat] ?? '•'} ${cat[0].toUpperCase()}${cat.slice(1)}`,
          value: lines.join('\n'),
        })),
      );
    await interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
  },
};
