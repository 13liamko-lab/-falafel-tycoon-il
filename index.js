// ================================================
// 🍟 פלאפל טייקון - IL
// Tycoon Falafel - IL
// Discord.js v14 | Node.js 22
// ================================================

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
  ChannelType,
  PermissionFlagsBits,
  AuditLogEvent
} = require("discord.js");

const fs = require("node:fs");
const path = require("node:path");

// ================================================
// ⚙️ הגדרות
// ================================================

const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const BRAND = "פלאפל טייקון - IL";
const BIO = "Tycoon Falafel - IL";
const COLOR = 0x8B5CF6;

const DATA_DIR = process.env.DATA_DIR || __dirname;
const DATA_FILE = path.join(DATA_DIR, "falafel-data.json");

if (!TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error(
    "❌ חסרים משתני סביבה: DISCORD_TOKEN, CLIENT_ID, GUILD_ID"
  );
  process.exit(1);
}

// ================================================
// 💾 שמירת נתונים
// ================================================

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadData() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    }
  } catch (error) {
    console.error("שגיאה בטעינת הנתונים:", error.message);
  }

  return {
    config: {},
    tickets: {},
    ratings: {},
    giveaways: {},
    drops: {},
    verified: {},
    spam: {}
  };
}

let db = loadData();
let saveTimer;

function saveData() {
  clearTimeout(saveTimer);

  saveTimer = setTimeout(() => {
    try {
      const temp = DATA_FILE + ".tmp";

      fs.writeFileSync(temp, JSON.stringify(db, null, 2));
      fs.renameSync(temp, DATA_FILE);
    } catch (error) {
      console.error("שגיאה בשמירת הנתונים:", error.message);
    }
  }, 250);
}

function getConfig(guildId) {
  if (!db.config[guildId]) {
    db.config[guildId] = {
      welcomeChannel: "",
      logChannel: "",
      ticketCategory: "",
      ticketPanelChannel: "",
      verifyChannel: "",
      memberRole: "",
      staffRole: "",
      securityChannel: "",
      boostChannel: "",
      ratingChannel: ""
    };
  }

  return db.config[guildId];
}

// ================================================
// 🤖 יצירת הבוט
// ================================================

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildModeration
  ],
  partials: [
    Partials.Channel,
    Partials.Message,
    Partials.GuildMember
  ]
});

const cooldowns = new Map();
const activeTickets = new Map();
const spamMessages = new Map();
const runningTimers = new Map();

// ================================================
// 🖼️ עיצוב אחיד
// ================================================

function makeEmbed(title, description, guild) {
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(title)
    .setDescription(description)
    .setFooter({
      text: BRAND,
      iconURL: client.user.displayAvatarURL()
    })
    .setTimestamp();

  if (guild && guild.iconURL()) {
    embed.setThumbnail(guild.iconURL({ size: 128 }));
  }

  return embed;
}

async function sendLog(guild, title, description) {
  try {
    const config = getConfig(guild.id);

    if (!config.logChannel) return;

    const channel = await guild.channels
      .fetch(config.logChannel)
      .catch(() => null);

    if (!channel || !channel.isTextBased()) return;

    await channel.send({
      embeds: [
        makeEmbed(title, description, guild)
      ]
    });
  } catch (error) {
    console.error("שגיאה בשליחת לוג:", error.message);
  }
}

async function sendSecurityLog(guild, title, description) {
  try {
    const config = getConfig(guild.id);

    const channelId =
      config.securityChannel || config.logChannel;

    if (!channelId) return;

    const channel = await guild.channels
      .fetch(channelId)
      .catch(() => null);

    if (!channel || !channel.isTextBased()) return;

    await channel.send({
      embeds: [
        makeEmbed(title, description, guild)
      ]
    });
  } catch (error) {
    console.error("שגיאה בלוג אבטחה:", error.message);
  }
}

function isAdmin(member) {
  return member.permissions.has(
    PermissionFlagsBits.Administrator
  );
}

function isStaff(member) {
  const config = getConfig(member.guild.id);

  return (
    isAdmin(member) ||
    (
      config.staffRole &&
      member.roles.cache.has(config.staffRole)
    )
  );
}

