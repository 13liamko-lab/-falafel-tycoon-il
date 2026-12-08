// =====================================================
// 🍟 פלאפל טייקון - IL | Tycoon Falafel - IL
// Discord.js v14 | Node.js 22
// No AI | Anti-Duplicate | Tickets | Verification
// Persistent Panels | Role Panel | Giveaways | Drops
// Giveaway Reroll | Invite Tracking | User Info
// Temporary Voice Rooms | Jamendo Music
// =====================================================

const http = require("http");

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8"
  });
  res.end("🍟 Falafel Tycoon IL is online!");
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`🌐 HTTP Server listening on port ${PORT}`);
});

const {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  PermissionFlagsBits
} = require("discord.js");

const {
  joinVoiceChannel,
  createAudioPlayer,
  createAudioResource,
  AudioPlayerStatus,
  VoiceConnectionStatus,
  entersState,
  StreamType
} = require("@discordjs/voice");
const { Readable } = require("node:stream");
const fs = require("node:fs");
const path = require("node:path");
const ffmpegPath = require("ffmpeg-static");

if (ffmpegPath) {
  process.env.PATH = `${path.dirname(ffmpegPath)}${path.delimiter}${process.env.PATH || ""}`;
}

// =====================================================
// CONFIGURATION
// =====================================================

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;
const JAMENDO_CLIENT_ID = process.env.JAMENDO_CLIENT_ID;

const BRAND = "פלאפל טייקון - IL";
const BIO = "Tycoon Falafel - IL";
const COLOR = 0xFF8C00;

const DATA_DIR = process.env.DATA_DIR || __dirname;
const DATA_FILE = path.join(DATA_DIR, "falafel-data.json");

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error(
    "❌ חסרים משתני סביבה: DISCORD_TOKEN, CLIENT_ID, GUILD_ID"
  );
  process.exit(1);
}

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

// =====================================================
// DATABASE
// =====================================================

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const loaded = JSON.parse(
        fs.readFileSync(DATA_FILE, "utf8")
      );

      return {
        config: loaded.config || {},
        tickets: loaded.tickets || {},
        ratings: loaded.ratings || {},
        giveaways: loaded.giveaways || {},
        drops: loaded.drops || {},
        verified: loaded.verified || {},
        invites: loaded.invites || {},
        inviteJoins: loaded.inviteJoins || {},
        voiceRooms: loaded.voiceRooms || {},
        economy: loaded.economy || {},
        wheel: loaded.wheel || {},
        roleShop: loaded.roleShop || {},
        modRequests: loaded.modRequests || {},
        staffRankHistory: loaded.staffRankHistory || {},
        bankHistory: loaded.bankHistory || {}
      };
    }
  } catch (error) {
    console.error("❌ שגיאה בטעינת הנתונים:", error.message);
  }

  return {
    config: {},
    tickets: {},
    ratings: {},
    giveaways: {},
    drops: {},
    verified: {},
    invites: {},
    inviteJoins: {},
    voiceRooms: {},
    economy: {},
    wheel: {},
    roleShop: {},
    modRequests: {},
    staffRankHistory: {},
    bankHistory: {}
  };
}

const db = loadData();

function getBankHistory(guildId, userId) {
  return (db.bankHistory[guildId] || []).filter(
    item => item.fromId === userId || item.toId === userId
  ).slice(-5).reverse();
}

function saveData() {
  try {
    const tempFile = DATA_FILE + ".tmp";

    fs.writeFileSync(
      tempFile,
      JSON.stringify(db, null, 2),
      "utf8"
    );

    fs.renameSync(tempFile, DATA_FILE);
  } catch (error) {
    console.error("❌ שגיאה בשמירת הנתונים:", error.message);
  }
}

function getConfig(guildId) {
  if (!db.config[guildId]) {
    db.config[guildId] = {};
  }

  const defaults = {
    welcomeChannel: "",
    logChannel: "",
    ticketCategory: "",
    ticketPanelChannel: "",
    ticketPanelMessageId: "",
    ticketPanelMessageChannelId: "",
    verifyChannel: "",
    verifyPanelMessageId: "",
    verifyPanelMessageChannelId: "",
    memberRole: "",
    staffRole: "",
    securityChannel: "",
    boostChannel: "",
    ratingChannel: "",
    rolePanelChannel: "",
    rolePanelMessageId: "",
    rolePanelMessageChannelId: "",
    rolePanelRoles: [],
    voiceLobbyChannel: "",
    voicePanelMessageId: "",
    voicePanelMessageChannelId: "",
    musicCommandChannel: "",
    staffUpdatesChannel: ""
  };

  db.config[guildId] = {
    ...defaults,
    ...db.config[guildId]
  };

  return db.config[guildId];
}

// =====================================================
// DISCORD CLIENT
// =====================================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildInvites,
    GatewayIntentBits.GuildVoiceStates
  ],
  partials: [
    Partials.Channel,
    Partials.Message,
    Partials.GuildMember
  ]
});

// =====================================================
// INVITE TRACKING
// =====================================================

const inviteCache = new Map();

async function cacheGuildInvites(guild) {
  try {
    const invites = await guild.invites.fetch();

    const inviteUses = new Map();

    for (const invite of invites.values()) {
      inviteUses.set(invite.code, invite.uses || 0);
    }

    inviteCache.set(guild.id, inviteUses);

    return true;
  } catch (error) {
    console.error(
      `❌ לא ניתן לטעון הזמנות בשרת ${guild.name}:`,
      error.message
    );

    return false;
  }
}

async function trackMemberInvite(member) {
  const guild = member.guild;

  try {
    const previousInvites =
      inviteCache.get(guild.id) || new Map();

    const currentInvites = await guild.invites.fetch();

    let usedInvite = null;

    for (const invite of currentInvites.values()) {
      const oldUses = previousInvites.get(invite.code) || 0;
      const newUses = invite.uses || 0;

      if (newUses > oldUses) {
        usedInvite = invite;
        break;
      }
    }

    const updatedCache = new Map();

    for (const invite of currentInvites.values()) {
      updatedCache.set(
        invite.code,
        invite.uses || 0
      );
    }

    inviteCache.set(guild.id, updatedCache);

    if (!usedInvite || !usedInvite.inviter) {
      return;
    }

    const inviterId = usedInvite.inviter.id;

    if (!db.invites[guild.id]) {
      db.invites[guild.id] = {};
    }

    if (!db.invites[guild.id][inviterId]) {
      db.invites[guild.id][inviterId] = 0;
    }

    db.invites[guild.id][inviterId]++;

    if (!db.inviteJoins[guild.id]) {
      db.inviteJoins[guild.id] = {};
    }

    db.inviteJoins[guild.id][member.id] = {
      inviterId,
      inviteCode: usedInvite.code,
      joinedAt: Date.now()
    };

    saveData();

    await sendLog(
      guild,
      "🔗 משתמש הצטרף דרך הזמנה",
      [
        `👤 משתמש חדש: ${member}`,
        `🧑‍💼 מזמין: <@${inviterId}>`,
        `📨 קוד הזמנה: \`${usedInvite.code}\``,
        `📊 סך ההזמנות של המזמין: **${db.invites[guild.id][inviterId]}**`
      ].join("\n")
    );
  } catch (error) {
    console.error(
      "❌ שגיאה במעקב הזמנות:",
      error.message
    );

    await cacheGuildInvites(guild);
  }
}

client.on("inviteCreate", async invite => {
  await cacheGuildInvites(invite.guild);
});

client.on("inviteDelete", async invite => {
  await cacheGuildInvites(invite.guild);
});

// =====================================================
// DUPLICATE-PREVENTION LOCKS
// =====================================================

const handledInteractions = new Set();
const ticketCreationLocks = new Set();
const ticketClosingLocks = new Set();
const ticketClaimLocks = new Set();
const panelLocks = new Set();
const verificationLocks = new Set();
const giveawayEnding = new Set();
const giveawayRerollLocks = new Set();
const dropClaimLocks = new Set();

const voiceRoomCreationLocks = new Set();
const voiceRoomControlLocks = new Set();

const giveawayUpdateQueues = new Map();

const spamMessages = new Map();
const destructiveActions = new Map();
const runningTimers = new Map();

// =====================================================
// EMBEDS AND HELPERS
// =====================================================

function makeEmbed(title, description, guild) {
  const avatar = client.user?.displayAvatarURL({ size: 128 });

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(title)
    .setDescription(description)
    .setFooter({
      text: BRAND,
      ...(avatar ? { iconURL: avatar } : {})
    })
    .setTimestamp();

  if (avatar) {
    embed.setThumbnail(avatar);
  }

  return embed;
}

async function fetchTextChannel(guild, id) {
  if (!id) return null;

  const channel = await guild.channels
    .fetch(id)
    .catch(() => null);

  return channel?.isTextBased() ? channel : null;
}

async function sendLog(guild, title, description, files = []) {
  try {
    const config = getConfig(guild.id);

    const channel = await fetchTextChannel(
      guild,
      config.logChannel
    );

    if (!channel) return;

    await channel.send({
      embeds: [makeEmbed(title, description, guild)],
      files
    });
  } catch (error) {
    console.error("❌ שגיאה בשליחת לוג:", error.message);
  }
}

async function sendSecurityLog(guild, title, description) {
  try {
    const config = getConfig(guild.id);

    const channel = await fetchTextChannel(
      guild,
      config.securityChannel || config.logChannel
    );

    if (!channel) return;

    await channel.send({
      embeds: [makeEmbed(title, description, guild)]
    });
  } catch (error) {
    console.error("❌ שגיאה בלוג אבטחה:", error.message);
  }
}

function isAdmin(member) {
  return Boolean(
    member?.permissions?.has(PermissionFlagsBits.Administrator)
  );
}

function isStaff(member) {
  if (!member?.guild) return false;

  const config = getConfig(member.guild.id);

  return (
    isAdmin(member) ||
    Boolean(
      config.staffRole &&
      member.roles?.cache?.has(config.staffRole)
    )
  );
}

// =====================================================
// SAFE INTERACTION REPLY
// =====================================================

async function replyPrivate(interaction, content) {
  const payload = typeof content === "string"
    ? { content, ephemeral: true }
    : { ...content, ephemeral: true };

  try {
    if (interaction.deferred && !interaction.replied) {
      const editPayload = { ...payload };
      delete editPayload.ephemeral;

      return await interaction.editReply(editPayload);
    }

    if (interaction.replied) {
      return await interaction.followUp(payload);
    }

    return await interaction.reply(payload);
  } catch (error) {
    if (error.code !== 10062 && error.code !== 40060) {
      console.error(
        "❌ שגיאה בתגובה לאינטראקציה:",
        error.message
      );
    }
  }
}

// =====================================================
// PERSISTENT PANELS
// =====================================================

async function publishPanel(interaction, options) {
  const {
    targetChannel,
    messageKey,
    messageChannelKey,
    payload
  } = options;

  const config = getConfig(interaction.guild.id);
  const lockKey = `${interaction.guild.id}:${messageKey}`;

  if (panelLocks.has(lockKey)) {
    return replyPrivate(
      interaction,
      "⏳ הפאנל הזה כבר מתעדכן. נסו שוב בעוד רגע."
    );
  }

  panelLocks.add(lockKey);

  try {
    if (!interaction.deferred && !interaction.replied) {
      await interaction.deferReply({ ephemeral: true });
    }

    const previousMessageId = config[messageKey];
    const previousChannelId = config[messageChannelKey];

    if (
      previousMessageId &&
      previousChannelId === targetChannel.id
    ) {
      const existingMessage = await targetChannel.messages
        .fetch(previousMessageId)
        .catch(() => null);

      if (existingMessage) {
        await existingMessage.edit(payload);

        return replyPrivate(
          interaction,
          "✅ הפאנל הקיים עודכן. לא נוצר פאנל נוסף."
        );
      }
    }

    if (previousMessageId && previousChannelId) {
      const oldChannel = await interaction.guild.channels
        .fetch(previousChannelId)
        .catch(() => null);

      if (oldChannel?.isTextBased()) {
        const oldMessage = await oldChannel.messages
          .fetch(previousMessageId)
          .catch(() => null);

        if (oldMessage) {
          await oldMessage.delete().catch(() => null);
        }
      }
    }

    const sentMessage = await targetChannel.send(payload);

    config[messageKey] = sentMessage.id;
    config[messageChannelKey] = targetChannel.id;

    saveData();

    return replyPrivate(
      interaction,
      "✅ הפאנל פורסם ונשמר. הפעלות חוזרות יעדכנו אותו."
    );
  } catch (error) {
    console.error("❌ שגיאה בפרסום פאנל:", error);

    return replyPrivate(
      interaction,
      "❌ לא הצלחתי לפרסם או לעדכן את הפאנל. בדקו את הרשאות הבוט."
    );
  } finally {
    panelLocks.delete(lockKey);
  }
}

// =====================================================
// TEMPORARY VOICE ROOMS
// =====================================================

async function setupVoiceRooms(interaction) {
  const channel = interaction.options.getChannel("channel");

  if (!channel || channel.type !== ChannelType.GuildVoice) {
    return replyPrivate(
      interaction,
      "❌ יש לבחור חדר קולי רגיל."
    );
  }

  const botMember = interaction.guild.members.me;

  if (
    !botMember ||
    !botMember.permissions.has(PermissionFlagsBits.ManageChannels) ||
    !botMember.permissions.has(PermissionFlagsBits.MoveMembers)
  ) {
    return replyPrivate(
      interaction,
      "❌ הבוט צריך הרשאות Manage Channels ו־Move Members."
    );
  }

  const config = getConfig(interaction.guild.id);

  config.voiceLobbyChannel = channel.id;
  saveData();

  return replyPrivate(
    interaction,
    `✅ חדר הכניסה לחדרים זמניים הוגדר בהצלחה: ${channel}`
  );
}

async function createVoiceRoomsPanel(interaction) {
  const payload = {
    embeds: [
      makeEmbed(
        "🎙️ ניהול החדר הקולי שלך",
        [
          "ברוכים הבאים למערכת החדרים הזמניים של פלאפל טייקון!",
          "",
          "כדי להשתמש בפאנל:",
          "1. היכנסו לחדר הקולי האישי שלכם.",
          "2. לחצו על הכפתור המתאים.",
          "",
          "🟢 **פתיחת החדר** — מאפשרת לאחרים להיכנס.",
          "🔴 **סגירת החדר** — מונעת מאחרים להצטרף.",
          "",
          "🔒 רק בעל החדר שנמצא בתוך החדר שלו יכול לשנות את ההגדרות.",
          "🧆 החדר נמחק אוטומטית כאשר כולם יוצאים ממנו."
        ].join("\n"),
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("voice_room_open")
          .setLabel("פתיחת החדר")
          .setEmoji("🟢")
          .setStyle(ButtonStyle.Success),

        new ButtonBuilder()
          .setCustomId("voice_room_close")
          .setLabel("סגירת החדר")
          .setEmoji("🔴")
          .setStyle(ButtonStyle.Danger)
      )
    ]
  };

  return publishPanel(interaction, {
    targetChannel: interaction.channel,
    messageKey: "voicePanelMessageId",
    messageChannelKey: "voicePanelMessageChannelId",
    payload
  });
}

async function controlVoiceRoom(interaction, open) {
  const member = interaction.member;
  const voiceChannel = member?.voice?.channel;

  if (!voiceChannel) {
    return replyPrivate(
      interaction,
      "❌ צריך להיות בתוך החדר הקולי האישי שלך כדי להשתמש בפאנל."
    );
  }

  const room = db.voiceRooms[voiceChannel.id];

  if (!room || room.guildId !== interaction.guild.id) {
    return replyPrivate(
      interaction,
      "❌ החדר שבו אתם נמצאים אינו חדר זמני של המערכת."
    );
  }

  if (room.ownerId !== interaction.user.id) {
    return replyPrivate(
      interaction,
      "❌ רק בעל החדר יכול לשנות את ההגדרות שלו."
    );
  }

  const lockKey = voiceChannel.id;

  if (voiceRoomControlLocks.has(lockKey)) {
    return replyPrivate(
      interaction,
      "⏳ החדר כבר מתעדכן. נסו שוב בעוד רגע."
    );
  }

  voiceRoomControlLocks.add(lockKey);

  try {
    const botMember = interaction.guild.members.me;

    if (
      !botMember ||
      !botMember.permissions.has(PermissionFlagsBits.ManageChannels)
    ) {
      return replyPrivate(
        interaction,
        "❌ חסרה לבוט הרשאת Manage Channels."
      );
    }

    const everyoneRole = interaction.guild.roles.everyone;

    await voiceChannel.permissionOverwrites.edit(
      everyoneRole.id,
      {
        ViewChannel: true,
        Connect: open
      },
      {
        reason: `Temporary voice room ${open ? "opened" : "closed"} by owner`
      }
    );

    // בעל החדר תמיד יוכל להיכנס גם כשהחדר סגור.
    await voiceChannel.permissionOverwrites.edit(
      room.ownerId,
      {
        ViewChannel: true,
        Connect: true,
        Speak: true,
        Stream: true,
        UseVAD: true
      },
      {
        reason: "Keep temporary voice room owner access"
      }
    );

    const newName =
      `${room.baseName} - 🧆 ${open ? "🟢" : "🔴"}`.slice(0, 100);

    await voiceChannel.setName(newName);

    room.open = open;
    room.updatedAt = Date.now();

    saveData();

    return replyPrivate(
      interaction,
      open
        ? "🟢 החדר נפתח! משתמשים אחרים יכולים להצטרף."
        : "🔴 החדר נסגר! משתמשים אחרים לא יכולים להצטרף."
    );
  } catch (error) {
    console.error("❌ שגיאה בשינוי הגדרות חדר קולי:", error);

    return replyPrivate(
      interaction,
      "❌ לא הצלחתי לשנות את הגדרות החדר. בדקו את הרשאות הבוט."
    );
  } finally {
    voiceRoomControlLocks.delete(lockKey);
  }
}

async function deleteTemporaryVoiceRoom(channel) {
  if (!channel || !db.voiceRooms[channel.id]) return;

  try {
    const freshChannel = await channel.guild.channels
      .fetch(channel.id)
      .catch(() => null);

    if (!freshChannel || freshChannel.type !== ChannelType.GuildVoice) {
      delete db.voiceRooms[channel.id];
      saveData();
      return;
    }

    const humans = freshChannel.members.filter(member => !member.user.bot);
    if (humans.size > 0) {
      return;
    }

    await stopMusicForVoiceRoom(channel.id);
    delete db.voiceRooms[channel.id];
    saveData();

    await freshChannel.delete(
      "Temporary voice room is empty"
    ).catch(error => {
      console.error(
        "❌ לא ניתן למחוק חדר קולי זמני:",
        error.message
      );
    });

    console.log(
      `🗑️ חדר קולי זמני נמחק: ${freshChannel.name}`
    );
  } catch (error) {
    console.error(
      "❌ שגיאה בבדיקת חדר קולי זמני:",
      error.message
    );
  }
}

