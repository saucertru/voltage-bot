import { SlashCommandBuilder, InteractionContextType } from 'discord.js';
import { embed } from './util.js';
import { getGif } from './gifs.js';

const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

// Builds a "/<label> user" command that replies "@user is a <label>" with a GIF.
export function makeLabelCommand(label, emoji, color) {
  return {
    cooldown: 5,
    data: new SlashCommandBuilder()
      .setName(label)
      .setDescription(`Declare someone ${article(label)} ${label} ${emoji}`)
      .setContexts(InteractionContextType.Guild)
      .addUserOption((o) => o.setName('user').setDescription(`Who is ${article(label)} ${label}?`).setRequired(true)),
    async execute(interaction) {
      const user = interaction.options.getUser('user');
      await interaction.deferReply();
      const gif = await getGif(label);
      const e = embed().setColor(color);
      if (gif) e.setImage(gif);
      else e.setDescription(`*(no GIF set up yet: add some to gifs.json or set GIPHY_API_KEY)*`);
      await interaction.editReply({
        content: `${user} is ${article(label)} **${label}** ${emoji}`,
        embeds: [e],
        allowedMentions: { users: [user.id] },
      });
    },
  };
}
