import { Events, MessageFlags } from 'discord.js';
import { ts } from '../lib/util.js';

async function safeRun(interaction, label, fn) {
  try {
    await fn();
  } catch (err) {
    console.error(`[${label}]`, err);
    const payload = { content: '❌ Something went wrong. Please try again.', flags: MessageFlags.Ephemeral };
    try {
      if (interaction.replied || interaction.deferred) await interaction.followUp(payload);
      else await interaction.reply(payload);
    } catch {
      /* interaction expired; nothing more we can do */
    }
  }
}

export default {
  name: Events.InteractionCreate,
  async execute(interaction) {
    // Buttons: customId "command:action" is routed to that command's button() handler.
    if (interaction.isButton()) {
      const [name] = interaction.customId.split(':');
      const command = interaction.client.commands.get(name);
      if (command?.button) await safeRun(interaction, `button:${interaction.customId}`, () => command.button(interaction));
      return;
    }

    if (!interaction.isChatInputCommand()) return;
    const command = interaction.client.commands.get(interaction.commandName);
    if (!command) return;

    // Per-user cooldowns
    const { cooldowns } = interaction.client;
    const stamps = cooldowns.get(command.data.name) ?? new Map();
    cooldowns.set(command.data.name, stamps);
    const now = Date.now();
    const cooldownMs = (command.cooldown ?? 3) * 1000;
    const last = stamps.get(interaction.user.id);
    if (last && now < last + cooldownMs) {
      return interaction.reply({
        content: `⏳ Slow down! You can use \`/${command.data.name}\` again ${ts(last + cooldownMs)}.`,
        flags: MessageFlags.Ephemeral,
      });
    }
    stamps.set(interaction.user.id, now);
    setTimeout(() => stamps.delete(interaction.user.id), cooldownMs).unref();

    await safeRun(interaction, `/${interaction.commandName}`, () => command.execute(interaction));
  },
};