async function replyPrivate(interaction, text) {
  const payload = {
    content: text,
    ephemeral: true
  };

  if (interaction.replied || interaction.deferred) {
    return interaction.followUp(payload);
  }

  return interaction.reply(payload);
}

// ================================================
// 📋 פקודות הבוט
// ================================================

const commands = [

  new SlashCommandBuilder()
    .setName("panel-tickets")
    .setDescription("יצירת פאנל הטיקטים")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("panel-verification")
    .setDescription("יצירת פאנל אימות")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    ),

  new SlashCommandBuilder()
    .setName("config")
    .setDescription("הגדרת חדרים ותפקידים לבוט")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addStringOption(option =>
      option
        .setName("setting")
        .setDescription("ההגדרה שרוצים לשנות")
        .setRequired(true)
        .addChoices(
          { name: "חדר וולקאם", value: "welcomeChannel" },
          { name: "חדר לוגים", value: "logChannel" },
          { name: "קטגוריית טיקטים", value: "ticketCategory" },
          { name: "תפקיד חבר מאומת", value: "memberRole" },
          { name: "תפקיד צוות", value: "staffRole" },
          { name: "חדר אבטחה", value: "securityChannel" },
          { name: "חדר בוסטים", value: "boostChannel" },
          { name: "חדר דירוגים", value: "ratingChannel" }
        )
    )
    .addStringOption(option =>
      option
        .setName("id")
        .setDescription("המזהה של החדר או התפקיד")
        .setRequired(true)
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
        .setDescription("החדר שאליו תישלח ההודעה")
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
    .setDescription("שליחת הודעה מעוצבת")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.Administrator
    )
    .addChannelOption(option =>
      option
        .setName("channel")
        .setDescription("החדר לפרסום")
        .setRequired(true)
    )
    .addStringOption(option =>
      option
        .setName("title")
        .setDescription("כותרת ההודעה")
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
    .setName("giveaway")
    .setDescription("יצירת הגרלה")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )
    .addStringOption(option =>
      option
        .setName("prize")
        .setDescription("הפרס בהגרלה")
        .setRequired(true)
        .setMaxLength(200)
    )
    .addIntegerOption(option =>
      option
        .setName("minutes")
        .setDescription("משך ההגרלה בדקות")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(10080)
    )
    .addIntegerOption(option =>
      option
        .setName("winners")
        .setDescription("מספר הזוכים")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(20)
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
        .setDescription("מה מקבלים בדרופ")
        .setRequired(true)
        .setMaxLength(200)
    ),

  new SlashCommandBuilder()
    .setName("ticket-stats")
    .setDescription("צפייה בדירוגי השירות")
    .setDefaultMemberPermissions(
      PermissionFlagsBits.ManageGuild
    )

].map(command => command.toJSON());

// ================================================
// 🚀 רישום פקודות
// ================================================

client.once("ready", async () => {
  console.log(`🍟 ${BRAND} הופעל!`);
  console.log(`🤖 מחובר בתור ${client.user.tag}`);
  console.log(`📝 ביו: ${BIO}`);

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
    const rest = new REST({ version: "10" })
      .setToken(TOKEN);

    await rest.put(
      Routes.applicationGuildCommands(
        CLIENT_ID,
        GUILD_ID
      ),
      { body: commands }
    );

    console.log("✅ הפקודות נרשמו בהצלחה!");
  } catch (error) {
    console.error("שגיאה ברישום פקודות:", error);
  }
});

// ================================================
// 👋 מערכת וולקאם ובוסט
// ================================================