async function createTemporaryVoiceRoom(member) {
  const guild = member.guild;
  const config = getConfig(guild.id);

  const lobbyId = config.voiceLobbyChannel;

  if (!lobbyId || member.voice.channelId !== lobbyId) {
    return;
  }

  const lockKey = `${guild.id}:${member.id}`;

  if (voiceRoomCreationLocks.has(lockKey)) {
    return;
  }

  voiceRoomCreationLocks.add(lockKey);

  let createdChannel = null;

  try {
    // בדיקה שהמשתמש עדיין נמצא בחדר הכניסה.
    if (member.voice.channelId !== lobbyId) {
      return;
    }

    // אם כבר קיים חדר של המשתמש, מעבירים אותו אליו במקום ליצור כפילות.
    const existingRoom = Object.entries(db.voiceRooms).find(
      ([channelId, room]) =>
        room.guildId === guild.id &&
        room.ownerId === member.id
    );

    if (existingRoom) {
      const existingChannel = await guild.channels
        .fetch(existingRoom[0])
        .catch(() => null);

      if (
        existingChannel &&
        existingChannel.type === ChannelType.GuildVoice
      ) {
        await member.voice.setChannel(existingChannel).catch(() => null);
        return;
      }

      delete db.voiceRooms[existingRoom[0]];
      saveData();
    }

    const botMember = guild.members.me;

    if (
      !botMember ||
      !botMember.permissions.has(PermissionFlagsBits.ManageChannels) ||
      !botMember.permissions.has(PermissionFlagsBits.MoveMembers)
    ) {
      console.error(
        "❌ חסרות לבוט הרשאות Manage Channels או Move Members."
      );
      return;
    }

    const lobby = await guild.channels
      .fetch(lobbyId)
      .catch(() => null);

    if (!lobby || lobby.type !== ChannelType.GuildVoice) {
      console.error("❌ חדר הכניסה הקולי שהוגדר אינו תקין.");
      return;
    }

    const baseName = member.user.username
      .replace(/[^\p{L}\p{N}_ -]/gu, "")
      .trim()
      .slice(0, 65) || "Member";

    const permissions = [
      {
        id: guild.roles.everyone.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect
        ]
      },
      {
        id: member.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.Speak,
          PermissionFlagsBits.Stream,
          PermissionFlagsBits.UseVAD
        ]
      },
      {
        id: client.user.id,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.Connect,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.MoveMembers,
          PermissionFlagsBits.Speak,
          PermissionFlagsBits.UseVAD
        ]
      }
    ];

    const channelOptions = {
      name: `${baseName} - 🧆 🟢`.slice(0, 100),
      type: ChannelType.GuildVoice,
      permissionOverwrites: permissions
    };

    if (lobby.parentId) {
      channelOptions.parent = lobby.parentId;
    }

    createdChannel = await guild.channels.create(channelOptions);

    db.voiceRooms[createdChannel.id] = {
      guildId: guild.id,
      channelId: createdChannel.id,
      ownerId: member.id,
      baseName,
      open: true,
      createdAt: Date.now()
    };

    saveData();

    // בודקים שוב שהמשתמש עדיין נמצא בחדר הכניסה לפני ההעברה.
    const freshMember = await guild.members
      .fetch(member.id)
      .catch(() => null);

    if (!freshMember || freshMember.voice.channelId !== lobbyId) {
      delete db.voiceRooms[createdChannel.id];
      saveData();

      await createdChannel.delete(
        "Member left the lobby before being moved"
      ).catch(() => null);

      return;
    }

    await freshMember.voice.setChannel(
      createdChannel,
      "Temporary voice room created"
    );

    console.log(
      `🎙️ נוצר חדר קולי זמני עבור ${member.user.tag}`
    );

    await sendLog(
      guild,
      "🎙️ חדר קולי זמני נוצר",
      `👤 בעל החדר: ${member}\n🔊 חדר: ${createdChannel}`
    );
  } catch (error) {
    console.error("❌ שגיאה ביצירת חדר קולי:", error);

    if (createdChannel) {
      delete db.voiceRooms[createdChannel.id];
      saveData();

      await createdChannel.delete(
        "Failed to finish temporary voice room creation"
      ).catch(() => null);
    }
  } finally {
    voiceRoomCreationLocks.delete(lockKey);
  }
}

// זיהוי כניסה ויציאה מחדרים קוליים.
client.on("voiceStateUpdate", async (oldState, newState) => {
  try {
    // אם המשתמש יצא מחדר זמני, בודקים אם החדר התרוקן.
    if (
      oldState.channelId &&
      oldState.channelId !== newState.channelId &&
      db.voiceRooms[oldState.channelId]
    ) {
      await deleteTemporaryVoiceRoom(oldState.channel);
    }

    // יצירת חדר כאשר משתמש נכנס לחדר הכניסה שהוגדר.
    if (
      newState.channelId &&
      newState.channelId !== oldState.channelId
    ) {
      const config = getConfig(newState.guild.id);

      if (newState.channelId === config.voiceLobbyChannel) {
        await createTemporaryVoiceRoom(newState.member);
      }
    }
  } catch (error) {
    console.error(
      "❌ שגיאה באירוע חדרים קוליים:",
      error.message
    );
  }
});

// =====================================================
// JAMENDO MUSIC — TEMPORARY PRIVATE VOICE ROOMS
// =====================================================

const musicSessions = new Map();

function formatMusicDuration(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value < 0) return "לא ידוע";
  return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
}

function musicTrackLabel(track) {
  return `**${track.name || "רצועה ללא שם"}** — ${track.artist_name || "אמן לא ידוע"}`;
}

async function searchJamendoTrack(query) {
  if (!JAMENDO_CLIENT_ID) {
    throw new Error("חסר משתנה הסביבה JAMENDO_CLIENT_ID ב־Render.");
  }

  const url = new URL("https://api.jamendo.com/v3.0/tracks/");
  url.searchParams.set("client_id", JAMENDO_CLIENT_ID);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "10");
  url.searchParams.set("search", query);
  url.searchParams.set("audioformat", "mp31");
  url.searchParams.set("include", "licenses");
  url.searchParams.set("order", "popularity_total");

  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`Jamendo החזיר שגיאה (${response.status}).`);

  const data = await response.json();
  if (data.headers?.status === "failed") {
    throw new Error(data.headers.error_message || "חיפוש המוזיקה נכשל.");
  }

  return (data.results || []).find(track => track.audio) || null;
}

async function destroyMusicSession(session, announce = false, text = "") {
  if (!session || session.stopping) return;
  session.stopping = true;
  musicSessions.delete(session.voiceChannelId);

  try { session.player?.stop(true); } catch {}
  try { session.connection?.destroy(); } catch {}

  if (announce && session.textChannel) {
    await session.textChannel.send(text || "⏹️ מערכת המוזיקה נעצרה.").catch(() => null);
  }
}

async function playNextMusic(session) {
  if (!session || session.stopping || session.processing) return;
  session.processing = true;

  while (!session.stopping && session.queue.length) {
    const track = session.queue.shift();

    try {
      const response = await fetch(track.audio, { signal: AbortSignal.timeout(30000) });
      if (!response.ok || !response.body) {
        throw new Error(`לא ניתן לטעון את השיר (${response.status}).`);
      }

      const stream = Readable.fromWeb(response.body);
      const resource = createAudioResource(stream, {
        inputType: StreamType.Arbitrary,
        metadata: track
      });

      session.current = track;
      session.player.play(resource);
      session.processing = false;

      await session.textChannel.send(
        `🎶 עכשיו מתנגן: ${musicTrackLabel(track)}\n⏱️ אורך: **${formatMusicDuration(track.duration)}**`
      ).catch(() => null);
      return;
    } catch (error) {
      console.error("❌ שגיאה בהפעלת שיר Jamendo:", error.message);
      await session.textChannel.send(
        `⚠️ לא הצלחתי להפעיל את ${musicTrackLabel(track)}. מדלג לשיר הבא.`
      ).catch(() => null);
    }
  }

  session.processing = false;
  if (!session.stopping && session.queue.length === 0) {
    await destroyMusicSession(session, true, "🎵 התור הסתיים. יצאתי מהחדר הקולי.");
  }
}

async function createMusicSession(guild, voiceChannel, textChannel) {
  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId: guild.id,
    adapterCreator: guild.voiceAdapterCreator,
    selfDeaf: true
  });

  try {
    await entersState(connection, VoiceConnectionStatus.Ready, 20000);
  } catch {
    connection.destroy();
    throw new Error("לא הצלחתי להתחבר לחדר הקולי. בדקו הרשאות Connect ו־Speak.");
  }

  const player = createAudioPlayer();
  connection.subscribe(player);

  const session = {
    guildId: guild.id,
    voiceChannelId: voiceChannel.id,
    connection,
    player,
    queue: [],
    current: null,
    processing: false,
    stopping: false,
    textChannel
  };

  player.on(AudioPlayerStatus.Idle, () => {
    session.current = null;
    void playNextMusic(session);
  });

  player.on("error", error => {
    console.error("❌ שגיאת נגן מוזיקה:", error.message);
    session.current = null;
    void session.textChannel.send("⚠️ הייתה בעיה בניגון השיר. מנסה להמשיך לשיר הבא.").catch(() => null);
    void playNextMusic(session);
  });

  connection.on("error", error => {
    console.error("❌ שגיאת חיבור מוזיקה:", error.message);
  });

  connection.on(VoiceConnectionStatus.Disconnected, () => {
    if (!session.stopping) {
      void destroyMusicSession(session, true, "🔌 החיבור הקולי נותק. מערכת המוזיקה נעצרה.");
    }
  });

  return session;
}

async function handleMusicMessage(message) {
  const match = message.content.trim().match(/^!(y|skip|stop|queue)(?:\s+([\s\S]+))?$/i);
  if (!match) return false;

  const command = match[1].toLowerCase();
  const query = (match[2] || "").trim();
  const config = getConfig(message.guild.id);

  if (!config.musicCommandChannel) {
    await message.reply("⚙️ מערכת המוזיקה עדיין לא הוגדרה. מנהל השרת צריך להפעיל `/setup-music`.").catch(() => null);
    return true;
  }

  if (message.channelId !== config.musicCommandChannel) {
    await message.reply(`🎵 פקודות מוזיקה זמינות רק בחדר <#${config.musicCommandChannel}>.`).catch(() => null);
    return true;
  }

  const voiceChannel = message.member?.voice?.channel;
  if (!voiceChannel) {
    await message.reply("🔊 צריך להיכנס לחדר הקולי האישי שלך קודם.").catch(() => null);
    return true;
  }

  const room = db.voiceRooms[voiceChannel.id];
  if (!room || room.guildId !== message.guild.id || room.ownerId !== message.author.id) {
    await message.reply("🔒 אפשר להשתמש במוזיקה רק מתוך החדר הקולי הזמני האישי שלך.").catch(() => null);
    return true;
  }

  const permissions = voiceChannel.permissionsFor(message.guild.members.me);
  if (!permissions?.has(PermissionFlagsBits.Connect) || !permissions?.has(PermissionFlagsBits.Speak)) {
    await message.reply("❌ חסרות לבוט הרשאות **Connect** ו־**Speak** בחדר הקולי.").catch(() => null);
    return true;
  }

  let session = musicSessions.get(voiceChannel.id);

  if (command === "y") {
    if (!query) {
      await message.reply("❌ שימוש נכון: `!y שם השיר או האמן`").catch(() => null);
      return true;
    }
    if (query.length > 150) {
      await message.reply("❌ החיפוש ארוך מדי. נסו שם שיר קצר יותר.").catch(() => null);
      return true;
    }

    await message.channel.sendTyping().catch(() => null);
    try {
      const track = await searchJamendoTrack(query);
      if (!track) {
        await message.reply("🔎 לא מצאתי שיר מתאים ב־Jamendo. נסו חיפוש אחר.").catch(() => null);
        return true;
      }

      if (!session) {
        session = await createMusicSession(message.guild, voiceChannel, message.channel);
        musicSessions.set(voiceChannel.id, session);
      } else {
        session.textChannel = message.channel;
      }

      session.queue.push(track);
      const position = session.queue.length + (session.current ? 1 : 0);
      await message.reply(`✅ נוסף לתור: ${musicTrackLabel(track)}\n📍 מיקום בתור: **${position}**`).catch(() => null);

      if (!session.current && !session.processing) void playNextMusic(session);
    } catch (error) {
      console.error("❌ שגיאה בחיפוש Jamendo:", error);
      await message.reply(`❌ ${error.message || "לא הצלחתי לחפש מוזיקה כרגע."}`).catch(() => null);
    }
    return true;
  }

  if (!session) {
    await message.reply("🎵 אין כרגע מוזיקה שמתנגנת בחדר שלך.").catch(() => null);
    return true;
  }

  session.textChannel = message.channel;

  if (command === "skip") {
    if (!session.current) {
      await message.reply("⏭️ אין שיר פעיל שאפשר לדלג עליו.").catch(() => null);
      return true;
    }
    session.player.stop(true);
    await message.reply("⏭️ דילגתי לשיר הבא.").catch(() => null);
    return true;
  }

  if (command === "stop") {
    await destroyMusicSession(session);
    await message.reply("⏹️ עצרתי את המוזיקה ויצאתי מהחדר הקולי.").catch(() => null);
    return true;
  }

  if (command === "queue") {
    const lines = [];
    if (session.current) lines.push(`🎶 **מתנגן עכשיו:** ${musicTrackLabel(session.current)}`);
    if (session.queue.length) {
      lines.push("", "**הבאים בתור:**");
      session.queue.slice(0, 10).forEach((track, index) => {
        lines.push(`${index + 1}. ${musicTrackLabel(track)}`);
      });
    }
    if (!lines.length) lines.push("התור ריק כרגע.");

    await message.reply({
      embeds: [makeEmbed("🎵 תור המוזיקה", lines.join("\n"), message.guild)]
    }).catch(() => null);
    return true;
  }

  return true;
}

async function setupMusic(interaction) {
  const channel = interaction.options.getChannel("channel");
  if (!channel || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) {
    return replyPrivate(interaction, "❌ יש לבחור חדר טקסט רגיל.");
  }

  const config = getConfig(interaction.guild.id);
  config.musicCommandChannel = channel.id;
  saveData();

  return replyPrivate(
    interaction,
    `✅ חדר פקודות המוזיקה הוגדר: ${channel}\n\nפקודות זמינות: \`!y שם שיר\`, \`!skip\`, \`!stop\`, \`!queue\`.`
  );
}

async function stopMusicForVoiceRoom(channelId) {
  const session = musicSessions.get(channelId);
  if (session) await destroyMusicSession(session);
}

// =====================================================
// SETUP OPTIONS
// =====================================================

const configOptions = [
  {
    label: "חדר ברוכים הבאים",
    value: "welcomeChannel",
    kind: "channel"
  },
  {
    label: "חדר לוגים",
    value: "logChannel",
    kind: "channel"
  },
  {
    label: "חדר בקשות קיק ובאן להנהלה",
    value: "moderationRequestChannel",
    kind: "channel"
  },
  {
    label: "חדר עדכוני צוות (קידומים והורדות)",
    value: "staffUpdatesChannel",
    kind: "channel"
  },
  {
    label: "קטגוריית טיקטים",
    value: "ticketCategory",
    kind: "category"
  },
  {
    label: "חדר פאנל טיקטים",
    value: "ticketPanelChannel",
    kind: "channel"
  },
  {
    label: "חדר פאנל אימות",
    value: "verifyChannel",
    kind: "channel"
  },
  {
    label: "תפקיד חבר מאומת",
    value: "memberRole",
    kind: "role"
  },
  {
    label: "תפקיד צוות",
    value: "staffRole",
    kind: "role"
  },
  {
    label: "חדר אבטחה",
    value: "securityChannel",
    kind: "channel"
  },
  {
    label: "חדר בוסטים",
    value: "boostChannel",
    kind: "channel"
  },
  {
    label: "חדר דירוגים",
    value: "ratingChannel",
    kind: "channel"
  }
];

// =====================================================
// ECONOMY, ROLE SHOP AND MINI GAMES
// =====================================================

const economyLocks = new Set();
const rpsGames = new Map();
const blackjackGames = new Map();
const wheelRewards = [
  { label: "50 מטבעות", amount: 50, weight: 35 },
  { label: "100 מטבעות", amount: 100, weight: 25 },
  { label: "250 מטבעות", amount: 250, weight: 15 },
  { label: "500 מטבעות", amount: 500, weight: 5 },
  { label: "לא זכית הפעם", amount: 0, weight: 20 }
];

