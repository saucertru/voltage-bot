import { SlashCommandBuilder, InteractionContextType } from 'discord.js';
import { fail } from '../../lib/util.js';

export default {
  cooldown: 10,
  data: new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Start a native Discord poll')
    .setContexts(InteractionContextType.Guild)
    .addStringOption((o) => o.setName('question').setDescription('What are you asking?').setRequired(true).setMaxLength(300))
    .addStringOption((o) =>
      o.setName('options').setDescription('Answers separated by | e.g. Pizza | Tacos | Sushi').setRequired(true).setMaxLength(600),
    )
    .addIntegerOption((o) => o.setName('hours').setDescription('How long it runs (default 24)').setMinValue(1).setMaxValue(768))
    .addBooleanOption((o) => o.setName('multiple').setDescription('Allow picking more than one answer')),
  async execute(interaction) {
    const answers = interaction.options
      .getString('options')
      .split('|')
      .map((s) => s.trim())
      .filter(Boolean);
    if (answers.length < 2 || answers.length > 10) return fail(interaction, 'Give between 2 and 10 options, separated by `|`.');
    const tooLong = answers.find((a) => a.length > 55);
    if (tooLong) return fail(interaction, `Each option must be 55 characters or less: "${tooLong.slice(0, 30)}…"`);

    await interaction.reply({
      poll: {
        question: { text: interaction.options.getString('question') },
        answers: answers.map((text) => ({ text })),
        duration: interaction.options.getInteger('hours') ?? 24,
        allowMultiselect: interaction.options.getBoolean('multiple') ?? false,
      },
    });
  },
};
