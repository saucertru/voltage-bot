import { SlashCommandBuilder } from 'discord.js';

export default {
  data: new SlashCommandBuilder().setName('ping').setDescription('Check how fast the bot is responding'),
  async execute(interaction) {
    await interaction.reply('🏓 Pinging…');
    const reply = await interaction.fetchReply();
    const roundTrip = reply.createdTimestamp - interaction.createdTimestamp;
    const ws = interaction.client.ws.ping;
    await interaction.editReply(`🏓 Pong! Round trip: **${roundTrip}ms** · Gateway: **${ws < 0 ? 'n/a' : `${ws}ms`}**`);
  },
};