client.on("guildMemberAdd", async member => {
  const config = getConfig(member.guild.id);

  if (config.welcomeChannel) {
    const channel = await member.guild.channels
      .fetch(config.welcomeChannel)
      .catch(() => null);

    if (channel && channel.isTextBased()) {
      const embed = makeEmbed(
        "🍟 ברוכים הבאים לפלאפל טייקון!",
        [
          `👋 ברוך הבא ${member}!`,
          "",
          "אנחנו שמחים שהצטרפת לקהילה שלנו.",
          "📜 קרא את החוקים והשלם את תהליך האימות.",
          "",
          `👥 מספר חברים: ${member.guild.memberCount}`,
          "",
          "💜 שיהיה לך כיף בקהילה!"
        ].join("\n"),
        member.guild
      );

      embed.setThumbnail(
        member.user.displayAvatarURL({ size: 256 })
      );

      await channel.send({
        embeds: [embed]
      });
    }
  }

  await sendLog(
    member.guild,
    "👋 משתמש הצטרף",
    `${member.user.tag} הצטרף לשרת.\nמזהה: ${member.id}`
  );
});

client.on("guildMemberRemove", async member => {
  await sendLog(
    member.guild,
    "🚪 משתמש עזב",
    `${member.user.tag} עזב את השרת.`
  );
});

client.on("guildMemberUpdate", async (oldMember, newMember) => {
  const hadBoost = Boolean(oldMember.premiumSince);
  const hasBoost = Boolean(newMember.premiumSince);

  if (hadBoost || !hasBoost) return;

  const config = getConfig(newMember.guild.id);

  if (!config.boostChannel) return;

  const channel = await newMember.guild.channels
    .fetch(config.boostChannel)
    .catch(() => null);

  if (!channel || !channel.isTextBased()) return;

  await channel.send({
    embeds: [
      makeEmbed(
        "💎 תודה על הבוסט!",
        [
          `תודה ענקית ל־${newMember} על הבוסט!`,
          "",
          "💜 התמיכה שלך עוזרת לקהילת פלאפל טייקון לגדול.",
          "🍟 מעריכים אותך מאוד!"
        ].join("\n"),
        newMember.guild
      )
    ]
  });

  await sendLog(
    newMember.guild,
    "💎 בוסט חדש",
    `${newMember.user.tag} נתן בוסט לשרת.`
  );
});

// ================================================
// 🛡️ מערכת אימות
// ================================================

async function createVerifyPanel(interaction) {
  const embed = makeEmbed(
    "🛡️ אימות משתמשים",
    [
      "ברוכים הבאים לקהילת פלאפל טייקון!",
      "",
      "כדי לקבל גישה לחדרים המיועדים לחברים מאומתים:",
      "",
      "1️⃣ לחצו על הכפתור למטה.",
      "2️⃣ הבוט יבדוק את הבקשה.",
      "3️⃣ תקבלו את תפקיד החבר המאומת.",
      "",
      "💜 ברוכים הבאים לקהילה!"
    ].join("\n"),
    interaction.guild
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("verify_member")
      .setLabel("אימות משתמש")
      .setEmoji("🛡️")
      .setStyle(ButtonStyle.Success)
  );

  await interaction.channel.send({
    embeds: [embed],
    components: [row]
  });

  await replyPrivate(interaction, "✅ פאנל האימות נשלח!");
}

// ================================================
// 🎫 מערכת טיקטים
// ================================================

const ticketTypes = [
  {
    label: "בחינה לצוות",
    value: "staff_application",
    emoji: "🛡️",
    description: "הגשת מועמדות להצטרפות לצוות"
  },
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
    description: "דיווח על משתמש בשרת"
  }
];

async function createTicketPanel(interaction) {
  const embed = makeEmbed(
    "🎫 מרכז התמיכה — פלאפל טייקון",
    [
      "צריכים עזרה? אנחנו כאן בשבילכם!",
      "",
      "בחרו את סוג הפנייה מהתפריט למטה.",
      "",
      "🛡️ בחינה לצוות",
      "❓ שאלה",
      "🐛 דיווח על באג",
      "🚨 דיווח על משתמש",
      "",
      "💜 הצוות שלנו ישמח לעזור."
    ].join("\n"),
    interaction.guild
  );

  const menu = new StringSelectMenuBuilder()
    .setCustomId("ticket_select")
    .setPlaceholder("בחרו את סוג הפנייה...")
    .addOptions(ticketTypes);

  await interaction.channel.send({
    embeds: [embed],
    components: [
      new ActionRowBuilder().addComponents(menu)
    ]
  });

  await replyPrivate(interaction, "✅ פאנל הטיקטים נשלח!");
}