function getWallet(guildId, userId) {
  db.economy[guildId] ||= {};
  db.economy[guildId][userId] ||= { balance: 0 };
  return db.economy[guildId][userId];
}
function moneyFormat(amount) { return `${Math.max(0, Math.floor(amount)).toLocaleString("he-IL")} 🪙`; }
function weightedWheelReward() {
  const total = wheelRewards.reduce((sum, item) => sum + item.weight, 0);
  let roll = Math.random() * total;
  for (const item of wheelRewards) { roll -= item.weight; if (roll < 0) return item; }
  return wheelRewards[0];
}
async function handleEconomyMessage(message) {
  const content = message.content.trim();
  const [rawCommand, ...args] = content.split(/\s+/);
  const command = rawCommand.toLowerCase();
  if (!["!balance", "!money", "!top", "!shop", "!buy", "!rps", "!blackjack", "!daily"].includes(command)) return false;
  const wallet = getWallet(message.guild.id, message.author.id);
  if (command === "!balance" || command === "!money") {
    await message.reply({ embeds: [makeEmbed("💰 הארנק שלך", `היתרה של ${message.author}: **${moneyFormat(wallet.balance)}**`, message.guild)] });
    return true;
  }
  if (command === "!top") {
    const rows = Object.entries(db.economy[message.guild.id] || {}).sort((a,b) => b[1].balance-a[1].balance).slice(0,10);
    const lines = await Promise.all(rows.map(async ([id, data], i) => {
      const user = await client.users.fetch(id).catch(() => null);
      return `**${i+1}.** ${user ? user.username : `משתמש ${id}`} — ${moneyFormat(data.balance)}`;
    }));
    await message.reply({ embeds: [makeEmbed("🏆 טבלת העשירים", lines.join("\n") || "עדיין אין נתונים.", message.guild)] });
    return true;
  }
  if (command === "!shop") {
    const shop = db.roleShop[message.guild.id] || {};
    const entries = Object.entries(shop);
    const embed = makeEmbed("🛒 חנות הרולים", entries.length ? entries.map(([id, item]) => `**${item.name}** — ${moneyFormat(item.price)}\nרכישה: \`!buy ${id}\``).join("\n\n") : "החנות עדיין ריקה. צוות השרת יכול להוסיף רולים.", message.guild);
    await message.reply({ embeds: [embed] });
    return true;
  }
  if (command === "!buy") {
    const roleId = args[0];
    const item = db.roleShop[message.guild.id]?.[roleId];
    if (!item) { await message.reply("❌ הרול לא נמצא בחנות. השתמשו ב־`!shop`."); return true; }
    const lock = `${message.guild.id}:${message.author.id}`;
    if (economyLocks.has(lock)) { await message.reply("⏳ הבקשה הקודמת עדיין מתבצעת."); return true; }
    economyLocks.add(lock);
    try {
      const member = await message.guild.members.fetch(message.author.id);
      const role = await message.guild.roles.fetch(roleId).catch(() => null);
      if (!role || role.managed || role.position >= message.guild.members.me.roles.highest.position) { await message.reply("❌ לא ניתן להעניק את הרול הזה. פנו לצוות."); return true; }
      if (member.roles.cache.has(roleId)) { await message.reply("ℹ️ כבר יש לך את הרול הזה."); return true; }
      if (wallet.balance < item.price) { await message.reply(`❌ אין לך מספיק מטבעות. המחיר: **${moneyFormat(item.price)}** | היתרה: **${moneyFormat(wallet.balance)}**`); return true; }
      await member.roles.add(role, "רכישה בחנות הרולים עם מטבעות");
      wallet.balance -= item.price; saveData();
      await message.reply({ embeds: [makeEmbed("✅ הרכישה הצליחה!", `קיבלת את ${role}.\nשולם: **${moneyFormat(item.price)}**\nיתרה חדשה: **${moneyFormat(wallet.balance)}**`, message.guild)] });
    } finally { economyLocks.delete(lock); }
    return true;
  }
  if (command === "!daily") {
    await message.reply("🎡 כדי להשתתף בגלגל המזל, חפשו את פאנל גלגל המזל שהצוות פרסם ולחצו על הכפתור.");
    return true;
  }
  if (command === "!rps") {
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`rps|${message.author.id}|rock`).setLabel("אבן").setEmoji("🪨").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`rps|${message.author.id}|paper`).setLabel("נייר").setEmoji("📄").setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`rps|${message.author.id}|scissors`).setLabel("מספריים").setEmoji("✂️").setStyle(ButtonStyle.Secondary)
    );
    const sent = await message.reply({ embeds: [makeEmbed("✊ אבן, נייר ומספריים", "בחרו מהלך נגד הבוט: ניצחון מזכה ב־50 מטבעות ותיקו ב־10. בהפסד לא יורדים מטבעות.", message.guild)], components: [row] });
    rpsGames.set(sent.id, { userId: message.author.id, createdAt: Date.now() });
    return true;
  }
  if (command === "!blackjack") {
    const deck = [];
    for (const suit of ["♠️","♥️","♦️","♣️"]) for (const rank of ["A","2","3","4","5","6","7","8","9","10","J","Q","K"]) deck.push({rank,suit,value: rank === "A" ? 11 : ["J","Q","K"].includes(rank) ? 10 : Number(rank)});
    for (let i=deck.length-1;i>0;i--) { const j=Math.floor(Math.random()*(i+1)); [deck[i],deck[j]]=[deck[j],deck[i]]; }
    const game = { userId: message.author.id, deck, player: [deck.pop(),deck.pop()], dealer: [deck.pop(),deck.pop()], done: false };
    const id = message.id;
    blackjackGames.set(id, game);
    const row = new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`bj|${id}|hit`).setLabel("Hit — קלף נוסף").setStyle(ButtonStyle.Success), new ButtonBuilder().setCustomId(`bj|${id}|stand`).setLabel("Stand — עצור").setStyle(ButtonStyle.Secondary));
    await message.reply({ embeds: [blackjackEmbed(game, message.guild, false)], components: [row] });
    return true;
  }
  return false;
}
function blackjackTotal(cards) {
  let total=cards.reduce((sum,c)=>sum+c.value,0), aces=cards.filter(c=>c.rank==="A").length;
  while(total>21 && aces>0){total-=10;aces--;}
  return total;
}
function cardsText(cards) { return cards.map(c=>`${c.rank}${c.suit}`).join("  "); }
function blackjackEmbed(game, guild, revealDealer) {
  const dealer = revealDealer ? cardsText(game.dealer) : `${game.dealer[0].rank}${game.dealer[0].suit}  🂠`;
  const description = `**הקלפים שלך:** ${cardsText(game.player)}\n**הסכום שלך:** ${blackjackTotal(game.player)}\n\n**קלפי הדילר:** ${dealer}${revealDealer ? `\n**סכום הדילר:** ${blackjackTotal(game.dealer)}` : ""}\n\nמשחק בידור ללא הימור: ניצחון מזכה ב־100 מטבעות, תיקו ב־25, ובהפסד לא יורדים מטבעות.`;
  return makeEmbed("🃏 בלאק ג'ק", description, guild);
}
async function handleEconomyInteraction(interaction) {
  const id = interaction.customId;
  if (id.startsWith("wheel_spin")) {
    const guildId=interaction.guild.id, userId=interaction.user.id;
    db.wheel[guildId] ||= {};
    const last=db.wheel[guildId][userId] || 0;
    const remaining=86400000-(Date.now()-last);
    if (remaining>0) return replyPrivate(interaction, `⏳ כבר סובבת היום. אפשר לנסות שוב בעוד **${Math.ceil(remaining/3600000)} שעות**.`);
    db.wheel[guildId][userId]=Date.now();
    const prize=weightedWheelReward();
    const wallet=getWallet(interaction.guild.id,interaction.user.id); wallet.balance+=prize.amount; saveData();
    await interaction.update({ embeds:[makeEmbed("🎡 גלגל המזל", `🎉 ${interaction.user} סובב את הגלגל!\n\n**התוצאה: ${prize.label}**\nהיתרה שלך: **${moneyFormat(wallet.balance)}**\n\nאפשר לסובב שוב בעוד 24 שעות.`, interaction.guild)], components: interaction.message.components });
    return;
  }
  if (id.startsWith("rps|")) {
    const [,owner,choice]=id.split("|");
    if(interaction.user.id!==owner) return replyPrivate(interaction,"❌ המשחק הזה שייך למשתמש שפתח אותו.");
    const options=["rock","paper","scissors"], bot=options[Math.floor(Math.random()*3)];
    const names={rock:"🪨 אבן",paper:"📄 נייר",scissors:"✂️ מספריים"};
    const won=(choice==="rock"&&bot==="scissors")||(choice==="paper"&&bot==="rock")||(choice==="scissors"&&bot==="paper");
    const tied=choice===bot;
    const result=tied?"🤝 תיקו!":won?"🏆 ניצחת!":"🤖 הבוט ניצח!";
    const wallet=getWallet(interaction.guild.id,interaction.user.id);
    const reward=won?50:tied?10:0;
    wallet.balance+=reward; saveData();
    const moneyLine=reward?`\n💰 קיבלת **${moneyFormat(reward)}** מטבעות!`:`\nלא קיבלת מטבעות בסיבוב הזה; היתרה שלך לא השתנתה.`;
    await interaction.update({embeds:[makeEmbed("✊ תוצאת המשחק",`הבחירה שלך: **${names[choice]}**\nהבחירה של הבוט: **${names[bot]}**\n\n${result}${moneyLine}\nיתרה: **${moneyFormat(wallet.balance)}**`,interaction.guild)],components:[]});
    return;
  }
  if (id.startsWith("bj|")) {
    const [,gameId,action]=id.split("|"); const game=blackjackGames.get(gameId);
    if(!game || game.done) return replyPrivate(interaction,"❌ המשחק כבר הסתיים או לא נמצא.");
    if(interaction.user.id!==game.userId) return replyPrivate(interaction,"❌ המשחק הזה שייך למשתמש שפתח אותו.");
    if(action==="hit") { game.player.push(game.deck.pop()); if(blackjackTotal(game.player)>21) game.done=true; }
    if(action==="stand") { while(blackjackTotal(game.dealer)<17) game.dealer.push(game.deck.pop()); game.done=true; }
    if(game.done) {
      const p=blackjackTotal(game.player), d=blackjackTotal(game.dealer);
      const won=p<=21&&(d>21||p>d);
      const tied=p<=21&&p===d;
      const result=p>21?"💥 עברת 21 — הדילר ניצח.":won?"🏆 ניצחת!":tied?"🤝 תיקו!":"🤖 הדילר ניצח.";
      const wallet=getWallet(interaction.guild.id,interaction.user.id);
      const reward=won?100:tied?25:0;
      wallet.balance+=reward; saveData();
      const moneyLine=reward?`\n\n💰 קיבלת **${moneyFormat(reward)}** מטבעות!`:`\n\nלא קיבלת מטבעות בסיבוב הזה; היתרה שלך לא השתנתה.`;
      blackjackGames.delete(gameId);
      const finalEmbed=blackjackEmbed(game,interaction.guild,true).setDescription(`${blackjackEmbed(game,interaction.guild,true).data.description}\n\n**${result}**${moneyLine}\nיתרה: **${moneyFormat(wallet.balance)}**`);
      await interaction.update({embeds:[finalEmbed],components:[]});
    } else await interaction.update({embeds:[blackjackEmbed(game,interaction.guild,false)],components:interaction.message.components});
  }
}


// =====================================================
// STAFF MODERATION PANEL + EXTRA MINI GAMES
// =====================================================
const numberGames = new Map();
const memoryGames = new Map();
const reactionGames = new Map();
const tttGames = new Map();
const mathGames = new Map();
const wordGames = new Map();
const triviaQuestions = [
  {q:"כמה שחקנים יש בקבוצת כדורגל על המגרש בתחילת משחק?",a:["9","10","11","12"],correct:2},
  {q:"איזו מדינה זכתה במונדיאל 2022?",a:["צרפת","ארגנטינה","ברזיל","גרמניה"],correct:1},
  {q:"כמה דקות נמשך משחק כדורגל רגיל ללא תוספת זמן?",a:["80","90","100","120"],correct:1}
];
const footballPlayers = ["ליאו מסי","כריסטיאנו רונאלדו","קיליאן אמבפה","ארלינג הולאנד","מוחמד סלאח"];
function staffPanelRow() {
  return new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder().setCustomId("staffmod|action").setPlaceholder("בחרו פעולת ניהול")
      .addOptions(
        {label:"קיק",value:"kick",emoji:"👢"},
        {label:"אזהרה",value:"warn",emoji:"⚠️"},
        {label:"שינוי שם",value:"nick",emoji:"✏️"},
        {label:"באן",value:"ban",emoji:"🔨"},
        {label:"טיימאאוט",value:"timeout",emoji:"🔇"}
      )
  );
}
async function sendModLog(guild, title, actor, target, reason, extra="") {
  const cfg=getConfig(guild.id);
  const channel=cfg.logChannel ? guild.channels.cache.get(cfg.logChannel) : null;
  if (!channel) return;
  const embed=makeEmbed(title,
    `**מבצע:** ${actor.tag} (${actor.id})\n**משתמש:** ${target.tag} (${target.id})\n**סיבה:** ${reason || "לא צוינה"}${extra ? `\n${extra}` : ""}\n**זמן:** <t:${Math.floor(Date.now()/1000)}:F>`, guild);
  await channel.send({embeds:[embed]}).catch(()=>null);
}
async function handleStaffModSelect(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ModerateMembers) &&
      !interaction.memberPermissions?.has(PermissionFlagsBits.KickMembers) &&
      !interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) {
    return replyPrivate(interaction,"❌ אין לך הרשאה להשתמש בפאנל הניהול.");
  }
  const action=interaction.values[0];
  const modal=new ModalBuilder().setCustomId(`staffmodmodal|${action}`).setTitle("פעולת ניהול");
  modal.addComponents(
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("target").setLabel("מזהה המשתמש").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(25)),
    new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("reason").setLabel("סיבה").setStyle(TextInputStyle.Paragraph).setRequired(false).setMaxLength(400)),
    ...(action==="nick" ? [new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("nickname").setLabel("שם חדש").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(32))] : []),
    ...(action==="timeout" ? [new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("minutes").setLabel("משך בדקות (1–40320)").setStyle(TextInputStyle.Short).setRequired(true).setMaxLength(5))] : [])
  );
  await interaction.showModal(modal);
}
async function handleStaffModModal(interaction) {
  const action=interaction.customId.split("|")[1];
  const targetId=interaction.fields.getTextInputValue("target").trim();
  const reason=interaction.fields.getTextInputValue("reason") || "לא צוינה סיבה";
  if (!/^\d{17,20}$/.test(targetId)) return replyPrivate(interaction,"❌ מזהה משתמש לא תקין.");
  const member=await interaction.guild.members.fetch(targetId).catch(()=>null);
  const user=member?.user || await client.users.fetch(targetId).catch(()=>null);
  if (!user) return replyPrivate(interaction,"❌ המשתמש לא נמצא.");
  if (targetId===interaction.user.id) return replyPrivate(interaction,"❌ אי אפשר לבצע פעולה על עצמך.");
  if (action === "kick" || action === "ban") {
    const config = getConfig(interaction.guild.id);
    const requestChannel = config.moderationRequestChannel
      ? await interaction.guild.channels.fetch(config.moderationRequestChannel).catch(() => null)
      : null;
    if (!requestChannel || !requestChannel.isTextBased()) {
      return replyPrivate(interaction, "❌ חדר בקשות קיק ובאן לא הוגדר. מנהל צריך לבחור אותו דרך /setup.");
    }
    const requestId = `${Date.now()}${Math.floor(Math.random()*1000)}`;
    db.modRequests[requestId] = { guildId: interaction.guild.id, action, targetId, actorId: interaction.user.id, reason, status: "pending", createdAt: Date.now() };
    saveData();
    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`modreq|approve|${requestId}`).setLabel("אישור וביצוע").setEmoji("✅").setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId(`modreq|deny|${requestId}`).setLabel("דחיית בקשה").setEmoji("❌").setStyle(ButtonStyle.Danger)
    );
    await requestChannel.send({ embeds: [makeEmbed(`📩 בקשת ${action === "kick" ? "קיק" : "באן"}`,
      `**מבקש:** <@${interaction.user.id}>\n**משתמש:** <@${targetId}> (\`${targetId}\`)\n**סיבה:** ${reason}\n**סטטוס:** ממתין לאישור הנהלה`, interaction.guild)], components: [row] });
    return replyPrivate(interaction, `📨 בקשת ${action === "kick" ? "קיק" : "באן"} נשלחה להנהלה. הפעולה תתבצע רק לאחר אישור.`);
  }
  try {
    if (action==="kick") {
      if (!member?.kickable) return replyPrivate(interaction,"❌ הבוט לא יכול להעיף את המשתמש הזה.");
      await member.kick(reason);
    } else if (action==="ban") {
      if (!member?.bannable) return replyPrivate(interaction,"❌ הבוט לא יכול להרחיק את המשתמש הזה.");
      await interaction.guild.members.ban(targetId,{reason});
    } else if (action==="warn") {
      await user.send(`⚠️ קיבלת אזהרה בשרת ${interaction.guild.name}.\nסיבה: ${reason}`).catch(()=>null);
    } else if (action==="nick") {
      if (!member?.moderatable) return replyPrivate(interaction,"❌ אין לבוט הרשאה לשנות את שם המשתמש.");
      await member.setNickname(interaction.fields.getTextInputValue("nickname"),reason);
    } else if (action==="timeout") {
      const minutes=Number(interaction.fields.getTextInputValue("minutes"));
      if (!Number.isInteger(minutes)||minutes<1||minutes>40320) return replyPrivate(interaction,"❌ יש להזין 1 עד 40320 דקות.");
      if (!member?.moderatable) return replyPrivate(interaction,"❌ אין לבוט הרשאה לבצע טיימאאוט.");
      await member.timeout(minutes*60000,reason);
    }
    await sendModLog(interaction.guild,`🛡️ פעולת צוות: ${action}`,interaction.user,user,reason,
      action==="timeout" ? `משך: ${interaction.fields.getTextInputValue("minutes")} דקות` : "");
    return replyPrivate(interaction,"✅ הפעולה בוצעה ונשלחה ללוגים.");
  } catch(e) {
    console.error("Staff moderation error:",e);
    return replyPrivate(interaction,"❌ הפעולה נכשלה. בדקו הרשאות והיררכיית רולים.");
  }
}
async function handleExtraGameMessage(message) {
  const [cmd,arg]=message.content.trim().split(/\s+/);
  if (cmd === "!games") {
    return message.reply({ embeds: [makeEmbed("🎮 משחקי השרת", "**משחקים קיימים:**\n`!rps` — אבן, נייר ומספריים\n`!blackjack` — בלאק ג׳ק בידורי\n`!trivia` — טריוויה\n`!guessplayer` — נחשו את שחקן הכדורגל\n`!number-start` — ניחוש מספר (לצוות)\n\n**5 משחקים נוספים:**\n`!memory` — משחק זיכרון\n`!reaction` — אתגר מהירות\n`!math` — אתגר חשבון\n`!word` — ערבול מילים\n`!ttt @חבר` — איקס עיגול נגד חבר\n\nהמשחקים החדשים הם אתגרי מיומנות ללא הימור או הפסד מטבעות. אפשר להרוויח מטבעות על הצלחה.", message.guild)] });
  }
  if (cmd === "!memory") {
    const symbols = ["🍕", "⚽", "🎮", "⭐"];
    const cards = [...symbols, ...symbols].sort(() => Math.random() - 0.5);
    const gameId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2,6)}`;
    const game = { owner: message.author.id, cards, opened: [], matched: [], busy: false, done: false, gameId };
    memoryGames.set(gameId, game);
    const rows = [0,1].map(r => new ActionRowBuilder().addComponents(cards.slice(r*4,r*4+4).map((_,j) => new ButtonBuilder().setCustomId(`memory|${gameId}|${r*4+j}`).setLabel("❔").setStyle(ButtonStyle.Secondary))));
    const sent = await message.reply({ embeds: [makeEmbed("🧠 משחק זיכרון", ` ${message.author} افتح البطاقات واعثر على الأزواج الأربعة! كل زوج صحيح يعطيك 20 عملة، وإكمال اللوحة يعطي مكافأة إضافية 40 عملة.`, message.guild)], components: rows });
    game.messageId = sent.id;
    return true;
  }
  if (cmd === "!reaction") {
    const sent = await message.reply({ embeds: [makeEmbed("⚡ تحدي سرعة الاستجابة", "استعد... سيظهر زر خلال لحظة. اضغط عليه بأسرع ما يمكن!", message.guild)] });
    const game = { owner: message.author.id, started: 0, ready: false, done: false };
    reactionGames.set(sent.id, game);
    const delay = 1800 + Math.floor(Math.random() * 3200);
    setTimeout(async () => {
      if (game.done) return;
      game.ready = true; game.started = Date.now();
      await sent.edit({ embeds: [makeEmbed("⚡ עכשיו!", "לחץ על הכפתור מהר ככל האפשר!", message.guild)], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId(`reaction|${sent.id}`).setLabel("לחצתי! ⚡").setStyle(ButtonStyle.Success))] }).catch(() => reactionGames.delete(sent.id));
    }, delay);
    setTimeout(() => { if (!game.done) { game.done = true; reactionGames.delete(sent.id); sent.edit({ embeds: [makeEmbed("⌛ הזמן נגמר", "לא נלחץ הכפתור בזמן. אפשר לנסות שוב עם `!reaction`.", message.guild)], components: [] }).catch(() => {}); } }, delay + 12000);
    return true;
  }
  if (cmd === "!math") {
    const a = 3 + Math.floor(Math.random()*17), b = 2 + Math.floor(Math.random()*18);
    const op = Math.random() < 0.5 ? "+" : "×";
    const answer = op === "+" ? a+b : a*b;
    mathGames.set(message.channel.id, { answer, expires: Date.now()+60000, guildId: message.guild.id });
    await message.reply({ embeds: [makeEmbed("🔢 אתגר חשבון", `פתרו ראשונים: **${a} ${op} ${b} = ?**\nכתבו את התשובה בצ׳אט. הראשון שיצליח בתוך 60 שניות יזכה ב־40 מטבעות.`, message.guild)] });
    return true;
  }
  if (cmd === "!word") {
    const words = ["מחשב", "כדורגל", "דיסקורד", "משחקים", "מטבעות", "חברים"];
    const answer = words[Math.floor(Math.random()*words.length)];
    let scrambled = answer.split("").sort(() => Math.random()-0.5).join("");
    if (scrambled === answer) scrambled = answer.split("").reverse().join("");
    wordGames.set(message.channel.id, { answer, expires: Date.now()+90000, guildId: message.guild.id });
    await message.reply({ embeds: [makeEmbed("🔤 ערבול מילים", `סדרו את האותיות למילה הגיונית:\n\n# ${scrambled}\n\nהראשון שיכתוב את המילה הנכונה בתוך 90 שניות יזכה ב־50 מטבעות.`, message.guild)] });
    return true;
  }
  if (cmd === "!ttt") {
    const opponent = message.mentions.users.first();
    if (!opponent || opponent.bot || opponent.id === message.author.id) { await message.reply("❌ שימוש: `!ttt @חבר` — צריך לתייג חבר אחד שאינו בוט או אתה."); return true; }
    const gameId = `${Date.now().toString(36)}${Math.random().toString(36).slice(2,6)}`;
    const game = { players: [message.author.id, opponent.id], board: Array(9).fill(null), turn: 0, done: false, gameId };
    tttGames.set(gameId, game);
    const rows = [0,1,2].map(r => new ActionRowBuilder().addComponents([0,1,2].map(c => new ButtonBuilder().setCustomId(`ttt|${gameId}|${r*3+c}`).setLabel("·").setStyle(ButtonStyle.Secondary))));
    await message.reply({ embeds: [makeEmbed("❌ איקס עיגול", `${message.author} — ❌\n${opponent} — ⭕\nתור של ${message.author}`, message.guild)], components: rows });
    return true;
  }
  if (cmd==="!number-start") {
    if (!message.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      await message.reply("❌ רק צוות יכול להפעיל משחק מספרים."); return true;
    }
    const secret=Math.floor(Math.random()*100)+1;
    numberGames.set(message.channel.id,{secret,expires:Date.now()+300000,channelId:message.channel.id});
    await message.channel.send({embeds:[makeEmbed("🔢 משחק ניחוש המספר","המשחק התחיל! נחשו מספר בין **1 ל־100**. כתבו מספר בצ'אט. תקבלו רמז אם המספר גבוה או נמוך מדי. הראשון שינחש נכון יזכה ב־**100 מטבעות**. המשחק יסתיים אחרי 5 דקות.",message.guild)]});
    return true;
  }
  if (mathGames.has(message.channel.id) && /^\d+$/.test(message.content.trim())) {
    const game = mathGames.get(message.channel.id);
    if (Date.now() > game.expires) { mathGames.delete(message.channel.id); return false; }
    if (Number(message.content.trim()) === game.answer) {
      mathGames.delete(message.channel.id);
      const wallet = getWallet(message.guild.id, message.author.id); wallet.balance += 40; saveData();
      await message.reply(`🏆 נכון, ${message.author}! קיבלת 40 מטבעות. היתרה שלך: **${moneyFormat(wallet.balance)}**`);
      return true;
    }
  }
  if (wordGames.has(message.channel.id)) {
    const game = wordGames.get(message.channel.id);
    if (Date.now() > game.expires) { wordGames.delete(message.channel.id); return false; }
    if (message.content.trim().replace(/\s/g, "") === game.answer) {
      wordGames.delete(message.channel.id);
      const wallet = getWallet(message.guild.id, message.author.id); wallet.balance += 50; saveData();
      await message.reply(`🏆 כל הכבוד, ${message.author}! פתרת נכון וקיבלת 50 מטבעות. היתרה שלך: **${moneyFormat(wallet.balance)}**`);
      return true;
    }
  }
  if (/^\d+$/.test(message.content.trim()) && numberGames.has(message.channel.id)) {
    const game=numberGames.get(message.channel.id);
    if (Date.now()>game.expires) {numberGames.delete(message.channel.id); await message.channel.send("⌛ המשחק הסתיים."); return false;}
    const guess=Number(message.content.trim());
    if (guess<1||guess>100) return false;
    if (guess<game.secret) await message.reply("⬆️ המספר שלי גבוה יותר!");
    else if (guess>game.secret) await message.reply("⬇️ המספר שלי נמוך יותר!");
    else {
      numberGames.delete(message.channel.id);
      const wallet=getWallet(message.guild.id,message.author.id); wallet.balance+=100; saveData();
      await message.channel.send({embeds:[makeEmbed("🏆 יש לנו מנצח!",`${message.author} ניחש נכון את המספר **${game.secret}** וזכה ב־**100 מטבעות**!\nיתרה חדשה: **${moneyFormat(wallet.balance)}**`,message.guild)]});
    }
    return true;
  }
  if (cmd==="!trivia") {
    const q=triviaQuestions[Math.floor(Math.random()*triviaQuestions.length)];
    const row=new ActionRowBuilder().addComponents(q.a.map((a,i)=>new ButtonBuilder().setCustomId(`trivia|${message.author.id}|${i}|${q.correct}`).setLabel(a).setStyle(ButtonStyle.Secondary)));
    await message.reply({embeds:[makeEmbed("🧠 טריוויה",q.q,message.guild)],components:[row]}); return true;
  }
  if (cmd==="!guessplayer") {
    const player=footballPlayers[Math.floor(Math.random()*footballPlayers.length)];
    const hints={"ליאו מסי":"זכה במונדיאל עם ארגנטינה","כריסטיאנו רונאלדו":"שיחק בריאל מדריד ובמנצ'סטר יונייטד","קיליאן אמבפה":"זכה במונדיאל עם צרפת","ארלינג הולאנד":"חלוץ מנורווגיה","מוחמד סלאח":"כוכב מצרי ששיחק בליברפול"};
    const row=new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId(`playerguess|${message.author.id}|${player}`).setPlaceholder("בחרו שחקן").addOptions(footballPlayers.map(p=>({label:p,value:p}))));
    await message.reply({embeds:[makeEmbed("⚽ נחשו את שחקן הכדורגל",`רמז: **${hints[player]}**\nבחירה נכונה מזכה ב־75 מטבעות.`,message.guild)],components:[row]}); return true;
  }
  return false;
}

