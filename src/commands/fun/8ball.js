import { SlashCommandBuilder } from 'discord.js';
import { embed } from '../../lib/util.js';

const ANSWERS = [
  'It is certain.', 'Without a doubt.', 'Yes, definitely.', 'You may rely on it.', 'Most likely.',
  'Outlook good.', 'Signs point to yes.', 'Reply hazy, try again.', 'Ask again later.',
  'Better not tell you now.', 'Cannot predict now.', "Don't count on it.", 'My reply is no.',
  'My sources say no.', 'Outlook not so good.', 'Very doubtful.',
];

export default {
  data: new SlashCommandBuilder()
    .setName('8ball')
    .setDescription('Ask the magic 8-ball a question')
    .addStringOption((o) => o.setName('question').setDescription('Your yes/no question').setRequired(true).setMaxLength(250)),
  async execute(interaction) {
    const q = interaction.options.getString('question');
    const a = ANSWERS[Math.floor(Math.random() * ANSWERS.length)];
    await interaction.reply({ embeds: [embed().setTitle('🎱 Magic 8-Ball').addFields({ name: 'Question', value: q }, { name: 'Answer', value: a })] });
  },
};