async function createTicket(interaction, type) {
  const guild = interaction.guild;
  const user = interaction.user;
  const config = getConfig(guild.id);

  const key = `${guild.id}:${user.id}`;

  if (activeTickets.has(key)) {
    return replyPrivate(
      interaction,
      "❌ כבר יש לך טיקט פתוח!"
    );
  }

  const existing = Object.values(db.tickets).find(
    ticket =>
      ticket.guildId === guild.id &&
      ticket.userId === user.id &&
      !ticket.closed
  );

  if (existing) {
    const oldChannel = await guild.channels
      .fetch(existing.channelId)
      .catch(() => null);

    if (oldChannel) {
      activeTickets.set(key, existing.channelId);

      return replyPrivate(
        interaction,
        `❌ כבר יש לך טיקט פתוח: ${oldChannel}`
      );
    }
  }

  const selected = ticketTypes.find(
    item => item.value === type
  );

  if (!selected) return;

  const channelName =
    `טיקט-${type}-${user.username}`
      .toLowerCase()
      .replace(/[^a-z0-9\u0590-\u05ff-]/g, "")
      .slice(0, 90);

  const permissionOverwrites = [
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
    permissionOverwrites.push({
      id: config.staffRole,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.AttachFiles
      ]
    });
  }

  const options = {
    name: channelName,
    type: ChannelType.GuildText,
    permissionOverwrites,
    topic: `פונה: ${user.id} | סוג: ${type}`
  };

  if (config.ticketCategory) {
    options.parent = config.ticketCategory;
  }

  const channel = await guild.channels.create(options);

  activeTickets.set(key, channel.id);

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

  const embed = makeEmbed(
    `🎫 ${selected.label}`,
    [
      `שלום ${user}!`,
      "",
      `סוג הפנייה: **${selected.label}**`,
      "תארו את הפנייה שלכם בצורה ברורה.",
      "",
      "🛡️ איש צוות יגיע לעזור בהקדם.",
      "🔒 בסיום הטיפול ניתן לסגור את הטיקט."
    ].join("\n"),
    guild
  );

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("ticket_claim")
      .setLabel("קח לטיפול")
      .setEmoji("🛡️")
      .setStyle(ButtonStyle.Primary),

    new ButtonBuilder()
      .setCustomId("ticket_close")
      .setLabel("סגור טיקט")
      .setEmoji("🔒")
      .setStyle(ButtonStyle.Danger)
  );

  await channel.send({
    content: `${user}`,
    embeds: [embed],
    components: [row]
  });

  await replyPrivate(
    interaction,
    `✅ הטיקט שלך נפתח: ${channel}`
  );

  await sendLog(
    guild,
    "🎫 טיקט חדש",
    `משתמש: ${user.tag}\nסוג: ${selected.label}\nחדר: ${channel}`
  );
}

// ================================================
// 📑 תמלול וסגירת טיקט
// ================================================

async function buildTranscript(channel) {
  const messages = [];
  let before;

  for (let page = 0; page < 20; page++) {
    const batch = await channel.messages.fetch({
      limit: 100,
      ...(before ? { before } : {})
    }).catch(() => null);

    if (!batch || batch.size === 0) break;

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

    for (const embed of message.embeds) {
      transcript +=
        `הודעה מעוצבת: ${embed.title || ""}\n`;
    }

    transcript += "\n";
  }

  return Buffer.from(transcript, "utf8");
}

