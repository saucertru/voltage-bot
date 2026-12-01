import {
  SlashCommandBuilder,
  PermissionFlagsBits,
  InteractionContextType,
  ChannelType,
  ActionRowBuilder,
  ButtonStyle,
  MessageFlags,
} from 'discord.js';
import { db } from '../../lib/db.js';
import { embed, fail } from '../../lib/util.js';
import { buildPanel, closeTicketChannel, ticketButton } from '../../lib/tickets.js';

const P = PermissionFlagsBits;
const MEMBER_PERMS = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles, P.EmbedLinks];

const button = ticketButton;

const opening = new Set();

const isStaff = (member, cfg) => member.permissions.has(P.ManageChannels) || (cfg?.staffRole && member.roles.cache.has(cfg.staffRole));

// ---------- open ----------
async function openTicket(interaction) {
  const { guild, user } = interaction;
  const g = db.guild(guild.id);
  const cfg = g.settings.tickets;
  if (!cfg) return fail(interaction, 'Tickets haven\'t been set up yet. An admin needs to run `/ticket setup`.');

  const existing = Object.entries(g.openTickets).find(([, t]) => t.owner === user.id);
  if (existing) {
    if (guild.channels.cache.has(existing[0])) return fail(interaction, `You already have an open ticket: <#${existing[0]}>`);
    delete g.openTickets[existing[0]]; // stale entry
  }

  const me = guild.members.me;
  if (!me.permissions.has([P.ManageChannels, P.ManageRoles])) {
    return fail(interaction, 'I need the **Manage Channels** and **Manage Roles** permissions to make tickets. Ask an admin.');
  }

  // Stop double-clicks from making two tickets.
  const lockKey = `${guild.id}:${user.id}`;
  if (opening.has(lockKey)) return fail(interaction, 'Your ticket is already being created…');
  opening.add(lockKey);
  try {
    await createTicketChannel(interaction, g, cfg);
  } finally {
    opening.delete(lockKey);
  }
}

async function createTicketChannel(interaction, g, cfg) {
  const { guild, user } = interaction;
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  const number = ++g.ticketCount;
  const safeName = user.username.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 20) || 'user';
  const staffRole = guild.roles.cache.get(cfg.staffRole);
  const parent = cfg.category && guild.channels.cache.has(cfg.category) ? cfg.category : null;

  const overwrites = [
    { id: guild.roles.everyone.id, deny: [P.ViewChannel] },
    { id: user.id, allow: MEMBER_PERMS },
    { id: interaction.client.user.id, allow: [...MEMBER_PERMS, P.ManageChannels] },
  ];
  if (staffRole) overwrites.push({ id: staffRole.id, allow: MEMBER_PERMS });

  const channel = await guild.channels.create({
    name: `ticket-${String(number).padStart(4, '0')}-${safeName}`,
    type: ChannelType.GuildText,
    parent,
    topic: `Ticket #${number} for ${user.tag} (${user.id})`,
    permissionOverwrites: overwrites,
  });

  g.openTickets[channel.id] = { owner: user.id, number, at: Date.now() };
  db.save();

  await channel.send({
    content: `${user}${staffRole ? ` ${staffRole}` : ''}`,
    embeds: [
      embed()
        .setTitle(`🎫 Ticket #${number}`)
        .setDescription(
          `Thanks for reaching out, ${user}! Staff will be with you soon.\n\n` +
            'Please describe your issue in as much detail as you can while you wait.',
        ),
    ],
    components: [new ActionRowBuilder().addComponents(button('close', 'Close Ticket', ButtonStyle.Danger, '🔒'))],
    allowedMentions: { users: [user.id], roles: staffRole ? [staffRole.id] : [] },
  });

  await interaction.editReply(`✅ Your ticket has been created: ${channel}`);
}

// ---------- close ----------
async function closeTicket(interaction, respond) {
  const g = db.guild(interaction.guildId);
  const ticket = g.openTickets[interaction.channelId];
  if (!ticket) return fail(interaction, 'This isn\'t an open ticket channel.');
  if (ticket.owner !== interaction.user.id && !isStaff(interaction.member, g.settings.tickets)) {
    return fail(interaction, 'Only the ticket owner or staff can close this ticket.');
  }
  if (ticket.closing) return fail(interaction, 'This ticket is already closing.');
  ticket.closing = true;
  await respond('🔒 Closing this ticket in 5 seconds…');
  await closeTicketChannel(interaction.guild, interaction.channelId, interaction.user);
}

