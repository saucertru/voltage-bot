import { SlashCommandBuilder, PermissionFlagsBits, InteractionContextType, ChannelType, MessageFlags } from 'discord.js';
import { db } from '../../lib/db.js';
import { config } from '../../config.js';
import { embed, fail } from '../../lib/util.js';
import { DEFAULT_WELCOME, buildWelcome } from '../../lib/welcome.js';

export default {
  data: new SlashCommandBuilder()
    .setName('settings')
    .setDescription('Configure the bot for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) => s.setName('view').setDescription('Show current settings'))
    .addSubcommand((s) =>
      s
        .setName('welcome')
        .setDescription('Set the welcome channel and message')
        .addChannelOption((o) =>
          o.setName('channel').setDescription('Where to welcome people').setRequired(true).addChannelTypes(ChannelType.GuildText),
        )
        .addStringOption((o) =>
          o.setName('message').setDescription('Text under the member info. Can use {user}, {server}, {count}').setMaxLength(1000),
        )
        .addBooleanOption((o) => o.setName('ping').setDescription('Also ping the new member above the embed (default: no)')),
    )
    .addSubcommand((s) => s.setName('welcome-test').setDescription('Preview the welcome message using yourself'))
    .addSubcommand((s) => s.setName('welcome-off').setDescription('Turn off welcome messages'))
    .addSubcommand((s) =>
      s
        .setName('levels')
        .setDescription('Turn XP/levels on or off')
        .addBooleanOption((o) => o.setName('enabled').setDescription('On or off').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('levelup-messages')
        .setDescription('Turn level-up announcements on or off')
        .addBooleanOption((o) => o.setName('enabled').setDescription('On or off').setRequired(true)),
    ),
  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const { settings } = db.guild(interaction.guildId);
    const ok = (text) => interaction.reply({ embeds: [embed().setDescription(`✅ ${text}`)], flags: MessageFlags.Ephemeral });

    if (sub === 'view') {
      const e = embed()
        .setTitle('⚙️ Settings')
        .addFields(
          { name: 'Welcome channel', value: settings.welcomeChannel ? `<#${settings.welcomeChannel}>` : 'Off', inline: true },
          { name: 'Levels', value: settings.levelsEnabled === false ? 'Off' : 'On', inline: true },
          { name: 'Level-up messages', value: settings.levelUpMessages === false ? 'Off' : 'On', inline: true },
          { name: 'Welcome message', value: settings.welcomeMessage || DEFAULT_WELCOME },
        );
      if (!config.enableWelcome) e.setFooter({ text: 'Welcome messages are disabled in the bot config (ENABLE_WELCOME=false).' });
      return interaction.reply({ embeds: [e], flags: MessageFlags.Ephemeral });
    }

    if (sub === 'welcome') {
      const channel = interaction.options.getChannel('channel');
      const perms = channel.permissionsFor(interaction.guild.members.me);
      if (!perms?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks])) {
        return fail(interaction, `I need View Channel, Send Messages and Embed Links in ${channel}.`);
      }
      settings.welcomeChannel = channel.id;
      const msg = interaction.options.getString('message');
      if (msg) settings.welcomeMessage = msg.replaceAll('\\n', '\n');
      const ping = interaction.options.getBoolean('ping');
      if (ping !== null) settings.welcomePing = ping;
      db.save();
      const warn = config.enableWelcome ? '' : '\n⚠️ The bot owner still needs to set `ENABLE_WELCOME=true` for this to work.';
      return ok(`Welcome messages will go to ${channel}.${warn}`);
    }

    if (sub === 'welcome-test') {
      return interaction.reply({
        content: settings.welcomeChannel ? `Preview (real ones go to <#${settings.welcomeChannel}>):` : 'Preview (no welcome channel set yet):',
        embeds: [buildWelcome(interaction.member, settings)],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'welcome-off') {
      delete settings.welcomeChannel;
      db.save();
      return ok('Welcome messages turned off.');
    }

    const enabled = interaction.options.getBoolean('enabled');
    if (sub === 'levels') settings.levelsEnabled = enabled;
    else settings.levelUpMessages = enabled;
    db.save();
    return ok(`${sub === 'levels' ? 'Levels' : 'Level-up messages'} turned **${enabled ? 'on' : 'off'}**.`);
  },
};