async function closeTicket(interaction) {
  const channel = interaction.channel;
  const ticket = db.tickets[channel.id];

  if (!ticket || ticket.closed) {
    return replyPrivate(
      interaction,
      "❌ הטיקט הזה לא רשום כטיקט פתוח."
    );
  }

  const member = interaction.member;
  const owner = ticket.userId === interaction.user.id;

  if (!owner && !isStaff(member)) {
    return replyPrivate(
      interaction,
      "❌ רק פותח הטיקט או איש צוות מורשה יכולים לסגור אותו."
    );
  }

  await interaction.reply({
    content: "🔒 הטיקט נסגר. יוצר תמלול ושולח לוגים...",
    ephemeral: true
  });

  const transcript = await buildTranscript(channel);

  const guild = interaction.guild;
  const config = getConfig(guild.id);

  if (config.logChannel) {
    const logChannel = await guild.channels
      .fetch(config.logChannel)
      .catch(() => null);

    if (logChannel && logChannel.isTextBased()) {
      await logChannel.send({
        embeds: [
          makeEmbed(
            "📑 טיקט נסגר",
            [
              `פותח הטיקט: <@${ticket.userId}>`,
              `סוג הפנייה: ${ticket.type}`,
              `נסגר על ידי: ${interaction.user}`,
              `משך הטיפול: ${Math.round(
                (Date.now() - ticket.openedAt) / 60000
              )} דקות`,
              "",
              "התמלול מצורף להודעה."
            ].join("\n"),
            guild
          )
        ],
        files: [
          {
            attachment: transcript,
            name: `transcript-${channel.id}.txt`
          }
        ]
      });
    }
  }

  ticket.closed = true;
  ticket.closedAt = Date.now();
  ticket.closedBy = interaction.user.id;

  activeTickets.delete(`${guild.id}:${ticket.userId}`);

  saveData();

  // שליחת בקשת דירוג בפרטי
  const user = await client.users
    .fetch(ticket.userId)
    .catch(() => null);

  if (user) {
    const row = new ActionRowBuilder();

    for (let score = 1; score <= 5; score++) {
      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`rate_${channel.id}_${score}`)
          .setLabel("⭐".repeat(score))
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
          [
            "הטיקט שלך נסגר בהצלחה.",
            "",
            "נשמח אם תדרג את השירות שקיבלת מהצוות.",
            "בחר דירוג בין כוכב אחד לחמישה כוכבים.",
            "",
            "💜 המשוב שלך עוזר לנו להשתפר!"
          ].join("\n"),
          guild
        )
      ],
      components: [row]
    }).catch(() => null);
  }

  setTimeout(async () => {
    await channel.delete("הטיקט נסגר").catch(() => null);
  }, 5000);
}

// ================================================
// ⭐ דירוג שירות
// ================================================

async function rateTicket(interaction, channelId, score) {
  const ticket = db.tickets[channelId];

  if (!ticket) {
    return replyPrivate(interaction, "❌ הטיקט לא נמצא.");
  }

  if (ticket.userId !== interaction.user.id) {
    return replyPrivate(
      interaction,
      "❌ רק פותח הטיקט יכול לדרג את השירות."
    );
  }

  if (!ticket.closed) {
    return replyPrivate(
      interaction,
      "❌ אפשר לדרג רק לאחר סגירת הטיקט."
    );
  }

  if (db.ratings[channelId]) {
    return replyPrivate(
      interaction,
      "כבר דירגת את השירות בטיקט הזה. תודה! 💜"
    );
  }

  db.ratings[channelId] = {
    userId: interaction.user.id,
    score,
    ratedAt: Date.now()
  };

  saveData();

  await interaction.update({
    content: `💜 תודה על הדירוג! הענקת ${score} מתוך 5 כוכבים.`,
    embeds: [],
    components: []
  });

  const guild = await client.guilds
    .fetch(ticket.guildId)
    .catch(() => null);

  if (!guild) return;

  const config = getConfig(guild.id);

  const channelIdToUse =
    config.ratingChannel || config.logChannel;

  if (!channelIdToUse) return;

  const channel = await guild.channels
    .fetch(channelIdToUse)
    .catch(() => null);

  if (channel && channel.isTextBased()) {
    await channel.send({
      embeds: [
        makeEmbed(
          "⭐ דירוג שירות חדש",
          [
            `משתמש: <@${interaction.user.id}>`,
            `דירוג: ${"⭐".repeat(score)} (${score}/5)`,
            `מזהה הטיקט: ${channelId}`,
            `איש צוות: ${
              ticket.claimedBy
                ? `<@${ticket.claimedBy}>`
                : "לא נרשם איש צוות"
            }`
          ].join("\n"),
          guild
        )
      ]
    });
  }
}

