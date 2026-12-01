import { SlashCommandBuilder } from 'discord.js';
import { embed } from '../../lib/util.js';

export default {
  data: new SlashCommandBuilder()
    .setName('avatar')
    .setDescription("Show someone's avatar in full size")
    .addUserOption((o) => o.setName('user').setDescription('Whose avatar (default: you)')),
  async execute(interaction) {
    const user = interaction.options.getUser('user') ?? interaction.user;
    const url = (ext) => user.displayAvatarURL({ size: 1024, extension: ext, forceStatic: ext !== 'gif' });
    const links = [`[PNG](${url('png')})`, `[WEBP](${url('webp')})`];
    if (user.avatar?.startsWith('a_')) links.push(`[GIF](${url('gif')})`);
    await interaction.reply({
      embeds: [embed().setTitle(`${user.username}'s avatar`).setDescription(links.join(' · ')).setImage(user.displayAvatarURL({ size: 1024 }))],
    });
  },
};
