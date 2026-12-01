import { Events } from 'discord.js';
import * as voice from '../lib/voice.js';

export default {
  name: Events.VoiceStateUpdate,
  execute(oldState, newState) {
    const guildId = newState.guild.id;
    const userId = newState.id;
    const was = voice.counts(oldState);
    const is = voice.counts(newState);
    if (!was && is) voice.start(guildId, userId, newState.channelId);
    else if (was && !is) voice.stop(guildId, userId);
    else if (was && is && oldState.channelId !== newState.channelId) voice.move(guildId, userId, newState.channelId);
  },
};