// ================================================
// 🎉 הגרלות
// ================================================

async function createGiveaway(interaction) {
  const prize = interaction.options.getString("prize");
  const minutes = interaction.options.getInteger("minutes");
  const winnerCount = interaction.options.getInteger("winners");

  const endsAt = Date.now() + minutes * 60 * 1000;

  const embed = makeEmbed(
    "🎉 הגרלה חדשה!",
    [
      `🎁 **הפרס:** ${prize}`,
      "",
      `👤 נוצרה על ידי: ${interaction.user}`,
      `⏰ מסתיימת: <t:${Math.floor(endsAt / 1000)}:R>`,
      "👥 משתתפים: 0",
      "",
      "לחצו על הכפתור כדי להשתתף!"
    ].join("\n"),
    interaction.guild
  );

  const message = await interaction.channel.send({
    embeds: [embed],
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

  const remaining = giveaway.endsAt - Date.now();

  const timer = setTimeout(
    () => endGiveaway(messageId),
    Math.max(0, remaining)
  );

  runningTimers.set(messageId, timer);
}

async function endGiveaway(messageId) {
  const giveaway = db.giveaways[messageId];

  if (!giveaway || giveaway.ended) return;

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

  if (!channel || !channel.isTextBased()) return;

  const participants = [...giveaway.participants];

  for (let i = participants.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [participants[i], participants[j]] =
      [participants[j], participants[i]];
  }

  const winners = participants.slice(
    0,
    giveaway.winnerCount
  );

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
            `👥 מספר משתתפים: ${participants.length}`,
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
}

// ================================================
// 🎁 דרופים
// ================================================

async function createDrop(interaction) {
  const prize = interaction.options.getString("prize");

  const embed = makeEmbed(
    "🎁 דרופ חדש!",
    [
      `🏆 **הפרס:** ${prize}`,
      "",
      "הראשון שיממש את הדרופ יזכה בפרס!",
      "לחצו על הכפתור כדי לנסות לזכות."
    ].join("\n"),
    interaction.guild
  );

  const message = await interaction.channel.send({
    embeds: [embed],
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

// ================================================
// 🔒 אנטי־ספאם
// ================================================

client.on("messageCreate", async message => {
  if (!message.guild || message.author.bot) return;

  const now = Date.now();
  const userId = message.author.id;
  const key = `${message.guild.id}:${userId}`;

  const timestamps = spamMessages.get(key) || [];

  const recent = timestamps.filter(
    timestamp => now - timestamp < 7000
  );

  recent.push(now);
  spamMessages.set(key, recent);

  if (recent.length >= 7) {
    spamMessages.set(key, []);

    try {
      const member = message.member;

      if (
        member &&
        !isStaff(member) &&
        member.moderatable
      ) {
        await member.timeout(
          60 * 1000,
          "זוהתה הצפת הודעות"
        );

        await sendSecurityLog(
          message.guild,
          "🚨 אנטי־ספאם",
          `המשתמש ${message.author.tag} הושתק לדקה עקב הצפה.`
        );
      }
    } catch (error) {
      console.error("אנטי־ספאם:", error.message);
    }
  }
});

// ================================================
// 🛡️ התראות אנטי־ניוק
// ================================================

// בשלב הזה המערכת מתריעה על מחיקות חריגות.
// היא לא מענישה אוטומטית מנהלים על סמך אירוע בודד.

const destructiveActions = new Map();

async function monitorDestructiveAction(guild, action, targetName) {
  const now = Date.now();
  const key = `${guild.id}:${action}`;

  const recent = (
    destructiveActions.get(key) || []
  ).filter(timestamp => now - timestamp < 10000);

  recent.push(now);
  destructiveActions.set(key, recent);

  if (recent.length >= 3) {
    await sendSecurityLog(
      guild,
      "🚨 התראת אבטחה — פעילות חריגה",
      [
        `פעולה: ${action}`,
        `פריט: ${targetName}`,
        `מספר פעולות בעשר שניות: ${recent.length}`,
        "",
        "בדקו את יומן הביקורת של השרת."
      ].join("\n")
    );

    destructiveActions.set(key, []);
  }
}

client.on("channelDelete", channel => {
  if (!channel.guild) return;

  monitorDestructiveAction(
    channel.guild,
    "מחיקת חדר",
    channel.name
  );
});

client.on("roleDelete", role => {
  monitorDestructiveAction(
    role.guild,
    "מחיקת תפקיד",
    role.name
  );
});

// ================================================
// ⚙️ טיפול בפקודות ואינטראקציות
// ================================================

client.on("interactionCreate", async interaction => {
  try {

    // פקודות
    if (interaction.isChatInputCommand()) {
      const { commandName } = interaction;

      if (commandName === "panel-tickets") {
        return createTicketPanel(interaction);
      }

      if (commandName === "panel-verification") {
        return createVerifyPanel(interaction);
      }

      if (commandName === "config") {
        const setting = interaction.options.getString("setting");
        const id = interaction.options.getString("id");
        const config = getConfig(interaction.guild.id);

        const isChannel = [
          "welcomeChannel",
          "logChannel",
          "ticketCategory",
          "securityChannel",
          "boostChannel",
          "ratingChannel"
        ].includes(setting);

        if (isChannel) {
          const channel = await interaction.guild.channels
            .fetch(id)
            .catch(() => null);

          if (!channel) {
            return replyPrivate(
              interaction,
              "❌ לא נמצא חדר עם המזהה הזה."
            );
          }

          if (
            setting === "ticketCategory" &&
            channel.type !== ChannelType.GuildCategory
          ) {
            return replyPrivate(
              interaction,
              "❌ יש לבחור קטגוריה ולא חדר רגיל."
            );
          }

          if (
            setting !== "ticketCategory" &&
            !channel.isTextBased()
          ) {
            return replyPrivate(
              interaction,
              "❌ יש לבחור חדר טקסט."
            );
          }
        } else {
          const role = await interaction.guild.roles
            .fetch(id)
            .catch(() => null);

          if (!role) {
            return replyPrivate(
              interaction,
              "❌ לא נמצא תפקיד עם המזהה הזה."
            );
          }
        }

        config[setting] = id;
        saveData();

        return replyPrivate(
          interaction,
          `✅ ההגדרה ${setting} עודכנה בהצלחה.`
        );
      }

      if (commandName === "say") {
        const channel = interaction.options.getChannel("channel");
        const message = interaction.options.getString("message");

        if (!channel.isTextBased()) {
          return replyPrivate(
            interaction,
            "❌ יש לבחור חדר טקסט."
          );
        }

        await channel.send({
          content: message,
          allowedMentions: { parse: [] }
        });

        return replyPrivate(interaction, "✅ ההודעה נשלחה!");
      }

      if (commandName === "embed") {
        const channel = interaction.options.getChannel("channel");
        const title = interaction.options.getString("title");
        const message = interaction.options.getString("message");

        if (!channel.isTextBased()) {
          return replyPrivate(
            interaction,
            "❌ יש לבחור חדר טקסט."
          );
        }

        await channel.send({
          embeds: [
            makeEmbed(title, message, interaction.guild)
          ],
          allowedMentions: { parse: [] }
        });

        return replyPrivate(
          interaction,
          "✅ ההודעה המעוצבת נשלחה!"
        );
      }

      if (commandName === "giveaway") {
        return createGiveaway(interaction);
      }

      if (commandName === "drop") {
        return createDrop(interaction);
      }

      if (commandName === "ticket-stats") {
        const scores = Object.values(db.ratings);

        const total = scores.length;

        const average = total
          ? (
              scores.reduce((sum, item) => sum + item.score, 0) /
              total
            ).toFixed(2)
          : "אין עדיין דירוגים";

        return interaction.reply({
          embeds: [
            makeEmbed(
              "⭐ נתוני שירות",
              [
                `מספר דירוגים: ${total}`,
                `ממוצע כוכבים: ${average}`
              ].join("\n"),
              interaction.guild
            )
          ],
          ephemeral: true
        });
      }
    }

    // תפריט הטיקטים
    if (
      interaction.isStringSelectMenu() &&
      interaction.customId === "ticket_select"
    ) {
      return createTicket(
        interaction,
        interaction.values[0]
      );
    }

    // כפתורים
    if (interaction.isButton()) {
      const id = interaction.customId;

      if (id === "verify_member") {
        const config = getConfig(interaction.guild.id);

        if (!config.memberRole) {
          return replyPrivate(
            interaction,
            "❌ תפקיד האימות עדיין לא הוגדר."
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

        const member = interaction.member;

        if (member.roles.cache.has(role.id)) {
          return replyPrivate(
            interaction,
            "✅ אתה כבר מאומת!"
          );
        }

        if (!role.editable) {
          return replyPrivate(
            interaction,
            "❌ הבוט לא יכול להעניק את התפקיד. בדקו את מיקום תפקיד הבוט."
          );
        }

        await member.roles.add(role);

        db.verified[member.id] = Date.now();
        saveData();

        await sendLog(
          interaction.guild,
          "🛡️ אימות משתמש",
          `${member.user.tag} השלים אימות.`
        );

        return replyPrivate(
          interaction,
          "✅ האימות הושלם בהצלחה! ברוכים הבאים לקהילה."
        );
      }

      if (id === "ticket_close") {
        return closeTicket(interaction);
      }

      if (id === "ticket_claim") {
        const ticket = db.tickets[interaction.channel.id];

        if (!ticket || ticket.closed) {
          return replyPrivate(
            interaction,
            "❌ הטיקט לא פתוח."
          );
        }

        if (!isStaff(interaction.member)) {
          return replyPrivate(
            interaction,
            "❌ רק צוות מורשה יכול לקחת טיקט לטיפול."
          );
        }

        if (ticket.claimedBy) {
          return replyPrivate(
            interaction,
            `הטיקט כבר בטיפול של <@${ticket.claimedBy}>.`
          );
        }

        ticket.claimedBy = interaction.user.id;
        saveData();

        await interaction.channel.send({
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
      }

      if (id === "giveaway_join") {
        const giveaway = db.giveaways[interaction.message.id];

        if (!giveaway || giveaway.ended) {
          return replyPrivate(
            interaction,
            "❌ ההגרלה כבר הסתיימה."
          );
        }

        if (giveaway.participants.includes(interaction.user.id)) {
          return replyPrivate(
            interaction,
            "אתה כבר משתתף בהגרלה! 🎉"
          );
        }

        giveaway.participants.push(interaction.user.id);
        saveData();

        return replyPrivate(
          interaction,
          "🎉 נרשמת בהצלחה להגרלה!"
        );
      }

      if (id === "drop_claim") {
        const drop = db.drops[interaction.message.id];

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

        drop.claimedBy = interaction.user.id;
        saveData();

        await interaction.message.edit({
          embeds: [
            makeEmbed(
              "🏆 הדרופ מומש!",
              [
                `🎁 פרס: ${drop.prize}`,
                `🥳 הזוכה: ${interaction.user}`
              ].join("\n"),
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
      }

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
    }

  } catch (error) {
    console.error("שגיאה באינטראקציה:", error);

    if (interaction.isRepliable()) {
      await replyPrivate(
        interaction,
        "❌ אירעה שגיאה. בדקו את הגדרות הבוט ונסו שוב."
      ).catch(() => null);
    }
  }
});

// ================================================
// 🔄 שחזור הגרלות פעילות
// ================================================

client.once("ready", () => {
  for (const messageId of Object.keys(db.giveaways)) {
    scheduleGiveaway(messageId);
  }

  console.log("🎉 הגרלות פעילות נטענו.");
});

// ================================================
// ❌ טיפול בשגיאות
// ================================================

client.on("error", error => {
  console.error("שגיאת Discord:", error);
});

process.on("unhandledRejection", error => {
  console.error("שגיאה לא מטופלת:", error);
});

// ================================================
// 🔌 התחברות
// ================================================

client.login(TOKEN);
