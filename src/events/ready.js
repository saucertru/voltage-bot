import { Events, ActivityType } from 'discord.js';
import { resumeAll } from '../lib/voice.js';

export default {
  name: Events.ClientReady,
  once: true,
  execute(client) {
    console.log(`✅ Logged in as ${client.user.tag} in ${client.guilds.cache.size} server(s).`);
    client.user.setActivity('/help', { type: ActivityType.Watching });
    resumeAll(client); // start counting VC time for people already in calls
  },
};