// =====================================================
// SLASH COMMANDS
// =====================================================

const commands = [
  new SlashCommandBuilder().setName("staff-panel").setDescription("פרסום פאנל ניהול לצוות").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder()
    .setName("staff-rank")
    .setDescription("קידום או הורדה בדרגת חבר צוות")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addStringOption(o => o.setName("action").setDescription("סוג שינוי הדרגה").setRequired(true).addChoices(
      { name: "קידום", value: "promotion" },
      { name: "הורדה בדרגה", value: "demotion" }
    ))
    .addUserOption(o => o.setName("member").setDescription("חבר הצוות").setRequired(true))
    .addRoleOption(o => o.setName("old_role").setDescription("הרול הנוכחי שלו").setRequired(true))
    .addRoleOption(o => o.setName("new_role").setDescription("הרול החדש שלו").setRequired(true))
    .addStringOption(o => o.setName("tip").setDescription("טיפ או הודעה אישית (לא חובה)").setRequired(false).setMaxLength(500)),
  new SlashCommandBuilder()
    .setName("setup")
    .setDescription("פתיחת תפריט הגדרות הבוט")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("setup-voice-rooms")
    .setDescription("הגדרת חדר הכניסה לחדרים זמניים")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addChannelOption(option =>
      option
        .setName("channel")
        .setDescription("בחרו את חדר הכניסה הקולי")
        .setRequired(true)
        .addChannelTypes(ChannelType.GuildVoice)
    ),

  new SlashCommandBuilder()
    .setName("setup-music")
    .setDescription("הגדרת חדר פקודות המוזיקה")
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option =>
      option
        .setName("channel")
        .setDescription("בחרו את חדר הטקסט לפקודות מוזיקה")
        .setRequired(true)
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    ),

  new SlashCommandBuilder()
    .setName("panel-voice-rooms")
    .setDescription("פרסום או עדכון פאנל החדרים הקוליים")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("panel-tickets")
    .setDescription("יצירת או עדכון פאנל הטיקטים")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("panel-verification")
    .setDescription("יצירת או עדכון פאנל האימות")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("panel-roles")
    .setDescription("יצירת או עדכון פאנל בחירת רולים")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addRoleOption(option =>
      option
        .setName("role1")
        .setDescription("הרול הראשון")
        .setRequired(true)
    )
    .addRoleOption(option =>
      option
        .setName("role2")
        .setDescription("הרול השני")
        .setRequired(false)
    )
    .addRoleOption(option =>
      option
        .setName("role3")
        .setDescription("הרול השלישי")
        .setRequired(false)
    )
    .addRoleOption(option =>
      option
        .setName("role4")
        .setDescription("הרול הרביעי")
        .setRequired(false)
    )
    .addRoleOption(option =>
      option
        .setName("role5")
        .setDescription("הרול החמישי")
        .setRequired(false)
    ),

  new SlashCommandBuilder()
    .setName("say")
    .setDescription("שליחת הודעה בשם הבוט")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addChannelOption(option =>
      option
        .setName("channel")
        .setDescription("חדר היעד")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("message")
        .setDescription("תוכן ההודעה")
        .setRequired(true)
        .setMaxLength(2000)
    ),

  new SlashCommandBuilder()
    .setName("embed")
    .setDescription("שליחת הודעה מעוצבת כתומה")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addChannelOption(option =>
      option
        .setName("channel")
        .setDescription("חדר היעד")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("title")
        .setDescription("כותרת")
        .setRequired(true)
        .setMaxLength(256)
    )
    .addStringOption(option =>
      option
        .setName("message")
        .setDescription("תוכן ההודעה")
        .setRequired(true)
        .setMaxLength(4000)
    ),

  new SlashCommandBuilder()
    .setName("clear")
    .setDescription("ניקוי הודעות בחדר")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageMessages
    )
    .addIntegerOption(option =>
      option
        .setName("amount")
        .setDescription("מספר ההודעות למחיקה (1–100)")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100)
    ),

  new SlashCommandBuilder()
    .setName("giveaway")
    .setDescription("יצירת הגרלה")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )
    .addStringOption(option =>
      option
        .setName("prize")
        .setDescription("הפרס")
        .setRequired(true)
        .setMaxLength(200)
    )
    .addIntegerOption(option =>
      option
        .setName("minutes")
        .setDescription("משך בדקות")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(10080)
    )
    .addIntegerOption(option =>
      option
        .setName("winners")
        .setDescription("מספר זוכים")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(20)
    ),

  new SlashCommandBuilder()
    .setName("giveaway-reroll")
    .setDescription("בחירת זוכה חדש להגרלה שהסתיימה")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )
    .addStringOption(option =>
      option
        .setName("message_id")
        .setDescription("מזהה הודעת ההגרלה המקורית")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("user-info")
    .setDescription("בדיקת מידע על משתמש וההזמנות שלו")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )
    .addUserOption(option =>
      option
        .setName("user")
        .setDescription("המשתמש שרוצים לבדוק")
        .setRequired(true)
    ),

  new SlashCommandBuilder()
    .setName("drop")
    .setDescription("יצירת דרופ")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )
    .addStringOption(option =>
      option
        .setName("prize")
        .setDescription("הפרס בדרופ")
        .setRequired(true)
        .setMaxLength(200)
    ),

  new SlashCommandBuilder()
    .setName("ticket-stats")
    .setDescription("צפייה בנתוני דירוגי השירות")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    ),
  new SlashCommandBuilder().setName("add-money").setDescription("הוספת מטבעות למשתמש").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addUserOption(o=>o.setName("user").setDescription("משתמש").setRequired(true)).addIntegerOption(o=>o.setName("amount").setDescription("כמות מטבעות").setMinValue(1).setMaxValue(1000000).setRequired(true)),
  new SlashCommandBuilder().setName("remove-money").setDescription("הורדת מטבעות ממשתמש").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addUserOption(o=>o.setName("user").setDescription("משתמש").setRequired(true)).addIntegerOption(o=>o.setName("amount").setDescription("כמות מטבעות").setMinValue(1).setMaxValue(1000000).setRequired(true)),
  new SlashCommandBuilder().setName("reset-money").setDescription("איפוס מטבעות למשתמש").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addUserOption(o=>o.setName("user").setDescription("משתמש").setRequired(true)),
  new SlashCommandBuilder().setName("daily-panel").setDescription("פרסום פאנל גלגל המזל היומי").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("shop-add-role").setDescription("הוספת רול לחנות המטבעות").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addRoleOption(o=>o.setName("role").setDescription("הרול למכירה").setRequired(true)).addIntegerOption(o=>o.setName("price").setDescription("מחיר במטבעות").setMinValue(1).setMaxValue(1000000).setRequired(true)),
  new SlashCommandBuilder().setName("shop-remove-role").setDescription("הסרת רול מחנות המטבעות").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addRoleOption(o=>o.setName("role").setDescription("הרול להסרה").setRequired(true)),
  new SlashCommandBuilder().setName("shop-set-price").setDescription("שינוי מחיר רול בחנות").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addRoleOption(o=>o.setName("role").setDescription("הרול").setRequired(true)).addIntegerOption(o=>o.setName("price").setDescription("מחיר חדש").setMinValue(1).setMaxValue(1000000).setRequired(true)),
  new SlashCommandBuilder().setName("shop-list").setDescription("הצגת רולי החנות").setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
  new SlashCommandBuilder().setName("transfer").setDescription("העברת מטבעות לחבר")
    .addUserOption(o => o.setName("user").setDescription("למי להעביר").setRequired(true))
    .addIntegerOption(o => o.setName("amount").setDescription("כמות מטבעות").setRequired(true).setMinValue(1).setMaxValue(1000000)),
  new SlashCommandBuilder().setName("bank").setDescription("צפייה ביתרת הבנק ובהעברות האחרונות")
].map(command => command.toJSON());

// =====================================================
// STARTUP
// =====================================================

client.once("ready", async () => {
  console.log(`🍟 ${BRAND} הופעל!`);
  console.log(`🤖 מחובר בתור ${client.user.tag}`);
  console.log(`📝 ${BIO}`);
  console.log("🗑️ מערכת ה-AI הוסרה לחלוטין.");

  client.user.setPresence({
    activities: [
      {
        name: "פלאפל טייקון 🍟",
        type: 3
      }
    ],
    status: "online"
  });

  try {
    const rest = new REST({ version: "10" }).setToken(TOKEN);

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );

    console.log("✅ פקודות הסלאש נרשמו בהצלחה.");
  } catch (error) {
    console.error("❌ שגיאה ברישום פקודות:", error);
  }

  for (const guild of client.guilds.cache.values()) {
    await cacheGuildInvites(guild);
  }

  console.log("🔗 מערכת מעקב ההזמנות הופעלה.");

  // ניקוי רשומות של חדרים זמניים שכבר לא קיימים.
  for (const [channelId, room] of Object.entries(db.voiceRooms)) {
    const guild = client.guilds.cache.get(room.guildId);

    if (!guild) {
      delete db.voiceRooms[channelId];
      continue;
    }

    const channel = await guild.channels
      .fetch(channelId)
      .catch(() => null);

    if (!channel || channel.type !== ChannelType.GuildVoice) {
      delete db.voiceRooms[channelId];
      continue;
    }

    if (channel.members.filter(member => !member.user.bot).size === 0) {
      await stopMusicForVoiceRoom(channelId);
      await channel.delete(
        "Cleanup of an empty temporary voice room after restart"
      ).catch(() => null);

      delete db.voiceRooms[channelId];
    }
  }

  saveData();

  console.log("🎙️ מערכת החדרים הקוליים הזמניים הופעלה.");
  console.log("🎵 מערכת המוזיקה של Jamendo הופעלה.");

  for (const messageId of Object.keys(db.giveaways)) {
    scheduleGiveaway(messageId);
  }

  console.log("🎉 בדיקת הגרלות פעילות הושלמה.");
});

// =====================================================
// WELCOME / LEAVE / BOOST
// =====================================================

client.on("guildMemberAdd", async member => {
  await trackMemberInvite(member);

  const config = getConfig(member.guild.id);

  const channel = await fetchTextChannel(
    member.guild,
    config.welcomeChannel
  );

  if (channel) {
    await channel.send({
      content: `${member}`,
      embeds: [
        makeEmbed(
          "🍟 ברוכים הבאים לפלאפל טייקון!",
          [
            `👋 איזה כיף שהצטרפת, **${member.user.username}**!`,
            "",
            "📜 מומלץ לקרוא את החוקים ולהשלים את תהליך האימות.",
            `👥 מספר חברים בקהילה: **${member.guild.memberCount}**`,
            "",
            "🟠 מאחלים לך חוויה מעולה בקהילה!"
          ].join("\n"),
          member.guild
        )
      ]
    }).catch(() => null);
  }

  await sendLog(
    member.guild,
    "👋 חבר חדש הצטרף",
    `משתמש: ${member.user.tag}\nמזהה: ${member.id}`
  );
});

client.on("guildMemberRemove", async member => {
  await sendLog(
    member.guild,
    "🚪 חבר עזב את השרת",
    `משתמש: ${member.user.tag}`
  );
});

client.on("guildMemberUpdate", async (oldMember, newMember) => {
  if (oldMember.premiumSince || !newMember.premiumSince) {
    return;
  }

  const config = getConfig(newMember.guild.id);

  const channel = await fetchTextChannel(
    newMember.guild,
    config.boostChannel
  );

  if (channel) {
    await channel.send({
      embeds: [
        makeEmbed(
          "💎 תודה על הבוסט!",
          `תודה ענקית ל־${newMember} על התמיכה!\nמעריכים אתכם מאוד 🍟`,
          newMember.guild
        )
      ]
    }).catch(() => null);
  }

  await sendLog(
    newMember.guild,
    "💎 בוסט חדש",
    `${newMember.user.tag} נתן בוסט לשרת.`
  );
});

// =====================================================
// SETUP MENU
// =====================================================

