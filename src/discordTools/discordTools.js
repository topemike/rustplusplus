/*
    Copyright (C) 2022 Alexander Emanuelsson (alexemanuelol)

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU General Public License as published by
    the Free Software Foundation, either version 3 of the License, or
    (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU General Public License for more details.

    You should have received a copy of the GNU General Public License
    along with this program.  If not, see <https://www.gnu.org/licenses/>.

    https://github.com/alexemanuelol/rustplusplus

*/

const Discord = require('discord.js');

const Client = require('../../index.ts');

module.exports = {
    getGuild: function (guildId) {
        try {
            return Client.client.guilds.cache.get(guildId);
        }
        catch (e) {
            Client.client.log(Client.client.intlGet(null, 'errorCap'),
                Client.client.intlGet(null, 'couldNotFindGuild', { guildId: guildId }), 'error');
        }
        return undefined;
    },

    getRole: function (guildId, roleId) {
        let guild = module.exports.getGuild(guildId);

        if (guild) {
            try {
                return guild.roles.cache.get(roleId);
            }
            catch (e) {
                Client.client.log(Client.client.intlGet(null, 'errorCap'),
                    Client.client.intlGet(null, 'couldNotFindRole', { roleId: roleId }), 'error');
            }
        }
        return undefined;
    },

    getUserById: async function (guildId, userId) {
        let guild = module.exports.getGuild(guildId);

        if (guild) {
            try {
                const user = await guild.members.fetch(userId);
                if (user instanceof Map) return await user.get(userId);
                return user;
            }
            catch (e) {
                Client.client.log(Client.client.intlGet(null, 'errorCap'),
                    Client.client.intlGet(null, 'couldNotFindUser', { userId: userId }), 'error');
            }
        }
        return undefined;
    },

    getTextChannelById: function (guildId, channelId) {
        const guild = module.exports.getGuild(guildId);

        if (guild) {
            let channel = undefined;
            try {
                channel = guild.channels.cache.get(channelId);
            }
            catch (e) {
                Client.client.log(Client.client.intlGet(null, 'errorCap'),
                    Client.client.intlGet(null, 'couldNotFindChannel', { channel: channelId }), 'error');
            }

            if (channel && channel.type === Discord.ChannelType.GuildText) {
                return channel;
            }
        }
        return undefined;
    },

    getTextChannelByName: function (guildId, name) {
        const guild = module.exports.getGuild(guildId);

        if (guild) {
            let channel = undefined;
            try {
                channel = guild.channels.cache.find(c => c.name === name);
            }
            catch (e) {
                Client.client.log(Client.client.intlGet(null, 'errorCap'),
                    Client.client.intlGet(null, 'couldNotFindChannel', { channel: name }), 'error');
            }

            if (channel && channel.type === Discord.ChannelType.GuildText) {
                return channel;
            }
        }
        return undefined;
    },

    getCategoryById: function (guildId, categoryId) {
        const guild = module.exports.getGuild(guildId);

        if (guild) {
            let category = undefined;
            try {
                category = guild.channels.cache.get(categoryId);
            }
            catch (e) {
                Client.client.log(Client.client.intlGet(null, 'errorCap'),
                    Client.client.intlGet(null, 'couldNotFindCategory', { category: categoryId }), 'error');
            }

            if (category && category.type === Discord.ChannelType.GuildCategory) {
                return category;
            }
        }
        return undefined;
    },

    getCategoryByName: function (guildId, name) {
        const guild = module.exports.getGuild(guildId);

        if (guild) {
            let category = undefined;
            try {
                category = guild.channels.cache.find(c => c.name === name);
            }
            catch (e) {
                Client.client.log(Client.client.intlGet(null, 'errorCap'),
                    Client.client.intlGet(null, 'couldNotFindCategory', { category: name }), 'error');
            }

            if (category && category.type === Discord.ChannelType.GuildCategory) {
                return category;
            }
        }
        return undefined;
    },

    getMessageById: async function (guildId, channelId, messageId) {
        const guild = module.exports.getGuild(guildId);

        if (guild) {
            const channel = module.exports.getTextChannelById(guildId, channelId);

            if (channel) {
                try {
                    const message = await channel.messages.fetch(messageId);
                    if (message instanceof Map) return await message.get(messageId);
                    return message;
                }
                catch (e) {
                    Client.client.log(Client.client.intlGet(null, 'errorCap'),
                        Client.client.intlGet(null, 'couldNotFindMessage', { message: messageId }), 'error');
                    /* undefined: the message does not exist. null: Discord could not answer now (it may
                       well exist: it must not be taken as deleted and posted again) */
                    if (!(e && (e.code === 10008 || e.code === 10003 || e.status === 404))) return null;
                }
            }
        }
        return undefined;
    },

    /* Messages the bot deleted on purpose: an update still on its way must not bring them back */
    deletedByBot: new Set(),

    /* Returns true when the message is gone (deleted now or already deleted), false when Discord
       could not be asked (it is still there and has to be deleted later) */
    deleteMessageById: async function (guildId, channelId, messageId) {
        if (messageId) {
            module.exports.deletedByBot.add(`${messageId}`);
            if (module.exports.deletedByBot.size > 5000) module.exports.deletedByBot.clear();
        }
        if (!messageId) return true;
        const unknown = (e) => e && (e.code === 10008 || e.code === 10003 || e.status === 404);
        const channel = module.exports.getTextChannelById(guildId, channelId);
        if (!channel) return true;   /* the channel itself is gone */

        try {
            let message = await channel.messages.fetch(messageId);
            if (message instanceof Map) message = message.get(messageId);
            if (!message) return true;
            await message.delete();
            return true;
        }
        catch (e) {
            if (unknown(e)) return true;
            Client.client.log(Client.client.intlGet(null, 'errorCap'),
                Client.client.intlGet(null, 'couldNotDeleteMessage', { message: messageId }), 'error');
            module.exports.retryDeleteLater(guildId, channelId, messageId);
            return false;
        }
    },

    /* A delete Discord could not do now (error, outage): tried again every minute for an hour, so a
       deleted device or an old reminder does not stay in the channel */
    pendingDeletes: new Map(),
    retryDeleteLater: function (guildId, channelId, messageId) {
        const key = `${channelId}/${messageId}`;
        const entry = module.exports.pendingDeletes.get(key) || { guildId, channelId, messageId, tries: 0 };
        module.exports.pendingDeletes.set(key, entry);
        if (module.exports._deleteTimer) return;
        module.exports._deleteTimer = setInterval(async () => {
            for (const [k, d] of [...module.exports.pendingDeletes.entries()]) {
                module.exports.pendingDeletes.delete(k);
                d.tries++;
                let ok = false;
                try {
                    const channel = module.exports.getTextChannelById(d.guildId, d.channelId);
                    if (!channel) ok = true;
                    else {
                        await channel.messages.delete(d.messageId);
                        ok = true;
                    }
                }
                catch (e) {
                    ok = !!(e && (e.code === 10008 || e.code === 10003 || e.status === 404));
                }
                if (!ok && d.tries < 60) module.exports.pendingDeletes.set(k, d);
            }
            if (module.exports.pendingDeletes.size === 0) {
                clearInterval(module.exports._deleteTimer);
                module.exports._deleteTimer = null;
            }
        }, module.exports.DELETE_RETRY_MS);
        if (module.exports._deleteTimer.unref) module.exports._deleteTimer.unref();
    },
    DELETE_RETRY_MS: 60 * 1000,
    _deleteTimer: null,

    addCategory: async function (guildId, name) {
        const guild = module.exports.getGuild(guildId);

        if (guild) {
            try {
                return await guild.channels.create({
                    name: name,
                    type: Discord.ChannelType.GuildCategory,
                    permissionOverwrites: [{
                        id: guild.roles.everyone.id,
                        deny: [Discord.PermissionFlagsBits.SendMessages]
                    }]
                });
            }
            catch (e) {
                Client.client.log(Client.client.intlGet(null, 'errorCap'),
                    Client.client.intlGet(null, 'couldNotCreateCategory', { name: name }), 'error');
            }
        }
        return undefined;
    },

    removeCategory: async function (guildId, categoryId) {
        const category = module.exports.getCategoryById(guildId, categoryId);

        try {
            await category.delete();
        }
        catch (e) {
            Client.client.log(Client.client.intlGet(null, 'errorCap'),
                Client.client.intlGet(null, 'couldNotDeleteCategory', { categoryId: categoryId }), 'error');
            return false;
        }
        return true;
    },

    addTextChannel: async function (guildId, name) {
        const guild = module.exports.getGuild(guildId);

        if (guild) {
            try {
                return await guild.channels.create({
                    name: name,
                    type: Discord.ChannelType.GuildText,
                    permissionOverwrites: [{
                        id: guild.roles.everyone.id,
                        deny: [Discord.PermissionFlagsBits.SendMessages]
                    }],
                });
            }
            catch (e) {
                Client.client.log(Client.client.intlGet(null, 'errorCap'),
                    Client.client.intlGet(null, 'couldNotCreateTextChannel', { name: name }), 'error');
            }
        }
        return undefined;
    },

    removeTextChannel: async function (guildId, channelId) {
        const channel = module.exports.getTextChannelById(guildId, channelId);

        try {
            await channel.delete();
        }
        catch (e) {
            Client.client.log(Client.client.intlGet(null, 'errorCap'),
                Client.client.intlGet(null, 'couldNotDeleteChannel', { channelId: channelId }), 'error');
            return false;
        }
        return true;
    },

    clearTextChannel: async function (guildId, channelId, numberOfMessages) {
        const channel = module.exports.getTextChannelById(guildId, channelId);
        /* Forget what was last sent to the messages of this channel (they are being deleted) */
        try {
            const states = require('./discordMessages.js')._editStates;
            for (const key of Object.keys(states)) if (key.startsWith(`${channelId}/`)) delete states[key];
        }
        catch (e) { /* nothing remembered */ }

        if (channel) {
            for (let messagesLeft = numberOfMessages; messagesLeft > 0; messagesLeft -= 100) {
                try {
                    if (messagesLeft >= 100) {
                        await channel.bulkDelete(100, true);
                    }
                    else {
                        await channel.bulkDelete(messagesLeft, true);
                    }
                }
                catch (e) {
                    Client.client.log(Client.client.intlGet(null, 'errorCap'),
                        Client.client.intlGet(null, 'couldNotPerformBulkDelete', { channel: channelId }), 'error');
                }
            }

            /* Messages older than 14 days cannot be bulk deleted: delete the bot's own ones one by one.
               (messages is a Collection: .size, not Object.keys; other people's messages are skipped,
               not a reason to stop.) */
            for (let round = 0; round < Math.ceil(numberOfMessages / 100); round++) {
                let messages = null;
                try {
                    messages = await channel.messages.fetch({ limit: 100 });
                }
                catch (e) {
                    Client.client.log(Client.client.intlGet(null, 'errorCap'),
                        Client.client.intlGet(null, 'couldNotPerformMessagesFetch', { channel: channelId }), 'error');
                    return;
                }
                const own = messages ? [...messages.values()].filter(m => m.author && m.author.bot &&
                    Client.client.user && m.author.id === Client.client.user.id) : [];
                if (own.length === 0) return;

                for (const message of own) {
                    try {
                        await message.delete();
                    }
                    catch (e) {
                        Client.client.log(Client.client.intlGet(null, 'errorCap'),
                            Client.client.intlGet(null, 'couldNotPerformMessageDelete'), 'error');
                    }
                }
            }
        }
    },

    getDiscordFormattedDate: function (unixtime) {
        return `<t:${unixtime}:d>`;
    },
}