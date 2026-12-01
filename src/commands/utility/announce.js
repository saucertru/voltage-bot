import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ChannelType,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  EmbedBuilder,
  MessageFlags,
} from 'discord.js';
import { fail } from '../../lib/util.js';

const COLORS = { blurple: 0x5865f2, red: 0xe74c3c, green: 0x2ecc71, yellow: 0xf1c40f, pink: 0xf5a9d0, purple: 0x9b59b6 };

export default {
  cooldown: 10,
  data: new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Post an announcement (opens a text box for the message)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('Where to post it')
        .setRequired(true)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement),
    )
    .addStringOption((o) =>
      o
        .setName('ping')
        .setDescription('Who to ping')
        .addChoices({ name: 'Nobody', value: 'none' }, { name: '@everyone', value: '@everyone' }, { name: '@here', value: '@here' }),
    )
    .addRoleOption((o) => o.setName('role').setDescription('Ping a specific role'))
    .addAttachmentOption((o) => o.setName('image').setDescription('Image to show in the announcement'))
    .addStringOption((o) =>
      o
        .setName('color')
        .setDescription('Embed colour (default: blurple)')
        .addChoices(...Object.keys(COLORS).map((c) => ({ name: c, value: c }))),
    ),

  async execute(interaction) {
    const channel = interaction.options.getChannel('channel');
    const ping = interaction.options.getString('ping') ?? 'none';
    const role = interaction.options.getRole('role');
    const image = interaction.options.getAttachment('image');
    const color = COLORS[interaction.options.getString('color') ?? 'blurple'];

    if (image && !image.contentType?.startsWith('image/')) return fail(interaction, 'The attachment has to be an image.');

    const perms = channel.permissionsFor(interaction.guild.members.me);
    const needed = [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.EmbedLinks];
    if (image) needed.push(PermissionFlagsBits.AttachFiles);
    if (!perms?.has(needed)) return fail(interaction, `I need View Channel, Send Messages, Embed Links (and Attach Files for images) in ${channel}.`);
    const needsMentionPerm = ping !== 'none' || (role && !role.mentionable);
    if (needsMentionPerm && !perms.has(PermissionFlagsBits.MentionEveryone)) {
      return fail(interaction, `I need the **Mention @everyone, @here, and All Roles** permission in ${channel} to ping like that.`);
    }

    // Pop up a text box so you can write a long, multi-line message.
    const modalId = `announce-modal:${interaction.id}`;
    await interaction.showModal(
      new ModalBuilder()
        .setCustomId(modalId)
        .setTitle(`Announcement for #${channel.name}`.slice(0, 45))
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId('title').setLabel('Title (optional)').setStyle(TextInputStyle.Short).setRequired(false).setMaxLength(256),
          ),
          new ActionRowBuilder().addComponents(
            new TextInputBuilder().setCustomId('body').setLabel('Message').setStyle(TextInputStyle.Paragraph).setRequired(true).setMaxLength(4000),
          ),
        ),
    );

    const submit = await interaction
      .awaitModalSubmit({ filter: (i) => i.customId === modalId && i.user.id === interaction.user.id, time: 15 * 60_000 })
      .catch(() => null);
    if (!submit) return; // closed the box or took too long

    const title = submit.fields.getTextInputValue('title').trim();
    const body = submit.fields.getTextInputValue('body');

    const e = new EmbedBuilder()
      .setColor(color)
      .setDescription(body)
      .setFooter({ text: `Posted by ${interaction.user.username}`, iconURL: interaction.user.displayAvatarURL() })
      .setTimestamp();
    if (title) e.setTitle(title);

    const files = [];
    if (image) {
      // Re-upload the image so it never expires.
      const name = image.name.replace(/[^\w.-]/g, '_');
      files.push({ attachment: image.url, name });
      e.setImage(`attachment://${name}`);
    }

    const pings = [ping !== 'none' ? ping : null, role ? `${role}` : null].filter(Boolean).join(' ');
    try {
      await channel.send({
        content: pings || undefined,
        embeds: [e],
        files,
        allowedMentions: { parse: ping !== 'none' ? ['everyone'] : [], roles: role ? [role.id] : [] },
      });
    } catch (err) {
      console.error('[announce]', err);
      return submit.reply({ content: `❌ Couldn't post it: ${err.message}`, flags: MessageFlags.Ephemeral });
    }
    await submit.reply({ content: `✅ Announcement posted in ${channel}.`, flags: MessageFlags.Ephemeral });
  },
};