async function showSetupMenu(interaction, update = false) {
  const config = getConfig(interaction.guild.id);

  const description = configOptions.map(item => {
    const id = config[item.value];

    const current = id
      ? item.kind === "role"
        ? `<@&${id}>`
        : `<#${id}>`
      : "לא הוגדר";

    return `• **${item.label}:** ${current}`;
  }).join("\n");

  const menu = new StringSelectMenuBuilder()
    .setCustomId("setup_choose_setting")
    .setPlaceholder("בחרו מה להגדיר...")
    .addOptions(
      configOptions.map(item => ({
        label: item.label,
        value: item.value,
        description: item.kind === "role"
          ? "בחירת תפקיד מהשרת"
          : item.kind === "category"
            ? "בחירת קטגוריה מהשרת"
            : "בחירת חדר מהשרת"
      }))
    );

  const payload = {
    embeds: [
      makeEmbed(
        "⚙️ מרכז ההגדרות",
        `בחרו הגדרה מהתפריט.\n\n${description}`,
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(menu)
    ]
  };

  if (update) {
    return interaction.update(payload);
  }

  return interaction.reply({
    ...payload,
    ephemeral: true
  });
}

async function showSetupPicker(interaction, setting) {
  const option = configOptions.find(
    item => item.value === setting
  );

  if (!option) {
    return replyPrivate(interaction, "❌ ההגדרה לא נמצאה.");
  }

  let component;

  if (option.kind === "role") {
    component = new RoleSelectMenuBuilder()
      .setCustomId(`setup_role|${setting}`)
      .setPlaceholder(`בחרו ${option.label}`)
      .setMinValues(1)
      .setMaxValues(1);
  } else {
    component = new ChannelSelectMenuBuilder()
      .setCustomId(`setup_channel|${setting}`)
      .setPlaceholder(`בחרו ${option.label}`)
      .setMinValues(1)
      .setMaxValues(1)
      .setChannelTypes(
        option.kind === "category"
          ? [ChannelType.GuildCategory]
          : [
              ChannelType.GuildText,
              ChannelType.GuildAnnouncement
            ]
      );
  }

  return interaction.update({
    embeds: [
      makeEmbed(
        `⚙️ הגדרת ${option.label}`,
        "בחרו את הפריט המתאים מהרשימה.",
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(component),
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("setup_back")
          .setLabel("חזרה להגדרות")
          .setEmoji("↩️")
          .setStyle(ButtonStyle.Secondary)
      )
    ]
  });
}

// =====================================================
// VERIFICATION PANEL
// =====================================================

async function createVerifyPanel(interaction) {
  const config = getConfig(interaction.guild.id);

  const targetChannel = config.verifyChannel
    ? await fetchTextChannel(
        interaction.guild,
        config.verifyChannel
      )
    : interaction.channel;

  if (!targetChannel) {
    return replyPrivate(
      interaction,
      "❌ ערוץ האימות לא נמצא. בדקו את /setup."
    );
  }

  const payload = {
    embeds: [
      makeEmbed(
        "🛡️ אימות חברים",
        [
          "ברוכים הבאים לקהילת פלאפל טייקון!",
          "",
          "לחצו על הכפתור כדי לקבל את תפקיד החבר המאומת.",
          "אם משהו לא עובד, פנו לצוות.",
          "",
          "🟠 בהצלחה ותיהנו בקהילה!"
        ].join("\n"),
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("verify_member")
          .setLabel("אימות משתמש")
          .setEmoji("🛡️")
          .setStyle(ButtonStyle.Success)
      )
    ]
  };

  return publishPanel(interaction, {
    targetChannel,
    messageKey: "verifyPanelMessageId",
    messageChannelKey: "verifyPanelMessageChannelId",
    payload
  });
}

// =====================================================
// TICKET PANEL — WITHOUT STAFF APPLICATION
// =====================================================

const ticketTypes = [
  {
    label: "שאלה",
    value: "question",
    emoji: "❓",
    description: "קבלת עזרה מהצוות"
  },
  {
    label: "דיווח על באג",
    value: "bug",
    emoji: "🐛",
    description: "דיווח על תקלה במשחק"
  },
  {
    label: "דיווח על משתמש",
    value: "report",
    emoji: "🚨",
    description: "דיווח לצוות על משתמש"
  }
];

async function createTicketPanel(interaction) {
  const config = getConfig(interaction.guild.id);

  const targetChannel = config.ticketPanelChannel
    ? await fetchTextChannel(
        interaction.guild,
        config.ticketPanelChannel
      )
    : interaction.channel;

  if (!targetChannel) {
    return replyPrivate(
      interaction,
      "❌ ערוץ פאנל הטיקטים לא נמצא. בדקו את /setup."
    );
  }

  const payload = {
    embeds: [
      makeEmbed(
        "🎫 מרכז התמיכה | פלאפל טייקון",
        [
          "ברוכים הבאים למרכז התמיכה הרשמי.",
          "",
          "בחרו את סוג הפנייה מהתפריט:",
          "",
          "❓ **שאלה** — עזרה ומידע.",
          "🐛 **דיווח על באג** — תקלה במשחק.",
          "🚨 **דיווח על משתמש** — דיווח לצוות.",
          "",
          "🟠 צוות פלאפל טייקון ישמח לעזור לכם."
        ].join("\n"),
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId("ticket_select")
          .setPlaceholder("🎫 בחרו את סוג הפנייה...")
          .addOptions(ticketTypes)
      )
    ]
  };

  return publishPanel(interaction, {
    targetChannel,
    messageKey: "ticketPanelMessageId",
    messageChannelKey: "ticketPanelMessageChannelId",
    payload
  });
}

// =====================================================
// ROLE PANEL — UP TO 5 ROLES
// =====================================================

async function createRolePanel(interaction) {
  const config = getConfig(interaction.guild.id);

  const roles = [
    interaction.options.getRole("role1"),
    interaction.options.getRole("role2"),
    interaction.options.getRole("role3"),
    interaction.options.getRole("role4"),
    interaction.options.getRole("role5")
  ].filter(Boolean);

  const uniqueRoles = [
    ...new Map(roles.map(role => [role.id, role])).values()
  ];

  if (!uniqueRoles.length || uniqueRoles.length > 5) {
    return replyPrivate(
      interaction,
      "❌ בחרו בין רול אחד לחמישה רולים."
    );
  }

  const botMember = interaction.guild.members.me;

  if (!botMember) {
    return replyPrivate(
      interaction,
      "❌ לא הצלחתי למצוא את המשתמש של הבוט בשרת."
    );
  }

  const invalidRole = uniqueRoles.find(role =>
    role.id === interaction.guild.id ||
    role.managed ||
    role.position >= botMember.roles.highest.position
  );

  if (invalidRole) {
    return replyPrivate(
      interaction,
      `❌ הבוט לא יכול להעניק את הרול ${invalidRole.name}. העבירו את רול הבוט מעליו.`
    );
  }

  config.rolePanelRoles = uniqueRoles.map(role => role.id);
  saveData();

  const menu = new StringSelectMenuBuilder()
    .setCustomId("role_panel_select")
    .setPlaceholder("🎭 בחרו את הרול שתרצו לקבל...")
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      uniqueRoles.map(role => ({
        label: role.name.slice(0, 100),
        description: `קבלת הרול ${role.name}`.slice(0, 100),
        value: role.id
      }))
    );

  const targetChannel = interaction.channel;

  const payload = {
    embeds: [
      makeEmbed(
        "🎭 פאנל בחירת רולים",
        [
          "בחרו את התפקיד שתרצו לקבל מהרשימה.",
          "",
          "לחיצה על אפשרות תעניק לכם את התפקיד המתאים.",
          "",
          "🟠 ניתן לבחור תפקיד אחד בכל לחיצה."
        ].join("\n"),
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(menu)
    ]
  };

  return publishPanel(interaction, {
    targetChannel,
    messageKey: "rolePanelMessageId",
    messageChannelKey: "rolePanelMessageChannelId",
    payload
  });
}

async function giveSelectedRole(interaction) {
  const roleId = interaction.values[0];
  const config = getConfig(interaction.guild.id);

  if (!config.rolePanelRoles.includes(roleId)) {
    return replyPrivate(
      interaction,
      "❌ הרול הזה לא מוגדר כרגע בפאנל."
    );
  }

  const role = await interaction.guild.roles
    .fetch(roleId)
    .catch(() => null);

  if (!role) {
    return replyPrivate(
      interaction,
      "❌ הרול כבר לא קיים בשרת."
    );
  }

  const botMember = interaction.guild.members.me;

  if (
    !botMember ||
    !botMember.permissions.has(PermissionFlagsBits.ManageRoles)
  ) {
    return replyPrivate(
      interaction,
      "❌ חסרה לבוט הרשאת Manage Roles."
    );
  }

  if (
    role.id === interaction.guild.id ||
    role.managed ||
    role.position >= botMember.roles.highest.position
  ) {
    return replyPrivate(
      interaction,
      "❌ הבוט לא יכול להעניק את הרול הזה. בדקו את סדר הרולים."
    );
  }

  const member = interaction.member;

  if (member.roles.cache.has(role.id)) {
    return replyPrivate(
      interaction,
      `כבר יש לך את הרול ${role}.`
    );
  }

  try {
    await member.roles.add(role, "Role panel selection");

    return replyPrivate(
      interaction,
      `✅ קיבלת את הרול ${role} בהצלחה!`
    );
  } catch (error) {
    console.error("❌ שגיאה בהענקת רול:", error);

    return replyPrivate(
      interaction,
      "❌ לא הצלחתי להעניק את הרול. בדקו הרשאות וסדר רולים."
    );
  }
}

// =====================================================
// TICKET CREATION — ANTI-DUPLICATE
// =====================================================

async function createTicket(interaction, type) {
  try {
    await interaction.deferReply({ ephemeral: true });
  } catch (error) {
    if (error.code === 10062 || error.code === 40060) {
      return;
    }

    throw error;
  }

  const lockKey = `${interaction.guild.id}:${interaction.user.id}`;

  if (ticketCreationLocks.has(lockKey)) {
    return replyPrivate(
      interaction,
      "⏳ פתיחת הטיקט שלך כבר מתבצעת. המתן רגע."
    );
  }

  ticketCreationLocks.add(lockKey);

  try {
    return await createTicketUnlocked(interaction, type);
  } catch (error) {
    console.error("❌ שגיאה ביצירת טיקט:", error);

    return replyPrivate(
      interaction,
      "❌ לא הצלחתי לפתוח את הטיקט. בדקו הרשאות וקטגוריה."
    );
  } finally {
    ticketCreationLocks.delete(lockKey);
  }
}

async function createTicketUnlocked(interaction, type) {
  const guild = interaction.guild;
  const user = interaction.user;
  const config = getConfig(guild.id);

  const selected = ticketTypes.find(
    item => item.value === type
  );

  if (!selected) {
    return replyPrivate(
      interaction,
      "❌ סוג הפנייה לא תקין."
    );
  }

  const existingTickets = Object.values(db.tickets).filter(
    ticket =>
      ticket.guildId === guild.id &&
      ticket.userId === user.id &&
      !ticket.closed
  );

  for (const existing of existingTickets) {
    const existingChannel = await guild.channels
      .fetch(existing.channelId)
      .catch(() => null);

    if (existingChannel) {
      return replyPrivate(
        interaction,
        `❌ כבר יש לך טיקט פתוח: ${existingChannel}`
      );
    }

    existing.closed = true;
    existing.closedAt = Date.now();
    saveData();
  }

  const botMember = guild.members.me;

  if (
    !botMember ||
    !botMember.permissions.has(PermissionFlagsBits.ManageChannels)
  ) {
    return replyPrivate(
      interaction,
      "❌ חסרה לבוט הרשאת Manage Channels."
    );
  }

  if (config.ticketCategory) {
    const category = await guild.channels
      .fetch(config.ticketCategory)
      .catch(() => null);

    if (!category || category.type !== ChannelType.GuildCategory) {
      return replyPrivate(
        interaction,
        "❌ קטגוריית הטיקטים לא תקינה. תקנו אותה דרך /setup."
      );
    }
  }

  const safeName = user.username
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "")
    .slice(0, 35) || "member";

  const permissions = [
    {
      id: guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel]
    },
    {
      id: user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    },
    {
      id: client.user.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.AttachFiles
      ]
    }
  ];

  if (config.staffRole) {
    permissions.push({
      id: config.staffRole,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    });
  }

  const channelOptions = {
    name: `ticket-${type}-${safeName}`.slice(0, 95),
    type: ChannelType.GuildText,
    permissionOverwrites: permissions,
    topic: `פונה: ${user.id} | סוג: ${type}`
  };

  if (config.ticketCategory) {
    channelOptions.parent = config.ticketCategory;
  }

  const channel = await guild.channels.create(channelOptions);

  db.tickets[channel.id] = {
    guildId: guild.id,
    channelId: channel.id,
    userId: user.id,
    type,
    openedAt: Date.now(),
    closed: false,
    claimedBy: null
  };

  saveData();

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_claim")
      .setLabel("לקיחת טיקט")
      .setEmoji("🛡️")
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId("ticket_close")
      .setLabel("סגירת טיקט")
      .setEmoji("🔒")
      .setStyle(ButtonStyle.Danger)
  );

  const addStaffButton = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_add_staff")
      .setLabel("הוספת איש צוות")
      .setEmoji("👥")
      .setStyle(ButtonStyle.Secondary)
  );

  try {
    await channel.send({
      content: `${user}${config.staffRole ? ` <@&${config.staffRole}>` : ""}`,
      allowedMentions: {
        users: [user.id],
        roles: config.staffRole ? [config.staffRole] : []
      },
      embeds: [
        makeEmbed(
          `🎫 ${selected.label}`,
          [
            `שלום ${user}, הטיקט שלך נפתח בהצלחה.`,
            "",
            `**סוג הפנייה:** ${selected.label}`,
            "📝 כתבו כאן את פרטי הפנייה.",
            "",
            "🛡️ צוות פלאפל טייקון יטפל בפנייה שלכם.",
            "🔒 בסיום הטיפול אפשר לסגור את הטיקט."
          ].join("\n"),
          guild
        )
      ],
      components: [buttons, addStaffButton]
    });
  } catch (error) {
    console.error("❌ שגיאה בשליחת הודעת הטיקט:", error.message);
  }

  await replyPrivate(
    interaction,
    `✅ הטיקט נפתח בהצלחה: ${channel}`
  );

  await sendLog(
    guild,
    "🎫 טיקט חדש נפתח",
    `משתמש: ${user.tag}\nסוג: ${selected.label}\nחדר: ${channel}`
  );
}

// =====================================================
// TICKET TRANSCRIPT
// =====================================================

async function buildTranscript(channel) {
  const messages = [];
  let before;

  for (let page = 0; page < 20; page++) {
    const batch = await channel.messages.fetch({
      limit: 100,
      ...(before ? { before } : {})
    }).catch(() => null);

    if (!batch?.size) break;

    messages.push(...batch.values());
    before = batch.last().id;

    if (batch.size < 100) break;
  }

  messages.sort(
    (a, b) => a.createdTimestamp - b.createdTimestamp
  );

  let transcript = [
    `תמלול טיקט — ${channel.name}`,
    `שרת: ${channel.guild.name}`,
    `נוצר בתאריך: ${new Date().toISOString()}`,
    "=".repeat(60),
    ""
  ].join("\n");

  for (const message of messages) {
    const date = new Date(
      message.createdTimestamp
    ).toLocaleString("he-IL", {
      timeZone: "Asia/Jerusalem"
    });

    transcript +=
      `[${date}] ${message.author.tag} (${message.author.id})\n`;

    if (message.content) {
      transcript += message.content + "\n";
    }

    for (const attachment of message.attachments.values()) {
      transcript += `קובץ מצורף: ${attachment.url}\n`;
    }

    transcript += "\n";
  }

  return Buffer.from(transcript, "utf8");
}

// =====================================================
// CLOSE TICKET — ANTI-DUPLICATE
// =====================================================

async function closeTicket(interaction) {
  const channel = interaction.channel;
  const ticket = db.tickets[channel.id];

  if (!ticket || ticket.closed) {
    return replyPrivate(
      interaction,
      "❌ הטיקט הזה כבר סגור או לא נמצא."
    );
  }

  const lockKey = channel.id;

  if (ticketClosingLocks.has(lockKey)) {
    return replyPrivate(
      interaction,
      "⏳ סגירת הטיקט כבר מתבצעת."
    );
  }

  const isOwner = ticket.userId === interaction.user.id;

  if (!isOwner && !isStaff(interaction.member)) {
    return replyPrivate(
      interaction,
      "❌ רק פותח הטיקט או איש צוות מורשה יכולים לסגור אותו."
    );
  }

  ticketClosingLocks.add(lockKey);

  try {
    await interaction.deferReply({ ephemeral: true });

    ticket.closed = true;
    ticket.closedAt = Date.now();
    ticket.closedBy = interaction.user.id;

    saveData();

    await replyPrivate(
      interaction,
      "🔒 הטיקט נסגר. מכין תמלול..."
    );

    const transcript = await buildTranscript(channel);

    await sendLog(
      interaction.guild,
      "📑 טיקט נסגר",
      [
        `פותח הטיקט: <@${ticket.userId}>`,
        `סוג הפנייה: ${ticket.type}`,
        `נסגר על ידי: ${interaction.user}`,
        `משך הטיפול: ${Math.round(
          (Date.now() - ticket.openedAt) / 60000
        )} דקות`
      ].join("\n"),
      [
        {
          attachment: transcript,
          name: `transcript-${channel.id}.txt`
        }
      ]
    );

    const user = await client.users
      .fetch(ticket.userId)
      .catch(() => null);

    if (user) {
      const row = new ActionRowBuilder();

      for (let score = 1; score <= 5; score++) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`rate_${channel.id}_${score}`)
            .setLabel(`${score} ⭐`)
            .setStyle(
              score >= 4
                ? ButtonStyle.Success
                : ButtonStyle.Secondary
            )
        );
      }

      await user.send({
        embeds: [
          makeEmbed(
            "⭐ איך היה השירות שקיבלת?",
            "הטיקט שלך נסגר. נשמח אם תדרג את השירות בין 1 ל־5 כוכבים.",
            interaction.guild
          )
        ],
        components: [row]
      }).catch(() => null);
    }

    setTimeout(() => {
      channel.delete("הטיקט נסגר").catch(() => null);
    }, 5000);
  } catch (error) {
    console.error("❌ שגיאה בסגירת טיקט:", error.message);
  } finally {
    ticketClosingLocks.delete(lockKey);
  }
}

// =====================================================
// RATING SYSTEM
// =====================================================