// ---------- command ----------
export default {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Support ticket system')
    .setContexts(InteractionContextType.Guild)
    .addSubcommand((s) =>
      s
        .setName('setup')
        .setDescription('Post the "Create Ticket" panel (admins only)')
        .addChannelOption((o) =>
          o.setName('channel').setDescription('Where to post the panel').setRequired(true).addChannelTypes(ChannelType.GuildText),
        )
        .addRoleOption((o) => o.setName('staff_role').setDescription('Role that can see and handle tickets').setRequired(true))
        .addChannelOption((o) =>
          o.setName('category').setDescription('Category to create tickets in').addChannelTypes(ChannelType.GuildCategory),
        )
        .addChannelOption((o) =>
          o.setName('log_channel').setDescription('Where closed-ticket transcripts go').addChannelTypes(ChannelType.GuildText),
        )
        .addStringOption((o) => o.setName('title').setDescription('Panel title').setMaxLength(256))
        .addStringOption((o) => o.setName('message').setDescription('Panel text').setMaxLength(2000)),
    )
    .addSubcommand((s) => s.setName('close').setDescription('Close the ticket you are in'))
    .addSubcommand((s) =>
      s
        .setName('add')
        .setDescription('Add someone to this ticket (staff)')
        .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)),
    )
    .addSubcommand((s) =>
      s
        .setName('remove')
        .setDescription('Remove someone from this ticket (staff)')
        .addUserOption((o) => o.setName('user').setDescription('Who').setRequired(true)),
    ),

  async execute(interaction) {
    const sub = interaction.options.getSubcommand();
    const g = db.guild(interaction.guildId);

    if (sub === 'setup') {
      if (!interaction.memberPermissions.has(P.ManageGuild)) return fail(interaction, 'You need **Manage Server** to set up tickets.');
      const me = interaction.guild.members.me;
      if (!me.permissions.has([P.ManageChannels, P.ManageRoles])) {
        return fail(interaction, 'Give my role **Manage Channels** and **Manage Roles** first, then try again.');
      }
      const panel = interaction.options.getChannel('channel');
      if (!panel.permissionsFor(me)?.has([P.ViewChannel, P.SendMessages, P.EmbedLinks])) {
        return fail(interaction, `I can't post in ${panel}. Give me View Channel, Send Messages and Embed Links there.`);
      }
      const role = interaction.options.getRole('staff_role');
      if (role.id === interaction.guildId) return fail(interaction, 'Pick a real staff role, not @everyone.');

      g.settings.tickets = {
        staffRole: role.id,
        category: interaction.options.getChannel('category')?.id ?? null,
        logChannel: interaction.options.getChannel('log_channel')?.id ?? null,
      };
      db.save();

      await panel.send(buildPanel(interaction.options.getString('title'), interaction.options.getString('message')));
      return interaction.reply({ content: `✅ Ticket panel posted in ${panel}. Staff role: ${role}.`, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'close') {
      return closeTicket(interaction, (content) => interaction.reply(content));
    }

    // add / remove
    if (!g.openTickets[interaction.channelId]) return fail(interaction, 'Use this inside a ticket channel.');
    if (!isStaff(interaction.member, g.settings.tickets)) return fail(interaction, 'Only staff can do that.');
    const user = interaction.options.getUser('user');
    if (sub === 'add') {
      await interaction.channel.permissionOverwrites.edit(user.id, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
        AttachFiles: true,
      });
      return interaction.reply({ embeds: [embed().setDescription(`➕ Added ${user} to this ticket.`)] });
    }
    if (user.id === g.openTickets[interaction.channelId].owner) return fail(interaction, "You can't remove the ticket owner.");
    await interaction.channel.permissionOverwrites.delete(user.id);
    return interaction.reply({ embeds: [embed().setDescription(`➖ Removed ${user} from this ticket.`)] });
  },

  // Handles the buttons (they keep working after the bot restarts).
  async button(interaction) {
    const action = interaction.customId.split(':')[1];
    if (action === 'open') return openTicket(interaction);
    if (action === 'close') {
      return interaction.reply({
        content: 'Are you sure you want to close this ticket?',
        components: [
          new ActionRowBuilder().addComponents(
            button('confirm', 'Yes, close it', ButtonStyle.Danger, '🔒'),
            button('cancel', 'Cancel', ButtonStyle.Secondary, '✖️'),
          ),
        ],
        flags: MessageFlags.Ephemeral,
      });
    }
    if (action === 'confirm') {
      return closeTicket(interaction, async (content) => {
        await interaction.update({ content: 'Closing…', components: [] });
        await interaction.channel.send({ content: `${content} (closed by ${interaction.user})`, allowedMentions: { parse: [] } });
      });
    }
    if (action === 'cancel') return interaction.update({ content: 'Cancelled.', components: [] });
  },
};