async function rateTicket(interaction, channelId, score) {
  const ticket = db.tickets[channelId];

  if (!ticket) {
    return replyPrivate(interaction, "❌ הטיקט לא נמצא.");
  }

  if (ticket.userId !== interaction.user.id) {
    return replyPrivate(
      interaction,
      "❌ רק פותח הטיקט יכול לדרג."
    );
  }

  if (!ticket.closed) {
    return replyPrivate(
      interaction,
      "❌ אפשר לדרג רק אחרי סגירת הטיקט."
    );
  }

  if (db.ratings[channelId]) {
    return replyPrivate(
      interaction,
      "כבר דירגת את השירות. תודה! 🟠"
    );
  }

  db.ratings[channelId] = {
    guildId: ticket.guildId,
    userId: interaction.user.id,
    score,
    ratedAt: Date.now()
  };

  saveData();

  await interaction.update({
    content: `🟠 תודה על הדירוג! ${score}/5 כוכבים.`,
    embeds: [],
    components: []
  });

  const guild = await client.guilds
    .fetch(ticket.guildId)
    .catch(() => null);

  if (!guild) return;

  const config = getConfig(guild.id);

  const target = await fetchTextChannel(
    guild,
    config.ratingChannel || config.logChannel
  );

  if (target) {
    await target.send({
      embeds: [
        makeEmbed(
          "⭐ דירוג שירות חדש",
          [
            `משתמש: <@${interaction.user.id}>`,
            `דירוג: ${"⭐".repeat(score)} (${score}/5)`,
            `מזהה טיקט: ${channelId}`,
            `איש צוות: ${
              ticket.claimedBy
                ? `<@${ticket.claimedBy}>`
                : "לא נלקח על ידי צוות"
            }`
          ].join("\n"),
          guild
        )
      ]
    }).catch(() => null);
  }
}

// =====================================================
// GIVEAWAYS
// =====================================================

async function createGiveaway(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const prize = interaction.options.getString("prize");
  const minutes = interaction.options.getInteger("minutes");
  const winnerCount = interaction.options.getInteger("winners");
  const endsAt = Date.now() + minutes * 60000;

  const message = await interaction.channel.send({
    embeds: [
      makeEmbed(
        "🎉 הגרלה חדשה!",
        [
          `🎁 **הפרס:** ${prize}`,
          `👤 נוצרה על ידי: ${interaction.user}`,
          `⏰ מסתיימת: <t:${Math.floor(endsAt / 1000)}:R>`,
          "👥 משתתפים: 0",
          "",
          "לחצו על הכפתור כדי להשתתף!"
        ].join("\n"),
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("giveaway_join")
          .setLabel("השתתפות בהגרלה")
          .setEmoji("🎉")
          .setStyle(ButtonStyle.Success)
      )
    ]
  });

  db.giveaways[message.id] = {
    guildId: interaction.guild.id,
    channelId: interaction.channel.id,
    prize,
    endsAt,
    winnerCount,
    participants: [],
    winnerIds: [],
    ended: false
  };

  saveData();
  scheduleGiveaway(message.id);

  await replyPrivate(
    interaction,
    "🎉 ההגרלה נוצרה בהצלחה!"
  );
}

function scheduleGiveaway(messageId) {
  const giveaway = db.giveaways[messageId];

  if (!giveaway || giveaway.ended) return;

  if (runningTimers.has(messageId)) {
    clearTimeout(runningTimers.get(messageId));
  }

  const remaining = Math.max(
    0,
    giveaway.endsAt - Date.now()
  );

  runningTimers.set(
    messageId,
    setTimeout(() => {
      endGiveaway(messageId).catch(console.error);
    }, Math.min(remaining, 2147483647))
  );
}

async function endGiveaway(messageId) {
  const giveaway = db.giveaways[messageId];

  if (
    !giveaway ||
    giveaway.ended ||
    giveawayEnding.has(messageId)
  ) {
    return;
  }

  giveawayEnding.add(messageId);

  try {
    if (Date.now() < giveaway.endsAt) {
      scheduleGiveaway(messageId);
      return;
    }

    giveaway.ended = true;
    saveData();

    runningTimers.delete(messageId);

    const guild = await client.guilds
      .fetch(giveaway.guildId)
      .catch(() => null);

    if (!guild) return;

    const channel = await guild.channels
      .fetch(giveaway.channelId)
      .catch(() => null);

    if (!channel?.isTextBased()) return;

    const participants = [
      ...(giveaway.participants || [])
    ];

    for (let i = participants.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));

      [
        participants[i],
        participants[j]
      ] = [
        participants[j],
        participants[i]
      ];
    }

    const winners = participants.slice(
      0,
      Math.min(
        giveaway.winnerCount || 1,
        participants.length
      )
    );

    giveaway.winnerIds = winners;
    saveData();

    const result = winners.length
      ? winners.map(id => `<@${id}>`).join(", ")
      : "לא היו משתתפים בהגרלה.";

    const message = await channel.messages
      .fetch(messageId)
      .catch(() => null);

    if (message) {
      await message.edit({
        embeds: [
          makeEmbed(
            "🏆 ההגרלה הסתיימה!",
            [
              `🎁 פרס: ${giveaway.prize}`,
              `👥 משתתפים: ${participants.length}`,
              `🏆 זוכים: ${result}`
            ].join("\n"),
            guild
          )
        ],
        components: []
      }).catch(() => null);
    }

    await channel.send({
      embeds: [
        makeEmbed(
          "🎉 תוצאות ההגרלה",
          `🏆 זוכים: ${result}\n🎁 פרס: ${giveaway.prize}`,
          guild
        )
      ]
    }).catch(() => null);
  } finally {
    giveawayEnding.delete(messageId);
  }
}

// =====================================================
// GIVEAWAY REROLL
// =====================================================

async function rerollGiveaway(interaction) {
  const messageId = interaction.options.getString("message_id").trim();
  const lockKey = messageId;

  if (giveawayRerollLocks.has(lockKey)) {
    return replyPrivate(
      interaction,
      "⏳ מתבצעת כרגע בחירת זוכה חדשה להגרלה הזאת."
    );
  }

  giveawayRerollLocks.add(lockKey);

  try {
    await interaction.deferReply({ ephemeral: true });

    const giveaway = db.giveaways[messageId];

    if (!giveaway) {
      return replyPrivate(
        interaction,
        "❌ לא מצאתי הגרלה עם מזהה ההודעה הזה."
      );
    }

    if (giveaway.guildId !== interaction.guild.id) {
      return replyPrivate(
        interaction,
        "❌ ההגרלה הזאת לא שייכת לשרת הנוכחי."
      );
    }

    if (!giveaway.ended) {
      return replyPrivate(
        interaction,
        "❌ אי אפשר לבצע רירול לפני שההגרלה הסתיימה."
      );
    }

    const channel = await interaction.guild.channels
      .fetch(giveaway.channelId)
      .catch(() => null);

    if (!channel?.isTextBased()) {
      return replyPrivate(
        interaction,
        "❌ לא הצלחתי למצוא את החדר שבו פורסמה ההגרלה."
      );
    }

    const previousWinners = Array.isArray(giveaway.winnerIds)
      ? giveaway.winnerIds
      : [];

    const participants = Array.isArray(giveaway.participants)
      ? giveaway.participants
      : [];

    const eligibleParticipants = participants.filter(
      id => !previousWinners.includes(id)
    );

    if (!eligibleParticipants.length) {
      return replyPrivate(
        interaction,
        "❌ אין משתתפים נוספים שאפשר לבחור מהם. כל המשתתפים כבר זכו או שאין משתתפים."
      );
    }

    const newWinner =
      eligibleParticipants[
        Math.floor(Math.random() * eligibleParticipants.length)
      ];

    if (!Array.isArray(giveaway.winnerIds)) {
      giveaway.winnerIds = [];
    }

    giveaway.winnerIds.push(newWinner);
    saveData();

    await channel.send({
      embeds: [
        makeEmbed(
          "🔄 בחירת זוכה חדשה!",
          [
            `🎁 **הפרס:** ${giveaway.prize}`,
            `🏆 **הזוכה החדש:** <@${newWinner}>`,
            `👮 **נבחר על ידי:** ${interaction.user}`,
            "",
            "מזל טוב לזוכה החדש! 🍟"
          ].join("\n"),
          interaction.guild
        )
      ]
    });

    return replyPrivate(
      interaction,
      `✅ נבחר זוכה חדש בהצלחה: <@${newWinner}>`
    );
  } catch (error) {
    console.error("❌ שגיאה ברירול הגרלה:", error);

    return replyPrivate(
      interaction,
      "❌ אירעה שגיאה בזמן בחירת הזוכה החדש."
    );
  } finally {
    giveawayRerollLocks.delete(lockKey);
  }
}

// =====================================================
// USER INFO — INVITES + JOIN DATE
// =====================================================

async function showUserInfo(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const user = interaction.options.getUser("user");

  const member = await interaction.guild.members
    .fetch(user.id)
    .catch(() => null);

  if (!member) {
    return replyPrivate(
      interaction,
      "❌ המשתמש לא נמצא בשרת."
    );
  }

  const guildId = interaction.guild.id;

  const inviteCount =
    db.invites[guildId]?.[user.id] || 0;

  const joinInfo =
    db.inviteJoins[guildId]?.[user.id] || null;

  const joinedTimestamp = member.joinedTimestamp;

  const joinedText = joinedTimestamp
    ? [
        `<t:${Math.floor(joinedTimestamp / 1000)}:F>`,
        `(<t:${Math.floor(joinedTimestamp / 1000)}:R>)`
      ].join(" ")
    : "לא זמין";

  const createdTimestamp = user.createdTimestamp;

  const createdText = createdTimestamp
    ? `<t:${Math.floor(createdTimestamp / 1000)}:F>`
    : "לא זמין";

  const inviterText = joinInfo?.inviterId
    ? `<@${joinInfo.inviterId}>`
    : "לא ידוע / הצטרף לפני הפעלת המעקב";

  const joinInviteText = joinInfo?.inviteCode
    ? `\`${joinInfo.inviteCode}\``
    : "לא זמין";

  const embed = makeEmbed(
    "👤 מידע על משתמש",
    [
      `**משתמש:** ${user}`,
      `**שם משתמש:** ${user.tag}`,
      `**מזהה:** \`${user.id}\``,
      "",
      "📅 **תאריך הצטרפות לשרת**",
      joinedText,
      "",
      "🎂 **תאריך יצירת החשבון**",
      createdText,
      "",
      "🔗 **מערכת הזמנות**",
      `👥 אנשים שהזמין: **${inviteCount}**`,
      `🧑‍💼 המשתמש שהזמין אותו: ${inviterText}`,
      `📨 קוד ההזמנה שבו נכנס: ${joinInviteText}`
    ].join("\n"),
    interaction.guild
  );

  if (user.displayAvatarURL) {
    embed.setThumbnail(
      user.displayAvatarURL({ size: 256 })
    );
  }

  return interaction.editReply({
    embeds: [embed]
  });
}

// =====================================================
// DROPS
// =====================================================

async function createDrop(interaction) {
  await interaction.deferReply({ ephemeral: true });

  const prize = interaction.options.getString("prize");

  const message = await interaction.channel.send({
    embeds: [
      makeEmbed(
        "🎁 דרופ חדש!",
        `🏆 **הפרס:** ${prize}\n\nהראשון שלוחץ על הכפתור זוכה!`,
        interaction.guild
      )
    ],
    components: [
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId("drop_claim")
          .setLabel("מימוש הדרופ")
          .setEmoji("🎁")
          .setStyle(ButtonStyle.Success)
      )
    ]
  });

  db.drops[message.id] = {
    guildId: interaction.guild.id,
    prize,
    claimedBy: null,
    channelId: interaction.channel.id
  };

  saveData();

  await replyPrivate(interaction, "🎁 הדרופ פורסם!");
}

// =====================================================
// CLEAR COMMAND HANDLER
// =====================================================

async function clearMessages(interaction) {
  const amount = interaction.options.getInteger("amount");
  const channel = interaction.channel;

  if (
    !channel ||
    !channel.isTextBased() ||
    typeof channel.bulkDelete !== "function"
  ) {
    return replyPrivate(
      interaction,
      "❌ אפשר להשתמש בפקודה רק בחדר טקסט רגיל."
    );
  }

  const botMember = interaction.guild.members.me;

  if (
    !botMember ||
    !channel.permissionsFor(botMember)?.has(
      PermissionFlagsBits.ManageMessages
    )
  ) {
    return replyPrivate(
      interaction,
      "❌ חסרה לבוט הרשאת Manage Messages בחדר הזה."
    );
  }

  await interaction.deferReply({ ephemeral: true });

  try {
    const deleted = await channel.bulkDelete(amount, true);

    return replyPrivate(
      interaction,
      `🧹 נמחקו ${deleted.size} הודעות בהצלחה.`
    );
  } catch (error) {
    console.error("❌ שגיאה בניקוי הודעות:", error);

    return replyPrivate(
      interaction,
      "❌ לא הצלחתי למחוק את ההודעות. בדקו את הרשאות הבוט."
    );
  }
}

// =====================================================
// ANTI-SPAM — NO AI
// =====================================================

client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot) return;

  // פקודות מוזיקה מטופלות לפני אנטי־ספאם.
  const handledMusicCommand = await handleMusicMessage(message).catch(error => {
    console.error("❌ שגיאה בפקודת מוזיקה:", error);
    return false;
  });
  if (handledMusicCommand) return;

  const handledExtraGame = await handleExtraGameMessage(message).catch(error => { console.error("Extra game error:",error); return false; });
  if (handledExtraGame) return;

  const handledEconomyCommand = await handleEconomyMessage(message).catch(error => { console.error("❌ שגיאת כלכלה:", error); return false; });
  if (handledEconomyCommand) return;

  const key = `${message.guild.id}:${message.author.id}`;
  const now = Date.now();

  const recent = (spamMessages.get(key) || [])
    .filter(timestamp => now - timestamp < 7000);

  recent.push(now);
  spamMessages.set(key, recent);

  if (recent.length >= 7) {
    spamMessages.set(key, []);

    try {
      const member = message.member;

      if (member && !isStaff(member) && member.moderatable) {
        await member.timeout(60000, "זוהתה הצפת הודעות");
        await sendSecurityLog(
          message.guild,
          "🚨 אנטי־ספאם",
          `${message.author.tag} הושתק לדקה עקב הצפת הודעות.`
        );
      }
    } catch (error) {
      console.error("❌ אנטי־ספאם:", error.message);
    }
  }
});

// =====================================================
// BASIC ANTI-NUKE ALERTS
// =====================================================

async function monitorDestructiveAction(
  guild,
  action,
  targetName
) {
  const key = `${guild.id}:${action}`;

  const recent = (
    destructiveActions.get(key) || []
  ).filter(timestamp => Date.now() - timestamp < 10000);

  recent.push(Date.now());
  destructiveActions.set(key, recent);

  if (recent.length >= 3) {
    await sendSecurityLog(
      guild,
      "🚨 התראת אבטחה — פעילות חריגה",
      [
        `פעולה: ${action}`,
        `פריט אחרון: ${targetName}`,
        `מספר פעולות בעשר שניות: ${recent.length}`,
        "בדקו את יומן הביקורת של השרת."
      ].join("\n")
    );

    destructiveActions.set(key, []);
  }
}

client.on("channelDelete", channel => {
  if (db.voiceRooms[channel.id]) {
    delete db.voiceRooms[channel.id];
    saveData();
  }

  if (channel.guild) {
    void monitorDestructiveAction(
      channel.guild,
      "מחיקת חדר",
      channel.name
    );
  }
});

client.on("roleDelete", role => {
  void monitorDestructiveAction(
    role.guild,
    "מחיקת תפקיד",
    role.name
  );
});

// =====================================================
// INTERACTION HANDLER — ONE LISTENER
// =====================================================

client.on("interactionCreate", async interaction => {
  if (handledInteractions.has(interaction.id)) return;

  handledInteractions.add(interaction.id);

  if (handledInteractions.size > 5000) {
    const oldestIds = [
      ...handledInteractions
    ].slice(0, 2000);

    for (const id of oldestIds) {
      handledInteractions.delete(id);
    }
  }

  try {
    if (interaction.isStringSelectMenu() && interaction.customId==="staffmod|action") return await handleStaffModSelect(interaction);
    if (interaction.isModalSubmit() && interaction.customId.startsWith("staffmodmodal|")) return await handleStaffModModal(interaction);
    if (interaction.isButton() && interaction.customId.startsWith("reaction|")) {
      const [, messageId] = interaction.customId.split("|");
      const game = reactionGames.get(messageId);
      if (!game || game.done) return replyPrivate(interaction, "האתגר כבר הסתיים.");
      if (!game.ready) return replyPrivate(interaction, "עוד לא! חכה שהכפתור יופיע.");
      if (game.owner !== interaction.user.id) return replyPrivate(interaction, "האתגר הזה שייך למי שהתחיל אותו.");
      game.done = true; reactionGames.delete(messageId);
      const ms = Date.now() - game.started;
      const reward = ms < 500 ? 60 : ms < 900 ? 40 : 20;
      const wallet = getWallet(interaction.guild.id, interaction.user.id); wallet.balance += reward; saveData();
      return interaction.update({ embeds: [makeEmbed("⚡ תוצאת אתגר המהירות", `זמן תגובה: **${ms}ms**\n🏆 קיבלת **${reward} מטבעות**!\nיתרה: **${moneyFormat(wallet.balance)}**`, interaction.guild)], components: [] });
    }
    if (interaction.isButton() && interaction.customId.startsWith("memory|")) {
      const [, gameId, indexRaw] = interaction.customId.split("|");
      const game = memoryGames.get(gameId); const index = Number(indexRaw);
      if (!game || game.done) return replyPrivate(interaction, "משחק הזיכרון כבר הסתיים.");
      if (interaction.user.id !== game.owner) return replyPrivate(interaction, "משחק הזיכרון הזה שייך למשתמש שפתח אותו.");
      if (game.busy || game.matched.includes(index) || game.opened.includes(index)) return replyPrivate(interaction, "בחר קלף אחר.");
      game.opened.push(index);
      const renderRows = () => [0,1].map(r => new ActionRowBuilder().addComponents(game.cards.slice(r*4,r*4+4).map((symbol,j) => { const i=r*4+j; const shown=game.matched.includes(i)||game.opened.includes(i); return new ButtonBuilder().setCustomId(`memory|${gameId}|${i}`).setLabel(shown?symbol:"❔").setStyle(game.matched.includes(i)?ButtonStyle.Success:ButtonStyle.Secondary).setDisabled(game.matched.includes(i)||game.done); })));
      if (game.opened.length === 2) {
        if (game.cards[game.opened[0]] === game.cards[game.opened[1]]) {
          game.matched.push(...game.opened); game.opened=[];
          const wallet=getWallet(interaction.guild.id,interaction.user.id); wallet.balance+=20;
          if (game.matched.length===game.cards.length) { game.done=true; wallet.balance+=40; memoryGames.delete(gameId); }
          saveData();
          const finished=game.done;
          return interaction.update({ embeds:[makeEmbed("🧠 משחק זיכרון", finished?`🎉 מצאת את כל הזוגות! קיבלת בונוס 40 מטבעות. יתרה: **${moneyFormat(wallet.balance)}**`:`✅ זוג תואם! קיבלת 20 מטבעות. מצאת ${game.matched.length/2} מתוך 4 זוגות. יתרה: **${moneyFormat(wallet.balance)}**`,interaction.guild)], components:renderRows() });
        }
        game.busy=true;
        await interaction.update({ embeds:[makeEmbed("🧠 משחק זיכרון","לא זוג תואם — נסה שוב!",interaction.guild)], components:renderRows() });
        setTimeout(async()=>{ game.opened=[]; game.busy=false; const msg=await interaction.channel.messages.fetch(game.messageId).catch(()=>null); if(msg && !game.done) await msg.edit({embeds:[makeEmbed("🧠 משחק זיכרון",`מצא זוגות תואמים. מצאת ${game.matched.length/2} מתוך 4 זוגות.`,interaction.guild)],components:renderRows()}).catch(()=>{}); },1000);
        return;
      }
      return interaction.update({ embeds:[makeEmbed("🧠 משחק זיכרון",`בחרת קלף. מצאת ${game.matched.length/2} מתוך 4 זוגות.`,interaction.guild)], components:renderRows() });
    }
    if (interaction.isButton() && interaction.customId.startsWith("ttt|")) {
      const [, gameId, indexRaw] = interaction.customId.split("|"); const game=tttGames.get(gameId); const index=Number(indexRaw);
      if (!game || game.done) return replyPrivate(interaction,"המשחק כבר הסתיים.");
      if (!game.players.includes(interaction.user.id)) return replyPrivate(interaction,"אתה לא משתתף במשחק הזה.");
      if (game.players[game.turn] !== interaction.user.id) return replyPrivate(interaction,"זה לא התור שלך.");
      if (game.board[index]) return replyPrivate(interaction,"המשבצת כבר תפוסה.");
      const mark=game.turn===0?"❌":"⭕"; game.board[index]=mark;
      const wins=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
      const winner=wins.some(line=>line.every(i=>game.board[i]===mark)); const draw=!winner&&game.board.every(Boolean);
      if (winner || draw) game.done=true; else game.turn=1-game.turn;
      const rows=[0,1,2].map(r=>new ActionRowBuilder().addComponents([0,1,2].map(c=>{const i=r*3+c;return new ButtonBuilder().setCustomId(`ttt|${gameId}|${i}`).setLabel(game.board[i]||"·").setStyle(game.board[i]==="❌"?ButtonStyle.Danger:game.board[i]==="⭕"?ButtonStyle.Primary:ButtonStyle.Secondary).setDisabled(Boolean(game.board[i])||game.done);} )));
      let status;
      if(winner){const winnerId=interaction.user.id;const wallet=getWallet(interaction.guild.id,winnerId);wallet.balance+=100;saveData();status=`🏆 <@${winnerId}> ניצח וקיבל 100 מטבעות!`;}
      else if(draw){for(const uid of game.players){getWallet(interaction.guild.id,uid).balance+=20;}saveData();status="🤝 תיקו! שני השחקנים קיבלו 20 מטבעות.";}
      else status=`תור של <@${game.players[game.turn]}> (${game.turn===0?"❌":"⭕"})`;
      if(game.done) tttGames.delete(gameId);
      return interaction.update({embeds:[makeEmbed("❌ איקס עיגול",`${status}\n\n${game.players.map((uid,i)=>`<@${uid}> — ${i===0?"❌":"⭕"}`).join("\n")}`,interaction.guild)],components:rows});
    }
    if (interaction.isButton() && interaction.customId.startsWith("trivia|")) {
      const [,owner,choice,correct]=interaction.customId.split("|");
      if (interaction.user.id!==owner) return replyPrivate(interaction,"החידון הזה נפתח למשתמש אחר.");
      const won=Number(choice)===Number(correct); const wallet=getWallet(interaction.guild.id,interaction.user.id); if(won){wallet.balance+=30;saveData();}
      return interaction.update({embeds:[makeEmbed("🧠 תוצאת טריוויה",won?`🏆 נכון! קיבלת 30 מטבעות. יתרה: ${moneyFormat(wallet.balance)}`:"❌ לא נכון הפעם. אפשר לנסות שוב עם !trivia.",interaction.guild)],components:[]});
    }
    if (interaction.isStringSelectMenu() && interaction.customId.startsWith("playerguess|")) {
      const [,owner,answer]=interaction.customId.split("|"); if(interaction.user.id!==owner) return replyPrivate(interaction,"המשחק הזה נפתח למשתמש אחר.");
      const won=interaction.values[0]===answer; const wallet=getWallet(interaction.guild.id,interaction.user.id); if(won){wallet.balance+=75;saveData();}
      return interaction.update({embeds:[makeEmbed("⚽ תוצאת ניחוש",won?`🏆 נכון! ${answer}. קיבלת 75 מטבעות.`:`❌ לא נכון. התשובה הייתה ${answer}.`,interaction.guild)],components:[]});
    }
    // ===============================================
    // SLASH COMMANDS
    // ===============================================

    if (interaction.isChatInputCommand()) {
      const { commandName } = interaction;

      if (commandName === "transfer") {
        const recipient = interaction.options.getUser("user");
        const amount = interaction.options.getInteger("amount");
        if (recipient.bot) return replyPrivate(interaction, "❌ אי אפשר להעביר מטבעות לבוט.");
        if (recipient.id === interaction.user.id) return replyPrivate(interaction, "❌ אי אפשר להעביר כסף לעצמך.");
        const senderWallet = getWallet(interaction.guild.id, interaction.user.id);
        const recipientWallet = getWallet(interaction.guild.id, recipient.id);
        if (senderWallet.balance < amount) return replyPrivate(interaction, `❌ אין לך מספיק מטבעות. היתרה שלך: **${moneyFormat(senderWallet.balance)}**`);
        senderWallet.balance -= amount;
        recipientWallet.balance += amount;
        db.bankHistory[interaction.guild.id] ||= [];
        db.bankHistory[interaction.guild.id].push({
          fromId: interaction.user.id, toId: recipient.id, amount, createdAt: Date.now()
        });
        if (db.bankHistory[interaction.guild.id].length > 1000) db.bankHistory[interaction.guild.id] = db.bankHistory[interaction.guild.id].slice(-1000);
        saveData();
        await sendLog(interaction.guild, "🏦 העברת מטבעות בבנק", `שולח: ${interaction.user}\\nמקבל: ${recipient}\\nסכום: ${moneyFormat(amount)}`);
        return replyPrivate(interaction, `✅ העברת בהצלחה **${moneyFormat(amount)}** אל ${recipient}.\\nהיתרה החדשה שלך: **${moneyFormat(senderWallet.balance)}**`);
      }

      if (commandName === "bank") {
        const wallet = getWallet(interaction.guild.id, interaction.user.id);
        const history = getBankHistory(interaction.guild.id, interaction.user.id);
        const lines = history.map(item => {
          const outgoing = item.fromId === interaction.user.id;
          return `${outgoing ? "↗️ אל" : "↙️ מאת"} <@${outgoing ? item.toId : item.fromId}> — **${moneyFormat(item.amount)}**`;
        });
        return replyPrivate(interaction, `🏦 **הבנק האישי שלך**\\nיתרה: **${moneyFormat(wallet.balance)}**\\n\\n**5 העברות אחרונות:**\\n${lines.join("\\n") || "אין עדיין העברות."}`);
      }

      if (commandName==="staff-panel") { await interaction.channel.send({embeds:[makeEmbed("🛡️ פאנל ניהול צוות","בחרו פעולה מהתפריט. יש להזין מזהה משתמש וסיבה; חלק מהפעולות דורשות הרשאות מתאימות.",interaction.guild)],components:[staffPanelRow()]}); return replyPrivate(interaction,"✅ פאנל הניהול פורסם."); }
      if (commandName === "staff-rank") {
        const action = interaction.options.getString("action");
        const user = interaction.options.getUser("member");
        const oldRole = interaction.options.getRole("old_role");
        const newRole = interaction.options.getRole("new_role");
        const tip = interaction.options.getString("tip") || "";
        const guild = interaction.guild;
        const config = getConfig(guild.id);
        const updatesChannel = await fetchTextChannel(guild, config.staffUpdatesChannel);

        if (!updatesChannel) return replyPrivate(interaction, "❌ לא הוגדר חדר עדכוני צוות. היכנסו ל־`/setup` והגדירו את חדר עדכוני הצוות.");
        if (oldRole.id === newRole.id) return replyPrivate(interaction, "❌ בחרתם את אותו הרול כרול נוכחי וכרול חדש.");
        if (oldRole.managed || newRole.managed || oldRole.position >= guild.members.me.roles.highest.position || newRole.position >= guild.members.me.roles.highest.position) {
          return replyPrivate(interaction, "❌ הבוט לא יכול לנהל אחד מהרולים שנבחרו. העבירו את רול הבוט מעליהם בהיררכיית הרולים.");
        }

        const member = await guild.members.fetch(user.id).catch(() => null);
        if (!member) return replyPrivate(interaction, "❌ לא הצלחתי למצוא את המשתמש בשרת.");
        if (!member.roles.cache.has(oldRole.id)) return replyPrivate(interaction, `❌ למשתמש אין כרגע את הרול ${oldRole}. בדקו שבחרתם את הרול הנוכחי הנכון.`);
        if (member.id === interaction.user.id && !interaction.memberPermissions.has(PermissionFlagsBits.Administrator)) {
          return replyPrivate(interaction, "❌ לא ניתן לשנות לעצמכם דרגה באמצעות הפקודה הזו.");
        }

        const nicknameBase = member.nickname || member.user.username;
        const cleanedBase = nicknameBase.replace(/^\[[^\]]+\]\s*/, "").replace(/^.+?\s\|\s/, "").trim() || member.user.username;
        const newNickname = `${newRole.name} | ${cleanedBase}`.slice(0, 32);

        let nicknameUpdated = true;
        try {
          await member.roles.add(newRole, `שינוי דרגת צוות על ידי ${interaction.user.tag}`);
          await member.roles.remove(oldRole, `שינוי דרגת צוות על ידי ${interaction.user.tag}`);
          await member.setNickname(newNickname, "עדכון כינוי בעקבות שינוי דרגת צוות");
        } catch (error) {
          if (member.roles.cache.has(newRole.id) && !member.roles.cache.has(oldRole.id)) {
            console.warn("Staff nickname update failed:", error.message);
            nicknameUpdated = false;
          } else {
            console.error("Staff rank update failed:", error);
            return replyPrivate(interaction, "❌ לא הצלחתי לעדכן את הרולים. בדקו שלבוט יש הרשאת ניהול רולים ושהרולים נמצאים מתחת לרול של הבוט.");
          }
        }

        db.staffRankHistory[guild.id] ||= [];
        db.staffRankHistory[guild.id].push({
          userId: member.id, action, oldRoleId: oldRole.id, newRoleId: newRole.id,
          actorId: interaction.user.id, tip, createdAt: Date.now()
        });
        if (db.staffRankHistory[guild.id].length > 500) db.staffRankHistory[guild.id] = db.staffRankHistory[guild.id].slice(-500);
        saveData();

        const isPromotion = action === "promotion";
        const heading = isPromotion ? "🎉 קידום בדרגת הצוות!" : "📉 עדכון דרגת צוות";
        const body = [
          `${member} כל הכבוד! ${isPromotion ? "קודמתם" : "דרגתכם עודכנה"} בצוות **פלאפל טייקון**.`,
          `**דרגה קודמת:** ${oldRole}`,
          `**דרגה חדשה:** ${newRole}`,
          `**עודכן על ידי:** ${interaction.user}`,
          tip ? `
💡 **טיפ אישי:**\n${tip}` : ""
        ].filter(Boolean).join("\n");
        await updatesChannel.send({ content: `${member}`, embeds: [makeEmbed(heading, body, guild)], allowedMentions: { users: [member.id] } });
        await sendLog(guild, isPromotion ? "🎉 קידום צוות" : "📉 הורדה בדרגת צוות", `משתמש: ${member}\nדרגה קודמת: ${oldRole.name}\nדרגה חדשה: ${newRole.name}\nבוצע על ידי: ${interaction.user}\nטיפ: ${tip || "לא נמסר"}`);
        return replyPrivate(interaction, `✅ ${isPromotion ? "הקידום" : "עדכון הדרגה"} של ${user} בוצע בהצלחה. הרולים עודכנו והודעה נשלחה ל־${updatesChannel}.${nicknameUpdated ? " הכינוי עודכן לפי הדרגה החדשה." : " ⚠️ הרולים עודכנו, אבל לא הצלחתי לשנות את הכינוי — בדקו הרשאת ניהול כינויים לבוט."}`);
      }
      if (["add-money", "remove-money", "reset-money"].includes(commandName)) {
        const user=interaction.options.getUser("user"); const wallet=getWallet(interaction.guild.id,user.id);
        if(commandName==="add-money") { const amount=interaction.options.getInteger("amount"); wallet.balance+=amount; saveData(); return replyPrivate(interaction,`✅ נוספו ${moneyFormat(amount)} ל־${user}. יתרה: **${moneyFormat(wallet.balance)}**`); }
        if(commandName==="remove-money") { const amount=interaction.options.getInteger("amount"); const removed=Math.min(wallet.balance,amount); wallet.balance-=removed; saveData(); return replyPrivate(interaction,`✅ הוסרו ${moneyFormat(removed)} מ־${user}. יתרה: **${moneyFormat(wallet.balance)}**`); }
        wallet.balance=0; saveData(); return replyPrivate(interaction,`✅ היתרה של ${user} אופסה.`);
      }
      if(commandName==="daily-panel") {
        const row=new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("wheel_spin").setLabel("סובב את הגלגל!").setEmoji("🎡").setStyle(ButtonStyle.Success));
        await interaction.channel.send({embeds:[makeEmbed("🎡 גלגל המזל היומי", "לחצו על הכפתור כדי לסובב את הגלגל ולזכות במטבעות!\nכל משתמש יכול לסובב פעם אחת בכל 24 שעות. אין עלות להשתתפות.", interaction.guild)],components:[row]});
        return replyPrivate(interaction,"✅ פאנל גלגל המזל פורסם!");
      }
      if(commandName==="shop-add-role") {
        const role=interaction.options.getRole("role"), price=interaction.options.getInteger("price");
        if(role.managed || role.position>=interaction.guild.members.me.roles.highest.position) return replyPrivate(interaction,"❌ הבוט לא יכול להעניק את הרול הזה. העבירו את רול הבוט מעליו.");
        db.roleShop[interaction.guild.id] ||= {}; db.roleShop[interaction.guild.id][role.id]={name:role.name,price}; saveData(); return replyPrivate(interaction,`✅ ${role} נוסף לחנות במחיר **${moneyFormat(price)}**. מזהה לרכישה: \`${role.id}\``);
      }
      if(commandName==="shop-remove-role") { const role=interaction.options.getRole("role"); if(db.roleShop[interaction.guild.id]) delete db.roleShop[interaction.guild.id][role.id]; saveData(); return replyPrivate(interaction,`✅ ${role.name} הוסר מהחנות.`); }
      if(commandName==="shop-set-price") { const role=interaction.options.getRole("role"), price=interaction.options.getInteger("price"), item=db.roleShop[interaction.guild.id]?.[role.id]; if(!item) return replyPrivate(interaction,"❌ הרול לא נמצא בחנות."); item.price=price; item.name=role.name; saveData(); return replyPrivate(interaction,`✅ המחיר של ${role} עודכן ל־**${moneyFormat(price)}**.`); }
      if(commandName==="shop-list") { const entries=Object.entries(db.roleShop[interaction.guild.id]||{}); return replyPrivate(interaction, entries.length?entries.map(([id,item])=>`• ${item.name} — ${moneyFormat(item.price)} (\`${id}\`)`).join("\n"):"החנות ריקה."); }

      if (commandName === "setup") {
        return showSetupMenu(interaction);
      }

      if (commandName === "setup-voice-rooms") {
        return setupVoiceRooms(interaction);
      }

      if (commandName === "setup-music") {
        return setupMusic(interaction);
      }

      if (commandName === "panel-voice-rooms") {
        return createVoiceRoomsPanel(interaction);
      }

      if (commandName === "panel-tickets") {
        return createTicketPanel(interaction);
      }

      if (commandName === "panel-verification") {
        return createVerifyPanel(interaction);
      }

      if (commandName === "panel-roles") {
        return createRolePanel(interaction);
      }

      if (commandName === "say") {
        const channel = interaction.options.getChannel("channel");
        const content = interaction.options.getString("message");

        if (!channel?.isTextBased()) {
          return replyPrivate(
            interaction,
            "❌ יש לבחור חדר טקסט."
          );
        }

        await interaction.deferReply({ ephemeral: true });

        await channel.send({
          content,
          allowedMentions: { parse: [] }
        });

        return replyPrivate(
          interaction,
          "✅ ההודעה נשלחה!"
        );
      }

      if (commandName === "embed") {
        const channel = interaction.options.getChannel("channel");

        if (!channel?.isTextBased()) {
          return replyPrivate(
            interaction,
            "❌ יש לבחור חדר טקסט."
          );
        }

        await interaction.deferReply({ ephemeral: true });

        await channel.send({
          embeds: [
            makeEmbed(
              interaction.options.getString("title"),
              interaction.options.getString("message"),
              interaction.guild
            )
          ],
          allowedMentions: { parse: [] }
        });

        return replyPrivate(
          interaction,
          "✅ ההודעה המעוצבת נשלחה!"
        );
      }

      if (commandName === "clear") {
        return clearMessages(interaction);
      }

      if (commandName === "giveaway") {
        return createGiveaway(interaction);
      }

      if (commandName === "giveaway-reroll") {
        return rerollGiveaway(interaction);
      }

      if (commandName === "user-info") {
        return showUserInfo(interaction);
      }

      if (commandName === "drop") {
        return createDrop(interaction);
      }

      if (commandName === "ticket-stats") {
        const scores = Object.values(db.ratings).filter(
          item =>
            !item.guildId ||
            item.guildId === interaction.guild.id
        );

        const average = scores.length
          ? (
              scores.reduce(
                (sum, item) => sum + item.score,
                0
              ) / scores.length
            ).toFixed(2)
          : "אין עדיין דירוגים";

        const tickets = Object.values(db.tickets).filter(
          item => item.guildId === interaction.guild.id
        );

        const openTickets = tickets.filter(
          item => !item.closed
        ).length;

        const closedTickets = tickets.filter(
          item => item.closed
        ).length;

        return interaction.reply({
          embeds: [
            makeEmbed(
              "📊 נתוני טיקטים ושירות",
              [
                `🎫 טיקטים בסך הכול: **${tickets.length}**`,
                `🟢 טיקטים פתוחים: **${openTickets}**`,
                `🔒 טיקטים סגורים: **${closedTickets}**`,
                `⭐ מספר דירוגים: **${scores.length}**`,
                `📈 ממוצע דירוגים: **${average}**`
              ].join("\n"),
              interaction.guild
            )
          ],
          ephemeral: true
        });
      }
    }

    // ===============================================
    // STRING SELECT MENUS
    // ===============================================

    if (interaction.isStringSelectMenu()) {
      if (interaction.customId === "setup_choose_setting") {
        return showSetupPicker(
          interaction,
          interaction.values[0]
        );
      }

      if (interaction.customId === "ticket_select") {
        return createTicket(
          interaction,
          interaction.values[0]
        );
      }

      if (interaction.customId === "role_panel_select") {
        return giveSelectedRole(interaction);
      }
    }

    // ===============================================
    // CHANNEL SELECT MENU
    // ===============================================

    if (
      interaction.isChannelSelectMenu() &&
      interaction.customId.startsWith("setup_channel|")
    ) {
      const setting = interaction.customId.split("|")[1];
      const selectedId = interaction.values[0];

      getConfig(interaction.guild.id)[setting] = selectedId;
      saveData();

      await interaction.update({
        embeds: [
          makeEmbed(
            "✅ ההגדרה נשמרה",
            `${configOptions.find(item => item.value === setting)?.label || setting} עודכן ל־<#${selectedId}>.`,
            interaction.guild
          )
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("setup_back")
              .setLabel("חזרה להגדרות")
              .setEmoji("↩️")
              .setStyle(ButtonStyle.Secondary)
          )
        ]
      });

      return;
    }

    // ===============================================
    // ROLE SELECT MENU
    // ===============================================

    if (
      interaction.isRoleSelectMenu() &&
      interaction.customId.startsWith("setup_role|")
    ) {
      const setting = interaction.customId.split("|")[1];
      const selectedId = interaction.values[0];

      getConfig(interaction.guild.id)[setting] = selectedId;
      saveData();

      await interaction.update({
        embeds: [
          makeEmbed(
            "✅ ההגדרה נשמרה",
            `${configOptions.find(item => item.value === setting)?.label || setting} עודכן ל־<@&${selectedId}>.`,
            interaction.guild
          )
        ],
        components: [
          new ActionRowBuilder().addComponents(
            new ButtonBuilder()
              .setCustomId("setup_back")
              .setLabel("חזרה להגדרות")
              .setEmoji("↩️")
              .setStyle(ButtonStyle.Secondary)
          )
        ]
      });

      return;
    }

    // ===============================================
    // ADD STAFF TO TICKET — MODAL SUBMIT
    // ===============================================

    if (
      interaction.isModalSubmit() &&
      interaction.customId.startsWith("ticket_add_staff_modal|")
    ) {
      const ticketChannelId = interaction.customId.split("|")[1];
      const ticket = db.tickets[ticketChannelId];

      if (
        !ticket ||
        ticket.closed ||
        interaction.channelId !== ticketChannelId
      ) {
        return replyPrivate(
          interaction,
          "❌ הטיקט לא נמצא או שהוא כבר סגור."
        );
      }

      if (!isStaff(interaction.member)) {
        return replyPrivate(
          interaction,
          "❌ רק צוות מורשה יכול להוסיף איש צוות לטיקט."
        );
      }

      const staffId = interaction.fields
        .getTextInputValue("ticket_staff_user_id")
        .trim();

      if (!/^\d{17,20}$/.test(staffId)) {
        return replyPrivate(
          interaction,
          "❌ מזהה המשתמש אינו תקין. בדקו שהעתקתם את ה-ID הנכון."
        );
      }

      const staffMember = await interaction.guild.members
        .fetch(staffId)
        .catch(() => null);

      if (!staffMember) {
        return replyPrivate(
          interaction,
          "❌ לא מצאתי משתמש כזה בשרת."
        );
      }

      if (!isStaff(staffMember)) {
        return replyPrivate(
          interaction,
          "❌ המשתמש שציינתם אינו חבר צוות מורשה בשרת."
        );
      }

      const ticketChannel = await interaction.guild.channels
        .fetch(ticketChannelId)
        .catch(() => null);

      if (!ticketChannel?.isTextBased()) {
        return replyPrivate(
          interaction,
          "❌ לא הצלחתי למצוא את חדר הטיקט."
        );
      }

      try {
        await ticketChannel.permissionOverwrites.edit(
          staffMember.id,
          {
            ViewChannel: true,
            SendMessages: true,
            ReadMessageHistory: true,
            AttachFiles: true
          },
          {
            reason: `איש צוות נוסף לטיקט על ידי ${interaction.user.tag}`
          }
        );

        await ticketChannel.send({
          embeds: [
            makeEmbed(
              "👥 איש צוות נוסף לטיקט",
              `${staffMember} קיבל גישה לטיקט על ידי ${interaction.user}.`,
              interaction.guild
            )
          ],
          allowedMentions: {
            users: [staffMember.id]
          }
        });

        return replyPrivate(
          interaction,
          `✅ ${staffMember.user.tag} נוסף לטיקט בהצלחה.`
        );
      } catch (error) {
        console.error("❌ שגיאה בהוספת איש צוות לטיקט:", error);

        return replyPrivate(
          interaction,
          "❌ לא הצלחתי להוסיף את איש הצוות. בדקו את הרשאות הבוט."
        );
      }
    }

    if (!interaction.isButton()) return;

    const id = interaction.customId;
    if (id.startsWith("modreq|")) {
      if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) && !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
        return replyPrivate(interaction, "❌ רק הנהלת השרת יכולה לאשר או לדחות בקשות.");
      }
      const [, decision, requestId] = id.split("|");
      const request = db.modRequests[requestId];
      if (!request || request.guildId !== interaction.guild.id || request.status !== "pending") {
        return replyPrivate(interaction, "❌ הבקשה לא קיימת או שכבר טופלה.");
      }
      if (decision === "deny") {
        request.status = "denied"; request.resolvedBy = interaction.user.id; request.resolvedAt = Date.now(); saveData();
        await interaction.update({ embeds: [makeEmbed("❌ הבקשה נדחתה", `הבקשה נדחתה על ידי <@${interaction.user.id}>.\nמבקש: <@${request.actorId}>\nמשתמש: <@${request.targetId}>`, interaction.guild)], components: [] });
        await sendLog(interaction.guild, "❌ בקשת ענישה נדחתה", `הנהלה: ${interaction.user.tag}\nמבקש: <@${request.actorId}>\nיעד: <@${request.targetId}>\nפעולה: ${request.action}\nסיבה: ${request.reason}`);
        return;
      }
      try {
        const member = await interaction.guild.members.fetch(request.targetId).catch(() => null);
        if (request.action === "kick") {
          if (!member?.kickable) return replyPrivate(interaction, "❌ הבוט לא יכול לבצע קיק למשתמש הזה. בדקו היררכיית תפקידים.");
          await member.kick(`אושר על ידי ${interaction.user.tag}. מבקש: ${request.actorId}. סיבה: ${request.reason}`);
        } else if (request.action === "ban") {
          if (member && !member.bannable) return replyPrivate(interaction, "❌ הבוט לא יכול לבצע באן למשתמש הזה. בדקו היררכיית תפקידים.");
          await interaction.guild.members.ban(request.targetId, { reason: `אושר על ידי ${interaction.user.tag}. מבקש: ${request.actorId}. סיבה: ${request.reason}` });
        }
        request.status = "approved"; request.resolvedBy = interaction.user.id; request.resolvedAt = Date.now(); saveData();
        await interaction.update({ embeds: [makeEmbed("✅ הבקשה אושרה והפעולה בוצעה", `**פעולה:** ${request.action === "kick" ? "קיק" : "באן"}\n**משתמש:** <@${request.targetId}>\n**מבקש:** <@${request.actorId}>\n**אושר על ידי:** <@${interaction.user.id}>\n**סיבה:** ${request.reason}`, interaction.guild)], components: [] });
        await sendLog(interaction.guild, "🛡️ בקשת ענישה אושרה ובוצעה", `הנהלה: ${interaction.user.tag}\nמבקש: <@${request.actorId}>\nיעד: <@${request.targetId}>\nפעולה: ${request.action}\nסיבה: ${request.reason}`);
      } catch (error) { console.error("Moderation approval failed:", error); return replyPrivate(interaction, "❌ הביצוע נכשל. בדקו הרשאות והיררכיית תפקידים של הבוט."); }
      return;
    }
    if (id === "wheel_spin" || id.startsWith("rps|") || id.startsWith("bj|")) return handleEconomyInteraction(interaction);

    // ===============================================
    // BACK TO SETUP
    // ===============================================

    if (id === "setup_back") {
      return showSetupMenu(interaction, true);
    }

    // ===============================================
    // TEMPORARY VOICE ROOM CONTROLS
    // ===============================================

    if (id === "voice_room_open") {
      return controlVoiceRoom(interaction, true);
    }

    if (id === "voice_room_close") {
      return controlVoiceRoom(interaction, false);
    }

    // ===============================================
    // VERIFICATION — ANTI-DUPLICATE
    // ===============================================

    if (id === "verify_member") {
      const lockKey =
        `${interaction.guild.id}:${interaction.user.id}`;

      if (verificationLocks.has(lockKey)) {
        return replyPrivate(
          interaction,
          "⏳ האימות שלך כבר מתבצע."
        );
      }

      verificationLocks.add(lockKey);

      try {
        const config = getConfig(interaction.guild.id);

        if (!config.memberRole) {
          return replyPrivate(
            interaction,
            "❌ קודם הגדירו תפקיד אימות דרך /setup."
          );
        }

        const role = await interaction.guild.roles
          .fetch(config.memberRole)
          .catch(() => null);

        if (!role) {
          return replyPrivate(
            interaction,
            "❌ תפקיד האימות לא נמצא."
          );
        }

        if (interaction.member.roles.cache.has(role.id)) {
          return replyPrivate(
            interaction,
            "✅ אתם כבר מאומתים!"
          );
        }

        const botMember = interaction.guild.members.me;

        if (
          !botMember ||
          !botMember.permissions.has(
            PermissionFlagsBits.ManageRoles
          ) ||
          role.managed ||
          role.position >= botMember.roles.highest.position
        ) {
          return replyPrivate(
            interaction,
            "❌ הבוט לא יכול להעניק את תפקיד האימות. בדקו הרשאות וסדר רולים."
          );
        }

        await interaction.member.roles.add(role);

        db.verified[
          `${interaction.guild.id}:${interaction.user.id}`
        ] = Date.now();

        saveData();

        await sendLog(
          interaction.guild,
          "🛡️ אימות משתמש",
          `${interaction.user.tag} השלים אימות.`
        );

        return replyPrivate(
          interaction,
          "✅ האימות הושלם! ברוכים הבאים לקהילה 🟠"
        );
      } finally {
        verificationLocks.delete(lockKey);
      }
    }

    // ===============================================
    // TICKET CLOSE
    // ===============================================

    if (id === "ticket_close") {
      return closeTicket(interaction);
    }

    // ===============================================
    // ADD STAFF TO TICKET — OPEN MODAL
    // ===============================================

    if (id === "ticket_add_staff") {
      const ticket = db.tickets[interaction.channel.id];

      if (!ticket || ticket.closed) {
        return replyPrivate(
          interaction,
          "❌ הטיקט לא נמצא או שהוא כבר סגור."
        );
      }

      if (!isStaff(interaction.member)) {
        return replyPrivate(
          interaction,
          "❌ רק צוות מורשה יכול להוסיף איש צוות לטיקט."
        );
      }

      const modal = new ModalBuilder()
        .setCustomId(
          `ticket_add_staff_modal|${interaction.channel.id}`
        )
        .setTitle("הוספת איש צוות לטיקט");

      const userIdInput = new TextInputBuilder()
        .setCustomId("ticket_staff_user_id")
        .setLabel("מזהה המשתמש (User ID)")
        .setPlaceholder("הכניסו את מזהה המשתמש של איש הצוות")
        .setStyle(TextInputStyle.Short)
        .setMinLength(17)
        .setMaxLength(20)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(userIdInput)
      );

      return interaction.showModal(modal);
    }

    // ===============================================
    // TICKET CLAIM
    // ===============================================

    if (id === "ticket_claim") {
      const channel = interaction.channel;
      const ticket = db.tickets[channel.id];

      if (!ticket || ticket.closed) {
        return replyPrivate(
          interaction,
          "❌ הטיקט לא פתוח."
        );
      }

      if (!isStaff(interaction.member)) {
        return replyPrivate(
          interaction,
          "❌ רק צוות מורשה יכול לקחת טיקט."
        );
      }

      if (ticket.claimedBy) {
        return replyPrivate(
          interaction,
          `הטיקט כבר בטיפול של <@${ticket.claimedBy}>.`
        );
      }

      if (ticketClaimLocks.has(channel.id)) {
        return replyPrivate(
          interaction,
          "⏳ מישהו כבר לוקח את הטיקט. נסו שוב בעוד רגע."
        );
      }

      ticketClaimLocks.add(channel.id);

      try {
        if (ticket.claimedBy) {
          return replyPrivate(
            interaction,
            `הטיקט כבר בטיפול של <@${ticket.claimedBy}>.`
          );
        }

        ticket.claimedBy = interaction.user.id;
        saveData();

        const updatedClaimButtons = new ActionRowBuilder()
          .addComponents(
            new ButtonBuilder()
              .setCustomId("ticket_claim")
              .setLabel("הטיקט נלקח")
              .setEmoji("🛡️")
              .setStyle(ButtonStyle.Secondary)
              .setDisabled(true),

            new ButtonBuilder()
              .setCustomId("ticket_close")
              .setLabel("סגירת טיקט")
              .setEmoji("🔒")
              .setStyle(ButtonStyle.Danger)
          );

        const updatedAddStaffButton = new ActionRowBuilder()
          .addComponents(
            new ButtonBuilder()
              .setCustomId("ticket_add_staff")
              .setLabel("הוספת איש צוות")
              .setEmoji("👥")
              .setStyle(ButtonStyle.Secondary)
          );

        await interaction.message.edit({
          components: [
            updatedClaimButtons,
            updatedAddStaffButton
          ]
        });

        await channel.send({
          embeds: [
            makeEmbed(
              "🛡️ הטיקט נלקח לטיפול",
              `איש הצוות ${interaction.user} מטפל כעת בפנייה.`,
              interaction.guild
            )
          ]
        });

        return replyPrivate(
          interaction,
          "✅ הטיקט הועבר לטיפולך."
        );
      } finally {
        ticketClaimLocks.delete(channel.id);
      }
    }

    // ===============================================
    // GIVEAWAY JOIN — LIVE PARTICIPANT COUNTER
    // ===============================================

    if (id === "giveaway_join") {
      const messageId = interaction.message.id;
      const giveaway = db.giveaways[messageId];

      if (!giveaway) {
        return replyPrivate(
          interaction,
          "❌ ההגרלה לא נמצאה."
        );
      }

      if (giveaway.ended || Date.now() >= giveaway.endsAt) {
        return replyPrivate(
          interaction,
          "❌ ההגרלה הסתיימה."
        );
      }

      if (!Array.isArray(giveaway.participants)) {
        giveaway.participants = [];
      }

      if (giveaway.participants.includes(interaction.user.id)) {
        return replyPrivate(
          interaction,
          "⚠️ כבר נרשמת להגרלה הזאת!"
        );
      }

      giveaway.participants.push(interaction.user.id);
      saveData();

      const previousUpdate =
        giveawayUpdateQueues.get(messageId) || Promise.resolve();

      const currentUpdate = previousUpdate
        .catch(() => null)
        .then(async () => {
          const currentGiveaway = db.giveaways[messageId];

          if (!currentGiveaway) return;

          const giveawayMessage = await interaction.channel.messages
            .fetch(messageId)
            .catch(() => null);

          if (!giveawayMessage || !giveawayMessage.embeds[0]) {
            return;
          }

          const embed = EmbedBuilder.from(
            giveawayMessage.embeds[0]
          );

          const description = embed.data.description || "";

          const newDescription = /👥\s*משתתפים:\s*\d+/.test(description)
            ? description.replace(
                /👥\s*משתתפים:\s*\d+/,
                `👥 משתתפים: ${currentGiveaway.participants.length}`
              )
            : `${description}\n👥 משתתפים: ${currentGiveaway.participants.length}`;

          embed.setDescription(newDescription);

          await giveawayMessage.edit({
            embeds: [embed]
          });
        });

      giveawayUpdateQueues.set(messageId, currentUpdate);

      try {
        await currentUpdate;
      } catch (error) {
        console.error(
          "❌ שגיאה בעדכון מספר משתתפי ההגרלה:",
          error.message
        );
      } finally {
        if (giveawayUpdateQueues.get(messageId) === currentUpdate) {
          giveawayUpdateQueues.delete(messageId);
        }
      }

      return replyPrivate(
        interaction,
        `🎉 נרשמת בהצלחה להגרלה!\n👥 מספר המשתתפים כרגע: **${giveaway.participants.length}**`
      );
    }

    // ===============================================
    // DROP CLAIM — ANTI-DUPLICATE
    // ===============================================

    if (id === "drop_claim") {
      const messageId = interaction.message.id;
      const drop = db.drops[messageId];

      if (!drop) {
        return replyPrivate(
          interaction,
          "❌ הדרופ לא נמצא."
        );
      }

      if (drop.claimedBy) {
        return replyPrivate(
          interaction,
          "❌ מישהו כבר זכה בדרופ הזה."
        );
      }

      if (dropClaimLocks.has(messageId)) {
        return replyPrivate(
          interaction,
          "⏳ מישהו כבר מממש את הדרופ."
        );
      }

      dropClaimLocks.add(messageId);

      try {
        if (drop.claimedBy) {
          return replyPrivate(
            interaction,
            "❌ מישהו כבר זכה בדרופ הזה."
          );
        }

        drop.claimedBy = interaction.user.id;
        saveData();

        await interaction.message.edit({
          embeds: [
            makeEmbed(
              "🏆 הדרופ מומש!",
              `🎁 פרס: ${drop.prize}\n🥳 הזוכה: ${interaction.user}`,
              interaction.guild
            )
          ],
          components: []
        });

        await sendLog(
          interaction.guild,
          "🎁 דרופ מומש",
          `${interaction.user.tag} זכה בדרופ: ${drop.prize}`
        );

        return replyPrivate(
          interaction,
          "🏆 זכית בדרופ! פנה לצוות לקבלת הפרס."
        );
      } finally {
        dropClaimLocks.delete(messageId);
      }
    }

    // ===============================================
    // SERVICE RATING
    // ===============================================

    if (id.startsWith("rate_")) {
      const parts = id.split("_");
      const channelId = parts[1];
      const score = Number(parts[2]);

      if (
        !Number.isInteger(score) ||
        score < 1 ||
        score > 5
      ) {
        return replyPrivate(
          interaction,
          "❌ דירוג לא תקין."
        );
      }

      return rateTicket(
        interaction,
        channelId,
        score
      );
    }
  } catch (error) {
    console.error("❌ שגיאה באינטראקציה:", error);

    if (interaction.isRepliable()) {
      await replyPrivate(
        interaction,
        "❌ אירעה שגיאה. בדקו את הגדרות הבוט ונסו שוב."
      );
    }
  }
});

// =====================================================
// ERROR HANDLING
// =====================================================

client.on("error", error => {
  console.error("❌ שגיאת Discord:", error);
});

process.on("unhandledRejection", error => {
  console.error("❌ שגיאה לא מטופלת:", error);
});

process.on("uncaughtException", error => {
  console.error("❌ שגיאה קריטית:", error);
});

// =====================================================
// LOGIN
// =====================================================

client.login(TOKEN);
